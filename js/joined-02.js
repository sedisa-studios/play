// js/chronicle.js
// ── THE CHRONICLE ───────────────────────────────────────────────────────────
// The record of the campaign in the right lane (#log; map.js opens and closes it): a section per turn, newest on
// top; each line with a glyph by its kind and coloured by its tone, its towns as links that centre the map;
// filters War · Realm · Diplomacy · World.
//
// Kept cheap: a line is a small record in G.chronicle (so it is in the save) and nothing else until the panel is
// open — closed, no line touches the page. Open, the newest PAGE lines are written in one go, more as you scroll.
//
// Only what you could know is written: whoever tells of another power's doings asks first (conquest() here,
// diploNews in diplomacy.js, II.fog.isVisible for a host or a fleet), as the end of turn's replay does.
// A line's kind is its caller's, or read from its words: treaties, envoys and declarations Diplomacy; armies, fleets
// and sieges War; the rest Realm. World is never read from the words: its callers say so. II.chronicle.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const CAP = 300;   // lines kept
  const PAGE = 60;   // lines written to the page at a time
  const ico = g => '<span class="roman-ico roman-ico--' + g + '" aria-hidden="true"></span>';
  const TONE = { go: 'good', ba: 'bad', wa: 'warn', ev: 'event', event: 'event', income: 'gold' };

  // ── what kind of line ──────────────────────────────────────────────────────

  const DIPLO = /\b(envoys?|treat(y|ies)|peace|alliances?|allie[sd]|pacts?|truce|tribute|clients?|clientage|vassals?|declared? war|declares war|ultimatum|proposals?|opinion|coalition|embassy|amicus|socius|civitas|citizenship)\b/i;
  const WAR = /\b(battles?|arm(y|ies)|legions?|hosts?|fleets?|warships?|ships?|naval|sieges?|besieg\w*|storms?|stormed|assault\w*|rout\w*|defeat\w*|victor\w*|falls? back|overrun|captur\w*|taken|seiz\w*|garrison\w*|cohorts?|blockad\w*|sack\w*|ambush\w*|raid\w*|retreat\w*|slain|invasion|invade\w*|disbanded|surrounded|marches|marched)\b/i;
  // Money and the council are the realm's even when an army or a host is in the words ("Army upkeep",
  // "the course of the Warband: Raise the host").
  const MONEY = /\b(au|gold|income|upkeep|treasury|tax\w*|paid|pays?|tribute)\b/i;
  const COUNCIL = /\b(senate|consuls?|consulship|favour|council|bloc|elect\w*|course|oath|sworn|assembly|gathering|suffetes?|interregnum)\b/i;
  const REALM_GLYPH = [
    [MONEY, 'aureus'],
    [/\b(unrest|revolt\w*|rebellion|riots?|mutin\w*)\b/i, 'torch'],
    [COUNCIL, 'capitolium'],
    [/\b(missions?|deeds?)\b/i, 'laurus'],
    [/\b(recruit\w*|levy|levies|muster\w*|mercenar\w*|raised)\b/i, 'cohors'],
    [/\b(built|builds?|finish\w*|complete[sd]?|market|granary|harbou?r|roads?|temple|walls?|promot\w*|colon\w*)\b/i, 'urbs'],
    [/\b(skills?|level|generals?|admirals?|commanders?)\b/i, 'sol'],
    [/\b(agents?|spy|spies)\b/i, 'oculus'],
  ];

  /** 'war' | 'realm' | 'diplomacy', read from the line. */
  function kindOf(text) {
    if (MONEY.test(text) || COUNCIL.test(text)) return 'realm';
    if (DIPLO.test(text)) return 'diplomacy';
    if (WAR.test(text)) return 'war';
    return 'realm';
  }
  function glyphOf(kind, text, type) {
    if (type === 'income') return 'aureus';
    if (kind === 'world') return /\b(fleets?|sea)\b/i.test(text) ? 'navis' : 'charta';
    if (kind === 'diplomacy') return 'caduceus';
    if (kind === 'war') return /\b(fleets?|naval|sea|ships?|warships?|admirals?)\b/i.test(text) ? 'navis' : /\b(sieges?|besieg\w*|storm\w*|walls)\b/i.test(text) ? 'turris' : 'gladii';
    const hit = REALM_GLYPH.find(([re]) => re.test(text));
    return hit ? hit[1] : 'volumen';
  }

  // ── towns as links ─────────────────────────────────────────────────────────

  let _places = null, _placesFor = null;
  function places() {
    const regs = (typeof G !== 'undefined' && G && G.regions) || [];
    const key = regs.length + ':' + (regs[0] && regs[0].id);
    if (_places && _placesFor === key) return _places;
    const byName = {};
    regs.forEach(r => { if (r && r.name && !byName[r.name]) byName[r.name] = r.id; });
    const list = Object.keys(byName).sort((a, b) => b.length - a.length).map(n => escapeHtml(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    _places = { byName, re: list.length ? new RegExp('(^|[^\\w])(' + list.join('|') + ')(?![\\w])', 'g') : null };
    _placesFor = key;
    return _places;
  }
  /** The line's words, escaped, its towns made links: those you have charted (a people may bear a hidden town's name). */
  function linked(text) {
    const html = escapeHtml(String(text));
    const P = places();
    if (!P.re) return html;
    return html.replace(P.re, (m, pre, name) => {
      const id = P.byName[name] || P.byName[name.replace(/&amp;/g, '&').replace(/&#39;/g, "'")];
      return id && II.fog.isExplored(id) ? pre + '<a class="chr-place" data-region="' + escapeHtml(id) + '">' + name + '</a>' : m;
    });
  }

  // ── the record ─────────────────────────────────────────────────────────────

  // A line: { t: its turn, k: its kind (or none: read when it is drawn), c: its type (log()'s), x: its words }.
  // A town changing hands: { t, k: 'world', x: the town, a: who took it, p: whose it was }.
  const rows = () => G.chronicle || (G.chronicle = []);

  function put(row) {
    if (typeof G === 'undefined' || !G) return;
    const R = rows();
    row.t = G.turn || 0;
    R.push(row);
    if (R.length > CAP) R.splice(0, R.length - CAP);
    changed();
  }
  /** A line from log(): its words, its type (go / wa / ba / ev …), and its kind if the caller knows it. */
  function add(message, type, kind) {
    const row = { x: String(message == null ? '' : message) };
    if (type) row.c = type;
    if (kind) row.k = kind;
    put(row);
  }
  /** An AI power took a town: told when it was yours, or stands on land you have charted. */
  function conquest(by, from, town) {
    const s = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[by];
    if (s && s.order && String(s.order.at) === String(town.id) && II.utils.isPlayerKey(s.liege)) return;   // your order carried out: told there (subjects-army.js)
    if (II.utils.isPlayerKey(from)) log(town.name + ' is taken by ' + fac(by).name + '.', 'ba', 'war');
    else if (II.utils.isPlayerKey(by) || II.fog.isExplored(town.id)) put({ k: 'world', x: town.name, a: by, p: from });
  }
  /** The end of a turn: its income. */
  function report(rep) {
    if (rep.income > 0 && rep.breakdown) add(rep.breakdown, 'income', 'realm');
  }
  /** A new campaign starts the record afresh. */
  function clear() { G.chronicle = []; changed(); }

  // ── the list ───────────────────────────────────────────────────────────────

  let _filter = 'all', _shown = PAGE, _more = false, _stale = true, _queued = false, _drawnOn = 0;
  const list = () => document.getElementById('loglines');
  const isOpen = () => document.body.classList.contains('show-popup-chronicle');

  /** The record is another than the one drawn: drawn again now if the panel is open, else when it opens. */
  function changed() {
    _stale = true;
    if (_queued || !isOpen()) return;
    _queued = true;
    requestAnimationFrame(() => { _queued = false; if (isOpen()) draw(); });
  }
  const who = f => '<b class="chr-fac" style="--fc:' + escapeHtml(f.light || f.border || '#c8a878') + '">' + escapeHtml(f.name || '') + '</b>';
  function lineHtml(r) {
    const tone = r.k === 'world' ? 'world' : TONE[r.c];
    return '<div class="chr-l' + (tone ? ' chr-l--' + tone : '') + '">' + ico(r.a ? 'vexillum' : glyphOf(r.k, r.x, r.c)) + '<span>'
      + (r.a ? linked(r.x) + ' taken by ' + who(fac(r.a)) + ' from ' + who(fac(r.p)) : linked(r.x)) + '</span></div>';
  }
  function headHtml(turn) {
    const S = i => SEASONS[i % 4], now = turn === G.turn;
    return '<section class="chr-turn' + (now ? ' is-now' : '') + '"><div class="chr-th"><b>Turn ' + turn + '</b><span>'
      + (turn > 0 ? S(turn - 1) + (now ? '' : ' → ' + S(turn)) : '') + '</span></div>';
  }
  /** The newest _shown lines of the filter's kind. */
  function draw() {
    const el = list();
    if (!el) return;
    const R = rows();
    let html = '', turn = null, n = 0;
    _more = false;
    for (let i = R.length - 1; i >= 0; i--) {
      const r = R[i];
      if (!r.k) r.k = kindOf(r.x);
      if (_filter !== 'all' && r.k !== _filter) continue;
      if (n++ === _shown) { _more = true; break; }
      if (r.t !== turn) { html += (turn === null ? '' : '</section>') + headHtml(r.t); turn = r.t; }
      html += lineHtml(r);
    }
    el.innerHTML = turn === null ? '<p class="chr-none">Nothing recorded yet</p>' : html + '</section>';
    _stale = false; _drawnOn = G.turn;
  }
  /** The panel opens (map.js): from the top. */
  function show() {
    if (!_stale && _shown === PAGE && _drawnOn === G.turn) return;
    _shown = PAGE;
    draw();
  }

  // ── the panel ──────────────────────────────────────────────────────────────

  function setFilter(f) {
    const log = document.getElementById('log');
    if (!log) return;
    _filter = f; _shown = PAGE;
    log.querySelectorAll('[data-chr-filter]').forEach(b => b.setAttribute('aria-pressed', b.dataset.chrFilter === f ? 'true' : 'false'));
    draw();
    list().scrollTop = 0;
  }

  (function wire() {
    const log = document.getElementById('log');
    if (!log) return;
    list().addEventListener('scroll', e => {
      const el = e.target;
      if (_more && el.scrollTop + el.clientHeight > el.scrollHeight - 200) { _shown += PAGE; draw(); }
    }, { passive: true });
    log.addEventListener('click', e => {
      const f = e.target.closest('[data-chr-filter]');
      if (f) { setFilter(f.dataset.chrFilter); return; }
      if (e.target.closest('[data-chr-close]')) { if (II.map && II.map.closeChronicle) II.map.closeChronicle(); return; }
      const a = e.target.closest('.chr-place');
      if (a && typeof R === 'function' && II.map && II.map.centreOn) {
        const r = R(a.dataset.region);
        if (!r) return;
        II.map.centreOn(r);
        if (typeof drawMap === 'function') drawMap();
      }
    });
  })();

  II.chronicle = Object.assign(II.chronicle || {}, { add, conquest, report, clear, changed, show, setFilter, kindOf });
})();

;
// js/alert-rail.js
// ── Alert rail (2026-10 campaign UI rework, 8a) ──────────────────────────────
// docs/features/Implemented/campaign-ui-rework.md. One chip per thing the turn still wants,
// under the topbar's left pill (#alert-rail, css/alert-rail.css). Each chip is a
// button that goes there; a second click goes to the next one. The End Turn check
// (endturn.js) reads the same list, so the rail and the warning always agree.
// Its first chip counts the cities that can build (province.js cityCanBuild), and Tab cycles them. (It was "idle" until
// 2026-12-20, a city that hadn't used its one action of the turn: a fort or a road is a choice, not a chore.)
//
// Drawn from refresh() (sidebar.js). Reads only — every action goes through the
// openers the game already has (showArmyBar, openGeneralProfile, …).
//
// Chips, in rail order (the user, 2026-10-25: "best to have too much and later on
// prioritise what we leave out"):
//   to do      cities that can build · unmoved armies & fleets · walls breached · a subject in position, waiting for your attack ·
//              clients without orders while you are at war (subjects-army.js)
//   threats    your city besieged · a subject's city under attack · a border city undefended · cities near revolt ·
//              a rival's silver at a subject's court, until you have looked · your port blockaded · a subject restless, and who would rise with it · a subject about to lose its rank
//   answers    the council's sitting · proposals · a political choice open · a crisis, open or building
//   rewards    missions complete · a goal taken on (red, with its turns)
//   to do      a city can be promoted · a subject ready to admit, until you have looked ·
//              commanders awaiting a skill · commanders awaiting a posting ·
//              envoys awaiting a posting · agents awaiting a posting · no envoy recruited yet ·
//              warships waiting for an admiral
// Each glyph is struck on a coin of its kind: red an answer or a threat, gold a reward, bronze to do
// (docs/features/Implemented/topbar-coins.md). What needs you, then what waits to be taken, come first and keep
// their words, then a moment to seize (walls breached, a subject in position); the routine to-dos follow as a coin
// and a count, their words in the tip (pointed at; held, on a phone).
// The rail lives inside the topbar's left pill and is exactly as wide; chips wrap onto
// up to three rows, and only past that drop their sub-lines, then every label (coin
// and count only; the words stay in the tip).
//
// Public surface: II.alerts — collect() (the muted left out), menu(id, x, y, after), mutedIds(), unmuteAll(), refresh(), go(id), citiesToBuild(), openCity(region)

(function () {
  const _cycle = {};           // chip id → index of the next item a click goes to
  let _html = null;            // the rail's last markup, so an unchanged rail is not rebuilt

  const _pk = () => II.utils.playerKey();
  const _mine = f => !f || II.utils.isPlayerKey(f);          // an army without a faction is the player's
  const _esc = s => (typeof escapeHtml === 'function' ? escapeHtml(String(s)) : String(s));
  const _naval = a => typeof isNavalArmy === 'function' && isNavalArmy(a);
  const _force = a => (Array.isArray(a.units) && a.units.length > 0) || (Array.isArray(a.ships) && a.ships.length > 0);
  const _fname = fid => (FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  const _owned = () => (G.regions || []).filter(r => r && !r.isSea && r.owner === _pk());

  // ── What the turn still wants ───────────────────────────────────────────────

  /** Your cities that can build now — the End Turn check's count, and Tab's. */
  function citiesToBuild() {
    if (typeof G === 'undefined' || !G || G.phase !== 'campaign' || !Array.isArray(G.regions)) return [];
    return _owned().filter(II.province.canBuild);
  }

  /** Your armies and fleets that can still move: have troops or ships, have not acted, are not held by a siege. */
  function _unmoved() {
    return Object.values(G.armies || {}).filter(a => a && _mine(a.faction) && !a.acted && !II.marches.of(a) && !a.halted && _force(a)
      && !(typeof armyActiveSiegeCityId === 'function' && armyActiveSiegeCityId(a.id)));
  }

  /** Your sieges ready to storm — the walls down, or every front's work standing (siege.js) — with
   *  the besieger still to act. */
  function _breaches() {
    const out = [];
    Object.keys(G.sieges || {}).forEach(cid => {
      const sc = typeof getSiegeContext === 'function' ? getSiegeContext(cid, null) : null;
      const a = sc && (sc.breached || II.siege.ready(II.siege.ensure(G.sieges[cid]))) && G.armies && G.armies[sc.attackerArmyId];
      if (a && _mine(a.faction) && !a.acted) out.push({ city: R(cid), army: a, breached: sc.breached });
    });
    return out.filter(b => b.city);
  }

  /** Your cities an enemy is besieging. */
  function _besieged() {
    return Object.keys(G.sieges || {}).map(cid => {
      const sc = typeof getSiegeContext === 'function' ? getSiegeContext(cid, null) : null;
      const a = sc && G.armies && G.armies[sc.attackerArmyId];
      const r = R(cid);
      return r && r.owner === _pk() && a && !_mine(a.faction) ? r : null;
    }).filter(Boolean);
  }

  /** Your cities with no garrison at all on a border with a power you are at war with. */
  function _undefended() {
    if (typeof diploAtWar !== 'function' || typeof adj !== 'function') return [];
    return _owned().filter(r => !((r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0))
      && adj(r.id).some(id => { const n = R(id); return n && !n.isSea && n.owner && n.owner !== _pk() && diploAtWar(_pk(), n.owner); }));
  }

  /** Your cities at half or more of the Revolt map mode's risk (map-modes.js). */
  function _nearRevolt() {
    if (typeof regionRevoltRisk !== 'function') return [];
    return _owned().filter(r => regionRevoltRisk(r) >= 0.5);
  }

  /** Your ports an enemy fleet is blockading (income halved, the shipyard cut). */
  function _blockaded() {
    if (typeof regionBlockaded !== 'function') return [];
    return _owned().filter(r => regionBlockaded(r));
  }

  /** Your subjects (vassals and clients) [fid, record], filtered. */
  function _subjects(test) {
    const S = (G.diplomacy && G.diplomacy.subjects) || {};
    return Object.keys(S).filter(fid => S[fid] && S[fid].liege === _pk() && test(S[fid])).map(fid => [fid, S[fid]]);
  }
  // The game's own warning line (diplomacy.js: below 35 it reports unrest; below 25 they may rebel).
  const _restless = () => _subjects(s => (s.loyalty != null ? s.loyalty : 50) < 35);
  const _slipping = () => _subjects(() => true).filter(([fid]) => II.subjects.slipping(fid));
  const _citizens = () => _subjects(s => !s.admitSeen).filter(([fid]) => II.subjects.canAdmit(fid).ok);

  /** Envoys in your corps with no court to attend. */
  function _idleEnvoys() {
    const E = (G.diplomacy && G.diplomacy.envoys) || {};
    return Object.keys(E).filter(id => E[id] && !E[id].postedTo);
  }
  /** No envoy recruited yet, and a court one could attend (diplomacy-subjects.js). */
  function _corpsEmpty() {
    const E = (G.diplomacy && G.diplomacy.envoys) || {};
    if (Object.keys(E).length) return false;
    return typeof diploEnvoyDestinations === 'function' && diploEnvoyDestinations().length > 0;
  }

  /** A favourite's reminder: under the half line, or the favour free to move for the first time; '' when neither. */
  function _favour() {
    if (!window.politics || typeof politics.style !== 'function' || !politics.hasCouncil() || politics.style() !== 'favour') return '';
    const c = G.politics && G.politics.consuls, f = c && !c.arc && politics.factionTable()[c.factionId], PC = POLITICS_CONSTANTS;
    if (!f || politics.suspendedBy()) return '';
    if (politics.influenceOf(c.factionId) < (PC.favourHalfBelow || 50)) return f.label + ' at half strength';
    return (G.turn || 0) - (c.since || 0) === (PC.favourMinHoldTurns || 5) ? politics.say('favourName') + ' may move' : '';
  }

  /** The Rubicon, open on the Politics panel. A faction's signature choice waits there without a word. */
  function _politicsChoice() {
    if (!window.politics || typeof politics.hasCouncil !== 'function' || !politics.hasCouncil()) return null;
    const rc = typeof politics.checkRubiconConditions === 'function' ? politics.checkRubiconConditions() : null;
    if (rc && rc.eligible) {
      return rc.standIn ? { label: 'The march on Rome can begin' }
        : { label: 'The Rubicon can be crossed' };
    }
    return null;
  }

  /** Your cities that could be promoted to the next tier this turn (province.js canPromote). */
  function _promotable() {
    if (typeof canPromote !== 'function') return [];
    return _owned().filter(r => canPromote(r).ok);
  }

  /** Missions done and waiting to be claimed (missions-ui.js's badge count). */
  function _claimable() {
    if (!II.missions || !II.missions.claimable) return 0;
    try {
      const c = II.missions.claimable();
      return c.conquests + c.deeds;
    } catch (e) { return 0; }
  }

  /** Your harbours with warships docked and no unposted admiral there to take them out. */
  function _idleHarbours() {
    const gens = typeof playerGenerals === 'function' ? playerGenerals() : [];
    return _owned().filter(r => Array.isArray(r.ships) && r.ships.length > 0
      && !gens.some(g => g.command === 'sea' && !g.armyId && String(g.homeRegionId) === String(r.id)));
  }

  /** The list: [{ id, ico, n, label, sub, kind ('todo' | 'answer' | 'reward'), words (a to-do that keeps its
   *  words on the rail), count (a single one its label names: n is null) }]. */
  function _all() {
    if (typeof G === 'undefined' || !G || G.phase !== 'campaign') return [];
    const out = [];
    const t = k => String(II.flavour.t(k) || '').toLowerCase();
    // One for a single named thing ("Neapolis under siege"), a count for several.
    const one = (id, ico, kind, list, nameOf, single, many) => {
      if (!list.length) return;
      out.push({ id, ico, kind, n: list.length > 1 ? list.length : null, count: list.length,
        label: list.length === 1 ? nameOf(list[0]) + ' ' + single : many });
    };

    const cities = citiesToBuild();
    if (cities.length) out.push({ id: 'cities', ico: 'urbs', n: cities.length, kind: 'todo', label: cities.length === 1 ? 'city can build' : 'cities can build' });

    const armies = _unmoved();
    if (armies.length) {
      const sea = armies.filter(_naval).length, land = armies.length - sea;
      const noun = land && sea ? t('armies') + ' & fleets'
        : land ? (land === 1 ? t('army') : t('armies')) : (sea === 1 ? 'fleet' : 'fleets');
      out.push({ id: 'armies', ico: 'gladii', n: armies.length, kind: 'todo', label: noun + ' unmoved' });
    }

    // a long march that halted as the turn ended (army-marches.js)
    const stopped = II.marches.halted();
    if (stopped.length) out.push({ id: 'halted', ico: 'vexillum', n: stopped.length > 1 ? stopped.length : null, kind: 'answer',
      label: stopped.length > 1 ? 'marches halted' : 'March halted', sub: stopped.length > 1 ? null : stopped[0].halted.why });

    const breaches = _breaches();
    if (breaches.length) out.push({ id: 'breach', ico: 'gladius', n: breaches.length > 1 ? breaches.length : null, kind: 'todo', words: true,
      label: breaches.length === 1 ? (breaches[0].breached ? 'Walls breached at ' : 'Ready to storm ') + breaches[0].city.name : 'sieges ready to storm' });

    const SJ = II.subjects;
    if (SJ) {
      const ready = SJ.waiting(), idle = SJ.idle();
      one('subready', 'vexillum', 'todo', ready, x => _fname(x.sid), 'in position', 'subjects in position');
      if (ready.length) { const it = out[out.length - 1]; it.words = true; if (ready.length === 1) it.sub = ready[0].T.name; }
      if (idle.length) out.push({ id: 'subidle', ico: 'signum', n: idle.length, kind: 'todo', label: idle.length === 1 ? 'client without orders' : 'clients without orders' });
    }

    const held = _besieged();
    one('besieged', 'turris', 'answer', held, r => r.name, 'under siege', 'cities under siege');
    if (held.length === 1) { const f = II.siege.ensure(G.sieges[held[0].id], held[0]).food; out[out.length - 1].sub = f > 0 ? 'food ' + f + (f === 1 ? ' turn' : ' turns') : f === 0 ? 'no food' : 'starving'; }
    if (SJ) {
      const att = SJ.attacked();
      one('subattacked', 'turris', 'answer', att, r => r.name, 'under attack', 'subjects\' cities under attack');
      if (att.length === 1) out[out.length - 1].sub = _fname(att[0].owner);
    }
    one('undefended', 'scutum', 'answer', _undefended(), r => r.name, 'undefended', 'border cities undefended');
    one('revolt', 'torch', 'answer', _nearRevolt(), r => r.name, 'near revolt', 'cities near revolt');
    one('blockaded', 'navis', 'answer', _blockaded(), r => r.name, 'blockaded', 'ports blockaded');
    one('restless', 'pilum', 'answer', _restless(), ([fid]) => _fname(fid), 'restless', 'subjects restless');
    const paid = II.subjectEvents ? II.subjectEvents.bought() : [], tieOf = k => (G.diplomacy.subjects[k].ties || []).find(t => t.id === 'silver');
    one('silver', 'aureus', 'answer', paid, k => tieOf(k).name + ' · ' + _fname(k), '', 'subjects paid by a rival');
    one('slipping', 'libra', 'answer', _slipping(), ([fid]) => _fname(fid), 'may lose its rank', 'subjects may lose their rank');

    if (window.politics && typeof politics.checkSenateConvenes === 'function' && politics.checkSenateConvenes()) {
      const lead = typeof politics.say === 'function' ? String(politics.say('nudgeLead') || '') : '';
      out.push({ id: 'senate', ico: politics.glyph(), n: null, kind: 'answer',
        label: lead.replace(/\s*—\s*$/, '').replace(/ this turn$/, '').trim() || 'The council waits' });
    }

    // The favour (Parthia, Egypt, Pontus): the turn it may first move, and while the favourite serves at half (politics-ui.js)
    const fav = _favour();
    if (fav) out.push({ id: 'favour', ico: politics.glyph(), n: null, kind: 'answer', label: fav });

    const pending = (G.diplomacy && Array.isArray(G.diplomacy.pending)) ? G.diplomacy.pending.length : 0;
    if (pending) out.push({ id: 'proposals', ico: 'libra', n: pending, kind: 'answer',
      label: pending === 1 ? 'proposal awaits an answer' : 'proposals await an answer' });

    const choice = _politicsChoice();
    if (choice) out.push({ id: 'politics', ico: 'vexillum', n: null, kind: 'answer', label: choice.label });

    // A crisis (events-crises.js, events-v2.md §10.6): the open one with its stage and the turns before it changes,
    // or each meter over 40 with its turn's change. It opens the Events panel.
    (II.crises ? II.crises.chips() : []).forEach(c => {
      out.push({ id: 'crisis:' + c.id, ico: c.glyph, n: null, kind: 'answer', label: c.label, sub: c.sub, meter: c.meter });
    });

    const missions = _claimable();
    if (missions) out.push({ id: 'missions', ico: 'nummi', n: missions, kind: 'reward',
      label: missions === 1 ? 'mission complete' : 'missions complete' });
    // A goal taken on, while it runs (events-charges.js, events-v2.md §8.11): the hourglass, the answer's own
    // words, what is left when they don't say it, the turns left. It goes to
    // its city, else to the journal.
    (II.charges ? II.charges.running() : []).forEach(c => {
      out.push({ id: 'charge:' + c.key, ico: 'hora', n: null, kind: 'answer', label: c.label,
        sub: (c.what ? c.what + ' · ' : '') + c.left + (c.left === 1 ? ' turn left' : ' turns left') });
    });

    one('promote', 'denarii-up', 'todo', _promotable(), r => r.name, 'can be promoted', 'cities can be promoted');
    one('citizens', 'cohors', 'todo', _citizens(), ([fid]) => _fname(fid), 'ready to admit', 'subjects ready to admit');

    const gens = typeof playerGenerals === 'function' ? playerGenerals() : [];
    const skill = gens.filter(g => g.pendingSkillPick);
    if (skill.length) out.push({ id: 'skill', ico: 'sol', n: skill.length, kind: 'todo',
      label: skill.length === 1 ? 'commander awaits a skill' : 'commanders await a skill' });

    const unposted = gens.filter(g => !g.armyId);
    if (unposted.length) {
      const sea = unposted.filter(g => g.command === 'sea').length, land = unposted.length - sea;
      const label = land && sea ? 'commanders await a posting'
        : land ? (land === 1 ? 'general awaits a posting' : 'generals await a posting')
        : (sea === 1 ? 'admiral awaits a fleet' : 'admirals await a fleet');
      out.push({ id: 'posting', ico: 'equites', n: unposted.length, kind: 'todo', label });
    }

    const envoys = _idleEnvoys();
    if (envoys.length) out.push({ id: 'envoys', ico: 'caduceus', n: envoys.length, kind: 'todo',
      label: envoys.length === 1 ? 'envoy awaits a posting' : 'envoys await a posting' });
    const agents = II.espionage.free();
    if (agents.length && II.espionage.targets().length) out.push({ id: 'agents', ico: 'oculus', n: agents.length, kind: 'todo',
      label: agents.length === 1 ? 'agent awaits a posting' : 'agents await a posting' });
    if (_corpsEmpty()) {
      const cost = (typeof DIPLOMACY_CONSTANTS !== 'undefined' && DIPLOMACY_CONSTANTS.envoyCost) || 120;
      out.push({ id: 'corps', ico: 'caduceus', kind: 'todo', label: 'No envoy in your corps', sub: cost + ' Au to recruit' });
    }

    const harbours = _idleHarbours();
    const ships = harbours.reduce((s, r) => s + r.ships.length, 0);
    if (ships) out.push({ id: 'ships', ico: 'navis', n: ships, kind: 'todo',
      label: ships === 1 ? 'warship waits for an admiral' : 'warships wait for an admiral' });

    return out;
  }

  // ── Going there ─────────────────────────────────────────────────────────────

  function _next(id, list) {
    if (!list.length) return null;
    const i = (_cycle[id] || 0) % list.length;
    _cycle[id] = i + 1;
    return list[i];
  }

  function _centre(regionId) {
    const r = R(regionId);
    if (r && II.map && II.map.centreOn) II.map.centreOn(r);
  }

  function _focusRegion(r) {
    G.selectedArmy = null;
    if (typeof hideArmyBar === 'function') hideArmyBar();
    G.selected = r.id;
    _centre(r.id);
    if (typeof updateSidebar === 'function') updateSidebar();
    if (typeof drawMap === 'function') drawMap();
  }

  /** A city's work (building, recruiting) is done in the city dock: open it on that
   *  city, with the map centred behind it for when it closes. */
  function _openCity(r) {
    _focusRegion(r);
    II.cityDock.walk(r.id);
  }

  function _focusArmy(a) {
    G.selectedArmy = a.id;
    G.selected = a.locationId;
    _centre(a.locationId);
    if (typeof showArmyBar === 'function') showArmyBar(a.id);
    if (typeof updateSidebar === 'function') updateSidebar();
    if (typeof drawMap === 'function') drawMap();
  }

  /** Diplomacy, on that power's or that subject's page (yours: the panel as it was left). */
  function _diplomacy(fid) {
    window._diploSelectedFaction = fid;
    if (typeof openFactionsModal === 'function') openFactionsModal('diplomacy');
  }

  /** Go to the next thing a chip counts. */
  function go(id) {
    if (typeof G === 'undefined' || !G || G.phase !== 'campaign') return;
    if (String(id).indexOf('charge:') === 0) { II.charges.go(String(id).slice(7)); return; }
    if (String(id).indexOf('crisis:') === 0) { if (II.eventJournal) II.eventJournal.open('crisis'); return; }
    const gens = typeof playerGenerals === 'function' ? playerGenerals() : [];
    let it;
    switch (id) {
      case 'cities':     if ((it = _next(id, citiesToBuild()))) _openCity(it); break;
      case 'halted':     if ((it = _next(id, II.marches.halted()))) _focusArmy(it); break;
      case 'armies':     if ((it = _next(id, _unmoved()))) _focusArmy(it); break;
      case 'breach':     if ((it = _next(id, _breaches()))) _focusArmy(it.army); break;
      case 'besieged':   if ((it = _next(id, _besieged()))) { _focusRegion(it); II.cityDock.open(it.id, 'siege'); } break;
      case 'subready':   if ((it = _next(id, II.subjects.waiting()))) { _centre(it.T.id); II.cityDock.open(it.T.id, 'subjects'); } break;
      case 'subidle':    if ((it = _next(id, II.subjects.idle()))) { II.subjects.seen(it); _diplomacy(it); if (typeof window.refresh === 'function') window.refresh(); } break;
      case 'subattacked': if ((it = _next(id, II.subjects.attacked()))) _openCity(it); break;
      case 'undefended': if ((it = _next(id, _undefended()))) _focusRegion(it); break;
      case 'revolt':     if ((it = _next(id, _nearRevolt()))) _focusRegion(it); break;
      case 'blockaded':  if ((it = _next(id, _blockaded()))) _focusRegion(it); break;
      case 'restless':   if ((it = _next(id, _restless()))) _diplomacy(it[0]); break;
      case 'silver':     if ((it = _next(id, II.subjectEvents.bought()))) { II.subjectEvents.seen(it); _diplomacy(it); if (typeof window.refresh === 'function') window.refresh(); } break;
      case 'slipping':   if ((it = _next(id, _slipping()))) _diplomacy(it[0]); break;
      case 'citizens':   if ((it = _next(id, _citizens()))) { it[1].admitSeen = true; _diplomacy(it[0]); if (typeof window.refresh === 'function') window.refresh(); } break;
      case 'proposals':
      case 'envoys':
      case 'corps':      _diplomacy(_pk()); break;
      case 'agents':
        if ((it = _next(id, II.espionage.targets()))) { _centre(it.id); II.cityDock.open(it.id, 'agents'); }
        break;
      case 'favour':
        if (window.politicsUi) politicsUi.openPoliticsModal();
        break;
      case 'senate':
        if (window.politicsUi && typeof politicsUi.openSenateConvenesPopup === 'function') politicsUi.openSenateConvenesPopup();
        break;
      case 'politics':   // the Rubicon (an old save's): a story's choice, on the Events panel's Story tab
        if (II.eventJournal) II.eventJournal.open('story');
        break;
      case 'missions':
        if (typeof openMissionsModal === 'function') openMissionsModal();
        break;
      case 'promote':
        if ((it = _next(id, _promotable()))) _openCity(it);
        break;
      case 'skill':
        if ((it = _next(id, gens.filter(g => g.pendingSkillPick))) && typeof openGeneralProfile === 'function') openGeneralProfile(it.id);
        break;
      case 'posting':
        if ((it = _next(id, gens.filter(g => !g.armyId))) && typeof jumpToGeneral === 'function') jumpToGeneral(it.id);
        break;
      case 'ships':
        if (typeof openAppointAdmiral === 'function') openAppointAdmiral();
        break;
    }
  }

  // ── The rail ────────────────────────────────────────────────────────────────

  // A routine to-do: a coin and its count, no words.
  const _coin = it => it.kind === 'todo' && !it.words;
  // The rail's order: what needs you, what waits to be taken, a moment to seize, the routine.
  const _rank = it => it.kind === 'answer' ? 0 : it.kind === 'reward' ? 1 : it.words ? 2 : 3;

  function _chipHtml(it) {
    // The tip, where the chip shows no words: its one sentence, nothing more (the user, 2026-12-18).
    const say = (it.n != null ? it.n + ' ' : '') + it.label, line = say + (it.sub ? ' · ' + it.sub : '');
    const coin = _coin(it), n = coin && it.count ? it.count : it.n;
    return '<button type="button" class="alert-chip' + (it.kind !== 'todo' ? ' alert-chip--' + it.kind : '')
      + (coin ? ' alert-chip--coin' : '') + (n != null ? ' has-n' : '')
      + '" data-alert="' + it.id + '" data-tip aria-label="' + _esc(line) + '">'
      + '<span class="alert-chip__ico roman-ico roman-ico--' + it.ico + '" aria-hidden="true"></span>'
      + (n != null ? '<b class="alert-chip__n">' + n + '</b>' : '')
      + '<span class="alert-chip__t">' + _esc(it.label) + '</span>'
      // a crisis's chip carries its meter: how full, a notch at 40 (alert-rail.css)
      + (it.meter != null ? '<span class="alert-chip__meter" style="--fill:' + Math.max(0, Math.min(100, it.meter)) + '%"><i></i></span>' : '')
      + (it.sub ? '<span class="alert-chip__sub">' + _esc(it.sub) + '</span>' : '')
      + '<span class="alert-chip__tip" aria-hidden="true">' + _esc(say) + '</span>'
      + '</button>';
  }

  // The rail sits inside the topbar's left pill and is exactly as wide (css/alert-rail.css);
  // what doesn't fit wraps, up to this many rows.
  const MAX_ROWS = 3;
  let _width = -1;              // the pill's width when the rail was last fitted

  function _rows(rail) {
    const tops = new Set();
    rail.querySelectorAll('.alert-chip').forEach(c => tops.add(c.offsetTop));
    return tops.size;
  }

  /** Wrap onto up to three rows; past that drop the sub-lines, then the labels (coin and
   *  count stay). Tells the page how many rows are in use, so the panels below the rail
   *  open under its last row (body[data-alert-rows]). */
  function _fit(rail) {
    rail.classList.remove('alert-rail--nosub', 'alert-rail--compact');
    _width = rail.offsetWidth;
    let rows = rail.hidden ? 0 : _rows(rail);
    if (rows > MAX_ROWS) { rail.classList.add('alert-rail--nosub'); rows = _rows(rail); }
    if (rows > MAX_ROWS) { rail.classList.add('alert-rail--compact'); rows = _rows(rail); }
    document.body.setAttribute('data-alert-rows', String(Math.max(1, Math.min(rows, MAX_ROWS))));
  }

  // ── muted (the user, 2026-12-20): a right-click on a routine chip, or on its line in the End Turn check (held, on a
  // phone), leaves it out for ten turns or for good; kept with the campaign: G.mutedAlerts = { id: the turn it comes
  // back, 0 never }. A threat, or what wants an answer, is never muted. ──
  const MUTE_TURNS = 10;
  const _isMuted = id => { const M = G.mutedAlerts, t = M && M[id]; return t != null && (!t || t > G.turn); };
  const mutedIds = () => Object.keys((G && G.mutedAlerts) || {}).filter(_isMuted);
  const _mutable = id => _all().some(it => it.id === id && it.kind === 'todo');
  function mute(id, turns) {
    if (!G.mutedAlerts) G.mutedAlerts = {};
    G.mutedAlerts[id] = turns ? G.turn + turns : 0;
    refresh();
  }
  function unmuteAll() { G.mutedAlerts = {}; refresh(); }
  const collect = () => _all().filter(it => it.kind !== 'todo' || !_isMuted(it.id));

  let _menu = null;
  function _closeMenu() { if (!_menu) return; _menu.remove(); _menu = null; if (II.nav) II.nav.unregisterLayer('alerts:menu'); }
  /** The menu at a chip or a line: Mute for 10 turns · Mute · Show muted (n). after: what else redraws. */
  function menu(id, x, y, after) {
    _closeMenu();
    const n = mutedIds().length, can = _mutable(id);
    if (!can && !n) return false;
    _menu = document.createElement('div');
    _menu.className = 'alert-menu';
    _menu.setAttribute('role', 'menu');
    const b = (act, word) => '<button type="button" role="menuitem" data-mute="' + act + '">' + word + '</button>';
    _menu.innerHTML = (can ? b('10', 'Mute for ' + MUTE_TURNS + ' turns') + b('all', 'Mute') : '') + (n ? b('show', 'Show muted · ' + n) : '');
    document.body.appendChild(_menu);
    _menu.style.left = Math.min(x, innerWidth - _menu.offsetWidth - 8) + 'px';
    _menu.style.top = Math.min(y, innerHeight - _menu.offsetHeight - 8) + 'px';
    _menu.addEventListener('click', e => {
      const act = e.target.closest('[data-mute]');
      if (!act) return;
      const k = act.getAttribute('data-mute');
      _closeMenu();
      if (k === 'show') unmuteAll(); else mute(id, k === '10' ? MUTE_TURNS : 0);
      if (after) after();
    });
    if (II.nav) II.nav.registerLayer('alerts:menu', { priority: II.nav.NAV_PRI.NESTED_POPOVER, isOpen: () => !!_menu, close: _closeMenu, label: 'Reminder' });
    return true;
  }
  document.addEventListener('pointerdown', e => { if (_menu && !_menu.contains(e.target)) _closeMenu(); }, true);

  function refresh() {
    const rail = document.getElementById('alert-rail');
    if (!rail) return;
    const items = collect();
    const html = items.slice().sort((a, b) => _rank(a) - _rank(b)).map(_chipHtml).join('');
    rail.hidden = !items.length;
    document.body.classList.toggle('has-alerts', items.length > 0);
    if (html !== _html) { _html = html; rail.innerHTML = html; _fit(rail); }
    else if (!rail.hidden && rail.offsetWidth !== _width) _fit(rail);   // the pill grew or shrank (its numbers changed)
  }

  const _rail = document.getElementById('alert-rail');
  if (_rail) {
    _rail.addEventListener('click', e => {
      const chip = e.target.closest && e.target.closest('[data-alert]');
      if (chip) go(chip.getAttribute('data-alert'));
    });
    _rail.addEventListener('contextmenu', e => {
      const chip = e.target.closest && e.target.closest('[data-alert]');
      if (!chip) return;
      e.preventDefault();
      const b = chip.getBoundingClientRect();
      menu(chip.getAttribute('data-alert'), b.left, b.bottom + 4);
    });
    // held on a phone (mobile-ui.js sends the press as a mouse event of its own; a tap's are the browser's)
    const held = on => e => { const chip = !e.isTrusted && e.target.closest && e.target.closest('.alert-chip'); if (chip) chip.classList.toggle('is-held', on); };
    _rail.addEventListener('mouseover', held(true));
    _rail.addEventListener('mouseout', held(false));
    window.addEventListener('resize', () => _fit(_rail));
  }

  // the left pill changed its width (topbar.js _fitTopbar): the chips' rows again
  const fit = () => { if (_rail && !_rail.hidden && _rail.offsetWidth !== _width) _fit(_rail); };

  II.alerts = Object.assign(II.alerts || {}, { collect, refresh, fit, go, menu, mutedIds, unmuteAll, citiesToBuild, openCity: _openCity, _chip: _chipHtml,   // (docs/mockups/topbar-marks/rail.html: every chip)
    focus: id => { const r = R(id); if (r) _focusRegion(r); },
    focusArmy: id => { const a = G.armies && G.armies[id]; if (a) _focusArmy(a); } });
})();

;
// js/map-terrain.js
// ─────────────────────────────────────────────────────────────────────────────
// map-terrain.js — the campaign map's ground, baked as pixel art from data
// (campaign map v2 Phase 1, docs/features/Implemented/campaign-map-v2.md). II.mapTerrain.
//
// The art grid: MAP_ART_W × MAP_ART_H (data-world.js); at first one art pixel per source pixel of
// the old painting (1672×941). The bake reads only data: MAP_GROUND (assets/map-ground-v3.js — the mask's land/water/impassable
// classes, real rivers and ranges, colour grids, the biome), else REGION_SHAPES and
// NODES + the TERRAIN_*_PROVINCES sets (desert / forest provinces) for the biome, and MOUNTAIN_PASSES (data-world.js: the tracks through a range a link crosses,
// each in a notch of valley floor). It runs once, lazily, on the first draw; nothing here runs per frame
// except one drawImage. The painting is the fallback if the bake can't run.
// One turn is one season (Phase 6): the same bake in the season's look (SEASON_LOOKS; summer
// is the plain ground), the next season's baked ahead while the browser is idle.
//
// Drawn nearest-neighbour from 1.75 device px per art px up (zoom is free, so art pixels
// come out slightly uneven between whole scales), pinned to whole device pixels when the
// scale happens to be whole (to half a device px across the grid); filtered below that (the
// fit view). The pure bake also runs in node for the mock-ups
// (docs/mockups/campaign-map-v2/mock-phase1.js).
//
// Loads before map.js with the other split map files; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, N = W * H;

  // The ground palette (chosen 2026-10-22: warm, SNES-style greens and golds).
  const PALETTE = {
    land: ['#4f8a2e', '#74a33a', '#a3b043', '#d0b555', '#e0c06e'], rock: '#957652', snow: '#fff8ec',
    tree: '#2f6a24', treeLit: '#4f9032', conifer: '#1f4f26', coniferLit: '#357038', trunk: '#5a3a1c',
    river: '#2f86c4', dune: '#ecc77c', duneShade: '#c3914a',
    water: { foam: '#d8f4ec', shallow: '#3fb2c4', mid: '#1f74b2', deep: '#16508e', abyss: '#123d75', glint: '#9ad8ec' },
    wildDim: 0.82, wildSat: 0.8,
  };

  // The seasons (campaign map v2 Phase 6, chosen 2026-10-24 from the round-4 mock-ups): one turn is
  // one season (season(), utils.js); Summer is the ground above, the others the same bake with
  // pal.season — tone (+ drier, − greener; toneSouth the south's extra share), flowers (meadow
  // specks), treeLit (spring's fresh leaves), autumn (the share of broadleaf trees turned), snow
  // { line, span (the northern cover: none at line, full span px north of it), range (how deep into
  // a range the snow starts), southK (how much deeper in the south), rangeLine (no snow on a range
  // south of it), caps (± the peaks' caps), mix }, ice (the northern rivers frozen).
  const SEASON_LOOKS = {
    // greener (the south most: the Mediterranean's green spring), flowers in the meadows, fresh
    // leaves; late snow on the ranges and in the far north
    spring: { tone: -0.7, toneSouth: 1, flowers: 0.02, treeLit: [108, 178, 60], snow: { line: 90, span: 60, range: 2.5, southK: 16, rangeLine: 470, caps: 0, mix: 0.74 } },
    // drier and browner, the broadleaf woods gold, orange and red; the first snow on the highest cores
    autumn: { tone: 0.45, toneSouth: -0.3, autumn: 0.7, snow: { line: 0, span: 0, range: 5, southK: 20, rangeLine: 420, caps: -1, mix: 0.72 } },
    // the cover from the Alps' line north, thicker northward; the ranges white, the caps bigger
    winter: { snow: { line: 320, span: 170, range: 1, southK: 11, rangeLine: 580, caps: 1, mix: 0.84 }, ice: true },
  };

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const bay = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const clamp01 = v => v < 0 ? 0 : (v > 1 ? 1 : v);
  const smooth = t => t * t * (3 - 2 * t);
  const noise = (x, y, s) => {
    const ix = Math.floor(x / s), iy = Math.floor(y / s), fx = smooth(x / s - ix), fy = smooth(y / s - iy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  // A season's northern snow cover at an art px (0..1): none at its line, full its span north of it. The
  // bake lays its snow by this, and battles read it (snowAt, iceAt) so a field lies as the map draws it.
  // (The seasons' lines are latitudes: rows of the first art grid, 1672 × 941, read at any grid — px / MAP_ART_SCALE.)
  const northCover = (SN, x, y) => SN && SN.span ? clamp01((SN.line + (noise(x / MAP_ART_SCALE + 300, 7, 120) - 0.5) * 70 - y / MAP_ART_SCALE) / SN.span) : 0;
  const lookOf = k => SEASON_LOOKS[String(k || '').toLowerCase()] || null;

  function b64(s) {
    const bin = atob(s), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // A per-px grid from base64 runs (one byte per run: value << 6 | length) — the mask's classes, a baked biome.
  function decodeRuns(s) {
    const runs = b64(s), out = new Uint8Array(N);
    let i = 0;
    for (let k = 0; k < runs.length; k++) { const v = runs[k] >> 6, n = runs[k] & 63; out.fill(v, i, i + n); i += n; }
    return out;
  }
  const decodeMask = ground => decodeRuns(ground.mask);

  // Chamfer (1, √2) distance from every pixel to the nearest pixel where target(i) holds. A step
  // of the bake (it yields between row bands; yield* it for the distances).
  function* chamfer(target) {
    const d = new Float32Array(N), D = 1.4142;
    for (let i = 0; i < N; i++) {
      if (!(i & 0x3ffff)) yield;
      d[i] = target(i) ? 0 : 1e9;
    }
    let v, u;
    for (let y = 0; y < H; y++) {
      if (!(y & 63)) yield;
      for (let x = 0; x < W; x++) {
        const i = y * W + x; v = d[i];
        if (x > 0 && (u = d[i - 1] + 1) < v) v = u;
        if (y > 0) {
          if ((u = d[i - W] + 1) < v) v = u;
          if (x > 0 && (u = d[i - W - 1] + D) < v) v = u;
          if (x < W - 1 && (u = d[i - W + 1] + D) < v) v = u;
        }
        d[i] = v;
      }
    }
    for (let y = H - 1; y >= 0; y--) {
      if (!(y & 63)) yield;
      for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x; v = d[i];
        if (x < W - 1 && (u = d[i + 1] + 1) < v) v = u;
        if (y < H - 1) {
          if ((u = d[i + W] + 1) < v) v = u;
          if (x < W - 1 && (u = d[i + W + 1] + D) < v) v = u;
          if (x > 0 && (u = d[i + W - 1] + D) < v) v = u;
        }
        d[i] = v;
      }
    }
    return d;
  }

  // Even-odd scanline fill of a ring (flat x,y list in art px), clipped to the grid.
  function fillRing(pts, out, val) {
    const n = pts.length / 2;
    let y0 = H, y1 = 0;
    for (let k = 0; k < n; k++) { y0 = Math.min(y0, pts[k * 2 + 1]); y1 = Math.max(y1, pts[k * 2 + 1]); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++) {
      const sy = y + 0.5, xs = [];
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ax = pts[j * 2], ay = pts[j * 2 + 1], bx = pts[i * 2], by = pts[i * 2 + 1];
        if ((ay > sy) !== (by > sy)) xs.push(ax + (sy - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) out.fill(val, y * W + Math.max(0, Math.ceil(xs[k] - 0.5)), y * W + Math.max(0, Math.min(W, Math.ceil(xs[k + 1] - 0.5))));
    }
  }

  // Province terrain per pixel (0 none, 1 open, 2 forest, 3 desert) from the region
  // each pixel lies in. shapes: REGION_SHAPES (normalised rings); nodes: NODES.
  function biomeRaster(shapes, nodes, desert, forest) {
    const out = new Uint8Array(N), provOf = {};
    nodes.forEach(n => { provOf[n.id] = n.province; });
    for (const id in shapes) {
      const shp = shapes[id], prov = provOf[id];
      const b = desert.has(prov) ? 3 : (forest.has(prov) ? 2 : 1);
      const rings = (Array.isArray(shp[0]) && typeof shp[0][0] === 'number') ? [shp] : shp;
      rings.forEach(r => {
        const flat = new Float32Array(r.length * 2);
        r.forEach((p, k) => { flat[k * 2] = p[0] * W; flat[k * 2 + 1] = p[1] * H; });
        fillRing(flat, out, b);
      });
    }
    return out;
  }

  // Impassable pieces (class 2) that touch the map edge or are mostly ringed by sea are
  // the out-of-play wilds (the north, the Sahara, Arabia, Ireland); the rest are ranges.
  // A step of the bake, as chamfer.
  function* classifyImpassable(cls) {
    const wild = new Uint8Array(N), seen = new Uint8Array(N), comp = new Int32Array(N);
    const look = (j, st) => { if (cls[j] === 2) { if (!seen[j]) { seen[j] = 1; comp[st.n++] = j; } return 0; } return cls[j] === 0 ? 2 : 1; };
    let work = 0;
    for (let s = 0; s < N; s++) {
      if (!(s & 0xffff)) yield;
      if (cls[s] !== 2 || seen[s]) continue;
      // comp doubles as the stack: entries below head are done, head..n are queued
      const st = { n: 1 }; comp[0] = s; seen[s] = 1;
      let edge = false, rim = 0, rimSea = 0;
      for (let head = 0; head < st.n; head++) {
        if (!(++work & 0x3fff)) yield;
        const i = comp[head], x = i % W, y = (i / W) | 0;
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
        const r = [x > 0 ? look(i - 1, st) : 0, x < W - 1 ? look(i + 1, st) : 0, y > 0 ? look(i - W, st) : 0, y < H - 1 ? look(i + W, st) : 0];
        for (let k = 0; k < 4; k++) if (r[k]) { rim++; if (r[k] === 2) rimSea++; }
      }
      if (edge || rimSea > rim * 0.4) for (let k = 0; k < st.n; k++) wild[comp[k]] = 1;
    }
    return wild;
  }

  // The bake: MAP_GROUND + the biome raster → RGBA bytes (W×H), in pal.season's look (none: summer).
  // bakeSteps is the bake a few ms at a time — a generator that yields between row bands and
  // returns the bytes — so the next season can be baked while the browser is idle.
  const runSteps = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
  const bake = (ground, biome, pal) => runSteps(bakeSteps(ground, biome, pal));
  function* bakeSteps(ground, biome, pal) {
    const P = {
      land: pal.land.map(hex), rock: hex(pal.rock), snow: hex(pal.snow), tree: hex(pal.tree), treeLit: hex(pal.treeLit),
      conifer: hex(pal.conifer), coniferLit: hex(pal.coniferLit), trunk: hex(pal.trunk), river: hex(pal.river),
      dune: hex(pal.dune), duneShade: hex(pal.duneShade),
    };
    const WATER = {}; for (const k in pal.water) WATER[k] = hex(pal.water[k]);
    // the bake's on/off grids, a bit a px (a read past the grid's end is off, as an array's was)
    const bits = () => new Uint8Array((N + 7) >> 3);
    const bOn = (b, i) => { b[i >> 3] |= 1 << (i & 7); }, bIs = (b, i) => (b[i >> 3] >> (i & 7)) & 1;
    // (The bake holds a dozen W × H grids: each is made when it is first wanted and let go after its last use, so
    // the season baked ahead never holds them all at once — at the 2× art grid 168 MB at its height before, 105 now.)
    const cls = typeof MAP_GROUND !== 'undefined' && ground === MAP_GROUND ? classes() : decodeMask(ground);
    const wild = yield* classifyImpassable(cls);
    const isLand = i => cls[i] !== 0;

    // Real-geography ranges: 1 mountains, 2 hills, 3 sand sea.
    const KIND = { m: 1, h: 2, e: 3 };
    let rangeKind = new Uint8Array(N), rangeDens = new Uint8Array(N);
    ground.ranges.forEach(r => { if (r.k !== 'm') fillRing(r.pts, rangeKind, KIND[r.k]); });
    yield;
    ground.ranges.forEach(r => { if (r.k === 'm') { fillRing(r.pts, rangeKind, 1); fillRing(r.pts, rangeDens, Math.round((r.d == null ? 1 : r.d) * 255)); } });
    yield;
    // mtn: 2 = the game's impassable ranges (mask class 2, holes in the territories:
    // peaks packed edge to edge so they read as a wall); 1 = real-geography highlands
    // (generous range areas: peaks follow ridge lines and thicken toward the core).
    const mtn = new Uint8Array(N);
    for (let i = 0; i < N; i++) mtn[i] = !isLand(i) ? 0 : (cls[i] === 2 && !wild[i]) ? 2 : (rangeKind[i] === 1 ? 1 : 0);
    let mtnDepth = yield* chamfer(i => !mtn[i]);      // inside a range → distance to its edge

    // Coarse colour grids, bilinear.
    const GT = b64(ground.tone), GF = b64(ground.forest), GR = b64(ground.relief);
    const gs = (arr, x, y) => {
      const fx = (x + 0.5) / ground.cell - 0.5, fy = (y + 0.5) / ground.cell - 0.5;
      const x0 = Math.max(0, Math.min(ground.gw - 1, Math.floor(fx))), y0 = Math.max(0, Math.min(ground.gh - 1, Math.floor(fy)));
      const x1 = Math.min(ground.gw - 1, x0 + 1), y1 = Math.min(ground.gh - 1, y0 + 1), tx = clamp01(fx - x0), ty = clamp01(fy - y0);
      const a = arr[y0 * ground.gw + x0], b = arr[y0 * ground.gw + x1], c = arr[y1 * ground.gw + x0], d = arr[y1 * ground.gw + x1];
      return (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty) / 255;
    };

    // Ridged noise: 1 along winding crest lines, falling off between them.
    const ridge = (x, y) => 1 - Math.abs(2 * noise(x + 77, y + 33, 11) - 1);
    const core = i => clamp01((mtnDepth[i] - 1) / 9);
    const dens = i => (rangeDens[i] || 255) / 255;
    const isPeak = (x, y, i) => mtn[i] === 2 || ridge(x, y) > 0.8 - 0.32 * core(i) * dens(i) + (1 - dens(i)) * 0.12;

    // The season (SEASON_LOOKS): the snow by depth into a range — much deeper in the south — and a
    // dithered cover from the season's line north; the peaks' caps; the tone; spring's flowers and
    // leaves, autumn's woods; the northern rivers frozen. With none, nothing here touches a px.
    const SE = pal.season, SN = SE && SE.snow, ICE = [200, 224, 238];
    const north = (x, y) => northCover(SN, x, y), south = y => clamp01((y / MAP_ART_SCALE - 360) / 300);
    const rangeLat = y => clamp01((SN.rangeLine - y / MAP_ART_SCALE) / 60);            // no snow on a range south of the season's line
    const capOf = (h, y) => !SN || y / MAP_ART_SCALE > Math.min(690, SN.rangeLine + 40) ? -1 : h - 2 - Math.round(south(y) * 2.5) + (SN.caps || 0);
    function snowOn(c, x, y, i) {
      const n = north(x, y), cover = n > 0 ? n * 0.95 + (noise(x + 5, y + 9, 22) - 0.5) * 0.3 : 0;
      const rng = mtn[i] && !bIs(notch, i) && y / MAP_ART_SCALE < 690 ? clamp01((mtnDepth[i] - SN.range - south(y) * SN.southK) / 4) * (mtn[i] === 2 ? 1 : 0.75) * rangeLat(y) : 0;
      const on = (cover > 0.05 && cover > bay(x, y)) || (rng > 0.2 && rng > bay(x, y));   // a range's snow: no stray speckle under a fifth
      return on ? mix(c, P.snow, SN.mix + 0.12 * noise(x, y, 4)) : c;
    }
    const FLOWERS = [[240, 184, 200], [246, 242, 226], [240, 214, 84], [206, 150, 214]];
    const AUTUMN = [[[222, 164, 52], [176, 114, 34]], [[214, 116, 42], [158, 76, 30]], [[182, 70, 42], [124, 46, 32]]];
    const temperate = y => { const r = y / MAP_ART_SCALE; return clamp01((r - 110) / 60) * clamp01((640 - r) / 90); };   // rows of the 1× grid: latitudes
    // a broadleaf tree's [lit, dark, top] in the season
    function treeCols(x, y) {
      let lit = SE && SE.treeLit ? SE.treeLit : P.treeLit, dark = P.tree;
      if (SE && SE.autumn && hash(x + 3, y + 7) < SE.autumn * temperate(y)) [lit, dark] = AUTUMN[Math.floor(hash(y, x + 5) * 3)];
      return [lit, dark, SN && north(x, y) > bay(x, y) ? P.snow : lit];
    }

    const BANDS = [[2.6, WATER.shallow], [7, WATER.mid], [16, WATER.deep], [1e9, WATER.abyss]];
    function water(x, y, d) {
      if (d <= 1.2) return WATER.foam;
      let k = 0; while (d > BANDS[k][0]) k++;
      const lo = k ? BANDS[k - 1][0] : 1.2, t = (d - lo) / ((BANDS[k][0] === 1e9 ? 30 : BANDS[k][0]) - lo);
      let c = BANDS[k][1];
      if (k > 0 && t < 0.35 && bay(x, y) > t / 0.35) c = BANDS[k - 1][1];        // dithered band edge
      if (k >= 2 && hash(x >> 2, y) < 0.035 && (x & 3) < 2) c = WATER.glint;     // wave flecks
      return c;
    }

    // ── the passes (data-world.js MOUNTAIN_PASSES): where a link crosses a range, a track through a
    // notch in it: the ground within 3 px of the way a valley floor (no rock, no range snow), no peak, hill or
    // tree standing on the way or the px beside it; the track itself is drawn after them ──
    const passWays = [], onWay = bits(), passBoxes = [];
    let notch = bits(), clear = bits();
    const lineTo = (x0, y0, x1, y1, add) => {                       // Bresenham, both ends included
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        add(x0, y0);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    };
    if (typeof MOUNTAIN_PASSES !== 'undefined') MOUNTAIN_PASSES.forEach(([, , p]) => {
      const way = [], add = (x, y) => { const i = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && way[way.length - 1] !== i) way.push(i); };
      for (let k = 2; k < p.length; k += 2) lineTo(p[k - 2], p[k - 1], p[k], p[k + 1], add);
      const box = [W, H, 0, 0];
      for (const i of way) {
        const x = i % W, y = (i / W) | 0;
        bOn(onWay, i);
        box[0] = Math.min(box[0], x - 1); box[1] = Math.min(box[1], y - 1); box[2] = Math.max(box[2], x + 1); box[3] = Math.max(box[3], y + 1);
        for (let yy = Math.max(0, y - 3); yy <= Math.min(H - 1, y + 3); yy++) for (let xx = Math.max(0, x - 3); xx <= Math.min(W - 1, x + 3); xx++) {
          bOn(notch, yy * W + xx);
          if (Math.abs(yy - y) <= 1 && Math.abs(xx - x) <= 1) bOn(clear, yy * W + xx);
        }
      }
      passWays.push(way); passBoxes.push(box);
    });
    // ── the fords (data-game.js RIVER_CROSSINGS, campaign-terrain.md §4a): where an attack's march meets a
    // drawn river, a short way across it along the march, kept clear as a pass's is; several crossings at
    // one spot are one ford. Drawn with the passes' tracks, below ──
    const fordWays = [], FORD = 4;
    if (typeof RIVER_CROSSINGS !== 'undefined' && typeof NODES !== 'undefined') {
      const town = {}, spots = [];
      NODES.forEach(n => { town[n.id] = n; });
      RIVER_CROSSINGS.forEach(([a, b, , x, y]) => {
        const A = town[a], B = town[b];
        if (!A || !B || spots.some(s => Math.abs(s[0] - x) <= 4 * MAP_ART_SCALE && Math.abs(s[1] - y) <= 4 * MAP_ART_SCALE)) return;
        spots.push([x, y]);
        const dx = (B.fx - A.fx) * W, dy = (B.fy - A.fy) * H, L = Math.hypot(dx, dy) || 1;
        const ox = Math.round(dx / L * FORD), oy = Math.round(dy / L * FORD), way = [], box = [W, H, 0, 0];
        lineTo(x - ox, y - oy, x + ox, y + oy, (px, py) => { if (px >= 0 && py >= 0 && px < W && py < H) way.push(py * W + px); });
        for (const i of way) {
          const px = i % W, py = (i / W) | 0;
          bOn(onWay, i);
          box[0] = Math.min(box[0], px - 1); box[1] = Math.min(box[1], py - 1); box[2] = Math.max(box[2], px + 1); box[3] = Math.max(box[3], py + 1);
          for (let yy = Math.max(0, py - 1); yy <= Math.min(H - 1, py + 1); yy++) for (let xx = Math.max(0, px - 1); xx <= Math.min(W - 1, px + 1); xx++) bOn(clear, yy * W + xx);
        }
        fordWays.push(way); passBoxes.push(box);
      });
    }
    // The ranges, kept for the battles' far hills (rangeSnowAt; set at the bake's end): a px's depth into a range ×4
    // (to 127), +128 on a wall; 0 off a range or in a pass's notch. The same in every season.
    const RD = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (mtn[i] && !bIs(notch, i)) RD[i] = Math.min(127, Math.round(mtnDepth[i] * 4)) | (mtn[i] === 2 ? 128 : 0);
    // does a glyph whose px fill (x0, y0)–(x1, y1) stand on a pass's way?
    const inNotch = (x0, y0, x1, y1) => {
      if (!passBoxes.some(b => x1 >= b[0] && x0 <= b[2] && y1 >= b[1] && y0 <= b[3])) return false;
      for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) if (bIs(clear, y * W + x)) return true;
      return false;
    };

    // ── base layer: the water by its distance to land, then (that let go) the land by its distance to water ──
    const pix = new Uint8ClampedArray(N * 3);
    const setC = (i, c) => { pix[i * 3] = c[0]; pix[i * 3 + 1] = c[1]; pix[i * 3 + 2] = c[2]; };
    const getC = i => [pix[i * 3], pix[i * 3 + 1], pix[i * 3 + 2]];
    const riverPx = bits();
    let dW = yield* chamfer(isLand);                  // water px → distance to land
    for (let y = 0; y < H; y++) {
      if (!(y & 3)) yield;
      for (let x = 0; x < W; x++) { const i = y * W + x; if (!isLand(i)) setC(i, water(x, y, dW[i])); }
    }
    dW = null;
    let dL = yield* chamfer(i => !isLand(i));         // land px → distance to water
    for (let i = 0; i < N; i++) if (dL[i] > 0 && dL[i] < 1.5) dL[i] = 1;
    for (let y = 0; y < H; y++) {
      if (!(y & 3)) yield;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!isLand(i)) continue;
        let f = gs(GT, x, y) * 4 + (noise(x, y, 9) - 0.5) * 1.4;
        if (biome[i] === 3) f += 0.3 - Math.pow(clamp01(1 - (dL[i] - 2) / 22), 0.6) * 2.4;   // desert, but a green coastal strip
        else if (biome[i] === 2) f -= 0.4;
        if (SE && SE.tone && biome[i] !== 3) f += SE.tone * (1 + (SE.toneSouth || 0) * south(y));
        f = Math.max(0, Math.min(4, f));
        const lo = Math.min(3, Math.floor(f));
        let c = (f - lo > bay(x, y)) ? P.land[lo + 1] : P.land[lo];
        if (mtn[i] && !bIs(notch, i)) {                                 // rock shows through toward the crest
          const t = mtn[i] === 2 ? clamp01((mtnDepth[i] - 1) / 6) * 0.75 : clamp01((ridge(x, y) - 0.45) * 1.6) * (0.25 + 0.6 * core(i));
          if (t > bay(x + 1, y + 2)) c = mix(P.rock, P.land[3], noise(x, y, 9) * 0.5);
        }
        if (SN) c = snowOn(c, x, y, i);
        if (SE && SE.flowers && !mtn[i] && biome[i] !== 3 && dL[i] > 2 && hash(x * 7 + 3, y * 13 + 1) < SE.flowers * temperate(y)) c = FLOWERS[Math.floor(hash(x + 1, y * 3) * 4)];
        const k = dL[i] === 1 ? 0.62 : (dL[i] === 2 ? 0.86 : 1);  // the dark coast line
        pix[i * 3] = c[0] * k; pix[i * 3 + 1] = c[1] * k; pix[i * 3 + 2] = c[2] * k;
      }
    }
    // from here the land's distance to water is only held against whole px: kept in a byte (d ≥ c ⇔ ⌊d⌋ ≥ c)
    let dL8 = new Uint8Array(N);
    for (let i = 0; i < N; i++) dL8[i] = dL[i] >= 255 ? 255 : Math.floor(dL[i]);
    dL = null; notch = null;

    // ── rivers: Bresenham, w px across (the extra px right of a steep step, below a flat one) ─────────
    const plot = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; if (!isLand(i)) return; setC(i, SE && SE.ice && north(x, y) > 0.55 ? ICE : P.river); bOn(riverPx, i); };
    ground.rivers.forEach(r => {
      const p = r.pts, n = p.length / 2, lo = -((r.w - 1) >> 1), hi = r.w >> 1;
      for (let k = 1; k < n; k++) {
        let x0 = p[k * 2 - 2], y0 = p[k * 2 - 1]; const x1 = p[k * 2], y1 = p[k * 2 + 1];
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, steep = dx < -dy;
        let err = dx + dy;
        for (;;) {
          for (let d = lo; d <= hi; d++) { if (steep) plot(x0 + d, y0); else plot(x0, y0 + d); }
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; x0 += sx; }
          if (e2 <= dx) { err += dx; y0 += sy; }
        }
      }
    });
    const nearRiver = (x, y) => { for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H && bIs(riverPx, yy * W + xx)) return true; return false; };

    // ── glyphs (hills, trees, dunes, mountains), drawn back to front ───────
    const glyphs = [];
    const okGround = (x, y, clear) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const i = y * W + x;
      return isLand(i) && mtn[i] !== 2 && !(mtn[i] === 1 && isPeak(x, y, i)) && dL8[i] >= clear && !nearRiver(x, y);
    };
    // Hills: named uplands, the foothills of every wall, highland between ridges, and
    // the painting's relief (but not on open sand, where its shading is dune ripple).
    let mtnNear = yield* chamfer(i => mtn[i] === 2);  // outside a wall → distance to it (the foothills; the hills alone)
    for (let gy = 0; gy < H; gy += 5) {
      if (!(gy % 80)) yield;
      for (let gx = (gy / 5) % 2 ? 3 : 0; gx < W; gx += 6) {
        const x = gx + Math.floor(hash(gx, gy) * 4) - 2, y = gy + Math.floor(hash(gy, gx) * 3) - 1;
        if (!okGround(x, y, 4) || inNotch(x - 3, y - 2, x + 2, y)) continue;
        const i = y * W + x;
        let p = (wild[i] || biome[i] === 3) && gs(GT, x, y) > 0.74 ? 0 : clamp01((gs(GR, x, y) - 0.4) * 1.3);
        if (rangeKind[i] === 2) p = Math.max(p, 0.6);
        if (mtn[i] === 1) p = Math.max(p, (0.4 + 0.35 * core(i)) * dens(i));
        if (mtnNear[i] <= 6) p = Math.max(p, 0.75 - mtnNear[i] * 0.08);
        if (hash(x + 11, y + 5) < p) glyphs.push({ t: 'hill', x, y });
      }
    }
    mtnNear = null;
    // Trees: by the painting's woodland, in clumps with clearings, more in forest
    // provinces, few in desert ones; conifers up north.
    for (let gy = 2; gy < H; gy += 3) {
      if (!((gy - 2) % 48)) yield;
      for (let gx = (gy % 2) * 2; gx < W; gx += 4) {
        const x = gx, y = gy, i = y * W + x;
        if (!okGround(x, y, 3) || inNotch(x - 1, y - 3, x + 1, y)) continue;
        let p = gs(GF, x, y) * 0.9;
        if (biome[i] === 2) p = p * 1.2 + 0.1; else if (biome[i] === 3) p *= 0.1;
        const clump = noise(x + 400, y + 900, 15);
        p *= clump < 0.4 ? 0.12 : (clump > 0.6 ? 1.35 : 0.12 + (clump - 0.4) * 6.15);
        if (hash(x, y) < p) glyphs.push({ t: y / MAP_ART_SCALE < 250 && (wild[i] || biome[i] === 2) && hash(y, x) < 0.6 ? 'conifer' : 'tree', x, y });
      }
    }
    yield;
    // Dunes: great ones in the sand seas, a 15-px field in the sandy wilds, small
    // ones in the playable deserts.
    for (let gy = 0; gy < H; gy += 12) for (let gx = (gy / 12) % 2 ? 14 : 0; gx < W; gx += 28) {
      const x = gx + Math.floor(hash(gx + 3, gy) * 8) - 4, y = gy + Math.floor(hash(gy, gx + 3) * 5) - 2;
      if (!okGround(x, y, 12) || rangeKind[y * W + x] !== 3) continue;
      if (hash(x + 7, y) < 0.85) glyphs.push({ t: 'dune', x, y, L: 10 + Math.floor(hash(x, y + 1) * 3) });
    }
    for (let gy = 0; gy < H; gy += 9) for (let gx = (gy / 9) % 2 ? 10 : 0; gx < W; gx += 20) {
      const x = gx + Math.floor(hash(gx + 5, gy) * 8) - 4, y = gy + Math.floor(hash(gy, gx + 5) * 4) - 2;
      if (!okGround(x, y, 8)) continue;
      const i = y * W + x, sand = gs(GT, x, y);
      if (wild[i] && rangeKind[i] !== 3 && sand > 0.74 && hash(x + 9, y) < (sand - 0.74) * 4) glyphs.push({ t: 'dune', x, y, L: 6 + Math.floor(hash(y, x + 9) * 3) });
    }
    for (let gy = 0; gy < H; gy += 5) for (let gx = (gy / 5) % 2 ? 4 : 0; gx < W; gx += 8) {
      const x = gx + Math.floor(hash(gx + 3, gy) * 4) - 2, y = gy;
      if (!okGround(x, y, 5)) continue;
      const i = y * W + x, sand = gs(GT, x, y);
      if (rangeKind[i] !== 3 && !wild[i] && biome[i] === 3 && sand > 0.78 && hash(x + 7, y) < (sand - 0.78) * 3) glyphs.push({ t: 'dune', x, y, L: 2 });
    }
    // Mountains: peaks sized by how deep into the range they stand.
    for (let gy = 0; gy < H; gy += 4) {
      if (!(gy % 64)) yield;
      for (let gx = (gy / 4) % 2 ? 2 : 0; gx < W; gx += 5) {
        const x = gx + Math.floor(hash(gx, gy) * 5) - 2, y = gy + Math.floor(hash(gy, gx) * 3) - 1;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = y * W + x, d = mtnDepth[i];
        if (!mtn[i] || d < 1.5 || !isPeak(x, y, i)) continue;
        const h = d < 3.5 ? 3 : (d < 7 ? 4 : (hash(x + 7, y + 3) > 0.35 ? 5 : 4));
        if (inNotch(x - h + 1, y - h + 1, x + h - 1, y)) continue;
        glyphs.push({ t: 'mtn', x, y, h });
      }
    }
    glyphs.sort((a, b) => a.y - b.y || a.x - b.x);
    mtnDepth = rangeKind = rangeDens = dL8 = clear = null;   // the glyphs are placed: none of them is read again
    yield;

    const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; if (!isLand(i) || bIs(riverPx, i)) return; setC(i, c); };
    const mtnLit = mix(P.rock, [235, 225, 200], 0.35), mtnDark = shade(P.rock, 0.55), mtnLine = shade(P.rock, 0.35);
    const mtnMid = mix(mtnLit, mtnDark, 0.5), snowShade = mix(P.snow, mtnDark, 0.45);
    for (let n = 0; n < glyphs.length; n++) {
      if (!(n & 4095)) yield;
      const g = glyphs[n], { x, y } = g;
      if (g.t === 'hill') {
        // a low mound lit from the west:  ..LM.. / .LLMD. / LL..DD  (open underside keeps it light)
        const base = getC(y * W + x), lit = mix(base, [255, 248, 222], 0.32), dark = shade(base, 0.64);
        put(x - 1, y - 2, lit); put(x, y - 2, mix(lit, dark, 0.4));
        put(x - 2, y - 1, lit); put(x - 1, y - 1, lit); put(x, y - 1, mix(lit, dark, 0.5)); put(x + 1, y - 1, dark);
        put(x - 3, y, lit); put(x - 2, y, lit); put(x + 1, y, dark); put(x + 2, y, dark);
      } else if (g.t === 'tree') {
        const tc = treeCols(x, y);
        put(x, y - 2, tc[2]); put(x - 1, y - 1, tc[1]); put(x, y - 1, tc[0]); put(x + 1, y - 1, tc[1]); put(x, y, P.trunk);
      } else if (g.t === 'conifer') {
        put(x, y - 3, SN && north(x, y) * 1.3 > bay(x, y) ? P.snow : P.coniferLit); put(x, y - 2, P.coniferLit); put(x - 1, y - 1, P.conifer); put(x, y - 1, P.coniferLit); put(x + 1, y - 1, P.conifer); put(x, y, P.trunk);
      } else if (g.t === 'dune') {
        // a crescent dune 2L+1 px long: a bright crest arching over a shaded lee slope
        const L = g.L, h = Math.max(1, Math.round(L / 3.2)), crest = mix(P.dune, [255, 250, 230], L > 4 ? 0.35 : 0);
        const lee = L > 4 ? shade(P.duneShade, 0.85) : P.duneShade, half = mix(P.duneShade, P.dune, 0.45);
        for (let dx = -L; dx <= L; dx++) {
          const cy = y - Math.round(h * (1 - (dx / L) * (dx / L)));
          const lit = dx < L * 0.15;
          put(x + dx, cy, lit ? (dx < -L * 0.6 ? P.dune : crest) : lee);
          if (!lit) for (let yy = cy + 1; yy <= y; yy++) put(x + dx, yy, yy - cy <= 1 ? lee : half);
        }
      } else {
        // a peak lit from the west, outlined on its flanks; the tallest snow-capped
        const h = g.h;
        for (let dy = 0; dy < h; dy++) for (let dx = -dy; dx <= dy; dx++) {
          let c = dx < 0 ? mtnLit : (dx === 0 ? mtnMid : mtnDark);
          if ((h === 5 && dy <= 1) || dy < capOf(h, y)) c = dx <= 0 ? P.snow : snowShade;
          if (Math.abs(dx) === dy) c = mtnLine;
          put(x + dx, y - h + 1 + dy, c);
        }
      }
    }

    // the passes' tracks: a px of dust each, its shadow (the ground's own colour darkened) below it, or
    // beside it where the track runs down — one side only, so on light ground it reads as one road, not
    // stripes; dotted for its last few px at either end, fading into the foothills
    if (passWays.length || fordWays.length) {
      const dust = mix(P.land[4], [252, 244, 222], 0.6), edged = new Uint8Array(N);
      const shadowOf = (i, x, y) => {
        const s = y + 1 < H && !bIs(onWay, i + W) ? i + W : x + 1 < W && !bIs(onWay, i + 1) ? i + 1 : -1;
        if (s >= 0 && !edged[s]) { edged[s] = 1; put(s % W, (s / W) | 0, shade(getC(s), 0.6)); }
      };
      for (const way of passWays) way.forEach((i, k) => {
        const FADE = Math.min(4, Math.floor(way.length / 6)), end = Math.min(k, way.length - 1 - k), x = i % W, y = (i / W) | 0;
        if (end < FADE && (k & 1)) return;
        if (end >= 2) shadowOf(i, x, y);
        put(x, y, end < FADE ? mix(getC(i), dust, 0.6) : dust);
      });
      // the fords: the same track across the river; where it wades, the river runs pale and shallow, a px
      // either way along it too (on ice, the track runs on over it)
      const shallows = mix(P.river, [226, 236, 222], 0.55), waded = new Uint8Array(N);
      for (const way of fordWays) way.forEach((i, k) => {
        const end = Math.min(k, way.length - 1 - k), x = i % W, y = (i / W) | 0;
        if (bIs(riverPx, i)) {
          if (SE && SE.ice && north(x, y) > 0.55) { setC(i, dust); return; }
          setC(i, shallows); waded[i] = 1;
          for (const j of [i - 1, i + 1, i - W, i + W]) if (bIs(riverPx, j) && !bIs(onWay, j) && !waded[j]) { waded[j] = 1; setC(j, mix(getC(j), shallows, 0.5)); }
          return;
        }
        if (end < 2 && (k & 1)) return;
        if (end >= 1) shadowOf(i, x, y);
        put(x, y, end < 2 ? mix(getC(i), dust, 0.6) : dust);
      });
    }

    glyphs.length = 0;

    // ── the wilds, dimmed (ramping in over ~6 art px); then out ────────────
    // each wild px's dimming as a byte (1 half, 2 full; 0 not wild), its distance to playable land let go before out
    let dTame = yield* chamfer(i => isLand(i) && !wild[i]);   // wild px → distance to playable land
    const wildK = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (wild[i]) { const ramp = clamp01((dTame[i] - 1) / 6); wildK[i] = ramp >= 1 ? 2 : (ramp > bay(i % W, (i / W) | 0) ? 2 : 1); }
    dTame = null;
    const out = new Uint8ClampedArray(N * 4);
    for (let i = 0; i < N; i++) {
      if (!(i & 0xffff)) yield;
      let r = pix[i * 3], g = pix[i * 3 + 1], b = pix[i * 3 + 2];
      if (wildK[i]) {
        const k = wildK[i] === 2 ? 1 : 0.5;
        const grey = r * 0.3 + g * 0.59 + b * 0.11, sat = 1 - (1 - pal.wildSat) * k, dim = 1 - (1 - pal.wildDim) * k;
        r = (grey + (r - grey) * sat) * dim; g = (grey + (g - grey) * sat) * dim; b = (grey + (b - grey) * sat) * dim;
      }
      out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
    }
    _rangeDepth = RD;
    return out;
  }

  // How white the ranges round an art px (x, y) stand in a season (0..1): the bake's own range snow
  // (snowOn's) over the range px within r px, as a share — the Alps white in winter, only their high
  // cores in autumn; a small range counts for less — a battle's far hills wear it (battle-weather.md
  // §7c). 0 before the first bake, and in summer.
  let _rangeDepth = null;
  function rangeSnowAt(x, y, season, r) {
    const L = lookOf(season), SN = L && L.snow;
    if (!SN || !_rangeDepth) return 0;
    r = r || 50 * MAP_ART_SCALE;
    const step = 3 * MAP_ART_SCALE;                                 // the same samples at any art grid
    let sum = 0, n = 0;
    for (let j = -r; j <= r; j += step) for (let i = -r; i <= r; i += step) {
      const px = Math.round(x + i), py = Math.round(y + j);
      if (i * i + j * j > r * r || px < 0 || py < 0 || px >= W || py >= H) continue;
      const v = _rangeDepth[py * W + px];
      if (!v) continue;
      n++;
      if (py / MAP_ART_SCALE >= 690) continue;
      const south = clamp01((py / MAP_ART_SCALE - 360) / 300), lat = clamp01((SN.rangeLine - py / MAP_ART_SCALE) / 60);
      sum += clamp01(((v & 127) / 4 - SN.range - south * SN.southK) / 4) * (v & 128 ? 1 : 0.75) * lat;
    }
    return n ? sum / Math.max(n, 60) : 0;
  }

  // ── in the game ──────────────────────────────────────────────────────────
  // The ground shown is the season's: one turn a season (season(), utils.js). The next turn's is
  // baked ahead, a few ms at a time while the browser is idle (bakeSteps), and the first draw of
  // the turn that brings it swaps it in; not done yet, the draw keeps the last season and the swap
  // follows when it is (drawMap). The living map dissolves it in (map-fx-changes.js). The first
  // ground, and a load or a new campaign in another season, are baked there and then.
  let _canvas = null;
  let _rgba = null;                     // the ground's px (the season shown), kept for the living map's changes
  let _season = '';                     // the season shown: 'spring' | 'summer' | 'autumn' | 'winter'
  let _campaign = null;                 // G.regions at the last draw (a new one: a load, a new campaign)
  let _ahead = null;                    // a season baking: { season, it (its steps), rgba once done, bad, swap }
  let _biome = null;
  let _failed = false;
  let _bakeMs = 0;

  const ready = () => typeof MAP_GROUND !== 'undefined' && typeof REGION_SHAPES !== 'undefined' && typeof NODES !== 'undefined';
  const campaign = () => (typeof G !== 'undefined' && G ? G.regions : null);
  // the season n turns from now
  function seasonAt(n) {
    if (typeof SEASONS === 'undefined') return 'summer';
    const turn = typeof G !== 'undefined' && G && G.turn > 0 ? G.turn : 1;
    return SEASONS[(turn - 1 + n) % 4].toLowerCase();
  }
  const paletteOf = k => (SEASON_LOOKS[k] ? Object.assign({}, PALETTE, { season: SEASON_LOOKS[k] }) : PALETTE);
  // the biome the ground was baked with (campaign map v3), else one from the provinces
  const biome = () => _biome || (_biome = MAP_GROUND.biome ? decodeRuns(MAP_GROUND.biome)
    : biomeRaster(REGION_SHAPES, NODES, window.TERRAIN_DESERT_PROVINCES || new Set(), window.TERRAIN_FOREST_PROVINCES || new Set()));

  // ── the ground made ahead (scripts/map-bake/bake-ground.js, M17) ──
  // Each season's bake ships as a PNG in a script, assets/ground/ground-<season>.js (MAP_GROUND_BAKED[season] =
  // { key, png }): loaded when that season is wanted and decoded off the main thread, it stands for the bake (2–3 s on a
  // desktop, several on a phone). Used only while its key is the game's (groundKey: everything the bake reads); a file
  // missing, older than the map or not decoded in time leaves the bake to run here as before.
  const BAKE_REV = 1;          // the bake's look: bump it with any change to the bake's code, then run bake-ground.js
  let _key = null;
  function groundKey() {
    if (_key) return _key;
    let h = 2166136261;
    const eat = v => { const s = String(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } };
    eat(BAKE_REV); eat(W + 'x' + H); eat(JSON.stringify(PALETTE)); eat(JSON.stringify(SEASON_LOOKS));
    if (typeof MAP_GROUND !== 'undefined') Object.keys(MAP_GROUND).sort().forEach(k => { eat(k); eat(JSON.stringify(MAP_GROUND[k])); });
    if (typeof MOUNTAIN_PASSES !== 'undefined') eat(JSON.stringify(MOUNTAIN_PASSES));
    if (typeof RIVER_CROSSINGS !== 'undefined') eat(JSON.stringify(RIVER_CROSSINGS));
    if (typeof NODES !== 'undefined') NODES.forEach(n => eat(n.id + ':' + n.fx + ',' + n.fy));
    return (_key = (h >>> 0).toString(36) + '.' + BAKE_REV);
  }
  // A file: { key, pal (its colours, RGB bytes, base64), lo, hi (greyscale PNGs, base64, of each px's colour number:
  // its low byte, and past 256 colours its high byte) }. The PNGs decode off the main thread; their bytes are read
  // back and the colours looked up as wanted (fileOf's want).
  const _files = {};           // season → { state: 'loading' | 'decoding' | 'ready' | 'none', rgba, want, convert, go, waiting }
  const b64bytes = s => { const bin = atob(s), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; };
  function* planeOf(bm, g) {    // a decoded greyscale PNG's bytes (its red channel), in steps
    g.clearRect(0, 0, W, H);
    g.drawImage(bm, 0, 0);
    const out = new Uint8Array(N), ROWS = 128;
    for (let y = 0; y < H; y += ROWS) {
      yield;
      const d = g.getImageData(0, y, W, Math.min(ROWS, H - y)).data, at = y * W, n = d.length >> 2;
      for (let i = 0; i < n; i++) out[at + i] = d[i << 2];
    }
    return out;
  }
  function* lookUp(pal, lo, hi) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    const L = yield* planeOf(lo, g), Hi = hi ? yield* planeOf(hi, g) : null;
    c.width = c.height = 0;
    const n = pal.length / 3, colour = new Uint32Array(n), out = new Uint8ClampedArray(N * 4), o32 = new Uint32Array(out.buffer);
    for (let i = 0; i < n; i++) colour[i] = (pal[i * 3] | pal[i * 3 + 1] << 8 | pal[i * 3 + 2] << 16 | 0xff000000) >>> 0;   // RGBA, little-endian
    for (let a = 0; a < N; a += W * 256) {
      yield;
      const e = Math.min(N, a + W * 256);
      if (Hi) for (let i = a; i < e; i++) o32[i] = colour[Hi[i] << 8 | L[i]];
      else for (let i = a; i < e; i++) o32[i] = colour[L[i]];
    }
    return out;
  }
  // want: 0 load and decode only, 1 its colours looked up in an idle moment (off the camera's moves and the turn's
  // replay), 2 looked up as soon as decoded (it is wanted now). Asked again with more, it goes up.
  const WANT_IDLE = 1, WANT_NOW = 2, CONVERT_MS = 5, SOON_MS = 10;   // (the look-up's ms at a time: whole, it was 0.1 s of a phone's each turn)
  function fileOf(k, want) {
    want = want || 0;
    let f = _files[k];
    if (f) {
      if (want > f.want) { f.want = want; if (f.state === 'decoding') f.go(); }
      return f;
    }
    f = _files[k] = { state: 'loading', rgba: null, want, some: null, go: null, idling: false, waiting: [] };
    const settle = st => { f.state = st; f.waiting.splice(0).forEach(fn => fn()); };
    // the look-up, as wanted: now, in an idle moment, or not yet
    f.go = () => {
      if (f.state !== 'decoding') return;
      if (f.want >= WANT_NOW) {
        if (f.soon) return;
        f.soon = true;
        (function step() { if (f.some(SOON_MS)) setTimeout(step, 0); })();
        return;
      }
      if (f.want < WANT_IDLE || f.idling) return;
      f.idling = true;
      // (a share of every frame once begun: by the browser's idle moments alone it took 5 s and more of a slow machine, and a
      // turn ended sooner had the rest in one go)
      const step = () => { if (f.state !== 'decoding' || f.want >= WANT_NOW) return; if (turnBusy()) { setTimeout(step, 400); return; } if (f.some(CONVERT_MS)) requestAnimationFrame(step); };
      idle(step);
    };
    const bitmap = s => createImageBitmap(new Blob([b64bytes(s)], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const decode = () => {
      const all = window.MAP_GROUND_BAKED, d = all && all[k];
      if (all) delete all[k];
      if (!d || d.key !== groundKey()) {
        if (d) console.warn('map-terrain: the ' + k + ' ground file is older than the map — run scripts/map-bake/bake-ground.js; baked here meanwhile');
        settle('none');
        return;
      }
      const pal = b64bytes(d.pal);
      Promise.all([bitmap(d.lo), d.hi ? bitmap(d.hi) : null]).then(([lo, hi]) => {
        f.state = 'decoding';
        // ms of it → true: there is more
        const it = lookUp(pal, lo, hi);
        f.some = ms => {
          if (f.state !== 'decoding') return false;
          const end = performance.now() + ms;
          try {
            let r;
            do r = it.next(); while (!r.done && performance.now() < end);
            if (!r.done) return true;
            f.rgba = r.value; settle('ready');
          } catch (e) { console.warn('map-terrain: the ' + k + ' ground file failed to decode', e); settle('none'); }
          lo.close(); if (hi) hi.close();
          return false;
        };
        f.go();
      }, () => settle('none'));
    };
    if (typeof document === 'undefined' || !document.head || typeof createImageBitmap !== 'function') { settle('none'); return f; }
    const s = document.createElement('script');
    s.src = 'assets/ground/ground-' + k + '.js';
    s.onload = () => { s.remove(); decode(); };
    s.onerror = () => { s.remove(); settle('none'); };
    document.head.appendChild(s);
    return f;
  }
  /** fn once season k's ground file is in (looked up at once, it is wanted now), or known not to be there (at once
   *  if settled). k: a season, else the one now. */
  function whenReady(k, fn) {
    if (typeof k === 'function') { fn = k; k = seasonAt(0); }
    if (_canvas && _season === k && !_files[k]) { fn(); return; }   // (it is the ground shown: its file was let go)
    const f = fileOf(k, WANT_NOW);
    if (f.state === 'loading' || f.state === 'decoding') f.waiting.push(fn); else fn();
  }
  // The first picture's ground, in steps (map-launch.js): its file in, its colours looked up, the canvas.
  function* launchSteps() {
    const f = fileOf(seasonAt(0), 0);
    while (f.state === 'loading') yield 'wait';
    while (f.state === 'decoding' && f.some(2)) yield;
    yield 'big';
    canvas();
  }
  /** The season's turn a few ms at a time (map.js _LAY_STEPS): its ground, not through yet, looked up for ms → true: there is more. */
  function followSome(ms) {
    const k = seasonAt(0), f = _canvas && k !== _season ? _files[k] : null;
    if (f && f.state === 'decoding' && f.some(ms)) return true;
    if (canvas()) follow();
    return false;
  }
  const fileReady = k => !!(_files[k] && _files[k].rgba);
  // Season k's px from its file, if they are in; the file then let go (asked for again, it is loaded again).
  function filePixels(k) {
    const f = _files[k];
    if (!f || !f.rgba) return null;
    delete _files[k];
    return f.rgba;
  }

  // The ground shown (the first: from its file if it is in, else baked now, in the season now).
  function canvas() {
    if (!_canvas && !_failed && ready()) { show(seasonAt(0)); _campaign = campaign(); }
    return _canvas;
  }

  // Shows season k's ground: the one baked ahead, else its file, else the bake ahead's last steps
  // run now, else one baked now.
  function show(k) {
    const t0 = performance.now(), a = _ahead && _ahead.season === k && !_ahead.bad ? _ahead : null;
    _ahead = null;
    _season = k;
    try {
      if (_files[k] && _files[k].state === 'decoding') while (_files[k].some(1e9)) { /* wanted this moment */ }
      const fromFile = a && a.rgba ? null : filePixels(k);
      const rgba = (a && a.rgba) || fromFile || (a && a.it ? runSteps(a.it) : null) || bake(MAP_GROUND, biome(), paletteOf(k));
      const c = _canvas || document.createElement('canvas');
      if (!_canvas) { c.width = W; c.height = H; }
      c.getContext('2d').putImageData(new ImageData(rgba, W, H), 0, 0);
      c.rev = (c.rev || 0) + 1;                       // (painted over in place: map-list.js)
      _canvas = c;
      _rgba = rgba;
      if (!fromFile && (!a || !a.rgba)) {
        _bakeMs = Math.round(performance.now() - t0);
        console.info('map-terrain: the ' + k + ' ground baked in ' + _bakeMs + ' ms');
      }
    } catch (e) {
      if (!_canvas) _failed = true;   // the caller falls back to the painting
      console.warn('map-terrain: bake failed, ' + (_canvas ? 'keeping the last season' : 'drawing the painting instead'), e);
    }
  }

  // The season's turn, at each draw: its ground swapped in once it's baked (a load or a new
  // campaign: baked now), the next one baked ahead.
  function follow() {
    const k = seasonAt(0), regions = campaign();
    if (k !== _season) {
      if (regions !== _campaign || (_ahead && _ahead.season === k && (_ahead.rgba || fileReady(k)))) show(k);
      else ahead(k, true);
    }
    _campaign = regions;
    if (k === _season) ahead(seasonAt(1), false);
  }

  // Bakes season k while the browser is idle; swap: it's wanted now — the map is drawn again when
  // it's done. A bake that fails isn't tried again (the last season stays). A season not wanted yet
  // (the next turn's) waits for the AI's replay and the year's dissolve to end, so its working grids
  // never sit on top of theirs (the end turn's memory peak); nor while the camera moves (II.map.moving): a
  // step of the bake can outlast a frame, and the moves are where a stall shows.
  const idle = fn => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(() => fn({ timeRemaining: () => 8, didTimeout: false }), 40));
  const turnBusy = () => !!((II.aiReplay && II.aiReplay.active && II.aiReplay.active()) ||
    (II.mapFx && II.mapFx._changes && II.mapFx._changes.year && II.mapFx._changes.year()) ||
    (II.map && II.map.moving && II.map.moving()));
  function ahead(k, swap) {
    if (_ahead && _ahead.season === k) { if (swap) { _ahead.swap = true; if (_ahead.file) fileOf(k, WANT_NOW); } return; }
    // its file first (decoded off the main thread); the bake only when there is none
    const f = fileOf(k, swap ? WANT_NOW : WANT_IDLE);
    if (f.state !== 'none') {
      const a = _ahead = { season: k, it: null, rgba: null, bad: false, swap, file: true };
      const then = () => {
        if (_ahead !== a) return;
        if (fileReady(k)) { if (a.swap && typeof drawMap === 'function') drawMap(); return; }
        _ahead = null;
        ahead(k, a.swap);
      };
      if (f.state === 'ready') then(); else f.waiting.push(then);
      return;
    }
    const a = _ahead = { season: k, it: bakeSteps(MAP_GROUND, biome(), paletteOf(k)), rgba: null, bad: false, swap };
    const step = deadline => {
      if (_ahead !== a || a.rgba || a.bad) return;
      if (!a.swap && turnBusy()) { setTimeout(() => idle(step), 400); return; }
      const end = performance.now() + Math.max(deadline.timeRemaining() - 2, deadline.didTimeout ? 6 : 1);
      try {
        let r;
        do r = a.it.next(); while (!r.done && performance.now() < end);
        if (r.done) {
          a.rgba = r.value;
          a.it = null;   // a finished bake let go: its steps' scope held every working grid (~30 MB a map)
          if (a.swap && typeof drawMap === 'function') drawMap();
          return;
        }
      } catch (e) {
        a.bad = true;
        console.warn('map-terrain: the ' + k + ' ground failed to bake', e);
        return;
      }
      idle(step);
    };
    idle(step);
  }

  // Draws an art-grid canvas, its top-left at art px (ax, ay), over the map image's rect in
  // ctx's current (map-space) transform. Every layer on the art grid (map-regions.js) goes
  // through here, so it lands on the ground's pixels at any zoom. s: art px per canvas px (1; the table round the
  // map is drawn at MAP_ART_SCALE, as at the first art grid).
  function blit(ctx, c, ax, ay, s) {
    s = s || 1;
    if (ctx.list) { ctx.picture(c, ax, ay, s); return; }                 // (map-list.js)
    if (II.mapTiles && II.mapTiles.lay(ctx, c, ax, ay, s)) return;   // (with the paint's other layers)
    const t = ctx.getTransform();
    const k = t.a * imgDrawW / W;                       // device px per art px
    ctx.save();
    ctx.imageSmoothingEnabled = k < 1.75;
    const kr = Math.round(k), ky = t.d * imgDrawH / H;
    if (k >= 1.75 && Math.abs(k - kr) * W < 0.5 && Math.abs(ky - kr) * H < 0.5) {
      // A whole scale: pin the art grid to device pixels so every art px is kr × kr. Only when
      // kr is the view's own scale to half a device px across the whole grid: a scale a hair off
      // whole (3.016 at 1080p) pinned at kr put the art up to ~27 px from where the view has it by
      // the map's far edge, so a layer drawn at the true scale (the zoom's preview stretching a
      // pinned frame under the living map's overlay) slid off it — surf on the shroud — and the
      // zoom snapped as it landed.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(c, Math.round(t.e + t.a * imgOffsetX) + ax * kr, Math.round(t.f + t.d * imgOffsetY) + ay * kr, c.width * kr * s, c.height * kr * s);
    } else {
      const sx = imgDrawW / W, sy = imgDrawH / H;
      ctx.drawImage(c, imgOffsetX + ax * sx, imgOffsetY + ay * sy, c.width * sx * s, c.height * sy * s);
    }
    ctx.restore();
  }

  // Draws the ground, in its season. Returns false when there is no ground to draw.
  function draw(ctx) {
    if (!canvas()) return false;
    follow();
    blit(ctx, _canvas, 0, 0);
    return true;
  }

  // The mask's classes per art px (0 water, 1 land, 2 impassable, 3 stray land), or null.
  let _cls = null;
  function classes() {
    if (!_cls && typeof MAP_GROUND !== 'undefined') _cls = decodeMask(MAP_GROUND);
    return _cls;
  }

  // Bake when the browser is next idle (map.js calls this at init, during the intro).
  function prebake() {
    const run = () => { whenReady(seasonAt(0), canvas); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 3000 });
    else setTimeout(run, 500);
  }

  II.mapTerrain = Object.assign(II.mapTerrain || {}, {
    canvas,
    // the ground's px, W×H RGBA (read only; null before the bake) — a new array when the season turns
    pixels: () => (canvas() ? _rgba : null),
    season: () => _season,
    launchSteps,
    // the season's turn, before the paint that shows it (map.js _LAY_STEPS)
    follow: () => { if (canvas()) follow(); },
    followSome,
    draw,
    blit,
    classes,
    // the out-of-play wilds over classes (1 a px), at once: the 3D map's world reads them (map3d-world.js)
    wilds: cls => runSteps(classifyImpassable(cls)),
    prebake,
    // the ground's files (bake-ground.js): their key; fn once a season's is in (or isn't there); load one ahead
    groundKey,
    whenReady,
    prepare: (k, inIdle) => { fileOf(k, inIdle ? WANT_IDLE : 0); },
    seasonOfTurn: t => (typeof SEASONS === 'undefined' ? 'summer' : SEASONS[(Math.max(1, t) - 1) % 4].toLowerCase()),
    bakeMs: () => _bakeMs,
    // the map's snow at an art px in a season ('Winter' or 'winter'), and whether its rivers lie frozen there
    snowAt: (x, y, season) => { const L = lookOf(season); return northCover(L && L.snow, x, y); },
    iceAt: (x, y, season) => { const L = lookOf(season); return !!(L && L.ice) && northCover(L.snow, x, y) > 0.55; },
    // how white the ranges round an art px stand in a season (the bake's range snow, the most within r px)
    rangeSnowAt,
    // pure pieces, for the node mock-ups
    _bake: bake,
    _bakeSteps: bakeSteps,
    _biomeRaster: biomeRaster,
    _decodeRuns: decodeRuns,
    PALETTE,
    SEASON_LOOKS,
  });
})();

