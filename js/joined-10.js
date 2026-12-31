// js/events-kinds.js
// ─────────────────────────────────────────────────────────────────────────────
// events-kinds.js — the event card by kind (docs/features/Implemented/event-kinds.md; EVENT_KINDS, data-event-kinds.js). What kind a
// pop-up is (of), the head showEventPopup (random-events.js) draws for it — its band, its plate, what it follows, and what
// its kind alone shows: a story's road, a council's benches, a subject's loyalty, two powers face to face, a crisis's
// meter — a crisis's box of what it costs now and next (toll), and the levels: each of those numbers as the answer
// pointed at (a PC) or picked (the phone) would make it, read off that answer's own ledger rows (deltas, show). A level
// keeps the room for its change, so nothing on the card moves. A journal copy shows its kind, not today's levels.
// Loads after random-events.js. CSS css/event-kinds.css. II.eventKinds.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const esc = t => escapeHtml(String(t == null ? '' : t));
  const ico = g => '<span class="roman-ico roman-ico--' + g + '" aria-hidden="true"></span>';
  const key = t => String(t || '').toLowerCase().replace(/^the /, '');
  const shortName = id => _diploName(id).replace(/^(Kingdom|Empire) of /i, '');
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const _mine = fid => { const s = fid && G.diplomacy && (G.diplomacy.subjects || {})[fid]; return s && II.utils.isPlayerKey(s.liege) ? s : null; };

  // ── what kind it is ──
  function _ofRecord(r) {
    if (r.kind) return r.kind;
    if (r.crisis) return 'crisis';
    if (r.beat || r.history) return 'history';
    if (r.subject) return 'subject';
    if (r.theme === 'council') return 'council';
    const on = r.on && Object.keys(EVENT_KINDS).find(k => (EVENT_KINDS[k].on || []).includes(r.on));
    if (on) return on;
    const up = r.of && II.events.get(r.of);   // a follow-up is its parent's kind
    return up ? _ofRecord(up) : 'realm';
  }
  /** A pop-up's kind; '' for one of your own acts asked back (the war's cards), which keeps the plain card. */
  function of(e) {
    if (e.confirm) return '';
    if (e.kind) return e.kind;
    const r = e.id && II.events.get(e.id);
    if (r) return _ofRecord(r);
    let best = '', kind = '';
    Object.keys(EVENT_KINDS).forEach(k => (EVENT_KINDS[k].cards || []).forEach(p => { if ((e.dkind || '').startsWith(p) && p.length > best.length) { best = p; kind = k; } }));
    if (kind && kind !== 'abroad') return kind;
    if (_mine(e.fid)) return 'subject';   // a client's petition comes as a dispatch
    return kind || (e.fid ? 'abroad' : 'realm');
  }
  /** A journal entry's kind, for those kept before the card had one. */
  function ofEntry(x) {
    if (x.kind) return x.kind;
    if (Object.values(STORY_LOOKS).some(l => l.eyebrow === x.eyebrow) || x.theme === 'caesar') return 'story';
    const r = x.art && (II.events.get(x.art) || II.events.get(x.art.replace(/-[a-z]+$/, '')));   // its picture is named for its record
    if (r) return _ofRecord(r);
    return x.theme === 'council' ? 'council' : x.fid ? 'abroad' : 'realm';
  }

  const _glyph = (e, kind) => (kind === 'council' && window.politics ? politics.glyph() : kind === 'crisis' && e.glyph ? e.glyph : EVENT_KINDS[kind].glyph);
  /** A journal row's mark: its kind's band and glyph at the row's end (events-journal.js). */
  function mark(x) {
    const kind = ofEntry(x), word = EVENT_KINDS[kind].word;
    return '<span class="ek-mark" data-kind="' + (kind === 'crisis' && x.type === 'good' ? 'calm' : kind) + '" role="img" aria-label="' + esc(word) + '" title="' + esc(word) + '">' + ico(_glyph(x, kind)) + '</span>';
  }

  // ── the levels ──
  /** One: its number with the room for its change beside it, and its bar. o: { min, bad: 'up' when a rise is bad }. */
  const _level = (k, n, o) => ' data-key="' + esc(key(k)) + '" data-n="' + Math.round(n) + '"' + (o && o.min ? ' data-min="' + o.min + '"' : '') + (o && o.bad ? ' data-bad="' + o.bad + '"' : '');
  const NUM = '<span class="ek-n"></span>', BAR = '<span class="ek-bar"></span>';
  function _draw(el, by) {
    const n = Number(el.dataset.n), lo = Number(el.dataset.min || 0), hi = 100, zero = Math.max(lo, 0);
    const to = Math.max(lo, Math.min(hi, n + (by || 0))), moved = to !== n, up = to > n;
    const pc = v => (v - lo) / (hi - lo) * 100, span = (a, b) => 'left:' + Math.min(pc(a), pc(b)) + '%;width:' + Math.abs(pc(a) - pc(b)) + '%';
    const word = v => (lo < 0 && v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
    // what stays lit: as far as the nearer of the two, nothing when the change crosses the middle
    const same = (to - zero) * (n - zero) >= 0, keep = !same ? zero : Math.abs(to - zero) < Math.abs(n - zero) ? to : n;
    el.classList.toggle('is-moved', moved);
    el.classList.toggle('is-gain', moved && up === (el.dataset.bad !== 'up'));
    el.querySelector('.ek-bar').innerHTML = '<i style="' + span(zero, keep) + '"></i>' + (moved ? '<u style="' + span(n, to) + '"></u>' : '');
    el.querySelector('.ek-n').innerHTML = word(n) + '<span class="ek-to">' + (moved ? '→ <b>' + word(to) + '</b>' : '') + '</span>';
  }
  /** The card's levels as that answer would make them; with none, as they are. */
  function show(box, answer) {
    const d = (answer && answer._levels) || {};
    box.querySelectorAll('[data-key]').forEach(el => _draw(el, d[el.dataset.key] != null ? d[el.dataset.key] : d['*']));
  }
  /** A notice's levels as they moved, what the card tells already done (a promise's end, politics-promises.js):
   *  { bloc key: change } drawn from before to now. */
  function moved(box, d) {
    const T = politics.factionTable();
    Object.keys(d || {}).forEach(k => {
      const el = T[k] && box.querySelector('[data-key="' + key(T[k].label) + '"]');
      if (el) { el.dataset.n = Number(el.dataset.n) - d[k]; _draw(el, d[k]); }
    });
  }
  /** What an answer changes of them, off its ledger rows: { key: change }; '*' for every one on the card. */
  function deltas(ch) {
    const out = {}, add = (k, v) => { const n = Number(String(v).replace('−', '-').replace('+', '')); if (n) out[k] = (out[k] || 0) + n; };
    II.fx.list(ch.effects || []).forEach(r => {
      const p = (r && r.params) || {}, v = String(p.value == null ? '' : p.value);
      if (r.type === 'influence_delta' || r.type === 'relations_delta') add(key(p.label), p.amount);
      else if (r.type === 'stat' && /^[+−-]?\d+( loyalty)?$/.test(v)) {
        const n = v.replace(' loyalty', '');
        if (p.name === 'Loyalty') add(p.group === 'Abroad' ? '*' : key(p.group), n);
        else if (/^(All your subjects|Your subjects’ loyalty)$/.test(p.name)) add('*', n);
        else add(key(p.name), n);
      }
    });
    return out;
  }

  // ── what each kind alone shows ──
  /** The story's road: a stone for each chapter told, this one lit, the ones still sealed. */
  function _road(e) {
    const told = II.eventJournal ? II.eventJournal.entries().filter(x => x.eyebrow && x.eyebrow === e.eyebrow).length : 0;
    const st = window.politicsArcs && politicsArcs.story ? politicsArcs.story() : null, later = st && st.title === e.eyebrow ? st.later || 0 : 0;
    if (told + later < 1) return '';
    let h = '';
    for (let i = 1; i <= told; i++) h += '<i>' + (ROMAN[i] || i) + '</i>';
    h += '<i class="is-now">' + (ROMAN[told + 1] || told + 1) + '</i>';
    for (let i = 0; i < later; i++) h += '<i class="is-sealed">?</i>';
    return '<div class="ek-road" role="img" aria-label="Chapter ' + (told + 1) + '">' + h + '</div>';
  }
  const _speaks = (bloc, e) => key(bloc.label) === key(e.eyebrow);
  function _benches(e) {
    const T = politics.factionTable();
    return '<div class="ek-strip ek-bench">' + politics.factionKeys().map(k => '<span class="ek-seat' + (_speaks(T[k], e) ? ' is-on' : '') + '"' + _level(T[k].label, politics.influenceOf(k)) + '>'
      + ico(T[k].glyph) + '<span class="ek-seat__t"><b>' + esc(T[k].label) + '</b>' + NUM + '</span>' + BAR + '</span>').join('') + '</div>';
  }
  /** The subjects it is about, each the way to its page, how loyal: the card's rows that carry `loyalty`, or a petition's sender. */
  function _loyal(e) {
    const rows = e.rows || [], s = _mine(e.fid);
    const L = rows.map((r, i) => [r, i]).filter(([r]) => r.loyalty != null);
    const one = (name, n, i) => { const t = i == null ? 'span' : 'button';
      return '<' + t + (i == null ? '' : ' type="button" data-row="' + i + '"') + ' class="ek-loyal"' + _level(name, n) + '><b>' + esc(name) + '</b><span>loyalty ' + NUM + '</span>' + BAR + '</' + t + '>'; };
    const h = L.length ? L.map(([r, i]) => one(r.label, r.loyalty, i)).join('') : s ? one(shortName(e.fid), s.loyalty == null ? 50 : s.loyalty) : '';
    return h ? '<div class="ek-strip">' + h + '</div>' : '';
  }
  function _side(fid, cls, link) {
    const f = FACTION_DATA[fid] || {}, t = link ? 'button' : 'span';
    return '<' + t + (link ? ' type="button"' : '') + ' class="ek-side ' + cls + (link ? ' ev-link' : '') + '" style="--side:' + (f.dot || f.border || 'var(--accent-bronze-dark)') + '"><span class="ek-side__m">'
      + (II.heraldry.medal(fid, '') || ico('orbis')) + '</span><b>' + esc(shortName(fid)) + (link ? ' ›' : '') + '</b></' + t + '>';
  }
  function _between(e) {
    const f = ((G.diplomacy || {}).factions || {})[e.fid];
    if (!f) return '';
    const st = EVENT_STANDING[f.state] || EVENT_STANDING.peace;
    return '<div class="ek-strip ek-between' + (f.state === 'war' ? ' is-war' : '') + '"' + _level(shortName(e.fid), f.opinion || 0, { min: -100 }) + '><span>Their opinion of you ' + NUM + '</span><span class="ek-between__s">' + ico(st[0]) + st[1] + '</span>' + BAR + '</div>';
  }
  function _meter(cs) {
    return '<div class="ek-strip ek-meter"' + _level(cs.meterWord, cs.meter, { bad: 'up' }) + '><b>' + esc(cs.meterWord) + '</b>' + NUM + BAR + '<small>ends under ' + cs.line + '</small></div>';
  }
  /** What a crisis costs now, and what comes if it isn't over by then (events-crises.js dress): in place of the box of what holds. */
  function toll(e) {
    return '<div class="ev-hold ek-toll' + (e.tollClass ? ' ' + e.tollClass : '') + '">' + e.toll.map((x, i) => '<div class="ek-toll__c' + (i ? ' is-next' : '') + '"><div class="ek-toll__h"><span>' + esc(x.when) + '</span><b>' + esc(x.title)
      + '</b></div><span class="fx-rows"></span></div>').join('') + '</div>';
  }

  /** The head: the band, the plate, then the strips under it. p: the plate's parts as showEventPopup made them
   *  { emblem, title, eyebrow, sub, tags, strip (a journal copy's turn), past }. */
  function head(e, kind, p) {
    const K = EVENT_KINDS[kind], live = !p.past && e.dkind !== 'preview', cs = live && e.crisisStrip;
    const over = kind === 'crisis' && ((cs && cs.over) || (p.past && e.type === 'good'));
    const glyph = _glyph(e, kind);
    const two = kind === 'abroad' && live && e.fid && FACTION_DATA[e.fid];
    const benches = kind === 'council' && live && politics.hasCouncil();
    // the bench lit says who speaks: not twice
    const speaker = benches && Object.values(politics.factionTable()).some(b => _speaks(b, e)) ? '' : '<div class="ev-eyebrow">' + esc(p.eyebrow) + '</div>';
    const what = kind === 'history' && e.history ? II.help.mark('<b>What happened</b><br>' + esc(e.history), 'What happened').replace('class="ii-q"', 'class="ii-q ek-what"').replace('>?<', '>What happened<') : '';
    const ident = '<div class="ev-ident">' + speaker + '<h2 class="ev-title">' + esc(e.title) + '</h2>' + (p.sub ? '<div class="ev-sub">' + esc(p.sub) + '</div>' : '') + '</div>';
    const link = e.link && live && !two ? '<button type="button" class="btn ii-modal__btn ii-modal__btn--quiet ev-link">' + esc(e.link.label) + '</button>' : '';
    const go = cs && cs.go ? '<button type="button" class="btn ii-modal__btn ii-modal__btn--quiet ev-stage__go">' + esc(cs.go) + ' ›</button>' : '';
    const corner = '<div class="ev-corner">' + what + p.tags + link + go + '</div>';
    const strips = !live ? '' : benches ? _benches(e) : kind === 'subject' ? _loyal(e) : two ? _between(e) : cs && cs.meterWord ? _meter(cs) : '';
    const after = live && e.after && e.after.title ? '<div class="ek-strip ek-since">' + ico('hora') + '<span>Turn ' + e.after.turn + ' · <b>' + esc(e.after.title) + '</b>'
      + (e.after.label ? ' · “' + esc(e.after.label) + '”' : '') + '</span></div>' : '';
    return '<div class="ek-head"><div class="ek-band">' + ico(glyph) + '<b>' + esc(K.word) + (over ? ' · over' : '') + '</b></div>'
      + '<header class="ev-plate">' + (two ? _side(e.fid, 'ek-side--them', !!e.link) + ident + _side(II.utils.playerKey(), 'ek-side--you', false)
        : p.emblem + ident + corner + (kind === 'story' && live ? _road(e) : '')) + '</header>' + strips + after + p.strip + '</div>';
  }
  /** The classes a card's box takes beside its kind (data-source). */
  function classes(e, kind, past) {
    return kind === 'crisis' && e.type === 'good' ? ' ek-calm' : kind === 'abroad' && !past && e.dkind !== 'preview' && e.fid && FACTION_DATA[e.fid] ? ' ek-two' : '';
  }
  /** The seal of a story's own, where its people's story has one (STORY_LOOKS). */
  const seal = e => { const L = STORY_LOOKS[II.utils.playerKey()]; return L && L.eyebrow === e.eyebrow ? L.seal : ''; };

  II.eventKinds = { of, ofEntry, mark, head, toll, classes, seal, deltas, show, moved };
})();

;
// js/events-followups.js
// ─────────────────────────────────────────────────────────────────────────────
// events-followups.js — the promises an answer makes (docs/features/Implemented/events-v2.md §2.5, §7.2). A choice's
// `then: { id, in: [min, max] }` puts a promise in G.followUps — { id, due, last, args, from }, plain data,
// kept in the save. At a turn's end, from its due turn on, the follow-up fires in the story slot, after
// what was held from last turn and before the council: about its parent's own city, man and power
// (random-events.js _evCarry: those, or it can't stand), once its gate holds. It lapses, with its line in
// the chronicle, when they are gone, or when its gate still fails `wait` turns after it came due.
// Loads after random-events.js. II.followUps.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const _list = () => (Array.isArray(G.followUps) ? G.followUps : (G.followUps = []));
  const _turn = () => (G && G.turn) || 1;
  const _drop = p => { const L = _list(), i = L.indexOf(p); if (i >= 0) L.splice(i, 1); };
  const _args = p => JSON.parse(JSON.stringify(p.args || {}));

  /** An answer's promise (random-events.js _evAnswer): `then.id`, due `then.in` turns on (a turn drawn
   *  between the two), about the parent's targets. `label`: the answer that made it; the card's title is
   *  the pop-up being answered (the journal's "After …"). */
  function promise(then, parent, a, label) {
    // a gamble: `or`, the other card it may bring, `odds` the chance of the first
    const fu = II.events.get(then.or && Math.random() >= then.odds ? then.or : then.id);
    if (!fu) return false;
    const span = [].concat(then.in != null ? then.in : [2, 4]), lo = span[0], hi = span[1] != null ? span[1] : lo;
    // `then.on`: due at a moment, not a turn — the Agrarian Debt's "after the next campaign" at your next peace,
    // in that reaction's place (events-reactions.js, fireOn); the tick leaves it be.
    const due = then.on ? null : _turn() + lo + Math.floor(Math.random() * (hi - lo + 1));
    const up = II.decisions.answering();
    _list().push({ id: fu.id, due: due, last: due == null ? null : due + (fu.wait || 0), on: then.on || undefined,
      args: II.events.carry(parent, a, fu), from: { id: parent.id, label: label, turn: _turn(), title: up ? up.title : '' } });
    return true;
  }

  /** A moment's promise come due (events-reactions.js): fired now in the slot, its targets kept. False when there
   *  is none, or it can't stand (it lapses). */
  function fireOn(on) {
    const p = _list().find(x => x && x.on === on);
    return p ? _fire(p) : false;
  }

  /** A charge's ending (events-charges.js): due this turn's end, about the charge's own city, man and power;
   *  `from` the card that started it, so the ending's "After …" opens that card. `now`: shown at once, past
   *  the slot (a goal met in the turn), or it lapses. */
  function promiseNow(id, parent, a, from, now) {
    const fu = II.events.get(id);
    if (!fu) return false;
    const due = _turn();
    const p = { id: fu.id, due: due, last: due + (fu.wait || 0), args: II.events.carry(parent, a, fu), from: from };
    _list().push(p);
    return now ? _fire(p) : true;
  }

  function _lapse(p) {
    _drop(p);
    const line = II.events.lapseLine(Object.assign(_args(p), { id: p.id }));
    if (line) log(line, 'ev');
  }

  /** Fire one now, its targets kept, and what it comes after; it lapses when they are gone. */
  function _fire(p) {
    const rec = II.events.get(p.id);
    const after = p.from && p.from.title ? { title: p.from.title, label: p.from.label || '', turn: p.from.turn } : null;
    // its card keyed by what it is about — the charge it ends, its town, its man — so two of one kind due together
    // both show (bug list C39: two goals' "retaken" endings shared one key, and the second was lost)
    const a = _args(p), t = a.t || {};
    const key = [p.id, p.from && (p.from.key || p.from.turn), Object.keys(t).sort().map(k => [].concat(t[k]).join(',')).join(';'), a.man || '', a.n || ''].join('|');
    if (rec && II.events.fireWith(rec, Object.assign(a, after ? { after: after } : null), { key: key })) { _drop(p); return true; }
    if (rec) _lapse(p); else _drop(p);
    return false;
  }

  /** The turn's end (endturn.js), after what was held and before the council: a due one fires when the
   *  story slot is free and its gate holds; one that can't stand any more lapses. One a turn. */
  function tick() {
    const turn = _turn();
    _list().filter(p => p.due != null).sort((x, y) => x.due - y.due).forEach(p => {
      if (p.due > turn) return;
      const rec = II.events.get(p.id);
      if (!rec) { _drop(p); return; }
      if (!II.events.stands(rec, Object.assign(_args(p), { id: p.id }))) { _lapse(p); return; }
      // `still`: what must hold yet (the historical events' "if the war with Pontus still goes on"): else it lapses
      if (rec.still && II.beats && II.beats.failsAll(rec.still)) { _lapse(p); return; }
      if (II.events.fails(II.events.as(rec, II.utils.playerKey()).when)) { if (turn >= p.last) _lapse(p); return; }   // (the people's own when: X7)
      if (!G.eventFiredThisTurn) _fire(p);
    });
  }

  // The debug panel's (debug-events.js): by its place in the list.
  /** Past the slot and the gate, now. */
  function fireNow(i) {
    const p = _list()[i];
    if (!p) return false;
    G.eventFiredThisTurn = false;
    return _fire(p);
  }
  /** Due at this turn's end, through the slot as any other. */
  function dueNow(i) {
    const p = _list()[i];
    if (!p) return;
    p.due = _turn();
    p.last = Math.max(p.last, p.due);
  }

  II.followUps = { promise, promiseNow, fireOn, tick, pending: () => _list().slice(), fireNow, dueNow };
})();

