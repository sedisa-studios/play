// ── DIPLOMACY (state machine) ────────────────────────────────────────────────
// Combined plan: docs/features/Implemented/ai-diplomacy-implementation-plan.md §Phase 0.
// Design: docs/features/Implemented/diplomacy-rework.md §1 (state shape), §2 (states),
//         improved-ai.md §5.1 (shared canWage gate).
//
// G.diplomacy is the truth: change it through II.diplomacy.*. G.aiRel / G.aiPacts are
// derived shadows, written through from it for the older readers (rebuildLegacyAiRelFromDiplomacy).
// A save from before it is filled in as it loads (ensureDiplomacyState, contact:true).

// AI faction ids = the doctrine keys (robust regardless of script order).
function _diploFactionIds() {
  return (typeof AI_DOCTRINES !== 'undefined' && AI_DOCTRINES)
    ? II.utils.aiGreatPowerKeys()
    : ['carthage', 'gaul', 'egypt', 'macedon', 'epirus', 'parthia', 'pontic', 'bithynia', 'attalid', 'galatia', 'cappadocia', 'seleucid', 'armenia'];
}

// opinion is ALWAYS the sum of its modifiers (diplomacy-rework §6/§7).
function recomputeOpinion(f) {
  if (!f || !Array.isArray(f.modifiers)) return 0;
  let s = 0;
  for (const m of f.modifiers) s += (typeof m.value === 'number' ? m.value : 0);
  f.opinion = Math.max(-100, Math.min(100, Math.round(s)));
  return f.opinion;
}

// Derived shadow: keep legacy G.aiRel / G.aiPacts in sync with G.diplomacy so
// every existing reader (ai.js, sidebar.js, actions.js) keeps working unchanged.
function rebuildLegacyAiRelFromDiplomacy() {
  if (!G.diplomacy || !G.diplomacy.factions) return;
  if (!G.aiRel)   G.aiRel = {};
  if (!G.aiPacts) G.aiPacts = {};
  for (const fid of _diploFactionIds()) {
    const f = G.diplomacy.factions[fid];
    if (!f) continue;
    G.aiRel[fid] = recomputeOpinion(f);
    if (f.pact && f.pact.type) {
      // turnsLeft is derived from the authoritative stateUntil (diplomacy owns
      // pact expiry now; the legacy endturn loop is guarded off in v1).
      const tl = (typeof f.stateUntil === 'number')
        ? Math.max(0, f.stateUntil - ((G && G.turn) || 1))
        : (f.pact.turnsLeft || 0);
      G.aiPacts[fid] = { type: f.pact.type, turnsLeft: tl };
    } else if (G.aiPacts[fid] && !f.pact) {
      delete G.aiPacts[fid];
    }
  }
}

/** fn() with the state made sure of once, before it. Only for what reads: nothing in it may change G. */
function diploReading(fn) {
  if (_diploHeld) return fn();
  ensureDiplomacyState();
  _diploHeld = G.diplomacy;
  try { return fn(); } finally { _diploHeld = null; }
}

// Idempotent default-init + lazy migration from G.aiRel / G.aiPacts.
// Safe to call on load, on new game, and at the top of runAI().
// (held: a panel being drawn, which only reads, asks it some 270 times over — once is enough: diploReading)
let _diploHeld = null;
function ensureDiplomacyState() {
  if (typeof G === 'undefined' || !G) return;
  if (_diploHeld && _diploHeld === G.diplomacy) return;
  if (!G.diplomacy || typeof G.diplomacy !== 'object' || G.diplomacy.version !== 1) {
    const prev = (G.diplomacy && typeof G.diplomacy === 'object') ? G.diplomacy : null;
    G.diplomacy = {
      version: 1,
      factions: (prev && prev.factions) || {},
      factionVsFaction: (prev && prev.factionVsFaction) || {},
      pending: (prev && prev.pending) || [],
      newsLog: (prev && prev.newsLog) || [],
      subjects: (prev && prev.subjects) || {},
    };
  }
  const D = G.diplomacy;
  if (!D.factions || typeof D.factions !== 'object') D.factions = {};
  if (!D.factionVsFaction || typeof D.factionVsFaction !== 'object') D.factionVsFaction = {};
  if (!Array.isArray(D.pending)) D.pending = [];
  if (!Array.isArray(D.newsLog)) D.newsLog = [];
  // diplomacy-subjugation: subject registry (vassals + clients, any liege) and
  // shape extensions that ride the same lazy migration (no rewrite on read).
  if (!D.subjects || typeof D.subjects !== 'object') D.subjects = {};
  if (!D.fvfTruceUntil || typeof D.fvfTruceUntil !== 'object') D.fvfTruceUntil = {};
  if (D.oathbreakerUntil === undefined) D.oathbreakerUntil = 0;
  if (!D.envoys || typeof D.envoys !== 'object') D.envoys = {};   // R7 diplomatic corps
  const _firstWars = !D.wars || typeof D.wars !== 'object';         // wars as records (v2 slice 2)
  if (_firstWars) D.wars = {};

  // The legacy name is the same queue. A save stores the two apart; refilling an answered queue
  // from that stale copy sent every proposal again, and answering it applied it again.
  G.pendingDipEvents = D.pending;

  const rel0 = { carthage: -10, gaul: -10, egypt: -10, macedon: -10, epirus: -10, parthia: -20, pontic: -15, bithynia: -12, attalid: -10, galatia: -10, cappadocia: -8, seleucid: -18, armenia: -8 };
  for (const fid of _diploFactionIds()) {
    let f = D.factions[fid];
    if (!f || typeof f !== 'object') {
      const rel = (G.aiRel && typeof G.aiRel[fid] === 'number')
        ? G.aiRel[fid]
        : (rel0[fid] != null ? rel0[fid] : -10);
      const legacyPact = (G.aiPacts && G.aiPacts[fid]) ? G.aiPacts[fid] : null;
      f = D.factions[fid] = {
        // Phase 0 / v0 saves: everyone is already "in contact" (today's
        // behaviour). The contact:false first-contact gate is Phase 4.
        contact: true,
        contactTurn: 1,
        // opinion = Σ modifiers. Seed a single legacy modifier carrying the
        // exact old relation so the number is byte-identical to today.
        opinion: 0,
        modifiers: [{
          id: 'legacy_relation',
          label: 'Standing',
          value: rel,
          decayPerTurn: 0,
          expiresTurn: null,
        }],
        // Phase 0 does NOT gate anything on state (canWage still reads the
        // legacy model). State is informational until Phase 4.
        state: legacyPact ? legacyPact.type : 'peace',
        stateUntil: legacyPact ? (G.turn || 1) + (legacyPact.turnsLeft || 0) : null,
        pact: legacyPact ? { type: legacyPact.type, turnsLeft: legacyPact.turnsLeft || 0 } : null,
        history: [],
        cb: null,
      };
    } else {
      // Validate / backfill missing sub-keys on a partially-present record.
      if (typeof f.contact !== 'boolean') f.contact = true;
      if (typeof f.contactTurn !== 'number') f.contactTurn = 1;
      if (!Array.isArray(f.modifiers)) {
        f.modifiers = [{ id: 'legacy_relation', label: 'Standing',
          value: (typeof f.opinion === 'number' ? f.opinion : 0),
          decayPerTurn: 0, expiresTurn: null }];
      }
      if (typeof f.state !== 'string') f.state = 'peace';
      if (f.stateUntil === undefined) f.stateUntil = null;
      if (f.pact === undefined) f.pact = null;
      if (!Array.isArray(f.history)) f.history = [];
      if (f.cb === undefined) f.cb = null;
      // A trade pact from before diplomacy v3 runs on, open-ended (diplomacy-v3.md §3.2).
      if (f.state === 'trade' && !f.trade) {
        f.trade = { since: (G && G.turn) || 1 };
        f.stateUntil = null;
        f.pact = { type: 'trade', turnsLeft: 999 };
        f.modifiers = f.modifiers.filter(m => m.id !== 'active_trade');
      }
    }
    recomputeOpinion(f);
  }

  // A save from before the war records: its wars get theirs (their ledgers start fresh).
  if (_firstWars) _diploHealWars();
  // Keep the legacy shadow consistent (numerically unchanged in Phase 0).
  rebuildLegacyAiRelFromDiplomacy();
}

// ── Phase 4 — modifier-driven opinion, state machine, first contact ─────────
// docs/features/Implemented/diplomacy-rework.md §2/§3/§6/§7 · plan Phase 4 (diplomacy
// PR2+PR3). Opinion is ALWAYS Σ(modifiers); there is NO standalone decay of
// the number — modifiers self-decay, static modifiers recompute each turn.