;
// js/map-tiles.js
// ─────────────────────────────────────────────────────────────────────────────
// map-tiles.js — a layer on the art grid kept as tiles (docs/features/bigger-map.md, step 1c). II.mapTiles.
//
// A layer is built as before, into a W × H RGBA, and then kept as the T × T squares that hold a px (alpha > 0):
// each square its px (read by the living map's old look, map-fx-changes.js, and the towns' city frames) and its own
// canvas, made at its first draw. A square that hasn't changed since the set before is that set's very tile, so a
// "before" kept beside a layer costs only what changed, an empty square costs nothing, and a square of one colour
// (the shroud's middle) is kept as that colour, its canvas shared. A layer then weighs what it shows, not the map's
// size — the towns, the roads, the war's marks are mostly empty.
//   • from(px, W, H, prev) — the set of a full RGBA (prev: the last set, its unchanged tiles reused);
//   • paint(W, H, prevs, count, fn, only) — sets painted square by square (no full RGBA), only some squares again;
//   • at(set, i), atXY(set, x, y) — px i's tile px (null: nothing there), its offset in them left in O[0];
//   • differs(a, b, x, y) — two sets (null: nothing drawn) at a px; a tile they share never differs;
//   • draw(ctx, set) — the layer as II.mapTerrain.blit drew it whole, px for px: the tiles in view are laid 1:1 on
//     one canvas the layers share (the view's art px and a margin), and that is drawn as the whole layer's canvas
//     was. (Tiles drawn one by one at a scale meet in seams: their edges fall between device px and are blended.)
//   • group(ctx, f) — the layers f draws on ctx (draw() here, II.mapTerrain.blit) laid together at the art's own size and
//     scaled up once: the same px, as the layers share one grid and are drawn nearest; flush(ctx) — what is laid so far
//     drawn now, asked by what draws on ctx itself (a text, a route) before it does.
//   • bytes(set) — what its px weigh (the canvases as much again).
// Loads before the map's layers (map-regions.js and on); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const SH = 7, T = 1 << SH, M = T - 1, TT = T * T;
  const O = new Int32Array(1);

  function from(px, W, H, prev) {
    const tw = Math.ceil(W / T), th = Math.ceil(H / T), tiles = new Array(tw * th).fill(null);
    const p32 = new Uint32Array(px.buffer, px.byteOffset, W * H);
    const reuse = prev && prev.W === W && prev.H === H ? prev.tiles : null;
    let n = 0;
    for (let ty = 0; ty < th; ty++) {
      const y0 = ty * T, y1 = Math.min(H, y0 + T);
      for (let tx = 0; tx < tw; tx++) {
        const x0 = tx * T, x1 = Math.min(W, x0 + T);
        let any = false;
        for (let y = y0; y < y1 && !any; y++) for (let i = y * W + x0, e = y * W + x1; i < e; i++) if (p32[i] >>> 24) { any = true; break; }
        if (!any) continue;
        const k = ty * tw + tx, old = reuse && reuse[k], v = p32[y0 * W + x0];
        let flat = true;                                            // one colour over the whole square (the shroud's middle)
        for (let y = y0; y < y1 && flat; y++) for (let i = y * W + x0, e = y * W + x1; i < e; i++) if (p32[i] !== v) { flat = false; break; }
        n++;
        if (flat) {
          if (old && !old.d32 && old.u === v) tiles[k] = old;
          else tiles[k] = { u: v, u4: new Uint8ClampedArray(new Uint32Array([v]).buffer), d: null, d32: null, c: null, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
          continue;
        }
        const d = new Uint8ClampedArray(TT * 4), d32 = new Uint32Array(d.buffer);
        for (let y = y0; y < y1; y++) d32.set(p32.subarray(y * W + x0, y * W + x1), (y - y0) << SH);
        if (old && old.d32 && same(old.d32, d32)) tiles[k] = old;
        else tiles[k] = { d, d32, c: null, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
    }
    return { W, H, tw, th, tiles, n };
  }
  function same(a, b) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  // Layers painted square by square, never whole: fn(x0, y0, w, h, ds) fills the px of the square at (x0, y0) in each
  // layer's ds[j] (T × T, a row T long, zeroed). only: the squares (indices) to paint, the others kept from prevs[j];
  // null: every square. → a set per layer, each as from() makes of the whole layer.
  // paintSteps: the same, yielding after each square.
  const _sq = [];
  function paint(...a) { const it = paintSteps(...a); let r; do r = it.next(); while (!r.done); return r.value; }
  function* paintSteps(W, H, prevs, count, fn, only) {
    const tw = Math.ceil(W / T), th = Math.ceil(H / T), sets = [];
    for (let j = 0; j < count; j++) {
      const p = prevs && prevs[j] && prevs[j].W === W && prevs[j].H === H ? prevs[j] : null;
      sets.push({ W, H, tw, th, tiles: only && p ? p.tiles.slice() : new Array(tw * th).fill(null), n: 0, p });
    }
    while (_sq.length < count) _sq.push(new Uint8ClampedArray(TT * 4));
    const one = k => {
      const tx = k % tw, ty = (k / tw) | 0, x0 = tx * T, y0 = ty * T, w = Math.min(W, x0 + T) - x0, h = Math.min(H, y0 + T) - y0;
      for (let j = 0; j < count; j++) _sq[j].fill(0);
      fn(x0, y0, w, h, _sq);
      for (let j = 0; j < count; j++) {
        const s = sets[j], old = s.p && s.p.tiles[k], q32 = new Uint32Array(_sq[j].buffer);
        let any = false, flat = true;
        const v = q32[0];
        for (let y = 0; y < h; y++) for (let i = y << SH, e = i + w; i < e; i++) { if (q32[i] >>> 24) any = true; if (q32[i] !== v) flat = false; }
        if (!any) { s.tiles[k] = null; continue; }
        if (flat) {
          s.tiles[k] = old && !old.d32 && old.u === v ? old
            : { u: v, u4: new Uint8ClampedArray(new Uint32Array([v]).buffer), d: null, d32: null, c: null, x: x0, y: y0, w, h };
          continue;
        }
        if (old && old.d32 && same(old.d32, q32)) { s.tiles[k] = old; continue; }
        const d = _sq[j].slice();
        s.tiles[k] = { d, d32: new Uint32Array(d.buffer), c: null, x: x0, y: y0, w, h };
      }
    };
    if (only) for (const k of only) { one(k); yield; }
    else for (let k = 0; k < tw * th; k++) { one(k); yield; }
    for (const s of sets) { s.n = s.tiles.reduce((n, t) => n + (t ? 1 : 0), 0); delete s.p; }
    return sets;
  }

  function at(set, i) {
    return atXY(set, i % set.W, (i / set.W) | 0);
  }
  function atXY(set, x, y) {
    const t = set.tiles[(y >> SH) * set.tw + (x >> SH)];
    if (!t) return null;
    if (!t.d) { O[0] = 0; return t.u4; }                        // one colour: its 4 bytes
    O[0] = (((y & M) << SH) + (x & M)) << 2;
    return t.d;
  }
  // Do sets a and b (null: nothing drawn) differ at px (x, y)? A tile the two share is the same.
  function differs(a, b, x, y) {
    const k = (y >> SH) * (a || b).tw + (x >> SH), ta = a ? a.tiles[k] : null, tb = b ? b.tiles[k] : null;
    if (ta === tb) return false;
    const o = ((y & M) << SH) + (x & M);
    const pa = ta ? (ta.d32 ? ta.d32[o] : ta.u) : 0, pb = tb ? (tb.d32 ? tb.d32[o] : tb.u) : 0;
    return pa !== pb;
  }

  // A tile's canvas: its px on the map (w × h). One colour's squares of a size share one.
  const _flat = new Map();
  function canvasOf(t) {
    if (!t.c) {
      const key = t.d ? null : t.u + '|' + t.w + '|' + t.h;
      if (key && _flat.has(key)) return (t.c = _flat.get(key));
      const img = new ImageData(t.w, t.h), d32 = new Uint32Array(img.data.buffer);
      if (t.d) for (let y = 0; y < t.h; y++) d32.set(t.d32.subarray(y << SH, (y << SH) + t.w), y * t.w);
      else d32.fill(t.u);
      const c = document.createElement('canvas');
      c.width = t.w; c.height = t.h;
      c.getContext('2d').putImageData(img, 0, 0);
      t.c = c;
      if (key) { if (_flat.size > 64) _flat.clear(); _flat.set(key, c); }
    }
    return t.c;
  }

  // The canvas the layers share for a draw, empty: one about the size asked, the last few sizes kept. Small, and cleared
  // whole: a canvas drawn from is copied by the browser when it is next drawn to, all of it, unless all of it is cleared
  // first (one grown to the whole map and cleared in part cost every layer of every paint a 25 MB copy).
  const VIEW_STEP = 128, VIEWS = 4;
  const _views = [];                                              // the last used first
  let _vctx = null;
  function viewCanvas(w, h) {
    // (never 128 x 128: so small a canvas the browser keeps off the graphics chip, and the ground laid on it is read back from
    // there, the page standing 60-100 ms meanwhile: a flick's stops on a phone, 2026-12-25)
    w = Math.max(2, Math.ceil(w / VIEW_STEP)) * VIEW_STEP; h = Math.ceil(h / VIEW_STEP) * VIEW_STEP;
    const at = _views.findIndex(c => c.width === w && c.height === h);
    let c = at >= 0 ? _views.splice(at, 1)[0] : null;
    if (!c) {
      c = _views.length >= VIEWS ? _views.pop() : document.createElement('canvas');
      c.width = w; c.height = h;
    }
    _views.unshift(c);
    _vctx = c.getContext('2d');
    _vctx.clearRect(0, 0, w, h);
    return c;
  }

  // A set's canvases made before its first draw, in steps.
  function* ready(set) { let n = 0; for (const t of set.tiles) if (t && !t.c) { canvasOf(t); if (!(++n & 3)) yield; } }

  // ── the layers of one paint, together ──
  // Each layer drawn by itself is a job or two of its own for the graphics chip, a dozen for every strip of a moved map: on a
  // phone they stood in line for 0.1–0.3 s (2026-12-25). In a group they are laid 1:1 on one canvas over the art px ctx (or
  // its strip) shows. Only where the art is drawn nearest: filtered, layers blended first come out a little different at their
  // edges; filtered: true takes that (the zoom's small whole-map picture).
  let _g = null;                                                  // { ctx, x0, y0, w, h (art px), cx (its canvas's context, once something is laid) }
  function group(ctx, f, filtered) {
    if (ctx.list) { f(); return; }
    const t = ctx.getTransform(), k = t.a * imgDrawW / MAP_ART_W, at = II.mapNear && II.mapNear.box(ctx);
    if (_g || !imgDrawW || (k < 1.75 && !filtered)) { f(); return; }
    const sx = imgDrawW / MAP_ART_W, sy = imgDrawH / MAP_ART_H, b = at || { x0: 0, y0: 0, x1: ctx.canvas.width, y1: ctx.canvas.height };
    const x0 = Math.floor(((b.x0 - t.e) / t.a - imgOffsetX) / sx) - 3, x1 = Math.ceil(((b.x1 - t.e) / t.a - imgOffsetX) / sx) + 3;
    const y0 = Math.floor(((b.y0 - t.f) / t.d - imgOffsetY) / sy) - 3, y1 = Math.ceil(((b.y1 - t.f) / t.d - imgOffsetY) / sy) + 3;
    _g = { ctx, x0, y0, w: x1 - x0, h: y1 - y0, cx: null };
    try { f(); flush(ctx); } finally { _g = null; }
  }
  // The group's canvas for a layer drawn on ctx, at ctx's alpha; null: no group there.
  function laid(ctx) {
    if (!_g || _g.ctx !== ctx) return null;
    if (!_g.cx) { _g.cx = viewCanvas(_g.w, _g.h).getContext('2d'); _g.cx.imageSmoothingEnabled = false; }
    _g.cx.globalAlpha = ctx.globalAlpha;
    return _g;
  }
  // A picture c on the grid, its corner at art px (ax, ay), s art px to one of its own, laid in ctx's group. → false: not in one
  function lay(ctx, c, ax, ay, s) {
    if (!_g || _g.ctx !== ctx) return false;
    if (ax !== Math.round(ax) || ay !== Math.round(ay)) { flush(ctx); return false; }
    const x0 = Math.max(ax, _g.x0), y0 = Math.max(ay, _g.y0), x1 = Math.min(ax + c.width * s, _g.x0 + _g.w), y1 = Math.min(ay + c.height * s, _g.y0 + _g.h);
    if (x1 <= x0 || y1 <= y0 || !ctx.globalAlpha) return true;
    const g = laid(ctx);
    if (s === 1) g.cx.drawImage(c, x0 - ax, y0 - ay, x1 - x0, y1 - y0, x0 - g.x0, y0 - g.y0, x1 - x0, y1 - y0);
    else g.cx.drawImage(c, ax - g.x0, ay - g.y0, c.width * s, c.height * s);
    return true;
  }
  function flush(ctx) {
    const g = _g;
    if (!g || g.ctx !== ctx || !g.cx) return;
    const c = g.cx.canvas;
    g.cx.globalAlpha = 1;
    g.cx = null;
    _g = null;
    ctx.save();
    ctx.globalAlpha = 1;
    II.mapTerrain.blit(ctx, c, g.x0, g.y0);
    ctx.restore();
    _g = g;
  }

  // II.mapTerrain.blit's placement: k device px per art px; at a whole scale (kr, true across the grid to half a
  // device px) pinned to device px, else in ctx's transform; nearest from 1.75 up, filtered below. The art px in
  // view (ctx's canvas) and 2 more each way are laid on the shared canvas, which is drawn as the whole layer at
  // its place would be.
  // name: the layer's, for the list of what the map shows (map-list.js).
  function draw(ctx, set, name) {
    if (!set || !set.n || !ctx.globalAlpha) return;
    if (ctx.list) { ctx.layer(set, name); return; }
    if (_g && _g.ctx === ctx) {
      const { x0, y0, w, h } = _g;
      for (let ty = Math.max(0, y0 >> SH); ty <= Math.min(set.th - 1, (y0 + h - 1) >> SH); ty++) for (let tx = Math.max(0, x0 >> SH); tx <= Math.min(set.tw - 1, (x0 + w - 1) >> SH); tx++) {
        const tile = set.tiles[ty * set.tw + tx];
        if (tile) laid(ctx).cx.drawImage(canvasOf(tile), tile.x - x0, tile.y - y0);
      }
      return;
    }
    const t = ctx.getTransform(), W = set.W, H = set.H;
    const k = t.a * imgDrawW / W, kr = Math.round(k), ky = t.d * imgDrawH / H;
    const pin = k >= 1.75 && Math.abs(k - kr) * W < 0.5 && Math.abs(ky - kr) * H < 0.5;
    const sx = imgDrawW / W, sy = imgDrawH / H, at = II.mapNear && II.mapNear.box(ctx);
    const cx = at ? at.x0 : 0, cy = at ? at.y0 : 0, cw = at ? at.x1 : ctx.canvas.width, ch = at ? at.y1 : ctx.canvas.height;   // (a strip of the kept squares, or all of the canvas)
    const bx0 = Math.max(0, Math.floor(((cx - t.e) / t.a - imgOffsetX) / sx) - 3), bx1 = Math.min(W, Math.ceil(((cw - t.e) / t.a - imgOffsetX) / sx) + 3);
    const by0 = Math.max(0, Math.floor(((cy - t.f) / t.d - imgOffsetY) / sy) - 3), by1 = Math.min(H, Math.ceil(((ch - t.f) / t.d - imgOffsetY) / sy) + 3);
    const bw = bx1 - bx0, bh = by1 - by0;
    if (bw <= 0 || bh <= 0) return;
    const v = viewCanvas(bw + 1, bh + 1);
    let any = false;
    for (let ty = by0 >> SH; ty <= (by1 - 1) >> SH; ty++) for (let tx = bx0 >> SH; tx <= (bx1 - 1) >> SH; tx++) {
      const tile = set.tiles[ty * set.tw + tx];
      if (tile) { _vctx.drawImage(canvasOf(tile), tile.x - bx0, tile.y - by0); any = true; }
    }
    if (!any) return;
    // at the map's right and bottom edges, the edge px once more past them: a filtered draw reads there what the
    // whole layer's canvas, clamped at its edge, gave (left and top: the shared canvas's own edge clamps)
    if (bx1 === W) _vctx.drawImage(v, bw - 1, 0, 1, bh, bw, 0, 1, bh);
    if (by1 === H) _vctx.drawImage(v, 0, bh - 1, bw + 1, 1, 0, bh, bw + 1, 1);
    ctx.save();
    ctx.imageSmoothingEnabled = k < 1.75;
    if (pin) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(v, 0, 0, bw, bh, Math.round(t.e + t.a * imgOffsetX) + bx0 * kr, Math.round(t.f + t.d * imgOffsetY) + by0 * kr, bw * kr, bh * kr);
    } else {
      ctx.drawImage(v, 0, 0, bw, bh, imgOffsetX + bx0 * sx, imgOffsetY + by0 * sy, bw * sx, bh * sy);
    }
    ctx.restore();
  }

  const bytes = set => (set ? set.tiles.reduce((s, t) => s + (t ? (t.d ? TT * 4 : 4) : 0), 0) : 0);

  II.mapTiles = Object.assign(II.mapTiles || {}, { from, paint, paintSteps, ready, at, atXY, differs, draw, group, lay, flush, bytes, O, T, SH });
})();