;
// js/events-charges.js
// ─────────────────────────────────────────────────────────────────────────────
// events-charges.js — the charges (docs/features/Implemented/events-v2.md §8): a goal with a clock, taken on by an
// answer (`charge: id`; the table is EVENT_CHARGES in data-events.js, and the crises' ways out that
// events-crises.js adds, `way_<crisis>_<people>`, named on a crisis's card as `charge: 'way'`). The running
// ones are G.charges — { id, key, start, until, goal: { type, params }, args, from: { id, title, label, turn },
// streak, got, lossAt, force } — plain data in the save.
//   • met         in the turn (a town retaken: actions.captureRegion; back from a battle), its `done` ending
//                 at once (endMet).
//   • the check   each turn's end, after what was held and before the follow-ups: one met brings its `done`
//                 ending due now, one on its last turn its `failed` (events-followups.js promiseNow, then
//                 the story slot as any follow-up). A charge with no card pays its reward with a line, or ends.
//                 A crisis's way out is asked by its crisis, first (events-crises.js, stepWay); ended, it tells
//                 the crisis (wayEnded). Fill the Treasury run out opens the Mutiny (`opens`).
//   • the stories the turn's risings on one card, the treasury run dry once a dip (§8.2): each takes the
//                 story slot after the follow-ups, or waits a turn for it.
// Loads after events-followups.js. II.charges.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const DEFS = (typeof EVENT_CHARGES !== 'undefined' ? EVENT_CHARGES : []).concat(typeof EVENT_HISTORY_CHARGES !== 'undefined' ? EVENT_HISTORY_CHARGES : [],
    typeof EVENT_218_CHARGES !== 'undefined' ? EVENT_218_CHARGES : []);
  /** A charge's record; `'way'` on a crisis's card is its crisis's way out for your people. */
  const _def = (id, rec) => (id === 'way' ? (rec && rec.crisis ? DEFS.find(d => d.id === 'way_' + rec.crisis + '_' + II.utils.playerKey()) : null)
    : DEFS.find(d => d.id === id)) || null;
  const _list = () => (Array.isArray(G.charges) ? G.charges : (G.charges = []));
  const _turn = () => (G && G.turn) || 1;
  const _drop = c => { const L = _list(), i = L.indexOf(c); if (i >= 0) L.splice(i, 1); };
  const _copy = o => JSON.parse(JSON.stringify(o || {}));
  const _cityOf = (rec, a) => { const id = rec && rec.place && a && a.t && a.t[rec.place]; return id ? [].concat(id)[0] : null; };
  const _mine = k => II.utils.isPlayerKey(k);
  const _fname = f => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[f] ? FACTION_DATA[f].name : f);
  const _capital = () => { const c = provinceCapital(playerHomeProvinceKey()); return c && _mine(c.owner) ? c : null; };
  /** The richest town of a province that isn't yours (a crisis's way out: Rome's Sicily). */
  const _townIn = prov => G.regions.filter(r => r && !r.isSea && r.province === prov && !_mine(r.owner))
    .sort((x, y) => (y.income || 0) - (x.income || 0))[0] || null;
  /** The levels of these buildings across your towns, finished (a crisis's way out: so many more than when it started). */
  const _levels = kinds => playerRegions().filter(r => r && !r.isSea).reduce((s, r) => s + kinds.reduce((t, k) => t + (buildingLevel(r, k) || 0), 0), 0);
  /** How many more of them your towns have room for (their top levels; a Waterworks wants a town of tier 3). */
  const _room = kinds => playerRegions().filter(r => r && !r.isSea).reduce((s, r) => s + kinds.reduce((t, k) => {
    const cat = typeof BUILDING_CATALOG !== 'undefined' && BUILDING_CATALOG[k];
    if (!cat || (cat.prereq && cat.prereq.tier && (r.tier || 1) < cat.prereq.tier)) return t;
    return t + Math.max(0, (cat.maxLevel || cat.tiers.length) - (buildingLevel(r, k) || 0));
  }, 0), 0);
  const _bname = k => { const b = II.flavour.building(k); return (b && b.name) || k; };
  const _plural = w => (/y$/.test(w) ? w.slice(0, -1) + 'ies' : /s$/.test(w) ? w : w + 's');
  const _naval = a => typeof isNavalArmy === 'function' && isNavalArmy(a);
  const _armies = () => Object.values(G.armies || {}).filter(a => a && (!a.faction || _mine(a.faction)) && !_naval(a) && countArmyUnitStacks(a) > 0);

  /** Its goal, its numbers filled from the event (or from now, for one with no card). */
  function _goal(def, rec, a) {
    if (def.custom) return { type: def.goal.type, params: def.custom.params(a || {}) };   // a goal of another file's (events-subjects.js)
    const g = def.goal, p = {};
    if (g.type === 'control_region_city') {
      if (g.town) { p.regionId = g.town; p.take = true; } else if (g.in) { const r = _townIn(g.in); p.regionId = r ? r.id : null; p.take = true; } else p.regionId = _cityOf(rec, a);
    }
    // (a crisis's way out raises the sum on top of what is there: `more`, so it is never done before it starts)
    if (g.type === 'treasury_threshold') p.amount = (g.more ? Math.max(0, Math.floor(G.gold || 0)) : 0)
      + Math.max(g.min || 0, Math.round((g.turns || 1) * ((a && a.inc) || II.events.turnIncome()) / 5) * 5);
    if (g.type === 'buildings_built') { p.kinds = [].concat(g.kinds); p.count = g.more || 1; p.from = _levels(p.kinds); }
    if (g.type === 'battles_won_total') p.count = ((G.stats && G.stats.battlesWon) || 0) + (g.more || 1);
    if (g.type === 'unrest_below_for_turns') { p.threshold = g.under; p.count = g.for; }
    // a crisis's (events-v2.md §10.5)
    if (g.type === 'host_beaten') { p.armyId = (a && a.host) || null; p.who = (a && a.hostWho) || ''; }
    if (g.type === 'battles_won_vs') { p.count = g.more || 1; p.of = g.of || 'any'; p.n = p.of === 'any' ? null : (a && a.n) || null; }
    if (g.type === 'towns_taken') p.count = g.more || 1;
    if (g.type === 'bloc_min_for_turns') { p.blocs = [].concat(g.bloc); p.min = g.min; p.count = g.for; }
    if (g.type === 'state_for_turns') { p.state = g.state; p.count = g.for; }
    if (g.type === 'building_done') { const r = _capital(); p.at = r ? r.id : null; p.kind = g.kind; p.from = r ? buildingLevel(r, g.kind) : 0; }
    return { type: g.type, params: p };
  }

  const _bloc = k => (window.politics && politics.factionTable && (politics.factionTable()[k] || {}).label) || k;
  const _blocs = L => (L.length > 1 ? L.slice(0, -1).map(_bloc).join(', ') + ' and ' + _bloc(L[L.length - 1]) : _bloc(L[0]));
  const STATE_WORDS = { noLoss: 'Lose no town', noSiege: 'No siege of yours', apart: 'Your armies apart', fleetHome: () => 'A fleet off ' + II.flavour.playerCapitalName() };
  /** What is left to do, in a few words: "Retake Capua", "Raise 540 Au", "Win 2 more battles". */
  function words(c) {
    const own = (_def(c.id) || {}).custom;
    if (own) return own.words(c.goal.params);
    const p = c.goal.params, n = (k, one, many) => k + ' ' + (k === 1 ? one : many);
    const more = () => n(Math.max(0, p.count - (c.streak || 0)), 'more turn', 'more turns');
    switch (c.goal.type) {
      case 'control_region_city': { const r = R(p.regionId); return (r && II.missions.townHeld(r) ? 'Hold ' : p.take ? 'Take ' : 'Retake ') + (r ? r.name : 'the town'); }
      case 'treasury_threshold': { const left = p.amount - Math.floor(G.gold || 0); return left > 0 ? 'Raise ' + left + ' Au' : 'Keep ' + p.amount + ' Au'; }
      case 'battles_won_total': { const left = p.count - ((G.stats && G.stats.battlesWon) || 0); return left > 0 ? 'Win ' + n(left, 'more battle', 'more battles') : 'Battles won'; }
      case 'unrest_below_for_turns': return 'Unrest under ' + p.threshold + ': ' + more();
      case 'battles_won_vs': { const left = p.count - (c.got || 0); return left > 0 ? 'Win ' + (left === 1 ? 'a battle' : left + ' battles') + (p.n ? ' against ' + _fname(p.n) : '') : 'Battles won'; }
      case 'towns_taken': { const left = p.count - (c.got || 0); return left > 0 ? 'Take ' + (left === 1 ? 'a town' : left + ' towns') : 'Towns taken'; }
      case 'bloc_min_for_turns': return _blocs(p.blocs) + ' at ' + p.min + ': ' + more();
      case 'state_for_turns': { const w = STATE_WORDS[p.state]; return (typeof w === 'function' ? w() : w || p.state) + ': ' + more(); }
      case 'building_done': { const r = R(p.at), b = II.flavour.building(p.kind); return 'Raise the ' + (b ? b.name : p.kind) + (r ? ' in ' + r.name : ''); }
      case 'host_beaten': return 'Beat ' + (p.who || 'them');
      case 'buildings_built': {
        const left = p.count - (_levels(p.kinds) - p.from), names = p.kinds.map(_bname);
        return left <= 0 ? 'Built' : left === 1 ? 'Build a ' + names.join(' or ') : 'Build ' + left + ' ' + names.map(_plural).join(' or ');
      }
    }
    return c.id;
  }

  // A goal that must hold so many turns' ends in a row: its streak counted at each (the check, or its crisis).
  const STREAK = { unrest_below_for_turns: 1, bloc_min_for_turns: 1, state_for_turns: 1 };
  const STATES = {
    noLoss: c => c.lossAt !== _turn(),
    noSiege: () => !Object.keys(G.sieges || {}).some(id => { const a = G.armies[G.sieges[id].armyId]; return a && (!a.faction || _mine(a.faction)); }),
    apart: () => { const at = {}; return !_armies().some(a => (at[a.locationId] = (at[a.locationId] || 0) + 1) > 1); },
    fleetHome: () => {
      const cap = _capital(), seas = cap ? adj(cap.id).filter(id => typeof isSeaZone === 'function' && isSeaZone(id)).map(String) : [];
      return Object.values(G.armies || {}).some(a => a && (!a.faction || _mine(a.faction)) && _naval(a) && (a.ships || []).length && seas.indexOf(String(a.locationId)) >= 0);
    },
  };
  function _holds(c) {
    const p = c.goal.params;
    if (c.goal.type === 'unrest_below_for_turns') return (G.unrest || 0) < p.threshold;
    if (c.goal.type === 'bloc_min_for_turns') return p.blocs.every(b => (window.politics ? politics.influenceOf(b) : 0) >= p.min);
    if (c.goal.type === 'state_for_turns') return !!(STATES[p.state] && STATES[p.state](c));
    return false;
  }

  function _met(c) {
    const p = c.goal.params, own = (_def(c.id) || {}).custom;
    if (own) return own.met(p, c);
    if (STREAK[c.goal.type]) return (c.streak || 0) >= p.count;
    if (c.goal.type === 'battles_won_vs' || c.goal.type === 'towns_taken') return (c.got || 0) >= p.count;
    if (c.goal.type === 'building_done') { const r = R(p.at); return !!r && _mine(r.owner) && buildingLevel(r, p.kind) > p.from; }
    if (c.goal.type === 'buildings_built') return _levels(p.kinds) - p.from >= p.count;
    if (c.goal.type === 'host_beaten') { const h = p.armyId && G.armies[p.armyId]; return !h || typeof countArmyUnitStacks === 'function' && countArmyUnitStacks(h) <= 0; }
    if (c.goal.type === 'control_region_city' && c.took) return true;   // taken (C60)
    const pr = II.missions.evalObjective(c.goal.type, p);
    return !!(pr && pr.done);
  }

  const _key = (id, goal) => id + (goal.params.regionId ? ':' + goal.params.regionId : '');

  /** Why an answer that takes one on can't be taken now ('' when it can): its crisis isn't open, or its goal
   *  has nothing to be about (no town to take, no war to fight, the temple at its height). */
  function bar(id, rec, a) {
    const def = _def(id, rec);
    if (id === 'way' && !def) return 'not for your people';
    if (!def) return '';
    if (def.crisis && !(II.crises && II.crises.isOpen(def.crisis))) return 'it has passed';
    const g = def.goal;
    if (g.type === 'control_region_city' && g.in && !_townIn(g.in)) return 'every town of it yours';
    if (g.type === 'control_region_city' && g.town && (!R(g.town) || _mine(R(g.town).owner))) return 'it is yours already';
    if (g.type === 'battles_won_vs' && g.of !== 'any' && !(a && a.n)) return g.of === 'warBorder' ? 'no war on your border' : 'no war to fight';
    if (g.type === 'buildings_built' && _room([].concat(g.kinds)) < (g.more || 1)) return 'nowhere left to build them';
    if (g.type === 'building_done') {
      const r = _capital(), cat = typeof BUILDING_CATALOG !== 'undefined' && BUILDING_CATALOG[g.kind];
      if (!r) return 'no capital';
      if (cat && buildingLevel(r, g.kind) >= (cat.maxLevel || cat.tiers.length)) return 'at its height';
    }
    return '';
  }

  /** An answer takes one on (random-events.js _evAnswer: its record and args), or its trigger starts one
   *  with no card (rec null). One running per charge and target: a repeat doesn't stack. */
  function start(id, rec, a, label) {
    const def = _def(id, rec);
    // A live battle settles its result before the phase is back to 'campaign' (battle-hud.js).
    if (!def || typeof G === 'undefined' || !G || (G.phase !== 'campaign' && G.phase !== 'battle')) return false;
    if (bar(id, rec, a)) return false;
    const goal = _goal(def, rec, a);
    if (goal.type === 'control_region_city' && !goal.params.regionId) return false;
    const key = _key(def.id, goal);
    if (_list().some(c => c.key === key)) return false;
    const up = II.decisions.answering();
    _list().push({ id: def.id, key, start: _turn(), until: _turn() + (def.custom ? def.custom.turns(a) : def.turns || 6), goal, args: _copy(a),
      from: { id: rec ? rec.id : '', title: rec ? (up ? up.title : '') : def.title || '', label: label || '', turn: _turn() } });
    if (!rec && def.line) log(def.title + ': ' + def.line, 'wa');
    return true;
  }

  function _end(c, def, ok, now) {
    _drop(c);
    if (II.alerts) II.alerts.refresh();   // its chip goes as its ending comes, not when the ending is closed
    if (def.custom) { def.custom.end(c.goal.params, ok); return; }
    if (def.crisis) { if (II.crises) II.crises.wayEnded(c, def, ok, now); return; }
    if (!ok && def.opens && II.crises) { II.crises.force(def.opens); return; }   // the treasury run out: the Mutiny
    if (!def.done && !def.failed) {   // one with no card: its reward and a line, or the time runs out
      if (ok) (def.reward || []).forEach(r => II.missions.applyReward(r, def.title));
      log(def.title + (ok ? ': done.' : ': the time has run out.'), ok ? 'go' : 'wa');
      return;
    }
    if (!ok && c.goal.type === 'host_beaten' && II.history) II.history.disband(c.goal.params.armyId);
    const parent = II.events.get(c.from.id) || {};
    II.followUps.promiseNow(ok ? def.done : def.failed, parent, c.args,
      { id: c.from.id, label: c.from.label, turn: c.from.turn, title: c.from.title, key: c.key }, now);
  }

  /** One met in the turn ends then, not at the turn's end: the town retaken, its ending on the map as you
   *  come back from the battle. Not while a battle, its result card or a city's choice is up, nor in the
   *  turn's end: returnToCampaign and the result card's close ask again, and the check catches the rest. */
  function endMet() {
    if (typeof G === 'undefined' || !G || G.phase !== 'campaign' || window._eventsDeferred) return;
    if (document.body.classList.contains('battle-result-visible') || (II.dialog && II.dialog.isOpen('settlement-modal'))) return;
    // a city taken still waiting for its choice (it opens on a timer): the choice first, which calls this when answered (C38)
    if (II.settlement && II.settlement.waiting && II.settlement.waiting()) return;
    _list().slice().forEach(c => {
      const def = _def(c.id);
      if (def && c.force !== 'fail' && (c.force === 'done' || _met(c))) _end(c, def, true, true);
    });
  }

  /** One at a turn's end: its streak counted, then 'done' (met), 'fail' (its last turn) or ''; ended, it ends. */
  function _step(c, def) {
    if (def.custom && !_met(c)) {   // nothing left to do, two turns' ends in a row (a host out of sight for one is not gone): it ends, for no one's fault
      const why = def.custom.moot(c.goal.params);
      c.moot = why ? (c.moot || 0) + 1 : 0;
      if (c.moot >= 2) { _drop(c); log(why, 'ev'); if (II.alerts) II.alerts.refresh(); return ''; }
    }
    if (STREAK[c.goal.type]) c.streak = _holds(c) ? (c.streak || 0) + 1 : 0;
    const v = c.force !== 'fail' && (c.force === 'done' || _met(c)) ? 'done' : c.force === 'fail' || c.until - _turn() <= 1 ? 'fail' : '';
    if (v) _end(c, def, v === 'done');
    return v;
  }

  /** The turn's end (endturn.js), after what was held and before the follow-ups' tick: met, its done ending
   *  is due now; not met on its last turn, its failed ending. A crisis's way out is its crisis's to ask. */
  function check() {
    _list().slice().forEach(c => {
      const def = _def(c.id);
      if (!def) { _drop(c); return; }
      if (!def.crisis) _step(c, def);
    });
  }
  /** A crisis's way out at its turn's end (events-crises.js, before the meter moves). */
  function stepWay(c) {
    const def = _def(c.id);
    if (!def) { _drop(c); return ''; }
    return _step(c, def);
  }

  // ── What the game tells it (a crisis's ways out) ───────────────────────────
  /** A battle of yours (war-record.js): a won one counts toward a way out that wants wins, against its power. */
  function noteBattle(rec) {
    if (!rec || typeof G === 'undefined' || !G) return;
    const pa = _mine(rec.att), pd = _mine(rec.def);
    if (!(pa ? rec.win === 'att' : pd && rec.win === 'def')) return;
    const foe = pa ? rec.def : rec.att;
    _list().forEach(c => { if (c.goal.type === 'battles_won_vs' && (!c.goal.params.n || c.goal.params.n === foe)) c.got = (c.got || 0) + 1; });
    if (II.alerts) II.alerts.refresh();
  }
  /** A town taken by you (actions.captureRegion). */
  // (a goal to take that very town is met by the taking, whatever you do with it after — Restore included: the user,
  // 2026-12-14, bug list C60)
  function noteTaken(id) {
    _list().forEach(c => {
      if (c.goal.type === 'towns_taken') c.got = (c.got || 0) + 1;
      if (c.goal.type === 'control_region_city' && id != null && String(c.goal.params.regionId) === String(id)) c.took = true;
    });
  }
  /** A town of yours lost or risen (actions.captureRegion): a turn that breaks a streak of none lost. */
  function noteLoss() { _list().forEach(c => { if (c.goal.type === 'state_for_turns' && c.goal.params.state === 'noLoss') c.lossAt = _turn(); }); }

  /** What is left that its words don't say (events-v2.md §8.11): "340 Au to go", "2 wins to go", "3 calm turns to
   *  go"; the town when the answer doesn't name it. */
  function _toGo(c, label) {
    const p = c.goal.params, s = n => (n === 1 ? '' : 's');
    switch (c.goal.type) {
      case 'control_region_city': { const r = R(p.regionId), nm = r ? r.name : ''; return nm && label.indexOf(nm) < 0 ? nm : ''; }
      case 'treasury_threshold': { const n = p.amount - Math.floor(G.gold || 0); return n > 0 ? n + ' Au to go' : 'keep ' + p.amount + ' Au'; }
      case 'battles_won_total': { const n = p.count - ((G.stats && G.stats.battlesWon) || 0); return n > 0 ? n + ' win' + s(n) + ' to go' : ''; }
      case 'unrest_below_for_turns': { const n = Math.max(0, p.count - (c.streak || 0)); return n + ' calm turn' + s(n) + ' to go'; }
      case 'battles_won_vs': { const n = p.count - (c.got || 0); return n > 0 ? n + ' win' + s(n) + ' to go' + (p.n && label.indexOf(_fname(p.n)) < 0 ? ' against ' + _fname(p.n) : '') : ''; }
      case 'towns_taken': { const n = p.count - (c.got || 0); return n > 0 ? n + ' town' + s(n) + ' to go' : ''; }
      case 'bloc_min_for_turns':
      case 'state_for_turns': return words(c);
      case 'building_done': return words(c);
      case 'buildings_built': return words(c);
    }
    return '';
  }

  /** The running ones: { key, id, label (the answer's own words, or the goal's name for one with no card), what
   *  (what is left that the label doesn't say), words, left (turns, this one counted), city, card (it came from
   *  one: its title and turn, from / turn), tip (the card's title, or what started one with no card) }. */
  function running() {
    return _list().filter(c => _def(c.id)).map(c => {
      const def = _def(c.id) || {}, label = c.from.label || def.title || words(c), card = !!c.from.id;
      return { key: c.key, id: c.id, label, what: _toGo(c, label), words: words(c), left: Math.max(1, c.until - _turn()),
        city: c.goal.params.regionId || null, card, from: c.from.title || '', turn: c.from.turn,
        tip: c.goal.type === 'unrest_below_for_turns' ? 'A calm turn ends with unrest under ' + c.goal.params.threshold + '.' : card ? c.from.title || '' : def.line || '' };
    });
  }

  /** Its chip's way: the city, else the journal. */
  function go(key) {
    const c = _list().find(x => x.key === key), own = c && (_def(c.id) || {}).custom;
    if (own && own.go) { own.go(); return; }   // one of another file's that has its own page (a promise: Politics)
    if (c && c.goal.params.regionId) II.alerts.focus(c.goal.params.regionId);
    else if (II.eventJournal) II.eventJournal.open(c && c.id.indexOf('way_') === 0 ? 'crisis' : 'journal');   // a crisis's way out on its tab
  }

  /** What the card that takes one on promises (random-events.js _evPromise, the answer's table): its clock, its
   *  sum when the answer's words don't say it ("520 Au in the treasury"), its two endings, and whether the done
   *  ending reads its city as yours again. Null for one with no card. */
  function promise(id, rec, a) {
    const def = _def(id, rec);
    if (!def) return null;
    const g = _goal(def, rec, a), turns = def.custom ? def.custom.turns(a) : def.turns || 6;
    if (def.custom) return { turns, goal: '', doneRows: def.custom.rows(g.params, true), failRows: def.custom.rows(g.params, false) };
    // a crisis's way out: its goal in words, In time the crisis ends, Too late its price (events-crises.js)
    if (def.crisis) {
      const rows = II.crises ? II.crises.wayRows(def, a) : null;
      return rows ? { turns, goal: words({ id: def.id, goal: g, streak: 0 }), doneRows: rows.done, failRows: rows.fail } : null;
    }
    if (!def.done || !(def.failed || def.opens)) return null;
    return { turns, goal: g.type === 'treasury_threshold' ? g.params.amount + ' Au in the treasury' : '',
      done: def.done, failed: def.failed, retaken: g.type === 'control_region_city',
      failRows: def.opens && II.crises ? II.crises.openingRows(def.opens) : null };
  }

  // ── The stories the turn's state brings (events-v2.md §8.2) ─────────────────────────────────────────

  let _risen = [];
  /** A town of yours has risen (settlement.js: a taken city held too thinly; ai.js: the unrest rebellion).
   *  Kept until storiesNow puts the turn's risings on one card. An arc's rising is its own notice. */
  function risen(id) { if (_risen.indexOf(id) < 0) _risen.push(id); }

  /** How much a risen town mattered (A City Lost's, events-v2.md §4 21): the capital 3; a province's capital
   *  or one of your richest third 2; any other 1. Ties go to the richest. */
  function _rank(towns) {
    const prov = PROVINCE_GROUPS[playerHomeProvinceKey()], seat = prov && prov.capitalId;
    const all = playerRegions().concat(towns);
    const rich = new Set(all.slice().sort((x, y) => (y.income || 0) - (x.income || 0)).slice(0, Math.ceil(all.length / 3)).map(r => r.id));
    const w = r => r.id === seat ? 3 : (provinceCapital(r.province) || {}).id === r.id || rich.has(r.id) ? 2 : 1;
    return towns.slice().sort((x, y) => w(y) - w(x) || (y.income || 0) - (x.income || 0));
  }

  /** The turn's end, after the follow-ups and before the council: the turn's risings on one card, then the
   *  treasury when it has just run dry (once a dip). Each takes the story slot, or waits a turn for it. */
  function storiesNow() {
    const towns = _risen.map(id => R(id)).filter(r => r && !r.isSea && !II.utils.isPlayerKey(r.owner));
    _risen = [];
    const fire = (id, args) => { const rec = II.events.get(id); if (rec) II.events.fireWith(rec, args, { slot: true, key: id + ':' + _turn() }); };
    if (towns.length) fire('towns_rise', { risen: _rank(towns).map(r => r.id) });
    if ((G.gold || 0) >= 0) G.treasuryDryTold = false;
    else if (!G.treasuryDryTold) { G.treasuryDryTold = true; fire('treasury_dry', {}); }
  }

  // ── The debug panel's (debug-events.js) ─────────────────────────────────────────────────────────────

  /** Its goal made true through the funnels where its ending needs it (the city given back, the gold paid),
   *  else marked done: it ends now, as one met in the turn does. */
  function complete(key) {
    const c = _list().find(x => x.key === key);
    if (!c) return false;
    const p = c.goal.params;
    if (c.goal.type === 'control_region_city' && R(p.regionId) && !II.missions.townHeld(R(p.regionId))) actions.captureRegion(p.regionId, II.utils.playerKey());
    if (c.goal.type === 'treasury_threshold' && (G.gold || 0) < p.amount) actions.gainGold(p.amount - Math.floor(G.gold || 0), 'debug');
    c.force = 'done';
    setTimeout(endMet, 0);
    return true;
  }
  /** Its clock run out: it fails at End Turn. */
  function fail(key) {
    const c = _list().find(x => x.key === key);
    if (c) c.force = 'fail';
    return !!c;
  }

  II.charges = { start, check, stepWay, endMet, running, words, go, promise, bar, risen, storiesNow, complete, fail,
    noteBattle, noteTaken, noteLoss, defs: DEFS, def: _def, pending: () => _list().slice() };
})();

