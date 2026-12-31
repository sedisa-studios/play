// js/decisions.js
// ── DECISIONS — the open choices, kept in the save ───────────────────────────
// docs/features/Implemented/diplomacy-politics-v2.md §5.1. A council's or an event's choice is a record in
// G.decisions — { id, kind, args, key, turn, held } — not a pop-up kept in memory. Its kind's builder
// (define) makes the pop-up from the args, so a reload, or a save over it, shows it again; the record
// goes when it is answered. A council's pop-ups share the turn's one slot (G.eventFiredThisTurn): one
// opened when the slot is taken is held for the next turn. The diplomatic dispatches keep their own
// records (G.diplomacy.pending, diplomacy.js); End Turn waits on both (endTurnBlocked).
(function () {
  const KINDS = {};
  const _live = new Set();   // records handed to the pop-up this session (on screen or queued)
  const _turn = () => (G && G.turn) || 1;
  function _q() {
    if (!Array.isArray(G.decisions)) G.decisions = [];
    return G.decisions;
  }

  /** A kind of decision. def: { build(args) → the pop-up (showEventPopup's shape, closures and all),
   *  or null when it no longer stands (its man dead, its city lost); lapse(args) → the chronicle's line
   *  then, putting right whatever waited on it; prio → its place among pop-ups waiting together;
   *  stands() → asked again as a pop-up that waited comes up (random-events.js): false, it lapses }. */
  function define(kind, def) { KINDS[kind] = def; }

  /** Open one. opts: { key (one open per key; default one per kind), slot (takes the turn's one
   *  pop-up, or waits for the next turn's when it is taken) }. False when one is open already. */
  function open(kind, args, opts) {
    opts = opts || {};
    if (!KINDS[kind] || typeof G === 'undefined' || !G) return false;
    const key = kind + (opts.key != null ? ':' + opts.key : '');
    const q = _q();
    if (q.some(d => d && d.key === key)) return false;
    let held = false;
    if (opts.slot) {
      if (G.eventFiredThisTurn) held = true;
      else G.eventFiredThisTurn = true;
    }
    q.push({ id: 'dec_' + _turn() + '_' + kind + '_' + Math.floor(Math.random() * 1e6), kind, args: args || {}, key, turn: _turn(), held });
    pump();
    return true;
  }

  const _built = new Map();   // a story pop-up's last build this session, by record: the journal's if it lapses

  function _remove(id) {
    const q = _q();
    const i = q.findIndex(d => d && d.id === id);
    if (i >= 0) q.splice(i, 1);
    _live.delete(id);
    _built.delete(id);
  }

  let _answering = null;   // the pop-up whose answer is running (answering())

  /** A record's pop-up: its builder's, each answer closing the record before it applies. A story pop-up's
   *  answer (not a notice's: prio 5) goes into the journal first, as the card read (events-journal.js). */
  function _view(rec) {
    let spec = null;
    try { spec = KINDS[rec.kind].build(rec.args || {}); } catch (e) { console.error('decision ' + rec.kind, e); }
    if (!spec) return null;
    // A builder may hand back a shared table entry. Its kind and record go with it, and its place in
    // the queue (`prio`, random-events.js: 4 a story, 5 a notice — the default a story).
    spec = Object.assign({}, spec, { dkind: rec.kind, decId: rec.id, stands: KINDS[rec.kind].stands, prio: spec.prio || KINDS[rec.kind].prio || 4 });
    const story = spec.prio < 5;
    const close = () => _remove(rec.id);
    const answer = (fx, took) => function () {
      close();
      if (story && II.eventJournal) {
        try { II.eventJournal.add(spec, took); } catch (e) { console.error('journal', e); }   // never in the answer's way
      }
      _answering = spec;
      try { if (typeof fx === 'function') fx(); } finally { _answering = null; }
    };
    if (Array.isArray(spec.choices) && spec.choices.length) {
      spec.choices = spec.choices.map((ch, i) => Object.assign({}, ch, { effect: answer(ch.effect, i) }));
    } else {
      spec.effect = answer(spec.effect, null);
    }
    if (story) _built.set(rec.id, spec);
    return spec;
  }

  /** The pop-up being answered, while its answer runs, else null: what it brings knows where it came
   *  from (a timed bundle takes its title, events-v2.md §7.1). */
  const answering = () => _answering;

  /** Hand every due record to the pop-up (random-events.js queues it behind what is on screen). One
   *  that no longer stands lapses, with its line. */
  function pump() {
    if (typeof G === 'undefined' || !G) return;
    _q().slice().forEach(rec => {
      if (!rec || rec.held || _live.has(rec.id)) return;
      const def = KINDS[rec.kind];
      if (!def) { _remove(rec.id); return; }
      const was = _built.get(rec.id);
      const spec = _view(rec);
      if (!spec) {
        const line = def.lapse ? def.lapse(rec.args || {}) : '';
        if (was && rec.seen && II.eventJournal) II.eventJournal.add(was, null, true);   // seen, then it could not stand
        _remove(rec.id);
        if (line && typeof log === 'function') log(line, 'ev');
        return;
      }
      _live.add(rec.id);
      if (typeof window.showEventPopup === 'function') window.showEventPopup(spec);
    });
  }

  /** One waiting that no longer stands: closed unseen, with its line. */
  function lapse(id) {
    const rec = _q().find(d => d && d.id === id);
    if (!rec) return;
    const line = KINDS[rec.kind].lapse ? KINDS[rec.kind].lapse(rec.args || {}) : '';
    _remove(id);
    if (line) log(line, 'ev');
  }

  /** The turn's end, before the council speaks: the oldest that waited is due now, and is the turn's pop-up —
   *  one a turn, and only while the slot is free (a crisis's card may have taken it: events-v2.md §10.3). */
  function release() {
    if (!G.eventFiredThisTurn) {
      const d = _q().find(x => x && x.held);
      if (d) { d.held = false; G.eventFiredThisTurn = true; }
    }
    pump();
  }

  const due = () => _q().filter(d => d && !d.held);

  /** A card of the kind that stepped aside to show its city (random-events.js) on screen again, its
   *  choices and all. False when none is waiting off screen. */
  function reshow(kind) {
    const up = document.getElementById('eventscreen');
    if (up && up.style.display === 'flex') return false;
    if (II.mapFx && II.mapFx.moments && II.mapFx.moments.playing()) return false;   // a card waits on its moment (map-fx-moments.js)
    const q = window._eventQueue || [];
    const rec = due().find(d => d.kind === kind && _live.has(d.id) && !q.some(e => e && e.decId === d.id));
    if (!rec) return false;
    _live.delete(rec.id);
    pump();
    return _live.has(rec.id);
  }

  /** A load: nothing of the game before it stays on screen (its pop-ups answer the old campaign). */
  function clearScreen() {
    _live.clear();
    _built.clear();
    window._eventQueue = [];
    if (II.events && II.events.clear) II.events.clear();
    if (II.dialog) II.dialog.close('idle-warning-modal');
    const pol = document.getElementById('politics-modal-root');
    if (pol) pol.innerHTML = '';
    window._polModalLocked = false;
  }

  /** After a load: the save's open decisions show again — the dispatches first, then the rest. */
  function resume() {
    pump();
    if (typeof diploShowNextEvent === 'function') diploShowNextEvent();
  }

  /** End Turn waits on what must be answered: a choice or a dispatch on screen, the turn's dispatches
   *  still to come, a due decision, a held-back pop-up, the sitting. Shows the next and says true. */
  function endTurnBlocked() {
    const shown = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };
    if (shown('eventscreen')) return true;
    if (II.mapFx && II.mapFx.moments && II.mapFx.moments.playing()) return true;   // a moment on the map, its card after it
    const D = G.diplomacy;
    if (D && Array.isArray(D.pending) && D.pending.length && !(D._evTurn === G.turn && (D._evShown || 0) >= 3)
        && typeof diploShowNextEvent === 'function' && diploShowNextEvent()) return true;
    if (due().length || (window._eventQueue || []).length) {
      if (!(window._eventQueue || []).length) due().forEach(d => _live.delete(d.id));   // nothing holds them: hand them over again
      pump();
      if (typeof drainDeferredEvents === 'function') drainDeferredEvents();
      if (shown('eventscreen') || due().length || (window._eventQueue || []).length) return true;   // else they lapsed
    }
    if (window.politics && typeof politics.checkSenateConvenes === 'function' && politics.checkSenateConvenes()) {
      politics.runSenateConvene();
      return true;
    }
    // a battle waiting on its defence card (after a load): answered first, or the next AI turn decides it unasked (W12)
    if (II.liveDefence && II.liveDefence.openWaiting && II.liveDefence.openWaiting()) return true;
    return false;
  }

  II.decisions = Object.assign(II.decisions || {}, {
    define, open, pump, lapse, release, due, reshow, clearScreen, resume, endTurnBlocked, answering,
  });
})();

