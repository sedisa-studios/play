// js/diplomacy-ui-clients.js
// ── DIPLOMACY — Clients, and the envoys ──────────────────────────────────────
// The Diplomacy panel's second tab (diplomacy-ui.js is the panel and its Powers tab), as the Powers tab has it: a list at
// the left — your subjects, the free peoples beside you, others' spheres — and whoever is picked on a sheet at the right
// (diplomacy-ui-sheet.js). What the list can't hold pages; the envoys, your reputation and what kin remember stand on the
// panel's head while the tab is open. An envoy is sent from where it would serve: a power's dossier or a subject's sheet.
// Rules sit behind a ? (II.help). The engine is diplomacy-subjects.js, subjects-army.js and subjects-bond.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const U = () => II.diplomacyUi;
  const DC = () => (typeof DIPLOMACY_CONSTANTS !== 'undefined') ? DIPLOMACY_CONSTANTS : {};
  let _open = null;          // the people on the sheet
  let _page = 0, _seek = false;   // the list's page; find the one open on the next draw

  /** Clients you hold, and bordering minors you could take. */
  function _diploMinorStatesData() {
    if (typeof isIndependentOwner !== 'function' || typeof diploClientageStatus !== 'function') {
      return { clients: [], demandable: [], spheres: {} };
    }
    const byOwner = new Map();
    for (const r of G.regions) {
      if (!r || r.isSea) continue;
      const arr = byOwner.get(r.owner);
      if (arr) arr.push(r); else byOwner.set(r.owner, [r]);
    }
    const S = (G.diplomacy && G.diplomacy.subjects) || {};
    const clients = [], demandable = [], spheres = {};
    byOwner.forEach((regions, owner) => {
      if (!owner || owner === II.utils.playerKey()) return;
      const sub = S[owner];
      if (sub && sub.liege === II.utils.playerKey()) { clients.push({ owner, regions, sub }); return; }
      if (!isIndependentOwner(owner)) return;
      if (sub) { (spheres[sub.liege] = spheres[sub.liege] || []).push(owner); return; }
      const st = diploClientageStatus(owner);
      if (st.borders) demandable.push({ owner, regions, st });
    });
    return { clients, demandable, spheres };
  }

  // ── the envoys ──────────────────────────────────────────────────────────────

  const _envoys = () => (G.diplomacy && G.diplomacy.envoys) || {};
  const _envoyHelp = () => {
    const d = DC(), w = II.diplomacy.envoyRates();
    return 'An envoy attends one court. At a great power, opinion grows +' + w.opinion + ' a turn up to +'
      + w.opinionCap + '; with a client, loyalty +' + w.climbing + ' a turn while it climbs. '
      + 'War expels them, and the goodwill fades once they leave. You may keep ' + (d.envoyCap || 3) + '; a new one costs '
      + (d.envoyCost || 120) + ' Au.';
  };

  /** The corps: a token per envoy — dim when posted, lit while one waits — and a place to recruit. */
  function corpsHtml() {
    const E = _envoys(), ids = Object.keys(E), d = DC();
    const cap = d.envoyCap || 3, cost = d.envoyCost || 120;
    const tokens = ids.map(id => {
      const e = E[id];
      const where = e.postedTo ? 'at the court of ' + U().name(e.postedTo) : 'awaits a posting';
      return '<i class="dip-env' + (e.postedTo ? '' : ' is-idle') + '" title="' + diploEsc(e.name) + ' — ' + where + '"></i>';
    }).join('');
    const recruit = ids.length < cap
      ? '<button type="button" class="dip-env-add" data-act="recruit-envoy" title="Recruit an envoy"' + ((G.gold || 0) < cost ? ' disabled' : '') + '>+ ' + cost + ' Au</button>'
      : '';
    return '<span class="dip-envs">' + U().ico('caduceus') + 'Envoys' + tokens + recruit + U().help(_envoyHelp(), 'Envoys') + '</span>'
      + _agentsHtml();
  }

  /** Your agents beside the envoys (espionage.js): a token each — lit while one waits — and a place
   *  to recruit. An agent is posted from a city's Agents tab in the dock. */
  function _agentsHtml() {
    const E = II.espionage, C = ESPIONAGE_CONSTANTS, list = E.list();
    const tokens = list.map(a => {
      const st = E.status(a), r = a.postedTo != null ? R(a.postedTo) : null;
      const where = st === 'free' ? 'awaits a posting' : st === 'returning' ? 'on the way home'
        : (st === 'travelling' ? 'on the way to ' : 'in ') + (r ? r.name : '');
      return '<i class="dip-env' + (st === 'free' ? ' is-idle' : '') + '" title="' + diploEsc(E.title(a) + ' — ' + where) + '"></i>';
    }).join('');
    const recruit = list.length < C.agentCap
      ? '<button type="button" class="dip-env-add" data-act="recruit-agent" title="Recruit an agent"' + ((G.gold || 0) < C.agentCost ? ' disabled' : '') + '>+ ' + C.agentCost + ' Au</button>'
      : '';
    const help = 'An agent is posted from the Agents tab of someone else\'s city beside your land or an army of yours. While it stays you know '
      + 'the city, and it may run one operation a turn; at each turn\'s end it may be caught. You may keep ' + C.agentCap + '; a new one costs ' + C.agentCost + ' Au.';
    return '<span class="dip-envs">' + U().ico('oculus') + 'Agents' + tokens + recruit + U().help(help, 'Agents') + '</span>';
  }

  /** The Envoy line on a court's card: who is there and what it is doing, or who could go. */
  function envoySlotHtml(fid) {
    const E = _envoys(), d = DC(), w = II.diplomacy.envoyRates(), pk = II.utils.playerKey();
    const here = Object.keys(E).map(k => E[k]).find(e => e && e.postedTo === fid);
    const sub = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[fid];
    const isClient = !!(sub && sub.liege === pk);
    let body;
    if (here) {
      let effect;
      if (isClient) {
        const onLadder = (sub.stage || 'amicus') !== 'civitas';
        effect = '<b class="dip-pos">+' + (onLadder ? w.climbing : w.settled) + ' loyalty a turn</b>';
      } else {
        const capO = w.opinionCap;
        const tenure = Math.max(1, (G.turn || 1) - (here.sinceTurn || (G.turn || 1)));
        const cur = Math.min(capO, tenure * w.opinion);
        effect = U().meter(100 * cur / capO, cur >= capO ? 'is-ok' : '') + '<b class="dip-pos">+' + cur + '</b><i>/ +' + capO + '</i>';
      }
      body = U().ico('caduceus', 'dip-envoy__g') + '<span class="dip-envoy__n">' + diploEsc(here.name) + '</span>' + effect
        + U().verb('Recall', { quiet: true, data: ' data-act="recall-envoy" data-id="' + diploEsc(here.id) + '"' });
    } else {
      const dests = (typeof diploEnvoyDestinations === 'function') ? diploEnvoyDestinations() : [];
      if (dests.indexOf(fid) < 0) return '';
      const idle = Object.keys(E).map(k => E[k]).find(e => e && !e.postedTo);
      const gain = '+' + (!isClient ? w.opinion : (sub.stage || 'amicus') !== 'civitas' ? w.climbing : w.settled) + ' a turn';
      if (idle) {
        body = U().verb('Send ' + diploEsc(idle.name), { g: 'caduceus', go: true, cost: gain, data: ' data-act="post-envoy" data-id="' + diploEsc(idle.id) + '" data-fid="' + fid + '"' });
      } else if (Object.keys(E).length < (d.envoyCap || 3)) {
        const cost = d.envoyCost || 120;
        body = U().verb('Recruit an envoy', { g: 'caduceus', cost: cost + ' Au', off: (G.gold || 0) < cost, why: (G.gold || 0) < cost ? 'not enough gold' : '', data: ' data-act="recruit-envoy"' });
      } else {
        body = U().verb('Send an envoy', { g: 'caduceus', off: true, why: 'none free' });
      }
    }
    return '<div class="dip-envoy">' + body + '</div>';
  }

  // ── the panel's head while the tab is open ──────────────────────────────────

  const reachHelp = () => {
    const d = DC();
    return U().help('Demand: at ' + (d.clientageRatio || 10) + '× their strength, more for each subject you took lately and each refusal, they cannot refuse. Sponsor: from ' + (d.clientageSponsorRatio || 3)
      + '× a friendly ruler can be bought. What their kin remember of you moves both. A city given back to them takes ' + Math.round((d.restoredCut || 0.25) * 100) + '% off both for them, fading over ' + (d.restoredTurns || 20)
      + ' turns. One approach a turn; a people that refused waits ' + (d.refusalCooldownTurns || 5) + ' turns.', 'Taking a client');
  };
  function headHtml(warlord) {
    const d = DC(), E = _envoys(), ids = Object.keys(E), posted = ids.filter(id => E[id].postedTo).length;
    const chip = (g, w, v, tip, label) => '<span class="dip-rep">' + U().ico(g) + w + ' ' + v + U().help(tip, label) + '</span>';
    const kinRows = II.diplomacy.kinRows(), kd = k => { const v = (d.kinDeeds || {})[k] || 0; return (v > 0 ? '+' : '−') + Math.abs(v); };
    return chip('caduceus', 'Envoys', '<b>' + posted + ' of ' + (d.envoyCap || 3) + '</b>', _envoyHelp(), 'Envoys')
      + (warlord > 0 ? chip('torch', 'Reputation', '<b>+' + Math.round(warlord * (d.warlordPenaltyPerClient || 0.35) * 100) + '%</b>', 'Each client you took lately makes your neighbours ask ' + Math.round((d.warlordPenaltyPerClient || 0.35) * 100)
        + '% more strength before they yield. It fades after ' + (d.warlordDecayTurns || 15) + ' turns.', 'Reputation') : '')
      + (kinRows.length ? chip('signum', 'Kin', kinRows.slice(0, 1).map(r => diploEsc(r.word) + ' <b class="' + (r.value > 0 ? 'dip-pos' : 'dip-neg') + '">' + (r.value > 0 ? '+' : '−') + Math.abs(r.value) + '</b>').join(''),
        (kinRows.length > 1 ? '<div class="help-rows">' + kinRows.map(r => '<span>' + diploEsc(r.word) + '</span><span>' + (r.value > 0 ? '+' : '−') + Math.abs(r.value) + '</span>').join('') + '</div><br>' : '')
        + 'How you treat one people its kin remember: a sack ' + kd('sack') + ', an occupation ' + kd('occupy') + ', a demand ' + kd('demand') + ', a city restored ' + kd('restore') + ', a client released ' + kd('release')
        + '. Demand’s bar and Sponsor’s price for their peoples rise or fall by as much in percent. It fades a point every ' + Math.round(1 / (d.kinFadePerTurn || 0.2)) + ' turns.', 'Kin') : '');
  }
  /** The head's place, between the tabs and Close: made on first use, so the panel's markup is one for every build. */
  function head(html) {
    const bar = document.querySelector('#diplomacy-modal .ii-modal__head');
    if (!bar) return;
    let el = document.getElementById('dip-head');
    if (!el) { el = document.createElement('div'); el.id = 'dip-head'; bar.insertBefore(el, document.getElementById('diplomacy-modal-close')); }
    el.innerHTML = html;
  }

  // ── the list ────────────────────────────────────────────────────────────────

  function _row(f, small, right, cls) {
    return '<button type="button" class="dip-pow' + (f === _open ? ' is-on' : '') + '" data-act="sheet-open" data-fid="' + f + '" data-client="' + f + '" ' + U().colours(f) + '>' + U().medal(f)
      + '<span class="dip-pow__id"><b>' + U().name(f) + '</b><small' + (cls ? ' class="' + cls + '"' : '') + '>' + small + '</small></span>' + right + '</button>';
  }
  function _subjectRow(c) {
    const l = Math.round(c.sub.loyalty != null ? c.sub.loyalty : 50), m = U().mood(l), ev = U().request(c.owner), o = c.sub.order, T = o && R(o.at);
    const doing = II.subjects.low(c.owner) ? 'Refuses orders' : c.sub.exempt ? 'Exempt' : T ? (o.kind === 'attack' ? 'Attacking ' : 'Defending ') + diploEsc(T.name) : 'Defending';
    return _row(c.owner, ev ? diploEsc(U().asksWord(ev)) : doing, '<span class="dip-loyal ' + m[1] + '">' + l + '<span class="dip-meter" style="--fill:' + l + '%;--tick:' + (DC().sociusLoyalty || 60) + '%"><i></i><b></b></span></span>',
      ev || II.subjects.low(c.owner) ? 'is-break' : T ? 'is-on' : '');
  }
  const _freeRow = m => _row(m.owner, II.diplomacy.isWard(m.owner) ? 'Guaranteed' : 'Free', '<span class="dip-loyal">' + (m.st.ratio >= 20 ? '20+' : m.st.ratio.toFixed(1)) + '×</span>', '');
  const _sphereRow = (l, of) => '<div class="dip-pow dip-pow--still" ' + U().colours(l) + (of.indexOf(_open) >= 0 ? ' data-seek' : '') + '>' + U().medal(l) + '<span class="dip-pow__id"><b>' + U().name(l) + '</b><small title="' + of.map(U().name).join(', ') + '">' + of.map(U().name).join(', ') + '</small></span></div>';

  /** The Clients tab. */
  function clientsHtml() {
    const { clients, demandable, spheres } = _diploMinorStatesData();
    const rank = m => (m.st.wouldDemand ? 0 : m.st.wouldSponsor ? 1 : 2);
    const free = demandable.slice().sort((a, b) => rank(a) - rank(b) || b.st.ratio - a.st.ratio);
    clients.sort((a, b) => (b.sub.type === 'vassal') - (a.sub.type === 'vassal') || U().name(a.owner).localeCompare(U().name(b.owner)));
    const reach = free.filter(m => rank(m) < 2), far = free.filter(m => rank(m) === 2), all = clients.concat(free), held = Object.values(spheres).some(l => l.indexOf(_open) >= 0);
    if (!all.some(m => m.owner === _open) && !held) _open = ((clients.find(c => U().request(c.owner)) || all[0]) || {}).owner || null;
    head(headHtml((demandable[0] && demandable[0].st.warlordClients) || 0));
    const part = (word, rows, help) => (rows.length ? '<div class="dip-list__k">' + word + (help || '') + '</div>' + rows.join('') : '');
    // the reasons' room: the longest list any subject has, and a row for the temple you might build it (no click moves the page)
    const rows = Math.max(6, ...clients.map(c => { const why = II.subjects.reasons(c.owner); return why.length + (why.some(r => r.id === 'temple') ? 0 : 1); }));
    const m = all.find(x => x.owner === _open) || all[0];
    return '<aside class="dip-clist"><div class="dip-clist__in">' + part('Your subjects', clients.map(_subjectRow)) + part('Within reach', reach.map(_freeRow), reachHelp()) + part('Out of reach', far.map(_freeRow))
      + part('Others’ spheres', Object.keys(spheres).map(l => _sphereRow(l, spheres[l])), U().help('The peoples other powers hold. Attacking one is war with its liege.', 'Spheres'))
      + (all.length || Object.keys(spheres).length ? '' : '<div class="dip-none">No people beside your land</div>') + '</div>'
      + '<div class="an-pages dip-cpages" hidden><button type="button" data-cpage="-1" aria-label="Previous peoples">‹</button><i></i><button type="button" data-cpage="1" aria-label="Next peoples">›</button></div></aside>'
      + U().sheetHtml(m, rows, clients[0]);
  }

  /** How many clients want looking at (stalled, or ready for citizenship) — the tab's count while hidden. */
  function clientsAttention() {
    const S = (G.diplomacy && G.diplomacy.subjects) || {}, pk = II.utils.playerKey();
    let n = 0;
    for (const id in S) {
      const s = S[id];
      if (!s || s.liege !== pk) continue;
      const p = (typeof diploStageProgress === 'function') ? diploStageProgress(id) : null;
      if (p && (p.stalled || p.done)) n++;
    }
    return n;
  }

  // ── what the buttons do ─────────────────────────────────────────────────────

  function _after(res) {
    if (res && !res.ok && !res.refused && res.why) II.topbar.hint(res.why);
    if (typeof drawMap === 'function') drawMap();
    if (typeof refresh === 'function') refresh(); else U().render();
  }
  window.diploRecruitEnvoyUI = function () {
    _after((typeof diploRecruitEnvoy === 'function') ? diploRecruitEnvoy() : { ok: false });
  };
  window.diploPostEnvoyUI = function (id, fid) {
    _after((typeof diploPostEnvoy === 'function') ? diploPostEnvoy(id, fid) : { ok: false });
  };
  window.diploRecallEnvoyUI = function (id) {
    _after((typeof diploPostEnvoy === 'function') ? diploPostEnvoy(id, null) : { ok: false });
  };
  window.diploAnnexSubjectUI = function (tid) { U().askAdmit(tid, () => { _open = null; _after(diploAnnexSubject(tid)); }); };
  window.diploDemandClientageUI = function (tid) {
    // Syracuse in the Punic opening: Hiero's envoys come first, as they do on an attack (opening.js) — nothing spent
    if (II.opening && II.opening.intercept && II.opening.intercept(tid)) { II.modals.closeFactions(); return; }
    const st = diploClientageStatus(tid);
    const verb = st.wouldDemand ? 'Demand' : 'Sponsor';
    II.dialog.confirm({ title: verb + ': ' + _diploName(tid) + '?', text: (st.wouldDemand ? 'They yield to your strength and swear to you. ' : 'You buy a friendly ruler, and they swear to you. ') + st.cost + ' ' + (st.costIn === 'influence' ? II.diplomacy.influenceWord() : 'Au') + '.',
      rows: politics.deedRows ? politics.deedRows('subjectGained') : [], yes: verb, no: 'Not yet' }, () => _after(diploDemandClientage(tid)));
  };

  /** The panel's listener hands on what it doesn't know (diplomacy-ui.js). */
  function act(d) {
    if (U().sheetAct(d)) return;
    switch (d.act) {
      case 'sheet-open': if (_open !== d.fid) { _open = d.fid; U().sheetOpened(); U().render(); } break;
      case 'recruit-envoy': diploRecruitEnvoyUI(); break;
      case 'recruit-agent': _after(II.espionage.recruit()); break;
      case 'post-envoy': diploPostEnvoyUI(d.id, d.fid); break;
      case 'recall-envoy': diploRecallEnvoyUI(d.id); break;
      case 'annex': diploAnnexSubjectUI(d.fid); break;
      case 'clientage': diploDemandClientageUI(d.fid); break;
      case 'guarantee': _after(II.diplomacy.guarantee(d.fid)); break;
      case 'levy': {
        const men = II.diplomacy.canCallMen(d.fid);
        if (!men.ok) break;
        const gen = typeof armyGeneral === 'function' ? armyGeneral(men.army) : null;
        II.dialog.confirm({ title: 'Levy from ' + _diploName(d.fid) + '?',
          text: men.band.name + ' (' + ['I', 'II', 'III'][men.tier - 1] + ') join ' + (gen ? gen.name + '’s army' : 'your army') + '. '
            + _diploName(d.fid) + ' loses ' + (DC().levyLoyalty || 10) + ' loyalty.',
          yes: 'Levy', no: 'Not now' }, () => _after(II.diplomacy.callMen(d.fid)));
        break;
      }
    }
  }

  /** Open the tab on a people (the rail's chips, a city's dock). */
  function focusClient(fid) {
    if (!fid) return;
    if (_open !== fid) U().sheetOpened();
    _open = fid;
    _seek = true;
  }

  // The tab never scrolls (the user's rule; bug list V3): what the list can't hold pages, its sections' names with their
  // rows. Measured, not reckoned: the panel's zoom and the window's.
  function fitClients(box) {
    const list = box && box.querySelector('.dip-clist__in'), pager = box && box.querySelector('.dip-cpages');
    if (!list || !pager) return;
    const kids = Array.from(list.children), isHead = e => e.classList.contains('dip-list__k');
    const show = (from, to) => kids.forEach((e, i) => {
      let on = i >= from && i < to;
      if (isHead(e)) { let j = i + 1; on = false; while (j < kids.length && !isHead(kids[j])) { if (j >= from && j < to) on = true; j++; } }
      e.classList.toggle('is-off', !on);
    });
    show(0, kids.length);
    pager.hidden = true;
    if (!list.clientHeight || list.scrollHeight <= list.clientHeight + 1) return;
    pager.hidden = false;                       // (its room counted)
    const pages = [];
    for (let s = 0; s < kids.length && pages.length < 30;) {
      let e = s + 1;
      while (e < kids.length) { show(s, e + 1); if (list.scrollHeight > list.clientHeight + 1) break; e++; }
      pages.push([s, e]);
      s = e;
    }
    if (_seek) { const i = kids.findIndex(e => e.classList.contains('is-on') || e.hasAttribute('data-seek')); if (i >= 0) _page = pages.findIndex(p => i >= p[0] && i < p[1]); }
    _seek = false;
    _page = Math.max(0, Math.min(pages.length - 1, _page));
    show(pages[_page][0], pages[_page][1]);
    pager.querySelector('i').textContent = (_page + 1) + ' / ' + pages.length;
    pager.querySelector('[data-cpage="-1"]').disabled = _page === 0;
    pager.querySelector('[data-cpage="1"]').disabled = _page === pages.length - 1;
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('#dip-clients [data-cpage]');
    if (!b || b.disabled) return;
    _page += Number(b.getAttribute('data-cpage'));
    fitClients(document.getElementById('dip-clients'));
  });
  window.addEventListener('resize', () => fitClients(document.getElementById('dip-clients')));

  II.diplomacyUi = Object.assign(II.diplomacyUi || {}, {
    corpsHtml, envoySlotHtml, clientsHtml, clientsAttention, act, focusClient, fitClients, reachHelp,
  });
})();