;
// js/map-regions.js
// ─────────────────────────────────────────────────────────────────────────────
// map-regions.js — the regions on the art grid (campaign map v2 Phase 2). II.mapRegions.
//
// One region id per art px (the MAP_ART_W × MAP_ART_H grid of map-terrain.js), rasterised once from
// REGION_SHAPES and clipped to the land of MAP_GROUND's mask (the rings are traced from this
// grid, so they tile it with no seams; where two overlap the nearer node wins), and one
// sea-zone id per water px from WATER_SHAPES. From those:
//   • the territory layer — owner fills, 2-px country borders (dark outside, the owner's
//     light colour inside) and the dotted sea-zone lines, one layer (as tiles, II.mapTiles)
//     rebuilt only when ownership, the fog or the map mode's colours change — painted square by
//     square, and a change of owner or colour repaints only the squares round it;
//   • dotted province lines, a second layer the caller fades in toward the detail view;
//   • per-region marks (selected, neighbour, hover) as small cached sprites;
//   • the fog's lit map and its dithered shroud (map-fog.js supplies the colour);
//   • picking (regionAt), and the owner of each impassable range;
//   • while the living map plays changes (map-fx-changes.js), the layers' px and, for a paint
//     after a rebuild, the px before it (fxData).
// A range bordered by one owner is that owner's (filled lighter, no border round it);
// shared ranges and the wilds stay unowned. Country borders never run along the shroud.
// Colours come from the map mode and FACTION_DATA by owner (the display identity).
//
// Every layer is drawn with II.mapTerrain.blit, so it sits on the ground's pixels at any
// zoom. Loads before map.js with the other split map files; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, N = W * H;
  const FILL_ALPHA = 0.40;               // owner fill over the ground (merge modes)
  const RANGE_FILL = 0.7;                // × the fill, on an owner's own ranges
  const BORDER_DARK = 0.42;              // the outer border px: the owner's border colour × this
  const PROVINCE_DOT_ALPHA = 0.66;
  const SEA_LINE = [214, 236, 248], SEA_LINE_ALPHA = 0.6;
  const SEA_TERRAIN_ALPHA = 0.62, SEA_TERRAIN_LINE = [205, 232, 245], SEA_TERRAIN_LINE_ALPHA = 0.45;
  const SEL = [255, 238, 68], SEL_TINT = [255, 240, 150], ADJ = [255, 220, 50], HOV = [255, 240, 160];
  const LIT_RANGE_DEPTH = Math.round(84 * MAP_ART_SCALE);   // art px of land outside the regions lit past an explored one (5 % of the width)
  const LIT_FADE_FROM = Math.round(56 * MAP_ART_SCALE);     // … fading into the shroud from here

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

  const _rgb = new Map();
  function cssRGB(raw) {
    const s = String(raw || '');
    let c = _rgb.get(s);
    if (c) return c;
    let m = s.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/i);
    if (m) c = [+m[1], +m[2], +m[3]];
    else if ((m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i))) {
      const h = m[1].length === 3 ? m[1].replace(/./g, d => d + d) : m[1];
      c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    } else c = [90, 80, 60];
    _rgb.set(s, c);
    return c;
  }

  // Scanline fill of a shape's normalised rings (even-odd per ring), calling put(i) per px.
  function scanShape(shape, put) {
    const rings = (Array.isArray(shape[0]) && typeof shape[0][0] === 'number') ? [shape] : shape;
    const xs = [];
    for (const r of rings) {
      if (!r || r.length < 3) continue;
      const n = r.length;
      let y0 = H, y1 = 0;
      for (let k = 0; k < n; k++) { const y = r[k][1] * H; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++) {
        const sy = y + 0.5;
        xs.length = 0;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const ay = r[j][1] * H, by = r[i][1] * H;
          if ((ay > sy) !== (by > sy)) xs.push((r[j][0] + (sy - ay) / (by - ay) * (r[i][0] - r[j][0])) * W);
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const a = Math.max(0, Math.ceil(xs[k] - 0.5)), b = Math.min(W, Math.ceil(xs[k + 1] - 0.5));
          for (let x = a; x < b; x++) put(y * W + x);
        }
      }
    }
  }

  // ── the static grids (built once, on idle at load or on first use) ─────────
  let _g = null, _failed = false, _buildMs = 0;

  // at once where it is asked for; made ahead a few ms at a time (gridAhead: the launch), the one job shared
  let _job = null;
  function grid() {
    if (_g || _failed) return _g;
    for (const it = _job || gridSteps(); !it.next().done;) { /* at once */ }
    _job = null;
    return _g;
  }
  function* gridAhead() {
    while (!_g && !_failed) {
      const it = _job || (_job = gridSteps());
      if (it.next().done) { _job = null; return; }
      yield;
    }
  }
  // what only the 2D map's lines need, worked out when first read: the sea-zone lines' px, the dotted lines' dots
  function seaEdgeOf(sea) {
    const seaEdge = [];
    for (let i = 0; i < N; i++) {
      const z = sea[i];
      if (!z) continue;
      const r = (i % W) < W - 1 ? sea[i + 1] : 0, d = i < N - W ? sea[i + W] : 0;
      if ((r && r !== z) || (d && d !== z)) seaEdge.push(i);
    }
    return Int32Array.from(seaEdge);
  }
  let _dots = null;                            // { map, dots }: worked out ahead (launchSteps), till they are asked for
  function lineDotsOf(map, sea) {
    if (_dots && _dots.map === map) { const d = _dots.dots; _dots = null; return d; }
    const it = lineDotSteps(map, sea); let r; do r = it.next(); while (!r.done); return r.value;
  }
  function* lineDotSteps(map, sea) {
    // the dotted lines' dots — the province lines' (a region px whose right or lower neighbour is another region's
    // land) and the sea-zone lines' (the same on the water) —: a dot on every other px counted along the line (its
    // steps from a start, 8 ways), so a line at any slant is dotted alike (a checkerboard left a 45° line rising to
    // the right all dots or none)
    const onLine = i => {
      const k = map[i] || sea[i];
      if (!k) return false;
      const m = map[i] ? map : sea, r = (i % W) < W - 1 ? m[i + 1] : 0, d = i < N - W ? m[i + W] : 0;
      return (r && r !== k) || (d && d !== k);
    };
    const seen = new Uint8Array(N);            // 3: on a line, not yet reached; then 2: a dot, 1: a gap
    let lineN = 0;
    for (let i = 0; i < N; i++) { if (!(i & 0x3ffff)) yield; if (onLine(i)) { seen[i] = 3; lineN++; } }
    const q = new Int32Array(lineN);
    for (let s = 0; s < N; s++) {
      if (!(s & 0x3ffff)) yield;
      if (seen[s] !== 3) continue;
      let h = 0, n = 0;                        // q is reused: one line's px at a time
      q[n++] = s; seen[s] = 2;
      while (h < n) {
        const i = q[h++], x = i % W, next = seen[i] === 2 ? 1 : 2;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, j = i + dy * W + dx;
          if (xx < 0 || xx >= W || j < 0 || j >= N || seen[j] !== 3) continue;
          seen[j] = next; q[n++] = j;
        }
      }
    }
    return seen;                               // 2 on a dot
  }
  function* gridSteps() {
    const ROWS = W * 48;                       // px a step
    const cls = II.mapTerrain && II.mapTerrain.classes();
    if (!cls || typeof REGION_SHAPES === 'undefined' || typeof NODES === 'undefined') return;
    try {
      const t0 = performance.now();
      const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0;
      const sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;

      // regions: 1-based index into ids per px, land only
      const ids = [null], index = {}, nx = [0], ny = [0];
      NODES.forEach(n => {
        if (!REGION_SHAPES[n.id] || index[n.id]) return;
        index[n.id] = ids.length; ids.push(n.id); nx.push((n.fx + sx) * W); ny.push((n.fy + sy) * H);
      });
      const map = new Uint16Array(N);
      for (let k = 1; k < ids.length; k++) {
        scanShape(REGION_SHAPES[ids[k]], i => {
          if (cls[i] !== 1 && cls[i] !== 3) return;
          const o = map[i];
          if (o) {
            const x = i % W, y = (i / W) | 0;
            if ((x - nx[k]) ** 2 + (y - ny[k]) ** 2 >= (x - nx[o]) ** 2 + (y - ny[o]) ** 2) return;
          }
          map[i] = k;
        });
        if ((k & 3) === 0) yield;
      }

      // sea zones, water only
      const seaIds = [null], sea = new Uint16Array(N);
      const WS = typeof WATER_SHAPES !== 'undefined' ? WATER_SHAPES : {};
      for (const id in WS) {
        const k = seaIds.length; seaIds.push(id);
        scanShape(WS[id], i => { if (cls[i] === 0 && !sea[i]) sea[i] = k; });
        yield;
      }
      // impassable pieces (4-connected): the regions bordering each, and whether it is
      // wild (touches the map edge or is mostly ringed by sea — map-terrain.js's rule)
      const comp = new Int32Array(N).fill(-1), stack = new Int32Array(N), compRegions = [], compWild = [];
      for (let s = 0, n = 0; s < N; s++) {
        if (s % ROWS === 0) yield;
        if (cls[s] !== 2 || comp[s] >= 0) continue;
        const c = compRegions.length, regs = new Set();
        let sp = 0, edge = false, rim = 0, rimSea = 0;
        stack[sp++] = s; comp[s] = c;
        const look = j => {
          if (cls[j] === 2) { if (comp[j] < 0) { comp[j] = c; stack[sp++] = j; } return; }
          rim++;
          if (cls[j] === 0) rimSea++; else if (map[j]) regs.add(map[j]);
        };
        while (sp) {
          if ((++n & 65535) === 0) yield;
          const i = stack[--sp], x = i % W;
          if (x === 0 || x === W - 1 || i < W || i >= N - W) edge = true;
          if (x > 0) look(i - 1);
          if (x < W - 1) look(i + 1);
          if (i >= W) look(i - W);
          if (i < N - W) look(i + W);
        }
        compRegions.push(Array.from(regs));
        compWild.push(edge || rimSea > rim * 0.4);
      }

      // each region's bounding box, for its marks
      const box = ids.map(() => [W, H, -1, -1]);
      for (let i = 0; i < N; i++) {
        if (i % ROWS === 0) yield;
        const k = map[i];
        if (!k) continue;
        const b = box[k], x = i % W, y = (i / W) | 0;
        if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
      }

      // the pieces' grid kept in 2 bytes a px while they number under 32768 (-1: none, as built)
      const compKept = compRegions.length < 32768 ? Int16Array.from(comp) : comp;
      let edge = null, dots = null;
      _g = { cls, ids, index, map, seaIds, sea, comp: compKept, compRegions, compWild, box,
        get seaEdge() { return edge || (edge = seaEdgeOf(sea)); }, get lineDot() { return dots || (dots = lineDotsOf(map, sea)); } };
      _buildMs = Math.round(performance.now() - t0);
      console.info('map-regions: id-maps ready after ' + _buildMs + ' ms');
    } catch (e) {
      _failed = true;
      console.warn('map-regions: id-maps failed, territories not drawn', e);
    }
  }

  // the grid made ahead (map3d-kept.js), taken as this one's; its source, for that file's key
  function adopt(k) {
    if (_g) return;
    let edge = null, dots = null;
    _job = null;
    _g = Object.assign({ cls: II.mapTerrain.classes() }, k);
    Object.defineProperties(_g, { seaEdge: { get: () => edge || (edge = seaEdgeOf(_g.sea)) }, lineDot: { get: () => dots || (dots = lineDotsOf(_g.map, _g.sea)) } });
  }
  const code = () => [W, H, scanShape, gridSteps].join('\n');

  function prebake() {
    const idle = fn => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(() => fn(null), 100));
    const it = gridAhead();
    idle(function step(deadline) {
      const end = performance.now() + (deadline && !deadline.didTimeout ? Math.max(2, Math.min(12, deadline.timeRemaining() - 1)) : 4);
      let r;
      do r = it.next(); while (!r.done && performance.now() < end);
      if (!r.done) { idle(step); return; }
      const in3D = II.map3d && II.map3d.wanted && II.map3d.wanted() && II.map3d.supported() && !II.map3d.failed();
      if (_g && !in3D) idle(() => [_g.seaEdge, _g.lineDot]);      // (the 2D map's: made ahead too)
    });
  }

  // Map space → art px index, or -1 off the grid.
  function artIndex(mx, my) {
    if (!imgDrawW || !imgDrawH) return -1;
    const x = Math.floor((mx - imgOffsetX) * W / imgDrawW), y = Math.floor((my - imgOffsetY) * H / imgDrawH);
    return (x < 0 || y < 0 || x >= W || y >= H) ? -1 : y * W + x;
  }

  // The region id under a map-space point; null on no region; undefined while the grid
  // isn't built (the caller falls back to its polygon test).
  function regionAt(mx, my) {
    const g = grid();
    if (!g) return undefined;
    const i = artIndex(mx, my);
    return i < 0 || !g.map[i] ? null : g.ids[g.map[i]];
  }
  // The sea zone under a map-space point (null on land; undefined while the grid isn't built).
  function seaAt(mx, my) {
    const g = grid();
    if (!g) return undefined;
    const i = artIndex(mx, my);
    return i < 0 || !g.sea[i] ? null : g.seaIds[g.sea[i]];
  }

  // Owner key per impassable piece: the one owner of all the regions bordering it, else ''.
  function rangeOwnersFor(g, ownerOfK) {
    return g.compRegions.map((regs, c) => {
      if (g.compWild[c] || !regs.length) return '';
      const o = ownerOfK[regs[0]];
      for (let r = 1; r < regs.length; r++) if (ownerOfK[regs[r]] !== o) return '';
      return o || '';
    });
  }

  function ownersByK(g) {
    const out = new Array(g.ids.length).fill('');
    G.regions.forEach(r => { const k = g.index[r.id]; if (k) out[k] = r.owner; });
    return out;
  }

  // The owner of each impassable piece, by its index in g.comp ('' for none) — for the country
  // names (map-labels.js). Cached by the ownership version.
  let _rangeOwn = null, _rangeOwnKey = -1;
  function rangeOwners() {
    const g = grid();
    if (!g) return null;
    const v = typeof _mapStateVersion !== 'undefined' ? _mapStateVersion : 0;
    if (!_rangeOwn || _rangeOwnKey !== v) { _rangeOwn = rangeOwnersFor(g, ownersByK(g)); _rangeOwnKey = v; }
    return _rangeOwn;
  }

  // ── fog: lit px and the shroud ─────────────────────────────────────────────
  // Per px, 255 lit … 0 shrouded: the sea; the px of explored regions; land outside the
  // regions (ranges, the wilds, stray specks) by its distance from an explored region,
  // walked through such land (chamfer 1 / √2, so the lit edge is round): lit to
  // LIT_FADE_FROM, fading out by LIT_RANGE_DEPTH — the near side of the Alps lights with
  // north Italy, not the whole Sahara with one coastal city. null when fog is off.
  // Keyed by the explored set and its size: it only grows within a campaign (a load
  // brings a new set), so intel and visibility changes don't rebuild it.
  let _lit = null, _litDist = null, _litSet = null, _litSize = -1, _litVer = 0;
  // the regions lit in it; and since its last making whole, what each change touched: [{ ver, boxes }] ([x0, y0, x1, y1])
  let _litK = null, _litLog = [], _litWhole = -1;
  // the light again round regions just explored (2026-12-16: a region more had had the whole map walked again, ~0.15 s):
  // as far as an explored region lights (LIT_RANGE_DEPTH), worked out over as far again, so each px has every region near
  // enough to light it — the same light as the whole map's walk gives
  function litRound(g, exK, k) {
    const cls = g.cls, map = g.map, out = _lit, P = LIT_RANGE_DEPTH + 2, q = g.box[k], D = 1.4142;
    const grown = (b, m) => [Math.max(0, b[0] - m), Math.max(0, b[1] - m), Math.min(W - 1, b[2] + m), Math.min(H - 1, b[3] + m)];
    const put = grown(q, P), [x0, y0, x1, y1] = grown(put, P), w = x1 - x0 + 1, h = y1 - y0 + 1, dist = new Float32Array(w * h).fill(1e9);
    const explored = j => map[j] && exK[map[j]], open = i => cls[i] && !map[i];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (!open(i)) continue;
      if ((x > 0 && explored(i - 1)) || (x < W - 1 && explored(i + 1)) || (y > 0 && explored(i - W)) || (y < H - 1 && explored(i + W))) dist[(y - y0) * w + x - x0] = 0;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!open((y + y0) * W + x + x0)) continue;
        let v = dist[i], u;
        if ((u = dist[i - 1] + 1) < v) v = u;
        if ((u = dist[i - w] + 1) < v) v = u;
        if ((u = dist[i - w - 1] + D) < v) v = u;
        if ((u = dist[i - w + 1] + D) < v) v = u;
        dist[i] = v;
      }
      for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) {
        const i = y * w + x;
        if (!open((y + y0) * W + x + x0)) continue;
        let v = dist[i], u;
        if ((u = dist[i + 1] + 1) < v) v = u;
        if ((u = dist[i + w] + 1) < v) v = u;
        if ((u = dist[i + w + 1] + D) < v) v = u;
        if ((u = dist[i + w - 1] + D) < v) v = u;
        dist[i] = v;
      }
    }
    for (let y = put[1]; y <= put[3]; y++) for (let x = put[0]; x <= put[2]; x++) {
      const i = y * W + x;
      if (map[i]) { if (exK[map[i]] && cls[i]) out[i] = 255; continue; }
      if (cls[i]) out[i] = litBy(dist[(y - y0) * w + x - x0]);
    }
    return put;
  }
  // The land outside the regions (ranges, the wilds), the map's outermost px left out: all the light is walked through, a
  // small part of the map. Per grid, made once.
  let _opG = null, _op = null;
  function openPx(g) {
    if (_opG === g) return _op;
    const cls = g.cls, map = g.map, at = new Int32Array(N);
    let n = 0;
    for (let y = 1; y < H - 1; y++) for (let i = y * W + 1, e = y * W + W - 1; i < e; i++) if (cls[i] && !map[i]) at[n++] = i;
    _opG = g; _op = at.slice(0, n);
    return _op;
  }
  const litBy = d => (d <= LIT_FADE_FROM ? 255 : d >= LIT_RANGE_DEPTH ? 0
    : Math.max(1, Math.round(255 * (LIT_RANGE_DEPTH - d) / (LIT_RANGE_DEPTH - LIT_FADE_FROM))));
  // what changed in the light since its version v: the boxes (map px), null: all of it, or not known
  function litSince(v) { return v === _litVer ? [] : _litWhole >= 0 && v >= _litWhole ? _litLog.filter(e => e.ver > v).flatMap(e => e.boxes) : null; }
  // worked out once before any campaign asks for it (js/panel-rehearsal.js), a few regions seen: its room taken, the browser quick at it
  // by then — the first time took five times the second's, as Begin was pressed
  function litAhead(ids) {
    const was = [window._fogEnabled, window._fogVisCache];
    try { window._fogEnabled = true; window._fogVisCache = new Set(ids); lit(); } finally { [window._fogEnabled, window._fogVisCache] = was; }
  }
  // lit(), a step at a time (a campaign begun: map3d-life.js fogSteps); asked for whole meanwhile, the steps left are done at once
  let _litJob = null;
  function* litAheadSteps() { if (!_litJob) _litJob = litSteps(); while (_litJob && !_litJob.next().done) yield; _litJob = null; }
  function lit() {
    if (_litJob) { const j = _litJob; _litJob = null; while (!j.next().done) { /* at once */ } }
    const it = litSteps(); let r; do r = it.next(); while (!r.done); return r.value;
  }
  // (its sums in functions of their own, a run at a time: written out in the steps themselves they ran two to three times slower)
  function litMark(out, cls, map, exK, a, b) { for (let i = a; i < b; i++) out[i] = cls[i] === 0 ? 255 : exK[map[i]] ? 255 : 0; }   // (exK[0]: 0, the land outside the regions)
  function litSweep(dist, walk, n, down) {
    const D = 1.4142;
    if (down) for (let k = 0; k < n; k++) {
      const i = walk[k];
      let v = dist[i], u;
      if ((u = dist[i - 1] + 1) < v) v = u;
      if ((u = dist[i - W] + 1) < v) v = u;
      if ((u = dist[i - W - 1] + D) < v) v = u;
      if ((u = dist[i - W + 1] + D) < v) v = u;
      dist[i] = v;
    } else for (let k = n - 1; k >= 0; k--) {
      const i = walk[k];
      let v = dist[i], u;
      if ((u = dist[i + 1] + 1) < v) v = u;
      if ((u = dist[i + W] + 1) < v) v = u;
      if ((u = dist[i + W + 1] + D) < v) v = u;
      if ((u = dist[i + W - 1] + D) < v) v = u;
      dist[i] = v;
    }
  }
  function litPut(out, dist, walk, n) { for (let k = 0; k < n; k++) { const i = walk[k]; out[i] = litBy(dist[i]); dist[i] = 1e9; } }   // (left as it was found, for the next)
  function litSeed(dist, walk, n, map, exK) { for (let k = 0; k < n; k++) { const i = walk[k]; dist[i] = exK[map[i - 1]] || exK[map[i + 1]] || exK[map[i - W]] || exK[map[i + W]] ? 0 : 1e9; } }
  function litWalk(open, walk, x0, y0, x1, y1) { let m = 0; for (let n = 0; n < open.length; n++) { const i = open[n], y = (i / W) | 0, x = i - y * W; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) walk[m++] = i; } return m; }
  function* litSteps() {
    if (!window._fogEnabled || !window._fogVisCache) return null;
    const g = grid();
    if (!g) return null;
    const ex = window._fogVisCache;
    if (_lit && _litSet === ex && _litSize === ex.size) return _lit;
    const cls = g.cls, map = g.map;
    const exK = new Uint8Array(g.ids.length);
    for (let k = 1; k < g.ids.length; k++) exK[k] = ex.has(g.ids[k]) ? 1 : 0;
    if (_lit && _litSet === ex && _litK && ex.size > _litSize && exK.every((v, k) => v || !_litK[k])) {
      const fresh = [];
      for (let k = 1; k < exK.length; k++) if (exK[k] && !_litK[k] && g.box[k][2] >= 0) fresh.push(k);
      if (fresh.length <= 8) {
        _litSize = ex.size; _litK = exK;
        if (fresh.length) { _litLog.push({ ver: ++_litVer, boxes: fresh.map(k => litRound(g, exK, k)) }); if (_litLog.length > 40) _litWhole = _litLog.shift().ver; }
        return _lit;
      }
    }
    // (0.17 s, half of it the page's standstill as a campaign begins, 2026-12-25: the walk went over all the map. Light reaches
    // LIT_RANGE_DEPTH px from an explored region and no farther, so it is walked in the box round them alone)
    const out = _lit || new Uint8Array(N), dist = _litDist || (_litDist = new Float32Array(N).fill(1e9));
    for (let i = 0; i < N; i += 1 << 19) { litMark(out, cls, map, exK, i, Math.min(N, i + (1 << 19))); yield; }
    const P = LIT_RANGE_DEPTH + 2, open = openPx(g), B = [W, H, -1, -1];
    for (let k = 1; k < exK.length; k++) if (exK[k] && g.box[k][2] >= 0) { const b = g.box[k]; B[0] = Math.min(B[0], b[0]); B[1] = Math.min(B[1], b[1]); B[2] = Math.max(B[2], b[2]); B[3] = Math.max(B[3], b[3]); }
    const x0 = Math.max(0, B[0] - P), y0 = Math.max(0, B[1] - P), x1 = Math.min(W - 1, B[2] + P), y1 = Math.min(H - 1, B[3] + P);
    // (the open px in it, and the map's outermost ones, which the walk leaves out but which light by a region beside them)
    const walk = new Int32Array(open.length), openN = litWalk(open, walk, x0, y0, x1, y1);
    yield;
    const rim = [];
    for (let x = 0; x < W; x++) rim.push(x, (H - 1) * W + x);
    for (let y = 1; y < H - 1; y++) rim.push(y * W, y * W + W - 1);
    const seed = i => { const x = i % W; dist[i] = (x > 0 && exK[map[i - 1]]) || (x < W - 1 && exK[map[i + 1]]) || (i >= W && exK[map[i - W]]) || (i < N - W && exK[map[i + W]]) ? 0 : 1e9; };
    const edge = rim.filter(i => cls[i] && !map[i]);
    edge.forEach(seed);
    litSeed(dist, walk, openN, map, exK);
    // two chamfer sweeps each way over the land outside the regions (everything else
    // stays at 1e9, so the walk never crosses a region or the sea)
    for (let pass = 0; pass < 2; pass++) { yield; litSweep(dist, walk, openN, true); yield; litSweep(dist, walk, openN, false); }
    yield;
    litPut(out, dist, walk, openN);
    edge.forEach(i => { out[i] = litBy(dist[i]); dist[i] = 1e9; });
    _lit = out; _litSet = ex; _litSize = ex.size; _litVer++; _litK = exK; _litLog = []; _litWhole = _litVer;
    return out;
  }

  // The shroud over px that aren't fully lit: rgb at `alpha`. Its edge against lit land
  // steps in over 3 px, and the fading land outside the regions comes in by degrees —
  // both dithered (Bayer, three levels: clear, light, full). Cached with the lit map.
  // null when fog is off.
  let _shroud = null, _shroudKey = '', _shroudOf = { statik: '', ver: -1 }, _shD = null;   // (_shD: a square's edge rings)
  // the squares (II.mapTiles) a box [x0, y0, x1, y1] and 3 px round it touch, into `set`
  function squaresOf(b, set) {
    if (!b || b[2] < b[0]) return;
    const T = II.mapTiles.T, tw = Math.ceil(W / T), th = Math.ceil(H / T), tx1 = Math.min(tw - 1, Math.floor((b[2] + 3) / T)), ty1 = Math.min(th - 1, Math.floor((b[3] + 3) / T));
    for (let ty = Math.max(0, Math.floor((b[1] - 3) / T)); ty <= ty1; ty++)
      for (let tx = Math.max(0, Math.floor((b[0] - 3) / T)); tx <= tx1; tx++) set.add(ty * tw + tx);
  }
  // The living map's changes (map-fx-changes.js): while live, the layers' px are kept (the
  // territory, the province lines, the shroud), and at a rebuild the ones before it — until the
  // overlay has taken what a change needs (dropPrev). A rebuild for another mode, alpha or fog
  // setting keeps no "before": nothing changed hands.
  const _fx = { rev: 0, layer: null, prov: null, prevLayer: null, prevProv: null, statik: '', shroudRev: 0, shroud: null, prevShroud: null, shroudStatik: '' };
  const keepFx = () => !!(II.mapFx && II.mapFx.live && II.mapFx.live('changes'));
  function shroud(rgb, alpha) {
    const L = lit();
    if (!L) return null;
    const key = _litVer + '|' + rgb.join(',') + '|' + alpha + (keepFx() ? '|C' : '');
    if (_shroud && _shroudKey === key) return _shroud;
    // Square by square (II.mapTiles.paint), and only those near land come into sight since it was last made: a town taken shows
    // the land round it, and the whole map's shroud was made again for that (0.14 s of a phone's; 2026-12-25). What a px shows
    // hangs on the light up to 3 px from it.
    const cls = _g.cls, T = II.mapTiles.T, R = 3, TR = T + 2 * R, d = _shD || (_shD = new Uint8Array(TR * TR));
    const level = [0, Math.round(alpha * 0.46 * 255), Math.round(alpha * 255)];
    const level32 = Uint32Array.from(level, a => (a ? new Uint32Array(new Uint8ClampedArray([rgb[0], rgb[1], rgb[2], a]).buffer)[0] : 0));
    const litLand = j => L[j] === 255 && cls[j] !== 0;
    function square(x0, y0, w, h, ds) {
      const px = new Uint32Array(ds[0].buffer), ox = x0 - R, oy = y0 - R, X0 = Math.max(0, ox), Y0 = Math.max(0, oy), X1 = Math.min(W, x0 + w + R), Y1 = Math.min(H, y0 + h + R);
      let any = false;
      for (let y = y0; y < y0 + h && !any; y++) for (let i = y * W + x0, e = i + w; i < e; i++) if (L[i] !== 255) { any = true; break; }
      if (!any) return;                                            // (all of it in the light)
      // the edge's px: unlit and by lit land (1); then two rings out from them (2, 3), each walked from the one before
      let ring = [], light = false;
      for (let y = Math.max(0, Y0 - 1), y1 = Math.min(H, Y1 + 1); y < y1 && !light; y++) for (let i = y * W + Math.max(0, X0 - 1), e = y * W + Math.min(W, X1 + 1); i < e; i++) if (L[i] === 255 && cls[i]) { light = true; break; }
      if (light) d.fill(0);
      if (light) for (let y = Y0; y < Y1; y++) for (let x = X0, i = y * W + x; x < X1; x++, i++) {
        if (L[i]) continue;
        if ((x > 0 && litLand(i - 1)) || (x < W - 1 && litLand(i + 1)) || (y > 0 && litLand(i - W)) || (y < H - 1 && litLand(i + W))) { d[(y - oy) * TR + x - ox] = 1; ring.push(x, y); }
      }
      for (let r = 2; r <= 3; r++) {
        const next = [], on = (x, y) => { if (x < X0 || y < Y0 || x >= X1 || y >= Y1 || L[y * W + x]) return; const q = (y - oy) * TR + x - ox; if (!d[q]) { d[q] = r; next.push(x, y); } };
        for (let q = 0; q < ring.length; q += 2) { const x = ring[q], y = ring[q + 1]; on(x - 1, y); on(x + 1, y); on(x, y - 1); on(x, y + 1); }
        ring = next;
      }
      for (let y = y0; y < y0 + h; y++) for (let x = x0, i = y * W + x0, q = (y - oy) * TR + R, o = (y - y0) * T; x < x0 + w; x++, i++, q++, o++) {
        const l = L[i];
        if (l === 255) continue;
        if (!l && (!light || !d[q])) { px[o] = level32[2]; continue; }   // (in the dark, away from the light)
        // how much shroud, 0..1: by the 3-px edge ramp, or by the fade of the land outside the regions
        const t = l ? 1 - l / 255 : d[q] / 4 + 0.25;
        px[o] = level32[Math.min(2, Math.floor(t * 2 + BAYER[(y & 3) * 4 + (x & 3)]))];
      }
    }
    const statik = rgb.join(',') + '|' + alpha, since = _shroud && _shroudOf.statik === statik ? litSince(_shroudOf.ver) : null;
    let only = null;
    if (since) { only = new Set(); for (const b of since) squaresOf(b, only); }
    _shroud = II.mapTiles.paint(W, H, [_shroud], 1, square, only)[0]; _shroudKey = key; _shroudOf = { statik, ver: _litVer };
    if (keepFx()) { _fx.prevShroud = _fx.shroudStatik === statik ? _fx.shroud : null; _fx.shroud = _shroud; }
    else _fx.shroud = _fx.prevShroud = null;
    _fx.shroudStatik = statik; _fx.shroudRev++;
    return _shroud;
  }

  // ── the territory layer + province lines ───────────────────────────────────
  let _layer = null, _prov = null, _layerKey = '';   // both as tiles (II.mapTiles)
  let _built = null;                                  // what the last build painted, to repaint only what changed
  let _before = null;                                 // the build before it, whole: another start date clicked there and back, a map mode
  let _sqOwn = null, _sqB1 = null;                    // a square's owners and borders, with its 2-px rim

  // Per grid, made once: each impassable piece's bounding box; the sea zones' edge px, a bit a px.
  let _cbG = null, _cb = null, _seG = null, _se = null;
  let _cbJob = null;                                  // made ahead: { g, b, y (the next row) }
  function compBoxes(g) {
    if (_cbG === g) return _cb;
    while (compAhead(g, H)) { /* at once */ }
    return _cb;
  }
  // rows more of them; → is there more?
  function compAhead(g, rows) {
    if (_cbG === g) return false;
    if (!_cbJob || _cbJob.g !== g) _cbJob = { g, b: g.compRegions.map(() => [W, H, -1, -1]), y: 0 };
    const b = _cbJob.b, end = Math.min(H, _cbJob.y + rows);
    for (let i = _cbJob.y * W; i < end * W; i++) {
      const c = g.comp[i];
      if (c < 0) continue;
      const q = b[c], x = i % W, y = (i / W) | 0;
      if (x < q[0]) q[0] = x; if (y < q[1]) q[1] = y; if (x > q[2]) q[2] = x; if (y > q[3]) q[3] = y;
    }
    _cbJob.y = end;
    if (end < H) return true;
    _cbG = g; _cb = b; _cbJob = null;
    return false;
  }
  function seaEdgeBits(g) {
    if (_seG === g) return _se;
    const s = new Uint8Array((N + 7) >> 3);
    for (let e = 0; e < g.seaEdge.length; e++) { const i = g.seaEdge[e]; s[i >> 3] |= 1 << (i & 7); }
    _seG = g; _se = s;
    return s;
  }
  // The water joined to a sea — every water px 4-connected to a sea zone's, the seams and open ocean outside the zones
  // with it — a bit a px; a lake is not. What harbours (map-harbours.js) take for water.
  let _swG = null, _sw = null;
  function seaWaterBits(g) {
    if (_swG === g) return _sw;
    const cls = g.cls, s = new Uint8Array((N + 7) >> 3), q = new Int32Array(N);
    let n = 0;
    for (let i = 0; i < N; i++) if (g.sea[i]) { s[i >> 3] |= 1 << (i & 7); q[n++] = i; }
    for (let h = 0; h < n; h++) {
      const i = q[h], x = i % W;
      const go = j => { if (cls[j] === 0 && !((s[j >> 3] >> (j & 7)) & 1)) { s[j >> 3] |= 1 << (j & 7); q[n++] = j; } };
      if (x > 0) go(i - 1);
      if (x < W - 1) go(i + 1);
      if (i >= W) go(i - W);
      if (i < N - W) go(i + W);
    }
    _swG = g; _sw = s;
    return s;
  }
  // …and per square of II.mapTiles: 1 if it holds a sea zone's px, 2 if a zone's edge
  let _ssG = null, _ss = null;
  function seaSquares(g) {
    if (_ssG === g) return _ss;
    const SH = II.mapTiles.SH, tw = Math.ceil(W / II.mapTiles.T), s = new Uint8Array(tw * Math.ceil(H / II.mapTiles.T));
    for (let i = 0; i < N; i++) if (g.sea[i]) s[(((i / W) | 0) >> SH) * tw + ((i % W) >> SH)] |= 1;
    for (let e = 0; e < g.seaEdge.length; e++) { const i = g.seaEdge[e]; s[(((i / W) | 0) >> SH) * tw + ((i % W) >> SH)] |= 2; }
    _ssG = g; _ss = s;
    return s;
  }

  // The first picture's, in steps (map-launch.js): the grid and what is read off it, the light and the shroud, both layers, their canvases.
  function* launchSteps() {
    yield* gridAhead();
    const g = _g;
    if (!g) return;
    yield 'big';
    if (g.seaEdge.length >= 0) yield;
    const dots = yield* lineDotSteps(g.map, g.sea);
    _dots = { map: g.map, dots };
    if (g.lineDot) yield;
    seaSquares(g); yield;
    seaEdgeBits(g); yield;
    while (compAhead(g, 64)) yield;
    if (window._fogEnabled && window._fogVisCache) {
      yield 'big';
      lit();
      yield 'big';
      if (typeof _fogShroudCanvas === 'function') { const s = _fogShroudCanvas(); if (s && s.tiles) yield* II.mapTiles.ready(s); }
    }
    const l = yield* layerSteps();
    if (l) { yield* II.mapTiles.ready(l.layer); yield* II.mapTiles.ready(l.prov); }
  }

  // Rebuilds both layers when the key (mode, owners, colours, explored) changes.
  function layers() { const it = layerSteps(); let r; do r = it.next(); while (!r.done); return r.value; }
  function* layerSteps() {
    const g = grid();
    if (!g) return null;
    const merge = mapModeMerges();
    const mode = window.mapMode || 'political';
    const seaTerrain = mode === 'terrain' && window.SEA_TERRAIN_CATEGORIES;
    const n = g.ids.length;
    const ownerK = new Array(n).fill(''), colK = new Array(n).fill(null), exK = new Uint8Array(n);
    let alpha = FILL_ALPHA;
    let key = mode;
    for (let r = 0; r < G.regions.length; r++) {
      const region = G.regions[r], k = g.index[region.id];
      if (!k) continue;
      const st = mapModeRegionStyle(region);
      if (st.alpha != null) alpha = st.alpha;
      ownerK[k] = region.owner; colK[k] = st.fill; exK[k] = _fogExplored(region.id) ? 1 : 0;
      key += '|' + region.owner + ':' + st.fill + ':' + exK[k];
    }
    key += '|' + alpha + '|' + (window._fogEnabled ? 'f' : '') + (keepFx() ? '|C' : '');
    if (_layer && _layerKey === key) return { layer: _layer, prov: _prov };
    const last = _layer ? { key: _layerKey, layer: _layer, prov: _prov, built: _built } : null, was = _before && _before.key === key ? _before : null;
    _before = last;
    if (was) return shown(was.layer, was.prov, was.built);

    const cls = g.cls, map = g.map, comp = g.comp;
    const L = lit();
    // owners as small ints; a range's colour is that of a region of its owner (in merge
    // modes the owner's fill and every region's fill are the same colour)
    const oIdx = { '': 0 }, oKey = [''];
    const idx = o => { if (!(o in oIdx)) { oIdx[o] = oKey.length; oKey.push(o); } return oIdx[o]; };
    const oK = new Uint16Array(n), ownerCol = [null];
    for (let k = 1; k < n; k++) {
      if (!ownerK[k]) continue;
      const o = idx(ownerK[k]);
      oK[k] = o;
      if (!ownerCol[o]) ownerCol[o] = cssRGB(colK[k]);
    }
    const rangeKeys = rangeOwnersFor(g, ownerK), rangeOwn = rangeKeys.map(o => (o ? oIdx[o] : 0));
    const litAt = i => !L || L[i];

    const dark = oKey.map(o => (o ? cssRGB(fac(o).border).map(v => v * BORDER_DARK) : null));
    const light = oKey.map(o => (o ? cssRGB(fac(o).light || fac(o).border) : null));
    const colRGB = colK.map(c => (c ? cssRGB(c) : null));
    const fillA = Math.round(alpha * 255), rangeA = Math.round(alpha * RANGE_FILL * 255);
    const provA = Math.round(PROVINCE_DOT_ALPHA * 255), black = [0, 0, 0];
    // the seas: zone lines (dotted), or in the Terrain mode each zone in its sea terrain
    const seaE = seaEdgeBits(g), sa = Math.round(SEA_LINE_ALPHA * 255);
    let zc = null, za = 0, la = 0;
    if (seaTerrain) {
      const SEAT = window.SEA_TERRAIN_CATEGORIES, WZT = window.WATER_ZONE_TERRAIN || {};
      const defKey = (window.NAVAL_CONSTANTS && window.NAVAL_CONSTANTS.defaultSeaTerrain) || 'deep';
      zc = g.seaIds.map(id => (id ? cssRGB((SEAT[WZT[id] || defKey] || SEAT[defKey] || { color: '#16456b' }).color) : null));
      za = Math.round(SEA_TERRAIN_ALPHA * 255); la = Math.round(SEA_TERRAIN_LINE_ALPHA * 255);
    }

    // Painted square by square (II.mapTiles.paint): each px's owner over the square and 2 px round it, the
    // country-border distance (1 = owned px beside another owner — water counts, the shroud doesn't —, 2 = the px
    // inside that) over it, then its px as the territory and the province lines show them.
    const T = II.mapTiles.T, SH = II.mapTiles.SH, T4 = T + 4, tw = Math.ceil(W / T), th = Math.ceil(H / T);
    const ow = _sqOwn || (_sqOwn = new Uint16Array(T4 * T4)), b1 = _sqB1 || (_sqB1 = new Uint8Array(T4 * T4));
    const seaSq = seaSquares(g), dot = g.lineDot, seaZ = g.sea;
    // (a colour as the 4 bytes a px takes, rounded as they are)
    const word = (c, a) => (c ? new Uint32Array(new Uint8ClampedArray([c[0], c[1], c[2], a]).buffer)[0] : 0);
    const dark32 = Uint32Array.from(dark, c => word(c, 255)), light32 = Uint32Array.from(light, c => word(c, 255)), fill32 = Uint32Array.from(colRGB, c => word(c, fillA));
    const range32 = Uint32Array.from(ownerCol, c => word(c, rangeA)), prov32 = word(black, provA), sea32 = word(SEA_LINE, sa), zone32 = zc ? Uint32Array.from(zc, c => word(c, za)) : null;
    // the owner over its land and ranges by the px, 0 where none
    const ownerAt = i => { const k = map[i]; if (k) return oK[k]; const c = comp[i]; return c >= 0 ? rangeOwn[c] : 0; };
    const fgn = (j, on, o) => on !== o && (cls[j] === 0 || !L || L[j] !== 0);
    function square(x0, y0, w, h, ds) {
      const lp = ds[0], lq = new Uint32Array(lp.buffer), pq = new Uint32Array(ds[1].buffer), ox = x0 - 2, oy = y0 - 2, sq = seaSq[(y0 >> SH) * tw + (x0 >> SH)];
      let owned = false;                                         // (land in the dark shows nothing of its owner)
      for (let y = y0; y < y0 + h && !owned; y++) for (let i = y * W + x0, e = i + w; i < e; i++) if ((!L || L[i]) && ownerAt(i)) { owned = true; break; }
      if (!owned && !(sq & (seaTerrain ? 1 : 2))) return;        // nothing of it shows
      if (owned) {
        const X0 = Math.max(0, ox), X1 = Math.min(W, x0 + w + 2);
        ow.fill(0); b1.fill(0);
        for (let y = Math.max(0, oy), y1 = Math.min(H, y0 + h + 2); y < y1; y++) for (let i = y * W + X0, e = y * W + X1, wi = (y - oy) * T4 + X0 - ox; i < e; i++, wi++) ow[wi] = ownerAt(i);
        const bx0 = Math.max(0, x0 - 1), bx1 = Math.min(W, x0 + w + 1);
        for (let y = Math.max(0, y0 - 1), y1 = Math.min(H, y0 + h + 1); y < y1; y++) for (let x = bx0, i = y * W + bx0, wi = (y - oy) * T4 + bx0 - ox; x < bx1; x++, i++, wi++) {
          const o = ow[wi];
          if (!o || (L && !L[i])) continue;
          const l = ow[wi - 1], r = ow[wi + 1], u = ow[wi - T4], n = ow[wi + T4];
          if (l === o && r === o && u === o && n === o) continue;   // (inside its realm, as most are)
          if ((x > 0 && fgn(i - 1, l, o)) || (x < W - 1 && fgn(i + 1, r, o)) || (y > 0 && fgn(i - W, u, o)) || (y < H - 1 && fgn(i + W, n, o))) b1[wi] = 1;
        }
      }
      for (let y = y0; y < y0 + h; y++) for (let x = x0, i = y * W + x0, wi = (y - oy) * T4 + 2, p = (y - y0) << SH; x < x0 + w; x++, i++, wi++, p++) {
        const o = owned ? ow[wi] : 0;
        if (o && (!L || L[i])) {
          if (b1[wi]) lq[p] = dark32[o];
          else if (b1[wi - 1] || b1[wi + 1] || b1[wi - T4] || b1[wi + T4]) lq[p] = light32[o];
          else {
            const k = map[i];
            if (k) {
              lq[p] = fill32[k];
              // province line: a dot where the region changes to another of the same owner
              if (dot[i] === 2) {
                const kr = x < W - 1 ? map[i + 1] : k, kd = i < N - W ? map[i + W] : k;
                if ((kr && kr !== k && oK[kr] === o && litAt(i + 1)) || (kd && kd !== k && oK[kd] === o && litAt(i + W))) pq[p] = prov32;
              }
            } else if (merge) lq[p] = range32[o];
          }
        }
        if (!sq) continue;
        const edge = (seaE[i >> 3] >> (i & 7)) & 1;
        if (seaTerrain) {
          if (seaZ[i]) lq[p] = zone32[seaZ[i]];
          if (edge) {
            const a = la / 255, off = p << 2;
            lp[off] = lp[off] * (1 - a) + SEA_TERRAIN_LINE[0] * a; lp[off + 1] = lp[off + 1] * (1 - a) + SEA_TERRAIN_LINE[1] * a;
            lp[off + 2] = lp[off + 2] * (1 - a) + SEA_TERRAIN_LINE[2] * a; lp[off + 3] = Math.max(lp[off + 3], la);
          }
        } else if (edge && dot[i] === 2) lq[p] = sea32;
      }
    }

    // Every square, or — the same mode, fog and lit land as the last build — only the squares round the regions
    // and ranges whose look changed (a capture repaints its own land and 3 px round it, not the map).
    const statik = mode + '|' + alpha + '|' + (window._fogEnabled ? 'f' : '');
    const whole = statik + '|' + (keepFx() ? 'C' : '') + '|' + (merge ? 'm' : '') + '|' + (L ? 'L' : '');
    const seen = P0 => (L ? litSince(P0.ver) : []);           // (the land come into sight since: its squares too, not the map: a town taken shows what lies round it)
    const ownCol = new Map();
    for (let o = 1; o < oKey.length; o++) ownCol.set(oKey[o], ownerCol[o] ? ownerCol[o].join() : '');
    let only = null;
    const P = _built;
    const news = _layer && P && P.g === g && P.whole === whole ? seen(P) : null;
    if (news) {
      only = new Set();
      const add = b => squaresOf(b, only);
      news.forEach(add);
      for (let k = 1; k < n; k++) if (ownerK[k] !== P.ownerK[k] || colK[k] !== P.colK[k]) add(g.box[k]);
      const cb = compBoxes(g);
      for (let c = 0; c < rangeKeys.length; c++) {
        const o = rangeKeys[c];
        if (o !== P.rangeKeys[c] || (o && merge && ownCol.get(o) !== P.ownCol.get(o))) add(cb[c]);
      }
    }
    const had = _layerKey, [layer, prov] = yield* II.mapTiles.paintSteps(W, H, [_layer, _prov], 2, square, only);
    if (_layerKey !== had) return { layer: _layer, prov: _prov };   // (asked for at once meanwhile: that one stands)
    return shown(layer, prov, { g, whole, ownerK, colK, rangeKeys, ownCol, statik, ver: _litVer });

    function shown(layer, prov, built) {
      const statik = built.statik;
      _layer = layer; _prov = prov; _built = built; _layerKey = key;
      if (keepFx()) {
        const same = _fx.statik === statik;
        _fx.prevLayer = same ? _fx.layer : null; _fx.prevProv = same ? _fx.prov : null;
        _fx.layer = _layer; _fx.prov = _prov;
      } else _fx.layer = _fx.prov = _fx.prevLayer = _fx.prevProv = null;
      _fx.statik = statik; _fx.rev++;
      return { layer: _layer, prov: _prov };
    }
  }

  // The territory layer (fills, country borders, sea lines). false when it can't be drawn.
  function drawTerritory(ctx) {
    const l = layers();
    if (!l) return false;
    II.mapTiles.draw(ctx, l.layer, 'realms');
    return true;
  }

  // The dotted province lines at `alpha` (the caller's detail-view fade), as built by this
  // frame's drawTerritory.
  function drawProvinceLines(ctx, alpha) {
    if (!_prov) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    II.mapTiles.draw(ctx, _prov, 'province lines');
    ctx.restore();
  }

  // ── per-region marks ───────────────────────────────────────────────────────
  // 'sel': a 2-px yellow outline over a faint warm tint (a region's or a sea zone's);
  // 'adj': a dotted yellow outline (a battle's armies that could come, army-orders.js);
  // 'hov': a 1-px pale outline.
  // The orders on the map (army-orders.js) light a region or a sea zone: a diagonal hatch in the
  // kind's colour, a bright border with a softer line inside it and a dark line outside it, so it
  // reads on any ground — 'march' / 'board' gold, 'attack' red, 'land' green, 'gated' grey, 'port' the sea's blue.
  const LIT = { march: [255, 222, 110], board: [255, 222, 110], attack: [240, 86, 58], land: [140, 222, 116], gated: [176, 166, 154], port: [128, 204, 240] };
  const _marks = new Map();
  let _seaIndex = null;
  const _seaBox = new Map();
  // A sea zone's index and bounding box on the art grid (land regions keep theirs in grid()).
  function seaKey(g, id) {
    if (!_seaIndex) { _seaIndex = {}; g.seaIds.forEach((s, k) => { if (k) _seaIndex[s] = k; }); }
    return _seaIndex[id] || 0;
  }
  function seaBoxOf(g, k) {
    if (_seaBox.has(k)) return _seaBox.get(k);
    const b = [W, H, -1, -1];
    for (let i = 0; i < N; i++) {
      if (g.sea[i] !== k) continue;
      const x = i % W, y = (i / W) | 0;
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }
    _seaBox.set(k, b);
    return b;
  }
  function mark(id, kind) {
    const key = kind + ':' + id;
    if (_marks.has(key)) return _marks.get(key);
    const g = grid();
    if (!g) return null;
    let k = g.index[id], map = g.map, box = k ? g.box[k] : null;
    if (!k && (LIT[kind] || kind === 'sel')) { k = seaKey(g, id); map = g.sea; box = k ? seaBoxOf(g, k) : null; }
    if (!k || !box || box[2] < 0) return null;
    const lit = LIT[kind], pad = lit ? 1 : 0;   // a lit mark also darkens the px just outside it
    const x0 = Math.max(0, box[0] - pad), y0 = Math.max(0, box[1] - pad);
    const x1 = Math.min(W - 1, box[2] + pad), y1 = Math.min(H - 1, box[3] + pad);
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const edge = new Uint8Array(w * h);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (map[i] !== k) continue;
      if ((x > 0 && map[i - 1] !== k) || (x < W - 1 && map[i + 1] !== k) || (y > 0 && map[i - W] !== k) || (y < H - 1 && map[i + W] !== k)) edge[(y - y0) * w + x - x0] = 1;
    }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
    const put = (j, col, a) => { d[j * 4] = col[0]; d[j * 4 + 1] = col[1]; d[j * 4 + 2] = col[2]; d[j * 4 + 3] = a; };
    const nearEdge = (j, x, y) => (x > 0 && edge[j - 1]) || (x < w - 1 && edge[j + 1]) || (y > 0 && edge[j - w]) || (y < h - 1 && edge[j + w]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = y * w + x;
      if (map[(y + y0) * W + x + x0] !== k) {
        if (lit && nearEdge(j, x, y)) put(j, [0, 0, 0], 128);
        continue;
      }
      const e = edge[j];
      if (lit) {
        if (e) put(j, lit, 245);
        else if (nearEdge(j, x, y)) put(j, lit, 140);
        else put(j, lit, ((x + x0 + y + y0) & 3) < 2 ? 92 : 31);
      }
      else if (kind === 'hov') { if (e) put(j, HOV, 255); }
      else if (kind === 'adj') { if (e && ((x + x0 + y + y0) & 1) === 0) put(j, ADJ, 255); }
      else if (e) put(j, SEL, 255);
      else if ((x > 0 && edge[j - 1]) || (x < w - 1 && edge[j + 1]) || (y > 0 && edge[j - w]) || (y < h - 1 && edge[j + w])) put(j, SEL, 128);
      else put(j, SEL_TINT, 31);
    }
    ctx.putImageData(img, 0, 0);
    if (_marks.size > 96) _marks.clear();
    const m = { canvas: c, x: x0, y: y0, w, h, data: d };
    _marks.set(key, m);
    return m;
  }

  function drawMark(ctx, id, kind) {
    const m = mark(id, kind);
    if (m) II.mapTerrain.blit(ctx, m.canvas, m.x, m.y);
  }

  II.mapRegions = Object.assign(II.mapRegions || {}, {
    prebake,
    launchSteps,
    // what the first change of hands wants, a little at a time while the map rests (map-view.js): → was there more?
    ahead: () => { if (!_g) return false; if (_opG !== _g) { openPx(_g); return true; } return compAhead(_g, 96); },
    buildMs: () => _buildMs,
    // the id-maps on the art grid (read only): map / ids / index (regions), sea / seaIds, box
    grid,
    adopt, code,
    gridAhead,                               // … made a few ms a step (a generator: the 3D map's launch)
    // the water joined to a sea, a bit a px (not the lakes; null before the grid is built)
    seaWaterBits: () => { const g = grid(); return g ? seaWaterBits(g) : null; },
    regionAt,
    seaAt,
    rangeOwners,
    rangeBoxes: () => (_g ? compBoxes(_g) : []),
    lit, litAhead, litSteps: litAheadSteps, litVersion: () => _litVer, litSince,
    shroud,
    drawTerritory,
    layers,                                  // made, nothing drawn (map.js layAhead)
    drawProvinceLines,
    drawMark,
    // the living map's changes: the layers' px now and before the last rebuild, as tiles (II.mapTiles; read only)
    fxData: () => _fx,
    dropPrev: () => { _fx.prevLayer = _fx.prevProv = _fx.prevShroud = null; },
    // a region mark ({ canvas, x, y, w, h, data }) as drawMark draws it
    _mark: mark,
  });
})();