;
// js/events-reactions.js
// ─────────────────────────────────────────────────────────────────────────────
// events-reactions.js — the reactions (docs/features/Implemented/events-v2.md §9): a story that answers a moment of yours —
// a great victory, a defeat, a long siege, a general's death, war declared on you, a peace, first contact, a
// town lost. Each is a record in data-events.js with `on: <moment>`, weight 0 (the roll never draws it).
//   • the note   where the moment is settled, the game notes it (battle, died, lost, warDeclared, peace,
//                contact, siegeTurn); kept in G.reactions.pending, plain data, until its turn comes.
//   • when       a battle fought from the map: as you come back from it, once the screen is clear. The rest at
//                the turn's end, in the story slot after E3's stories (turnEnd), and again after the AI's
//                diplomacy while the slot is still free. One a turn; one that can't show waits a turn, then
//                lapses. A declaration no card tells is told as today's notice.
//   • how rare   each moment its wait (WAIT); one battle makes one card (a death before the defeat).
//   • the keys   opinion, claim, loyalty, siege (II.events.addFx, random-events.js).
// G.reactions: { last: { <on>: turn }, turn (the last turn one was told), pending: [{ on, turn, args, b, now,
// notice }], taken: { <cityId>: { by, turn } } } — additive, no SAVE_VERSION bump.
// Loads after events-charges.js. II.reactions.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const REC = { victory: 'great_victory', defeat: 'defeat', siege: 'long_siege', death: 'general_dies',
    war: 'war_on_you', peace: '_ev_the_agrarian_debt', contact: 'legatio', lost: 'city_lost' };
  /** The more important first, when two moments come in one turn (§9.2). */
  const ORDER = ['death', 'lost', 'defeat', 'war', 'victory', 'peace', 'siege', 'contact'];
  /** Turns before a moment can come again (§9.2); a death's every time, one a turn. */
  const WAIT = { victory: 8, defeat: 8, lost: 8, war: 6, peace: 6, siege: 8, contact: 4, death: 0 };
  const SIEGE_TURN = 4;   // a siege's fourth turn is a long one

  const _turn = () => (G && G.turn) || 1;
  const _pk = () => II.utils.playerKey();
  const _mine = k => II.utils.isPlayerKey(k);
  const _copy = o => JSON.parse(JSON.stringify(o || {}));
  function _S() {
    if (!G.reactions || typeof G.reactions !== 'object') G.reactions = {};
    const S = G.reactions;
    if (!S.last || typeof S.last !== 'object') S.last = {};
    if (!Array.isArray(S.pending)) S.pending = [];
    if (!S.taken || typeof S.taken !== 'object') S.taken = {};
    return S;
  }
  const _waiting = on => { const l = _S().last[on]; return !!WAIT[on] && typeof l === 'number' && _turn() - l < WAIT[on]; };
  const _rec = on => { const r = II.events.get(REC[on]); return r && II.events.forPeople(r, _pk()) ? r : null; };
  const _deferred = () => !!window._eventsDeferred;
  const _live = () => typeof G !== 'undefined' && G && G.phase !== 'title';

  // ── The notes ──────────────────────────────────────────────────────────────

  /** A moment noted, kept for its turn. opts: { b (the battle it came from), now (as you come back from it),
   *  notice (a declaration's, told as today's when no card tells it), force (past its wait: the debug panel) }.
   *  False when its wait runs or its people has no card for it. */
  function note(on, args, opts) {
    opts = opts || {};
    if (!_live() || !REC[on] || !_rec(on) || (!opts.force && _waiting(on))) return false;
    const now = !!opts.now && !_deferred();
    _S().pending.push({ on, turn: _turn(), args: _copy(args), b: opts.b || null, now, notice: opts.notice || null });
    if (now) _soon();
    return true;
  }

  let _bn = 0, _lastB = null;
  /** A battle you fought in (war-record.js, with its facts): a great victory, or a defeat.
   *  rec: { at, att, def, win }; facts: { gen (your general's id), share (your losses, a share of what you
   *  brought), odds (their strength over yours), storm (walls stormed), capital (a power's capital taken),
   *  wiped, sea, now (fought from the map) }. A defence lost is the town's (lost). */
  function battle(rec, facts) {
    if (!_live() || !rec || !facts) return;
    const pa = _mine(rec.att), pd = _mine(rec.def);
    if (!pa && !pd) return;
    const won = pa ? rec.win === 'att' : rec.win === 'def';
    const foe = pa ? rec.def : rec.att;
    const b = 'b' + _turn() + '_' + (++_bn);
    _lastB = { b, turn: _turn() };
    const args = { man: facts.gen || null, n: foe && foe !== 'neutral' ? foe : null, t: { moment: rec.at } };
    if (won) {
      // walls you stormed, a great power's capital you took, or a real army beaten at no ruinous cost
      const capital = pa && facts.capital && II.utils.aiGreatPowerKeys().indexOf(foe) >= 0;
      const great = (pa && facts.storm) || capital || (facts.odds >= 0.5 && !(facts.share >= 0.4));
      if (great) note('victory', args, { b, now: facts.now });
    } else if (pa && (facts.share >= 0.5 || facts.wiped)) {
      note('defeat', args, { b, now: facts.now });
    }
  }

  /** A general of yours dead: killed in battle (armies.js resolveArmyBattle), or of his years (generals.js, `why.age`,
   *  told at the turn's end). His copy kept, for his name and bust on the card once he is gone, and for his son: his
   *  skills and his command (generals.js inheritFrom). why: { age, armyId (the army he led), raised (the man from
   *  the ranks who leads it now), now (a death of age told at once: the debug panel's) }. */
  function died(gen, at, why) {
    if (!gen) return;
    why = why || {};
    const dead = { id: gen.id, name: gen.name, level: gen.level || 1, faction: gen.faction || null, born: gen.born,
      skills: (gen.skills || []).slice(), command: gen.command || 'land' };
    const b = !why.age && _lastB && _lastB.turn === _turn() ? _lastB.b : null;
    note('death', { man: gen.id, dead, t: at ? { moment: at } : {}, ofAge: !!why.age, armyId: why.armyId || null, raised: why.raised || null },
      { b, now: !why.age || !!why.now });
  }

  /** How much a town lost mattered (A City Lost's weight, events-v2.md §4 21): your capital 3; a province's
   *  capital or one of your richest third 2; any other 1. */
  function weight(r) {
    const pc = typeof provinceCapital === 'function' ? provinceCapital(r.province) : null;
    if (pc && pc.id === r.id && r.province === playerHomeProvinceKey()) return 3;   // as checkWinCondition knows it
    const all = playerRegions().concat([r]);
    const rich = all.slice().sort((x, y) => (y.income || 0) - (x.income || 0)).slice(0, Math.ceil(all.length / 3));
    return (pc && pc.id === r.id) || rich.indexOf(r) >= 0 ? 2 : 1;
  }

  /** A town of yours taken by a power (ai.js _aiHostConquer; siege.js, starved). Not a rising (E3's), not a
   *  town ceded at a peace (your own choice): those don't come here. */
  function lost(regionId, by) {
    const r = R(regionId);
    if (!_live() || !r || !by || by === 'neutral' || _mine(by)) return;
    _S().taken[regionId] = { by, turn: _turn() };   // the capital's card asks (capitalFallen)
    const w = weight(r);
    note('lost', { t: { moment: regionId }, n: by, weight: w, capital: w === 3 });
  }

  /** A power's declaration on you (diplomacy.js diploQueueEvent): a card may tell it in the notice's place.
   *  True when it waits on the reaction (the notice is told by _notice if no card comes). */
  function warDeclared(ev) {
    return !!(ev && ev.factionId) && note('war', { n: ev.factionId }, { notice: ev });
  }

  /** Your war with fid ended in a peace (diploMakePeace, a vassal's oath). */
  function peace(fid) { if (fid) note('peace', { n: fid }); }

  /** A great power met (diplomacy.js establishContact), not at the campaign's start nor through a war. */
  function contact(fid) { if (fid && _turn() > 1) note('contact', { n: fid }); }

  /** A siege's turn (siege.js tick): yours, at its fourth. */
  function siegeTurn(cityId, siege, army) {
    if (!siege || (siege.turns || 0) !== SIEGE_TURN || !army || (army.faction && !_mine(army.faction))) return;
    const g = typeof armyGeneral === 'function' ? armyGeneral(army) : null, r = R(cityId);
    note('siege', { t: { moment: cityId }, man: g ? g.id : null, n: r && r.owner !== 'neutral' ? r.owner : null });
  }

  /** The facts of a battle decided by quickBattle (ai.js, live-defence.js): r its result, atk the attacking
   *  host or hosts, def the defence as it fought (effectiveDefender), fid the attacker, town the place.
   *  Null when you are neither side. */
  const MEN = ['troops', 'lightInf', 'cavalry', 'archers'];
  const _men = o => MEN.reduce((s, k) => s + Math.max(0, Number(o && o[k]) || 0), 0);
  function qbFacts(r, atk, def, fid, town, extra) {
    const pa = _mine(fid), pd = !!(town && _mine(town.owner));
    if (!r || (!pa && !pd)) return null;
    const hosts = [].concat(atk || []), A = hosts.reduce((s, h) => s + _men(h), 0), D = _men(def);
    const mine = pa ? A : D, lostMen = _men(pa ? r.attackerLost : r.defenderLost);
    const ratio = r.ratio > 0 ? r.ratio : (D ? A / D : 1);
    const lead = pa ? hosts[0] : Object.values(G.armies || {}).find(x => x && x.locationId === town.id && (!x.faction || _mine(x.faction)) && armyGeneral(x));
    const g = lead && typeof armyGeneral === 'function' ? armyGeneral(lead) : null;
    return Object.assign({ gen: g ? g.id : null, share: mine ? Math.min(1, lostMen / mine) : 0,
      odds: pa ? 1 / Math.max(0.01, ratio) : ratio }, extra || null);
  }

  // ── Telling them ───────────────────────────────────────────────────────────

  function _stands(m) {
    const id = m.args && m.args.t && m.args.t.moment;
    if (m.on === 'siege') {
      const s = id && G.sieges && G.sieges[id], army = s && G.armies[s.armyId];
      return !!(army && (!army.faction || _mine(army.faction)));
    }
    if (m.on === 'lost') { const r = id && R(id); return !!(r && !_mine(r.owner)); }
    return true;
  }
  const _best = list => list.slice().sort((x, y) => ORDER.indexOf(x.on) - ORDER.indexOf(y.on)
    || ((y.args && y.args.weight) || 0) - ((x.args && x.args.weight) || 0))[0] || null;
  function _drop(m) { const L = _S().pending, i = L.indexOf(m); if (i >= 0) L.splice(i, 1); }
  /** A declaration no card tells: today's notice. */
  function _notice(m) {
    if (m.notice && typeof diploQueueEvent === 'function') diploQueueEvent(Object.assign({}, m.notice, { told: true }));
  }

  /** One moment's card: in the slot at the turn's end (slot), or at once after a battle. A peace with the
   *  Agrarian Debt's promise pending tells the promise instead (events-followups.js fireOn). */
  function _tell(m, slot) {
    const S = _S(), turn = _turn();
    _drop(m);
    // (the demo tells each of the battle's own once a campaign: edition.js)
    if (S.last[m.on] != null && II.edition.once.includes(m.on)) { _notice(m); return false; }
    let ok = false;
    if (m.on === 'peace' && II.followUps && II.followUps.fireOn && II.followUps.fireOn('peace')) ok = true;
    else {
      const rec = _rec(m.on);
      ok = !!rec && II.events.fireWith(rec, _copy(m.args), slot ? { slot: true, key: m.on + ':' + turn } : { key: m.on + ':' + turn });
    }
    if (ok) {
      S.last[m.on] = turn;
      S.turn = turn;
      if (m.b) S.pending.filter(x => x.b === m.b).forEach(_drop);   // one battle, one card
    } else _notice(m);
    return ok;
  }

  /** The turn's end (endturn.js): after E3's stories and before the council, and again once the AI's diplomacy
   *  has spoken. The best moment takes the slot while it is free and none was told this turn; one that waited a
   *  turn lapses; a declaration not told as a card is told as its notice. */
  function turnEnd() {
    if (!_live()) return;
    const S = _S(), turn = _turn();
    S.pending.slice().forEach(m => {
      if (turn - m.turn > 1 || !_stands(m)) { _drop(m); _notice(m); }
      else m.now = false;   // the turn's end takes them
    });
    Object.keys(S.taken).forEach(id => { if (turn - S.taken[id].turn > 1) delete S.taken[id]; });
    // Your capital taken: told its own way as its fall is counted (capitalFallen), and it is the turn's story —
    // the slot kept for it, so no other story comes the same turn (events-v2.md §2.1).
    // (from what was taken, which the lost town's wait doesn't hold back; a fall after this pass — a capital
    // starved in the siege's tick — goes through the slot, or waits a turn for it)
    const seat = typeof provinceCapital === 'function' ? provinceCapital(playerHomeProvinceKey()) : null;
    S.capSlot = false;
    if (seat && S.taken[seat.id] && !G.capitalLost && !G.eventFiredThisTurn) { G.eventFiredThisTurn = true; S.capSlot = true; }
    const best = !G.eventFiredThisTurn && S.turn !== turn ? _best(S.pending.filter(m => !(m.on === 'lost' && m.args.capital))) : null;
    if (best) _tell(best, true);
    S.pending.filter(m => m.on === 'war').forEach(m => { _drop(m); _notice(m); });
  }

  /** Your capital taken by a power (endturn.js checkWinCondition, in the old crisis card's place): A City Lost at
   *  its weight 3, what the fall cost under the story. False when a power didn't take it (a rising's: the old
   *  card). a: { id, by, gold, we, unrest }. */
  function capitalFallen(a) {
    const rec = _rec('lost'), S = _S(), t = a && S.taken[a.id];
    if (!rec || !t || t.by !== a.by) return false;
    const hold = [
      a.gold > 0 && { label: 'The treasury raided', value: '−' + a.gold + ' Au', glyph: 'aureus', tone: 'bad' },
      a.unrest > 0 && { label: 'Unrest', value: '+' + a.unrest, glyph: 'torch', tone: 'bad' },
      a.we > 0 && { label: 'War exhaustion', value: '+' + a.we, glyph: 'scutum', tone: 'bad' },
    ].filter(Boolean);
    S.pending.filter(m => m.on === 'lost').forEach(_drop);
    const kept = !!S.capSlot;   // the slot kept for it this turn (turnEnd); else through the slot
    S.capSlot = false;
    const ok = II.events.fireWith(rec, { t: { moment: a.id }, n: a.by, weight: 3, capital: true, hold, holdLabel: 'What its fall cost' },
      kept ? { key: 'lost:' + a.id + ':' + _turn() } : { slot: true, key: 'lost:' + a.id + ':' + _turn() });
    if (ok) { S.last.lost = _turn(); S.turn = _turn(); }
    return ok;
  }

  // As you come back from a battle fought from the map: once the screen is clear (its card, the town's choice).
  let _timer = null;
  function _busy() {
    const up = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };
    return G.phase !== 'campaign' || document.body.classList.contains('battle-result-visible') || document.body.classList.contains('battle-fullscreen') || !!G.pendingSettlement
      || (II.dialog && II.dialog.isOpen('settlement-modal')) || up('eventscreen');
  }
  function _soon() {
    if (_timer) return;
    _timer = setTimeout(function tick() {
      _timer = null;
      if (!_live() || _deferred()) return;   // the turn's end takes them
      const S = _S(), now = S.pending.filter(m => m.now);
      if (!now.length) return;
      if (_busy()) { _timer = setTimeout(tick, 400); return; }
      if (S.turn === _turn()) { now.forEach(m => { m.now = false; }); return; }   // one a turn
      _tell(_best(now), false);
      S.pending.forEach(m => { m.now = false; });
    }, 400);
  }

  // ── The keys (events-v2.md §9.5): read for the ledger and to apply, as random-events.js's own ─────────────

  const _has = f => !!(f && G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[f]);
  const _short = f => (typeof _diploName === 'function' ? _diploName(f) : ((FACTION_DATA[f] || {}).name || f)).replace(/^(Kingdom|Empire) of /i, '');
  const _sgn = n => (n > 0 ? '+' : '−') + Math.abs(n);
  const _abroad = (glyph, name, value, tone, where) => ({ type: 'stat', params: { group: 'Abroad', glyph, name, value, tone: tone || '', where } });
  const _title = () => { const up = II.decisions && II.decisions.answering && II.decisions.answering(); return (up && (up.short || up.title)) || ''; };
  /** The powers at war with fid, yours excepted (G.diplomacy.wars, its sides). */
  function _foes(fid) {
    const out = new Set();
    Object.values((G.diplomacy && G.diplomacy.wars) || {}).forEach(w => {
      const A = [w.a.leader].concat(w.a.members || []), B = [w.b.leader].concat(w.b.members || []);
      if (A.indexOf(fid) >= 0) B.forEach(x => out.add(x));
      if (B.indexOf(fid) >= 0) A.forEach(x => out.add(x));
    });
    return [...out].filter(x => x && !_mine(x) && _has(x));
  }
  /** fid's rivals: the great powers whose land touches its own, yours excepted (its foes' stand-in when it has none,
   *  events-v2.md §9.14 6). */
  function _rivals(fid) {
    if (!fid) return [];
    const by = new Set();
    G.regions.forEach(r => { if (r && !r.isSea && r.owner === fid) adj(r.id).forEach(id => { const n = R(id); if (n && !n.isSea && n.owner !== fid) by.add(n.owner); }); });
    return II.utils.aiGreatPowerKeys().filter(x => by.has(x) && !_mine(x) && _has(x));
  }
  const _whom = (v, a) => (v.of === 'foes' ? (_foes(a.n).length ? _foes(a.n) : _rivals(a.n))
    : v.of ? (_has(v.of) ? [v.of] : []) : _has(a.n) ? [a.n] : []);

  // opinion: { n } the card's power's opinion of you, a modifier that fades a point a turn; { n, of: 'foes' }
  // every power at war with it — none, its rivals on its borders; or a list of both (Dominion of the Seas: the power
  // beaten down, its foes up).
  function _opRows(v, ctx) {
    const L = _whom(v, ctx.a);
    if (!L.length) return [];
    return v.of === 'foes' ? [_abroad('caduceus', _foes(ctx.a.n).length ? 'Their enemies' : 'Its rivals', _sgn(v.n), v.n > 0 ? 'good' : 'bad', L.map(_short).join(', '))]
      : [{ type: 'relations_delta', params: { label: _short(L[0]), amount: v.n } }];
  }
  II.events.addFx('opinion', {
    rows: (v, ctx) => [].concat(v).reduce((out, x) => out.concat(_opRows(x, ctx)), []),
    // (a crisis's way out raids an independent tribe as readily as a power: its opinion then reaches no one, and bars
    // nothing; in a list, only the first is asked)
    bar: (v, ctx) => { const x = [].concat(v)[0]; return _whom(x, ctx.a).length || ctx.rec.crisis ? '' : x.of === 'foes' ? 'no enemies or rivals to reach' : 'no word reaches them'; },
    apply: (v, ctx) => [].concat(v).forEach(x => _whom(x, ctx.a).forEach(f => addOpinionModifier(f, { id: 'event_' + ctx.rec.id + (x.of ? '_' + x.of : ''),
      label: _title() || 'An answer of yours', value: x.n, decayPerTurn: 1, expiresTurn: null }))),
  });

  // claim: { turns } a claim on the card's power, to take its town back (diploGrantCB).
  II.events.addFx('claim', {
    rows: (v, ctx) => {
      const f = ctx.a.n, r = R(ctx.a.t && ctx.a.t.moment);
      return _has(f) ? [_abroad('tabula', 'A claim on ' + _short(f), v.turns + ' turns', 'good', r ? 'To take back ' + r.name : '')] : [];
    },
    bar: (v, ctx) => (_has(ctx.a.n) || ctx.rec.crisis ? '' : 'no claim to be had on them'),
    apply: (v, ctx) => {
      const f = ctx.a.n, r = R(ctx.a.t && ctx.a.t.moment);
      if (_has(f) && typeof diploGrantCB === 'function') diploGrantCB(f, 'lost_town', r ? 'To take back ' + r.name : 'A town of ours', v.turns);
    },
  });

  // loyalty: n every subject of yours (diplomacy-subjects.js).
  const _subjects = () => Object.values((G.diplomacy && G.diplomacy.subjects) || {}).filter(s => s && _mine(s.liege));
  II.events.addFx('loyalty', {
    rows: v => (_subjects().length ? [_abroad('signum', 'Your subjects’ loyalty', _sgn(v), v > 0 ? 'good' : 'bad')] : []),
    apply: v => _subjects().forEach(s => { s.loyalty = Math.max(0, Math.min(100, (s.loyalty != null ? s.loyalty : 50) + v)); }),
  });

  // siege: { breach, food } the card's siege: its breach (0–100) and the town's food (turns of stores).
  const _siege = a => { const id = a.t && a.t.moment, s = id && G.sieges && G.sieges[id]; return s ? { id, s } : null; };
  II.events.addFx('siege', {
    rows: (v, ctx) => {
      const x = _siege(ctx.a), r = x && R(x.id);
      if (!x || !r) return [];
      const out = [];
      if (v.breach) out.push({ type: 'stat', params: { group: r.name, glyph: 'turris', name: 'The breach', value: _sgn(v.breach) + '%', tone: v.breach > 0 ? 'good' : 'bad' } });
      if (v.food) out.push({ type: 'stat', params: { group: r.name, glyph: 'hora', name: 'Its food', value: _sgn(v.food) + (Math.abs(v.food) === 1 ? ' turn' : ' turns'), tone: v.food < 0 ? 'good' : 'bad' } });
      return out;
    },
    apply: (v, ctx) => {
      const x = _siege(ctx.a), r = x && R(x.id);
      if (!x || !r) return;
      if (II.siege && II.siege.ensure) II.siege.ensure(x.s, r);
      if (v.breach) x.s.breachProgress = Math.max(0, Math.min(100, (x.s.breachProgress || 0) + v.breach));
      if (v.food && x.s.food != null) x.s.food += v.food;
    },
  });

  // ── The debug panel's (debug-events.js) ─────────────────────────────────────

  /** Make a moment happen as your people, past its wait: told now (a battle's way) or at End Turn. */
  function make(on, args, now) {
    _S().turn = null;   // one a turn: not for the tools
    return note(on, args, { force: true, now: !!now });
  }
  /** Each moment's wait: turns left (0 when it can come). */
  const waits = () => Object.fromEntries(Object.keys(REC).map(on => {
    const l = _S().last[on];
    return [on, WAIT[on] && typeof l === 'number' ? Math.max(0, WAIT[on] - (_turn() - l)) : 0];
  }));
  function clearWaits() { const S = _S(); S.last = {}; S.turn = null; }

  II.reactions = { note, battle, died, lost, warDeclared, peace, contact, siegeTurn, qbFacts, weight, turnEnd, capitalFallen,
    make, waits, clearWaits, pending: () => _S().pending.slice(), records: REC, order: ORDER, WAIT,
    // the long siege's card stands while its siege does (random-events.js _evLack; events-v2.md §9.14 7)
    siegeOn: a => !!_siege(a || {}) };
})();