;
// js/diplomacy-ui-sheet.js
// ─────────────────────────────────────────────────────────────────────────────
// diplomacy-ui-sheet.js — one people on the Clients tab (docs/features/Implemented/subjects-at-war.md, "Round two" to "Round six").
// II.diplomacyUi.sheetHtml.
//
// A subject of yours: its head on one line (emblem, name, cities, its rank on the ladder with what each rank is worth
// behind the ?, and a request of it that waits), then three columns — Loyalty (why it moves each turn; Placate, an
// envoy), Army (its orders; Arm, Levy) and Bond (the tribute switch; Build, Grant a City, Admit, Release). A free people:
// Clientage and Protection. Every button reads the same: the verb; under it what it changes, or why it can't; at the
// right its price as a glyph and a number, or › when something is chosen next. No click moves the page: what can come and
// go is a fixed row, and the sheet keeps one size for whoever is opened. The rules are subjects-army.js's and
// subjects-bond.js's; the tab, its list and the envoys' corps are diplomacy-ui-clients.js's, whose act() calls act() here.
// Load order: after diplomacy-ui-clients.js. Styles: css/diplomacy-sheet.css.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const U = () => II.diplomacyUi, S = () => II.subjects;
  const esc = s => diploEsc(String(s));
  const ico = (g, c) => U().ico(g, c);
  const ARMY = () => DIPLOMACY_CONSTANTS.subjectArmy, BOND = () => DIPLOMACY_CONSTANTS.subjectBond;
  const STAGES = ['amicus', 'socius', 'civitas'];
  const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
  const loyaltyOf = sub => Math.round(sub.loyalty != null ? sub.loyalty : 50);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const CITIES = n => n + (n === 1 ? ' city' : ' cities');
  const price = (g, n) => ico(g) + n;
  const AU = n => price('aureus', n), INF = n => price('laurus', n), LOY = n => price('libra', n);
  const poor = n => (G.gold || 0) < n;
  let _build = null;     // Build opened on a subject: { sid, at: the city's place among its cities }

  /** Loyal, wavering or near revolt: [word, tone]. */
  const mood = l => (l >= (DIPLOMACY_CONSTANTS.sociusLoyalty || 60) ? ['Loyal', 'is-loyal'] : l >= ARMY().loyalty ? ['Wavering', 'is-waver'] : ['Near revolt', 'is-break']);

  /** A button: the verb, what it changes (green up, red down) or why it can't, its price or ›. o: { off, go, data }. */
  function btn(g, word, fx, cost, o) {
    o = o || {};
    const tone = o.off ? 'is-why' : /^−/.test(fx || '') ? 'is-cost' : /^\+/.test(fx || '') ? '' : 'is-why';
    return '<button type="button" class="dip-btn' + (o.go ? ' dip-btn--go' : '') + '"' + (o.data || '') + (o.off ? ' disabled' : '') + '>' + ico(g)
      + '<span>' + word + (fx ? '<small' + (tone ? ' class="' + tone + '"' : '') + '>' + esc(fx) + '</small>' : '') + '</span>'
      + (cost ? '<em' + (cost === '›' ? ' class="dsh-next"' : '') + '>' + cost + '</em>' : '') + '</button>';
  }
  const act = (a, sid, more) => ' data-act="' + a + '" data-fid="' + sid + '"' + (more || '');
  const help = (rows, label, note) => U().help('<div class="help-rows">' + rows.map(r => '<span>' + r[0] + '</span><span>' + r[1] + '</span>').join('') + '</div>'
    + (note ? '<div class="help-note">' + note + '</div>' : ''), label);
  // (two by name, the rest counted: a great power's dozen would push the head past the sheet)
  const towns = list => '<span class="dip-towns">' + list.slice(0, 2).map(r => '<span>' + esc(r.name) + '</span>').join('')
    + (list.length > 2 ? '<span title="' + esc(list.slice(2).map(r => r.name).join(', ')) + '">+' + (list.length - 2) + '</span>' : '') + '</span>';
  const citiesOf = f => G.regions.filter(r => r && !r.isSea && r.owner === f);

  // ── the head: the rank, and what waits ────────────────────────────────────────────────────────
  function ladder(sid, sub) {
    const words = II.flavour.t('subjects') || {}, at = S().rank(sid), prog = diploStageProgress(sid), DC = DIPLOMACY_CONSTANTS;
    const need = at === 0 ? DC.sociusTurns : DC.civitasTurns, done = at < 2 ? Math.round(100 * (need - prog.remaining) / need) : 100;
    const next = at >= 2 ? '' : prog.stalled ? (DC.sociusLoyalty || 60) + ' loyalty' : plural(prog.remaining, 'turn');
    const row = (w, f) => '<span>' + w + '</span>' + STAGES.map((s, i) => '<b' + (i === at ? ' class="is-here"' : '') + '>' + f(i) + '</b>').join('');
    const A = ARMY(), client = sub.type === 'client', base = S().full(sid) - A.rankUnits[at];
    const reach = n => (!client || n > 50 ? 'unlimited' : plural(n, 'province'));
    const table = '<div class="help-ranks"><span></span>' + STAGES.map((s, i) => '<b' + (i === at ? ' class="is-here"' : '') + '>' + esc(words[s] || s) + '</b>').join('')
      + (client ? row('Army', i => base + A.rankUnits[i] + ' units') : '') + row('Troops', i => 'Tier ' + ['I', 'II', 'III'][i])
      + row('Tribute', i => S().tribute(sid, { tax: 'normal', rank: i }) + ' Au') + row('March range', i => reach(A.reach[i]))
      + row('Attack order', i => (A.attackLoyalty[i] ? '−' + A.attackLoyalty[i] + ' loyalty' : 'free')) + row('Revolt', i => (i ? '–' : 'below ' + (DC.loyaltyRebelBelow || 25)))
      + row('Admission', i => (i === 2 ? II.diplomacy.influenceCost('annex') + ' ' + esc(II.diplomacy.influenceWord()) : '–')) + '</div>'
      + '<div class="help-note">Rises at ' + (DC.sociusLoyalty || 60) + ' loyalty or more. Falls after ' + plural(DC.stageDemotionGrace || 3, 'turn') + ' below it.</div>';
    return '<div class="dip-ladder dsh-ladder' + (prog.stalled ? ' is-stalled' : '') + '">' + STAGES.map((s, i) =>
      '<span class="dip-ladder__s' + (i < at ? ' is-done' : i === at ? ' is-here' : '') + '">' + esc(words[s] || s) + '</span>'
      + (i < 2 ? '<span class="dsh-run"><em>' + (i === at ? next : '') + '</em><span class="dip-ladder__run"><i style="--fill:' + (i < at ? 100 : i === at ? done : 0) + '%"></i></span></span>' : '')).join('')
      + U().help(table, 'Ranks') + '</div>';
  }
  /** Its request that waits for your answer (diplomacy.js's queue), or null. */
  const request = sid => ((G.diplomacy && G.diplomacy.pending) || []).find(e => e && e.factionId === sid && !diploEventLapse(e)) || null;
  const ASKS = { subject_unrest: ['Unrest', 'Placate', 'Dismiss'], subject_autonomy: ['Petition', '', ''], client_succession: ['Succession', '', ''] };
  const asks = ev => (ASKS[ev.kind] || [])[0] || ev.title || 'Request';
  const askCost = ev => (ev.kind === 'client_succession' ? (ev.data || {}).cost || 60 : ev.kind === 'subject_unrest' ? DIPLOMACY_CONSTANTS.placateCost || 60 : 0);
  function ask(sid) {
    const ev = request(sid);
    if (!ev) return '';
    const w = ASKS[ev.kind] || [], bar = diploEventBar(ev), cost = askCost(ev);
    return '<div class="dsh-ask"><span>' + esc(asks(ev)) + U().help(esc(ev.text || ''), 'The message') + '</span>'
      + '<button type="button" class="dip-btn dip-btn--go" data-act="answer" data-ev="' + esc(ev.id) + '" data-yes="1"' + (bar ? ' disabled title="' + esc(bar) + '"' : '') + '><span>' + esc(w[1] || ev.yesLabel || 'Accept') + '</span>'
      + (cost ? '<em>' + AU(cost) + '</em>' : '') + '</button>'
      + '<button type="button" class="dip-btn" data-act="answer" data-ev="' + esc(ev.id) + '" data-yes="0"><span>' + esc(w[2] || ev.noLabel || 'Decline') + '</span></button></div>';
  }
  const head = (f, list, rest) => '<div class="dsh-hd">' + U().medal(f, 'dip-medal--lg') + '<div class="dsh-id"><b>' + U().name(f) + '</b>' + towns(list) + '</div>' + (rest || '') + '</div>';

  // ── a subject's three columns ─────────────────────────────────────────────────────────────────
  function loyalty(sid, sub, rows) {
    const DC = DIPLOMACY_CONSTANTS, l = loyaltyOf(sub), m = mood(l), why = S().reasons(sid), sum = why.reduce((n, r) => n + r.n, 0), with_ = S().riseWith(sid);
    const tone = n => (n > 0 ? 'dip-pos' : n < 0 ? 'dip-neg' : 'dsh-nil');
    const line = (w, n, cls) => '<div class="dsh-row' + (cls || '') + '"><span>' + w + '</span><b class="' + tone(n) + '">' + (n ? sgn(n) : '0') + '</b></div>';
    const cd = DC.placateCooldown || 5, wait = sub._lastPlacated ? Math.max(0, cd - ((G.turn || 1) - sub._lastPlacated)) : 0, gift = DC.placateCost || 60;
    const placate = l >= 100 ? ['Already at 100', true] : wait ? ['Again in ' + plural(wait, 'turn'), true] : ['+' + (DC.placateLoyalty || 15) + ' loyalty', poor(gift)];
    const env = S().envoyAt(sid), worth = S().envoyWorth(sid), E = Object.values((G.diplomacy && G.diplomacy.envoys) || {}), idle = E.find(e => e && !e.postedTo);
    const hire = !idle && E.length < (DC.envoyCap || 3), fee = DC.envoyCost || 120;
    const envoy = env ? btn('caduceus', 'Recall Envoy', '−' + worth + ' loyalty per turn', '', { data: ' data-act="recall-envoy" data-id="' + esc(env.id) + '"' })
      : btn('caduceus', 'Send Envoy', idle || hire ? '+' + worth + ' loyalty per turn' : 'No envoy free', hire ? AU(fee) : '', { off: !(idle || (hire && !poor(fee))), data: act('sheet-envoy', sid) });
    return '<div class="dsh-col"><div class="dsh-k">' + ico('libra') + 'Loyalty'
      + help([[(DC.sociusLoyalty || 60) + ' and above', 'rank rises'], ['Below ' + ARMY().loyalty, 'no orders, no tribute'], ['Below ' + (DC.loyaltyRebelBelow || 25), 'may revolt']], 'Loyalty') + '</div>'
      + '<div class="dsh-big ' + m[1] + '"><b>' + l + '</b><span>' + m[0] + '</span>'
      + (with_.length ? '<em title="' + esc(with_.map(f => fac(f).name).join(', ')) + '">with ' + (with_.length > 1 ? with_.length + ' others' : U().name(with_[0])) + '</em>' : S().held(sid) ? '<em class="is-held">No revolt: ' + plural(S().held(sid), 'turn') + '</em>' : '') + '</div>'
      + '<div class="dsh-bar ' + m[1] + '" style="--fill:' + l + '%"><i></i><u style="--at:' + (DC.loyaltyRebelBelow || 25) + '%" data-w="Revolt"></u><u style="--at:' + (DC.sociusLoyalty || 60) + '%" data-w="Rank"></u></div>'
      + '<div class="dsh-why" style="--rows:' + (rows + 1) + '">' + why.map(r => line(r.word, r.n)).join('') + line('Per turn', sum, ' is-sum') + '</div>'
      + '<div class="dsh-acts">' + btn('amphora', 'Placate', placate[0], AU(gift), { off: placate[1], data: act('placate', sid) }) + envoy + '</div></div>';
  }

  function army(sid, sub) {
    const A = S().army(sid), full = S().full(sid), have = A ? S().units(A) : 0, o = sub.order, T = o && R(o.at), no = S().low(sid), free = S().exempt(sid);
    const back = free ? LOY(BOND().exemptBack) : '', now = free ? 'exempt' : o ? o.kind : 'home';
    const reach = k => (no || free ? [] : targets(sid, k)), dCan = reach('defend').length, aCan = reach('attack').length;
    const ord = (k, g, word, end, off, a) => '<button type="button" aria-pressed="' + (now === k) + '"' + (now === k || off ? (off && now !== k ? ' disabled' : '') : '') + act('sheet-order', sid, ' data-order="' + a + '"') + '>'
      + ico(g) + word + (end ? '<em' + (end === '›' ? ' class="dsh-next"' : '') + '>' + end + '</em>' : '') + '</button>';
    const pick = (k, g, word, can) => ord(k, g, now === k ? (k === 'attack' ? 'Attack ' : 'Defend ') + esc(T.name) : word, free ? '' : can ? '›' : no ? '' : 'None in reach', !can, k);
    const arm = S().canArm(sid), men = sub.type === 'client' ? II.diplomacy.canCallMen(sid) : null;
    const levy = men && btn('cohors', 'Levy', men.ok ? '+' + plural(men.band.units.reduce((n, l) => n + (l.n || 0), 0), 'unit') + ' for you' : men.band ? cap(men.why) : 'No men to send', LOY(DIPLOMACY_CONSTANTS.levyLoyalty || 10), { off: !men.ok, data: act('levy', sid) });
    return '<div class="dsh-col"><div class="dsh-k">' + ico('gladii') + 'Army'
      + help([['Defend a City', 'joins your garrison'], ['Attack a City', 'marches on the enemy'], ['Exempt from War', 'stays home, double tribute']], 'Army', sub.type === 'vassal' ? 'Under no order, a vassal goes for your enemies by itself.' : '')
      + '<em' + (no ? ' class="is-break"' : '') + '>' + (no ? 'Refuses orders' : have + ' / ' + full + ' units') + '</em></div>'
      + '<div class="dsh-units">' + Array.from({ length: full }, (_, i) => '<i' + (i < have ? '' : ' class="is-gap"') + '></i>').join('') + '</div>'
      + '<div class="dsh-orders">' + ord('home', 'urbs', 'Defend Homeland', back, false, 'home') + pick('defend', 'scutum', 'Defend a City', dCan) + pick('attack', 'gladii', 'Attack a City', aCan)
      + ord('exempt', 'nummi', 'Exempt from War', '', no, 'exempt') + '</div>'
      + '<div class="dsh-acts">' + btn('gladius', 'Arm', arm.n && !arm.why ? '+' + plural(arm.n, 'unit') : arm.why, AU(arm.cost), { off: !arm.ok, data: act('sheet-arm', sid) }) + (levy || '') + '</div></div>';
  }
  const cap = w => String(w || '').charAt(0).toUpperCase() + String(w || '').slice(1).replace(/(\d+)t$/, '$1 turns');

  function bond(sid, sub, list) {
    const no = S().low(sid), t = S().tax(sid), kin = diploPeopleCulture(sid);
    if (_build && _build.sid === sid) {
      const at = ((_build.at % list.length) + list.length) % list.length, r = list[at], g = { market: 'nummi', barracks: 'gladii', temple: 'laurus' }, W = BOND().works;
      const fx = { market: '+' + W.market + ' tribute per turn', barracks: '+' + W.barracks + ' units', temple: '+' + W.temple + ' loyalty per turn' };
      return '<div class="dsh-col dsh-col--bond"><div class="dsh-k"><button type="button" class="dsh-back"' + act('sheet-build', sid, ' data-to="close"') + ' aria-label="Back">‹</button>Build in ' + esc(r.name)
        + (list.length > 1 ? '<em>' + (at + 1) + ' / ' + list.length + '<button type="button" class="dsh-back"' + act('sheet-build', sid, ' data-to="next"') + ' aria-label="Next city">›</button></em>' : '') + '</div>'
        + '<div class="dsh-acts dsh-acts--pick">' + S().buildable(sid, r).map(b => btn(g[b.id], esc(b.name), b.why || fx[b.id], b.built ? '' : AU(b.cost), { off: !b.ok, data: act('sheet-raise', sid, ' data-city="' + r.id + '" data-b="' + b.id + '"') })).join('') + '</div></div>';
    }
    const give = S().grantable(sid).length, can = S().canAdmit(sid), pay = II.diplomacy.canSpendInfluence('annex');
    return '<div class="dsh-col dsh-col--bond"><div class="dsh-k">' + ico('signum') + 'Bond'
      + help([['Build', 'stays theirs, yours on admission'], ['Grant a City', 'one of yours, beside their land'], ['Release', 'independent again']], 'Bond') + '</div>'
      + '<div class="dsh-tax" role="group" aria-label="Tribute per turn"><span>Tribute per turn</span>' + S().TAX.map(k => '<button type="button" aria-pressed="' + (t === k) + '"' + (no ? ' disabled' : '') + act('sheet-tax', sid, ' data-tax="' + k + '"') + '>'
        + k.charAt(0).toUpperCase() + k.slice(1) + '<b>' + S().tribute(sid, { tax: k }) + '</b></button>').join('') + '</div>'
      + '<div class="dsh-acts">' + btn('forum', 'Build', no ? 'Refused below ' + ARMY().loyalty + ' loyalty' : 'Tribute, army or loyalty', '›', { off: no, data: act('sheet-build', sid, ' data-to="open"') })
      + btn('urbs', 'Grant a City', give ? '+' + BOND().grantLoyalty + ' loyalty' : 'None beside their land', '›', { off: !give, data: act('sheet-grant', sid) })
      + btn('diadema', 'Admit to the Realm', can.ok ? '+' + CITIES(list.length) : can.why, INF(pay.cost), { go: can.ok && pay.ok, off: !can.ok || !pay.ok, data: act('annex', sid) })
      + btn('vexillum', 'Release', kin ? '+' + ((DIPLOMACY_CONSTANTS.kinDeeds || {}).release || 10) + ' with ' + kinWord(kin) : 'A truce follows', '', { data: act('release', sid) }) + '</div></div>';
  }
  const kinWord = c => { const w = II.diplomacy.kinWord ? II.diplomacy.kinWord(c) : c; return w; };

  // ── a free people ─────────────────────────────────────────────────────────────────────────────
  function freeHtml(m, rows, like) {
    const st = m.st, have = st.ratio >= 20 ? '20+' : st.ratio.toFixed(1), kin = (DIPLOMACY_CONSTANTS.kinDeeds || {}).guarantee || 5, kw = kinWord(diploPeopleCulture(m.owner));
    const inf = diploInfluenceCost('demand'), demand = st.wouldDemand, gold = st.costIn === 'gold' ? st.cost : 0, cut = Math.round(st.given.cut * 100);
    const g = II.diplomacy.canGuarantee(m.owner), ward = II.diplomacy.isWard(m.owner), block = cap(st.blockWord);
    const row = (w, v) => '<div class="dsh-row"><span>' + w + '</span><b>' + v + '</b></div>';
    return '<section class="dsh" ' + U().colours(m.owner) + '>' + head(m.owner, m.regions) + '<div class="dsh-cols dsh-cols--free">'
      + '<div class="dsh-col"><div class="dsh-k">' + ico('gladii') + 'Clientage' + U().reachHelp() + '<em>' + have + '×</em></div>' + row('Demand', 'from ' + st.requiredRatio.toFixed(1) + '×') + row('Sponsor', 'from ' + st.sponsorRatio.toFixed(1) + '×')
      + (cut ? row('Restored city', '−' + cut + '%') : '')
      + '<div class="dsh-acts">' + btn('gladii', 'Demand', !demand ? 'Too weak' : st.blockedBy ? block : '+1 client', INF(demand ? st.cost : inf), { off: !demand || !!st.blockedBy || II.diplomacy.influence() < st.cost, data: act('clientage', m.owner) })
      + btn('nummi', 'Sponsor', demand ? 'They yield to a demand' : !st.wouldSponsor ? 'Too weak' : st.blockedBy ? block : '+1 client', AU(gold || DIPLOMACY_CONSTANTS.clientageSponsorCost || 300), { off: !st.wouldSponsor || !!st.blockedBy || poor(st.cost), data: act('clientage', m.owner) }) + '</div></div>'
      + '<div class="dsh-col"><div class="dsh-k">' + ico('turris') + 'Protection' + U().help('A great power that takes a city of theirs hands you a claim and a call.', 'Protection') + '</div><div class="dsh-acts">'
      + btn('turris', 'Guarantee', ward ? 'Guaranteed' : '+' + kin + ' with ' + kw, INF(g.cost), { off: ward || !g.ok, data: act('guarantee', m.owner) }) + '</div></div>'
      // (a subject's tallest column, laid out but unseen: the sheet stands as tall as a subject's)
      + (like ? '<div class="dsh-like" aria-hidden="true" inert>' + loyalty(like.owner, like.sub, rows) + '</div>' : '') + '</div></section>';
  }

  /** The sheet of whoever is open: { sub, regions } a subject of yours, or { st, regions } a free people. rows: the most
   *  reasons any subject of yours has, the room every sheet keeps. like: a subject, whose height a free people's sheet takes. */
  function sheetHtml(m, rows, like) {
    if (!m) return '<section class="dsh"></section>';
    if (!m.sub) return freeHtml(m, rows, like);
    return '<section class="dsh" ' + U().colours(m.owner) + '>' + head(m.owner, m.regions, ladder(m.owner, m.sub) + ask(m.owner))
      + '<div class="dsh-cols">' + loyalty(m.owner, m.sub, rows) + army(m.owner, m.sub) + bond(m.owner, m.sub, m.regions) + '</div></section>';
  }

  // ── the orders given on the map ───────────────────────────────────────────────────────────────
  /** The cities its army could be sent to now, of one kind. */
  function targets(sid, kind) {
    const a = S().army(sid);
    if (!a) return [];
    const seen = {}, out = [];
    let ring = [a.locationId];
    seen[a.locationId] = true;
    const look = r => { if (r && !r.isSea && !out.includes(r) && II.utils.isPlayerKey(r.owner) === (kind === 'defend') && S().can(sid, r).ok) out.push(r); };
    if (kind === 'defend') look(R(a.locationId));
    while (ring.length) {
      const next = [];
      ring.forEach(id => adj(id).forEach(n => { if (seen[n]) return; seen[n] = true; const r = R(n); look(r); if (S().friendly(sid, r)) next.push(n); }));
      ring = next;
    }
    return out;
  }
  // the panel steps aside, the cities light up, and the one clicked is handed on
  function onMap(list, kind, then) {
    const kinds = {};
    list.forEach(r => { kinds[r.id] = kind; });
    U().close();
    II.map.centreOn(list[0]);
    const end = II.topbar.hintWhile(kind === 'attack' ? 'Choose the city to attack' : kind === 'land' ? 'Choose the city to defend' : 'Choose the city to grant');
    II.armyOrders.focus({ kinds, routes: [], end, pick: id => { II.armyOrders.focus(null); then(R(id)); } });
  }

  function after(res) {
    if (res && !res.ok && res.why) II.topbar.hint(cap(res.why) + '.');
    if (typeof drawMap === 'function') drawMap();
    window.refresh();
  }
  /** A button of the sheet's (diplomacy-ui-clients.js act hands on what it doesn't know). True when it was. */
  function doAct(d) {
    const sid = d.fid, sub = G.diplomacy.subjects[sid];
    switch (d.act) {
      case 'sheet-tax': S().setTax(sid, d.tax); after(); return true;
      case 'sheet-arm': after(S().arm(sid)); return true;
      case 'sheet-build': _build = d.to === 'close' ? null : d.to === 'next' ? { sid, at: _build.at + 1 } : { sid, at: 0 }; U().render(); return true;
      case 'sheet-raise': { const r = S().build(sid, d.city, d.b); if (r.ok) _build = null; after(r); return true; }
      case 'sheet-envoy': {
        let id = Object.keys(G.diplomacy.envoys || {}).find(k => !G.diplomacy.envoys[k].postedTo);
        if (!id) { const r = diploRecruitEnvoy(); if (!r.ok) { after(r); return true; } id = Object.keys(G.diplomacy.envoys).find(k => !G.diplomacy.envoys[k].postedTo); }
        after(diploPostEnvoy(id, sid));
        return true;
      }
      case 'sheet-order':
        if (d.order === 'home') { if (sub.exempt) after(S().setExempt(sid, false)); else if (sub.order) { S().recall(sid); after(); } }
        else if (d.order === 'exempt') after(S().setExempt(sid, true));
        else {
          const list = targets(sid, d.order);
          if (list.length) onMap(list, d.order === 'attack' ? 'attack' : 'land', r => { II.cityDock.open(r.id, 'subjects', 'sub:' + sid); II.map.centreOn(r); });
        }
        return true;
      case 'sheet-grant': {
        const list = S().grantable(sid);
        if (list.length) onMap(list, 'march', r => II.dialog.confirm({ title: 'Grant ' + r.name + '?', text: r.name + ' and its garrison go to ' + fac(sid).name + '. +' + BOND().grantLoyalty + ' loyalty.', yes: 'Grant', no: 'Keep it', danger: true },
          () => after(S().grant(sid, r.id))));
        return true;
      }
    }
    return false;
  }
  /** Another people opened: Build closes. */
  const opened = () => { _build = null; };

  // ── admission: what it brings, beside the same cities taken by force ──────────────────────────
  function admitModal() {
    let m = document.getElementById('admit-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'admit-modal';
    m.className = 'ii-modal ii-modal--dialog occ-modal occ-modal--two';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-labelledby', 'admit-title');
    m.innerHTML = '<div class="ii-modal__card ii-modal__card--dialog occ-card dlg-accented"><div class="occ-hero"></div><div class="occ-table"></div><div class="admit-fx"></div>'
      + '<div class="ii-modal__actions"><button type="button" class="btn ii-modal__btn" data-admit="no">Cancel</button><button type="button" class="btn ii-modal__btn ii-modal__btn--go" data-admit="yes"></button></div></div>';
    document.body.appendChild(m);
    return m;
  }
  /** The card that asks; then(): admit it. */
  function askAdmit(sid, then) {
    const m = admitModal(), f = S().admission(sid), A = II.flavour.t('assimilation') || {}, cost = II.diplomacy.influenceCost('annex'), u = OCCUPATION.unitHold || 10;
    const key = (c, g, w) => '<span class="occ-k occ-c--' + c + '">' + ico(g) + w + '</span>';
    const v = (w, sub, cls) => '<span class="occ-v occ-v--s ' + cls + '"><b>' + w + '</b></span>' + (sub ? '<span class="occ-u">' + sub + '</span>' : '');
    const col = (on, g, w, c) => '<div class="occ-pol' + (on ? ' is-on' : '') + '"><span class="occ-c occ-c--head"><span class="occ-pol__g">' + ico(g) + '</span><b class="occ-pol__name">' + w + '</b></span>'
      + ['gold', 'settle', 'unrest', 'assim', 'city'].map((k, i) => '<span class="occ-c occ-c--' + k + '">' + c[i] + '</span>').join('') + '</div>';
    const marks = '<span class="res-marks"><span class="res-marks__row">' + '<i class="res-mark res-mark--last"></i>'.repeat(Math.round(f.force.lasting / u)) + '<i class="res-mark res-mark--anger"></i>'.repeat(Math.round(f.force.anger / u)) + '</span></span>';
    const many = f.cities.length > 1, gain = 'occ-v--gain', bad = 'is-short';
    m.querySelector('.occ-hero').innerHTML = '<span class="occ-town">' + U().medal(sid, 'dip-medal--lg') + '</span><div><div class="notice__eyebrow">Admission</div><div id="admit-title" class="notice__title">' + U().name(sid) + '</div>'
      + '<div class="occ-from">' + esc(f.cities.map(r => r.name).join(' · ')) + '</div></div>';
    m.querySelector('.occ-table').innerHTML = '<div class="occ-keys"><span class="occ-k occ-c--head"></span>' + key('gold', 'aureus', 'Income') + key('settle', 'hora', 'Resistance') + key('unrest', 'torch', 'Unrest')
      + key('assim', 'laurus', esc(A.noun || 'Assimilation')) + key('city', 'cohors', 'Army') + '</div>'
      + col(true, 'diadema', 'Admission', [v('+' + f.income, 'replaces ' + f.tribute + ' tribute', gain), v('0', '', gain), v('0', '', gain), v(f.assim + '%', '', gain), f.units ? v('+' + plural(f.units, 'unit'), f.upkeep + ' Au upkeep', gain) : v('–', '', '')])
      + col(false, 'gladii', 'Conquest', [v('+' + f.force.income, 'ungarrisoned', bad), marks + '<span class="occ-alt is-loss">' + plural(f.force.soldiers, 'unit') + (many ? ' per city' : '') + '</span>', v('+' + f.force.unrest, many ? 'per city' : '', bad), v('0%', '20+ turns', bad), v('0 units', '', bad)]);
    const rows = politics.deedRows ? politics.deedRows('subjectAdmitted') : [];
    const fx = m.querySelector('.admit-fx');
    fx.textContent = '';
    if (rows.length && II.fx) II.fx.ledger(rows, fx, { mode: 'tone', detail: 'tip' });
    m.querySelector('[data-admit="yes"]').innerHTML = 'Admit<span class="cab-btn__price">' + ico('laurus') + cost + '</span>';
    m.onclick = e => {
      const b = e.target.closest && e.target.closest('[data-admit]');
      if (!b) return;
      II.dialog.close(m);
      if (b.getAttribute('data-admit') === 'yes') then();
    };
    II.dialog.accent(m, (FACTION_DATA[sid] || {}).border);
    II.dialog.open(m, { label: 'Admission' });
  }

  II.diplomacyUi = Object.assign(II.diplomacyUi || {}, { sheetHtml, sheetAct: doAct, sheetOpened: opened, askAdmit, request, asksWord: asks, mood });
})();