function _diploRec(fid) {
  if (!G || !G.diplomacy || !G.diplomacy.factions) {
    if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  }
  return (G && G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions[fid] : null;
}

// Upsert by id — re-applying a modifier refreshes it (diplomacy-rework §6).
function addOpinionModifier(fid, mod) {
  const f = _diploRec(fid);
  if (!f || !mod || !mod.id) return;
  if (!Array.isArray(f.modifiers)) f.modifiers = [];
  const next = {
    id: mod.id,
    label: mod.label || mod.id,
    value: (typeof mod.value === 'number') ? mod.value : 0,
    decayPerTurn: (typeof mod.decayPerTurn === 'number') ? mod.decayPerTurn : 0,
    expiresTurn: (typeof mod.expiresTurn === 'number') ? mod.expiresTurn : null,
  };
  const ex = f.modifiers.find(m => m.id === mod.id);
  if (ex) Object.assign(ex, next);
  else f.modifiers.push(next);
  recomputeOpinion(f);
  rebuildLegacyAiRelFromDiplomacy();
}

// Player Demand Tribute cooldown. lastTributeDemandTurn is the live stamp;
// old saves that already extorted still lock off the negative
// tribute_demanded_paid modifier (the AI-paid variant is +20 and ignored).
// What a Demand Tribute takes: four turns of their towns' income, 50 to 200 Au, but never more than their treasury
// holds (bug list C15). The demand and its button read it alike.
function diploTributeDemandSum(fid) {
  const inc = G.regions.filter(r => r.owner === fid).reduce((s, r) => s + (r.income || 0), 0);
  const purse = G.aiGold && typeof G.aiGold[fid] === 'number' ? Math.max(0, Math.floor(G.aiGold[fid])) : null;
  return Math.min(purse === null ? Infinity : purse, Math.max(50, Math.min(200, Math.round(inc * 4))));
}

function diploTributeDemandCooldown(fid) {
  const f = _diploRec(fid);
  const turn = (G && G.turn) || 1;
  const cd = (typeof DIPLOMACY_CONSTANTS !== 'undefined'
    && DIPLOMACY_CONSTANTS.demandTributeCooldown) || 12;
  if (!f) return { blocked: false, turnsLeft: 0 };
  const last = f.lastTributeDemandTurn;
  if (typeof last === 'number' && turn < last + cd) {
    return { blocked: true, turnsLeft: last + cd - turn };
  }
  const mod = Array.isArray(f.modifiers)
    ? f.modifiers.find(m => m && m.id === 'tribute_demanded_paid' && m.value < 0)
    : null;
  if (mod && typeof mod.expiresTurn === 'number' && turn < mod.expiresTurn) {
    return { blocked: true, turnsLeft: mod.expiresTurn - turn };
  }
  return { blocked: false, turnsLeft: 0 };
}
// Tribute you send refreshes one record, so while the last stands near full another buys nothing.
function diploTributeCooldown(fid) {
  const f = _diploRec(fid);
  const left = f && typeof f.lastTributeTurn === 'number' ? f.lastTributeTurn + _dc('tributeCooldown', 10) - ((G && G.turn) || 1) : 0;
  return { blocked: left > 0, turnsLeft: Math.max(0, left) };
}

function removeOpinionModifier(fid, id) {
  const f = _diploRec(fid);
  if (!f || !Array.isArray(f.modifiers)) return;
  const before = f.modifiers.length;
  f.modifiers = f.modifiers.filter(m => m.id !== id);
  if (f.modifiers.length !== before) {
    recomputeOpinion(f);
    rebuildLegacyAiRelFromDiplomacy();
  }
}

function _diploHist(f, kind, note) {
  if (!f) return;
  if (!Array.isArray(f.history)) f.history = [];
  f.history.unshift({ turn: (G && G.turn) || 1, kind: kind, note: note || '' });
  if (f.history.length > 20) f.history.length = 20;
}

// ── State machine transitions (diplomacy-rework §2) ─────────────────────────
// The war's state flip. Every caller comes through diploOpenWar (below), which settles the pacts first.
// opts.note: a war already being fought when the campaign opens (diploSeedWar), told by its name, not declared.
function diploEnterWar(fid, aggressor, w, opts) {
  const f = _diploRec(fid);
  if (!f || f.state === 'war') return;
  if (!f.contact) establishContact(fid, 'war', { quiet: true });
  // The peace's flags end with it: a defied ultimatum is answered by this war, a call was made for it.
  f._ultimatumDeclined = null; f._ultimatumSent = null; f._ultimatumCooldownUntil = null;
  f._protectionCalled = null;
  f.state = 'war';
  f.stateUntil = null;
  f.pact = null;                                   // war breaks any pact
  // §5: war revokes military access; armies caught on their land are expelled.
  if (f.militaryAccess) f.militaryAccess = null;
  if (typeof _diploExpelPlayerArmiesFrom === 'function') _diploExpelPlayerArmiesFrom(fid);
  // R7: war throws our envoy out of their court.
  if (typeof diploExpelEnvoysFrom === 'function') diploExpelEnvoysFrom(fid);
  // The war this is a part of (a caller without one — the debug panel — gets a record of its own).
  const pk = II.utils.playerKey();
  if (!w) w = diploWarBetween(pk, fid) || _diploRecordWar(aggressor === pk ? pk : fid, aggressor === pk ? fid : pk);
  // Its goal prices the peace terms: a claim in hand is used automatically, a retaliation counts,
  // anything else is no_cb; their wars price as conquest. The declaration screen stamps its own.
  let _goal = 'no_cb';
  if (aggressor !== pk) _goal = 'conquest';
  else if (f.cb && /claim/.test(String(f.cb.id || ''))) _goal = 'conquest';
  else if (f.cb && f.cb.id === 'retaliation') _goal = 'retaliation';
  f.war = { id: w.id, goal: _goal, cbId: (f.cb && f.cb.id) || null, startedTurn: w.start };
  f.warStart = { turn: w.start };                  // the war's age (the score's ramp, the panel)
  const note = opts && opts.note;
  _diploHist(f, 'declared_war', note || (aggressor === pk ? 'We declared war' : 'They declared war on us'));
  const _warNm = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  if (aggressor !== pk && !note && typeof log === 'function') log('War declared by ' + _warNm + '.', 'ba', 'diplomacy');
  // L3 stat + milestone: only wars the player starts (minors have no _diploRec,
  // so this branch is inherently great-power-only).
  if (aggressor === pk) {
    if (G.stats) G.stats.warsDeclared = (G.stats.warsDeclared || 0) + 1;
    if (typeof recordMilestone === 'function') recordMilestone('War declared on ' + _warNm, 6);
  }
  rebuildLegacyAiRelFromDiplomacy();
}
function diploSignTruce(fid, turns) {
  const f = _diploRec(fid);
  if (!f) return;
  const dur = Math.max(1, turns || 8);
  f.state = 'truce';
  f.stateUntil = ((G && G.turn) || 1) + dur;
  f.pact = null;
  f.war = null;                                    // the war is over —
  f.warStart = null;                               // scoring state goes with it
  _diploHist(f, 'truce_signed', 'Truce for ' + dur + ' turns');
  if (typeof log === 'function') {
    const nm = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
    log('Truce signed with ' + nm + ' (until turn ' + f.stateUntil + ').', 'ev', 'diplomacy');
  }
  if (II.siege) II.siege.liftBarred();   // the war's sieges end with it, not at the turn's end
  if (II.liveDefence) II.liveDefence.recheck();   // …and its attack waiting on a defence card (live-defence.js)
  rebuildLegacyAiRelFromDiplomacy();
}

// ── Wars as records (diplomacy-politics-v2.md §3 point 4, §3.1) ──────────────
// G.diplomacy.wars[id] = { id, start, a, b }: side a opened it. A side = { leader, members, towns, won }:
// its leader, the members who joined it (allies who answered, loyal vassals, a coalition), the towns it
// took from the other side in this war and the battles it won against it. Every pair at war — yours
// (a power's state) or two AI powers' (the faction-vs-faction marker) — belongs to one record. The
// score is the record's ledger; peace between the leaders ends the war for both sides, anyone else
// makes a separate peace; a leader who falls ends it.
function _diploWars() {
  if (!G.diplomacy.wars || typeof G.diplomacy.wars !== 'object') G.diplomacy.wars = {};
  return G.diplomacy.wars;
}
const _wSide = (w, x) => (w.a.leader === x || w.a.members.indexOf(x) >= 0) ? 'a'
  : (w.b.leader === x || w.b.members.indexOf(x) >= 0) ? 'b' : null;
const _wOther = sd => sd === 'a' ? 'b' : 'a';
const _wParties = (w, sd) => [w[sd].leader].concat(w[sd].members);
/** The war x and y fight each other in: the record with them on opposite sides, or null. */
function diploWarBetween(x, y) {
  if (!G || !G.diplomacy) return null;
  const W = _diploWars();
  for (const id in W) {
    const w = W[id], sx = _wSide(w, x), sy = sx && _wSide(w, y);
    if (sx && sy && sx !== sy) return w;
  }
  return null;
}
/** Every war x fights in. */
function diploWarsOf(x) {
  return Object.values(_diploWars()).filter(w => _wSide(w, x));
}
/** x's part in war w: 'leader', 'member', or null. */
function diploWarRole(w, x) {
  const sd = w && _wSide(w, x);
  return !sd ? null : w[sd].leader === x ? 'leader' : 'member';
}
/** A new record (no state flips): a opened it on b. */
function _diploRecordWar(a, b) {
  const W = _diploWars(), turn = (G && G.turn) || 1;
  let id = 'war_' + turn + '_' + a + '_' + b, n = 1;
  while (W[id]) id = 'war_' + turn + '_' + a + '_' + b + '_' + (++n);
  return (W[id] = { id, start: turn, a: { leader: a, members: [], towns: 0, won: 0 }, b: { leader: b, members: [], towns: 0, won: 0 } });
}
/** Bound to each other: a pact or a truce (yours, or two AI powers' truce), a guarantee, a liege and
 *  its subject, two subjects of one liege. Such a pair is never put at war by a side's joining. */
function _diploBound(x, y) {
  const pk = II.utils.playerKey();
  const S = G.diplomacy.subjects || {};
  if ((S[x] && S[x].liege === y) || (S[y] && S[y].liege === x)) return true;
  if (S[x] && S[y] && S[x].liege === S[y].liege) return true;
  if (x === pk || y === pk) {
    const f = _diploRec(x === pk ? y : x);
    return !!(f && (_DIPLO_PACTS.indexOf(f.state) >= 0 || f.state === 'vassal' || f.guarantee));
  }
  return diploFvFState(x, y) === 'truce';
}
/** x and y at war, pairwise: your record of a power, or the AI pair's marker. */
function _diploPairWar(x, y, opener, w) {
  const pk = II.utils.playerKey();
  if (x === pk || y === pk) {
    const o = x === pk ? y : x;
    diploEnterWar(o, opener === pk ? pk : (opener === 'ai' ? 'ai' : o), w);
  } else {
    diploMarkFactionWar(x, y, 'called to arms');
  }
}
/** x and y at peace, pairwise, under a truce of `turns`. */
function _diploPairTruce(x, y, turns) {
  const pk = II.utils.playerKey();
  if (x === pk || y === pk) {
    const fo = _diploRec(x === pk ? y : x);
    if (fo && fo.state === 'war') diploSignTruce(x === pk ? y : x, turns);
    return;
  }
  if (diploFvFState(x, y) !== 'war') return;
  diploSetFvF(x, y, 'truce');
  const D = G.diplomacy, until = ((G && G.turn) || 1) + turns;
  if (!D.fvfTruceUntil) D.fvfTruceUntil = {};
  D.fvfTruceUntil[x + ':' + y] = D.fvfTruceUntil[y + ':' + x] = until;
  if (D.fvfSince) { delete D.fvfSince[x + ':' + y]; delete D.fvfSince[y + ':' + x]; }
}
/** A new war: `a` opens it on `b` (opener 'ai' for an AI's declaration on you). Your loyal vassals
 *  take your side. */
function _diploNewWar(a, b, opener) {
  const w = _diploRecordWar(a, b);
  _diploPairWar(a, b, opener || a, w);
  const pk = II.utils.playerKey();
  if (a === pk || b === pk) _diploVassalsJoin(w, _wSide(w, pk));
  return w;
}
/** x joins war w on side sd: at war with every party on the other side. */
function _diploJoinWar(w, x, sd) {
  if (_wSide(w, x)) return;
  w[sd].members.push(x);
  _wParties(w, _wOther(sd)).forEach(y => _diploPairWar(x, y, x, w));
  if (x === II.utils.playerKey()) _diploVassalsJoin(w, sd);
}
/** Your vassals at loyalty 40 or more take your side as the war opens (diplomacy-subjugation §6);
 *  falling under it later doesn't pull them out. One bound to the other side stays home. */
function _diploVassalsJoin(w, sd) {
  const pk = II.utils.playerKey(), S = G.diplomacy.subjects || {};
  for (const sid in S) {
    const v = S[sid];
    if (!v || v.liege !== pk || v.type !== 'vassal' || v.exempt || (v.loyalty != null && v.loyalty < 40) || _wSide(w, sid)) continue;
    const foes = _wParties(w, _wOther(sd));
    if (foes.some(y => y === sid || _diploBound(sid, y))) continue;
    w[sd].members.push(sid);
    foes.forEach(y => diploMarkFactionWar(sid, y, 'liege_war'));
  }
}
/** The war ends: a truce between every pair across the sides (`skip`: a power whose pair with you
 *  takes none — made your vassal, or fallen). The side attacked keeps a claim on the one that opened
 *  it, past the truce (D20). */
function _diploEndWar(w, turns, skip) {
  const pk = II.utils.playerKey();
  _wParties(w, 'a').forEach(x => _wParties(w, 'b').forEach(y => {
    if (!((x === pk && y === skip) || (y === pk && x === skip))) _diploPairTruce(x, y, turns);
  }));
  if (_wSide(w, pk) === 'b' && w.a.leader !== skip) _diploGrantRetaliation(w.a.leader, turns);
  delete _diploWars()[w.id];
}
/** x leaves war w (a separate peace, or its fall — `gone`): truces with the other side, and the war
 *  goes on without it. If x led its side, the war ends. */
function _diploLeaveWar(w, x, turns, gone) {
  const sd = _wSide(w, x);
  if (!sd) return;
  if (w[sd].leader === x) { _diploEndWar(w, turns, gone ? x : null); return; }
  w[sd].members = w[sd].members.filter(m => m !== x);
  if (!gone) {
    _wParties(w, _wOther(sd)).forEach(y => _diploPairTruce(x, y, turns));
    if (x === II.utils.playerKey() && sd === 'b') _diploGrantRetaliation(w.a.leader, turns);
  }
}
function _diploGrantRetaliation(fid, truceTurns) {
  const f = _diploRec(fid);
  if (!f) return;
  const turn = (G && G.turn) || 1, until = turn + truceTurns + _dc('retaliationAfterTruce', 10);
  // A longer claim already held stands (a forged one): the retaliation never overwrites it.
  if (f.cb && (f.cb.expiresTurn == null || f.cb.expiresTurn >= until)) return;
  f.cb = { id: 'retaliation', label: 'Retaliation', expiresTurn: until };
}
/** Your war with fid ends — the whole war when you both lead your sides; otherwise the one of you who
 *  doesn't lead makes a separate peace. `vassal`: fid's own pair takes no truce (it kneels). */
function diploMakePeace(fid, turns, vassal) {
  const pk = II.utils.playerKey();
  const w = diploWarBetween(pk, fid);
  if (II.reactions && (w || (_diploRec(fid) || {}).state === 'war')) II.reactions.peace(fid);   // the veterans' due (events-reactions.js)
  if (!w) { const f = _diploRec(fid); if (f && f.state === 'war' && !vassal) diploSignTruce(fid, turns); return; }
  const rp = diploWarRole(w, pk), rf = diploWarRole(w, fid);
  if (rp === 'leader' && rf === 'leader') _diploEndWar(w, turns, vassal ? fid : null);
  else if (rf === 'member') _diploLeaveWar(w, fid, turns);
  else _diploLeaveWar(w, pk, turns);
  if (II.subjects) II.subjects.tidy();   // your subjects sent at its cities turn home
}
/** The peace terms you may offer fid: every term between the two leaders; a separate peace (white or
 *  reparations) with a member, or with their leader when you are a member; a white peace between two
 *  members (the user, 2026-12-14: C31 — the member who makes it leaves the war). */
function diploPeaceTermsFor(fid) {
  const pk = II.utils.playerKey();
  const w = diploWarBetween(pk, fid);
  // A Protection war returns what they took with every term; 'walk_away' ends it without (diploRestoreDue).
  const walk = diploRestoreDue(fid).length ? ['walk_away'] : [];
  const all = ['white', 'reparations', 'cede', 'release_client', 'vassalize'].concat(walk);
  if (!w) return all;
  const rp = diploWarRole(w, pk), rf = diploWarRole(w, fid);
  if (rp === 'leader' && rf === 'leader') return all;
  if (rp === 'member' && rf === 'member') return ['white'].concat(walk);
  return ['white', 'reparations'].concat(walk);
}
/** fid's towns beside yours. */
function _diploBorderTowns(fid) {
  const pk = II.utils.playerKey();
  return G.regions.filter(r => r && !r.isSea && r.owner === fid && adj(r.id).some(nId => { const n = R(nId); return n && n.owner === pk; }));
}
/** The towns fid may cede at a peace: its border towns but its capital. All it ever offers; its capital is only
 *  yours to demand (diploCedableCapital), at the dearer cede_capital. */
function diploCedableTowns(fid) {
  const cap = factionCapitalRegion(fid), back = diploRestoreDue(fid).map(d => d.r.id);   // (a client's go back to it)
  return _diploBorderTowns(fid).filter(r => !(cap && r.id === cap.id) && back.indexOf(r.id) < 0);
}
/** fid's capital, when it borders yours: a peace may take it at cede_capital. */
function diploCedableCapital(fid) {
  const cap = factionCapitalRegion(fid);
  return cap && _diploBorderTowns(fid).some(r => r.id === cap.id) ? cap : null;
}
/** A battle (actions.recordBattle, the one way in): the winner's side in their war counts it. */
function diploNoteBattle(att, def, win) {
  if (!att || !def || !G || !G.diplomacy) return;
  const w = diploWarBetween(att, def);
  if (w) w[_wSide(w, win === 'att' ? att : def)].won++;
}
/** A town changed hands between two sides at war: the taker's side counts it. */
function _diploNoteTown(prev, next) {
  const w = prev && next && diploWarBetween(prev, next);
  if (w) w[_wSide(w, next)].towns++;
}
/** Every pair at war has its record and every record still fights: the turn's end, and a save from
 *  before the records (its wars start their ledgers fresh). */
function _diploHealWars() {
  const D = G.diplomacy, W = _diploWars(), pk = II.utils.playerKey();
  for (const id in W) {
    const w = W[id];
    if (!diploAtWar(w.a.leader, w.b.leader)) { delete W[id]; continue; }
    ['a', 'b'].forEach(sd => {
      w[sd].members = w[sd].members.filter(m => _wParties(w, _wOther(sd)).some(y => diploAtWar(m, y)));
    });
  }
  for (const fid in D.factions) {
    const f = D.factions[fid];
    if (!f || f.state !== 'war' || diploWarBetween(pk, fid)) continue;
    const theirs = Array.isArray(f.history) && f.history.some(h => h.kind === 'declared_war' && /they/i.test(h.note || ''));
    const w = theirs ? _diploRecordWar(fid, pk) : _diploRecordWar(pk, fid);
    w.start = (f.warStart && f.warStart.turn) || (f.war && f.war.startedTurn) || w.start;
    if (f.war) f.war.id = w.id; else f.war = { id: w.id, goal: theirs ? 'conquest' : 'no_cb', cbId: null, startedTurn: w.start };
    f.warStart = { turn: w.start };
  }
  const FvF = D.factionVsFaction || {};
  Object.keys(FvF).forEach(k => {
    if (FvF[k] !== 'war') return;
    const p = k.split(':');
    if (p.length !== 2 || p[0] > p[1] || p[0] === pk || p[1] === pk || diploWarBetween(p[0], p[1])) return;
    // your vassal fighting your enemy: a member of your side of that war
    const S = D.subjects || {};
    const vs = S[p[0]] && S[p[0]].liege === pk ? p[0] : S[p[1]] && S[p[1]].liege === pk ? p[1] : null;
    const yours = vs && diploWarBetween(pk, vs === p[0] ? p[1] : p[0]);
    if (yours) { yours[_wSide(yours, pk)].members.push(vs); return; }
    const w = _diploRecordWar(p[0], p[1]);
    w.start = (D.fvfSince && D.fvfSince[k]) || w.start;
  });
}

// ── The call to arms (diplomacy-politics-v2.md §3, Allies) ───────────────────
/** An ally's chance to answer: when you are attacked ('defend') or when you ask ('join'). Warm allies
 *  answer readily; one already fighting elsewhere less so. */
function _diploAllyChance(fid, why) {
  const f = _diploRec(fid);
  if (!f) return 0;
  let ch = (why === 'defend' ? _dc('allyDefendBase', 0.6) : _dc('allyJoinBase', 0.45)) + ((f.opinion || 0) - 60) / 100;
  if (diploWarsOf(fid).length) ch -= 0.15;
  return Math.max(0.1, Math.min(0.9, ch));
}
/** Attacked: your allies are called. One bound to the attacker's side is not; one that won't fight
 *  breaks the alliance. */
function _diploCallAllies(w) {
  const pk = II.utils.playerKey(), sd = _wSide(w, pk);
  if (!sd) return;
  const foes = _wParties(w, _wOther(sd));
  for (const oid in G.diplomacy.factions) {
    const f = G.diplomacy.factions[oid];
    if (!f || f.state !== 'alliance' || f.fallen || _wSide(w, oid)) continue;
    if (foes.some(y => y === oid || _diploBound(oid, y))) continue;
    if (Math.random() < _diploAllyChance(oid, 'defend')) {
      _diploJoinWar(w, oid, sd);
      _diploHist(f, 'answered_call', 'Answered our call to arms');
      if (typeof log === 'function') log(_diploName(oid) + ' answers the call to arms against ' + _diploName(w[_wOther(sd)].leader) + '.', 'go', 'diplomacy');
    } else {
      f.state = 'peace'; f.stateUntil = null; f.pact = null;
      removeOpinionModifier(oid, 'active_alliance');
      _diploHist(f, 'alliance_broken', 'They would not fight beside us');
      if (typeof log === 'function') log(_diploName(oid) + ' will not fight beside us — the alliance is broken.', 'wa', 'diplomacy');
    }
  }
}
/** The wars ally fid could join on your side: those you lead where it is bound to no one opposite. */
function _diploCallableWars(fid) {
  const pk = II.utils.playerKey();
  return diploWarsOf(pk).filter(w => diploWarRole(w, pk) === 'leader' && !_wSide(w, fid)
    && !_wParties(w, _wOther(_wSide(w, pk))).some(y => y === fid || _diploBound(fid, y)));
}
/** You ask an ally to join your wars: { chance, why }. Shown on the verb, as passage shows its odds. */
function diploCallToArmsChance(fid) {
  const f = _diploRec(fid);
  if (!f || f.state !== 'alliance') return { chance: 0, why: 'Not allied' };
  if (!_diploCallableWars(fid).length) {
    const pk = II.utils.playerKey(), wars = diploWarsOf(pk);
    return { chance: 0, why: !wars.length ? 'Not at war'
      : wars.every(w => _wSide(w, fid) === _wSide(w, pk)) ? 'At your side'
      : wars.some(w => diploWarRole(w, pk) === 'leader') ? 'Bound to your enemy' : 'Not your war to call' };
  }
  const turn = (G && G.turn) || 1;
  if (f._callRefusedUntil && turn < f._callRefusedUntil) return { chance: 0, why: 'Refused · ' + (f._callRefusedUntil - turn) + 't' };
  return { chance: _diploAllyChance(fid, 'join'), why: '' };
}
/** The roll: they join every war you lead that they can, or refuse — the alliance stands. */
function diploCallToArms(fid) {
  const c = diploCallToArmsChance(fid);
  if (!c.chance) return { ok: false, why: c.why };
  const f = _diploRec(fid);
  if (Math.random() < c.chance) {
    _diploCallableWars(fid).forEach(w => _diploJoinWar(w, fid, _wSide(w, II.utils.playerKey())));
    _diploHist(f, 'answered_call', 'Joined our war');
    if (typeof log === 'function') log(_diploName(fid) + ' answers the call to arms and marches with us.', 'go', 'diplomacy');
    return { ok: true, joined: true };
  }
  f._callRefusedUntil = ((G && G.turn) || 1) + _dc('callRefusalTurns', 5);
  _diploHist(f, 'refused_call', 'Declined our call to arms');
  if (typeof log === 'function') log(_diploName(fid) + ' declines the call to arms — not this war.', 'wa', 'diplomacy');
  return { ok: true, joined: false };
}
// ── Shared name/region helpers ───────────────────────────────────────────────
// (The subject registry + lifecycle, Demand Clientage, and access/transit were
// split into diplomacy-subjects.js — D4. That file loads right after this one
// and shares these globals + the II.diplomacy namespace.)
function _diploCountRegions(fid) {
  if (typeof G === 'undefined' || !G || !Array.isArray(G.regions)) return 0;
  let n = 0;
  for (const r of G.regions) if (r && r.owner === fid && !r.isSea) n++;
  return n;
}
function _diploName(fid) {
  return (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
}

// ── War score + peace terms (diplomacy-subjugation §3/§4) ────────────────────
// One engine: the player's terms picker, AI counter-offers, and ultimatum
// outcomes all price through diploWarScore + diploPeaceTermCost — no parallel
// acceptance math. Tunables live in data-game.js §22 DIPLOMACY_CONSTANTS.
function _dc(key, def) {
  const DC = (typeof DIPLOMACY_CONSTANTS !== 'undefined') ? DIPLOMACY_CONSTANTS : null;
  return (DC && DC[key] != null) ? DC[key] : def;
}
function _diploBlocOf(fid) {
  ensureDiplomacyState();
  const bloc = [fid];
  const S = G.diplomacy.subjects;
  for (const sid in S) if (S[sid] && S[sid].liege === fid) bloc.push(sid);
  return bloc;
}
// Bloc strength = liege + subjects (subjugation genuinely makes you scarier).
function _diploBlocStrength(fid) {
  const bloc = _diploBlocOf(fid);
  let troops = 0, income = 0, provinces = 0;
  if (G && Array.isArray(G.regions)) {
    for (const r of G.regions) {
      if (!r || r.isSea || bloc.indexOf(r.owner) === -1) continue;
      troops += (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0);
      income += (r.income || 0);
      provinces += 1;
    }
  }
  if (G && G.armies) {
    for (const id in G.armies) {
      const a = G.armies[id];
      if (!a || a.naval) continue;
      const af = a.faction || II.utils.playerKey();
      if (bloc.indexOf(af) === -1) continue;
      troops += (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
    }
  }
  const strength = troops * _dc('powerTroopWeight', 2)
    + income * _dc('powerIncomeWeight', 1)
    + provinces * _dc('powerProvinceWeight', 8);
  return { troops, income, provinces, strength };
}

// The one strength number every gate, score and UI verdict reads.
function diploPowerRatio(fid) {
  const mine = _diploBlocStrength(II.utils.playerKey());
  const theirs = _diploBlocStrength(fid);
  const ratio = theirs.strength > 0 ? mine.strength / theirs.strength : 99;
  return { mine, theirs, ratio };
}
function diploStrengthVerdict(fid) {
  const r = diploPowerRatio(fid).ratio;
  if (r >= _dc('verdictDominant', 2)) return 'dominant';
  if (r <= _dc('verdictOutmatched', 0.7)) return 'outmatched';
  return 'even';
}

// Your war score vs fid: −100..+100. Positive = you can dictate terms. Terms are earned by winning
// battles and towns in this war and sustaining it — a turn-1 city grab can no longer dictate peace.
function diploWarScore(fid) {
  const f = _diploRec(fid);
  if (!f || f.state !== 'war') return 0;
  const p = diploWarScoreParts(fid);
  return p ? p.score : 0;
}
/** The war's own ledger, in the parts the war card's ? shows: towns your side took from theirs in this
 *  war, less theirs from yours; the battles your side won against theirs, less theirs (D18) — a conquest
 *  elsewhere, a recruitment or a rebellion moves nothing; a long war's drag; your exhaustion. `cap`: a
 *  young war's ceiling on a positive score (null once it has run its ramp). */
function diploWarScoreParts(fid) {
  const pk = II.utils.playerKey();
  const w = diploWarBetween(pk, fid);
  if (!w) return null;
  const S = w[_wSide(w, pk)], O = w[_wOther(_wSide(w, pk))];
  const towns = (S.towns - O.towns) * _dc('warScoreRegionWeight', 10);
  const fieldCap = _dc('warScoreArmyWeight', 40);
  const field = Math.max(-fieldCap, Math.min(fieldCap, (S.won - O.won) * _dc('warScoreBattleWeight', 6)));
  const turns = ((G && G.turn) || 1) - (w.start || 1);
  const dragAfter = _dc('warScoreDragAfterTurns', 10);
  const time = turns > dragAfter ? -(turns - dragAfter) * _dc('warScoreDragPerTurn', 2) : 0;
  const exhaustion = -Math.floor(((G && G.warExhaustion) || 0) / _dc('warScoreWePerPoint', 5));
  // You cannot dictate terms in the opening turns, however hard you hit; collapsing fast still reads as
  // collapse.
  const ramp = _dc('warScoreRampTurns', 8);
  const cap = ramp > 0 && turns < ramp ? (turns / ramp) * 100 : null;
  let score = towns + field + time + exhaustion;
  if (score > 0 && cap != null) score = Math.min(score, cap);
  return { towns, field, time, exhaustion, cap, turns, ramp, score: Math.max(-100, Math.min(100, Math.round(score))) };
}

// Cost of a peace term vs fid: ladder → war-goal discount → doctrine stubbornness. `goal`: priced under that
// war goal (the declaration's card), not the war's; '' for none.
function diploPeaceTermCost(fid, term, goal) {
  const ladder = _dc('termLadder', { white: 0, reparations: 25, cede: 45, vassalize: 75 });
  const walk = term === 'walk_away';                 // (a white peace that returns nothing)
  if (walk) term = 'white';
  let cost = (ladder[term] != null) ? ladder[term] : 999;
  const f = _diploRec(fid);
  if (goal === undefined) goal = f && f.war && f.war.goal;
  const gd = _dc('goalDiscounts', {})[goal];
  if (gd && gd[term] != null) cost = gd[term];
  let pat = 0.5;
  if (typeof AI_DOCTRINES !== 'undefined' && II.utils.aiDoctrineFor(fid) && II.utils.aiDoctrineFor(fid).identity
      && typeof II.utils.aiDoctrineFor(fid).identity.peaceAcceptThreshold === 'number') {
    pat = II.utils.aiDoctrineFor(fid).identity.peaceAcceptThreshold;
  }
  cost = Math.round(cost * (1 + (_dc('stubbornnessPivot', 0.5) - pat)));
  // A Protection war: every term returns what they took from your client, its flat price on top.
  if (!walk && diploRestoreDue(fid, goal).length) cost += _dc('restorePrice', 15);
  return Math.max(0, cost);
}

/** What reparations from fid come to: the term's number, on its offer too. */
function diploReparationsGold(fid) {
  return Math.max(_dc('reparationsMin', 80),
    Math.min(_dc('reparationsMax', 300), Math.round(_diploBlocStrength(fid).income * _dc('reparationsIncomeMult', 4))));
}

// Offer terms. Deterministic: accepted iff warScore ≥ cost. Applying terms goes
// through the existing funnels (gainGold / captureRegion / signTruce / vassal).
function diploOfferPeaceTerms(fid, terms) {
  terms = terms || { type: 'white' };
  const f = _diploRec(fid);
  if (!f || f.state !== 'war') return { ok: false, reason: 'not_at_war', score: 0, cost: 0 };
  if (diploPeaceTermsFor(fid).indexOf(terms.type) < 0) return { ok: false, reason: 'term', score: 0, cost: 0 };
  const score = diploWarScore(fid);
  const cap = terms.type === 'cede' ? diploCedableCapital(fid) : null;
  const atCapital = !!(cap && cap.id === terms.regionId);
  const cost = diploPeaceTermCost(fid, atCapital ? 'cede_capital' : terms.type);
  if (score < cost) return { ok: false, reason: 'score', score, cost };

  // The war as the peace finds it (its record goes with the war): the peace's card tells its story.
  const w = diploWarBetween(II.utils.playerKey(), fid);
  // walk_away: a white peace that gives nothing back; any other term returns what they took from your client first.
  const walk = terms.type === 'walk_away';
  if (walk) terms = Object.assign({}, terms, { type: 'white' });
  const outcome = { ok: true, score, cost, type: terms.type, gold: 0, regionName: null, truceUntil: null, war: w ? JSON.parse(JSON.stringify(w)) : null, restored: [] };
  if (!walk) {
    diploRestoreDue(fid).forEach(d => {
      const L = _diploWardLosses(fid).find(x => x.ward === d.ward);
      outcome.restored.push({ town: d.r.name, to: d.ward });
      _diploRestoreTown(L, d.r);
    });
  }
  if (terms.type === 'reparations') {
    const gold = diploReparationsGold(fid);
    if (typeof actions !== 'undefined' && actions.gainGold) actions.gainGold(gold, 'reparations');
    if (G.aiGold && typeof G.aiGold[fid] === 'number') G.aiGold[fid] = Math.max(0, G.aiGold[fid] - gold);
    if (typeof log === 'function') log(_diploName(fid) + ' pays ' + gold + ' Au in war reparations.', 'ev', 'diplomacy');
    outcome.gold = gold;
    diploMakePeace(fid, 8);
  } else if (terms.type === 'cede') {
    const r = atCapital ? cap : diploCedableTowns(fid).find(t => t.id === terms.regionId);
    if (!r) return { ok: false, reason: 'bad_region', score, cost };
    _diploQuietCapture = true;
    if (typeof actions !== 'undefined' && actions.captureRegion) actions.captureRegion(terms.regionId, II.utils.playerKey());
    _diploQuietCapture = false;
    if (typeof log === 'function') log(_diploName(fid) + ' cedes ' + r.name + ' to us.', 'ev', 'diplomacy');
    outcome.regionName = r.name;
    diploMakePeace(fid, 8);
  } else if (terms.type === 'release_client') {
    // §8b counterplay: pry a client out of their sphere at the peace table.
    const cid = terms.clientId;
    if (!cid || !G.diplomacy.subjects[cid] || G.diplomacy.subjects[cid].liege !== fid) {
      return { ok: false, reason: 'bad_client', score, cost };
    }
    delete G.diplomacy.subjects[cid];
    if (typeof log === 'function') log(_diploName(cid) + ' is released from ' + _diploName(fid) + '’s sphere.', 'ev', 'diplomacy');
    outcome.regionName = _diploName(cid);
    diploMakePeace(fid, 8);
  } else if (terms.type === 'vassalize') {
    diploMakePeace(fid, 8, true);                  // the war ends; their own pair kneels, no truce
    diploMakeVassal(fid, II.utils.playerKey());
    diploAddAE('vassal', 1, diploCultureOf(fid));
  } else {
    diploMakePeace(fid, 8);                        // white peace
  }
  _diploDeed(terms.type === 'white' ? 'peaceWhite' : 'peaceGains', 'The peace with ' + _diploName(fid));
  const fAfter = _diploRec(fid);
  outcome.truceUntil = (fAfter && typeof fAfter.stateUntil === 'number') ? fAfter.stateUntil : null;
  // Peace pays exhaustion back — the WE loop closes instead of spiraling.
  const relief0 = _dc('peaceWeRelief', {})[terms.type];
  const relief = relief0 != null ? relief0 : 8;
  if (G && typeof G.warExhaustion === 'number') {
    outcome.weBefore = G.warExhaustion;
    G.warExhaustion = Math.max(0, G.warExhaustion - relief);
    outcome.weAfter = G.warExhaustion;
  }
  return outcome;
}

const _DIPLO_PACT_WORD = { nap: 'Non-aggression pact', trade: 'Trade agreement', alliance: 'Alliance', truce: 'Truce' };
/** A pact served to its end, or renewed at it: a word kept, remembered for good (diplomacy-v3.md §3.1). */
function _diploKeptWord(fid) {
  const f = _diploRec(fid), kept = f && (f.modifiers || []).find(m => m.id === 'kept_word');
  addOpinionModifier(fid, { id: 'kept_word', label: 'They kept their word', decayPerTurn: 0, expiresTurn: null,
    value: Math.min(_dc('keptWordMax', 15), (kept ? kept.value : 0) + _dc('keptWordOpinion', 5)) });
}
function diploPactExpire(fid) {
  const f = _diploRec(fid);
  if (!f) return;
  const was = f.state;
  f.state = (f.opinion < -40) ? 'cold_war' : 'peace';
  f.stateUntil = null;
  f.pact = null;
  // The pact's standing opinion bonus dies with the pact.
  removeOpinionModifier(fid, 'active_nap');
  removeOpinionModifier(fid, 'active_trade');
  removeOpinionModifier(fid, 'active_alliance');
  _diploKeptWord(fid);
  const word = _DIPLO_PACT_WORD[was] || was || 'Pact';
  _diploHist(f, 'pact_expired', word + ' ended');
  if (typeof log === 'function') {
    const nm = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
    log(nm + ' — ' + word.toLowerCase() + ' has ended.', 'wa', 'diplomacy');
  }
  rebuildLegacyAiRelFromDiplomacy();
}
function diploBreakAlliance(fid) {
  const f = _diploRec(fid);
  if (!f) return;
  f.state = f.trade ? 'trade' : 'peace';             // a trade signed under the alliance outlives it
  f.stateUntil = null;
  f.pact = f.trade ? { type: 'trade', turnsLeft: 999 } : null;
  removeOpinionModifier(fid, 'active_alliance');
  addOpinionModifier(fid, { id: 'broken_alliance', label: 'We broke our alliance',
    value: -30, decayPerTurn: 1, expiresTurn: null });
  diploAddAE('allianceBroken');
  _diploHist(f, 'alliance_broken', 'Alliance broken');
  rebuildLegacyAiRelFromDiplomacy();
}

// ── History (docs/features/Implemented/diplomacy-v3.md §7) ───────────────────────────────
// HISTORICAL_TIES (data-world.js): two powers' old rivalry or friendship, both ways.
let _diploTies = null;
II.startDates.onChange(() => { _diploTies = null; });
/** Two powers' history: { value, label }, or null for none. */
function diploHistoryBetween(a, b) {
  if (!_diploTies) {
    _diploTies = {};
    (typeof HISTORICAL_TIES !== 'undefined' ? HISTORICAL_TIES : []).forEach(([x, y, value, label]) => {
      _diploTies[x + ':' + y] = _diploTies[y + ':' + x] = { value, label };
    });
  }
  return (a && b && _diploTies[a + ':' + b]) || null;
}
/** What a power thinks of you before anything happens between you: its history with your people, standing
 *  for good; or, with none, the strangers' little distrust, soon gone. On first contact, and for a power the
 *  campaign starts in contact with (opening.js). */
function diploSeedHistory(fid) {
  const h = diploHistoryBetween(fid, II.utils.playerKey());
  removeOpinionModifier(fid, 'history');
  removeOpinionModifier(fid, 'strangers');
  if (h) addOpinionModifier(fid, { id: 'history', label: h.label, value: h.value, decayPerTurn: 0, expiresTurn: null });
  else addOpinionModifier(fid, { id: 'strangers', label: 'Strangers', value: _dc('strangersOpinion', -5),
    decayPerTurn: _dc('strangersFade', 0.5), expiresTurn: null });
}
/** Between two AI powers: how much more (over 1) or less (under 1) a host of a's wants a town of b's. */
function diploHistoryTargetMult(a, b) {
  const h = diploHistoryBetween(a, b), k = _dc('historyAi', {});
  if (!h) return 1;
  return h.value < 0 ? 1 - h.value * (k.rivalTarget || 0) : 1 / (1 + h.value * (k.friendTarget || 0));
}
/** Between two AI powers: their war's chance to settle each turn, times this. */
function _diploSettleMult(a, b) {
  const h = diploHistoryBetween(a, b), k = _dc('historyAi', {});
  if (!h) return 1;
  return h.value < 0 ? Math.max(0.3, 1 + h.value * (k.rivalSettle || 0)) : 1 + h.value * (k.friendSettle || 0);
}

// ── First contact (diplomacy-rework §3) ─────────────────────────────────────
// opts.quiet: met across a battle line (a call, a coalition) — no embassy, no gifts.
// opts.known: known before the campaign opens (_diploMeetOfOld) — quiet, and no first meeting to tell.
function establishContact(fid, reason, opts) {
  const f = _diploRec(fid);
  if (!f || f.contact) return false;
  // Only great powers carry a doctrine/diplomacy record; tribes never "meet".
  if (typeof AI_DOCTRINES !== 'undefined' && !II.utils.aiDoctrineFor(fid)) return false;
  const known = !!(opts && opts.known);
  f.contact = true;
  f.contactTurn = (G && G.turn) || 1;
  if (f.state === 'neutral' || !f.state) f.state = 'peace';
  diploSeedHistory(fid);
  _diploHist(f, 'first_contact', known ? 'Known of old' : 'First contact (' + (reason || 'border') + ')');
  const nm = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  const quiet = known || !!(opts && opts.quiet);
  if (!quiet && II.reactions) II.reactions.contact(fid);   // their envoys: a reaction's card (events-reactions.js)
  if (!known && typeof log === 'function') log('First contact with ' + nm + (quiet ? '.' : '. Their envoys arrive in ' + II.flavour.playerCapitalName() + '.'), 'ev', 'diplomacy');
  // Phase 8: an Embassy gift event introduces the faction (small +3).
  if (!quiet && typeof diploQueueEvent === 'function') {
    diploQueueEvent({ factionId: fid, kind: 'embassy' });
  }
  recomputeOpinion(f);
  rebuildLegacyAiRelFromDiplomacy();
  return true;
}

/** A new campaign: the powers you share a history with (HISTORICAL_TIES, data-world.js §4b) you know already, met
 *  quietly, their capitals on your map (docs/features/Implemented/faction-starts.md). Before the border sweep, so none
 *  of them sends envoys as a stranger would. `ofOld`: it has not met you in person yet (diploMetAge). */
function _diploMeetOfOld() {
  const pk = II.utils.playerKey();
  (typeof HISTORICAL_TIES !== 'undefined' ? HISTORICAL_TIES : []).forEach(([x, y]) => {
    if (x !== pk && y !== pk) return;
    const fid = x === pk ? y : x;
    if (!establishContact(fid, 'of old', { known: true })) return;
    _diploRec(fid).ofOld = true;
    const cap = factionCapitalRegion(fid);
    if (cap && II.fog && II.fog.reveal) II.fog.reveal(cap.id, { ring: false });
  });
}

/** Turns since a power met you. One known of old counts from the turn your lands or armies first touched (metTurn, the
 *  sweep below), and until then it has not met you: an old grudge from across the world is no war (faction-starts.md). */
function diploMetAge(f) {
  const turn = (G && G.turn) || 1;
  if (f.ofOld && f.metTurn == null) return -1;
  return turn - (f.metTurn != null ? f.metTurn : (f.contactTurn || turn));
}

// One rule. You meet a power when anything of yours is on or next to anything of theirs, and "anything of a
// side's" is one list, the same for you and for them (_diploPresence): its land, its clients' and vassals' land,
// its armies and its fleets. So every kind counts both ways (their client at your border as yours at theirs),
// and a new kind is added there once. The sweep runs wherever the map is drawn again (refresh, sidebar.js), at
// the turn's end and at the launch: no march, capture or oath has to remember to ask. A power that deals with
// you (a claim on them, a card from them) is met by the dealing (_diploMeetBy).

/** Whose side an owner or a host stands on: a client's or vassal's liege, else its own. */
function _diploSideOf(owner) {
  const s = owner && G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[owner];
  return (s && s.liege) || owner || null;
}

/** Everything of every side's on the map, a power's own before its subjects': { tile, side, who, host }. */
function _diploPresence() {
  const pk = II.utils.playerKey(), out = [];
  for (const r of G.regions) if (r && !r.isSea && r.owner) out.push({ tile: String(r.id), side: _diploSideOf(r.owner), who: r.owner, host: false });
  for (const a of Object.values(G.armies || {})) {
    if (!a || a.locationId == null) continue;
    const who = a.faction || pk;
    out.push({ tile: String(a.locationId), side: _diploSideOf(who), who: who, host: true });
  }
  return out.sort((x, y) => (x.who !== x.side) - (y.who !== y.side));
}

/** The history's words for how you met. */
function _diploMetHow(mine, theirs, fid) {
  if (mine.who !== II.utils.playerKey()) return 'through ' + _diploName(mine.who);
  if (theirs.who !== fid) return 'through ' + _diploName(theirs.who);
  return theirs.host ? 'encounter' : 'border';   // met their host, or their land
}

function diploSweepContact() {
  if (typeof G === 'undefined' || !G || !G.diplomacy || !G.diplomacy.factions || !Array.isArray(G.regions)) return;
  const pk = II.utils.playerKey();
  // the unmet, and those known of old you have not met in person: these meet you now with no first contact to tell
  const unmet = _diploFactionIds().filter(fid => { const f = fid !== pk && _diploRec(fid); return f && (!f.contact || (f.ofOld && f.metTurn == null)); });
  if (!unmet.length) return;
  const meet = (fid, mine, p) => {
    const f = _diploRec(fid);
    if (f.contact) { f.metTurn = (G && G.turn) || 1; return true; }
    return establishContact(fid, _diploMetHow(mine, p, fid));
  };
  const all = _diploPresence(), near = {};   // tile → the thing of yours on or next to it, your own before a subject's
  for (const p of all) {
    if (p.side !== pk) continue;
    for (const id of [p.tile].concat(adj(p.tile).map(String))) if (!near[id] || (near[id].who !== pk && p.who === pk)) near[id] = p;
  }
  for (const p of all) {
    const mine = near[p.tile];
    if (!mine || p.side === pk) continue;
    for (const fid of p.who === p.side ? [p.who] : [p.who, p.side]) {   // a subject that is a power is met too
      const k = unmet.indexOf(fid);
      if (k >= 0 && meet(fid, mine, p)) unmet.splice(k, 1);
    }
    if (!unmet.length) return;
  }
}

/** A power that deals with you, a claim you hold on them or a card from them, is one you know: met then, quietly
 *  (the dealing is their introduction, no envoys). */
function _diploMeetBy(fid, why) {
  const f = fid && fid !== II.utils.playerKey() ? _diploRec(fid) : null;
  if (f && !f.contact) establishContact(fid, why, { quiet: true });
}

// ── Per-turn decay/recompute (diplomacy-rework §7 — the actual fix) ──────────
function _diploTickModifiers(f) {
  if (!f || !Array.isArray(f.modifiers)) return;
  const turn = (G && G.turn) || 1;
  const keep = [];
  for (const m of f.modifiers) {
    if (typeof m.expiresTurn === 'number' && turn >= m.expiresTurn) continue;
    const d = m.decayPerTurn || 0;
    if (d > 0 && m.value !== 0) {
      m.value = (m.value > 0) ? Math.max(0, m.value - d) : Math.min(0, m.value + d);
      if (m.value === 0) continue;          // fully decayed → drop
    }
    keep.push(m);
  }
  f.modifiers = keep;
}
// Static modifiers are recomputed fresh each turn so they never stale (§7).
function _diploStaticRecompute(fid, f) {
  if (!f || !f.contact || typeof G === 'undefined' || !Array.isArray(G.regions)) return;
  let playerRegs = 0, facRegs = 0, border = false;
  for (const r of G.regions) {
    if (r.owner === II.utils.playerKey()) playerRegs++;
    else if (r.owner === fid) facRegs++;
  }
  // Strength is garrisons and field armies both (D25).
  const playerStr = _diploStr(II.utils.playerKey()), facStr = _diploStr(fid);
  for (const r of G.regions) {
    if (border) break;
    if (r.owner !== fid) continue;
    const ns = (typeof adj === 'function') ? adj(r.id) : [];
    for (const nId of ns) {
      const n = (typeof R === 'function') ? R(nId) : null;
      if (n && n.owner === II.utils.playerKey()) { border = true; break; }
    }
  }
  const setStatic = (id, label, val, on) => {
    if (on) addOpinionModifier(fid, { id, label, value: val, decayPerTurn: 0, expiresTurn: null });
    else removeOpinionModifier(fid, id);
  };
  const vassal = f.state === 'vassal';               // kneeling, it no longer fears your border or your size
  setStatic('border_friction', 'Shared border', -8, border && !vassal);
  // Your size, once: twice their towns or twice their men (an older save's separate 'outguns us' goes).
  setStatic('you_too_large', II.flavour.playerName() + ' dwarfs us', _dc('dwarfedOpinion', -10),
    !vassal && ((facRegs > 0 && playerRegs > facRegs * 2) || (facStr > 0 && playerStr > facStr * 2)));
  setStatic('you_too_strong', '', 0, false);
  // A peace that holds (diplomacy-v3.md §3.1): it grows with each stretch of turns out of war, and a war starts it over.
  const turn = (G && G.turn) || 1;
  if (f.state === 'war') f.peaceSince = null;
  else if (typeof f.peaceSince !== 'number') f.peaceSince = turn;
  const held = typeof f.peaceSince === 'number'
    ? Math.min(_dc('peaceHoldsMax', 15), Math.floor((turn - f.peaceSince) / _dc('peaceHoldsEvery', 3))) : 0;
  setStatic('peace_holds', 'Peace between us', held, held > 0);
  let sharedEnemy = false;
  if (G.diplomacy && G.diplomacy.factionVsFaction) {
    for (const other of _diploFactionIds()) {
      if (other === fid) continue;
      const of = G.diplomacy.factions && G.diplomacy.factions[other];
      if (of && of.state === 'war' && G.diplomacy.factionVsFaction[fid + ':' + other] === 'war') {
        sharedEnemy = true;
        break;
      }
    }
  }
  setStatic('we_share_enemy', 'Shared enemy', 8, sharedEnemy);
}

// THE end-of-turn diplomacy step. Replaces ai.js's flat per-doctrine decay.
function diplomacyEndOfTurnTick() {
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  if (!G.diplomacy || !G.diplomacy.factions) return;
  const turn = (G && G.turn) || 1;
  for (const fid of _diploFactionIds()) {
    const f = G.diplomacy.factions[fid];
    if (!f || !f.contact) continue;            // no drift until met (§3)
    _diploTickModifiers(f);
    _diploStaticRecompute(fid, f);
    recomputeOpinion(f);
    _diploTickTrade(fid, f);
    if (typeof f.stateUntil === 'number' && f.stateUntil > 0 && turn >= f.stateUntil &&
        (f.state === 'truce' || f.state === 'nap' || f.state === 'trade' || f.state === 'alliance')) {
      diploPactExpire(fid);
    }
    // A pact's last turn asks to be renewed (diplomacy-v3.md §11), once a term.
    if (f.state === 'nap' && typeof f.stateUntil === 'number' && f.stateUntil - turn === 1 && f._renewAsked !== f.stateUntil) {
      f._renewAsked = f.stateUntil;
      diploQueueEvent({ factionId: fid, kind: 'nap_renew', title: 'The pact with ' + _diploName(fid) + ' runs out',
        text: 'Our pact of non-aggression with ' + _diploName(fid) + ' ends next turn. Renew it for six turns more?',
        yesLabel: 'Renew', noLabel: 'Let it end' });
    }
    // diplomacy-subjugation §2: claim fabrication ticks here — each turn in
    // progress risks detection (politics spyDetectionMult inherited); on the
    // ready turn the forged_claim CB lands (15-turn expiry).
    if (f.claimForge) {
      if (f.state === 'war') {
        f.claimForge = null;                       // moot once the war is on
      } else {
        // the forger's risk: the claim's, under politics and the agent's rank (espionage.js)
        const agent = f.claimForge.agentId && II.espionage.get(f.claimForge.agentId);
        const ch = agent ? II.espionage.opRisk(agent, 'forge') : _dc('forgeClaimDetect', 0.18);
        if (Math.random() < ch) {
          const agentId = f.claimForge.agentId;
          f.claimForge = null;
          addOpinionModifier(fid, { id: 'forged_documents', label: 'Caught forging claims',
            value: -15, decayPerTurn: 1, expiresTurn: turn + 12 });
          if (typeof log === 'function') log('Our forgers were caught in ' + _diploName(fid) + '’s archives — the claim is lost.', 'ba', 'diplomacy');
          if (agentId) II.espionage.forgeEnded(agentId, true);
        } else if (turn >= f.claimForge.readyTurn) {
          const tr = (typeof R === 'function') ? R(f.claimForge.targetRegionId) : null;
          diploGrantCB(fid, 'forged_claim', 'Forged claim' + (tr ? ' on ' + tr.name : ''), 15);
          if (f.claimForge.agentId) II.espionage.forgeEnded(f.claimForge.agentId, false);
          f.claimForge = null;
          _diploHist(f, 'claim_forged', 'Forged documents planted' + (tr ? ' — claim on ' + tr.name : ''));
          if (typeof log === 'function') log('Forged documents planted — we hold a claim' + (tr ? ' on ' + tr.name : '') + ' for 15 turns.', 'go', 'diplomacy');
        }
      }
    }
    recomputeOpinion(f);
    if (f.state === 'peace' && f.opinion < -40) f.state = 'cold_war';
    else if (f.state === 'cold_war' && f.opinion >= -40) f.state = 'peace';
  }

  // syracuse-client-trap: drop subjects that were CONQUERED out of existence
  // BEFORE anything walks the registry. A ghost entry otherwise keeps drifting
  // loyalty, raising "unrest in X", rolling rebellions and paying tribute for a
  // faction that no longer holds a single city.
  // clientage-rework: the per-turn approach budget resets here.
  G.diplomacy.clientActionsThisTurn = 0;
  diploSweepFallen();
  // …and a client whose liege is at war gets a free defensive levy, so
  // "protection" is worth something.
  if (typeof diploTickClientGarrisons === 'function') diploTickClientGarrisons();

  // diplomacy-subjugation §6: subject loyalty drift + rebellion. Player-liege
  // subjects only — AI-sphere clients don't tick and never rebel (by design).
  {
    const S = G.diplomacy.subjects || {};
    for (const sid in S) {
      const s = S[sid];
      if (!s || s.liege !== II.utils.playerKey()) continue;
      _diploChartSubject(sid);
      // Why it rises or falls, reason by reason (subjects-bond.js: the Clients page shows the same); its envoy's part is the
      // envoy's own tick (diploEnvoyTick).
      const dl = II.subjects.reasons(sid).reduce((n, r) => n + (r.id === 'envoy' ? 0 : r.n), 0);
      const pr = window.politics && politics.principateLoyalty ? politics.principateLoyalty(sid) : null;   // (the Principate of Gaul: its floor)
      s.loyalty = Math.max(pr ? pr.floor : 0, Math.min(100, (s.loyalty != null ? s.loyalty : 50) + dl));
      // clientage-rework §4.3.1: advance / stall / demote the stage ladder.
      if (typeof diploTickSubjectStage === 'function') diploTickSubjectStage(s);
      // §9: one warning as loyalty sinks — the player gets a chance to act
      // before the rebellion dice start rolling.
      if (s.loyalty < 35 && !s._warnedLowLoyalty) {
        s._warnedLowLoyalty = true;
        diploQueueEvent({
          factionId: sid, kind: 'subject_unrest',
          title: 'Unrest in ' + _diploName(sid),
          text: 'Envoys report our ' + (s.type === 'vassal' ? 'vassal' : II.flavour.t('subjects')[s.stage || 'amicus']) + ' ' + _diploName(sid) + ' grows restless — loyalty ' +
            Math.round(s.loyalty) + '. Gifts may steady them, or we let them stew.',
          yesLabel: 'Send gifts', noLabel: 'Let them stew',
          data: { subjectId: sid },
        });
      } else if (s.loyalty >= 45 && s._warnedLowLoyalty) {
        s._warnedLowLoyalty = false;             // re-arm once they recover
      }
      // It rises from the first rank alone: a higher one loses its rank first. Those as disloyal rise with it.
      if (s.loyalty < _dc('loyaltyRebelBelow', 25) && II.subjects.rank(sid) === 0 && !II.subjects.held(sid) && Math.random() < _dc('loyaltyRebelChance', 0.20)) {
        const others = II.subjects.riseWith(sid);
        diploSubjectBreakFree(sid);
        others.forEach(diploSubjectBreakFree);
      }
    }
  }

  // R7: envoy presence works its courts (diplomacy-subjects.js, guarded).
  if (typeof diploEnvoyTick === 'function') diploEnvoyTick();
  if (typeof diploTickKin === 'function') diploTickKin();          // diplomacy-peoples.js: kin forget, slowly
  if (typeof diploTickInfluence === 'function') diploTickInfluence();   // diplomacy-influence.js: it grows
  if (typeof diploTickAE === 'function') diploTickAE();                  // diplomacy-coalition.js: aggression fades, the powers grow wary
  diploPruneLapsed();

  // §8b: AI-vs-AI wars END — without this the mid-game degenerates into
  // everyone-at-war-forever and we_share_enemy loses meaning. Wars older than
  // fvfSettleAfter roll a settlement each turn; truces silently expire to neutral.
  // An AI-led war settles as a record: its leaders' peace is every member's (yours too, if you
  // answered the call). A pair outside any record settles on its own, as before.
  _diploHealWars();
  {
    const W = _diploWars(), pk0 = II.utils.playerKey();
    Object.keys(W).forEach(id => {
      const w = W[id];
      if (!w || w.a.leader === pk0 || w.b.leader === pk0) return;     // you make your own peace
      const a = w.a.leader, b = w.b.leader;
      if (turn - (w.start || turn) < _dc('fvfSettleAfter', 8) || Math.random() >= _dc('fvfSettleChance', 0.15) * _diploSettleMult(a, b)) return;
      _diploEndWar(w, _dc('fvfTruceTurns', 10));
      diploNews(turn, _diploName(a) + ' and ' + _diploName(b) + ' sign peace', 'peace_other', [a, b]);
      if (typeof window !== 'undefined' && Array.isArray(window._aiReplayQueue)) {
        window._aiReplayQueue.push({ type: 'fvf_peace', fid: a, otherId: b });
      }
    });
  }
  {
    const FvF = G.diplomacy.factionVsFaction || {};
    if (!G.diplomacy.fvfSince || typeof G.diplomacy.fvfSince !== 'object') G.diplomacy.fvfSince = {};
    if (!G.diplomacy.fvfTruceUntil || typeof G.diplomacy.fvfTruceUntil !== 'object') G.diplomacy.fvfTruceUntil = {};
    const seenPair = {};
    for (const key in FvF) {
      const parts = key.split(':');
      if (parts.length !== 2) continue;
      const a = parts[0], b = parts[1];
      const canon = a < b ? a + ':' + b : b + ':' + a;
      if (seenPair[canon]) continue;
      seenPair[canon] = true;
      const st = FvF[key];
      if (st === 'war' && diploWarBetween(a, b)) continue;   // settled by its record, above
      if (st === 'war') {
        if (!G.diplomacy.fvfSince[key]) {                  // legacy war: seed now
          G.diplomacy.fvfSince[a + ':' + b] = G.diplomacy.fvfSince[b + ':' + a] = turn;
          continue;
        }
        const age = turn - G.diplomacy.fvfSince[key];
        if (age >= _dc('fvfSettleAfter', 8) && Math.random() < _dc('fvfSettleChance', 0.15) * _diploSettleMult(a, b)) {
          diploSetFvF(a, b, 'truce');
          const until = turn + _dc('fvfTruceTurns', 10);
          G.diplomacy.fvfTruceUntil[a + ':' + b] = G.diplomacy.fvfTruceUntil[b + ':' + a] = until;
          diploNews(turn, _diploName(a) + ' and ' + _diploName(b) + ' sign peace', 'peace_other', [a, b]);
          // R6: FvF peaces surface in the end-turn replay (knowledge-gated there).
          if (typeof window !== 'undefined' && Array.isArray(window._aiReplayQueue)) {
            window._aiReplayQueue.push({ type: 'fvf_peace', fid: a, otherId: b });
          }
        }
      } else if (st === 'truce') {
        const until = G.diplomacy.fvfTruceUntil[key];
        if (!until || turn >= until) {                     // quiet return to neutral
          delete G.diplomacy.factionVsFaction[a + ':' + b];
          delete G.diplomacy.factionVsFaction[b + ':' + a];
          delete G.diplomacy.fvfTruceUntil[a + ':' + b];
          delete G.diplomacy.fvfTruceUntil[b + ':' + a];
          delete G.diplomacy.fvfSince[a + ':' + b];
          delete G.diplomacy.fvfSince[b + ':' + a];
        }
      }
    }
  }
  rebuildLegacyAiRelFromDiplomacy();
}

// New campaign only: every faction starts UNMET (contact:false, neutral, no
// modifiers), but for those known of old (_diploMeetOfOld). Border contact (turn-1 endturn + the launch sweep below)
// seeds its history with you when actually met (diploSeedHistory). v0 saves keep contact:true (migration).
function diploInitNewCampaign() {
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  if (!G.diplomacy || !G.diplomacy.factions) return;
  for (const fid of _diploFactionIds()) {
    const f = G.diplomacy.factions[fid];
    if (!f) continue;
    f.contact = false;
    f.contactTurn = null;
    f.opinion = 0;
    f.modifiers = [];
    f.state = 'neutral';
    f.stateUntil = null;
    f.pact = null;
    f.history = [];
    f.cb = null;
  }
  rebuildLegacyAiRelFromDiplomacy();
  _diploMeetOfOld();
  // Factions already bordering you at campaign start are met immediately
  // (the campaign-start beat — log lines fire here).
  diploSweepContact();
}

// ── Phase 5 — AI ↔ diplomacy fusion ─────────────────────────────────────────
// plan Phase 5 / improved-ai PR4. The brain forms war INTENT; diplomacy owns
// the transition + the player notification + the modifier writes. No silent
// rel<−30 slide — every AI war on the player is an announced decision.

/** who: the powers it is about; it reaches the chronicle only if you have met one of them (none given: it is about you). */
function diploNews(turn, msg, kind, who) {
  if (!G || !G.diplomacy) return;
  if (!Array.isArray(G.diplomacy.newsLog)) G.diplomacy.newsLog = [];
  G.diplomacy.newsLog.unshift({ turn: turn || ((G && G.turn) || 1), msg: msg, kind: kind || 'info' });
  if (G.diplomacy.newsLog.length > 40) G.diplomacy.newsLog.length = 40;
  // §10 chronicle merge: world news (FvF wars/peaces, AI spheres) also lands in
  // the global Log timeline. Player-facing kinds are NOT forwarded — their call
  // sites already log richer lines; forwarding would double them.
  if (typeof log === 'function') {
    const fwd = { war_other: 'wa', peace_other: 'ev', sphere: 'ev', fallen: 'ev', espionage: 'wa', ultimatum: 'ba' };
    if (fwd[kind] && (!who || who.some(diploMet))) log(msg + '.', fwd[kind], kind === 'espionage' ? 'realm' : 'diplomacy');
  }
}
/** Do you know them? A power you have met, a people bound to you, yourself. */
function diploMet(fid) {
  if (II.utils.isPlayerKey(fid)) return true;
  const D = (G && G.diplomacy) || {}, f = D.factions && D.factions[fid], s = D.subjects && D.subjects[fid];
  return !!((f && f.contact) || (s && II.utils.isPlayerKey(s.liege)));
}
function diploSetFvF(a, b, st) {
  if (!G || !G.diplomacy) return;
  if (!G.diplomacy.factionVsFaction || typeof G.diplomacy.factionVsFaction !== 'object') {
    G.diplomacy.factionVsFaction = {};
  }
  G.diplomacy.factionVsFaction[a + ':' + b] = st;
  G.diplomacy.factionVsFaction[b + ':' + a] = st;
  if (st === 'truce' && II.siege) II.siege.liftBarred();   // two powers' peace: their sieges end with it
  if (st === 'truce' && II.liveDefence) II.liveDefence.recheck();   // …and an attack on an ally's town waiting on your card
}

function diploFvFState(a, b) {
  return G && G.diplomacy && G.diplomacy.factionVsFaction
    ? G.diplomacy.factionVsFaction[a + ':' + b]
    : null;
}

// Canonical "are these two factions at war?" — the one predicate every combat
// gate (naval encounters, AI fleet aggression, blockades) should use. Rome's
// wars live on the bilateral state machine; AI-vs-AI wars on the FvF matrix.
function diploAtWar(a, b) {
  if (!a || !b || a === b) return false;
  if (a === II.utils.playerKey() || b === II.utils.playerKey()) {
    const other = (a === II.utils.playerKey()) ? b : a;
    const f = G && G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[other];
    return !!(f && f.state === 'war');
  }
  return diploFvFState(a, b) === 'war';
}

function diploMarkFactionWar(a, b, reason) {
  if (!a || !b || a === b) return false;
  if (diploFvFState(a, b) === 'war') return false;
  diploSetFvF(a, b, 'war');
  // §8b: stamp the war's start so it can settle after fvfSettleAfter turns.
  if (!G.diplomacy.fvfSince || typeof G.diplomacy.fvfSince !== 'object') G.diplomacy.fvfSince = {};
  G.diplomacy.fvfSince[a + ':' + b] = G.diplomacy.fvfSince[b + ':' + a] = (G && G.turn) || 1;
  const an = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[a] && FACTION_DATA[a].name) || a;
  const bn = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[b] && FACTION_DATA[b].name) || b;
  diploNews((G && G.turn) || 1, an + ' declared war on ' + bn + (reason ? ' — ' + reason : ''), 'war_other', [a, b]);
  // R6: FvF wars surface in the end-turn replay (knowledge-gated there).
  if (typeof window !== 'undefined' && Array.isArray(window._aiReplayQueue)) {
    window._aiReplayQueue.push({ type: 'fvf_war', fid: a, otherId: b });
  }
  return true;
}

function diploQueueAllyCall(attackerId, allyId, regionName) {
  if (!attackerId || !allyId || attackerId === II.utils.playerKey() || allyId === II.utils.playerKey()) return false;
  const ally = _diploRec(allyId);
  if (!ally || ally.state !== 'alliance') return false;
  const atk = _diploRec(attackerId);
  if (!atk || atk.state === 'war') return false;
  // A call never breaks a pact, nor turns you on your own subject (§3.1).
  if (_DIPLO_PACTS.indexOf(atk.state) >= 0 || atk.state === 'vassal') return false;
  if (!atk.contact) establishContact(attackerId, 'war', { quiet: true });
  const an = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[attackerId] && FACTION_DATA[attackerId].name) || attackerId;
  const al = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[allyId] && FACTION_DATA[allyId].name) || allyId;
  diploQueueEvent({
    factionId: attackerId,
    kind: 'ally_call_to_arms',
    title: al + ' calls for aid',
    text: an + ' has attacked your ally ' + al + (regionName ? ' at ' + regionName : '') +
      '. Honour the alliance and enter the war, or abandon them and break the pact.',
    yesLabel: 'Honour the alliance',
    noLabel: 'Abandon them',
    data: { allyId: allyId, regionName: regionName || '' },
  });
  return true;
}