;
// js/events-crises.js
// ─────────────────────────────────────────────────────────────────────────────
// events-crises.js — the crises (docs/features/Implemented/events-v2.md §10): Famine, Plague, Mutiny, Unrest (on screen
// Disorder). The data is data-events-crises.js (EVENT_CRISES and the sixteen cards).
//   • the meters  each turn's end, first (endturn.js): every meter moves by its rows (DRIVERS) within 0–100; a
//                 meter that ended lately rests at 0 for REST turns. While one crisis is open the others stand.
//   • opening     at 100 (no other open, none ended in the last GAP turns; a tie goes to the one higher the turn
//                 before, then `order`); or the Mutiny when Fill the Treasury runs out (force). Stage 1's card.
//   • the stages  STAGE_TURNS turns of stage 1 still over 40 bring stage 2 and its card; STAGE_TURNS of stage 2,
//                 the unrelieved ending. Each turn's end a stage costs what its record says (`cost`).
//   • endings     relieved when a turn ends with the meter under 40, or the way out is done (in the turn, as you
//                 come back to the map, or at the turn's end); unrelieved after stage 2. Each a notice.
//   • the cards   shown at once, past the story slot and taking it (events-v2.md §10.3): never held, never
//                 lapsed. One a turn.
//   • the way out each people's, a charge (events-charges.js: the ways are its defs `way_<crisis>_<people>`),
//                 taken on by stage 1's answer `charge: 'way'`; it goes when the crisis ends.
//   • the keys    meter, rise, thin (II.events.addFx).
//   • the tab     board(): the Events panel's Crisis tab (events-journal.js; docs/features/Implemented/crisis-panel.md). Every row reads
//                 the realm through facts(), so canDo() can say what each thing you could do would change: next turn's
//                 change with it, less without it.
// G.crises: { m: { <id>: 0–100 }, prev, open: { id, stage, since, town, n, opened } | null, last: { <id>: turn
// ended }, ended (the last ending's turn), queued (a forced crisis waiting for the open one to end), extra: [{
// crisis, n, label, until }] (an answer's rows), won / lost (your last battle won, lost), lastFight (which came last),
// nile / nileAt (Egypt's flood), hist: [[turn, id, what]] } — additive, no SAVE_VERSION bump. The AI has no crises (§2.12).
// Loads after events-reactions.js. II.crises.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const DEFS = (typeof EVENT_CRISES !== 'undefined' ? EVENT_CRISES : []).slice();
  const LINE = 40, TOP = 100;
  const STAGE_TURNS = 4;   // a stage's length (events-v2.md §2.7)
  const REST = 10;         // [TWEAK] turns an ended crisis's meter stays at 0
  const GAP = 4;           // [TWEAK] turns after an ending before another crisis can open
  const NILE_LOW = 0.25;   // [TWEAK] a low flood, one Summer in four

  const _def = id => DEFS.find(d => d.id === id) || null;
  const _turn = () => (G && G.turn) || 1;
  const _pk = () => II.utils.playerKey();
  const _mine = k => II.utils.isPlayerKey(k);
  const _clamp = v => Math.max(0, Math.min(TOP, Math.round(v)));
  const _live = () => typeof G !== 'undefined' && G && G.phase !== 'title' && Array.isArray(G.regions);
  const _sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
  function _S() {
    if (!G.crises || typeof G.crises !== 'object') G.crises = {};
    const S = G.crises;
    if (!S.m || typeof S.m !== 'object') S.m = {};
    DEFS.forEach(d => { if (typeof S.m[d.id] !== 'number') S.m[d.id] = 0; });
    if (!S.last || typeof S.last !== 'object') S.last = {};
    if (!Array.isArray(S.extra)) S.extra = [];
    if (!Array.isArray(S.hist)) S.hist = [];
    return S;
  }
  const _note = (id, what) => { const h = _S().hist; h.push([_turn(), id, what]); if (h.length > 40) h.splice(0, h.length - 40); };
  const _dirty = () => { if (typeof markIncomeDirty === 'function') markIncomeDirty(); if (II.alerts) II.alerts.refresh(); };

  // Each people's way out is a charge (events-charges.js), by id.
  DEFS.forEach(d => Object.keys(d.ways || {}).forEach(f =>
    II.charges.defs.push(Object.assign({ id: 'way_' + d.id + '_' + f, crisis: d.id, people: f }, d.ways[f]))));
  const _wayOf = id => (Array.isArray(G.charges) ? G.charges : []).find(c => c && c.id === 'way_' + id + '_' + _pk()) || null;

  // ── What the realm looks like to a meter ───────────────────────────────────

  const _owned = () => (typeof playerRegions === 'function' ? playerRegions() : []).filter(r => r && !r.isSea);
  const _season = () => SEASONS[(_turn() - 1) % 4];
  const _naval = a => typeof isNavalArmy === 'function' && isNavalArmy(a);
  const _armies = () => Object.values(G.armies || {}).filter(a => a && (!a.faction || _mine(a.faction)) && !_naval(a) && countArmyUnitStacks(a) > 0);
  const _fleets = () => Object.values(G.armies || {}).filter(a => a && (!a.faction || _mine(a.faction)) && _naval(a) && Array.isArray(a.ships) && a.ships.length > 0);
  const _works = r => (II.province && II.province.workingBuildings ? II.province.workingBuildings(r) : (r.buildings || {}));
  const _inf = k => (window.politics && politics.influenceOf ? politics.influenceOf(k) : 50);
  const _capital = () => { const c = provinceCapital(playerHomeProvinceKey()); return c && _mine(c.owner) ? c : null; };
  const _alive = f => G.regions.some(r => r && !r.isSea && r.owner === f);
  /** The powers at war with you that still hold a town, the most towns first. */
  function _foes() {
    const pk = _pk(), held = f => G.regions.filter(r => r && !r.isSea && r.owner === f).length;
    return Object.keys((G.diplomacy && G.diplomacy.factions) || {})
      .filter(f => !_mine(f) && typeof diploAtWar === 'function' && diploAtWar(pk, f) && _alive(f))
      .sort((x, y) => held(y) - held(x));
  }
  function _borderFoes() {
    const by = new Set();
    _owned().forEach(r => adj(r.id).forEach(id => { const n = R(id); if (n && !n.isSea) by.add(n.owner); }));
    return _foes().filter(f => by.has(f));
  }
  const _per = (n, max, count) => (count ? Math.sign(n) * Math.min(max || Infinity, Math.abs(n) * count) : 0);
  const _upkeep = () => (typeof sumPlayerArmyUpkeepGold === 'function' ? sumPlayerArmyUpkeepGold() : 0);
  const _tier = gold => { const st = typeof treasuryStrain === 'function' ? treasuryStrain(gold) : null; return st ? st.tier : 0; };
  /** Your last battle, won or lost (noteBattle; an older save has only the turns: the later of the two). */
  function _lastFight(S) {
    if (S.lastFight === 'won' || S.lastFight === 'lost') return S.lastFight;
    const w = typeof S.won === 'number' ? S.won : null, l = typeof S.lost === 'number' ? S.lost : null;
    return w === null && l === null ? null : l === null || (w !== null && w > l) ? 'won' : 'lost';
  }

  /** The realm as the meters read it, once (crisis-panel.md §3): every row's kind reads only these, so what an action
   *  would do is the same facts with one thing changed (canDo). */
  function facts() {
    const S = _S(), owned = _owned(), armies = _armies(), cap = _capital(), home = playerHomeProvinceKey();
    const at = {}, built = {};
    armies.forEach(a => { at[a.locationId] = (at[a.locationId] || 0) + 1; });
    let farms = 0;
    owned.forEach(r => { const b = _works(r); farms += b.farm || 0; Object.keys(b).forEach(k => { if (b[k]) built[k] = (built[k] || 0) + 1; }); });
    let units = 0, hired = 0;
    armies.forEach(a => (a.units || []).forEach(u => { if (u) { units++; if (u.isMerc) hired++; } }));
    const blocs = {};
    if (window.politics && politics.factionTable && politics.influenceOf) Object.keys(politics.factionTable() || {}).forEach(k => { blocs[k] = Math.round(politics.influenceOf(k)); });
    const sieges = Object.keys(G.sieges || {}).map(id => {
      const s = G.sieges[id], a = s && G.armies[s.armyId], c = R(id), yours = !!(a && (!a.faction || _mine(a.faction)));
      return yours || (c && _mine(c.owner)) ? { id, yours, army: a ? a.id : null, hired: yours && (a.units || []).some(u => u && u.isMerc) } : null;
    }).filter(Boolean);
    return {
      turn: _turn(), season: _season(), open: S.open ? S.open.id : null, m: Object.assign({}, S.m),
      besieged: owned.filter(r => G.sieges && G.sieges[r.id]).map(r => r.id),
      blockaded: owned.filter(r => typeof regionBlockaded === 'function' && regionBlockaded(r)).map(r => r.id),
      unsettled: owned.filter(regionIsPacifying).map(r => r.id),
      homeUnsettled: owned.filter(r => r.province === home && regionIsPacifying(r)).map(r => r.id),
      armies: armies.map(a => a.id),
      quartered: armies.filter(a => { const r = R(a.locationId); return r && _mine(r.owner); }).map(a => a.id),
      camps: Object.keys(at).filter(k => at[k] >= 2), full: owned.filter(r => (r.troops || 0) >= 8).map(r => r.id),
      sieges, we: G.warExhaustion || 0, unrest: G.unrest || 0, built, farms,
      dry: owned.filter(r => { const b = _works(r); return b.harbor && !b.aqueduct; }).map(r => r.id),
      gold: G.gold || 0, net: (typeof calculateTotalIncome === 'function' ? calculateTotalIncome() : 0) - _upkeep(), upkeep: _upkeep(),
      lost: typeof S.lost === 'number' ? S.lost : null, won: typeof S.won === 'number' ? S.won : null, lastFight: _lastFight(S),
      provinces: [...new Set(owned.map(r => r.province))], foes: _foes(), border: _borderFoes(), nile: !!S.nile,
      fleets: _fleets().map(a => a.id), fleetsAtSea: _fleets().filter(a => typeof isSeaZone === 'function' && isSeaZone(a.locationId)).length,
      capital: cap ? cap.id : null, capitalB: cap ? Object.assign({}, _works(cap)) : {},
      tradePact: II.events.holds({ tradePact: true }), hiredShare: units ? hired / units : 0, blocs,
    };
  }
  /** A copy of the facts to change for a "what if". */
  const _copy = F => Object.assign({}, F, { m: Object.assign({}, F.m), built: Object.assign({}, F.built), capitalB: Object.assign({}, F.capitalB),
    blocs: Object.assign({}, F.blocs), besieged: F.besieged.slice(), blockaded: F.blockaded.slice(), unsettled: F.unsettled.slice(),
    homeUnsettled: F.homeUnsettled.slice(), quartered: F.quartered.slice(), camps: F.camps.slice(), full: F.full.slice(),
    sieges: F.sieges.map(s => Object.assign({}, s)), dry: F.dry.slice(), provinces: F.provinces.slice(), foes: F.foes.slice(), border: F.border.slice() });
  const _poorF = F => F.net < 0 || F.gold < 0.5 * Math.max(100, F.net);   // random-events.js _evPoor, over the facts
  const _poorBar = F => Math.ceil(0.5 * Math.max(100, F.net));
  const _bloc = (F, b) => (typeof F.blocs[b] === 'number' ? F.blocs[b] : _inf(b));
  const _recentF = (t, turns, F) => typeof t === 'number' && F.turn - t < turns;

  /** Each row's kind (data-events-crises.js): its number from the facts, 0 when it doesn't hold. */
  const DRIVERS = {
    season:     (r, F) => (F.season === r.season ? r.n : 0),
    besieged:   (r, F) => _per(r.n, r.max, F.besieged.length),
    blockaded:  (r, F) => _per(r.n, r.max, F.blockaded.length),
    unsettled:  (r, F) => _per(r.n, r.max, F.unsettled.length),
    quartered:  (r, F) => _per(r.n, r.max, Math.max(0, F.quartered.length - (r.past || 0))),
    we:         (r, F) => Math.floor(F.we / r.per),
    weOver:     (r, F) => (F.we > r.over ? r.n : 0),
    stores:     (r, F) => -Math.min(r.max, (F.built.granary || 0) * r.granary + F.farms * r.farm),
    base:       r => r.n,
    siege:      (r, F) => _per(r.n, r.max, F.sieges.length),
    crowded:    (r, F) => _per(r.n, r.max, F.camps.length + F.full.length),
    meterOver:  (r, F) => ((F.m[r.of] || 0) > r.over ? r.n : 0),
    building:   (r, F) => _per(r.n, r.max, F.built[r.id] || 0),
    buildings:  (r, F) => _per(r.n, r.max, r.ids.reduce((s, k) => s + (F.built[k] || 0), 0)),
    strain:     (r, F) => { const t = _tier(F.gold); return t ? r.n[t - 1] : 0; },
    poor:       (r, F) => (_poorF(F) ? r.n : 0),
    payInHand:  (r, F) => (F.gold >= r.turns * F.upkeep && !_poorF(F) ? r.n : 0),
    // the last battle decides: a defeat counts until a victory comes after it, and the other way round
    lostBattle: (r, F) => (F.lastFight === 'lost' && _recentF(F.lost, r.turns, F) ? r.n : 0),
    wonBattle:  (r, F) => (F.lastFight === 'won' && _recentF(F.won, r.turns, F) ? r.n : 0),
    unrest:     (r, F) => Math.round((F.unrest - r.over) / r.per),
    // each people's own
    noProvince:    (r, F) => (F.provinces.indexOf(r.province) >= 0 ? 0 : r.n),
    homeUnsettled: (r, F) => (F.homeUnsettled.length ? r.n : 0),
    any:           (r, F) => (r.of.some(x => DRIVERS[x.k] && DRIVERS[x.k](Object.assign({ n: 1 }, x), F) > 0) ? r.n : 0),
    warBorder:     (r, F) => (F.border.length ? r.n : 0),
    lowNile:       (r, F) => (F.nile ? r.n : 0),
    noFleet:       (r, F) => (F.fleetsAtSea ? 0 : r.n),
    warArmies:     (r, F) => (F.foes.length && F.armies.length >= r.min ? r.n : 0),
    blocMax:       (r, F) => ([].concat(r.bloc).some(b => _bloc(F, b) <= r.max) ? r.n : 0),
    capitalLacks:  (r, F) => (F.capital && !F.capitalB[r.building] ? r.n : 0),
    hiredSiege:    (r, F) => (F.sieges.some(s => s.hired) ? r.n : 0),
    tradePact:     (r, F) => (F.tradePact && !(r.unless && F.capitalB[r.unless]) ? r.n : 0),
    hasBuilding:   (r, F) => ((F.built[r.building] || 0) ? r.n : 0),
    harborDry:     (r, F) => (F.dry.length ? r.n : 0),
    weArmies:      (r, F) => (F.we > r.we && F.armies.length >= r.min ? r.n : 0),
    hiredShare:    (r, F) => (F.hiredShare >= r.share ? r.n : 0),
    noWin:         (r, F) => (F.turn - (typeof F.won === 'number' ? F.won : 1) >= r.turns ? r.n : 0),
    blocGap:       (r, F) => (Math.abs(_bloc(F, r.a) - _bloc(F, r.b)) >= r.gap ? r.n : 0),
  };

  /** A row's words: the capital and each people's own building names ({capital}, {granary}, {aqueduct}…). */
  const _words = s => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (k === 'capital' ? II.flavour.playerCapitalName()
    : typeof BUILDING_CATALOG !== 'undefined' && BUILDING_CATALOG[k] ? II.flavour.building(k).name : m));
  const _next = s => SEASONS[(SEASONS.indexOf(s) + 1) % 4];
  const _turnsWord = n => n + (n === 1 ? ' more turn' : ' more turns');
  /** When time alone ends a row, when (the ledger's small words). */
  function _whenOf(r, n, F) {
    if (r.k === 'season') return n > 0 ? 'passes in ' + _next(r.season) : 'until ' + _next(r.season);
    if (r.k === 'lowNile') return 'until next Summer';
    if (r.k === 'lostBattle') return _turnsWord(r.turns - (F.turn - F.lost));
    if (r.k === 'wonBattle') return _turnsWord(r.turns - (F.turn - F.won));
    return '';
  }

  /** A meter's rows, those that move it: [{ label, n, k, own?, left?, when }]. A row `whileOpen` counts only while its
   *  crisis is open. */
  function rows(id, F) {
    const d = _def(id);
    if (!d) return [];
    F = F || facts();
    const out = [], read = r => (DRIVERS[r.k] ? DRIVERS[r.k](r, F) || 0 : 0);
    const push = (r, own) => { const n = read(r); if (n) out.push({ label: _words(r.label), n, k: r.k, own: !!own, when: _whenOf(r, n, F) }); };
    d.rows.forEach(r => { if (!r.whileOpen || F.open === id) push(r, false); });
    const own = _ownRow(d, F);
    if (own) push(own, true);
    _S().extra.filter(x => x.crisis === id && x.until > F.turn).forEach(x => {
      const left = x.until - F.turn;
      out.push({ label: x.label, n: x.n, k: 'extra', left, when: left + (left === 1 ? ' turn left' : ' turns left') });
    });
    return out;
  }
  /** Your people's own row; while you have no harbour and no ship, its `noHarbor` row when it has one. */
  const _ownRow = (d, F) => { const o = d.own && d.own[_pk()]; return o && o.noHarbor && !F.built.harbor && !F.fleets.length ? o.noHarbor : o; };
  const delta = (id, F) => rows(id, F).reduce((s, r) => s + r.n, 0);

  // ── What you can do (crisis-panel.md §4): each action a change to the facts; what it does is next turn's change
  //    with it, less without it. Only those that lower the meter; of the money ones only the best; the most first. ──
  const _name = id => { const r = R(id); return r ? r.name : ''; };
  const _names = ids => { const L = ids.map(_name); return L.length <= 2 ? L.join(' and ') : L.length + ' towns'; };
  const _an = w => (/s$/.test(w) && !/ of /.test(w) ? '' : /^[AEIOU]/.test(w) ? 'an ' : 'a ') + w;   // Waterworks, Cisterns: none; a Hall of Judges
  const _bn = k => II.flavour.building(k).name;
  const _bmax = k => (typeof BUILDING_CATALOG !== 'undefined' && BUILDING_CATALOG[k] && BUILDING_CATALOG[k].maxLevel) || 1;
  /** Where a building would go: your towns that can take another level of it, the crisis's town first. */
  function _buildAt(id, kind) {
    const first = townCandidates(id).map(r => r.id);
    const ok = r => r && !r.isSea && _mine(r.owner) && ((_works(r)[kind] || 0) < _bmax(kind));
    return [...new Set(first.concat(_owned().map(r => r.id)))].filter(x => ok(R(x)));
  }
  const _foeName = f => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[f] && FACTION_DATA[f].name) || f;
  const _blocName = b => { const t = window.politics && politics.factionTable ? politics.factionTable() : {}; return (t[b] && t[b].label) || b; };

  function canDo(id, F) {
    const d = _def(id);
    if (!d) return [];
    F = F || facts();
    const L = rows(id, F), now = L.reduce((s, r) => s + r.n, 0), own = _ownRow(d, F), out = {};
    const add = (key, label, change, go, group) => { if (!out[key]) out[key] = { key, label, change, go: go || null, group: group || key }; };
    const up = k => L.some(r => r.k === k && r.n > 0);
    const rowOf = k => d.rows.find(r => r.k === k) || (own && own.k === k ? own : null);
    const room = r => r && DRIVERS[r.k](r, F) > -r.max;
    const tip = stat => ({ kind: 'tip', stat });
    const build = (kind, at, also) => {
      const towns = at ? [at] : _buildAt(id, kind);
      if (!towns.length) return;
      add('b_' + kind, 'Build ' + _an(_bn(kind)) + (at ? ' in ' + _name(at) : ''),
        f => { f.built[kind] = (f.built[kind] || 0) + 1; if (kind === 'farm') f.farms++; if (also) also(f); }, { kind: 'build', ids: towns });
    };
    // the rows that raise it, each undone
    if (up('besieged') || (up('siege') && F.sieges.some(s => !s.yours))) {
      const ids = F.sieges.filter(s => !s.yours).map(s => s.id);
      add('lift', 'Lift the siege' + (ids.length > 1 ? 's of ' : ' of ') + _names(ids), f => { f.besieged = []; f.sieges = f.sieges.filter(s => s.yours); }, { kind: 'town', ids, tab: 'siege' });
    }
    if (up('siege') && F.sieges.some(s => s.yours)) {
      const ids = F.sieges.filter(s => s.yours).map(s => s.id);
      add('take', 'Take ' + _names(ids), f => { f.sieges = f.sieges.filter(s => !s.yours); }, { kind: 'army', ids: F.sieges.filter(s => s.yours && s.army).map(s => s.army) });
    }
    if (up('blockaded')) add('blockade', 'Break the blockade of ' + _names(F.blockaded), f => { f.blockaded = []; }, { kind: 'town', ids: F.blockaded });
    if (up('quartered')) {
      const r = rowOf('quartered'), k = F.quartered.length - (r.past || 0);
      add('march', 'March ' + k + (k === 1 ? ' army' : ' armies') + ' off your land', f => { f.quartered = f.quartered.slice(0, r.past || 0); }, { kind: 'army', ids: F.quartered });
    }
    if (F.foes.length && ['we', 'weOver', 'warBorder', 'warArmies', 'weArmies'].some(up)) {
      const foe = F.border[0] || F.foes[0];
      add('peace', 'Make peace with ' + _foeName(foe), f => { f.foes = f.foes.filter(x => x !== foe); f.border = f.border.filter(x => x !== foe); f.we = Math.max(0, f.we - 8); }, { kind: 'war', foe });
    }
    if (up('crowded')) {
      if (F.camps.length) add('spread', 'Spread your armies out, one to a town', f => { f.camps = []; }, { kind: 'army', ids: F.armies.filter(a => F.camps.indexOf(String(G.armies[a] && G.armies[a].locationId)) >= 0) });
      if (F.full.length) add('garrison', 'Bring the garrison' + (F.full.length > 1 ? 's of ' : ' of ') + _names(F.full) + ' under 8', f => { f.full = []; }, { kind: 'town', ids: F.full, tab: 'garrison' });
    }
    if (up('meterOver')) { const r = rowOf('meterOver'); add('meter_' + r.of, 'Bring ' + _def(r.of).names.meter + ' under ' + r.over, f => { f.m[r.of] = r.over - 1; }); }
    if (up('strain')) add('gold0', 'Bring your gold above 0', f => { f.gold = Math.max(f.gold, 0); }, tip('treasury-stat'), 'gold');
    if (up('poor')) {
      if (F.net < 0) add('earn', 'Earn more than your armies cost', f => { f.net = Math.max(f.net, 100); f.gold = Math.max(f.gold, 50); }, tip('treasury-stat'), 'gold');
      else add('poor', 'Keep ' + _poorBar(F) + ' Au in hand', f => { f.gold = Math.max(f.gold, _poorBar(f)); }, tip('treasury-stat'), 'gold');
    }
    const pay = rowOf('payInHand');
    if (pay && F.open === id && !up('payInHand')) {
      const bar = Math.max(pay.turns * F.upkeep, _poorBar(F));
      if (F.net >= 0) add('pay', 'Keep ' + bar + ' Au in hand', f => { f.gold = Math.max(f.gold, bar); }, tip('treasury-stat'), 'gold');
    }
    if (up('lostBattle') || rowOf('wonBattle') || up('noWin')) add('win', 'Win a battle', f => { f.won = f.turn; f.lastFight = 'won'; });
    if (up('unrest')) { const r = rowOf('unrest'); add('unrest', 'Bring unrest under ' + r.over, f => { f.unrest = r.over - 1; }, tip('tstat-unrest')); }
    if (up('unsettled')) add('settle', 'Settle ' + _names(F.unsettled), f => { f.unsettled = []; f.homeUnsettled = []; }, { kind: 'town', ids: F.unsettled, tab: 'garrison' });
    if ((up('homeUnsettled') || up('any')) && F.homeUnsettled.length) add('settle', 'Settle ' + _names(F.homeUnsettled), f => { f.unsettled = f.unsettled.filter(x => f.homeUnsettled.indexOf(x) < 0); f.homeUnsettled = []; }, { kind: 'town', ids: F.homeUnsettled, tab: 'garrison' });
    if (up('noProvince')) {
      const prov = rowOf('noProvince').province, ids = G.regions.filter(r => r && !r.isSea && r.province === prov).map(r => r.id);
      add('province', 'Take a town in ' + ((typeof PROVINCE_GROUPS !== 'undefined' && PROVINCE_GROUPS[prov] && PROVINCE_GROUPS[prov].name) || prov), f => { f.provinces.push(prov); }, { kind: 'town', ids });
    }
    if (up('noFleet')) add('fleet', 'Put a fleet to sea', f => { f.fleetsAtSea = 1; }, F.fleets.length ? { kind: 'army', ids: F.fleets } : null);
    if (up('blocMax')) [].concat(own.bloc).filter(b => _bloc(F, b) <= own.max).forEach(b =>
      add('bloc_' + b, 'Raise the ' + _blocName(b) + ' over ' + own.max + ' (now ' + _bloc(F, b) + ')', f => { f.blocs[b] = own.max + 1; }, { kind: 'politics' }));
    if (up('blocGap')) add('gap', 'Bring the ' + _blocName(own.a) + ' and the ' + _blocName(own.b) + ' within ' + own.gap + ' of each other',
      f => { const a = _bloc(f, own.a), b = _bloc(f, own.b); f.blocs[a < b ? own.a : own.b] = Math.max(a, b) - own.gap + 1; }, { kind: 'politics' });
    if (up('hiredSiege')) add('hiredsiege', 'Take the hired bands out of the siege', f => { f.sieges.forEach(s => { s.hired = false; }); }, { kind: 'army', ids: F.sieges.filter(s => s.hired && s.army).map(s => s.army) });
    if (up('hiredShare')) add('hired', 'Bring hired bands under a third of the army', f => { f.hiredShare = 0; },
      { kind: 'army', ids: F.armies.filter(a => G.armies[a] && (G.armies[a].units || []).some(u => u && u.isMerc)) });
    // buildings: those that raise it until built, then those that lower it more
    if (up('capitalLacks')) { const k = own.building; build(k, F.capital, f => { f.capitalB[k] = 1; }); }
    if (up('harborDry')) build('aqueduct', F.dry[0], f => { f.dry.shift(); });
    if (up('tradePact') && own.unless) { const k = own.unless; build(k, F.capital, f => { f.capitalB[k] = 1; }); }
    const stores = rowOf('stores');
    if (room(stores)) { build('granary'); build('farm'); }
    d.rows.filter(r => r.k === 'building' && room(r)).forEach(r => build(r.id));
    d.rows.filter(r => r.k === 'buildings' && room(r)).forEach(r => {   // one action for the kinds (the Disorder's court or hall)
      const towns = [...new Set([].concat(...r.ids.map(k => _buildAt(id, k))))];
      if (towns.length) add('b_' + r.ids.join('_'), 'Build ' + r.ids.map(k => _an(_bn(k))).join(' or '), f => { f.built[r.ids[0]] = (f.built[r.ids[0]] || 0) + 1; }, { kind: 'build', ids: towns });
    });
    const list = Object.values(out).map(a => { const T = _copy(F); a.change(T); return Object.assign(a, { n: delta(id, T) - now }); }).filter(a => a.n < 0);
    const best = {};
    list.forEach(a => { if (!best[a.group] || a.n < best[a.group].n) best[a.group] = a; });
    return Object.values(best).sort((x, y) => x.n - y.n).map(a => ({ key: a.key, label: a.label, n: a.n, go: a.go }));
  }

  // ── Its town and its power ─────────────────────────────────────────────────

  /** The towns a crisis can be about, best first: its kind's (random-events.js's city kinds), never the capital
   *  while another town is yours; the capital when none is. */
  function townCandidates(id) {
    const d = _def(id || (_S().open && _S().open.id)) || DEFS[0];
    const seat = factionCapitalRegion(_pk());
    let kind = d.town;
    if (kind && typeof kind === 'object') kind = kind[_pk()] || kind.default || 'restless';
    if (kind && typeof kind === 'object') {   // a named town of the people's, else a kind
      const r = R(kind.id);
      if (r && _mine(r.owner) && r !== seat) return [r];
      kind = kind.else || 'restless';
    }
    const list = II.events.cities(kind).filter(r => r !== seat);
    const rest = _owned().filter(r => r !== seat && list.indexOf(r) < 0);
    return list.length ? list.concat(rest) : rest.length ? rest : _owned();
  }
  /** Your independent neighbours that still hold a town: a raid on them needs no war (they are never at peace with
   *  anyone), so a way out that wants a foe may take one (the Arverni's famine: the Bituriges' herds). */
  function _wild() {
    const by = new Set();
    _owned().forEach(r => adj(r.id).forEach(id => {
      const n = R(id);
      if (n && !n.isSea && n.owner && n.owner !== 'neutral' && !_mine(n.owner) && typeof isIndependentOwner === 'function' && isIndependentOwner(n.owner)) by.add(n.owner);
    }));
    return [...by];
  }
  /** The power its way out names: one at war with you on your border (or any at war with you), else an independent
   *  neighbour; else none, and the way out is barred. */
  function _power(d) {
    const w = d.ways && d.ways[_pk()], of = w && w.goal && w.goal.of;
    if (of === 'warBorder') return _borderFoes()[0] || _wild()[0] || null;
    if (of === 'war') return _foes()[0] || _wild()[0] || null;
    // a battle against anyone: the card's words still name the likeliest foe, if there is one
    if (of === 'any') return _borderFoes()[0] || _wild()[0] || _foes()[0] || null;
    return null;
  }

  // ── Its cards ──────────────────────────────────────────────────────────────

  function _args(extra) {
    const O = _S().open;
    return Object.assign({ crisis: O ? O.id : null, t: { crisis: O ? O.town : null }, n: O ? O.n : null }, extra || null);
  }
  /** A card, shown now: it takes the turn's slot, never waits for it (events-v2.md §10.3). */
  function _card(recId, args) {
    const rec = II.events.get(recId);
    if (!rec) return false;
    return II.events.fireWith(rec, args, { key: 'crisis:' + recId + ':' + _turn() });
  }

  function _open(id, forced) {
    const S = _S(), d = _def(id);
    if (!d || S.open) return false;
    const town = townCandidates(id)[0];
    S.open = { id, stage: 1, since: _turn(), town: town ? town.id : null, n: _power(d), opened: null };
    S.m[id] = TOP;
    const o = (d.cost.s1 || {}).open;
    const n = o && (typeof o.desert === 'object' ? (o.desert[_pk()] != null ? o.desert[_pk()] : o.desert.default) : o.desert);
    if (n) S.open.opened = { desert: actions.desertStacks(n) };
    log(d.names.name + (forced ? ': the army goes unpaid, and turns on you.' : ': the crisis begins.'), 'ba');
    _note(id, 'open');
    _card(d.cards.s1, _args({ stage: 1 }));
    _dirty();
    return true;
  }

  function _stage2() {
    const S = _S(), O = S.open, d = O && _def(O.id);
    if (!d) return;
    O.stage = 2;
    O.since = _turn();
    if (!(R(O.town) && _mine(R(O.town).owner))) { const t = townCandidates(O.id)[0]; O.town = t ? t.id : null; }
    log(d.names.name + ': it grows worse.', 'ba');
    _note(O.id, 's2');
    _card(d.cards.s2, _args({ stage: 2 }));
    _dirty();
  }

  /** It ends: relieved ('good', byWay when its way out ended it) or unrelieved ('bad'). Its way out goes with it;
   *  its meter rests, and no other opens for GAP turns. */
  function _end(id, how, byWay) {
    const S = _S(), O = S.open, d = _def(id);
    if (!O || O.id !== id || !d) return;
    const turn = _turn();
    if (how === 'bad' && !(R(O.town) && _mine(R(O.town).owner))) { const t = townCandidates(id)[0]; O.town = t ? t.id : null; }
    const args = _args({ stage: how, byWay: !!byWay });
    S.open = null;
    S.last[id] = turn;
    S.ended = turn;
    S.m[id] = 0;
    G.charges = (Array.isArray(G.charges) ? G.charges : []).filter(c => !(c && c.id.indexOf('way_' + id + '_') === 0));
    _note(id, how === 'good' ? (byWay ? 'way' : 'good') : 'bad');
    _card(how === 'good' ? d.cards.good : d.cards.bad, args);
    _dirty();
  }

  /** What a stage costs each turn's end it holds (its bundle is read by politics.activeModifiers: mods). */
  function _cost(O, d) {
    const c = d.cost['s' + O.stage] || {}, r = R(O.town), here = r && _mine(r.owner);
    if (c.unrest) actions.addUnrest(c.unrest, 'crisis_' + O.id);
    if (c.garrison && here) r.troops = Math.max(1, (r.troops || 0) + c.garrison.n);
    if (c.resist && here) actions.shiftResistance(r.id, c.resist.n);
    if (c.thin) actions.thinArmies(c.thin);
    if (c.desertEvery && (_turn() - O.since) % c.desertEvery === 0) actions.desertStacks(1);
  }

  // ── The turn's end (endturn.js, first of the stories) ──────────────────────

  function turnEnd() {
    if (!_live()) return;
    const S = _S(), turn = _turn();
    // Egypt's flood: rolled each Summer, it holds the year (only where a people reads it: no roll spent elsewhere).
    if (_season() === 'Summer' && S.nileAt !== turn && DEFS.some(d => d.own && d.own[_pk()] && d.own[_pk()].k === 'lowNile')) {
      S.nileAt = turn;
      S.nile = Math.random() < NILE_LOW;
    }
    S.extra = S.extra.filter(x => x.until > turn);
    const O = S.open;
    if (O) {
      const d = _def(O.id);
      if (!d) { S.open = null; return; }
      const way = _wayOf(O.id);
      if (way && II.charges.stepWay(way) === 'done') return;   // relieved, its card shown
      S.m[O.id] = _clamp(S.m[O.id] + delta(O.id));
      if (S.m[O.id] < LINE) { _end(O.id, 'good', false); return; }
      _cost(O, d);
      if (turn - O.since >= STAGE_TURNS) { if (O.stage === 1) _stage2(); else _end(O.id, 'bad'); }
      _dirty();
      return;
    }
    const was = Object.assign({}, S.m);
    DEFS.forEach(d => {
      S.m[d.id] = typeof S.last[d.id] === 'number' && turn - S.last[d.id] < REST ? 0 : _clamp(S.m[d.id] + delta(d.id));
    });
    S.prev = was;
    if (S.queued) { const q = S.queued; S.queued = null; _open(q, true); return; }
    if (typeof S.ended === 'number' && turn - S.ended < GAP) return;
    const due = DEFS.filter(d => S.m[d.id] >= TOP).sort((x, y) => ((was[y.id] || 0) - (was[x.id] || 0)) || x.order - y.order);
    if (due.length) _open(due[0].id, false);
  }

  /** Its way out ended (events-charges.js): done, it ends the crisis; too late, its price, a line, and the crisis
   *  goes on. */
  function wayEnded(c, def, ok) {
    const S = _S(), d = _def(def.crisis);
    if (!d) return;
    if (ok) { if (S.open && S.open.id === def.crisis) _end(def.crisis, 'good', true); return; }
    const rec = II.events.get(d.cards.s1), fx = def.fail || {};
    const said = II.events.rows(fx, rec, c.args).map(r => II.fx.text(r)).filter(Boolean).join(', ');
    II.events.apply(fx, rec, c.args);
    log((c.from && c.from.label ? c.from.label : d.names.name) + ': too late' + (said ? ' — ' + said : '') + '.', 'wa');
    _dirty();
  }

  /** A crisis forced open (Fill the Treasury run out: the Mutiny, events-v2.md §10.2): now, when none is open and
   *  the turn's slot is free; else when the one open ends. */
  function force(id) {
    const S = _S();
    if (S.open && S.open.id === id) return;
    if (!S.open && !G.eventFiredThisTurn) { _open(id, true); return; }
    S.queued = id;
  }

  /** Every battle of yours (war-record.js): the last won, the last lost, and which came last. */
  function noteBattle(rec) {
    if (!_live() || !rec) return;
    const pa = _mine(rec.att), pd = _mine(rec.def);
    if (!pa && !pd) return;
    const how = (pa ? rec.win === 'att' : rec.win === 'def') ? 'won' : 'lost', S = _S();
    S[how] = _turn();
    S.lastFight = how;
  }

  // ── What the rest of the game asks ─────────────────────────────────────────

  const _openDef = () => { const O = _live() && _S().open; return O ? _def(O.id) : null; };
  const _stageCost = () => { const O = _live() && _S().open, d = O && _def(O.id); return d ? d.cost['s' + O.stage] || {} : {}; };
  /** The open stage's bundle, for politics.activeModifiers. */
  const mods = () => _stageCost().mods || null;
  /** A stage's flag: noHeal (endturn.js: your units don't heal), noGrow (your towns don't grow). */
  const holds = flag => !!_stageCost()[flag];
  /** The open stage's unrest a turn, for the topbar's forecast. */
  const unrestTurn = () => _stageCost().unrest || 0;
  const isOpen = id => { const O = _live() && _S().open; return !!O && (!id || O.id === id); };

  /** What a stage costs while it lasts, as the card's box under the story shows it (§10.6). */
  function holdRows(id, stage) {
    const d = _def(id), c = d && d.cost['s' + stage];
    if (!c) return [];
    const O = _S().open, r = O && O.id === id ? R(O.town) : null;
    const row = (group, glyph, name, value) => ({ type: 'stat', params: { group, glyph, name, value, tone: 'bad' } });
    const out = [];
    // what went as it opened: what really did (an army keeps its last stack), on the card it opened with
    const went = c.open && c.open.desert && O && O.id === id && O.opened ? O.opened.desert : 0;
    if (went) out.push(row('Army', 'cohors', 'Deserted as it began', went + (went === 1 ? ' stack' : ' stacks')));
    if (c.unrest) out.push(row('Realm', 'torch', 'Unrest', '+' + c.unrest + ' a turn'));
    if (c.mods) out.push(...II.fx.timed(c.mods, null));
    if (c.desertEvery) out.push(row('Army', 'cohors', 'Desertion', 'a stack every ' + c.desertEvery + ' turns'));
    if (c.thin) out.push(row('Army', 'cohors', 'Every army', '−' + c.thin + '% men a turn'));
    if (c.garrison && r) out.push(row(r.name, 'gladii', 'Garrison', _sgn(c.garrison.n) + ' a turn'));
    if (c.resist && r) out.push(row(r.name, 'urbs', 'Resistance', _sgn(c.resist.n) + ' a turn'));
    if (c.noHeal) out.push(row('Army', 'cohors', 'The sick and wounded', 'don’t heal'));
    if (c.noGrow) out.push(row('Realm', 'urbs', 'Your towns', 'don’t grow'));
    return out;
  }

  /** A crisis card's pop-up (random-events.js _evSpec): first in the queue, its seal, and on a stage card what the
   *  stage costs while it lasts. */
  function dress(spec, rec) {
    const d = _def(rec.crisis);
    if (!d) return;
    spec.prio = 1;
    spec.glyph = d.glyph;
    // what the stage costs, while that stage holds (an old save's army-unpaid card, with no Mutiny open, has none)
    const O = _live() && _S().open, now = O && O.id === d.id && O.stage === rec.stage;
    if ((rec.stage === 1 || rec.stage === 2) && now) { spec.hold = holdRows(d.id, rec.stage); spec.holdLabel = 'While it lasts'; }
    // its meter under the plate and the way to its page; what it costs now and what comes if it isn't over by then
    // (events-kinds.js; docs/features/Implemented/event-kinds.md); an ending's says it is over
    if (rec.stage === 'good' || rec.stage === 'bad') spec.crisisStrip = { over: true };
    else if (now) {
      spec.crisisStrip = { meterWord: d.names.meter, meter: _S().m[d.id], line: LINE, go: d.names.name };
      const left = Math.max(1, STAGE_TURNS - (_turn() - O.since)), town = R(O.town);
      // the ending's name; one that names its man or its capital is its record's plain one, for nothing has happened yet
      const end = II.events.get(d.cards.bad), own = String(II.events.version(end, _pk()).title || ''), bad = /\{(?!city\})/.test(own) ? end.base.title : own;
      spec.toll = [{ when: 'Now', title: d.names['s' + O.stage], rows: holdRows(d.id, O.stage) },
        Object.assign({ when: 'In ' + left + (left === 1 ? ' turn' : ' turns') }, O.stage === 1 ? { title: d.names.s2, rows: holdRows(d.id, 2) }
          : { title: bad.replace('{city}', town ? town.name : 'the Town'), rows: _endRows(d) })];
    }
  }
  /** The open stage's clock in words: worse in N (stage 1), N turns left (stage 2). */
  function _when(O) {
    const left = Math.max(1, STAGE_TURNS - (_turn() - O.since));
    return O.stage === 1 ? 'worse in ' + left : left + (left === 1 ? ' turn left' : ' turns left');
  }

  /** A stage card's picture, in your people's version (the crisis tab's): its file, or null. */
  function _art(d, stage) {
    const rec = II.events.get(stage === 2 ? d.cards.s2 : d.cards.s1), id = rec && II.events.artId(rec, _pk());
    return id && II.events.art(id) ? II.events.artSrc(id) : null;
  }
  /** What the unrelieved ending does, as your people's card says it (the crisis tab's last station). */
  function _endRows(d) {
    const rec = II.events.get(d.cards.bad), ver = rec && II.events.version(rec, _pk());
    return rec ? II.events.rows((ver && ver.fx) || {}, rec, _args({ stage: 'bad' })) : [];
  }

  /** The Events panel's Crisis tab (events-journal.js; crisis-panel.md): none; the meters over 40, the fullest first,
   *  each with what its first stage would do; or the open one — its meter, its way out, its stations (the stage it is
   *  in, the next, the end, each with what it does), and the meters waiting meanwhile. Each meter with what moves it
   *  and what you can do. */
  function board() {
    if (!_live()) return { state: 'none' };
    const S = _S(), O = S.open, F = facts();
    const meterOf = d => {
      const L = rows(d.id, F), n = L.reduce((s, r) => s + r.n, 0);
      return { id: d.id, glyph: d.glyph, names: d.names, meter: S.m[d.id], delta: n, next: _clamp(S.m[d.id] + n), rows: L, actions: canDo(d.id, F) };
    };
    if (O && _def(O.id)) {
      const d = _def(O.id), left = Math.max(1, STAGE_TURNS - (_turn() - O.since));
      const s1 = { title: d.names.s1, rows: holdRows(O.id, 1) }, s2 = { title: d.names.s2, rows: holdRows(O.id, 2) }, end = { end: true, rows: _endRows(d) };
      const stations = O.stage === 1
        ? [Object.assign(s1, { now: true, left }), Object.assign(s2, { in: left }), Object.assign(end, { in: left + STAGE_TURNS })]
        : [Object.assign(s1, { past: true }), Object.assign(s2, { now: true, left }), Object.assign(end, { in: left })];
      const way = II.charges.running().find(c => c.id === 'way_' + O.id + '_' + _pk()) || null;
      return { state: 'open', crisis: Object.assign(meterOf(d), { stage: O.stage, left, art: _art(d, O.stage), stations, way }),
        waits: DEFS.filter(x => x.id !== O.id && S.m[x.id] > LINE).map(x => ({ id: x.id, glyph: x.glyph, names: x.names, meter: S.m[x.id] })) };
    }
    const build = DEFS.filter(d => S.m[d.id] > LINE).sort((x, y) => S.m[y.id] - S.m[x.id])
      .map(d => Object.assign(meterOf(d), { art: _art(d, 1), first: holdRows(d.id, 1) }));
    return build.length ? { state: 'build', meters: build } : { state: 'none' };
  }

  /** The way out's promise on its card (events-charges.js promise): In time, the crisis ends with its relieved
   *  card's way rows; Too late, its price. */
  function wayRows(def, a) {
    const d = _def(def.crisis), rel = d && II.events.get(d.cards.good);
    if (!rel) return null;
    const ver = II.events.version(rel, _pk()), ra = Object.assign({}, a, { byWay: true });
    return {
      done: [{ type: 'stat', params: { group: 'Realm', glyph: d.glyph, name: d.names.name, value: 'ends', tone: 'good' } }]
        .concat(II.events.rows(ver.fxWay || ver.fx || {}, rel, ra)),
      fail: II.events.rows(def.fail || {}, II.events.get(d.cards.s1), a),
    };
  }
  /** The Mutiny's opening, as Fill the Treasury's card promises it when it runs out. */
  function openingRows(id) {
    const d = _def(id);
    return d ? [{ type: 'stat', params: { group: 'Realm', glyph: d.glyph, name: d.names.name, value: 'begins', tone: 'bad' } }]
      .concat(holdRows(id, 1)) : [];
  }

  /** The rail's chips (alert-rail.js): the open crisis — its stage and the turns before it changes — or each meter
   *  over 40 with its turn's change. */
  function chips() {
    if (!_live()) return [];
    const S = _S(), O = S.open, out = [];
    // the meter's word only where it isn't the crisis's own name (Hunger 72; the Disorder's is its name)
    const meter = (d, m) => (d.names.meter !== d.names.name ? d.names.meter + ' ' : '') + m;
    if (O) {
      const d = _def(O.id);
      if (d) out.push({ id: O.id, glyph: d.glyph, label: d.names.name, meter: S.m[O.id], sub: meter(d, S.m[O.id]) + ' · ' + _when(O) });
      return out;
    }
    DEFS.forEach(d => {
      const m = S.m[d.id];
      if (m <= LINE) return;
      out.push({ id: d.id, glyph: d.glyph, label: d.names.looms, meter: m, sub: meter(d, m) + ' · ' + _sgn(delta(d.id)) + ' a turn' });
    });
    return out;
  }

  // ── The keys (events-v2.md §10.5), read for the ledger and to apply ────────

  const _crisisOf = ctx => (ctx.rec && ctx.rec.crisis) || (ctx.a && ctx.a.crisis) || (_S().open && _S().open.id) || null;
  const _title = () => { const up = II.decisions && II.decisions.answering && II.decisions.answering(); return (up && (up.short || up.title)) || ''; };

  // meter: { n } the crisis's meter at once · { rate, turns } a row among its drivers for some turns; of: a crisis named,
  // open or not (the Bosporan grain lowers the Famine's)
  II.events.addFx('meter', {
    rows: (v, ctx) => {
      const d = _def(v.of || _crisisOf(ctx));
      if (!d) return [];
      const out = [];
      if (v.n) out.push({ type: 'stat', params: { group: 'Realm', glyph: d.glyph, name: d.names.meter, value: _sgn(v.n), tone: v.n < 0 ? 'good' : 'bad' } });
      if (v.rate) out.push({ type: 'stat', params: { group: 'Realm', glyph: d.glyph, name: d.names.meter + ' a turn', value: _sgn(v.rate) + ' · ' + v.turns + ' turns', tone: v.rate < 0 ? 'good' : 'bad' } });
      return out;
    },
    apply: (v, ctx) => {
      const id = v.of || _crisisOf(ctx), S = _S();
      if (!_def(id)) return;
      if (v.n) S.m[id] = _clamp(S.m[id] + v.n);
      if (v.rate) S.extra.push({ crisis: id, n: v.rate, until: _turn() + (v.turns || 1), label: _title() || 'An answer of yours' });
      _dirty();
    },
  });

  // rise: { at, n, province } a town of yours rises (its own people take it back; actions.riseTown), then the next most
  // restless up to n; never the capital, and never more than one town in three past it (a realm of two or three
  // towns loses none: a crisis ends no one's campaign). Told on this card, not on the turn's Towns Rise card
  // (§10.11 7).
  // (a list, as troops takes one: each item a town, in order — [{ at: 'crisis' }, { at: 'restless' }])
  function _risers(v, ctx) {
    const list = [].concat(v), seat = factionCapitalRegion(_pk()), out = [];
    const want = list.length > 1 ? list.length : (list[0].n || 1);
    const most = Math.min(want, Math.floor((_owned().length - 1) / 3));
    const ok = r => r && !r.isSea && _mine(r.owner) && r !== seat && out.indexOf(r) < 0;
    // the card's own town first when its args hold it (a historical moment's 'in:asia'), else the kind's
    const next = kind => (kind === 'crisis' || (ctx.a && ctx.a.t && ctx.a.t[kind]) || !II.events.cities(kind).length ? II.events.citiesOf(kind, ctx.a) : II.events.cities(kind)).find(ok);
    list.forEach(x => { if (out.length < most) { const r = next(x.at || ctx.rec.place || 'crisis'); if (r) out.push(r); } });
    // the most restless next; `province`: only in the first one's province (the Day of the Letters: Asia's towns)
    const prov = list[0].province && out[0] ? out[0].province : null;
    const more = II.events.cities('restless').filter(r => !prov || r.province === prov);
    for (let i = 0; out.length < most && i < more.length; i++) if (ok(more[i])) out.push(more[i]);
    return out;
  }
  II.events.addFx('rise', {
    rows: (v, ctx) => _risers(v, ctx).map(r => ({ type: 'stat', params: { group: r.name, glyph: 'torch', name: 'Rises against you', value: '', tone: 'bad' } })),
    apply: (v, ctx) => _risers(v, ctx).forEach(r => actions.riseTown(r.id, { card: false })),
  });

  // thin: { pct } every land army of yours loses that share of its men (armies.js).
  // { pct, of: 'man' } only the record's man's army (the Hard March, events-v2.md §11.1)
  const _thinOnly = (v, ctx) => { if (v.of !== 'man') return null; const g = ctx && ctx.a && ctx.a.man && G.generals[ctx.a.man]; return (g && g.armyId) || 'none'; };
  II.events.addFx('thin', {
    rows: (v, ctx) => {
      const only = _thinOnly(v, ctx), g = only && only !== 'none' && armyGeneral(G.armies[only]);
      return actions.thinArmies(v.pct, true, only) ? [{ type: 'stat', params: { group: 'Army', glyph: 'cohors', name: only ? (g ? g.name + '’s army' : 'The army') : 'Every army', value: '−' + v.pct + '% men', tone: 'bad' } }] : [];
    },
    apply: (v, ctx) => actions.thinArmies(v.pct, false, _thinOnly(v, ctx)),
  });

  // ── The debug panel's (debug-events.js) ────────────────────────────────────

  function set(id, v) { if (_def(id)) { _S().m[id] = _clamp(v); _dirty(); } }
  /** Open one now (its stage-1 card), past its rest and the gap. False when one is open. */
  function openNow(id) { _S().last[id] = null; return _open(id, false); }
  /** The open one's second stage now. */
  function stageNow() { const O = _S().open; if (O && O.stage === 1) { _stage2(); return true; } return false; }
  /** End the open one now, relieved or not. */
  function endNow(good) { const O = _S().open; if (!O) return false; _end(O.id, good ? 'good' : 'bad', false); return true; }
  function clearWaits() { const S = _S(); S.last = {}; S.ended = null; }
  /** Opened with no card (the headless check): its args, as its cards get them. */
  function stage(id, n) {
    const S = _S(), d = _def(id);
    if (!d) return null;
    const town = townCandidates(id)[0];
    S.open = { id, stage: n || 1, since: _turn(), town: town ? town.id : null, n: _power(d), opened: null };
    return _args({ stage: n || 1 });
  }
  function info() {
    const S = _S();
    return DEFS.map(d => ({ id: d.id, name: d.names.name, meter: S.m[d.id], delta: delta(d.id), rows: rows(d.id),
      rest: typeof S.last[d.id] === 'number' ? Math.max(0, REST - (_turn() - S.last[d.id])) : 0 }));
  }

  II.crises = { turnEnd, wayEnded, force, noteBattle, rows, delta, mods, holds, unrestTurn, isOpen, holdRows, dress,
    wayRows, openingRows, chips, board, facts, canDo, townCandidates, defs: DEFS, def: _def, open: () => (_live() ? _S().open : null),
    set, openNow, stageNow, endNow, clearWaits, stage, info, LINE, STAGE_TURNS };
})();