;
// js/map-roads.js
// ─────────────────────────────────────────────────────────────────────────────
// map-roads.js — the roads on the campaign map (docs/features/Implemented/map-roads.md). II.mapRoads.
//
// A town with a road (region.road) draws its half of the road to each land neighbour: ROAD_ROUTES
// (assets/road-routes-v4.js, baked by scripts/road-routes.js), one route per land link, split where it
// crosses into the neighbour's land. A half whose neighbour has no road stops at the border;
// when the neighbour builds one, the two halves meet. Only explored towns draw theirs.
//
// Every other route between two explored towns — where no road is drawn, the ways the armies still march — is a
// track: a dashed line of earth, 4 px on and 3 off (docs/features/Implemented/roads-and-armies.md, the user, 2026-11-18).
//
// One layer on the art grid in the Via look (chosen 2026-11-08; 2 px wide on the 2× map, 2026-11-18): pale
// stone, its far row a shade darker, between two dark kerbs, the far one darker. map-territory.js draws it over
// the territory layer, under the region marks and the province lines; it fades out with the towns toward the
// realms' view (mapObjectsAlpha). The living map's old look (map-fx-changes.js stackAt) composes it at the same
// place in its stack, and plays a road built (fxData / dropPrev: the layer before a rebuild and the towns that have
// built since). Rebuilt only when the explored towns, or those of them with a road, change.
// Loads after map-regions.js, before map-territory.js; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, N = W * H;
  const STONE = [238, 230, 208], STONE_FAR = [212, 200, 172];
  const INK = [46, 30, 16], KERB_FAR = 130, KERB_NEAR = 70;   // below / right of the stone, and above / left
  // a track's dashes: dark earth, a little see-through (under 255, so the living map never takes one for new stone)
  const EARTH = [94, 68, 40], EARTH_A = 220;

  let _routes = null;       // [{ a, b, px, cut, keepA, keepB }]
  let _key = null;          // the explored towns with a road, as last built
  let _set = null;          // the layer as tiles (II.mapTiles; null: no road to draw)
  let _rev = 0;
  // for the living map (map-fx-changes.js): every town with a road (explored or not) as last read, and,
  // since the last read of the changes (dropPrev), the layer's px and that set as they were before
  let _built = new Set(), _hasPrev = false, _prev = null, _prevBuilt = null;

  // Bresenham from (x0, y0) to (x1, y1), pushing every px but the first — the bake's own line
  function line(x0, y0, x1, y1, out) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, first = true;
    for (;;) {
      if (!first) out.push(y0 * W + x0);
      first = false;
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function routes() {
    if (_routes || typeof ROAD_ROUTES === 'undefined') return _routes;
    // a hidden route (the long side of a triangle of neighbours, scripts/road-routes.js) draws no road and no track
    _routes = ROAD_ROUTES.filter(rt => !rt[6]).map(([a, b, cut, keepA, keepB, pts]) => {
      const px = [pts[1] * W + pts[0]];
      for (let k = 2; k < pts.length; k += 2) line(pts[k - 2], pts[k - 1], pts[k], pts[k + 1], px);
      return { a, b, px, cut, keepA, keepB };
    });
    return _routes;
  }

  // has: the explored towns with a road; seen: every explored town (the tracks run between two of them)
  function build(has, seen) {
    const d = new Uint8ClampedArray(N * 4), on = new Uint8Array(N);
    const halves = [];
    for (const r of routes()) {
      const A = has.has(r.a), B = has.has(r.b);
      if (A) halves.push(r.px.slice(0, B ? r.cut : Math.min(r.cut, r.keepA)));
      if (B) { const h = r.px.slice(r.cut).reverse(); halves.push(A ? h : h.slice(0, r.keepB)); }
    }
    for (const h of halves) for (const i of h) on[i] = 1;
    const set = (i, c, a) => { const o = i * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = a; };
    const kerb = (j, a) => { if (j >= 0 && j < N && !on[j] && !d[j * 4 + 3]) set(j, INK, a); };
    // the stone 2 px wide: the way the road runs at each px sets its second row and its kerbs — below and
    // above, or right and left
    const far = [];
    for (const h of halves) h.forEach((i, k) => {
      const p = h[Math.max(0, k - 1)], n = h[Math.min(h.length - 1, k + 1)];
      const step = Math.abs((n % W) - (p % W)) >= Math.abs(((n / W) | 0) - ((p / W) | 0)) ? W : 1;
      if (step === W || (i % W > 0 && i % W < W - 2)) { const j = i + step; if (j < N) { on[j] = 1; far.push([i, step]); } }
    });
    for (const [i, step] of far) { set(i + step, STONE_FAR, 255); kerb(i + 2 * step, KERB_FAR); kerb(i - step, KERB_NEAR); }
    for (const h of halves) for (const i of h) set(i, STONE, 255);
    // the tracks: every route between two explored towns, where no road is drawn
    for (const r of routes()) {
      if (!seen.has(r.a) || !seen.has(r.b)) continue;
      r.px.forEach((i, k) => { if (k % 7 < 4 && !on[i] && !d[i * 4 + 3]) set(i, EARTH, EARTH_A); });
    }
    _set = II.mapTiles.from(d, W, H, _set);
  }

  // The layer as G stands now: rebuilt when the explored towns with a road change. → is there a road to draw?
  function sync() {
    if (typeof G === 'undefined' || !G || !G.regions || !routes()) return false;
    const explored = typeof _fogExplored === 'function' ? _fogExplored : () => true;
    const has = new Set(), built = new Set(), seen = new Set();
    let key = '';
    for (const r of G.regions) {
      if (!r || r.isSea || !explored(r.id)) { if (r && r.road) built.add(r.id); continue; }
      seen.add(r.id);
      key += r.id + (r.road ? '+' : '') + ',';
      if (!r.road) continue;
      built.add(r.id);
      has.add(r.id);
    }
    if (key !== _key) {
      if (_key !== null && !_hasPrev) { _hasPrev = true; _prev = _set; _prevBuilt = _built; }
      _key = key;
      _rev++;
      if (seen.size) build(has, seen); else _set = null;
    }
    _built = built;
    return !!_set;
  }

  // How strongly the roads show: as the towns do (map.js), gone at the realms' view.
  const alpha = () => (typeof mapObjectsAlpha === 'function' ? mapObjectsAlpha() : 1);

  // Draws the roads in ctx's map-space transform (map-territory.js, after the territory layer).
  let _held = false;
  function draw(ctx) {
    if (_held || !sync()) return;
    const a = alpha();
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha *= a;
    II.mapTiles.draw(ctx, _set, 'roads');
    ctx.restore();
  }

  II.mapRoads = Object.assign(II.mapRoads || {}, {
    draw,
    hold(on) { _held = !!on; },                         // (as the towns: map-towns.js hold; none show at the realms' view)
    // the layer's px as tiles (II.mapTiles; read only; null when no road is drawn) — the living map's old look
    pixels: () => (sync() ? _set : null),
    alpha,
    rev: () => { sync(); return _rev; },
    // the living map's changes: the layer now and, if it was rebuilt since the last dropPrev, before
    // (prev: its tiles then, null for none; fresh: the towns that have built a road since)
    fxData: () => {
      sync();
      const d = { rev: _rev, data: _set, prev: undefined, fresh: [] };
      if (_hasPrev) { d.prev = _prev; for (const id of _built) if (!_prevBuilt.has(id)) d.fresh.push(id); }
      return d;
    },
    dropPrev: () => { _hasPrev = false; _prev = null; _prevBuilt = null; },
  });
})();

;