// Brain → diplomacy: should `fid` formally declare war on the player now?
// Anti-suicide scheming — a faction badly outmatched by a dominant Rome does
// NOT declare (it bides / sues via the existing tribute & peace events instead
// of throwing itself away). Returns true iff war was declared this call.
function aiConsiderWarDeclaration(fid, owned, doc) {
  const f = _diploRec(fid);
  if (!f || !f.contact) return false;
  if (f.state !== 'peace' && f.state !== 'cold_war') return false;  // war/pact/truce → nothing to do
  if (!owned || !owned.length) return false;
  const _turnNow = (G && G.turn) || 1;
  // Ultimatum accepted recently → they stand down for the promised window.
  if (f._ultimatumCooldownUntil && _turnNow < f._ultimatumCooldownUntil) return false;
  // Ultimatum defied → the promised war arrives now, no further dice (diploEnterWar clears the flag;
  // a pact signed since has cleared it already). The AI moves before the turn turns over (endturn.js: runAI, then
  // G.turn++), so an ultimatum defied this turn is answered at this end of turn — not one later, re-asked meanwhile.
  if (f._ultimatumDeclined && _turnNow >= f._ultimatumDeclined) {
    f._ultimatumDeclined = null;
    return _aiDeclareWarNow(fid, f);
  }
  // An ultimatum is on the table — wait for the player's answer.
  if (f._ultimatumSent && G.diplomacy.pending &&
      G.diplomacy.pending.some(e => e && e.kind === 'ultimatum' && e.factionId === fid)) return false;
  const ident = (doc && doc.identity) || {};
  const BAL = (typeof window !== 'undefined' && window.AI_BALANCE) ? window.AI_BALANCE : {};
  const warThreshold = (typeof ident.warThreshold === 'number') ? ident.warThreshold : -45;
  const op = f.opinion || 0;
  const minContact = (typeof BAL.localWarMinContactTurns === 'number') ? BAL.localWarMinContactTurns : 4;
  if (diploMetAge(f) < minContact) return false;   // no instant first-contact wars, nor one from afar
  // Borders Rome? An adjacent, contacted neighbour goes to war far more
  // readily than a distant one (the old deep-threshold-only gate meant the
  // AI essentially never declared on the player).
  let bordersRome = false;
  if (Array.isArray(owned)) {
    for (const r of owned) {
      if (typeof adj !== 'function') break;
      if (adj(r.id).some(nId => { const n = (typeof R === 'function') ? R(nId) : null; return n && n.owner === II.utils.playerKey(); })) { bordersRome = true; break; }
    }
  }
  const softWar = (typeof BAL.warOpinionSoft === 'number') ? BAL.warOpinionSoft : -15;
  const eligible = (op < warThreshold) || (bordersRome && op < softWar);
  if (!eligible) return false;

  // Both sides' garrisons and field armies (D22: your armies used not to count).
  // …and every power already hostile to you stands with it (coalitions step 3, diplomacy-v3.md §12.4).
  const romeStr = _diploStr(II.utils.playerKey());
  const facStr = diploHostileBloc(fid).reduce((s, h) => s + _diploStr(h), _diploStr(fid));
  const suicide = (typeof BAL.aiSuicideRatio === 'number') ? BAL.aiSuicideRatio : 2.4;
  if (romeStr > facStr * suicide) return false;     // hopelessly outmatched — bide

  const aggr = (typeof ident.aggression === 'number') ? ident.aggression : 0.5;
  const base = (typeof BAL.warDeclBase === 'number') ? BAL.warDeclBase : 0.30;
  const aMul = (typeof BAL.warDeclAggr === 'number') ? BAL.warDeclAggr : 0.40;
  if (Math.random() > base + aggr * aMul) return false;   // staggered, aggression-weighted

  // diplomacy-subjugation §2: ultimatum-before-war. Unless a hot-headed doctrine
  // skips the courtesy, the power demands something first; the actual declaration
  // arrives only if the demand is defied (resolved in _diploApplyEvent).
  const _aggr = (typeof ident.aggression === 'number') ? ident.aggression : 0.5;
  const _skipUltimatum = _aggr >= 0.7 && Math.random() < 0.5;
  if (!_skipUltimatum) {
    _aiQueueUltimatum(fid, f, owned);
    return true;
  }
  return _aiDeclareWarNow(fid, f);
}