;
// js/events-catalogue.js
// ─────────────────────────────────────────────────────────────────────────────
// events-catalogue.js — the roll's own effect keys and words (docs/features/Implemented/events-v2.md §11, E6): what the 20
// events' answers do through the game's systems, each read for the ledger and to apply (II.events.addFx):
//   veterans { tier }  one unit of your people's line foot at that tier (II: veteran) joins your land army nearest
//                      the capital with room; with none, a new army forms at the capital, without a general
//   hire { at, band? } a band from that town's own market (Mercenaries v2) — or the band named, a MERC_POOL id — joins
//                      your army nearest it with room for it, its hire waived (your people's rule for hiring still
//                      holds); barred when none has room
//   intel { turns }    the record's power's largest land army scouted, and the ground it stands on seen, for some
//                      turns (espionage.js's intel); `reveal`: the camera goes to it once the card is closed
//                      (map-fx-moments.js reveal: the Guide's Parthian host)
//   omen 'good'        your next battle consults the omens, and its sign is a good one (omens.js)
// and the token {raiders}: the people across the record's town's border — a tribe by its own name, else a people by
// the land's culture (EVENT_RAIDERS, data-events.js). Loads after events-crises.js. No public surface of its own.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const pk = () => II.utils.playerKey();
  const mine = k => II.utils.isPlayerKey(k);
  const naval = a => typeof isNavalArmy === 'function' && isNavalArmy(a);
  const _armies = () => Object.values(G.armies || {}).filter(a => a && (!a.faction || mine(a.faction)) && !naval(a));
  const _armyName = a => {
    const g = typeof armyGeneral === 'function' && armyGeneral(a);
    return g ? g.name + '’s army' : 'the army at ' + ((R(a.locationId) || {}).name || 'home');
  };
  const _seat = () => { const c = factionCapitalRegion(pk()); return c && mine(c.owner) ? c : null; };
  const _town = (v, ctx) => II.events.citiesOf((v && v.at) || ctx.rec.place || 'random', ctx.a)[0] || null;
  const row = (group, glyph, name, value, tone) => ({ type: 'stat', params: { group, glyph, name, value, tone: tone || 'good' } });

  /** Your land army nearest the region by land with room for n stacks, or null. */
  function _nearest(fromId, n) {
    const room = _armies().filter(a => armyUnitStackCapacityRemaining(a) >= n);
    if (!room.length) return null;
    const at = {};
    room.forEach(a => { (at[a.locationId] = at[a.locationId] || []).push(a); });
    const seen = new Set([String(fromId)]), q = [fromId];
    while (q.length) {
      const id = q.shift();
      if (at[id]) return at[id][0];
      adj(id).forEach(nb => { const r = R(nb); if (r && !r.isSea && !seen.has(String(nb))) { seen.add(String(nb)); q.push(nb); } });
    }
    return room[0];   // none reached by land (an island): the first with room
  }

  II.events.nearestArmy = _nearest;   // (events-history.js: the royal elephants)

  // ── veterans: a unit of your line foot at a tier (`cls`: another arm's) ──
  const _tier = v => Math.max(1, Math.min(3, (v && v.tier) || 2));
  const _line = v => { const t = getTroopTree(pk()), L = t && t[(v && v.cls) || 'heavy'], u = L && L[_tier(v) - 1]; return u ? u.name : 'Veteran foot'; };
  II.events.addFx('veterans', {
    rows: v => {
      const seat = _seat(), a = seat && _nearest(seat.id, 1);
      return seat ? [row('Army', 'cohors', _line(v), a ? 'joins ' + _armyName(a) : 'a new army at ' + seat.name)] : [];
    },
    bar: () => (_seat() ? '' : 'your capital is lost'),
    apply: v => {
      const seat = _seat();
      if (!seat) return;
      let a = _nearest(seat.id, 1);
      if (!a) {
        const id = 'army_' + (_nextArmyId++);
        a = G.armies[id] = { id, troops: 0, lightInf: 0, cavalry: 0, archers: 0, homeRegionId: seat.id, locationId: seat.id,
          generalId: null, faction: pk(), mercHiredThisTurn: false, units: [], ships: [] };
      }
      addUnitsToArmy(a, (v && v.cls) || 'heavy', _tier(v), 1);
      log(_line(v) + ' join ' + _armyName(a) + '.', 'go');
    },
  });

  // ── hire: a band from the town's own market, its hire waived ──
  const _stacks = m => (m.units || []).reduce((s, l) => s + (l.n || 0), 0);
  /** The band and the army it joins: the town's offers in market order, the first some army has room for. */
  function _deal(v, ctx) {
    const r = _town(v, ctx);
    // a band named (`band`, the historical moments' Gaesatae and Galatians): that band, at its first tier
    if (r && v.band) {
      const m = typeof mercBand === 'function' && mercBand(v.band), a = m && _nearest(r.id, _stacks(m));
      return a ? { r, m: Object.assign({}, m, { tier: 1 }), a, named: true } : null;
    }
    if (!r || typeof window.getMercMarketOffersForTurn !== 'function') return null;
    for (const m of window.getMercMarketOffersForTurn(r.id)) {
      const a = _nearest(r.id, _stacks(m));
      if (a) return { r, m, a };
    }
    return null;
  }
  II.events.addFx('hire', {
    rows: (v, ctx) => {
      const d = _deal(v, ctx);
      if (!d) return [];
      const u = typeof mercHireRule === 'function' ? mercHireRule(d.m).unrest : 0;
      return [row('Army', 'gladii', d.m.name, 'joins ' + _armyName(d.a) + ' · no hire')].concat(u ? [{ type: 'unrest_delta', params: { amount: u } }] : []);
    },
    bar: (v, ctx) => (_deal(v, ctx) ? '' : 'no army with room for them'),
    apply: (v, ctx) => {
      const d = _deal(v, ctx);
      if (!d) return;
      const tier = Math.max(1, Math.min(3, Number(d.m.tier) || 1));
      const hired = { isMerc: true, spriteFaction: d.m.spriteFaction || 'neutral', look: d.m.look || null, band: d.m.id };
      (d.m.units || []).forEach(l => addUnitsToArmy(d.a, l.cls, tier, l.n || 0, hired));
      // gone from the town's market: it can't be hired again this turn
      const kept = G.mercMarket && G.mercMarket.byRegion && G.mercMarket.byRegion[String(d.r.id)];
      if (kept && Array.isArray(kept.ids)) { const i = kept.ids.indexOf(d.m.id); if (i >= 0) { kept.ids.splice(i, 1); (kept.tiers || []).splice(i, 1); } }
      const u = typeof mercHireRule === 'function' ? mercHireRule(d.m).unrest : 0;
      if (u) actions.addUnrest(u, 'mercenary_hire');
      log(d.m.name + ' join ' + _armyName(d.a) + '.', 'go');
    },
  });

  // ── intel: the power's largest land army scouted where it stands ──
  function _host(ctx) {
    const f = ctx.a && ctx.a.n;
    if (!f) return null;
    return Object.values(G.armies || {}).filter(a => a && a.faction === f && !naval(a) && R(a.locationId))
      .sort((x, y) => countArmyUnitStacks(y) - countArmyUnitStacks(x))[0] || null;
  }
  const _fname = f => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[f] && FACTION_DATA[f].name) || f;
  II.events.addFx('intel', {
    rows: (v, ctx) => {
      const h = _host(ctx), r = h && R(h.locationId);
      return ctx.a && ctx.a.n ? [row('Abroad', 'oculus', _fname(ctx.a.n) + '’s largest host', r ? 'seen at ' + r.name + ' · ' + (v.turns || 3) + ' turns' : 'none in the field', r ? 'good' : '')] : [];
    },
    apply: (v, ctx) => {
      const h = _host(ctx), r = h && R(h.locationId);
      if (!r) return;
      G.intel = G.intel || {};
      const report = _fname(h.faction) + ' host seen at ' + r.name;
      G.intel['host:' + h.id] = { report, turnsLeft: v.turns || 3, scout: true };
      G.intel[r.id] = { report, turnsLeft: v.turns || 3 };
      window._fogVisibleSet = null;
      log(report + '.', 'ev');
      if (v.reveal && typeof fogReveal === 'function') fogReveal(r.id, { ring: false });   // the ground it stands on charted, for the camera
      if (v.reveal && II.mapFx && II.mapFx.moments && II.mapFx.moments.reveal) II.mapFx.moments.reveal(r.id);
    },
  });

  // ── omen: the next battle's sign is a good one ──
  II.events.addFx('omen', {
    rows: () => [row('Army', 'stella', 'Your next battle', 'a good sign')],
    apply: () => { G.omenNext = 'good'; },
  });

  // ── {raiders}: the people across the town's border ──
  /** A people's raiders by where the town lies from its capital (Egypt's: the Libyans west, the Nabataeans east, the
   *  Blemmyes south), or null. */
  function _byDirection(at, fid) {
    const P = EVENT_RAIDERS.people && EVENT_RAIDERS.people[fid], cap = factionCapitalRegion(fid);
    if (!P || !P.west || !cap) return null;
    const dx = (Number(at.fx) || 0) - (Number(cap.fx) || 0), dy = (Number(at.fy) || 0) - (Number(cap.fy) || 0);
    return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? P.west : P.east) : dy > 0 ? P.south : P.east;
  }
  // Named once, as the card is first drawn, and kept in its args: a reload, and the follow-up, read the same people.
  II.events.addToken('raiders', {
    fits: rec => !!rec.place,
    word: (rec, a, fid, at) => {
      if (a.raiders) return a.raiders;
      if (!at) return null;
      const across = adj(at.id).map(id => R(id)).filter(n => n && !n.isSea && n.owner && n.owner !== 'neutral' && !mine(n.owner));
      const fd = f => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[f]) || {};
      const tribe = across.find(n => isIndependentOwner(n.owner) && fd(n.owner).raids !== false && EVENT_RAIDERS.tribal.indexOf(fd(n.owner).culture) >= 0);
      const c = across.length ? fd(across[0].owner).culture : null;
      const own = EVENT_RAIDERS.people && EVENT_RAIDERS.people[fid];
      return (a.raiders = tribe ? 'the ' + fd(tribe.owner).name
        : _byDirection(at, fid) || (own && own.by && own.by[c]) || EVENT_RAIDERS.by[c] || EVENT_RAIDERS.default);
    },
  });
})();