;
// js/city-dock-card.js
// ─────────────────────────────────────────────────────────────────────────────
// city-dock-card.js — the city's card in the dock (campaign docks v2, docs/features/Implemented/campaign-docks-v2.md).
// II.cityDock.card.
//
// What the left region panel said, folded into the dock's left half: the town's line (its owner, role,
// province, state) with its trait's laurel at the end, and four rows of one height in every state —
// your city: Au a turn, people, assimilation, then its province's three; while it resists, its hold
// against its resistance first and the province behind its name on the line. Someone else's: its
// garrison (? until an agent counts it), walls, Au a turn, disquiet. Every breakdown behind a ?
// (help-marks.js). The Garrison tab's line and cards use defence(), need() and borders(); a free
// people's line uses clientage(). A sea's card is its coasts.
// city-dock.js draws the head (the name, ‹ ›, Appoint) and puts these in place.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const esc = s => escapeHtml(String(s));
  const ico = (g, cls) => '<span class="roman-ico roman-ico--' + g + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
  const num = n => String(Math.round(n * 10) / 10);
  const signed = n => (n < 0 ? '−' : '+') + num(Math.abs(n));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // a breakdown's rows; its sum is the figure beside it
  const rows = list => '<div class="help-rows">' + list.map(([k, v]) => '<span>' + esc(k) + '</span><span>' + v + '</span>').join('') + '</div>';
  const pct = v => Math.max(0, Math.min(100, Math.round(v)));

  /** A row: its glyph, the figure, what it counts, its rate (or its state), its ?; a meter under it. */
  function row(glyph, value, unit, o) {
    o = o || {};
    const rate = o.cut ? '<em class="is-down">' + esc(o.cut) + '</em>'
      : o.still ? '<em class="is-still">' + esc(o.still) + '</em>'
      : o.rate ? '<em' + (o.rate < 0 ? ' class="is-down"' : '') + '>' + (o.rate > 0 ? '▲' : '▼') + num(Math.abs(o.rate)) + '</em>' : '<em></em>';
    return '<div class="dk-row' + (o.unknown ? ' is-unknown' : '') + '">' + ico(glyph) + '<b>' + esc(value) + '</b>'
      + '<span class="dk-row__u">' + esc(unit) + '</span>' + rate
      + (o.tip ? II.help.mark(o.tip, unit) : '<span></span>')
      + (o.meter != null ? '<span class="dk-row__m" data-fill="' + pct(o.meter) + '"><i></i>'
        + (o.tick != null ? '<b class="dk-row__tick" data-at="' + pct(o.tick) + '"></b>' : '') + '</span>' : '')
      + '</div>';
  }

  const traits = r => [REGION_TRAITS[r.id], REGION_TRAITS[r.province]].filter(Boolean);
  /** The trait's laurel, at the end of the town's line: its name and what it does behind it. */
  function laurel(r) {
    const t = traits(r);
    if (!t.length) return '';
    const theirs = !II.utils.isPlayerKey(r.owner);
    return '<span class="ii-q cd-trait" tabindex="0" role="button" aria-label="' + esc(t.map(x => x.name).join(', ')) + '">' + ico('laurus')
      + '<span class="ii-q__tip">' + t.map(x => '<b>' + esc(x.name) + '</b><br>' + esc(x.desc) + (theirs ? ' Yours if you take it.' : '')).join('<br><br>') + '</span></span>';
  }

  // ── the weather this turn (docs/features/campaign-weather.md §5) ──────────────
  const WX_GLYPH = { rain: 'imber', storm: 'procella', snow: 'nix', blizzard: 'nix', fog: 'nebula', overcast: 'nubes', heat: 'sol', sandstorm: 'pulvis' };   // clear and a calm sea: no mark
  /** A town's or a sea's weather this turn, a mark at the end of its line: the glyph, and its name and
   *  what it does in a battle behind it. None when it is clear. */
  function weather(r) {
    if (!r || !(window.II && II.weather && II.weather.at)) return '';
    const sea = !!(r.isSea || isSeaZone(r.id)), w = II.weather.at(sea ? r.id : r);
    if (!WX_GLYPH[w]) return '';
    const E = ((sea ? window.SEA_WEATHERS : window.WEATHERS) || {})[w] || {}, pc = v => signed(Math.round((v - 1) * 100)) + ' %', fx = [];
    if (E.arrows) fx.push('arrows ' + pc(E.arrows));
    if (E.cav) fx.push('cavalry charges ' + pc(E.cav));
    if (E.drain) fx.push('morale wears down');
    if (E.ram) fx.push('rams ' + pc(E.ram));
    if (E.volley) fx.push('missiles ' + pc(E.volley));
    const name = II.weather.label(w, sea);
    return '<span class="ii-q cd-trait cd-wx" tabindex="0" role="button" aria-label="' + esc(name) + '">' + ico(WX_GLYPH[w])
      + '<span class="ii-q__tip"><b>' + esc(name) + '</b> this turn.' + (fx.length ? '<br>In battle: ' + fx.join(', ') + '.' : '') + '</span></span>';
  }

  // ── your city ────────────────────────────────────────────────────────────────

  // Income, as the treasury counts it (regionIncomeParts): the land's, then what adds or cuts.
  function incomeTip(r, ip) {
    const L = romanizationLabels();
    const tr = traits(r).filter(t => t.type === 'income_bonus').map(t => t.name).join(', ');
    const LABEL = { land: 'Land', winter: 'Winter', road: 'Road', trait: tr || 'Trait', buildings: 'Buildings',
      romanized: cap(L.past), tier: TIER_NAMES[r.tier] || 'Tier', pacifying: r.resistance > 0 ? 'Resistance' : 'Market shared', blockaded: 'Blockaded port' };
    return '<b>Income, as the treasury counts it</b>'
      + rows(ip.parts.map((p, i) => [LABEL[p.key] || p.key, i ? signed(p.value) : num(p.value)]));
  }
  // The people: the meter runs to the next tier's threshold.
  function peopleTip(r) {
    const t = r.tier || 1;
    if (t >= 5) return '<b>' + esc(TIER_NAMES[t]) + '</b>, the highest tier.';
    if (t === 4 && r.capital !== true) return '<b>' + esc(TIER_NAMES[t]) + '</b>, the highest tier below the capital.';
    return 'The meter runs to <b>' + nextTierThreshold(r) + '</b>, when the city can be promoted to a ' + esc(TIER_NAMES[t + 1].toLowerCase()) + '.';
  }
  // Assimilation: its sources a turn; past the meter's mark the city also pays.
  function assimilationTip(r) {
    const L = romanizationLabels(), fx = ROMANIZATION.effects || {};
    const LABEL = { colonia: II.flavour.t('colony'), temple: II.flavour.building('temple').name, market: II.flavour.building('market').name,
      'city synergy': 'Buildings together' };
    return '<b>' + esc(L.noun) + ' a turn</b>'
      + rows(romanizationBreakdownForRegion(r).map(p => [LABEL[p.label] || cap(p.label), signed(p.value)]))
      + '<div class="help-note">From ' + (fx.incomeBonusThreshold || 60) + ' (the mark), +' + (fx.incomeBonusPerRegion || 1) + ' Au a turn.</div>';
  }

  // The province's three: its cities together — what its name's ? says, and the card's fourth row.
  function provinceTip(r) {
    const g = PROVINCE_GROUPS[r.province];
    if (!g) return '';
    const pm = provinceModifiers(r.province), L = romanizationLabels();
    return '<b>' + esc(g.name) + '</b> · ' + pm.cities + (pm.cities === 1 ? ' city' : ' cities')
      + rows([['Income', '+' + pm.incomePct + '%'], ['People a turn', signed(pm.growth)], [cap(L.past) + ' a turn', signed(pm.assimilation)]])
      + '<div class="help-note">Your cities in ' + esc(g.name) + ', together: income from buildings and tiers over the land\'s own; people a turn; '
      + esc(L.noun.toLowerCase()) + ' a turn.</div>';
  }
  /** The province's name for the town's line, its three behind it. */
  function provinceName(r) {
    const g = PROVINCE_GROUPS[r.province];
    if (!g) return '';
    if (!II.utils.isPlayerKey(r.owner)) return esc(g.name);
    return '<span class="fx-q" tabindex="0" role="button">' + esc(g.name) + '<span class="ii-q__tip">' + provinceTip(r) + '</span></span>';
  }
  function provinceRow(r) {
    const g = PROVINCE_GROUPS[r.province];
    if (!g) return '';
    const pm = provinceModifiers(r.province), L = romanizationLabels();
    const v = (glyph, t, what) => '<span class="dk-prov__v" title="' + esc(what) + '">' + ico(glyph) + esc(t) + '</span>';
    return '<div class="dk-row dk-prov">' + ico('capitolium')
      + '<span class="dk-prov__n fx-q" tabindex="0" role="button">' + esc(g.name) + '<span class="ii-q__tip">' + provinceTip(r) + '</span></span>'
      + v('aureus', '+' + pm.incomePct + '%', 'income') + v('urbs', signed(pm.growth), 'people a turn') + v('laurus', signed(pm.assimilation), L.past + ' a turn')
      + '</div>';
  }

  // A city of yours still resisting (settlement.js, resistance v2, docs/features/resistance-v2.md §9.7): your hold
  // against its resistance, its state, the two-part bar; the rules behind the ?.
  function resistanceRow(r, v) {
    const O = typeof OCCUPATION !== 'undefined' ? OCCUPATION : {}, L = romanizationLabels();
    const tip = '<b>The bar</b>: what your men hold (bronze, from the left) against what ' + esc(r.name) + ' resists (red, from the right): '
      + 'its lasting part darker, its anger lined. Past the middle mark, it is held.'
      + '<br><br><b>Its resistance</b> is two parts: the <b>lasting</b> part, how foreign its people is to yours, which only '
      + esc(L.noun.toLowerCase()) + ' wears away (gone at ' + ((O.lasting || {}).endAt || 90) + '%); and the <b>anger</b> of its taking, which falls each turn with the men in it.'
      + '<br><br><b>What holds it</b>: ' + O.unitHold + ' for each soldier of yours in the city, garrison or army; ' + O.guardHold + ' for each of its town guards.'
      + '<br><br><b>What you don\'t hold</b> costs that many % of its income; from ' + O.lockAt + ' it can\'t recruit or build; over ' + O.riseOver
      + ' it may rise. Across the realm it stirs unrest: +1 a turn for each ' + O.unrestPer + '.';
    const st = v.rise > 0 ? ['is-down', 'may rise ' + Math.round(v.rise * 100) + '%'] : v.locked ? ['is-down', 'locked −' + v.toll + '%']
      : v.pressure > 0 ? ['is-warn', '−' + v.toll + '% income'] : ['', 'held'];
    return '<div class="dk-row dk-row--res">' + ico('hora') + '<b>' + v.hold + '</b><span class="dk-row__u">of ' + v.resistance + ' held</span>'
      + II.settlement.barHtml(v.hold, v.resistance, v.lasting, v.anger)
      + '<em' + (st[0] ? ' class="' + st[0] + '"' : '') + '>' + esc(st[1]) + '</em>' + II.help.mark(tip, 'Resistance') + '</div>';
  }
  /** The resistance view of a city of yours still resisting, or null once it is held. */
  function resisting(r) {
    const v = II.settlement && II.settlement.view ? II.settlement.view(r) : null;
    return v && (v.resistance > 0) ? v : null;
  }

  function mineRows(r) {
    const L = romanizationLabels(), ip = regionIncomeParts(r), t = r.tier || 1, next = nextTierThreshold(r);
    const pop = Math.floor(r.population || 0), rz = Math.round(r.romanization || 0);
    const paused = typeof regionIsPacifying === 'function' && regionIsPacifying(r);
    const res = resisting(r), toll = res ? res.toll : 0;
    const fx = ROMANIZATION.effects || {};
    return (res ? resistanceRow(r, res) : '')
      + row('aureus', ip.total, 'Au a turn', { tip: incomeTip(r, ip), cut: toll ? '−' + toll + '%' : '' })
      + row('urbs', pop, 'people', { tip: peopleTip(r), meter: next && !(t === 4 && r.capital !== true) ? pop / next * 100 : 100,
        rate: cityPopulationDelta(r), still: paused ? 'paused' : '' })
      + row('laurus', rz, cap(L.past), { tip: assimilationTip(r), meter: rz, tick: fx.incomeBonusThreshold || 60, rate: romanizationDeltaForRegion(r) })
      + (res ? '' : provinceRow(r));
  }

  // ── someone else's city: only what you know ──────────────────────────────────

  /** Whose it is and where you stand with them: the relation pill and its ?, for the head. */
  function relation(r) {
    let word, mod, tip;
    const sub = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[r.owner];
    if (!isIndependentOwner(r.owner)) {
      const rel = II.diplomacy.relationSummary(r.owner);
      word = rel.label; mod = rel.key;
      tip = rel.contact ? 'Their opinion of you: <b>' + signed(rel.opinion) + '</b>. Why, and what you can do about it: Diplomacy ↗ on the Garrison tab.'
        : 'You have not met them yet: an agent in one of their cities, or your land beside theirs, makes contact.';
    } else if (sub && II.utils.isPlayerKey(sub.liege)) {
      word = 'Your ' + II.flavour.t('subjects.' + (sub.stage || 'amicus')); mod = 'client';
      tip = 'Your client: its loyalty and its ladder are on its card in Diplomacy.';
    } else if (sub) {
      word = fac(sub.liege).name + '\'s client'; mod = 'peace';
      tip = 'A client of ' + esc(fac(sub.liege).name) + ': it answers to them.';
    } else {
      word = 'Free'; mod = 'free';
      tip = 'A free people, with no court to treat with. They can be made your client: the Garrison tab\'s line.';
    }
    return '<span class="dk-pill dk-pill--' + mod + '">' + esc(word) + '</span>' + II.help.mark(tip, 'Relation');
  }
  /** The owner on the town's line: its seal and name. */
  function owner(r) {
    const f = fac(r.owner);
    return '<span class="dk-owner"><i class="cd-dot" data-c="' + esc(f.dot || f.border || '') + '"></i>' + esc(f.name) + '</span>';
  }
  // How you came to know its garrison, for the garrison's ?
  function knownBy(r) {
    const a = II.espionage.agentAt(r.id);
    if (a && II.espionage.intel(r.id)) return esc(II.espionage.title(a)) + '\'s count, renewed each turn the agent stays.';
    if (II.espionage.knowledge(r) === 'full') return 'Its garrison.';
    return 'Your client hides nothing from you.';
  }
  function theirRows(r) {
    const E = II.espionage, known = E.knows(r), DQ = ESPIONAGE_CONSTANTS;
    const u = unitBreakdown(r), men = u.inf + u.cav + u.arc, ships = Array.isArray(r.ships) ? r.ships.length : 0;
    const fort = r.fort || 0, down = r.wallsDown || 0, dq = Math.round(r.disquiet || 0);
    const dqTip = 'Stirred by your agents, fading ' + DQ.disquietFade + ' a turn. From ' + DQ.disquietUnsettled + ' its garrison stops growing and its income halves; at '
      + DQ.disquietRevolt + ' it revolts. You know it while an agent of yours is there.';
    return (known ? row('scutum', men, (men === 1 ? 'man' : 'men') + (ships ? ' · ' + ships + (ships === 1 ? ' ship' : ' ships') : ''), { tip: knownBy(r) })
        : row('scutum', '?', 'garrison', { unknown: true, tip: 'Not scouted. An agent posted here counts it while it stays (Agents).' }))
      + row('fort', fort ? levelToRoman(fort) : '—', down ? 'walls · undermined' : fort ? 'walls' : 'no walls',
        { tip: 'Walls add 18 % defence a level when the city is attacked.' + (down ? ' Undermined: a level lower for ' + down + ' more turn' + (down === 1 ? '' : 's') + '.' : '') })
      + row('aureus', r.income || 0, 'Au a turn', { tip: 'Its land\'s income: yours to collect if you take it, before your roads, buildings and tier.' })
      + (known ? row('torch', dq, 'disquiet', { tip: dqTip, meter: dq / DQ.disquietRevolt * 100 })
        : row('torch', '?', 'disquiet', { unknown: true, tip: dqTip }));
  }

  // ── the Garrison tab's line and cards ────────────────────────────────────────

  /** The city's defence against its strongest neighbour, as the line's tug-of-war: its strength, the
   *  bar, theirs. The ? says who and what counts. */
  function defence(r) {
    const threat = _topThreatForRegion(r), def = _regionDefensePower(r);
    const armies = _armiesAtRegionForOwner(r.id, r.owner).length, them = threat ? fac(threat.region.owner) : null;
    const tip = esc(r.name) + '\'s garrison' + (armies ? ' and the armies there' : '')
      + ((r.fort || 0) > 0 ? ', behind its walls (+' + r.fort * 18 + ' %)' : '')
      + (threat ? ', against its strongest neighbour: ' + esc(them.name) + ' at ' + esc(threat.region.name) + '.' : '. No hostile neighbour.')
      + ' Each border\'s men are its card.';
    const share = threat ? def / Math.max(0.001, def + threat.power) : 1;
    // (strength, not men: its word on it, as the border cards and a sea's list say men — bug list C52)
    return '<span class="cd-tug">' + II.help.mark(tip, 'Defence') + '<span><b>' + Math.round(def) + '</b> strength</span>'
      + '<span class="map-order__tug" data-share="' + Math.round(share * 100) + '"><i></i></span>'
      + '<span>' + (threat ? '<b>' + Math.round(threat.power) + '</b> ' + esc(them.name) : 'none') + '</span></span>';
  }
  /** The soldiers a city still resisting needs to be held (0 once held). */
  function need(r) {
    const v = resisting(r);
    return v ? v.need || 0 : 0;
  }
  /** Every land border: its people's colour, its men as far as you know them, red when it could take
   *  the city (its strength at least the city's defence). */
  function borders(r) {
    const def = _regionDefensePower(r);
    return adj(r.id).map(R).filter(n => n && !isSeaZone(n.id) && !n.isSea).map(n => {
      const f = fac(n.owner), yours = II.utils.isPlayerKey(n.owner), known = yours || II.espionage.knows(n);
      const u = unitBreakdown(n), men = u.inf + u.cav + u.arc;
      const parts = [[u.inf, 'infantry'], [u.cav, 'cavalry'], [u.arc, 'archers']].filter(m => m[0] > 0).map(m => m[0] + ' ' + m[1]).join(', ');
      return { id: n.id, name: n.name, c: f.dot || f.border || '', yours, known, men,
        threat: !yours && known && _regionAttackPower(n) >= def,
        who: (yours ? 'Yours' : f.name) + ' · ' + (known ? parts || 'no garrison' : 'not scouted') };
    });
  }

  /** A free people's clientage on the line: a short state word, the ? with the reason, the tug. */
  function clientage(r) {
    const st = diploClientageStatus(r.owner);
    const word = st.canDemand ? 'they yield' : st.canSponsor ? 'a ruler for sale' : !st.borders ? 'not your neighbour'
      : st.blockedBy ? (/not hear you/.test(st.blockedBy) ? 'they refused you' : 'one approach a turn') : 'not yet';
    const tip = (st.blockedBy ? esc(st.blockedBy) + '.<br>' : '') + 'You hold <b>' + st.ratio.toFixed(1) + '×</b> their strength; they yield at <b>'
      + st.requiredRatio.toFixed(1) + '×</b> (' + esc(st.reasons.join('; ')) + '). From ' + st.sponsorRatio.toFixed(1) + '× a friendly ruler can be bought.';
    return { st, word, tip,
      tug: '<span class="cd-tug"><span>you <b>' + st.ratio.toFixed(1) + '×</b></span>'
        + '<span class="map-order__tug" data-share="' + Math.round(st.ratio / Math.max(0.01, st.ratio + st.requiredRatio) * 100) + '"><i></i></span>'
        + '<span><b>' + st.requiredRatio.toFixed(1) + '×</b> to yield</span></span>' };
  }

  // ── a sea: its coasts and waters ─────────────────────────────────────────────
  function coasts(r) {
    return '<div class="cd-coasts">' + adj(r.id).map(R).filter(Boolean).map(n => {
      if (isSeaZone(n.id)) return '<span title="Open sea"><i class="cd-dot"></i>' + esc(n.name) + '<b>—</b></span>';
      const f = fac(n.owner), who = II.utils.isPlayerKey(n.owner) ? 'Yours' : f.name, known = II.espionage.knows(n), u = unitBreakdown(n);
      return '<span title="' + esc(who + (known ? '' : ' · not scouted')) + '"><i class="cd-dot" data-c="' + esc(f.dot || f.border || '') + '"></i>'
        + esc(n.name) + '<b>' + (known ? u.inf + u.cav + u.arc + ' <em>men</em>' : '?') + '</b></span>';
    }).join('') + '</div>';
  }

  /** The card's rows for city `r`: yours or someone else's. */
  function ledger(r) {
    return '<div class="dk-ledger">' + (II.utils.isPlayerKey(r.owner) ? mineRows(r) : theirRows(r)) + '</div>';
  }

  /** The meters, the tugs and the dots take their values as custom properties (no inline styles). */
  function vars(el) {
    el.querySelectorAll('[data-fill]').forEach(e => e.style.setProperty('--fill', e.getAttribute('data-fill') + '%'));
    el.querySelectorAll('[data-share]').forEach(e => e.style.setProperty('--share', e.getAttribute('data-share') + '%'));
    el.querySelectorAll('[data-c]').forEach(e => e.style.setProperty('--c', e.getAttribute('data-c')));
    el.querySelectorAll('[data-at]').forEach(e => e.style.setProperty('--at', e.getAttribute('data-at') + '%'));
    if (II.settlement && II.settlement.vars) II.settlement.vars(el);   // the resistance bar's two parts
  }

  II.cityDock = Object.assign(II.cityDock || {}, {
    card: { ledger, laurel, weather, relation, owner, provinceName, resisting, defence, need, borders, clientage, coasts, vars },
  });
})();

;