// The actual AI declaration (state flip + replay + event + news) — reached
// directly by surprise wars, or one turn after a defied ultimatum.
// opts.quiet: no notice (nor the reaction told in its place); the caller shows its own card (opening.js).
function _aiDeclareWarNow(fid, f, opts) {
  // Idempotent. diploEnterWar() already no-ops when the state is war, but the
  // modal, the news entry and the replay card below did NOT — so a second call
  // announced a war that was already running, once per surface. Every caller is
  // supposed to gate on state; this makes a missed gate harmless instead of a
  // declaration repeating every turn.
  const _rec = (typeof _diploRec === 'function') ? _diploRec(fid) : f;
  if (_rec && _rec.state === 'war') return false;
  const name = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  let reason = 'rising hostility';
  if (Array.isArray(f.modifiers) && f.modifiers.length) {
    const worst = f.modifiers.filter(m => (m.value || 0) < 0).sort((a, b) => a.value - b.value)[0];
    if (worst && worst.label) reason = worst.label;
  }
  if (!diploOpenWar(fid, II.utils.playerKey(), 'ai_declare')) return false;   // state → war, history, log, shadow
  window._aiReplayQueue.push({ type: 'war_declared', fid });
  addOpinionModifier(fid, { id: 'they_declared_war', label: 'They declared war on us',
    value: -20, decayPerTurn: 1, expiresTurn: ((G && G.turn) || 1) + 12 });
  // the scene (their square, their call to war), at the turn start before the notice
  if (!(opts && opts.quiet) && II.cutscene) II.cutscene.queue('war', { by: fid, on: II.utils.playerKey() });
  if (!(opts && opts.quiet)) diploQueueEvent({
    factionId: fid, kind: 'war_declared',
    color: (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].light) || '#d05030',
    title: name + ' declares war on ' + II.flavour.playerName(),
    text: name + ' has declared war — citing ' + reason + '. Their armies will march on ' + II.flavour.adj() + ' soil.',
  });
  diploNews((G && G.turn) || 1, name + ' declared war on ' + II.flavour.playerName(), 'war_player');
  return true;
}

// Build and queue the ultimatum: pay tribute / cede a named border region /
// release a named subject — picked from what actually exists on the map.
/** opts.coalition: the members it speaks for (diplomacy-coalition.js): its words theirs, and met, it breaks up. */
function _aiQueueUltimatum(fid, f, owned, opts) {
  const turn = (G && G.turn) || 1;
  const name = _diploName(fid);
  const others = opts && opts.coalition ? opts.coalition.filter(m => m !== fid) : null;
  // What it asks fits you as you stand (diplomacy-v3.md §12.6): your vassal set free, a province given up (your towns
  // beside them in it, never your capital's province, D23), a client beside them released, else gold at turns of your
  // income. A coalition asks the most it can; one power picks among what it may ask.
  const pk = II.utils.playerKey(), S = G.diplomacy.subjects || {}, demanders = [fid].concat(others || []);
  const subs = diploSubjectsOf(pk);
  const besideThem = sid => (G.regions || []).some(r => r && !r.isSea && r.owner === sid && adj(r.id).some(n => { const x = R(n); return x && demanders.indexOf(x.owner) >= 0; }));
  const vassal = subs.find(s => S[s] && S[s].type === 'vassal');
  const client = subs.find(s => S[s] && S[s].type !== 'vassal' && besideThem(s));
  const prov = diploDemandProvince(demanders);
  const options = [].concat(vassal ? [{ demand: 'release', subjectId: vassal }] : [], prov ? [{ demand: 'cede', prov }] : [],
    client ? [{ demand: 'release', subjectId: client }] : [], [{ demand: 'gold' }]);
  const pick = others ? options[0] : options[Math.floor(Math.random() * options.length)];
  const demand = pick.demand, subjectId = pick.subjectId || null;
  const regionIds = pick.prov ? pick.prov.regionIds : null, regionId = regionIds ? regionIds[0] : null;
  const gold = demand === 'gold' ? diploDemandGold('ultimatum') : 0;
  const townList = regionIds ? regionIds.map(id => R(id).name).join(', ').replace(/, ([^,]*)$/, ' and $1') : '';
  const dName = demand === 'release' ? _diploName(subjectId)
    : regionIds ? (regionIds.length > 1 ? 'the province of ' + pick.prov.name + ' (' + townList + ')' : townList) : '';
  f._ultimatumSent = turn;
  diploQueueEvent({
    factionId: fid, kind: 'ultimatum',
    title: others ? 'The coalition’s demand' : 'Ultimatum from ' + name,
    text: (others ? name + ', at the head of ' + others.map(_diploName).join(', ').replace(/, ([^,]*)$/, ' and $1') + ', demands that you '
      : name + ' issues an ultimatum: ') +
      (demand === 'gold' ? 'pay ' + gold + ' Au in tribute'
        : demand === 'cede' ? 'cede ' + dName
        : 'release your ' + (S[subjectId] && S[subjectId].type === 'vassal' ? 'vassal ' : 'subject ') + dName) +
      (others ? ' — or face them all in war.' : ' — or face war.'),
    yesLabel: demand === 'gold' ? 'Pay ' + gold + ' Au' : 'Accept the demand', noLabel: 'Defy them',
    // the members beside the leader, or null; a province's towns (regionIds) and its name
    data: { demand, cost: gold, regionId, regionIds, province: pick.prov ? pick.prov.name : null, subjectId, coalition: others },
  });
  diploNews(turn, name + ' issues an ultimatum', 'ultimatum');
  // R6: the ultimatum shows as a replay card too — the demand modal may only
  // surface a beat later, so the turn story stays complete.
  if (typeof window !== 'undefined' && Array.isArray(window._aiReplayQueue)) {
    window._aiReplayQueue.push({ type: 'ultimatum', fid });
  }
}

/** What `owner` is to you, for its protection — { client, word, sub }: your subject (a vassal, or a client at
 *  its stage; sub, its entry as it stood) or a people whose freedom you guaranteed; else null. Read before a
 *  blow lands: the capture of a last town ends them (diploOnFactionGone), and with them whose they were. */