;
// js/events-history.js
// ─────────────────────────────────────────────────────────────────────────────
// events-history.js — the historical events' own effect keys (docs/features/Implemented/historical-events.md §4.2). Their records
// are data-events-history.js's; they come as history beats (events-beats.js). Two keys, read for the ledger and to
// apply (II.events.addFx):
//   assim n                   ± the card's town's assimilation (romanization.js's funnel)
//   special { each, min, max } your people's own special unit (Carthage's war elephants) into the card's town's
//                             garrison: one per `each` towns you hold, min–max, within what a garrison may keep; dear
//                             to keep (its upkeep shown)
//   host { who, leader, at, each, min, max, horse }
//                             a hostile band takes the field beside the card's town and marches on it: one unit per
//                             `each` towns you hold, min–max; `horse` mostly riders. Its answer's charge has the goal
//                             to beat it (events-charges.js 'host_beaten'): there is always someone to fight, there,
//                             and it can't be done before it is taken on. Not beaten in time, it goes home (disband)
//                             and the failed ending tells what it did. A story's host as the councils' are
//                             (politics-caesar.js caesarRebelsAct moves it: marchOnCapital, marchOn its town).
//   and 218's (data-events-218.js):
//   beasts { id, n }          n units of a second special of your people (Egypt's royal elephants) into your nearest army with
//                             room; they can't be recruited, and no garrison keeps them
//   sway { who, to }          a lesser people changes its lord: to 'free', 'you', or a power (or a list of these)
//   bond { who, n }           ± one subject of yours' loyalty (or a list)
//   raid { pct, of }          an enemy loses that share of its men: every army of his in your home province, or `of` a power, his largest
//   guest { name, level, from } a named man takes your service at your capital; the power he served loses him
// Loads after events-catalogue.js. II.history.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const mine = k => II.utils.isPlayerKey(k);
  const _town = (v, ctx) => II.events.citiesOf((v && v.at) || ctx.rec.place || 'random', ctx.a)[0] || null;
  const _owned = () => G.regions.filter(r => r && !r.isSea && mine(r.owner)).length;
  const _units = v => Math.max(v.min || 1, Math.min(v.max || 99, Math.round(_owned() / (v.each || 4))));
  const _cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ── assim: the town's assimilation ──
  II.events.addFx('assim', {
    rows: (v, ctx) => { const r = _town(null, ctx); return r ? [{ type: 'romanization_flat_region', params: { amount: v, where: r.name } }] : []; },
    apply: (v, ctx) => { const r = _town(null, ctx); if (r) actions.romanizationDelta(r.id, v, 'event'); },
  });

  // ── special: your people's own special unit into the town's garrison ──
  const _sp = () => II.armies && II.armies.specialOf ? II.armies.specialOf(II.utils.playerKey()) : null;
  const _spN = (v, r, sp) => Math.max(0, Math.min(_units(v), (sp.recruit.perGarrison || 0) - II.armies.garrisonSpecialCount(r, sp.id)));
  II.events.addFx('special', {
    rows: (v, ctx) => {
      const r = _town(null, ctx), sp = _sp(), n = r && sp ? _spN(v, r, sp) : 0;
      return n ? [{ type: 'stat', params: { group: r.name, glyph: 'scutum', name: sp.name, value: '+' + n, tone: 'good' } },
        { type: 'stat', params: { group: 'Realm', glyph: 'aureus', name: 'Their upkeep', value: '−' + n * sp.stats.upkeep + ' Au a turn', tone: 'bad' } }] : [];
    },
    bar: (v, ctx) => { const r = _town(null, ctx), sp = _sp(); return !sp ? 'not for your people' : r && !_spN(v, r, sp) ? 'its garrison is full of them' : ''; },
    apply: (v, ctx) => { const r = _town(null, ctx), sp = _sp(); if (r && sp) II.armies.addGarrisonSpecial(r, sp.id, _spN(v, r, sp)); },
  });

  // ── host: a hostile band beside the card's town ──
  /** Where it takes the field: land beside the town that isn't yours (the hills it comes down from), else a town of
   *  yours beside it, else the town's own ground. */
  function _ground(t) {
    const nb = adj(t.id).map(id => R(id)).filter(n => n && !n.isSea);
    const wild = nb.filter(n => !mine(n.owner));
    return (wild[0] || nb.find(n => n.id !== t.id) || t).id;
  }
  function _raise(v, ctx) {
    const t = _town(v.at === 'province' ? null : v, ctx);
    if (!t) return null;
    const at = _ground(t), n = _units(v);
    const gen = typeof createAiGeneralAt === 'function' ? createAiGeneralAt(at, 'neutral') : null;
    if (gen && v.leader) gen.name = v.leader;
    const id = 'army_' + (_nextArmyId++);
    const host = G.armies[id] = {
      id, troops: 0, lightInf: 0, cavalry: 0, archers: 0, homeRegionId: at, locationId: at,
      generalId: gen ? gen.id : null, faction: 'neutral', owner: 'neutral', mercHiredThisTurn: false, units: [],
      _raisedOnTurn: G.turn || 1, acted: false, marchOnCapital: true, marchOn: t.id, histBand: ctx.rec.id,
      holdUntil: (G.turn || 1) + 1,   // a turn to find it before it moves
    };
    const cav = Math.round(n * (v.horse ? 0.7 : 0.15)), light = Math.round((n - cav) * 0.5);
    addUnitsToArmy(host, 'heavy', 1, Math.max(0, n - cav - light));
    addUnitsToArmy(host, 'light', 1, light);
    addUnitsToArmy(host, 'cav', 1, cav);
    if (gen) gen.armyId = id;
    ctx.a.host = id;
    ctx.a.hostWho = v.who;
    return host;
  }
  II.events.addFx('host', {
    rows: (v, ctx) => {
      const t = _town(v.at === 'province' ? null : v, ctx);
      return t ? [{ type: 'stat', params: { group: t.name, glyph: 'gladii', name: _cap(v.who), value: 'in the field · ' + _units(v) + ' units', tone: 'bad' } }] : [];
    },
    apply: (v, ctx) => { _raise(v, ctx); },
  });

  // ── beasts: a second special, into an army ──
  const _host = (n, at) => { const seat = at || factionCapitalRegion(II.utils.playerKey()); return seat ? II.events.nearestArmy(seat.id, n) : null; };
  const _armyWord = a => { const g = armyGeneral(a); return g ? g.name + '’s army' : 'the army at ' + ((R(a.locationId) || {}).name || 'home'); };
  II.events.addFx('beasts', {
    rows: v => { const sp = II.armies.specialById(v.id), a = sp && _host(v.n); return a ? [
      { type: 'stat', params: { group: 'Army', glyph: 'scutum', name: sp.name, value: '+' + v.n + ' · joins ' + _armyWord(a), tone: 'good' } },
      { type: 'stat', params: { group: 'Realm', glyph: 'aureus', name: 'Their upkeep', value: '−' + v.n * sp.stats.upkeep + ' Au a turn', tone: 'bad' } }] : []; },
    bar: v => (!II.armies.specialById(v.id) ? 'not for your people' : _host(v.n) ? '' : 'no army with room for them'),
    apply: v => { const sp = II.armies.specialById(v.id), a = sp && _host(v.n); if (a) { addUnitsToArmy(a, sp.cls, 1, v.n, { special: sp.id, figureCount: sp.figures }); log(sp.name + ' join ' + _armyWord(a) + '.', 'go'); } },
  });

  // ── sway and bond: the lesser peoples and their lords ──
  const _name = f => (FACTION_DATA[f] || {}).name || f;
  const _sub = f => ((G.diplomacy && G.diplomacy.subjects) || {})[f] || null;
  const _stands = f => G.regions.some(r => r && !r.isSea && r.owner === f);
  const _lord = f => { const s = _sub(f); return !s ? 'free' : mine(s.liege) ? 'you' : s.liege; };
  const _moves = v => [].concat(v).filter(x => _stands(x.who) && _lord(x.who) !== x.to && (x.to === 'you' || x.to === 'free' || _stands(x.to)));
  II.events.addFx('sway', {
    rows: v => _moves(v).map(x => ({ type: 'stat', params: { group: 'Abroad', glyph: 'signum', name: _name(x.who),
      value: x.to === 'you' ? 'your client' : x.to === 'free' ? 'free of ' + (_lord(x.who) === 'you' ? 'you' : _name(_lord(x.who))) : 'lost to ' + _name(x.to),
      tone: x.to === 'you' || (x.to === 'free' && _lord(x.who) !== 'you') ? 'good' : 'bad' } })),
    bar: v => (_moves(v).length ? '' : 'they have a lord already'),
    apply: v => _moves(v).forEach(x => {
      if (_sub(x.who)) diploReleaseSubject(x.who);
      if (x.to !== 'free') diploMakeClient(x.who, x.to === 'you' ? II.utils.playerKey() : x.to);
    }),
  });
  const _bonds = v => [].concat(v).filter(x => _lord(x.who) === 'you');
  II.events.addFx('bond', {
    rows: v => _bonds(v).map(x => ({ type: 'stat', params: { group: 'Abroad', glyph: 'signum', name: _name(x.who) + ', loyalty', value: (x.n > 0 ? '+' : '−') + Math.abs(x.n), tone: x.n > 0 ? 'good' : 'bad' } })),
    apply: v => _bonds(v).forEach(x => { const s = _sub(x.who); s.loyalty = Math.max(0, Math.min(100, (s.loyalty != null ? s.loyalty : 50) + x.n)); }),
  });

  // ── raid: an enemy's men ──
  function _raided(v) {
    const home = playerHomeProvinceKey(), foe = a => a && a.faction && !mine(a.faction) && !(typeof isNavalArmy === 'function' && isNavalArmy(a)) && R(a.locationId);
    const L = Object.values(G.armies || {}).filter(foe);
    return v.of ? L.filter(a => a.faction === v.of).sort((x, y) => countArmyUnitStacks(y) - countArmyUnitStacks(x)).slice(0, 1)
      : L.filter(a => diploAtWar(II.utils.playerKey(), a.faction) && R(a.locationId).province === home);
  }
  II.events.addFx('raid', {
    rows: v => _raided(v).map(a => ({ type: 'stat', params: { group: 'The enemy', glyph: 'gladii', name: _armyWord(a), value: '−' + v.pct + '% men', tone: 'good' } })),
    bar: v => (_raided(v).length ? '' : 'no enemy army there'),
    apply: v => _raided(v).forEach(a => {
      (a.units || []).forEach(u => { const full = II.armies.unitFullFigures(u), have = Number.isFinite(Number(u.figureCount)) ? Number(u.figureCount) : full; u.figureCount = Math.max(1, Math.round(have * (1 - v.pct / 100))); });
      rebuildLegacyShadowsFromUnits(a);
    }),
  });

  // ── guest: a named man in your service ──
  II.events.addFx('guest', {
    rows: v => { const at = factionCapitalRegion(II.utils.playerKey()); return at ? [{ type: 'general_gain', params: { name: v.name, value: 'level ' + v.level, where: at.name } }] : []; },
    bar: () => { const at = factionCapitalRegion(II.utils.playerKey()); return at && mine(at.owner) ? '' : 'your capital is lost'; },
    apply: v => {
      const at = factionCapitalRegion(II.utils.playerKey());
      Object.values(G.generals || {}).filter(g => g.name === v.name && g.faction).forEach(g => { if (G.armies[g.armyId]) G.armies[g.armyId].generalId = null; delete G.generals[g.id]; });
      const gen = createNamedGeneralAtRegion(v.name, at.id, null);
      gen.level = 1; gen.xp = 0;
      G.generals[gen.id] = gen;
      while ((gen.level || 1) < v.level) { const was = gen.level; actions.giveGeneralXp(gen, generalXpToNext(gen.level)); if (gen.level === was) break; }
      log(v.name + ' takes your service in ' + at.name + '.', 'ev');
    },
  });

  /** A band not beaten in time goes home (events-charges.js, its goal failed). */
  function disband(armyId) {
    const h = armyId && G.armies[armyId];
    if (!h || !h.histBand) return;
    if (h.generalId && G.generals[h.generalId]) delete G.generals[h.generalId];
    delete G.armies[armyId];
  }

  II.history = { disband };
})();