;
// js/diplomacy-cards.js
// ── DIPLOMACY — the dispatches' cards ────────────────────────────────────────
// diplomacy-politics-v2.md §5.1: every dispatch on the one pop-up (showEventPopup, the Notice): who
// sends it, what it asks, each answer with its price and what it does. The engine that applies an
// answer is _diploApplyEvent (diplomacy.js): the numbers on these chips are its numbers.
// Notices (a war declared on you, a coalition, a third party joining, a vassal's rising) are no
// answers awaited: records in G.decisions, one Understood and a link (diploQueueEvent).
(function () {
  const short = id => _diploName(id).replace(/^(Kingdom|Empire) of /i, '');
  const rel = (id, n) => ({ type: 'relations_delta', params: { label: short(id), amount: n } });
  const gold = n => ({ type: 'gold_flat', params: { amount: n } });
  // A dispatch's words, as a row of the pop-up's ledger (events-v2.md §8.13): abroad, a glyph by what they are
  // about, and "Truce · 8 turns" split into what and how long.
  const txt = (label, tone, where) => {
    const s = String(label), cut = s.indexOf(' · ');
    const glyph = /passage/i.test(s) ? 'via' : /war|attack/i.test(s) ? 'gladii' : /tribute/i.test(s) ? 'aureus' : /alliance|swear|guarantee/i.test(s) ? 'signum' : 'caduceus';
    return { type: 'stat', params: { group: 'Abroad', glyph, name: cut < 0 ? s : s.slice(0, cut), value: cut < 0 ? '' : s.slice(cut + 3), tone: tone || '', where } };
  };
  const loy = n => ({ type: 'stat', params: { group: 'Abroad', glyph: 'signum', name: 'Loyalty', value: (n > 0 ? '+' : '−') + Math.abs(n), tone: n > 0 ? 'good' : 'bad' } });
  const regionName = id => { const r = (typeof R === 'function') ? R(id) : null; return r ? r.name : 'the city'; };
  /** How long your claim on fid holds (a war goal in the Diplomacy panel). */
  const claimLeft = fid => {
    const cb = diploActiveCB(fid), n = cb && cb.expiresTurn != null ? cb.expiresTurn - ((G && G.turn) || 1) : null;
    return n == null ? 'held' : n + (n === 1 ? ' turn' : ' turns');
  };
  /** A peace with this power: the whole war, or only its part or yours in it. */
  const warEnds = fid => (diploPeaceTermsFor(fid).length >= 3 ? 'The war ends' : 'Peace with them alone');

  // kind → (event, its data, its sender) → { eyebrow, yes, no }. An answer: { label, cost, effects, type }.
  const CARDS = {
    tribute_demand: (ev, d, fid) => ({ eyebrow: 'A demand',
      yes: { label: 'Pay', cost: d.cost || 80, effects: [rel(fid, 20)] },
      no: { label: 'Refuse', type: 'bad', effects: [rel(fid, -25)] } }),
    ai_peace_demand: (ev, d, fid) => ({ eyebrow: 'Their terms',
      yes: d.term === 'cede' && d.regionId
        ? { label: 'Cede ' + regionName(d.regionId), effects: [{ type: 'region_loss', params: { label: regionName(d.regionId) } }, txt(warEnds(fid), 'good'), { type: 'war_exhaustion_delta', params: { amount: -8 } }] }
        : { label: 'Pay', cost: d.cost || 150, effects: [txt(warEnds(fid), 'good'), { type: 'war_exhaustion_delta', params: { amount: -8 } }] },
      no: { label: 'Fight on', type: 'bad', effects: [txt('The war goes on', 'bad'), rel(fid, -8)] } }),
    peace_counter_offer: (ev, d, fid) => ({ eyebrow: 'They sue for peace',
      yes: { label: 'Accept their terms', effects: [
        d.term === 'reparations' ? gold(diploReparationsGold(fid)) : d.term === 'cede' && d.regionId ? { type: 'region_gain', params: { label: regionName(d.regionId) } } : null]
        .concat(d.term === 'walk_away' ? [] : diploRestoreDue(fid).map(b => abroad('urbs', b.r.name, 'back to ' + short(b.ward), 'good')))
        .concat([txt(warEnds(fid), 'good'), txt('Truce · 8 turns')]).filter(Boolean) },
      no: { label: 'Fight on', type: 'bad', effects: [txt('The war goes on', 'bad'), rel(fid, -5)] } }),
    ultimatum: (ev, d, fid) => ({ eyebrow: 'An ultimatum',
      yes: d.demand === 'gold' ? { label: 'Pay', cost: d.cost || 150, effects: [txt('No war for 6 turns', 'good'), rel(fid, -10)] }
        : d.demand === 'cede' ? { label: 'Cede ' + (d.regionIds && d.regionIds.length > 1 && d.province ? d.province : regionName(d.regionId)),   // a province's towns, each a loss
          effects: (d.regionIds || [d.regionId]).map(id => ({ type: 'region_loss', params: { label: regionName(id) } })).concat([txt('No war for 6 turns', 'good'), rel(fid, -10)]) }
        : { label: 'Release ' + short(d.subjectId), effects: [txt(short(d.subjectId) + ' goes free', 'bad'), txt('No war for 6 turns', 'good'), rel(fid, -10)] },
      no: { label: 'Defy them', type: 'bad', effects: [txt('War next turn', 'bad')] } }),
    nap_offer: (ev, d, fid) => ({ eyebrow: 'An offer',
      yes: { label: 'Sign the pact', effects: [txt('Neither may attack · 6 turns'), rel(fid, 8)] },
      no: { label: 'Decline', effects: [rel(fid, -4)] } }),
    // A pact's last turn (diplomacy-v3.md §11): renewed in Influence.
    nap_renew: (ev, d, fid) => ({ eyebrow: 'A pact runs out',
      yes: { label: 'Renew', effects: [{ type: 'stat', params: { group: 'Realm', glyph: 'laurus', name: II.diplomacy.influenceWord(), value: '−' + II.diplomacy.influenceCost('renew'), tone: 'bad' } },
        txt('Neither may attack · 6 turns more', 'good'), rel(fid, 5)] },
      no: { label: 'Let it end', effects: [txt('The pact ends next turn')] } }),
    trade_offer: (ev, d, fid) => ({ eyebrow: 'An offer',
      yes: { label: 'Accept', effects: [{ type: 'income_delta', params: { amount: diploTradeIncome(fid) } }, txt('Passage', 'good'), rel(fid, 5)] },
      no: { label: 'Decline', effects: [rel(fid, -3)] } }),
    alliance_offer: (ev, d, fid) => ({ eyebrow: 'An offer',
      yes: { label: 'Forge the alliance', effects: [txt('Each called to the other’s wars'), txt('Passage', 'good'), rel(fid, 30)] },
      no: { label: 'Decline', effects: [rel(fid, -5)] } }),
    envoy_gift: (ev, d, fid) => ({ eyebrow: 'Envoys',
      yes: { label: 'Return the honour', cost: d.cost || 40, effects: [rel(fid, 16)] },
      no: { label: 'Accept graciously', effects: [rel(fid, 8)] } }),
    border_incident: (ev, d, fid) => ({ eyebrow: 'The frontier',
      yes: { label: 'Demand reparations', effects: [gold(40), rel(fid, -6)] },
      no: { label: 'Show restraint', effects: [rel(fid, 4)] } }),
    ally_call_to_arms: (ev, d, fid) => ({ eyebrow: 'A call to arms',
      yes: { label: 'Honour the alliance', effects: [txt('War with ' + short(fid), 'bad'), rel(d.allyId, 10)] },
      no: { label: 'Abandon them', type: 'bad', effects: [txt('The alliance breaks', 'bad'), rel(d.allyId, -65)] } }),
    // (overrun, its last town taken: avenge them, or let it pass with the claim still yours a while)
    protection_call: (ev, d, fid) => d.fallen ? { eyebrow: 'Your protection',
      yes: { label: 'Avenge them', effects: [txt('War with ' + short(fid), 'bad')] },
      no: { label: 'Let it pass', effects: [txt('Your claim on ' + short(fid) + ' · ' + claimLeft(fid))] } } : { eyebrow: 'Your protection',
      yes: { label: 'Honour it', effects: [txt('War with ' + short(fid), 'bad')] },
      no: { label: 'Abandon them', type: 'bad', effects: [II.diplomacy.isWard(d.protectedId) ? txt('Your guarantee ends', 'bad') : txt(short(d.protectedId) + ' stands alone', 'bad')] } },
    carve_up: (ev, d, fid) => ({ eyebrow: 'A scheme',
      yes: { label: 'March together', effects: [txt('War with ' + short(d.targetId), 'bad'), rel(fid, 12)] },
      no: { label: 'Decline', effects: [rel(fid, -4)] } }),
    subject_unrest: () => ({ eyebrow: 'Your subject',
      yes: { label: 'Send gifts', cost: _dc('placateCost', 60), effects: [loy(_dc('placateLoyalty', 15))] },
      no: { label: 'Let them stew', effects: [] } }),
    subject_autonomy: () => ({ eyebrow: 'A petition',
      yes: { label: 'Grant relief', effects: [loy(12), txt('Half tribute · ' + _dc('evtAutonomyReliefTurns', 10) + ' turns', 'bad')] },
      no: { label: 'The tribute stands', effects: [loy(-8)] } }),
    client_succession: (ev, d) => ({ eyebrow: 'A succession',
      yes: { label: 'Install a loyalist', cost: d.cost || 60, effects: [loy(15)] },
      no: { label: 'Let them choose', effects: [loy(-5)] } }),
    minor_pleads: (ev, d) => ({ eyebrow: 'A plea',
      yes: { label: 'Take them under your wing', effects: [txt('They swear to you', 'good')].concat(d.threatId ? [rel(d.threatId, -8)] : []) },
      no: { label: 'Turn them away', effects: [] } }),
  };

  /** What an answer does at home: your council moves (politics-deeds.js). */
  const DEEDS = {
    tribute_demand: () => ({ yes: 'tributePaid' }),
    ai_peace_demand: () => ({ yes: 'tributePaid' }),
    ultimatum: d => ({ yes: d.demand === 'release' ? ['tributePaid', 'subjectLost'] : 'tributePaid' }),
    peace_counter_offer: d => ({ yes: d.term && d.term !== 'white' ? 'peaceGains' : 'peaceWhite' }),
    nap_offer: () => ({ yes: 'pactSigned' }),
    nap_renew: () => ({ yes: 'pactSigned' }),
    alliance_offer: () => ({ yes: 'pactSigned' }),
    trade_offer: () => ({ yes: 'tradeSigned' }),
    ally_call_to_arms: () => ({ yes: 'callAnswered', no: 'callDeclined' }),
    protection_call: () => ({ yes: 'callAnswered' }),
    carve_up: () => ({ yes: 'declareClaim' }),
    minor_pleads: () => ({ yes: 'subjectGained' }),
  };
  const atHome = kind => (kind && window.politics && politics.deedRows ? politics.deedRows(kind) : []);

  /** The pop-up for a dispatch. answer(yes) resolves it (diploShowNextEvent). A dispatch can be left for
   *  the Diplomacy panel by its link: End Turn brings it back. */
  function cardFor(ev, answer) {
    const fid = ev.factionId, d = ev.data || {};
    const c = CARDS[ev.kind] ? CARDS[ev.kind](ev, d, fid) : null;
    const bar = diploEventBar(ev);
    const deeds = DEEDS[ev.kind] ? DEEDS[ev.kind](d) : {};
    const pick = (o, yes) => Object.assign({}, o, { barred: yes ? bar : '', effect: () => { if (yes) II.audio.play('diploAccepted'); answer(yes); },   // (your own no: the click alone)
      effects: (o.effects || []).concat(atHome(yes ? deeds.yes : deeds.no)) });
    return {
      fid: fid, accent: ev.color || null, sound: 'diploProposal',
      eyebrow: c ? c.eyebrow : 'A dispatch',
      title: ev.title, latin: ev.latin || '', body: ev.text,
      choices: c ? [pick(c.yes, true), pick(c.no, false)] : [{ label: 'Understood', effect: () => answer(true) }],
      link: fid && !isIndependentOwner(fid) ? { label: short(fid) + ' ›', go: () => openDiplomacy(fid) } : null,
    };
  }

  // ── Notices ────────────────────────────────────────────────────────────────
  const NOTICE_EYEBROW = { war_declared: 'War', war_joined: 'War', coalition: 'The powers', independence: 'A rising' };
  const isNotice = kind => !!NOTICE_EYEBROW[kind];

  II.decisions.define('dip_notice', {
    prio: 5,   // a notice nobody can avoid: after the turn's story (events-v2.md §2.1)
    build: a => ({
      fid: a.fid || null, accent: a.color || null, glyph: 'torch', sound: a.kind === 'war_declared' || a.kind === 'war_joined' ? 'diploWar' : 'notice',
      eyebrow: NOTICE_EYEBROW[a.kind] || 'A dispatch',
      title: a.title, body: a.text,
      link: a.fid && !isIndependentOwner(a.fid) ? { label: short(a.fid) + ' ›', go: () => openDiplomacy(a.fid) } : null,
    }),
  });

  // ── The war's cards (events-v2.md §8.13): your own acts, asked on the pop-up before they are done ──────────
  // Each way into war an answer with its price (the door's: diploDeclareWar, diploOpenWar), a quiet way out;
  // the peace a notice whose one bar carries what it brought, its story told from the war's record.
  const show = o => showEventPopup(Object.assign({ confirm: true, glyph: 'gladii' }, o));
  const abroad = (glyph, name, value, tone, where) => ({ type: 'stat', params: { group: 'Abroad', glyph, name, value, tone: tone || '', where } });
  const realm = (u, w) => [{ type: 'unrest_delta', params: { amount: u } }, { type: 'war_exhaustion_delta', params: { amount: w } }];
  const everyone = n => abroad('orbis', 'Every power you know', '−' + n, 'bad');
  const way = label => ({ label, quiet: true, effects: [] });
  /** Who may take their side in an unprovoked war, at the chance that is rolled (diploJoinInCandidates). */
  const joiners = (fid, opts) => {
    const c = diploJoinInCandidates(fid, opts);
    return c.length ? c.map(x => abroad('signum', short(x.fid) + ' may join them', Math.round(x.chance * 100) + '%', 'bad'))
      : [abroad('signum', 'Others joining them', 'none likely')];
  };
  /** What a war goal makes cheaper at the peace: the war score its term asks, and what it would ask without. */
  const TERM_WORD = { cede: 'A town at the peace', vassalize: 'Vassal at the peace', reparations: 'Reparations at the peace' };
  const termRow = (fid, goal) => {
    const term = Object.keys(_dc('goalDiscounts', {})[goal] || {})[0];
    return term ? [abroad('tabula', TERM_WORD[term] || 'Its peace', diploPeaceTermCost(fid, term, goal) + ', not ' + diploPeaceTermCost(fid, term, ''), 'good',
      'The war score its peace asks')] : [];
  };

  /** War on fid: each goal you may pick an answer (diploWarGoalsFor), then Cancel. go(goal) declares it. */
  function declare(fid, goals, go) {
    // War ends your trade with them (diplomacy-v3.md §3.2): its income, and the Trade bloc's displeasure.
    const rec = (G.diplomacy.factions || {})[fid] || {};
    const trade = rec.trade
      ? [abroad('nummi', 'Your trade with them', '−' + diploTradeIncome(fid) + ' Au a turn', 'bad')].concat(atHome('tradeBroken')) : [];
    // A bond broken (diplomacy-v3.md §11): their opinion again, and the oathbreaker's name.
    if (rec.bond) trade.push(abroad('diadema', II.flavour.t('bond').made, 'broken · −' + Math.abs(_dc('bondBroken', -30)), 'bad'),
      abroad('fractum', 'Oathbreaker', _dc('oathbreakerTurns', 20) + ' turns', 'bad', 'Others take your foes’ side more readily'));
    // Dominant over them, any war rolls joiners: a just cause at a share of the odds, "dominance" as none (§12).
    const dominant = diploStrengthVerdict(fid) === 'dominant';
    const causeJoiners = g => g.cbId === 'dominance' ? joiners(fid) : dominant ? joiners(fid, { mult: _dc('joinInWithCause', 0.5) }) : [];
    const choices = goals.map(g => ({ label: g.label, type: 'bad', effect: () => go(g),
      effects: (g.noCb ? realm(15, 8).concat([rel(fid, -35), everyone(10)], joiners(fid))
        : realm(5, 3).concat([rel(fid, -15)], termRow(fid, g.id), causeJoiners(g))).concat(trade, atHome(g.noCb ? 'declareNoClaim' : 'declareClaim')) }));
    show({ fid, eyebrow: 'Declare war', title: 'War on ' + _diploName(fid), choices: choices.concat([way('Cancel')]) });
  }

  /** Breaking the truce with fid (an attack on them, armies.js): the oath's price on the unprovoked war's. go()
   *  breaks it. */
  function breakTruce(fid, go) {
    const f = (G.diplomacy.factions || {})[fid] || {};
    show({ fid, eyebrow: 'An oath', title: 'Break the Truce with ' + _diploName(fid) + '?',
      body: typeof f.stateUntil === 'number' ? 'The truce with ' + _diploName(fid) + ' runs to turn ' + f.stateUntil + '.' : '',
      choices: [{ label: 'Break the truce', type: 'bad', effect: go,
        effects: realm(15, 8).concat([rel(fid, -60), everyone(20)], f.cb ? [abroad('tabula', 'Your claim on them', 'lost', 'bad')] : [],
          [abroad('fractum', 'Oathbreaker', _dc('oathbreakerTurns', 20) + ' turns', 'bad', 'Others take your foes’ side more readily')],
          joiners(fid, { oathbreaker: true }), atHome('declareNoClaim')) },
        way('Stand down')] });
  }

  /** Paying fid to strike your enemies (diplomacy-v3.md §12.8): each enemy an answer at its price and the chance rolled
   *  (diploStrikeTargets), then Not now. go(target) asks. */
  function strike(fid, targets, price, go) {
    const choices = targets.map(o => {
      const side = _wParties(o.war, _wOther(_wSide(o.war, II.utils.playerKey())));
      return { label: 'Strike ' + short(o.target), cost: price, effect: () => go(o.target),
        effects: [abroad('signum', 'They agree', Math.round(o.chance * 100) + '%', '', 'Paid only if they do'),
          abroad('gladii', 'At war with', names(side.map(short)), 'good'),
          abroad('via', 'They march on ' + short(o.target), o.reach === 'border' ? 'over the border' : 'through free peoples')] };
    });
    show({ fid, glyph: 'aureus', eyebrow: 'A war bought', title: 'Pay ' + _diploName(fid) + ' to Strike', choices: choices.concat([way('Not now')]) });
  }

  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const num = n => NUM[n] || String(n);
  const count = (n, w) => num(n) + ' ' + w + (n === 1 ? '' : 's');
  const names = L => L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0];
  /** The war's story, from its record as the peace found it: who opened it on whom and when, how long it lasted,
   *  the battles and towns each side won, who fought beside whom. */
  function warStory(w, fid) {
    const pk = II.utils.playerKey(), who = x => (x === pk ? 'you' : short(x));
    const me = w.a.leader === pk || w.a.members.indexOf(pk) >= 0 ? 'a' : 'b', M = w[me], T = w[me === 'a' ? 'b' : 'a'];
    const turns = Math.max(0, (G.turn || 1) - w.start);
    const We = M.members.length ? 'Your side' : 'You', we = We.toLowerCase();
    const opened = 'The war began on turn ' + w.start + ', when ' + who(w.a.leader) + ' declared it on ' + who(w.b.leader) + ', and '
      + (turns ? 'lasted ' + count(turns, 'turn') : 'ended the same turn') + '.';
    const battles = M.won && T.won ? We + ' won ' + count(M.won, 'battle') + ' to their ' + num(T.won)
      : M.won ? We + ' won ' + count(M.won, 'battle') + ' and lost none'
      : T.won ? We + ' lost ' + count(T.won, 'battle') + ' and won none' : 'No battle was fought';
    const towns = M.towns && T.towns ? we + ' took ' + count(M.towns, 'town') + ' from them, they ' + num(T.towns) + ' from you'
      : M.towns ? we + ' took ' + count(M.towns, 'town') + ' from them and lost none'
      : T.towns ? 'they took ' + count(T.towns, 'town') + ' from you and lost none' : 'no town changed hands';
    const theirs = [T.leader].concat(T.members).filter(x => x !== fid).map(short), ours = M.members.filter(x => x !== pk).map(short);
    const sides = theirs.length || ours.length ? ' ' + (theirs.length ? names(theirs) + ' fought at their side' : '')
      + (theirs.length && ours.length ? '; ' : '') + (ours.length ? names(ours) + ' at yours' : '') + '.' : '';
    return opened + ' ' + battles + '; ' + towns + '.' + sides;
  }

  /** The peace concluded with fid (diploOfferPeaceTerms' outcome): the war's story, and on Continue what it brought. */
  function peace(fid, res) {
    const rows = [];
    if (res.type === 'vassalize') rows.push(abroad('signum', short(fid), 'your vassal', 'good'));
    if (res.gold > 0) rows.push(gold(res.gold));
    (res.restored || []).forEach(b => rows.push(abroad('urbs', b.town, 'back to ' + short(b.to), 'good')));
    if (res.regionName) rows.push(res.type === 'release_client' ? abroad('urbs', res.regionName, 'free of them', 'good') : { type: 'region_gain', params: { label: res.regionName } });
    if (res.truceUntil) rows.push(abroad('caduceus', 'Truce', 'to turn ' + res.truceUntil));
    if (typeof res.weBefore === 'number' && res.weAfter < res.weBefore) rows.push({ type: 'war_exhaustion_delta', params: { amount: res.weAfter - res.weBefore } });
    show({ fid, glyph: 'caduceus', eyebrow: 'Peace', title: 'Peace Concluded with ' + _diploName(fid), body: res.war ? warStory(res.war, fid) : '',
      okLabel: 'Continue', effects: rows.concat(atHome(res.type === 'white' ? 'peaceWhite' : 'peaceGains')) });
  }

  II.diplomacyCards = { cardFor, isNotice, declare, breakTruce, peace, strike };
})();

;