function diploProtectionOf(owner) {
  const s = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[owner];
  if (s && II.utils.isPlayerKey(s.liege)) return { client: true, word: s.type === 'vassal' ? 'vassal' : (II.flavour.t('subjects') || {})[s.stage || 'amicus'] || 'client', sub: Object.assign({}, s) };
  const f = _diploRec(owner);
  return (f && f.guarantee) || diploIsWard(owner) ? { client: false, word: 'ward' } : null;
}

// ── What a Protection war gives back ──────────────────────────────────────────
// G.diplomacy.wardLosses: [{ by, ward, towns, client, sub, until }] — the towns `by` took from your client or
// ward (sub: the client's entry before its first loss). Kept the claim's ten turns from the last loss, and
// through any war with `by`. A war fought on the protection claim returns them: taken back by force they go
// straight to their people, and every peace you dictate returns those `by` still holds (restorePrice on top).
function _diploNoteWardLoss(by, ward, townId, prot) {
  const D = G.diplomacy, until = ((G && G.turn) || 1) + 10;
  if (!Array.isArray(D.wardLosses)) D.wardLosses = [];
  let L = D.wardLosses.find(x => x.by === by && x.ward === ward);
  if (!L) D.wardLosses.push(L = { by, ward, towns: [], client: prot.client, sub: prot.sub || null, until });
  if (L.towns.indexOf(String(townId)) < 0) L.towns.push(String(townId));
  L.until = until;
}
/** The live records of what `by` took: within the claim's turns or while you fight it; never a people now sworn
 *  to another. */
function _diploWardLosses(by) {
  const D = G.diplomacy, turn = (G && G.turn) || 1;
  if (!Array.isArray(D.wardLosses) || !D.wardLosses.length) return [];
  D.wardLosses = D.wardLosses.filter(x => turn < x.until || diploAtWar(II.utils.playerKey(), x.by));
  const S = D.subjects || {};
  return D.wardLosses.filter(x => x.by === by && !(S[x.ward] && !II.utils.isPlayerKey(S[x.ward].liege)));
}
/** The towns fid must give back at a peace: [{ r, ward }], under a Protection war (goal: the declaration card's,
 *  else the war's) — what it took from your client or ward and still holds. */
function diploRestoreDue(fid, goal) {
  const f = _diploRec(fid);
  if (goal === undefined) goal = f && f.war && f.war.goal;
  if (goal !== 'protection') return [];
  const out = [];
  _diploWardLosses(fid).forEach(L => L.towns.forEach(id => { const r = R(id); if (r && r.owner === fid) out.push({ r, ward: L.ward }); }));
  return out;
}
/** A town back to the people it was taken from: theirs, held by their own men, settled. A client that had fallen
 *  rises again, sworn to you at the stage it had reached. */
function _diploRestoreTown(L, r) {
  const S = G.diplomacy.subjects, risen = !(G.regions || []).some(x => x && !x.isSea && x.owner === L.ward);
  _diploQuietCapture = true;
  actions.captureRegion(r.id, L.ward, { given: true });   // handed back, not lost (C34; bug list C56)
  _diploQuietCapture = false;
  r.resistance = 0; r.troops = 1; r.lightInf = 2; r.cavalry = 0; r.archers = 0;
  delete r._settlementPending;
  if (risen && L.client && L.sub && !S[L.ward]) {
    S[L.ward] = Object.assign({}, L.sub, { liege: II.utils.playerKey() });
    const f = _diploRec(L.ward);
    if (f && L.sub.type === 'vassal') { f.state = 'vassal'; f.stateUntil = null; }
    _diploChartSubject(L.ward);
  }
  if (II.diplomacy.kinDeed) { II.diplomacy.kinDeed(L.ward, 'restore'); II.diplomacy.noteRestored(L.ward); }
  if (typeof markIncomeDirty === 'function') markIncomeDirty();
  if (typeof syncTownOwnership === 'function') syncTownOwnership();
  if (typeof log === 'function') log(r.name + ' is returned to ' + _diploName(L.ward) + (risen && L.client ? ', who rise again, sworn to us as before.' : '.'), 'go', 'diplomacy');
}
/** A town you took from `prevOwner` in a Protection war, one it took from your client or ward: it goes straight
 *  back to them — no Sack, Occupy or Integrate (settlement.js). → true when it did. */
function diploRestoreOnCapture(regionId, prevOwner) {
  const f = _diploRec(prevOwner), r = R(regionId);
  if (!r || !f || f.state !== 'war' || !f.war || f.war.goal !== 'protection') return false;
  const L = _diploWardLosses(prevOwner).find(x => x.towns.indexOf(String(regionId)) >= 0);
  if (!L) return false;
  _diploRestoreTown(L, r);
  diploAddAE('town', -1, diploTownCulture(regionId, prevOwner));   // given back: the powers don't count it as yours
  return true;
}

// §7: the protection response. An AI great power that lays siege to, attacks or takes a town of your client or ward
// hands you a protection claim (ten turns: a war goal in the Diplomacy panel, a price at the peace table) and
// the honour-or-abandon call; one that takes their last town, the call to avenge them. how: 'siege' |
// 'attack' | 'taken'; town: the region. prot: diploProtectionOf(owner) from before the blow. One call per
// ward and attacker in the claim's ten turns (D17) but for the last town; none against a power you fight or
// are bound to (syracuse-client-trap: news instead). A town taken is remembered, to be given back.
function _diploProtectionCall(fid, owner, town, how, prot) {
  const pk = II.utils.playerKey();
  if (!prot || !fid || fid === owner || fid === pk || owner === pk) return;
  const S = G.diplomacy.subjects || {}, rec = _diploRec(fid), turn = (G && G.turn) || 1;
  const boundToYou = !!((rec && (_DIPLO_PACTS.indexOf(rec.state) >= 0 || rec.state === 'vassal')) || (S[fid] && S[fid].liege === pk));
  const an = _diploName(fid), pn = _diploName(owner), what = prot.client ? 'client' : 'ward';
  if (!prot.client && boundToYou) {
    // Taken by a power you are bound to (an ally, a pact, your own vassal): your pact comes first —
    // the guarantee lapses, and no call goes against your own side (§3.1).
    if (how === 'taken') {
      _diploEndGuarantee(owner);
      if (typeof log === 'function') log('Bound to ' + an + ', we let our guarantee of ' + pn + ' lapse.', 'wa', 'diplomacy');
    }
    return;
  }
  if (!II.utils.aiDoctrineFor(fid)) return;   // a great power's blow only: a minor's raid is theirs to bear
  if (how === 'taken') _diploNoteWardLoss(fid, owner, town.id, prot);
  const fallen = !(G.regions || []).some(r => r && !r.isSea && r.owner === owner);
  diploGrantCB(fid, 'protection', (fallen ? 'Overran our ' : 'Attacked our ') + what, 10);
  const calledAt = rec && rec._protectionCalled && rec._protectionCalled[owner];
  const called = !fallen && typeof calledAt === 'number' && turn - calledAt < 10;
  const deed = how === 'siege' ? 'laid siege to ' + town.name : how === 'attack' ? 'attacked ' + town.name : 'seized ' + town.name + ' from ' + pn;
  if ((rec && rec.state === 'war') || called || boundToYou) {
    diploNews(turn, an + ' ' + (fallen ? 'overran ' + pn + ' — our ' + what + ' is no more' : (how === 'taken' ? 'has struck ' + pn : deed) + ' — our ' + what + ' calls for aid'), 'sphere');   // (the town taken has its own line)
    return;
  }
  if (rec) (rec._protectionCalled || (rec._protectionCalled = {}))[owner] = turn;
  const whose = prot.client ? 'our ' + prot.word : 'a people whose freedom we guaranteed';
  diploQueueEvent(fallen ? {
    factionId: fid, kind: 'protection_call', title: an + ' overruns ' + pn,
    text: an + ' has taken ' + town.name + ', the last town of ' + pn + ', ' + whose + '. Avenge them and declare war — or let it pass?',
    yesLabel: 'Avenge them — declare war', noLabel: 'Let it pass',
    data: { protectedId: owner, wasClient: prot.client, fallen: true },
  } : {
    factionId: fid, kind: 'protection_call', title: an + ' attacks ' + pn,
    text: an + ' has ' + (how === 'taken' ? deed : deed + ', a town of ' + pn) + ', ' + whose + '. Honour our protection and declare war — or abandon them?',
    yesLabel: 'Honour — declare war', noLabel: 'Abandon them',
    data: { protectedId: owner, wasClient: prot.client },
  });
}
/** An AI power lays siege to, or attacks without taking, a town (ai.js): a client's or ward's calls on you. */
function diploOnAiAssault(fid, region, how) {
  if (region) _diploProtectionCall(fid, region.owner, region, how, diploProtectionOf(region.owner));
}

// AI military action → diplomacy writes (called from _aiHostConquer and a starved town's surrender, siege.js).
// town: the region taken. prot: what prevOwner was to you before it changed hands (diploProtectionOf); read now
// when not given.
function diploOnAiConquest(fid, prevOwner, town, prot) {
  if (!fid || !prevOwner || prevOwner === fid) return;
  const nm = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  const regionName = town.name;
  // A party taking its last city is gone already (the capture funnel ran onFactionGone): no war with it.
  const prevAlive = (G.regions || []).some(r => r && !r.isSea && r.owner === prevOwner);
  _diploProtectionCall(fid, prevOwner, town, 'taken', prot === undefined ? diploProtectionOf(prevOwner) : prot);
  if (prevOwner === II.utils.playerKey()) {
    diploOpenWar(fid, prevOwner, 'ai_conquest');
    addOpinionModifier(fid, { id: 'we_conquered_your_region', label: 'They seized our land',
      value: -15, decayPerTurn: 1, expiresTurn: ((G && G.turn) || 1) + 10 });
    diploNews((G && G.turn) || 1, nm + ' seized ' + regionName + ' from ' + II.flavour.playerName(), 'war_player');
  } else if (typeof AI_DOCTRINES !== 'undefined' && II.utils.aiDoctrineFor(prevOwner)) {
    const pn = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[prevOwner] && FACTION_DATA[prevOwner].name) || prevOwner;
    if (prevAlive) _diploOpenFvFWar(fid, prevOwner, 'conquest');
    // §4: attacking a faction the player is allied with grants an ally_aggression CB.
    const victim = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[prevOwner];
    if (prevAlive && victim && victim.state === 'alliance') {
      diploGrantCB(fid, 'ally_aggression', 'Attacked our ally', 6);
      diploQueueAllyCall(fid, prevOwner, regionName);
    }
    diploNews((G && G.turn) || 1, nm + ' seized ' + regionName + ' from ' + pn, 'conquest');
  } else {
    diploNews((G && G.turn) || 1, nm + ' overran ' + regionName, 'conquest');
  }
  rebuildLegacyAiRelFromDiplomacy();
}

// ── Phase 6 — player diplomatic actions + casus belli ───────────────────────
// diplomacy-rework §4 (CB) / §8 (actions). actions.js's doDiplomacyAction is
// the single entry; these are its state-machine primitives.

function _diploStr(ownerId) {
  let s = 0;
  if (Array.isArray(G.regions)) {
    for (const r of G.regions) {
      if (r.owner === ownerId) s += (r.troops || 0) + (r.cavalry || 0) + (r.lightInf || 0) + (r.archers || 0);
    }
  }
  // An army is its faction's; yours carry none (or your key).
  const pk = II.utils.playerKey();
  for (const a of Object.values(G.armies || {})) {
    if (a && !a.naval && (a.faction || pk) === ownerId) s += (a.troops || 0) + (a.cavalry || 0) + (a.lightInf || 0) + (a.archers || 0);
  }
  return s;
}

// Best active casus belli the player holds vs `fid`, or null. Stored CBs
// (retaliation / ally_aggression / mission) carry an expiry; border_claim is
// recomputed live (diplomacy-rework §4).
function diploActiveCB(fid) {
  const f = _diploRec(fid);
  if (!f) return null;
  const turn = (G && G.turn) || 1;
  if (f.cb) {
    if (f.cb.expiresTurn == null || turn < f.cb.expiresTurn) return f.cb;
    f.cb = null;                                  // lapsed
  }
  if (Array.isArray(G.regions)) {
    const rome = {}, fac = {};
    for (const r of G.regions) {
      const p = r.province || r.provinceId; if (!p) continue;
      if (r.owner === II.utils.playerKey()) rome[p] = (rome[p] || 0) + 1;
      else if (r.owner === fid) fac[p] = (fac[p] || 0) + 1;
    }
    for (const p in rome) {
      if ((fac[p] || 0) >= 2) return { id: 'border_claim', label: 'Border claim (' + ((PROVINCE_GROUPS[p] && PROVINCE_GROUPS[p].name) || p) + ')', expiresTurn: null };
    }
  }
  return null;
}
function diploGrantCB(fid, id, label, ttl) {
  const f = _diploRec(fid);
  if (!f) return;
  _diploMeetBy(fid, String(label || id).toLowerCase());   // no claim on a stranger
  f.cb = { id: id, label: label || id, expiresTurn: (ttl != null) ? ((G && G.turn) || 1) + ttl : null };
}

// Sign a NAP / Trade / Alliance — state + standing opinion modifier together.
function diploSetPact(fid, type, turns, modId, modLabel, modVal) {
  const f = _diploRec(fid);
  if (!f) return;
  f.state = type;
  f.stateUntil = (type === 'alliance') ? null : (((G && G.turn) || 1) + turns);
  f.pact = { type: type, turnsLeft: (type === 'alliance') ? 999 : turns };
  f._ultimatumDeclined = null;                     // the pact answers the threat
  _diploDeed(type === 'trade' ? 'tradeSigned' : 'pactSigned', (type === 'trade' ? 'The trade with ' : 'The pact with ') + _diploName(fid));
  if (modId) addOpinionModifier(fid, { id: modId, label: modLabel, value: modVal, decayPerTurn: 0, expiresTurn: null });
  _diploHist(f, 'pact_signed', _DIPLO_PACT_WORD[type] + (type === 'alliance' ? '' : ' · ' + turns + 't'));
  if (II.siege) II.siege.liftBarred();   // bound to you, they leave your clients' towns too (canWage)
  if (II.liveDefence) II.liveDefence.recheck();
  rebuildLegacyAiRelFromDiplomacy();
}

// ── Trade (docs/features/Implemented/diplomacy-v3.md §3.2) ───────────────────────────────
// f.trade = { since }: no price, no timer. It runs until war or until one side ends it; an alliance signed
// over it keeps it. Each turn both sides earn a share of the smaller economy (you in endturn.js, they here).
const _diploEconomy = owner => (G.regions || []).reduce((s, r) => s + (r && !r.isSea && r.owner === owner ? (r.income || 0) : 0), 0);
/** What a trade with them earns each side a turn, before your council's and missions' share. */
function diploTradeIncome(fid) {
  return Math.round(_dc('tradeShare', 0.15) * Math.min(_diploEconomy(II.utils.playerKey()), _diploEconomy(fid)));
}
/** The powers you trade with. */
function diploTradePartners() {
  ensureDiplomacyState();
  return Object.keys(G.diplomacy.factions).filter(fid => { const f = G.diplomacy.factions[fid]; return f && f.trade && !f.fallen; });
}
function diploSignTrade(fid) {
  const f = _diploRec(fid);
  if (!f) return;
  const turn = (G && G.turn) || 1;
  f.state = 'trade';
  f.stateUntil = null;
  f.pact = { type: 'trade', turnsLeft: 999 };
  f.trade = { since: turn };
  f._ultimatumDeclined = null;
  removeOpinionModifier(fid, 'active_nap');          // a NAP traded up for the trade
  _diploDeed('tradeSigned', 'The trade with ' + _diploName(fid));
  _diploHist(f, 'pact_signed', _DIPLO_PACT_WORD.trade);
  rebuildLegacyAiRelFromDiplomacy();
}
/** A turn of trade, in the end-of-turn tick: their share of it, its goodwill growing; and they end it once
 *  they think too little of you to promise even peace (under the NAP bar). */
function _diploTickTrade(fid, f) {
  if (!f.trade) return;
  if (f.state === 'trade' && (f.opinion || 0) < _dc('tradeEndBelow', -20)) { _diploEndTrade(fid, 'them'); return; }
  if (G.aiGold) G.aiGold[fid] = (G.aiGold[fid] || 0) + diploTradeIncome(fid);
  const held = Math.min(_dc('tradePartnersMax', 20), ((G && G.turn) || 1) - f.trade.since);
  if (held > 0) addOpinionModifier(fid, { id: 'trade_partners', label: 'Trade between us', value: held, decayPerTurn: 0, expiresTurn: null });
}
/** The trade ends. who: 'you' end it, 'them' end it, 'war' (you declare on them), 'seized' (they took your town
 *  through it). Its goodwill fades. */
function _diploEndTrade(fid, who) {
  const f = _diploRec(fid);
  if (!f || !f.trade) return;
  const turn = (G && G.turn) || 1;
  f.trade = null;
  if (f.state === 'trade') { f.state = (f.opinion < -40) ? 'cold_war' : 'peace'; f.stateUntil = null; f.pact = null; }
  const tp = (f.modifiers || []).find(m => m.id === 'trade_partners');
  if (tp) addOpinionModifier(fid, { id: 'trade_partners', label: tp.label, value: tp.value, decayPerTurn: 1, expiresTurn: null });
  if (who === 'you') addOpinionModifier(fid, { id: 'trade_ended', label: 'They ended our trade', value: -10, decayPerTurn: 1, expiresTurn: null });
  if (who === 'war') _diploDeed('tradeBroken', 'The war on ' + _diploName(fid) + ', our trading partner');
  _diploHist(f, 'trade_ended', who === 'them' ? 'They ended the trade' : who === 'you' ? 'We ended the trade' : 'The trade ended in war');
  if (who === 'them') {
    if (typeof log === 'function') log(_diploName(fid) + ' ends its trade with ' + II.flavour.playerName() + '.', 'wa', 'diplomacy');
    diploNews(turn, _diploName(fid) + ' ends its trade with ' + II.flavour.playerName(), 'trade_ended');
  }
  rebuildLegacyAiRelFromDiplomacy();
}
/** You end it, at peace. */
function diploEndTrade(fid) { _diploEndTrade(fid, 'you'); }

// Which war goals can Rome pick right now? Derived from the CB held; the goal
// feeds the peace-term discounts in diploPeaceTermCost.
const _DIPLO_CB_GOAL = {
  border_claim: 'conquest', forged_claim: 'conquest', rebellion: 'conquest',
  ally_aggression: 'protection', protection: 'protection',
  subjugation: 'subjugation', retaliation: 'retaliation',
  lost_town: 'conquest',   // sworn on a town they took from you (events-reactions.js claim)
};
function diploWarGoalsFor(fid) {
  const goals = [];
  const cb = (typeof diploActiveCB === 'function') ? diploActiveCB(fid) : null;
  if (cb) {
    const g = _DIPLO_CB_GOAL[cb.id] || 'conquest';
    goals.push({
      id: g, cbId: cb.id, noCb: false,
      label: g.charAt(0).toUpperCase() + g.slice(1) + ' — ' + (cb.label || ''),
    });
  }
  // Overwhelming strength is its own pretext for subjugation (D21: the goal had no way in).
  if ((!cb || _DIPLO_CB_GOAL[cb.id] !== 'subjugation') && diploStrengthVerdict(fid) === 'dominant') {
    goals.push({
      id: 'subjugation', cbId: 'dominance', noCb: false,
      label: 'Subjugation — you dominate them',
    });
  }
  goals.push({
    id: 'no_cb', cbId: null, noCb: true,
    label: 'Unprovoked war',
  });
  return goals;
}

// Does any land region of fa border a land region of fb?
function _diploFactionsBorder(fa, fb) {
  if (typeof G === 'undefined' || !G || !Array.isArray(G.regions) || typeof adj !== 'function') return false;
  for (const r of G.regions) {
    if (!r || r.isSea || r.owner !== fa) continue;
    const ns = adj(r.id) || [];
    for (let i = 0; i < ns.length; i++) {
      const n = (typeof R === 'function') ? R(ns[i]) : null;
      if (n && !n.isSea && n.owner === fb) return true;
    }
  }
  return false;
}