;
// js/events-beats.js
// ─────────────────────────────────────────────────────────────────────────────
// events-beats.js — the historical moments (docs/features/Implemented/events-v2.md §11.4, E6e): two for each people but Rome
// (which has its opening, opening.js), each one people's own record in data-events.js with `beat` (its condition),
// `power` (the power it is about: its {neighbour}, whom opinion and claims reach) and weight 0. Once a campaign, never
// on a date: each turn's end, on the promised follow-ups' rank (endturn.js, after followUps.tick), the first of yours
// whose condition holds comes, when the turn's story slot is free; one a turn. A beat's conditions:
//   border fid (its town touches yours) · alive fid · war fid (at war with you) · warElsewhere fid (at war with another
//   great power, in a war begun since the campaign opened) · strong { of, towns } · holds townId · heldBy { town, by } (that
//   people holds it, no one's subject) · heldFor { town,
//   turns } · holdsProvince key · foeInHome (an army of a power at war with you stands in your home province) ·
//   lostLately n (a town of yours taken in the last n turns) · lostToPeace n (that, by a great power you are now at
//   peace with) · warWithHolderOf [province…] (at war with a power that holds a town there) · goldMin n · hunger n (the
//   Famine's meter at n or more) · losingWar fid (in a war still fought, not against you, its foes have taken three towns of its). A condition asks for a change, never a state the game opens in (§11.13).
//   218's (data-events-218.js): any [{…}, …] · not {…} · atPeace fid | [fids] (they still stand, not at war with you) ·
//   atWar [a, b] (with each other) · near townId (yours, or it touches your land) · ownedBy { town, by } (subject or free) ·
//   subjectOf { who, of } ('you' or a power) · armyInProvince [keys] (one of yours) · foeIn [keys] (an enemy's) · holderIn { by, in }
//   (one of these powers holds a town there) · weak { of, towns } (that many or fewer) · trade (a pact of yours) · envoy (posted at a
//   great power's court) · leads { name, of } (that people has this general) · noBuilding { in, id } (your richest town there)
// and its record's `when` as any event's. Its `power` a faction id, or 'taker' (whoever took your town last).
// G.beats: { done: [ids], lost: turn, taker, taken: { town: turn }, old: { fid: [the foes it was at war with as the
// campaign opened, until it makes peace with each] } } — additive. II.beats.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const pk = () => II.utils.playerKey();
  const mine = k => II.utils.isPlayerKey(k);
  const _turn = () => (G && G.turn) || 1;
  function _S() {
    if (!G.beats || typeof G.beats !== 'object') G.beats = {};
    if (!Array.isArray(G.beats.done)) G.beats.done = [];
    return G.beats;
  }
  const _land = () => G.regions.filter(r => r && !r.isSea);
  const _holds = f => _land().some(r => r.owner === f);
  const _atWar = (a, b) => typeof diploAtWar === 'function' && diploAtWar(a, b);
  const _naval = a => typeof isNavalArmy === 'function' && isNavalArmy(a);

  /** Each condition: true when it holds now. */
  const COND = {
    border:        f => _land().some(r => mine(r.owner) && adj(r.id).some(id => { const n = R(id); return n && !n.isSea && n.owner === f; })),
    alive:         f => _holds(f),
    war:           f => _atWar(pk(), f),
    // (a war against another great power — a conquest of a small neighbour doesn't count, §4 33 — and not one it was
    // already fighting as the campaign opened, §11.13)
    warElsewhere:  f => { const old = (_S().old || {})[f]; return !!old && _holds(f) && II.utils.aiGreatPowerKeys().some(o => o !== f && !mine(o) && _holds(o) && _atWar(f, o) && old.indexOf(o) < 0); },
    strong:        v => _land().filter(r => r.owner === v.of).length >= (v.towns || 1),
    holds:         id => { const r = R(id); return !!r && mine(r.owner); },
    lacks:         id => !COND.holds(id),
    heldBy:        v => (R(v.town) || {}).owner === v.by && !((G.diplomacy && G.diplomacy.subjects) || {})[v.by],
    // an army of yours standing in that town (Carthage's winter at Capua)
    armyIn:        id => Object.values(G.armies || {}).some(a => a && (!a.faction || mine(a.faction)) && !_naval(a) && String(a.locationId) === String(id)),
    // (`taken`: only a town taken since the campaign opened)
    heldFor:       v => COND.holds(v.town) && (!v.taken || !!(_S().taken || {})[v.town]) && _turn() - (((_S().taken || {})[v.town]) || 1) >= v.turns,
    holdsProvince: L => [].concat(L).every(p => _land().some(r => r.province === p && mine(r.owner))),
    foeInHome:     () => {
      const home = playerHomeProvinceKey();
      return Object.values(G.armies || {}).some(a => a && a.faction && !mine(a.faction) && !_naval(a) && _atWar(pk(), a.faction)
        && R(a.locationId) && R(a.locationId).province === home);
    },
    lostLately:    n => typeof _S().lost === 'number' && _turn() - _S().lost <= n,
    lostToPeace:   n => COND.lostLately(n) && !!_S().taker && II.utils.aiGreatPowerKeys().indexOf(_S().taker) >= 0 && !_atWar(pk(), _S().taker),
    warWithHolderOf: L => [].concat(L).some(p => _land().some(r => r.province === p && r.owner && !mine(r.owner) && _atWar(pk(), r.owner))),
    goldMin:       n => (G.gold || 0) >= n,
    any:           L => L.some(b => !failsAll(b)),
    not:           b => !!failsAll(b),
    atPeace:       L => [].concat(L).every(f => _holds(f) && !_atWar(pk(), f)),
    atWar:         v => _holds(v[0]) && _holds(v[1]) && _atWar(v[0], v[1]),
    near:          id => COND.holds(id) || adj(id).some(n => { const r = R(n); return !!r && !r.isSea && mine(r.owner); }),
    ownedBy:       v => (R(v.town) || {}).owner === v.by,
    subjectOf:     v => { const s = ((G.diplomacy && G.diplomacy.subjects) || {})[v.who]; return !!s && (v.of === 'you' ? mine(s.liege) : s.liege === v.of); },
    armyInProvince: L => Object.values(G.armies || {}).some(a => a && (!a.faction || mine(a.faction)) && !_naval(a) && L.indexOf((R(a.locationId) || {}).province) >= 0),
    foeIn:         L => Object.values(G.armies || {}).some(a => a && a.faction && !mine(a.faction) && !_naval(a) && _atWar(pk(), a.faction)
      && L.indexOf((R(a.locationId) || {}).province) >= 0),
    holderIn:      v => _land().some(r => v.in.indexOf(r.province) >= 0 && v.by.indexOf(r.owner) >= 0),
    weak:          v => _land().filter(r => r.owner === v.of).length <= v.towns,
    trade:         () => Object.values((G.diplomacy && G.diplomacy.factions) || {}).some(f => f && f.trade),
    envoy:         () => Object.values((G.diplomacy && G.diplomacy.envoys) || {}).some(e => e && II.utils.aiGreatPowerKeys().indexOf(e.postedTo) >= 0),
    leads:         v => Object.values(G.generals || {}).some(g => g && g.name === v.name && (mine(v.of) ? !g.faction : g.faction === v.of)),
    noBuilding:    v => { const r = _land().filter(x => x.province === v.in && mine(x.owner)).sort((x, y) => (y.income || 0) - (x.income || 0))[0]; return !!r && !II.province.workingBuildings(r)[v.id]; },
    hunger:        n => !!(G.crises && G.crises.m && (G.crises.m.famine || 0) >= n),
    // a war it is losing against others: one still fought (an ended war's record goes), not against you, in which its
    // foes have taken three towns of its (one is any war's first turn: the AI's Syrian War takes one on turn 2)
    // a point a council's story has passed (politics.storyHolds: 'pyrrhus_dead', Macedon's Eagle of Epirus)
    story:         name => !(window.politics && politics.storyHolds) || politics.storyHolds(name),
    losingWar:     f => Object.values((G.diplomacy && G.diplomacy.wars) || {}).some(w => {
      const A = [w.a.leader].concat(w.a.members || []), B = [w.b.leader].concat(w.b.members || []);
      const foes = A.indexOf(f) >= 0 ? B : B.indexOf(f) >= 0 ? A : null;
      if (!foes || foes.some(mine)) return false;
      return (foes === B ? w.b.towns : w.a.towns) >= 3;
    }),
  };
  /** Each great power's wars as the campaign opened, each kept until it makes peace with that foe: a war in this list
   *  is not a new one (warElsewhere). Noted at the first turn's end. */
  function _oldWars() {
    const S = _S(), P = II.utils.aiGreatPowerKeys().filter(_holds);
    if (!S.old) { S.old = {}; P.forEach(f => { S.old[f] = P.filter(o => o !== f && _atWar(f, o)); }); }
    else Object.keys(S.old).forEach(f => { S.old[f] = S.old[f].filter(o => _atWar(f, o)); });
  }
  /** The first condition of a beat that doesn't hold ('' when all do). */
  function fails(rec) {
    const b = rec.beat || {};
    const k = Object.keys(b).find(x => !(COND[x] ? COND[x](b[x]) : false));
    if (k) return k;
    return II.events.fails(II.events.as(rec, II.utils.playerKey()).when) || '';   // (the people's own: X7)
  }

  const _mineBeats = () => II.events.pool.filter(r => r && r.beat && !r.of && II.events.forPeople(r, pk()));
  /** The first of these conditions that doesn't hold ('' when all do): a follow-up's `still`. */
  const failsAll = b => Object.keys(b || {}).find(x => !(COND[x] ? COND[x](b[x]) : false)) || '';
  // its power: the one named, or 'taker' — whoever took your town last (the Barcids' oath)
  const _power = rec => (rec.power === 'taker' ? _S().taker || null : rec.power);
  const _args = rec => { const p = _power(rec); return { id: rec.id, n: p && _holds(p) ? p : null }; };

  /** The turn's end: the first of your beats not yet come whose condition holds, when the story slot is free. */
  function tick() {
    if (typeof G === 'undefined' || !G || G.phase === 'title') return;
    _oldWars();
    if (G.eventFiredThisTurn) return;
    const S = _S();
    for (const rec of _mineBeats()) {
      if (S.done.indexOf(rec.id) >= 0 || fails(rec)) continue;
      if (!II.events.stands(rec, _args(rec))) continue;
      if (II.events.fireWith(rec, _args(rec), { key: 'beat:' + rec.id }) !== false) { S.done.push(rec.id); return; }
    }
  }

  /** A town of yours taken, and by whom (romanization.js, the capture funnel). */
  // (the last loss's taker, a great power — or none when a tribe or a rising took it: a moment of a great power's taking,
  // Carthage's Barcid oath, fires only on a fresh one, never against one long ago — the user, 2026-12-14; C34, C55)
  function noteLoss(by) { if (typeof G !== 'undefined' && G) { _S().lost = _turn(); _S().taker = by && II.utils.aiDoctrineFor(by) ? by : null; } }
  /** A town you took, and when (the capture funnel): how long you have held it (heldFor). */
  function noteTaken(id) { if (typeof G !== 'undefined' && G) { const S = _S(); (S.taken = S.taken || {})[id] = _turn(); } }

  /** The debug panel's: each of your beats, done or why not yet. */
  const info = () => _mineBeats().map(r => ({ id: r.id, title: (r.base || {}).title || r.id, done: _S().done.indexOf(r.id) >= 0, waits: fails(r) }));
  /** Bring one now, past its condition (the debug panel). */
  function fireNow(id) { const rec = II.events.get(id); return !!rec && II.events.fireWith(rec, _args(rec), { key: 'beat:' + id }) !== false; }

  II.beats = { tick, noteLoss, noteTaken, fails, failsAll, info, fireNow, COND };
})();

;
// js/events-story.js
// ─────────────────────────────────────────────────────────────────────────────
// events-story.js — the Events panel's Story tab (docs/features/Implemented/events-story.md; mock-up docs/mockups/events-story/):
// the council's story (politicsArcs.story: the Scipios, the house of Barca, the Eagle of Epirus …) told as a story.
// On top the story's banner across the panel (its own title banner once painted, STORY_LOOKS, else the latest
// chapter's picture), its name and seal on it. Under it, left, the road: each chapter so far in order (the journal's
// entries under the story's eyebrow: picture, title, turn, what you chose; a row opens the card as it was), then now,
// then the chapters still sealed, a stone each. Right, the page: what stands in one line, the man and the facts as
// tiles; what the next step takes, each condition on its own line (a bar to its mark, a ring that fills; a bloc's
// with the way to the council), the story's button across its foot. Once it ends: how it ended, what stays for good.
// Built into events-journal.js's panel; the button is politics-ui.js's (politicsUi.storyAct). II.eventStory.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const esc = s => escapeHtml(String(s == null ? '' : s));
  const ico = g => '<span class="roman-ico roman-ico--' + g + '" aria-hidden="true"></span>';
  const pk = () => II.utils.playerKey();
  const look = () => (typeof STORY_LOOKS !== 'undefined' && STORY_LOOKS[pk()]) || { seal: window.politics ? politics.glyph() : 'volumen', eyebrow: '', banner: '', name: 'left' };
  const data = () => (window.politicsArcs && politicsArcs.story ? politicsArcs.story() : null);

  /** The story's chapters: the journal's entries under its eyebrow, oldest first, with their place in the journal. */
  const chapters = () => {
    const eb = look().eyebrow;
    return eb && II.eventJournal ? II.eventJournal.entries().map((e, i) => [e, i]).filter(([e]) => e.eyebrow === eb) : [];
  };
  /** A choice of the story's is waiting (its button can be pressed): the Events button's gold dot, the tab's. */
  function ready() {
    const d = data();
    return !!(d && d.button && !d.button.disabled);
  }

  // ── the road ──
  function road(L, d, told) {
    const row = ([e, i], n) => {
      const pic = e.art && II.events.art(e.art) ? '<img class="sty-ch__pic" alt="" src="' + esc(II.events.artSrc(e.art)) + '">'
        : '<span class="sty-ch__pic sty-ch__pic--none">' + ico(look().seal) + '</span>';
      const took = e.choices.length && e.choices[e.took] ? e.choices[e.took].label : '';
      return '<li><button type="button" class="sty-ch" data-i="' + i + '"><span class="sty-n">' + (n + 1) + '</span>' + pic
        + '<span class="sty-ch__t"><b>' + esc(e.title) + '</b><small>Turn ' + e.turn + (took ? ' · ' + esc(took) : '') + '</small></span></button></li>';
    };
    const now = told ? '' : '<li class="sty-road__now"><span class="sty-n">' + ico('hora') + '</span><span>Now · turn ' + ((G && G.turn) || 1) + '</span></li>';
    const sealed = told ? '' : Array.from({ length: Math.max(0, d.later || 0) }, () => '<li class="sty-road__sealed"><span class="sty-n" aria-label="not yet known">?</span></li>').join('');
    return '<ol class="sty-road">' + L.map(row).join('') + now + sealed + '</ol>';
  }

  // ── the page ──
  /** A row naming a man (the story's, or one of yours): his portrait. */
  // (the whole name before the first, yours before another power's: Pontus's heir Ariobarzanes, not Cappadocia's, C66)
  const manNamed = label => {
    const all = Object.values(G.generals || {}).filter(g => g && g.name), mine = g => !g.faction || II.utils.isPlayerKey(g.faction);
    const whole = g => g.name === label, first = g => g.name.split(' ')[0] === label;
    return all.find(g => whole(g) && mine(g)) || all.find(whole) || all.find(g => first(g) && mine(g)) || all.find(first) || null;
  };
  /** What stands: the man first, then each fact a tile, its name small and its state large; a danger in red. */
  function facts(d) {
    // (each man once: a row about the story's man, "Pyrrhus · in the field", goes into his own tile)
    const tiles = [], men = {}, bust = politicsUi._h.bust;
    const manTile = (m, value, warn) => {
      const more = String(value || '').replace(/^level \d+( · )?/i, '');
      return '<div class="sty-fact sty-fact--man' + (warn ? ' is-warn' : '') + '">' + bust(m, 'sty-bust')
        + '<span><small>' + esc(m.faction ? (FACTION_DATA[m.faction] || {}).name || '' : 'Level ' + (m.level || 1)) + '</small><b>' + esc(m.name) + '</b>' + (more ? '<em>' + esc(more) + '</em>' : '') + '</span></div>';
    };
    const g = d.gen && G.generals[d.gen];
    if (g) men[g.id] = tiles.push({ man: g, value: '', warn: false }) - 1;
    (d.rows || []).forEach(([label, value, warn]) => {
      const m = manNamed(label);
      if (m && men[m.id] != null) { const t = tiles[men[m.id]]; t.value = value; t.warn = t.warn || warn; return; }
      if (m) { men[m.id] = tiles.push({ man: m, value, warn }) - 1; return; }
      tiles.push({ label, value, warn });
    });
    return tiles.length ? '<div class="sty-facts">' + tiles.map(t => t.man ? manTile(t.man, t.value, t.warn)
      : '<div class="sty-fact' + (t.warn ? ' is-warn' : '') + '"><small>' + esc(t.label) + '</small><b>' + esc(t.value) + '</b></div>').join('') + '</div>' : '';
  }
  /** A bloc a condition hangs on (its label opens with the bloc's name). */
  const blocOf = label => Object.values(politics.factionTable()).find(f => label.indexOf(f.label) === 0 || label.indexOf('or ' + f.label) === 0) || null;
  /** What the next step takes: each condition on its own line — a bar to its mark (met: green), or a ring that fills. */
  function goals(n) {
    const bars = (n.needs || []).map(x => {
      const met = x.below ? x.v <= x.at : x.v >= x.at, of = x.of || 100;
      return '<div class="sty-goal sty-goal--bar' + (met ? ' is-met' : '') + '"><span class="sty-goal__i">' + ico(x.glyph || 'signum') + '</span>'
        + '<span class="sty-goal__t">' + esc(x.label) + (blocOf(x.label) ? '<button type="button" class="sty-council" data-story="council">Council ›</button>' : '') + '</span>'
        + '<b class="sty-goal__v">' + x.v + '<small> / ' + (x.below ? '≤' : '') + x.at + '</small></b>'
        + '<span class="sty-bar" style="--w:' + Math.max(0, Math.min(100, Math.round(100 * x.v / of))) + '%;--at:' + Math.round(100 * x.at / of) + '%"></span></div>';
    });
    const rings = (n.checks || []).map(([label, ok]) => '<div class="sty-goal' + (ok ? ' is-met' : '') + '"><span class="sty-ring">' + (ok ? '✓' : '') + '</span><span class="sty-goal__t">' + esc(label) + '</span></div>');
    return bars.concat(rings).join('');
  }

  /** The tab's content (null story: one line, large, so the tab stays and the player knows a story can come). */
  function pane() {
    const d = data();
    if (!d) return '<div class="ejc-calm">No story yet</div>';
    const L = chapters(), told = !d.next && !d.button && !(d.later > 0) && L.length > 0;
    const P = politicsUi.storyParts(d), LK = look();
    const own = LK.banner && II.events.art(LK.banner + '-' + pk()) ? LK.banner + '-' + pk() : '', lastArt = L.slice().reverse().find(([e]) => e.art && II.events.art(e.art));
    const src = own ? II.events.artSrc(own) : lastArt ? II.events.artSrc(lastArt[0].art) : '';
    const sub = told ? 'The story is told' : L.length ? 'Chapter ' + L.length : 'Not yet begun';
    // the name in the corner the story's own banner keeps quiet; on a chapter's picture, lower left
    const hero = '<header class="sty-hero' + (src ? '' : ' sty-hero--bare') + (own ? ' sty-hero--own' + (LK.name === 'right' ? ' sty-hero--right' : '') : '') + '">'
      + (src ? '<img class="sty-hero__pic" alt="" src="' + esc(src) + '">' : '')
      + '<div class="sty-hero__cap"><span class="sty-hero__seal">' + ico(LK.seal) + '</span><span class="sty-hero__name">' + esc(d.title) + '</span>' + P.help
      + '<span class="sty-hero__sub">' + esc(sub) + '</span></div></header>';
    const now = '<section class="sty-now"><div class="sty-k">' + (told ? 'How it ended' : 'Now') + '</div>'
      + (d.body ? '<p class="sty-said">' + esc(d.body) + '</p>' : '') + facts(d)
      + (P.fx ? '<div class="sty-lasts"><div class="sty-k sty-k--sub">' + (told ? 'For good' : 'In force') + '</div>' + P.fx + '</div>' : '') + '</section>';
    const next = d.next || d.button ? '<section class="sty-next"><div class="sty-k">Next</div>' + (d.next ? '<div class="sty-goals">' + goals(d.next) + '</div>' : '') + P.btn + '</section>' : '';
    return '<div class="sty' + (told ? ' sty--told' : '') + '">' + hero + '<div class="sty-body"><div class="sty-left">' + road(L, d, told) + '</div>'
      + '<div class="sty-page">' + now + next + '</div></div></div>';
  }

  /** A click in the tab that isn't a chapter (events-journal.js opens those): the council, the story's button. */
  function click(el) {
    if (el.dataset.story === 'council') {
      if (II.eventJournal) II.eventJournal.close();
      politicsUi.openPoliticsModal();
      return true;
    }
    if (el.dataset.pol === 'sig' && !el.disabled) { politicsUi.storyAct(el); return true; }
    return false;
  }

  /** A short window's steps (css/events-story.css), taken before the card zooms: the picture lower, then gone (the
   *  name stays on a band); the chapters' pictures gone; the facts closer; the page's words a size down; the road's
   *  rows on one line; what stands and what comes next side by side. */
  const STEPS = ['sty-fit1', 'sty-fit2', 'sty-fit3', 'sty-fit4', 'sty-fit5', 'sty-fit6', 'sty-fit7'];

  II.eventStory = { pane, ready, click, STEPS };
})();