// Coalition risk on an unprovoked declaration: contacted powers that border the
// target and despise Rome may join the defence. Percentages are deterministic —
// the declaration modal shows exactly what will be rolled on confirm.
/** opts.oathbreaker: as they will be once you break a truce (its card shows the chances you'd face). */
function diploJoinInCandidates(targetFid, opts) {
  ensureDiplomacyState();
  const out = [];
  const D = G.diplomacy;
  const turn = (G && G.turn) || 1;
  for (const oid in D.factions) {
    if (oid === targetFid) continue;
    const of = D.factions[oid];
    if (!of || !of.contact) continue;
    if (of.state === 'war' || of.state === 'vassal' || of.fallen) continue;
    if (_DIPLO_PACTS.indexOf(of.state) >= 0) continue;    // a pact or a truce with you holds (§3 point 2)
    if (D.subjects && D.subjects[oid]) continue;
    if ((of.opinion || 0) >= -40) continue;
    // Powers already fighting the target hate it too — excluded.
    if (typeof diploFvFState === 'function' && diploFvFState(oid, targetFid) === 'war') continue;
    if (!_diploFactionsBorder(oid, targetFid)) continue;
    let chance = _dc('joinInBase', 0.25);
    if (_diploFactionsBorder(oid, II.utils.playerKey())) chance += _dc('joinInBorderRome', 0.15);
    if (of.state === 'cold_war') chance += _dc('joinInColdWar', 0.10);
    // Exhausted empires invite intervention: +5% per 10 WE above 20.
    const we = (G && G.warExhaustion) || 0;
    if (we > 20) chance += Math.floor((we - 20) / 10) * 0.05;
    // Known oathbreaker: the world trusts your declarations less.
    if ((D.oathbreakerUntil && turn < D.oathbreakerUntil) || (opts && opts.oathbreaker)) chance += _dc('oathbreakerJoinIn', 0.10);
    // Deterrence: a military ally of ours bordering the joiner halves it.
    for (const aid in D.factions) {
      const af = D.factions[aid];
      if (af && af.state === 'alliance' && _diploFactionsBorder(aid, oid)) { chance *= 0.5; break; }
    }
    out.push({ fid: oid, chance: Math.max(0.05, Math.min(0.95, chance)) * ((opts && opts.mult) || 1) });
  }
  return out;
}
/** opts.mult: the share of the odds rolled (a just cause against a power you dominate). */
function diploRollJoinIns(targetFid, opts) {
  const joined = [];
  const w = diploWarBetween(II.utils.playerKey(), targetFid);
  diploJoinInCandidates(targetFid, opts).forEach(c => {
    // they declare on us, on the defender's side of this war: its peace is theirs too (D19)
    if (Math.random() < c.chance && diploOpenWar(c.fid, II.utils.playerKey(), 'coalition', w ? { join: { war: w, side: _wSide(w, targetFid) } } : null)) {
      joined.push(c.fid);
      const nm = _diploName(c.fid);
      if (typeof log === 'function') log(nm + ' enters the war against us!', 'ba', 'diplomacy');
      diploQueueEvent({ factionId: c.fid, kind: 'war_joined', title: nm + ' joins the war', text: nm + ' takes the side of ' + _diploName(targetFid) + ' against ' + II.flavour.playerName() + '.' });
      diploNews((G && G.turn) || 1, nm + ' joins the war against ' + _diploName(II.utils.playerKey()), 'war');
    }
  });
  return joined;
}
// diplomacy-subjugation §10: breaking a truce is strictly worse than a fresh
// unprovoked war — the oath's price (the door's) on top of the unprovoked war's: its unrest, its
// exhaustion, its intervention roll (diploDeclareWar). Called from armyAttack's confirm.
function diploBreakTruce(fid) {
  ensureDiplomacyState();
  const f = _diploRec(fid);
  if (!f || f.state !== 'truce') return;
  if (diploDeclareWar(fid, 'no_cb', null)) {
    diploNews((G && G.turn) || 1, _diploName(II.utils.playerKey()) + ' breaks the truce with ' + _diploName(fid), 'war');
  }
}

// ── One door into war (diplomacy-politics-v2.md §3 point 2) ──────────────────
// Every way two parties come to be at war passes here: your declaration, a truce you break, a call
// you answer (an ally's, a ward's, a carve-up), a coalition joining, an AI's declaration or conquest,
// a vassal's rising, and two AI powers. It settles the pact that stands first, at that pact's own
// price, or refuses. why — yours: 'declare' · 'break_truce' · 'call'; theirs: 'ai_declare' ·
// 'ai_conquest' (after the fact) · 'coalition' · 'rebellion'; two AI powers: the news's word.
// True when the two are at war after it.
const _DIPLO_PACTS = ['truce', 'nap', 'trade', 'alliance'];
/** A deed of the player's abroad: it moves their council (politics-deeds.js). */
function _diploDeed(kind, what) {
  if (window.politics && politics.onDeed) politics.onDeed(kind, what);
}
/** A town changing hands that nobody took by force (a cession, an annexation): no deed. */
let _diploQuietCapture = false;

function diploOpenWar(a, b, why, opts) {
  ensureDiplomacyState();
  const pk = II.utils.playerKey();
  if (!a || !b || a === b) return false;
  if (a !== pk && b !== pk) return _diploOpenFvFWar(a, b, why);
  const join = opts && opts.join;                  // { war, side }: a party joins an existing war's side
  const yours = a === pk;
  const fid = yours ? b : a;
  const f = _diploRec(fid);
  if (!f) return true;                               // a free people: no record, fought freely (canWage)
  if (f.state === 'war') return true;
  if (f.fallen) return false;
  const S = G.diplomacy.subjects;
  if (why !== 'rebellion' && (f.state === 'vassal' || (S[fid] && S[fid].liege === pk))) return false;
  const turn = (G && G.turn) || 1;
  let pact = _DIPLO_PACTS.indexOf(f.state) >= 0 ? f.state : null;
  // Joining a side means war with everyone on the other: not if the joiner is bound to any of them.
  if (join && _wParties(join.war, _wOther(join.side)).some(y => y !== (yours ? fid : pk) && _diploBound(yours ? pk : fid, y))) return false;
  if (yours) {
    // A call never breaks a pact or a guarantee; a declaration breaks a truce, and ends a trade
    // (diplomacy-v3.md §3.2); the others are broken first, or wait out their term.
    if (pact === 'trade' && why === 'declare') { _diploEndTrade(fid, 'war'); pact = null; }
    if (pact && !(pact === 'truce' && why === 'break_truce')) return false;
    if (f.guarantee && why === 'call') return false;
    if (pact === 'truce') {
      f.state = 'peace'; f.stateUntil = null;
      f.cb = null;                                   // dishonour voids your pretexts
      addOpinionModifier(fid, { id: 'truce_broken', label: 'They broke the truce',
        value: -25, decayPerTurn: 1, expiresTurn: turn + 12 });
      diploAddAE('truceBroken');
      _diploBrandOathbreaker(II.flavour.playerName() + ' breaks its sworn truces', fid);
    }
    if (f.guarantee) {                               // war on your own ward: an oath broken too
      f.guarantee = false;
      removeOpinionModifier(fid, 'guarantee');
      addOpinionModifier(fid, { id: 'guarantee_betrayed', label: 'Our guarantor turned on us',
        value: -25, decayPerTurn: 1, expiresTurn: turn + 15 });
      _diploBrandOathbreaker(II.flavour.playerName() + ' turns on those it guaranteed', fid);
    }
  } else if (pact) {
    if (why !== 'ai_conquest') return false;         // they declare only from peace
    // The deed is done: they took your city through a pact. The pact is gone.
    if (f.trade) _diploEndTrade(fid, 'seized');
    f.state = 'peace'; f.stateUntil = null; f.pact = null;
    ['active_nap', 'active_trade', 'active_alliance'].forEach(id => removeOpinionModifier(fid, id));
    _diploHist(f, 'pact_broken', 'They broke the ' + pact);
    if (typeof log === 'function') log(_diploName(fid) + ' breaks the ' + pact + ' and seizes our land!', 'ba', 'diplomacy');
  }
  if (f.bond) diploBreakBond(fid, yours);            // war ends a bond: yours to break, at a price (diplomacy-v3.md §11)
  const opener = yours ? pk : (why === 'ai_declare' || why === 'ai_conquest' ? 'ai' : fid);
  if (join) { _diploJoinWar(join.war, yours ? pk : fid, join.side); return true; }
  const w = _diploNewWar(a, b, opener);
  // Attacked by a power: your allies are called (§3, Allies). Not for a vassal's rising.
  if (!yours && why !== 'rebellion') _diploCallAllies(w);
  if (why !== 'rebellion') diploCoalitionMarch(fid, w);   // a coalition member's war is the coalition's (§12.4)
  return true;
}
/** Breaking an oath brands you: every met power thinks less of you, and intervenes more readily. */
function _diploBrandOathbreaker(label, exceptFid) {
  const turn = (G && G.turn) || 1;
  for (const oid in G.diplomacy.factions) {
    const of = G.diplomacy.factions[oid];
    if (oid !== exceptFid && of && of.contact && !of.fallen) {
      addOpinionModifier(oid, { id: 'oath_broken', label: label, value: -10, decayPerTurn: 1, expiresTurn: turn + 8 });
    }
  }
  G.diplomacy.oathbreakerUntil = turn + _dc('oathbreakerTurns', 20);
}
/** A war already being fought when the campaign opens (data-starts.js CAMPAIGN_START_WARS): a record like any other,
 *  with no declaration, no card and no call to anyone's allies. a opened it; with the player in it, the other side did. */
function diploSeedWar(a, b, name) {
  ensureDiplomacyState();
  const pk = II.utils.playerKey(), turn = (G && G.turn) || 1;
  if (!a || !b || a === b || diploWarBetween(a, b)) return false;
  if (a === pk || b === pk) {
    const fid = a === pk ? b : a, f = _diploRec(fid);
    if (!f) return false;
    diploEnterWar(fid, fid, _diploRecordWar(fid, pk), { note: name });
  } else {
    _diploRecordWar(a, b);
    diploSetFvF(a, b, 'war');
    if (!G.diplomacy.fvfSince || typeof G.diplomacy.fvfSince !== 'object') G.diplomacy.fvfSince = {};
    G.diplomacy.fvfSince[a + ':' + b] = G.diplomacy.fvfSince[b + ':' + a] = turn;
  }
  diploNews(turn, name + ': ' + _diploName(a) + ' and ' + _diploName(b) + ' are at war', 'war_other', [a, b]);
  return true;
}

/** Two AI parties: a truce holds (a conquest is already done), and no liege fights its subject. A new
 *  war between them is a record like any other (D11). */
function _diploOpenFvFWar(a, b, why) {
  if (diploFvFState(a, b) === 'war') { if (!diploWarBetween(a, b)) _diploRecordWar(a, b); return true; }
  const S = (G.diplomacy && G.diplomacy.subjects) || {};
  if ((S[a] && S[a].liege === b) || (S[b] && S[b].liege === a)) return false;
  if (S[a] && S[b] && S[a].liege === S[b].liege) return false;
  if (diploFvFState(a, b) === 'truce') {
    if (why !== 'conquest') return false;
    delete G.diplomacy.fvfTruceUntil[a + ':' + b];
    delete G.diplomacy.fvfTruceUntil[b + ':' + a];
  }
  _diploRecordWar(a, b);
  return diploMarkFactionWar(a, b, why);
}

/** Your declaration, priced by its goal — the declaration screen's confirm (actions.js; `label` the
 *  goal's words), and a truce broken by an attack (diploBreakTruce): an unprovoked war, the oath's
 *  price on top. */
function diploDeclareWar(fid, goalId, cbId, label) {
  ensureDiplomacyState();
  const f = _diploRec(fid);
  if (!f) return false;
  const pk = II.utils.playerKey();
  const turn = (G && G.turn) || 1;
  const truce = f.state === 'truce';
  const noCb = truce || !goalId || goalId === 'no_cb';
  if (!diploOpenWar(pk, fid, truce ? 'break_truce' : 'declare')) return false;
  if (!noCb) {
    actions.addUnrest(5, 'declare_war');
    G.warExhaustion = Math.min(50, (G.warExhaustion || 0) + 3);
    addOpinionModifier(fid, { id: 'you_declared_war_cb', label: 'We declared war (justified)',
      value: -15, decayPerTurn: 1, expiresTurn: turn + 8 });
  } else {
    actions.addUnrest(15, 'declare_war');
    G.warExhaustion = Math.min(50, (G.warExhaustion || 0) + 8);
    addOpinionModifier(fid, { id: 'you_declared_war', label: 'We declared war',
      value: -35, decayPerTurn: 1, expiresTurn: turn + 12 });
    for (const oid in (G.diplomacy.factions || {})) {
      if (oid === fid) continue;
      const of = G.diplomacy.factions[oid];
      if (of && of.contact && !of.fallen) {
        addOpinionModifier(oid, { id: 'treacherous_attacker', label: II.flavour.playerName() + ' wages unprovoked war',
          value: -10, decayPerTurn: 1, expiresTurn: turn + 8 });
      }
    }
  }
  // The chosen goal on the war record the peace engine prices with.
  if (f.war) { f.war.goal = noCb ? 'no_cb' : goalId; f.war.cbId = noCb ? null : (cbId || null); }
  _diploDeed(noCb ? 'declareNoClaim' : 'declareClaim', 'The war on ' + _diploName(fid));
  if (typeof log === 'function') {
    log(truce ? 'The truce with ' + _diploName(fid) + ' is broken — the world takes note.'
      : II.flavour.playerName() + ' declares war on ' + _diploName(fid) + (noCb ? ' — unprovoked.' : ' (' + (label || goalId) + ').'), 'ba', 'diplomacy');
  }
  // Unprovoked wars roll the displayed intervention percentages now; so does a war on a power you dominate, at
  // joinInWithCause of the odds with a just cause — "dominance" counts as none (coalitions step 1, diplomacy-v3.md §12).
  const noCause = noCb || cbId === 'dominance';
  if (noCause) diploRollJoinIns(fid);
  else if (diploStrengthVerdict(fid) === 'dominant') diploRollJoinIns(fid, { mult: _dc('joinInWithCause', 0.5) });
  diploAddAE(noCause ? 'declareNoCause' : 'declare', 1, diploCultureOf(fid));
  // the moment's scene, after the war is committed (cutscene.js)
  if (II.cutscene) II.cutscene.play('war', { by: II.utils.playerKey(), on: fid });
  rebuildLegacyAiRelFromDiplomacy();
  return true;
}

// ── A relation ends when its party does (diplomacy-politics-v2.md §3 point 1) ──
/** A power, a people or a client holds no city: its wars close (the other side won), its clients go
 *  free, its treaties, guarantees and claims lapse, its envoys come home, its dispatches lapse. If it
 *  rises again it starts met and at peace. From the capture funnel (diploOnCityChanged) and the
 *  turn's sweep (diploSweepFallen). */
function diploOnFactionGone(fid) {
  ensureDiplomacyState();
  const D = G.diplomacy, pk = II.utils.playerKey();
  const turn = (G && G.turn) || 1;
  if (!fid || fid === pk) return;
  const f = D.factions[fid];
  _diploEndGuarantee(fid);
  // Its wars: a leader's fall ends its war (its side's members get the truce), a member leaves.
  diploWarsOf(fid).forEach(w => _diploLeaveWar(w, fid, 8, true));
  if (f && !f.fallen && !f.contact) f.fallen = turn;   // never met: nothing to end, no news of it
  if (f && !f.fallen) {
    const wasWar = f.state === 'war';
    f.state = 'peace'; f.stateUntil = null; f.pact = null; f.war = null; f.warStart = null;
    f.cb = null; f.claimForge = null; f.guarantee = false; f.militaryAccess = null; f.trade = null; f.bond = null;
    f._ultimatumDeclined = null; f._ultimatumSent = null; f._ultimatumCooldownUntil = null; f._protectionCalled = null;
    // If it rises again it starts fresh: met, at peace, only its history with you (an older save's distrust).
    f.modifiers = (f.modifiers || []).filter(m => m && ['history', 'strangers', 'starting_distrust', 'legacy_relation'].indexOf(m.id) >= 0);
    recomputeOpinion(f);
    f.fallen = turn;
    _diploHist(f, 'fallen', 'Holds no city');
    if (wasWar && typeof log === 'function') log(_diploName(fid) + ' holds no city — the war with them is over.', 'go', 'diplomacy');
    if (!wasWar) diploNews(turn, _diploName(fid) + ' holds no city', 'fallen', [fid]);
  }
  // Its wars with the other powers, and its truces, end with it.
  const FvF = D.factionVsFaction || {};
  Object.keys(FvF).forEach(k => {
    const p = k.split(':');
    if (p[0] !== fid && p[1] !== fid) return;
    delete FvF[k];
    if (D.fvfSince) delete D.fvfSince[k];
    if (D.fvfTruceUntil) delete D.fvfTruceUntil[k];
  });
  // Its place in a sphere, and its own clients, who go free.
  const S = D.subjects || {};
  if (S[fid]) {
    const s = S[fid];
    delete S[fid];
    if (s.liege === pk) {
      if (typeof log === 'function') log(_diploName(fid) + ' has been conquered — they are no longer our client.', 'ba', 'diplomacy');
    } else {
      diploNews(turn, _diploName(fid) + ' is conquered — ' + _diploName(s.liege) + ' loses a client', 'sphere', [fid, s.liege]);
    }
  }
  Object.keys(S).forEach(sid => {
    if (!S[sid] || S[sid].liege !== fid) return;
    delete S[sid];
    diploNews(turn, _diploName(sid) + ' is free — ' + _diploName(fid) + ' is no more', 'sphere', [sid, fid]);
  });
  // Its envoys come home; what it sent, or what was about it, lapses.
  const E = D.envoys || {};
  Object.keys(E).forEach(id => {
    const env = E[id];
    if (!env || env.postedTo !== fid) return;
    env.postedTo = null; env.postedRegionId = null;
    if (typeof log === 'function') log(env.name + ' comes home — the court of ' + _diploName(fid) + ' is no more.', 'ev', 'diplomacy');
  });
  diploPruneLapsed();
  rebuildLegacyAiRelFromDiplomacy();
}

/** Whoever holds no city now: gone (diploOnFactionGone). A fallen power holding one again rises —
 *  met, at peace. The turn's end, and before tribute; safe to run any time. Returns how many fell. */
function diploSweepFallen() {
  ensureDiplomacyState();
  const D = G.diplomacy, pk = II.utils.playerKey();
  const alive = new Set();
  (G.regions || []).forEach(r => { if (r && !r.isSea && r.owner) alive.add(r.owner); });
  const gone = new Set();
  Object.keys(D.factions).forEach(fid => {
    const f = D.factions[fid];
    if (!f) return;
    if (!alive.has(fid)) { if (!f.fallen) gone.add(fid); return; }
    if (f.fallen) {
      f.fallen = null;
      _diploHist(f, 'risen', 'Holds a city again');
      if (f.contact && typeof log === 'function') log(_diploName(fid) + ' rises again.', 'ev', 'diplomacy');
    }
  });
  Object.keys(D.subjects || {}).forEach(sid => {
    const s = D.subjects[sid];
    if (!s) return;
    if (!alive.has(sid)) gone.add(sid);
    else if (s.liege !== pk && !alive.has(s.liege)) gone.add(s.liege);
  });
  Object.keys(D.factionVsFaction || {}).forEach(k => {
    k.split(':').forEach(x => { if (x && x !== pk && !alive.has(x)) gone.add(x); });
  });
  gone.forEach(fid => diploOnFactionGone(fid));
  return gone.size;
}

/** A grievance that grows with each deed, up to a floor, and fades a point a turn. */
function _diploGrievance(fid, id, label, value, floor) {
  const f = _diploRec(fid);
  if (!f) return;
  const ex = (f.modifiers || []).find(m => m.id === id);
  addOpinionModifier(fid, { id, label, value: Math.max(floor, (ex ? ex.value : 0) + value), decayPerTurn: 1, expiresTurn: null });
}
/** You took a town from prev: its owner holds it against you (D24; it used to write to a number the
 *  modifiers overwrite), and so does its liege (D28). A ward's town is your word broken. */
function _diploYouTookTown(prev) {
  const S = G.diplomacy.subjects || {};
  _diploGrievance(prev, 'took_our_towns', 'They took our towns', _dc('townTakenOpinion', -15), _dc('townTakenFloor', -45));
  if (S[prev] && S[prev].liege !== II.utils.playerKey()) {
    _diploGrievance(S[prev].liege, 'took_our_client', 'They took from our client', _dc('clientTownTakenOpinion', -8), _dc('clientTownTakenFloor', -24));
  }
  if (diploIsWard(prev)) {
    _diploEndGuarantee(prev);
    _diploBrandOathbreaker(II.flavour.playerName() + ' turns on those it guaranteed', prev);
    if (typeof log === 'function') log('We have taken a town from ' + _diploName(prev) + ', whose freedom we guaranteed. The world takes note.', 'ba', 'diplomacy');
  }
}

/** A city changed hands (actions.captureRegion): an agent posted there comes home, and a party that
 *  held its last city is gone. */
function diploOnCityChanged(regionId, prevOwner, newOwner) {
  if (prevOwner === newOwner) return;
  _diploNoteTown(prevOwner, newOwner);
  if (II.espionage && II.espionage.cityChanged) II.espionage.cityChanged(regionId);
  if (II.subjects) II.subjects.tidy();
  if (prevOwner && newOwner === II.utils.playerKey()) {
    _diploYouTookTown(prevOwner);
    if (!_diploQuietCapture && (isIndependentOwner(prevOwner) || diploWarBetween(newOwner, prevOwner))) {
      const town = typeof R === 'function' ? R(regionId) : null;
      _diploDeed('townTaken', 'The taking of ' + ((town && town.name) || 'a town'));
      if (prevOwner !== 'neutral') diploAddAE('town', 1, diploTownCulture(regionId, prevOwner));  // the powers count it, not a town won back from rebels (§12)
    }
  }
  // A coalition's member takes a town from you: the fear that raised it eases, a town's worth (§12.6, its goal).
  const _C = G.diplomacy && G.diplomacy.coalition;
  if (prevOwner === II.utils.playerKey() && _C && _C.stage === 'war' && _C.members.indexOf(newOwner) >= 0) diploAddAE('town', -1, diploTownCulture(regionId, newOwner));
  if (!prevOwner || prevOwner === II.utils.playerKey()) return;
  if (!(G.regions || []).some(r => r && !r.isSea && r.owner === prevOwner)) {
    // a great power's last city taken by you: its last king yields (cutscene.js), once the screen is clear; one
    // fallen to another power, or joined by annexation, stays news
    if (newOwner === II.utils.playerKey() && !_diploQuietCapture && typeof AI_DOCTRINES !== 'undefined' && AI_DOCTRINES[prevOwner] && II.cutscene) {
      II.cutscene.playWhenClear('yield', { you: newOwner, fallen: prevOwner });
    }
    diploOnFactionGone(prevOwner);
  }
}

if (typeof window !== 'undefined') {
  window.diploActiveCB = diploActiveCB;
  window.diploGrantCB = diploGrantCB;
  window.diploSetPact = diploSetPact;
  window.diploWarGoalsFor = diploWarGoalsFor;
  window.diploJoinInCandidates = diploJoinInCandidates;
  window.diploRollJoinIns = diploRollJoinIns;
  window.diploBreakTruce = diploBreakTruce;
  window.diploOpenWar = diploOpenWar;
  window.diploDeclareWar = diploDeclareWar;
  window.diploWarBetween = diploWarBetween;
  window.diploPeaceTermsFor = diploPeaceTermsFor;
  window.diploCallToArmsChance = diploCallToArmsChance;
  // (transit + clientage exports live in diplomacy-subjects.js — D4 split)
  window._diploStr = _diploStr;
}

// ── Phase 8 — AI event redesign (FIFO queue, state-transition resolvers) ────
// plan Phase 8 / diplomacy PR6. Events are pure DATA (kind + data) — no
// closures — so they survive save/load and never stack-drop. The resolver is
// code, always present. G.diplomacy.pending is authoritative; the legacy
// G.pendingDipEvents is aliased to the SAME array for back-compat readers.

/** A dispatch in its sender's own voice (events-v2.md §11.3): a playable power's words for the kind
 *  (FACTION_FLAVOUR.factions.<id>.dispatches), its variant by the deal's term or demand, filled from the
 *  dispatch's data — the sum, the town, the power to carve up, your subject. Any other sender keeps the words its
 *  queue site wrote. */
function _diploVoice(ev) {
  const fid = ev.factionId;
  if (!fid || II.utils.isPlayerKey(fid) || typeof FACTION_FLAVOUR === 'undefined' || !FACTION_FLAVOUR.factions[fid]) return;
  const V = (II.flavour.of(fid).dispatches || {})[ev.kind];
  if (!V) return;
  const d = ev.data || {}, variant = d.term || (d.demand === 'gold' ? 'pay' : d.demand);
  const pick = x => (x && typeof x === 'object' ? x[variant] : x);
  const r = d.regionId && R(d.regionId);
  // a province's towns read as one list (§12.6)
  const towns = d.regionIds ? d.regionIds.map(id => R(id) && R(id).name).filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1') : (r ? r.name : '');
  const tok = { name: _diploName(fid), player: _diploThe(II.flavour.playerName(), II.utils.playerKey()), gold: d.cost, town: towns,
    target: d.targetId ? _diploThe(_diploName(d.targetId), d.targetId) : '', subject: d.subjectId ? _diploThe(_diploName(d.subjectId), d.subjectId) : '' };
  const fill = s => String(s).replace(/\{(\w+)\}/g, (m, k) => (tok[k] != null && tok[k] !== '' ? tok[k] : m));
  const t = pick(V.title), x = pick(V.text), l = pick(V.latin);
  if (t) ev.title = fill(t);
  if (x) ev.text = fill(x);
  if (l) ev.latin = fill(l);   // Rome's: its English under its Latin title
  // A coalition's demand (diplomacy-v3.md §12.4): in its leader's voice, under the coalition's name, its members named.
  if (Array.isArray(d.coalition) && d.coalition.length) {
    const names = d.coalition.map(m => _diploThe(_diploName(m), m));
    ev.title = 'The coalition’s demand';
    const line = (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] + ' stand' : names[0] + ' stands')
      + ' with ' + _diploThe(_diploName(fid), fid) + '.';
    ev.text += ' ' + line.charAt(0).toUpperCase() + line.slice(1);
  }
}
/** A name as it reads inside a sentence: a people named as a people takes "the" (the Arverni, the Bituriges Vivisci,
 *  the Massylii, the Colchians), as does an empire or a kingdom (the Seleucid Empire, the Kingdom of Armenia); a city's or a realm's
 *  name doesn't (Rome, Egypt, Massilia). */
function _diploThe(name, fid) {
  const n = String(name || '');
  if (!n || /^the /i.test(n)) return n;
  if (/\b(Empire|Kingdom|League|Confederacy)\b/.test(n)) return 'the ' + n;
  const fd = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid]) || {};
  const plural = w => /(i|ae|es|ans)$/.test(w);
  if ((!/\s/.test(n) && plural(n)) || (fd.independent && plural(n.split(' ')[0]))) return 'the ' + n;
  return n;
}

function diploQueueEvent(ev) {
  if (!ev || !ev.kind) return;
  _diploMeetBy(ev.factionId, ev.kind.replace(/_/g, ' '));   // no card from a stranger
  // A declaration on you: a reaction's card may tell it in the notice's place (events-reactions.js); `told` is
  // the notice come back when none did.
  if (ev.kind === 'war_declared' && !ev.told && II.reactions && II.reactions.warDeclared(ev)) return;
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  // First contact has its chronicle line (establishContact); the gifts need no pop-up per neighbour.
  if (ev.kind === 'embassy') {
    if (ev.factionId) addOpinionModifier(ev.factionId, { id: 'embassy_gift', label: 'Exchanged envoys', value: 3, decayPerTurn: 0, expiresTurn: ((G && G.turn) || 1) + 30 });
    return;
  }
  // A notice is no answer awaited: it doesn't count on the rail or hold up that power's proposals (ED5).
  if (II.diplomacyCards && II.diplomacyCards.isNotice(ev.kind)) {
    II.decisions.open('dip_notice', { kind: ev.kind, fid: ev.factionId || null, color: ev.color || null, title: ev.title, text: ev.text }, { key: ev.kind + ':' + (ev.factionId || '') });
    return;
  }
  _diploVoice(ev);
  if (!Array.isArray(G.diplomacy.pending)) G.diplomacy.pending = [];
  const q = G.diplomacy.pending;
  // One open per sender, kind and subject: a second ally attacked, a second ward taken, still call.
  const dd = ev.data || {};
  const about = dd.allyId || dd.protectedId || dd.targetId || dd.subjectId || dd.minorId || '';
  if (q.some(e => e && e.factionId === (ev.factionId || null) && e.kind === ev.kind && (e.about || '') === about)) return;
  const fr = ev.factionId && G.diplomacy.factions && G.diplomacy.factions[ev.factionId];
  if (fr) (fr._asked || (fr._asked = {}))[ev.kind] = (G && G.turn) || 1;   // processAIDiplomacy's repeat gate
  q.push({
    id: 'dev_' + ((G && G.turn) || 1) + '_' + ev.kind + '_' + (ev.factionId || 'x') + (about ? '_' + about : ''),
    about: about,
    factionId: ev.factionId || null,
    kind: ev.kind,
    color: ev.color || ((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[ev.factionId] && FACTION_DATA[ev.factionId].light) || '#f0c060'),
    title: ev.title || '',
    latin: ev.latin || '',
    text: ev.text || '',
    yesLabel: ev.yesLabel || 'Accept',
    noLabel: ev.noLabel || 'Decline',
    data: ev.data || {},
  });
  G.pendingDipEvents = G.diplomacy.pending;          // legacy alias (same ref)
}

// Apply an event's effect through the state machine + Σ-modifiers.
function _diploApplyEvent(ev, accepted) {
  if (!ev) return;
  const fid = ev.factionId;
  const name = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  const turn = (G && G.turn) || 1;
  const d = ev.data || {};
  switch (ev.kind) {
    case 'tribute_demand':
      if (accepted) {
        if (!actions.payPower(fid, d.cost || 80, 'tribute_demand')) return;
        _diploDeed('tributePaid', 'The tribute to ' + name);
        addOpinionModifier(fid, { id: 'tribute_demanded_paid', label: 'We paid their tribute demand',
          value: 20, decayPerTurn: 0, expiresTurn: turn + 12 });
        if (typeof log === 'function') log('Tribute paid to ' + name + '.', 'go', 'diplomacy');
      } else {
        addOpinionModifier(fid, { id: 'tribute_demand_refused', label: 'We refused their tribute demand',
          value: -25, decayPerTurn: 1, expiresTurn: turn + 20 });
        if (typeof log === 'function') log('Tribute refused. ' + name + ' is incensed.', 'ba', 'diplomacy');
      }
      break;
    // (legacy 'peace_offer' resolver removed — superseded by peace_counter_offer,
    // which prices through the shared war-score engine.)
    case 'ai_peace_demand':
      // R4: a power winning the war dictates terms — indemnity or a region.
      if (accepted) {
        if (d.term === 'cede' && d.regionId) {
          const _cr = (typeof R === 'function') ? R(d.regionId) : null;
          if (typeof actions !== 'undefined' && actions.captureRegion) actions.captureRegion(d.regionId, fid);
          if (typeof log === 'function') {
            log((_cr ? _cr.name : 'The region') + ' is ceded to ' + name + ' — peace at a price.', 'wa', 'diplomacy');
          }
        } else {
          const c = d.cost || 150;
          if (!actions.payPower(fid, c, 'peace_indemnity')) break;
          if (typeof log === 'function') log('An indemnity of ' + c + ' Au buys peace with ' + name + '.', 'wa', 'diplomacy');
        }
        diploMakePeace(fid, 8);
        _diploDeed('tributePaid', 'The price of peace with ' + name);
        // A bitter peace is still peace — exhaustion eases.
        if (G && typeof G.warExhaustion === 'number') G.warExhaustion = Math.max(0, G.warExhaustion - 8);
        if (II.cutscene) II.cutscene.play('peace', { you: II.utils.playerKey(), them: fid, outcome: d.term === 'cede' ? 'lost-town' : 'lost-gold' });
      } else {
        addOpinionModifier(fid, { id: 'demands_defied', label: 'We defied their demands',
          value: -8, decayPerTurn: 1, expiresTurn: turn + 10 });
        if (typeof log === 'function') log('The demand is refused — ' + name + ' presses the war.', 'ba', 'diplomacy');
      }
      break;
    case 'nap_offer':
      // R4: AI-proposed non-aggression — free to sign (they came to us).
      if (accepted) {
        diploSetPact(fid, 'nap', 6, 'active_nap', 'Non-aggression pact', 8);
        if (typeof log === 'function') log('Non-aggression pact signed with ' + name + ' · 6 turns.', 'go', 'diplomacy');
      } else {
        addOpinionModifier(fid, { id: 'nap_declined', label: 'We declined their pact',
          value: -4, decayPerTurn: 1, expiresTurn: turn + 8 });
      }
      break;
    case 'envoy_gift':
      // R4: goodwill either way — returning the honour deepens it.
      if (accepted && actions.payPower(fid, d.cost || 40, 'envoy_gift')) {
        addOpinionModifier(fid, { id: 'gifts_exchanged', label: 'Gifts and honours exchanged',
          value: 16, decayPerTurn: 1, expiresTurn: turn + 16 });
        if (typeof log === 'function') log('Honours returned to ' + name + ' — friendship deepens.', 'go', 'diplomacy');
      } else {
        addOpinionModifier(fid, { id: 'their_gift', label: 'They sent us gifts',
          value: 8, decayPerTurn: 1, expiresTurn: turn + 12 });
        if (typeof log === 'function') log('Gifts from ' + name + ' are received with thanks.', 'ev', 'diplomacy');
      }
      break;
    case 'nap_renew':
      if (accepted && diploRenewNap(fid) && typeof log === 'function') log('The pact with ' + name + ' is renewed for six turns.', 'go', 'diplomacy');
      break;
    case 'trade_offer':
      if (accepted) {
        diploSignTrade(fid);
        addOpinionModifier(fid, { id: 'trade_proposal_accepted', label: 'We accepted their trade offer',
          value: 5, decayPerTurn: 0, expiresTurn: turn + 10 });
        if (typeof log === 'function') log('Trade with ' + name + ': +' + diploTradeIncome(fid) + ' Au a turn, until war or until one of you ends it.', 'go', 'diplomacy');
      } else {
        addOpinionModifier(fid, { id: 'trade_proposal_declined', label: 'We declined their trade offer',
          value: -3, decayPerTurn: 0, expiresTurn: turn + 6 });
      }
      break;
    case 'alliance_offer':
      if (accepted) {
        diploSetPact(fid, 'alliance', 999, 'active_alliance', 'Alliance', 30);
        if (typeof log === 'function') log('Alliance forged with ' + name + '!', 'go', 'diplomacy');
      } else {
        addOpinionModifier(fid, { id: 'alliance_declined', label: 'We declined their alliance',
          value: -5, decayPerTurn: 1, expiresTurn: turn + 10 });
      }
      break;
    case 'ally_call_to_arms':
      if (accepted) {
        // You join your ally's war, on its side: a member, not the leader (§3.1).
        const aw = (d.allyId && diploWarBetween(fid, d.allyId)) || (d.allyId && _diploRecordWar(fid, d.allyId));
        if (!diploOpenWar(II.utils.playerKey(), fid, 'call', aw ? { join: { war: aw, side: _wSide(aw, d.allyId) } } : null)) break;
        if (d.allyId) addOpinionModifier(d.allyId, { id: 'honoured_alliance', label: 'We honoured our alliance',
          value: 10, decayPerTurn: 0, expiresTurn: turn + 12 });
        _diploDeed('callAnswered', 'The call to arms');
        if (typeof log === 'function') log(II.flavour.playerName() + ' honours the alliance and enters war with ' + name + '.', 'ba', 'diplomacy');
      } else if (d.allyId) {
        diploBreakAlliance(d.allyId);
        _diploDeed('callDeclined', 'The call refused');
        addOpinionModifier(d.allyId, { id: 'abandoned_ally', label: 'We abandoned them',
          value: -35, decayPerTurn: 1, expiresTurn: turn + 20 });
        if (typeof log === 'function') log(II.flavour.playerName() + ' abandons its alliance with ' +
          (((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[d.allyId]) || {}).name || d.allyId) + '.', 'wa', 'diplomacy');
      }
      break;
    case 'embassy':
      addOpinionModifier(fid, { id: 'embassy_gift', label: 'Exchanged envoys',
        value: 3, decayPerTurn: 0, expiresTurn: turn + 30 });
      break;
    case 'protection_call':
      // §7: honour the protection (war with the protection CB already granted)
      // or abandon the ward — a hollow guarantee is withdrawn.
      if (accepted) {
        if (!diploOpenWar(II.utils.playerKey(), fid, 'call')) break;
        const fw = _diploRec(fid);
        if (fw && fw.war) { fw.war.goal = 'protection'; fw.war.cbId = 'protection'; }
        _diploDeed('callAnswered', 'The protection honoured');
        if (typeof log === 'function') log((d.fallen ? 'We avenge ' + _diploName(d.protectedId) : 'We honour our protection') + ' — war with ' + name + '!', 'ba', 'diplomacy');
      } else if (d.fallen) {
        // (the claim stays its ten turns: a war goal in the Diplomacy panel)
        if (typeof log === 'function') log('We let the fall of ' + _diploName(d.protectedId) + ' pass — for now.', 'wa', 'diplomacy');
      } else {
        const pf = d.protectedId ? _diploRec(d.protectedId) : null;
        if (pf && pf.guarantee) {
          addOpinionModifier(d.protectedId, { id: 'guarantee_abandoned', label: 'Their guarantee rang hollow',
            value: -20, decayPerTurn: 1, expiresTurn: turn + 15 });
        }
        if (d.protectedId) _diploEndGuarantee(d.protectedId);
        if (typeof log === 'function') log('We look away — our protection of ' +
          (((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[d.protectedId]) || {}).name || d.protectedId) +
          ' rings hollow.', 'wa', 'diplomacy');
      }
      break;
    case 'subject_unrest':
      // §9: loyalty warning — gifts steady them, or let them stew.
      if (accepted && d.subjectId && typeof diploPlacateSubject === 'function') {
        const pr = diploPlacateSubject(d.subjectId);
        if (!pr.ok && pr.why && typeof log === 'function') log(pr.why, 'wa', 'diplomacy');
      }
      break;
    // ── R9 flavour/decision events ──
    case 'border_incident':
      if (accepted) {
        if (typeof actions !== 'undefined') actions.gainGold(40, 'border_reparations');
        addOpinionModifier(fid, { id: 'border_reparations', label: 'They wrung an apology from us',
          value: -6, decayPerTurn: 1, expiresTurn: turn + 10 });
        if (typeof log === 'function') log(name + ' pays 40 Au over the frontier incident — grudgingly.', 'go', 'diplomacy');
      } else {
        addOpinionModifier(fid, { id: 'border_restraint', label: 'They showed restraint on the frontier',
          value: 4, decayPerTurn: 1, expiresTurn: turn + 10 });
        if (typeof log === 'function') log('The incident is let pass — ' + name + ' takes note of our restraint.', 'ev', 'diplomacy');
      }
      break;
    case 'carve_up':
      if (accepted && d.targetId) {
        diploGrantCB(d.targetId, 'coalition', 'Joint campaign with ' + name, 10);
        if (!diploOpenWar(II.utils.playerKey(), d.targetId, 'call')) break;
        const fw = _diploRec(d.targetId);
        if (fw && fw.war) { fw.war.goal = 'conquest'; fw.war.cbId = 'coalition'; }
        _diploDeed('declareClaim', 'The war on ' + _diploName(d.targetId));
        // The schemer marches on your side of your war (it was already fighting them, or starts now).
        const cw = diploWarBetween(II.utils.playerKey(), d.targetId);
        const old = diploWarBetween(fid, d.targetId);
        if (old) delete _diploWars()[old.id];
        if (cw && !_wSide(cw, fid)) _diploJoinWar(cw, fid, _wSide(cw, II.utils.playerKey()));
        addOpinionModifier(fid, { id: 'brothers_in_arms', label: 'We march together',
          value: 12, decayPerTurn: 1, expiresTurn: turn + 15 });
        if (typeof log === 'function') {
          log('The pact is struck — ' + II.flavour.playerName() + ' and ' + name + ' march on ' +
            (((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[d.targetId]) || {}).name || d.targetId) + '.', 'ba', 'diplomacy');
        }
        if (II.cutscene) II.cutscene.play('war', { by: II.utils.playerKey(), on: d.targetId });
      } else if (!accepted) {
        addOpinionModifier(fid, { id: 'carveup_declined', label: 'We declined their scheme',
          value: -4, decayPerTurn: 1, expiresTurn: turn + 8 });
      }
      break;
    case 'subject_autonomy': {
      const sa = G.diplomacy.subjects[fid];
      if (!sa) break;
      if (accepted) {
        sa.loyalty = Math.min(100, (sa.loyalty != null ? sa.loyalty : 50) + 12);
        sa._tributeReliefUntil = turn + _dc('evtAutonomyReliefTurns', 10);
        if (typeof log === 'function') log('Relief granted — ' + name + '’s loyalty steadies (half tribute for a time).', 'ev', 'diplomacy');
      } else {
        sa.loyalty = Math.max(0, (sa.loyalty != null ? sa.loyalty : 50) - 8);
        if (typeof log === 'function') log('The tribute stands — resentment stirs in ' + name + '.', 'wa', 'diplomacy');
      }
      break;
    }
    case 'client_succession': {
      const sc = G.diplomacy.subjects[fid];
      if (!sc) break;
      if (accepted) {
        if (!actions.pay(d.cost || 60, 'client_succession')) break;
        sc.loyalty = Math.min(100, (sc.loyalty != null ? sc.loyalty : 50) + 15);
        if (II.subjectEvents) II.subjectEvents.choseRuler(fid);   // he may grow into it (events-subjects.js)
        if (typeof log === 'function') log('Our loyalist takes the seat in ' + name + ' — loyalty rises.', 'go', 'diplomacy');
      } else {
        sc.loyalty = Math.max(0, (sc.loyalty != null ? sc.loyalty : 50) - 5);
        if (typeof log === 'function') log('The elders of ' + name + ' choose their own — a freer hand, a cooler bond.', 'ev', 'diplomacy');
      }
      break;
    }
    case 'minor_pleads':
      if (accepted && d.minorId) {
        if (typeof diploMakeClient === 'function') diploMakeClient(d.minorId, II.utils.playerKey());
        if (d.threatId) {
          addOpinionModifier(d.threatId, { id: 'sheltered_their_prey', label: 'We shelter their intended prey',
            value: -8, decayPerTurn: 1, expiresTurn: turn + 10 });
        }
        if (typeof log === 'function') log(name + ' comes freely under our protection.', 'go', 'diplomacy');
      }
      if (d.minorId) diploKinDeed(d.minorId, accepted ? 'pleaAnswered' : 'pleaRefused');   // their kin hear of it (diplomacy-v3.md §10.3)
      break;
    case 'peace_counter_offer':
      // §3: the AI's offer priced by the SAME engine as the player's picker —
      // accepting resolves through diploOfferPeaceTerms, no parallel math.
      if (accepted) {
        const r2 = (typeof diploOfferPeaceTerms === 'function')
          ? diploOfferPeaceTerms(fid, { type: d.term || 'white', regionId: d.regionId }) : { ok: false };
        if (!r2.ok) diploMakePeace(fid, 8);            // fallback: still end the war
        if (typeof log === 'function') {
          if (!r2.ok) _diploDeed('peaceWhite', 'The peace with ' + name);
          log(r2.ok ? 'Peace concluded with ' + name + '.' : 'Peace concluded with ' + name + ' — their terms no longer stood; a white peace.', 'go', 'diplomacy');
        }
        if (II.cutscene) II.cutscene.play('peace', { you: II.utils.playerKey(), them: fid,
          outcome: !r2.ok ? 'white' : d.term === 'reparations' ? 'won-gold' : d.term === 'cede' ? 'won-town' : 'white' });
      } else {
        addOpinionModifier(fid, { id: 'peace_offer_refused', label: 'We spurned their peace offer',
          value: -5, decayPerTurn: 1, expiresTurn: turn + 8 });
        if (typeof log === 'function') log('The offer is refused — the war goes on.', 'wa', 'diplomacy');
      }
      break;
    case 'ultimatum': {
      // diplomacy-subjugation §2: accept = demand applied, war averted for 6
      // turns; defy (or fail to pay) = the promised war arrives next turn.
      const fu = _diploRec(fid);
      if (accepted) {
        if (d.demand === 'gold') {
          if (!actions.payPower(fid, d.cost || 150, 'ultimatum')) break;   // barred at the answer (diploEventBar)
        } else if (d.demand === 'cede' && d.regionId) {
          // a town, or a province's towns: those still yours go to them (§12.6)
          (d.regionIds || [d.regionId]).forEach(id => { const r = R(id); if (r && r.owner === II.utils.playerKey()) actions.captureRegion(id, fid); });
        } else if (d.demand === 'release' && d.subjectId && typeof diploReleaseSubject === 'function') {
          diploReleaseSubject(d.subjectId);
        }
        _diploDeed('tributePaid', 'The ultimatum of ' + name);
        addOpinionModifier(fid, { id: 'they_extorted_us', label: 'They extorted us',
          value: -10, decayPerTurn: 1, expiresTurn: turn + 12 });
        if (fu) { fu._ultimatumCooldownUntil = turn + 6; fu._ultimatumSent = null; }
        if (typeof log === 'function') log('The demand is met — ' + name + ' stands down, for now.', 'ev', 'diplomacy');
        if (d.coalition) diploEndCoalition('its demand is met');
      } else {
        if (fu) { fu._ultimatumDeclined = turn; fu._ultimatumSent = null; }
        if (typeof log === 'function') log('The ultimatum is defied — ' + name + ' prepares for war!', 'ba', 'diplomacy');
      }
      break;
    }
    case 'war_declared':
    case 'coalition':
    default:
      break;                                          // informational — state already applied
  }
  rebuildLegacyAiRelFromDiplomacy();
}