;
// js/events-journal.js
// ─────────────────────────────────────────────────────────────────────────────
// events-journal.js — the Events button's panel (docs/features/Implemented/events-v2.md §7.3, §7.8). Three tabs: Story
// (the council's story, events-story.js; docs/features/Implemented/events-story.md), Crisis (docs/features/Implemented/crisis-panel.md:
// II.crises.board: none, the meters building, or the one open) and Journal —
// this campaign's story pop-ups, newest first, and beside them what is to do (II.charges.running) over what lasts
// (politicsArcs.running). The tallest tab sets the panel's height. An entry is
// kept when its pop-up is answered (decisions.js; story pop-ups only, not the notices), as plain data —
// its words, picture, city and man by name, its answers with their rows and which you took — the last 60
// in G.journal. A row opens the card as it was, read-only (showEventPopup's `past`). Full rows when they
// fit, else pages of them; a short window's rows go to one line first. Built here: the entry points carry
// no markup for it. Loads after events-followups.js. II.eventJournal.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const KEEP = 60;
  const _list = () => (Array.isArray(G.journal) ? G.journal : (G.journal = []));
  const _plain = spec => JSON.parse(JSON.stringify(II.fx.list(spec)));
  const esc = s => escapeHtml(String(s == null ? '' : s));
  const ico = (g, cls) => '<span class="roman-ico roman-ico--' + g + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
  const seasonOf = t => SEASONS[(t - 1) % 4];
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  let _page = 1;

  /** An answered story pop-up (decisions.js): `took`, the answer's place (null for a notice); `lapsed`,
   *  it was seen and then could no longer stand. */
  function add(spec, took, lapsed) {
    if (!spec || typeof G === 'undefined' || !G) return;
    const L = _list();
    L.push({
      turn: G.turn || 1, title: spec.title || '', short: spec.short || '', latin: spec.latin || '', eyebrow: spec.eyebrow || '',
      body: spec.body || '', type: spec.type || '', theme: spec.theme || '', glyph: spec.glyph || '',
      kind: II.eventKinds.of(spec), fid: spec.fid || null, accent: spec.accent || null, art: spec.art || null, who: spec.who || null, after: spec.after || null,
      tags: (spec.rows || []).slice(0, 2).map(r => [r.label || '', r.sub || '']),
      fx: spec.choices && spec.choices.length ? null : _plain(spec.effects),
      hold: spec.hold ? _plain(spec.hold) : null,   // what held while it was up (the empty treasury's strain)
      choices: (spec.choices || []).map(c => ({ label: c.label || '', cost: c.cost || 0, type: c.type || '', preview: c.preview || '', rows: _plain(c.effects),
        // an answer that took on a goal (or put a matter to a vote): its clock and its two endings, as the card
        // promised them, under their own words when they have them (Carried, Refused)
        promise: c.promise ? { turns: c.promise.turns || 0, goal: c.promise.goal || '', k1: c.promise.k1, k2: c.promise.k2,
          done: _plain(c.promise.done), fail: _plain(c.promise.fail) } : null })),
      took: took == null ? null : took, lapsed: !!lapsed,
    });
    if (L.length > KEEP) L.splice(0, L.length - KEEP);
  }

  // ── The panel ──
  const _root = () => document.getElementById('events-journal');
  const isOpen = () => !!(_root() && _root().classList.contains('ii-modal--open'));
  function _make() {
    const m = document.createElement('div');
    m.id = 'events-journal';
    m.className = 'ii-modal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-labelledby', 'ej-title');
    m.innerHTML = '<div class="ii-modal__card ii-modal__card--fit"><div class="ii-modal__head">'
      + '<span id="ej-title" class="ii-modal__title">' + ico('rota', 'ii-modal__glyph') + 'Events</span>'
      + '<div class="ii-tabs" role="tablist"><button type="button" role="tab" class="btn ii-tabs__tab" data-tab="story">Story</button>'
      + '<button type="button" role="tab" class="btn ii-tabs__tab" data-tab="crisis">Crisis</button>'
      + '<button type="button" role="tab" class="btn ii-tabs__tab" data-tab="journal">Journal</button></div>'
      + '<button type="button" class="btn ii-modal__close">Close</button></div><div class="ii-modal__body"></div></div>';
    m.addEventListener('click', _click);
    document.body.appendChild(m);
    return m;
  }

  /** To do (events-v2.md §8.11): the goals taken on, fewest turns first — the answer's words, what is left and the
   *  card it came from, the turns left. A row opens that card as it was, its answer marked; one with no card
   *  (a battle's, the streets') has nothing to open. */
  function _todo() {
    // a crisis's way out lives in its band (each fact once)
    const run = II.charges ? II.charges.running().filter(c => c.id.indexOf('way_') !== 0).sort((a, b) => a.left - b.left) : [];
    if (!run.length) return '<div class="ej-k">To do</div><p class="ej-empty">Nothing to do.</p>';
    const L = _list();
    return '<div class="ej-k">To do</div>' + run.map(c => {
      let i = c.card ? L.length - 1 : -1;
      while (i >= 0 && !(L[i].turn === c.turn && L[i].title === c.from)) i--;
      const tag = i >= 0 ? 'button' : 'div', sub = [c.what, c.card ? c.from : ''].filter(Boolean).join(' · ');
      return '<' + tag + (i >= 0 ? ' type="button" data-i="' + i + '"' : '') + ' class="ej-item ej-item--todo"' + (c.tip ? ' title="' + esc(c.tip) + '"' : '') + '>' + ico('hora')
        + '<span class="ej-item__t"><b>' + esc(c.label) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>'
        + '<b class="ej-item__n">' + c.left + (c.left === 1 ? ' turn' : ' turns') + '</b></' + tag + '>';
    }).join('');
  }

  /** What lasts: the timed bundles, fewest turns first; a row opens the card it came from. */
  function _lasting() {
    const run = window.politicsArcs && politicsArcs.running ? politicsArcs.running() : [];
    if (!run.length) return '<div class="ej-k">Lasting</div><p class="ej-empty">Nothing running.</p>';
    const L = _list();
    return '<div class="ej-k">Lasting</div>' + run.map(b => {
      let i = L.length - 1;
      while (i >= 0 && (L[i].short || L[i].title) !== b.src) i--;
      const tag = i >= 0 ? 'button' : 'div';
      return '<' + tag + (i >= 0 ? ' type="button" data-i="' + i + '"' : '') + ' class="ej-item">' + ico('hora')
        + '<span class="ej-item__t"><b>' + esc(cap(b.label)) + '</b>' + (b.src ? '<small>' + esc(b.src) + '</small>' : '') + '</span>'
        + '<b class="ej-item__n">' + b.left + (b.left === 1 ? ' turn' : ' turns') + '</b></' + tag + '>';
    }).join('');
  }

  function _fx(rows) {
    const el = document.createElement('span');
    el.className = 'fx-rows';
    II.fx.render(rows || [], el);
    return el.outerHTML;
  }

  // ── The Crisis tab (II.crises.board; docs/features/Implemented/crisis-panel.md) ──
  // Top to bottom it answers: what it is (the stage's picture, its name), how it ends (the meter under 40, or your way
  // out), how it goes (the stage it is in, the next, the end — each with what it does), what moves it this turn, and
  // what you can do (each with what it would change; a link where it can take you). Meters building: a card each.
  // None: one line, large (the tab stays, so the player knows a crisis can come). A short window takes the steps in
  // turn until the panel fits: the picture smaller, then gone, then everything closer.
  const STEPS = ['ejc-fit1', 'ejc-fit2', 'ejc-fit3', 'ejc-fit4', 'ejc-fit5', 'ejc-fit6', 'ejc-fit7'];
  const _sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
  const _upDown = n => (n > 0 ? 'is-up' : n < 0 ? 'is-down' : '');
  const _turns = n => n + (n === 1 ? ' turn' : ' turns');
  const _q = () => II.help.mark('A crisis builds on its meter. At 100 it begins; four turns on, still over 40, it grows worse; four more and it ends badly. '
    + 'Under 40, or its way out done, it ends.', 'How a crisis works');
  let _goes = {}, _cycle = {}, _cycleTurn = 0;

  /** A row about a town says which: "Gergovia rises against you", "Resistance in Thebes". */
  const _town = rows => (rows || []).map(r => {
    const g = r && r.type === 'stat' && r.params && r.params.group;
    if (!g || ['Realm', 'Army', 'Council', 'Abroad'].indexOf(g) >= 0) return r;
    return { type: r.type, params: Object.assign({}, r.params, { name: /^Rises against you/.test(r.params.name) ? g + ' rises against you' : r.params.name + ' in ' + g }) };
  });
  /** The bar, 0 to 100: the part under 40 (where it ends) shaded, or a building meter's 100 marked; now, and next
   *  turn drawn on it — a rise lighter, a fall struck through. */
  function _bar(C, begins) {
    const lo = Math.min(C.meter, C.next), hi = Math.max(C.meter, C.next);
    return '<div class="ejc-bar' + (begins ? ' ejc-bar--begins' : '') + '" style="--lo:' + lo + '%;--hi:' + hi + '%"><i class="ejc-bar__now"></i><i class="ejc-bar__next ' + _upDown(C.delta) + '"></i></div>';
  }
  /** What moves it this turn: what raises it, what lowers it; where time ends a row, when. */
  function _ledger(C) {
    const row = r => '<div class="ejc-row"><span>' + esc(r.label) + (r.own ? '<small>your people’s own</small>' : '') + (r.when ? '<small>' + esc(r.when) + '</small>' : '')
      + '</span><b class="' + _upDown(r.n) + '">' + _sgn(r.n) + '</b></div>';
    const list = (k, L) => '<div class="ejc-list"><div class="ejc-sub">' + k + '</div>' + (L.length ? L.map(row).join('') : '<div class="ejc-none">Nothing</div>') + '</div>';
    return '<div class="ejc-k">What moves it <b class="' + _upDown(C.delta) + '">' + _sgn(C.delta) + ' a turn</b></div><div class="ejc-ledger">'
      + list('Raises it', C.rows.filter(r => r.n > 0).sort((x, y) => y.n - x.n)) + list('Lowers it', C.rows.filter(r => r.n < 0).sort((x, y) => x.n - y.n)) + '</div>';
  }
  /** What you can do: each with what it would change next turn; a link where it can take you. */
  function _acts(C) {
    return '<div class="ejc-k">What you can do</div><div class="ejc-acts">' + (C.actions.length ? C.actions.map(a => {
      const key = C.id + ':' + a.key, tag = a.go ? 'button' : 'div';
      if (a.go) _goes[key] = a.go;
      return '<' + tag + (a.go ? ' type="button" data-go="' + esc(key) + '"' : '') + ' class="ejc-act"><span>' + esc(a.label) + '</span><b>' + _sgn(a.n) + ' a turn</b><i>' + (a.go ? '›' : '') + '</i></' + tag + '>';
    }).join('') : '<div class="ejc-none">Nothing to do but wait</div>') + '</div>';
  }
  /** How it ends: the meter under 40, or your way out — side by side, "or" between. */
  function _ends(C) {
    const w = C.way, more = w && w.what && w.what !== w.words && !/more turns?$/.test(w.words);
    return '<div class="ejc-k">How it ends</div><div class="ejc-ends">'
      + '<div class="ejc-exit"><div class="ejc-exit__t">' + ico(C.glyph) + '<span>' + esc(C.names.meter) + ' under ' + II.crises.LINE + '</span></div>'
      + '<div class="ejc-exit__s"><span><b>' + C.meter + '</b> now</span><span class="' + _upDown(C.delta) + '">' + C.next + ' next turn</span></div>' + _bar(C) + '</div>'
      + '<span class="ejc-or">or</span>'
      + (w ? '<div class="ejc-exit"><div class="ejc-exit__t">' + ico('hora') + '<span>' + esc(w.words) + '</span></div>'
          + '<div class="ejc-exit__s"><span>' + (more ? esc(w.what) : '') + '</span><span>' + _turns(w.left) + ' left</span></div>'
          + '<div class="ejc-exit__f">your way out: “' + esc(w.label) + '”</div></div>'
        : '<div class="ejc-exit ejc-exit--off"><div class="ejc-exit__t">' + ico('hora') + '<span>No way out taken</span></div></div>')
      + '</div>';
  }
  /** How it goes: three stations, an arrow between — the stage it is in (framed), the next, the end; each says when,
   *  what, and what it does. */
  function _path(C) {
    const st = s => {
      const when = s.past ? 'Before' : s.now ? 'Now · ' + _turns(s.left) + ' left' : 'In ' + _turns(s.in);
      const title = s.end ? 'The end' : 'Stage ' + (s === C.stations[0] ? 1 : 2) + ' · ' + s.title;
      return '<div class="ejc-st' + (s.now ? ' is-now' : '') + (s.past ? ' is-past' : '') + (s.end ? ' ejc-st--end' : '') + '"><div class="ejc-st__when">' + esc(when) + '</div>'
        + '<div class="ejc-st__t">' + esc(title) + '</div>' + (s.past ? '' : _fx(_town(s.rows))) + '</div>';
    };
    return '<div class="ejc-k">How it goes</div><div class="ejc-path">' + C.stations.map(st).join('<span class="ejc-arrow" aria-hidden="true"></span>') + '</div>';
  }
  const _pic = (src, cls) => (src ? '<img class="ejc-pic' + (cls ? ' ' + cls : '') + '" width="1224" height="326" alt="" src="' + esc(src) + '">' : '');
  const _title = (C, word) => '<div class="ejc-title">' + ico(C.glyph) + '<span class="ejc-name">' + esc(word) + '</span>' + _q() + '</div>';
  /** A meter building: its first picture dimmed (it hasn't begun), where it stands and when it begins, what its
   *  first stage would do, what moves it, what you can do. Alone, its lists and its actions side by side. */
  function _card(C, alone) {
    const eta = C.delta > 0 ? 'begins at 100, in about ' + _turns(Math.ceil((100 - C.meter) / C.delta)) : 'begins at 100 · ' + (C.delta < 0 ? 'falling' : 'holding');
    return '<section class="ejc-card' + (alone ? ' ejc-card--alone' : '') + '">' + _pic(C.art, 'ejc-pic--looms') + _title(C, C.names.looms)
      + '<div class="ejc-exit__s"><span><b>' + C.meter + '</b> ' + esc(C.names.meter) + ' · <span class="' + _upDown(C.delta) + '">' + C.next + ' next turn</span></span><span>' + esc(eta) + '</span></div>'
      + _bar(C, true)
      + (C.first.length ? '<div class="ejc-if"><span class="ejc-k">If it begins</span>' + _fx(_town(C.first)) + '</div>' : '')
      + '<div class="ejc-card__moves">' + _ledger(C) + '</div><div class="ejc-card__acts">' + _acts(C) + '</div></section>';
  }
  function _crisis(B) {
    _goes = {};
    if (B.state === 'none') return '<div class="ejc-calm">No crisis at the moment</div>';
    if (B.state === 'build') return '<div class="ejc-cards">' + B.meters.map(C => _card(C, B.meters.length === 1)).join('') + '</div>';
    const C = B.crisis;
    const waits = B.waits.map(x => '<div class="ejc-wait">' + ico(x.glyph) + esc(x.names.looms) + ' · ' + esc(x.names.meter) + ' ' + x.meter + ' · waits while the '
      + esc(C.names.name.toLowerCase()) + ' runs</div>').join('');
    return '<div class="ejc-open">'
      + '<div class="ejc-top' + (C.art ? '' : ' ejc-top--bare') + '">' + _pic(C.art) + '<div>' + _title(C, C.names.name) + waits + _ends(C) + '</div></div>'
      + _path(C)
      + '<div class="ejc-low"><div>' + _ledger(C) + '</div><div>' + _acts(C) + '</div></div></div>';
  }
  /** Where a link takes you; the Events panel steps aside. A second click (this turn) goes to the next town or army. */
  function _go(key) {
    const g = _goes[key];
    if (!g) return;
    const t = (G && G.turn) || 1;
    if (_cycleTurn !== t) { _cycle = {}; _cycleTurn = t; }
    const i = _cycle[key] = _cycle[key] == null ? 0 : _cycle[key] + 1;
    const pick = ids => ids[i % ids.length];
    close();
    if ((g.kind === 'town' || g.kind === 'build') && g.ids && g.ids.length) {
      const id = pick(g.ids);
      if (II.alerts && II.alerts.focus) II.alerts.focus(id);
      if (II.cityDock) II.cityDock.open(id, g.kind === 'build' ? 'buildings' : g.tab || null);
    } else if (g.kind === 'army' && g.ids && g.ids.length) {
      if (II.alerts && II.alerts.focusArmy) II.alerts.focusArmy(pick(g.ids));
    } else if (g.kind === 'politics') {
      if (window.politicsUi && typeof politicsUi.openPoliticsModal === 'function') politicsUi.openPoliticsModal();
    } else if (g.kind === 'war') {
      if (typeof openDiplomacy === 'function') openDiplomacy(g.foe);
    } else if (g.kind === 'tip') {
      if (II.topbar && II.topbar.showTip) II.topbar.showTip(g.stat);
    }
  }
  /** An entry's row: its kind's mark (events-kinds.js), its turn and season, its picture (or its seal's glyph), its title, your answer (a
   *  notice: what it did), its city or man. */
  function _row(e, i) {
    const art = e.art && II.events.art(e.art) ? '<img class="ej-row__art' + (II.events.artPainted(e.art) ? ' ej-row__art--painted' : '') + '" alt="" src="' + esc(II.events.artSrc(e.art)) + '">'
      : '<span class="ej-row__art ej-row__art--none">' + ico(II.events.glyph(e)) + '</span>';
    const c = e.lapsed ? '<span class="ej-row__c is-passed">The moment passed</span>'
      : e.choices.length ? '<span class="ej-row__c">' + esc(e.choices[e.took] ? e.choices[e.took].label : '') + '</span>' : _fx(e.fx);
    return '<button type="button" class="ej-row" data-i="' + i + '">' + II.eventKinds.mark(e) + '<span class="ej-row__t">T' + e.turn
      + '<span class="roman-season-icon" data-season="' + seasonOf(e.turn) + '" aria-hidden="true"></span></span>' + art
      + '<span class="ej-row__id"><b>' + esc(e.title) + '</b>' + c + '</span><span class="ej-row__at">' + esc(e.tags[0] ? e.tags[0][0] : '') + '</span></button>';
  }

  /** Full rows when they all fit; else pages of as many as the column holds. A short window, whose column
   *  holds fewer than 8 full rows a page, takes one-line rows before its pages. Never a scrollbar. */
  function _fitLog(col, order) {
    const list = col.querySelector('.ej-log'), foot = col.querySelector('.ej-foot');
    const L = _list(), rows = ids => ids.map(i => _row(L[i], i)).join('');
    list.innerHTML = rows(order);
    if (col.scrollHeight <= col.clientHeight) return;
    const full = list.firstElementChild.offsetHeight + 4;
    if ((col.clientHeight - list.offsetTop - 50 + 4) / full < 8) list.classList.add('ej-log--compact');
    if (col.scrollHeight <= col.clientHeight) return;
    foot.hidden = false;
    foot.innerHTML = '<button type="button" class="btn ej-page">‹ Newer</button><span>1 / 9</span><button type="button" class="btn ej-page">Older ›</button>';
    const rowH = list.firstElementChild.offsetHeight + 4;
    const avail = col.clientHeight - list.offsetTop - foot.offsetHeight - 10;
    const per = Math.max(1, Math.floor((avail + 4) / rowH)), pages = Math.ceil(order.length / per);
    const p = _page = Math.min(Math.max(1, _page), pages);
    list.innerHTML = rows(order.slice((p - 1) * per, p * per));
    foot.innerHTML = '<button type="button" class="btn ej-page" data-page="' + (p - 1) + '"' + (p === 1 ? ' disabled' : '') + '>‹ Newer</button>'
      + '<span>' + p + ' / ' + pages + '</span>'
      + '<button type="button" class="btn ej-page" data-page="' + (p + 1) + '"' + (p === pages ? ' disabled' : '') + '>Older ›</button>';
  }

  function draw() {
    const m = _root();
    if (!m || !isOpen()) return;
    const L = _list(), card = m.querySelector('.ii-modal__card'), body = m.querySelector('.ii-modal__body');
    m.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', String(t.getAttribute('data-tab') === _tab)));
    const st = m.querySelector('[data-tab="story"]');
    if (st) st.innerHTML = 'Story' + (II.eventStory && II.eventStory.ready() ? '<span class="pol-dot" aria-label="ready"></span>' : '');
    body.className = 'ii-modal__body';
    body.innerHTML = '<div class="ii-modal__pane sty-pane"' + (_tab === 'story' ? '' : ' hidden') + '>' + (II.eventStory ? II.eventStory.pane() : '') + '</div>'
      + '<div class="ii-modal__pane ejc"' + (_tab === 'crisis' ? '' : ' hidden') + '>' + _crisis(II.crises ? II.crises.board() : { state: 'none' }) + '</div>'
      + '<div class="ii-modal__pane ej-jpane"' + (_tab === 'journal' ? '' : ' hidden') + '><div class="ej-split"><div class="ej-main"><div class="ej-k">This campaign</div>'
      + (L.length ? '<div class="ej-log"></div>' : '<p class="ej-empty">Nothing yet.</p>') + '<div class="ej-foot" hidden></div></div>'
      + '<aside class="ej-side">' + _todo() + _lasting() + '</aside></div></div>';
    const fit = () => { if (II.panelFit) II.panelFit.fit(card, [body.querySelector('.ej-side'), body]); };
    fit();
    // a short window: steps until it fits, each on whichever of the Story and Crisis tabs stands taller (the tallest
    // sets the height), then the zoom
    const tall = p => { if (!p) return 0; const top = p.getBoundingClientRect().top; return Math.max(0, ...[...p.children].map(x => x.getBoundingClientRect().bottom - top)); };
    const sets = [[body.querySelector('.sty-pane'), II.eventStory ? II.eventStory.STEPS : []], [body.querySelector('.ejc'), STEPS]], took = [0, 0];
    for (let i = 0; i < 16 && card.style.getPropertyValue('--panel-zoom'); i++) {
      const k = [0, 1].filter(j => took[j] < sets[j][1].length).sort((a, b) => tall(sets[b][0]) - tall(sets[a][0]))[0];
      if (k == null) break;
      body.classList.add(sets[k][1][took[k]++]);
      fit();
    }
    if (L.length) _fitLog(body.querySelector('.ej-main'), L.map((e, i) => i).reverse());
  }

  let _tab = 'journal';
  /** Open the panel on `tab` ('story' · 'crisis' · 'journal'); with none, on the Crisis tab while a crisis is open, on
   *  the Story tab while its choice waits, else on the tab chosen last. */
  function open(tab) {
    const m = _root() || _make();
    _page = 1;
    _tab = tab === 'story' || tab === 'crisis' || tab === 'journal' ? tab : II.crises && II.crises.open() ? 'crisis'
      : II.eventStory && II.eventStory.ready() ? 'story' : _tab;
    m.classList.add('ii-modal--open');
    draw();
    if (II.nav) II.nav.registerLayer('events:journal', {
      priority: II.nav.NAV_PRI.MODAL, group: 'panel', isOpen, close, label: 'Events',
    });
  }
  function close() {
    const m = _root();
    if (m) m.classList.remove('ii-modal--open');
    if (II.nav) II.nav.unregisterLayer('events:journal');
  }

  // ── An entry, as it was: the pop-up read-only over the panel; Back (or Esc) returns to it ──
  function _back() {
    const scr = document.getElementById('eventscreen');
    if (scr) scr.style.display = 'none';
    if (II.nav) II.nav.unregisterLayer('events:past');
    if (typeof drainDeferredEvents === 'function') drainDeferredEvents();   // what came meanwhile
  }
  function show(i) {
    const L = _list(), e = L[i];
    if (!e) return;
    const j = e.after ? L.findIndex(x => x.turn === e.after.turn && x.title === e.after.title) : -1;
    showEventPopup({
      kind: II.eventKinds.ofEntry(e), title: e.title, short: e.short, latin: e.latin, eyebrow: e.eyebrow, body: e.body, type: e.type, theme: e.theme, glyph: e.glyph,
      fid: e.fid, accent: e.accent, art: e.art && II.events.art(e.art) ? e.art : null,
      bust: e.who && II.portraits ? II.portraits.src(e.who) : null,
      rows: e.tags.map(t => ({ label: t[0], sub: t[1] })),
      effects: e.fx, hold: e.hold || null,
      choices: e.choices.length ? e.choices.map(c => ({ label: c.label, cost: c.cost, type: c.type, preview: c.preview, effects: c.rows, promise: c.promise || null })) : null,
      past: { when: 'Turn ' + e.turn + ' · ' + (e.lapsed ? 'the moment passed' : seasonOf(e.turn)), took: e.lapsed ? null : e.took, back: _back,
        after: e.after ? { title: e.after.title, label: e.after.label, go: j >= 0 && j !== i ? () => show(j) : null } : null },
    });
    if (II.nav) II.nav.registerLayer('events:past', { priority: II.nav.NAV_PRI.EVENT, close: _back, label: 'An entry' });
  }

  function _click(ev) {
    const m = _root();
    if (ev.target === m || ev.target.closest('.ii-modal__close')) { close(); return; }
    const tab = ev.target.closest('[data-tab]');
    if (tab) { _tab = tab.getAttribute('data-tab'); draw(); return; }
    const go = ev.target.closest('[data-go]');
    if (go) { _go(go.getAttribute('data-go')); return; }
    const sb = ev.target.closest('[data-story], [data-pol]');
    if (sb && II.eventStory && II.eventStory.click(sb)) return;
    const t = ev.target.closest('[data-i], [data-page]');
    if (!t || t.disabled) return;
    if (t.hasAttribute('data-page')) { _page = Number(t.getAttribute('data-page')); draw(); return; }
    show(Number(t.getAttribute('data-i')));
  }

  let _queued = false;
  window.addEventListener('resize', () => {
    if (_queued || !isOpen()) return;
    _queued = true;
    requestAnimationFrame(() => { _queued = false; draw(); });
  });

  II.eventJournal = { add, open, close, isOpen, draw, show, entries: () => _list().slice() };
})();

;
// js/politics-events.js
// ── POLITICS — each council's own events ──────────────────────────────────────
// The three events of each council (COUNCIL_VOICES, data-politics-events.js; Rome's since E6) joined to the random
// pool as records (data-events.js's shape), for their own people alone: the same roll, the same 6-turn
// cooldown, the same effects table (random-events.js), so what a card shows and what it does are read
// from one record.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  Object.keys(COUNCIL_VOICES).forEach(key => (COUNCIL_VOICES[key].events || []).forEach(ev => {
    const last = ev.choices.length - 1;
    EVENTS.push({
      id: ev.id, factions: [key], theme: 'council', tone: ev.type, weight: 3, when: ev.when, art: ev.art,
      base: {
        eyebrow: ev.eyebrow, title: ev.title, latin: ev.latin, body: ev.body,
        choices: ev.choices.map((c, i) => Object.assign({}, c, { tone: i === last && ev.type === 'bad' ? 'bad' : '' })),
      },
    });
  }));
})();

;