/** Answer one queued event. The popup and the Strategy queue both go through
 *  here, so the two can never apply an event differently. Returns true if an
 *  event was found and resolved. */
function diploResolveEvent(evOrId, accepted) {
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  const q = (G.diplomacy && G.diplomacy.pending) || [];
  const ev = (typeof evOrId === 'string') ? q.find(e => e && e.id === evOrId) : evOrId;
  if (!ev) return false;
  if (accepted && diploEventBar(ev)) return false;    // a yes you can't pay isn't taken
  const lapsed = diploEventLapse(ev);
  if (lapsed) {
    const i0 = q.indexOf(ev);
    if (i0 >= 0) q.splice(i0, 1);
    _diploLogLapse(ev, lapsed);
    return true;
  }
  // Back-compat: a same-session legacy event may still carry closures.
  if (accepted && typeof ev.onAccept === 'function') ev.onAccept();
  else if (!accepted && typeof ev.onDecline === 'function') ev.onDecline();
  else _diploApplyEvent(ev, accepted);
  const i = q.indexOf(ev);
  if (i >= 0) q.splice(i, 1);
  return true;
}

// Show the next pending event. ≤3 shown per turn, chained on resolve; the
// remainder PERSIST in the queue — but they are also answerable at any time
// from Strategy → Diplomacy, which is where the coin points.
// One on screen at a time (decisions.js): not while the end of the turn plays, or another pop-up is up. Answering one hands on to the next (showEventPopup's close → drainDeferredEvents).
// Returns true if one is now on screen.
function diploShowNextEvent() {
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  if (window._eventsDeferred) return false;
  const up = document.getElementById('eventscreen');
  if (up && up.style.display === 'flex') return false;
  diploPruneLapsed();
  const q = G.diplomacy && G.diplomacy.pending;
  if (!Array.isArray(q) || !q.length) return false;
  const turn = (G && G.turn) || 1;
  if (G.diplomacy._evTurn !== turn) { G.diplomacy._evTurn = turn; G.diplomacy._evShown = 0; }
  if ((G.diplomacy._evShown || 0) >= 3) return false;
  const ev = q[0];
  showEventPopup(II.diplomacyCards.cardFor(ev, accepted => {
    diploResolveEvent(ev, accepted);
    G.diplomacy._evShown = (G.diplomacy._evShown || 0) + 1;
  }));
  return true;
}

// ── An answer re-checks itself (diplomacy-politics-v2.md §3 point 3) ─────────
/** Does this dispatch still fit the world? '' if it does, else why it lapses (a few words). */
function diploEventLapse(ev) {
  if (!ev) return 'gone';
  const pk = II.utils.playerKey();
  const d = ev.data || {};
  const fid = ev.factionId;
  const alive = id => !!id && (G.regions || []).some(r => r && !r.isSea && r.owner === id);
  const rec = fid ? _diploRec(fid) : null;
  const S = (G.diplomacy && G.diplomacy.subjects) || {};
  const yourSubject = id => !!(S[id] && S[id].liege === pk);
  const atWar = !!(rec && rec.state === 'war');
  const bound = !!(rec && (_DIPLO_PACTS.indexOf(rec.state) >= 0 || rec.state === 'vassal')) || yourSubject(fid);
  const nm = _diploName(fid);
  const gone = id => _diploName(id) + ' holds no city';
  const cityOf = (id, owner) => { const r = (typeof R === 'function') ? R(id) : null; return r && r.owner === owner ? '' : (r ? r.name : 'the city') + ' has changed hands'; };
  switch (ev.kind) {
    case 'war_declared': case 'coalition':
      return '';                                       // notices of what has happened
    case 'nap_renew':
      if (!alive(fid)) return gone(fid);
      return rec && rec.state === 'nap' ? '' : 'the pact with ' + nm + ' has ended';
    case 'embassy': case 'border_incident':
      return alive(fid) ? '' : gone(fid);
    case 'tribute_demand': case 'envoy_gift':
      if (!alive(fid)) return gone(fid);
      return atWar ? 'at war with ' + nm + ' now' : '';
    case 'nap_offer': case 'trade_offer': case 'alliance_offer': {
      if (!alive(fid)) return gone(fid);
      if (atWar) return 'at war with ' + nm + ' now';
      if (rec && (rec.state === 'vassal' || yourSubject(fid))) return nm + ' is your subject now';
      if (rec && (rec.state === ev.kind.replace('_offer', '') || rec.state === 'alliance')) return 'already signed';
      return '';
    }
    case 'ai_peace_demand':
      if (!alive(fid)) return gone(fid);
      if (!atWar) return 'the war with ' + nm + ' is over';
      return d.term === 'cede' && d.regionId ? cityOf(d.regionId, pk) : '';
    case 'peace_counter_offer':
      if (!alive(fid)) return gone(fid);
      if (!atWar) return 'the war with ' + nm + ' is over';
      if (d.term !== 'cede' || !d.regionId) return '';
      return cityOf(d.regionId, fid) || (diploCedableTowns(fid).some(r => r.id === d.regionId) ? '' : nm + ' will not give up ' + R(d.regionId).name);
    case 'ultimatum':
      if (!alive(fid)) return gone(fid);
      if (atWar) return 'at war with ' + nm + ' now';
      if (bound) return 'bound to ' + nm + ' now';
      if (d.demand === 'cede' && d.regionId) {
        const ids = d.regionIds || [d.regionId];
        return ids.some(id => { const r = R(id); return r && r.owner === pk; }) ? '' : (ids.length > 1 ? 'those towns have changed hands' : cityOf(d.regionId, pk));
      }
      if (d.demand === 'release' && d.subjectId && !yourSubject(d.subjectId)) return _diploName(d.subjectId) + ' is not your subject now';
      return '';
    case 'ally_call_to_arms': {
      const ally = d.allyId ? _diploRec(d.allyId) : null;
      if (!alive(fid)) return gone(fid);
      if (!ally || !alive(d.allyId)) return gone(d.allyId);
      if (ally.state !== 'alliance') return 'no longer allied to ' + _diploName(d.allyId);
      if (atWar) return 'already at war with ' + nm;
      if (bound) return 'bound to ' + nm;
      if (diploFvFState(fid, d.allyId) !== 'war') return nm + ' and ' + _diploName(d.allyId) + ' are at peace';
      return '';
    }
    case 'protection_call': {
      const ward = d.protectedId ? _diploRec(d.protectedId) : null;
      if (!alive(fid)) return gone(fid);
      if (!II.utils.aiDoctrineFor(fid)) return nm + ' is no great power';   // a call queued before minors were left out
      // (overrun: its people holds nothing, and is no one's now — the call is to avenge them)
      if (!d.fallen && !alive(d.protectedId)) return gone(d.protectedId);
      if (!d.fallen && !yourSubject(d.protectedId) && !(ward && ward.guarantee) && !diploIsWard(d.protectedId)) return _diploName(d.protectedId) + ' is not under your protection now';
      if (atWar) return 'already at war with ' + nm;
      if (bound) return 'bound to ' + nm;
      return '';
    }
    case 'carve_up': {
      const t = d.targetId ? _diploRec(d.targetId) : null;
      if (!alive(fid)) return gone(fid);
      if (!t || !alive(d.targetId)) return gone(d.targetId);
      if (atWar) return 'at war with ' + nm + ' now';
      if (t.state === 'war') return 'already at war with ' + _diploName(d.targetId);
      if (_DIPLO_PACTS.indexOf(t.state) >= 0 || t.state === 'vassal' || yourSubject(d.targetId) || t.guarantee) return 'bound to ' + _diploName(d.targetId);
      return '';
    }
    case 'subject_unrest': case 'subject_autonomy': case 'client_succession': {
      const sid = d.subjectId || fid;
      return yourSubject(sid) ? '' : _diploName(sid) + ' is not your subject now';
    }
    case 'minor_pleads':
      if (!alive(d.minorId)) return gone(d.minorId);
      if (S[d.minorId]) return _diploName(d.minorId) + ' is ' + (yourSubject(d.minorId) ? 'your subject' : _diploName(S[d.minorId].liege) + '’s subject') + ' already';
      return '';
    default:
      return '';
  }
}

/** What bars a yes now: '' if nothing, else the reason (the price you can't pay, the envoys
 *  still on the road). Its price is in the yes's own words. */
function diploEventBar(ev) {
  if (!ev) return '';
  const d = ev.data || {};
  if (ev.kind === 'nap_renew' && !diploCanSpendInfluence('renew').ok) return 'You have ' + Math.floor(diploInfluence()) + ' ' + diploInfluenceWord() + '.';
  let cost = 0;
  switch (ev.kind) {
    case 'tribute_demand': cost = d.cost || 80; break;
    case 'envoy_gift': cost = d.cost || 40; break;
    case 'client_succession': cost = d.cost || 60; break;
    case 'ai_peace_demand': if (d.term !== 'cede') cost = d.cost || 150; break;
    case 'ultimatum': if (d.demand === 'gold') cost = d.cost || 150; break;
    case 'subject_unrest': {
      const s = d.subjectId && G.diplomacy.subjects[d.subjectId];
      const cd = _dc('placateCooldown', 5);
      const since = s && s._lastPlacated ? ((G && G.turn) || 1) - s._lastPlacated : cd;
      if (since < cd) return 'Envoys already sent — again in ' + (cd - since) + (cd - since === 1 ? ' turn' : ' turns') + '.';
      cost = _dc('placateCost', 60);
      break;
    }
  }
  return cost > 0 && (G.gold || 0) < cost ? 'You have ' + Math.floor(G.gold || 0) + ' Au.' : '';
}

function _diploLogLapse(ev, why) {
  if (typeof log === 'function') log((ev.title || 'An answer') + ' — lapsed: ' + why + '.', 'ev', 'diplomacy');
}
/** Drop the dispatches the world has moved past, each with its line. Before a dispatch is shown, at
 *  the turn's end, and when a party falls. */
function diploPruneLapsed() {
  const D = G.diplomacy;
  if (!D || !Array.isArray(D.pending) || !D.pending.length) return 0;
  const keep = [], dropped = [];
  D.pending.forEach(ev => { const why = diploEventLapse(ev); if (why) dropped.push([ev, why]); else keep.push(ev); });
  if (!dropped.length) return 0;
  D.pending.length = 0;
  keep.forEach(ev => D.pending.push(ev));            // the same array: G.pendingDipEvents aliases it
  dropped.forEach(([ev, why]) => { if (ev) _diploLogLapse(ev, why); });
  return dropped.length;
}

/** Each turn, after the AI's diplomacy: a coalition against you forms, holds or ends (diplomacy-coalition.js). */
function diploCheckCoalition() {
  if (!G.diplomacy || !G.diplomacy.factions) return;
  diploCoalitionTick();
}

if (typeof window !== 'undefined') {
  window.diploQueueEvent = diploQueueEvent;
  window.diploShowNextEvent = diploShowNextEvent;
  window.diploPruneLapsed = diploPruneLapsed;
  window.diploResolveEvent = diploResolveEvent;
  window.diploCheckCoalition = diploCheckCoalition;
}

// ── canWage — the single shared "are these two allowed to fight here" gate ───
// improved-ai.md §5.1. BOTH the player attack handler and the AI brain call
// this. PHASE 4: internals now read the real G.diplomacy state machine +
// contact flag (Phase 0 reproduced legacy behaviour; call sites unchanged).
//
// attackerFid : faction id of the attacker (II.utils.playerKey() = the player).
// defenderRegion : a G.regions entry (or its id) being attacked.
// An AI great power's client (or vassal) is fought as its liege is: who you must be at war with to take its towns
// (the user, 2026-12-14: C45 — the mirror of your own clients' protection, _diploProtectionCall). → its liege, else
// the owner itself.
function diploWarPartyOf(owner) {
  const s = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[owner];
  return s && s.liege && !II.utils.isPlayerKey(s.liege) && II.utils.aiDoctrineFor(s.liege) ? s.liege : owner;
}

function canWage(attackerFid, defenderRegion) {
  const def = (typeof defenderRegion === 'string')
    ? (typeof R === 'function' ? R(defenderRegion) : null)
    : defenderRegion;
  if (!def || !attackerFid) return false;
  const defOwner = def.owner;
  if (!defOwner || defOwner === attackerFid) return false;   // never attack self

  // diplomacy-subjugation: subject land is off-limits to its own liege (release
  // them first), and a subject never attacks its liege or a fellow subject.
  if (G.diplomacy && G.diplomacy.subjects) {
    const S = G.diplomacy.subjects;
    if (S[defOwner] && S[defOwner].liege === attackerFid) return false;
    if (S[attackerFid]) {
      if (S[attackerFid].liege === defOwner) return false;
      if (S[defOwner] && S[defOwner].liege === S[attackerFid].liege) return false;
    }
  }

  // An AI power's client, attacked by you or another great power: as its liege (C45). A minor's raid stays its own.
  const party = diploWarPartyOf(defOwner);
  if (party !== defOwner && party !== attackerFid && (II.utils.isPlayerKey(attackerFid) || II.utils.aiDoctrineFor(attackerFid))) {
    return canWage(attackerFid, { owner: party });
  }

  // The matchup's AI side = whichever party carries a diplomacy record vs Rome.
  const aiSide = attackerFid === II.utils.playerKey() ? defOwner
               : (defOwner === II.utils.playerKey() ? attackerFid : null);

  // AI-vs-AI / AI-vs-independent: free adjacency war, but for a truce between the two, and a power bound to
  // you by a pact or a truce leaves your subjects alone (diplomacy-politics-v2.md D7). The AI's own target
  // choice (ai.js) and a siege's hold (siege.js) both read it here.
  if (!aiSide) {
    if (diploFvFState(attackerFid, defOwner) === 'truce') return false;
    const sub = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[defOwner];
    const bound = sub && II.utils.isPlayerKey(sub.liege) && G.diplomacy.factions && G.diplomacy.factions[attackerFid];
    // …and one not at war with you leaves alone the city your army stands in: to strike it is to strike you (the user, 2026-12-16)
    if (bound && bound.state !== 'war' && Object.values(G.armies || {}).some(a => a && String(a.locationId) === String(def.id) && (!a.faction || II.utils.isPlayerKey(a.faction)) && Array.isArray(a.units) && a.units.length)) return false;
    return !(bound && _DIPLO_PACTS.indexOf(bound.state) >= 0);
  }

  const f = (G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions[aiSide] : null;
  // Independent tribes / poleis have no diplomacy record → always fightable
  // (preserves the churn the AI hosts need). Unknown ids: deny defensively.
  if (!f) return (typeof AI_DOCTRINES === 'undefined') || !II.utils.aiDoctrineFor(aiSide) ? true : false;

  // §3 first-contact gate: an unmet faction's border is closed BOTH ways —
  // this is the fix for "at war with 3 factions you never met by turn 5".
  if (!f.contact) return false;

  // §2 pacts / truce hard-block war in BOTH directions for their duration.
  if (f.state === 'truce' || f.state === 'nap' ||
      f.state === 'trade' || f.state === 'alliance') return false;

  // A declared war is free for both sides — that is the point of the state.
  if (f.state === 'war') return true;

  // peace / cold_war (met, no pact, no declared war):
  // diplomacy-refinement R3 — NEITHER side slides into war by attacking.
  // War against a contacted great power starts ONLY through a formal
  // declaration (the player's declare_war modal with its goal picker and
  // coalition risk, or the AI's ultimatum/declaration arc). Minors have no
  // record and never reach this tail.
  return false;
}

if (typeof window !== 'undefined') {
  window.ensureDiplomacyState = ensureDiplomacyState;
  window.rebuildLegacyAiRelFromDiplomacy = rebuildLegacyAiRelFromDiplomacy;
  window.recomputeOpinion = recomputeOpinion;
  window.canWage = canWage;
  window.addOpinionModifier = addOpinionModifier;
  window.diploTributeDemandCooldown = diploTributeDemandCooldown;
  window.removeOpinionModifier = removeOpinionModifier;
  window.diploEnterWar = diploEnterWar;
  window.diploSignTruce = diploSignTruce;
  window.diploPactExpire = diploPactExpire;
  window.diploBreakAlliance = diploBreakAlliance;
  window.establishContact = establishContact;
  window.diploSweepContact = diploSweepContact;
  window.diplomacyEndOfTurnTick = diplomacyEndOfTurnTick;
  window.diploInitNewCampaign = diploInitNewCampaign;
  window.aiConsiderWarDeclaration = aiConsiderWarDeclaration;
  window.diploOnAiConquest = diploOnAiConquest;
  window.diploNews = diploNews;
  window.diploSetFvF = diploSetFvF;
  window.diploFvFState = diploFvFState;
  window.diploAtWar = diploAtWar;
  window.diploMarkFactionWar = diploMarkFactionWar;
  window.diploQueueAllyCall = diploQueueAllyCall;
  // (subject registry/lifecycle exports live in diplomacy-subjects.js — D4 split)
  window.diploPowerRatio = diploPowerRatio;
  window.diploStrengthVerdict = diploStrengthVerdict;
  window.diploWarScore = diploWarScore;
  window.diploPeaceTermCost = diploPeaceTermCost;
  window.diploOfferPeaceTerms = diploOfferPeaceTerms;
}

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.diplomacy = Object.assign(II.diplomacy || {}, {
  met:               diploMet,
  warPartyOf:        diploWarPartyOf,
  ensureState:       ensureDiplomacyState,
  recomputeOpinion:  recomputeOpinion,
  reading:           diploReading,
  addOpinionModifier:addOpinionModifier,
  tributeDemandCooldown: diploTributeDemandCooldown,
  tributeDemandSum: diploTributeDemandSum,
  tributeCooldown: diploTributeCooldown,
  removeOpinionModifier:removeOpinionModifier,
  enterWar:          diploEnterWar,
  openWar:           diploOpenWar,
  seedWar:           diploSeedWar,
  metAge:            diploMetAge,
  warBetween:        diploWarBetween,
  warsOf:            diploWarsOf,
  warRole:           diploWarRole,
  makePeace:         diploMakePeace,
  peaceTermsFor:     diploPeaceTermsFor,
  cedableTowns:      diploCedableTowns,
  cedableCapital:    diploCedableCapital,
  noteBattle:        diploNoteBattle,
  callToArms:        diploCallToArms,
  callToArmsChance:  diploCallToArmsChance,
  declareWar:        diploDeclareWar,
  onFactionGone:     diploOnFactionGone,
  sweepFallen:       diploSweepFallen,
  onCityChanged:     diploOnCityChanged,
  onAiConquest:      diploOnAiConquest,
  onAiAssault:       diploOnAiAssault,
  protectionOf:      diploProtectionOf,
  restoreDue:        diploRestoreDue,
  restoreOnCapture:  diploRestoreOnCapture,
  eventLapse:        diploEventLapse,
  eventBar:          diploEventBar,
  pruneLapsed:       diploPruneLapsed,
  atWar:             diploAtWar,
  signTruce:         diploSignTruce,
  pactExpire:        diploPactExpire,
  breakAlliance:     diploBreakAlliance,
  establishContact:  establishContact,
  sweepContact:      diploSweepContact,
  // History (diplomacy-v3.md §7)
  historyBetween:    diploHistoryBetween,
  seedHistory:       diploSeedHistory,
  historyTargetMult: diploHistoryTargetMult,
  // Trade (diplomacy-v3.md §3.2)
  tradeIncome:       diploTradeIncome,
  tradePartners:     diploTradePartners,
  signTrade:         diploSignTrade,
  endTrade:          diploEndTrade,
  // Peace engine + power rank (diplomacy-subjugation)
  powerRatio:        diploPowerRatio,
  strengthVerdict:   diploStrengthVerdict,
  warScore:          diploWarScore,
  warScoreParts:     diploWarScoreParts,
  reparationsGold:   diploReparationsGold,
  peaceTermCost:     diploPeaceTermCost,
  offerPeaceTerms:   diploOfferPeaceTerms,
  // (subjects / clientage / transit surface: diplomacy-subjects.js — D4 split)
});
