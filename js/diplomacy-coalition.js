// ── DIPLOMACY — COALITIONS: how the powers answer a conqueror ─────────────────
// docs/features/Implemented/diplomacy-v3.md §12; the plan is generals-and-late-game.md §8 (steps 1–5, decided). Same namespace
// as diplomacy.js (II.diplomacy); loads after diplomacy-influence.js.
//
// Step 2, aggressive expansion (diplomacy-rework.md §17.2), kept by culture (§12.3): G.diplomacy.ae = { all, by:
// { culture: n } }, each 0–100. A deed (DIPLOMACY_CONSTANTS.ae) counts under the culture of the people it falls on —
// a town's native people, else its owner's — and an oath broken under `all`, which weighs with everyone. Each fades a
// little every turn, faster in peace. A met power holds against you, as "wary", `all` plus each culture's share × its
// concern for that culture (CULTURE_CONCERN), more if it borders you. That opinion is what carries it to the gates
// that already exist: the join-in roll's −40, the hostile pips' −50.

function _diploAEState() {
  if (!G.diplomacy.ae || typeof G.diplomacy.ae !== 'object') G.diplomacy.ae = { all: 0, by: {} };
  if (!G.diplomacy.ae.by) G.diplomacy.ae.by = {};
  return G.diplomacy.ae;
}
/** The culture a power or a people answers to (null for the rebels). */
function diploCultureOf(owner) { return (owner && FACTION_DATA[owner] && FACTION_DATA[owner].culture) || null; }
/** A town's people: its native people's culture, else its owner's (a great power's own towns have no native people). */
function diploTownCulture(regionId, owner) {
  const r = typeof R === 'function' ? R(regionId) : null;
  return (r && diploCultureOf(nativeIndependentOwnerForRegion(r))) || diploCultureOf(owner);
}
/** A deed of yours the powers count (DIPLOMACY_CONSTANTS.ae[deed]), `times` over, against `culture`'s people. An oath
 *  broken counts with everyone. */
function diploAddAE(deed, times, culture) {
  const k = _dc('ae', {});
  const v = (k[deed] || 0) * (times == null ? 1 : times);
  if (!v || !G.diplomacy) return;
  const A = _diploAEState();
  const add = (cur) => Math.max(0, Math.min(100, (cur || 0) + v));
  if ((k.oaths || []).indexOf(deed) >= 0 || !culture) A.all = add(A.all);
  else A.by[culture] = add(A.by[culture]);
}
/** What power fid's people take to heart of your aggression: `all`, and each culture's share × its concern. */
function _diploAEFelt(fid) {
  const A = (G.diplomacy && G.diplomacy.ae && typeof G.diplomacy.ae === 'object') ? G.diplomacy.ae : { all: 0, by: {} };
  const own = CULTURE_CONCERN[diploCultureOf(fid)] || {}, other = _dc('ae', {}).other || 0;
  let felt = A.all || 0;
  for (const c in A.by) felt += A.by[c] * (own[c] != null ? own[c] : other);
  return felt;
}
/** How warily power fid looks at you for it: what its people feel, more for a neighbour. */
function diploWaryOf(fid) {
  const k = _dc('ae', {});
  return Math.round(_diploAEFelt(fid) * (_diploFactionsBorder(fid, II.utils.playerKey()) ? (k.near || 0.5) : (k.far || 0.25)));
}
/** Your aggression as the Powers tab shows it: [{ culture (null for oaths), word, value }], the largest first. */
function diploAERows() {
  const A = (G.diplomacy && G.diplomacy.ae && typeof G.diplomacy.ae === 'object') ? G.diplomacy.ae : { all: 0, by: {} };
  const rows = Object.keys(A.by).map(c => ({ culture: c, value: Math.round(A.by[c]),
    word: (FACTION_FLAVOUR.cultures[c] && FACTION_FLAVOUR.cultures[c].terms && FACTION_FLAVOUR.cultures[c].terms.adj) || c }));
  if (A.all) rows.push({ culture: null, word: 'Oaths', value: Math.round(A.all) });
  return rows.filter(r => r.value > 0).sort((a, b) => b.value - a.value);
}
/** Are you at war with anyone? (Aggressive expansion fades slower while you are.) */
const _diploAtWarAny = () => diploWarsOf(II.utils.playerKey()).length > 0;
/** End of turn: each share fades, then every met power's wariness is set from them. */
function diploTickAE() {
  const k = _dc('ae', {}), A = _diploAEState(), fade = _diploAtWarAny() ? (k.fadeWar || 0) : (k.fadePeace || 0);
  A.all = Math.max(0, (A.all || 0) - fade);
  for (const c in A.by) { A.by[c] = Math.max(0, A.by[c] - fade); if (!A.by[c]) delete A.by[c]; }
  const label = II.flavour.playerName() + '’s conquests alarm us';
  for (const fid of _diploFactionIds()) {
    const f = G.diplomacy.factions[fid];
    if (!f || !f.contact || f.fallen) continue;
    const w = f.state === 'vassal' ? 0 : diploWaryOf(fid);          // kneeling, it fears you no more
    if (w > 0) addOpinionModifier(fid, { id: 'wary_of_you', label, value: -w, decayPerTurn: 0, expiresTurn: null });
    else removeOpinionModifier(fid, 'wary_of_you');
  }
}

// ── Step 3: the AI measures you against the bloc (§12.4) ──────────────────────
// When an AI weighs war on you (aiConsiderWarDeclaration; ai.js _aiMaybeDeclareLocalWar) it counts beside its own
// strength every power already hostile to you, so three can declare where one alone wouldn't dare.

/** Is power fid hostile to you: at war with you, at −50 or worse, or in a coalition against you? */
function diploHostileToYou(fid) {
  const f = _diploRec(fid);
  if (!f || !f.contact || f.fallen || f.state === 'vassal') return false;
  return f.state === 'war' || (f.opinion || 0) <= -50 || _diploInCoalition(fid);
}
/** The other powers already hostile to you, besides fid. */
function diploHostileBloc(fid) { return _diploFactionIds().filter(x => x !== fid && diploHostileToYou(x)); }

// ── Step 4: a coalition (§12.4) ───────────────────────────────────────────────
// G.diplomacy.coalition = { leader, members, formed, stage: 'demand' | 'war' }. It forms when coalitionMin met powers
// are each hostile to you, each at least coalitionWary wary of your aggression, none bound to you by a pact. Its
// leader (the strongest) sends the ultimatum that exists; met, it breaks up; defied, the leader declares and every
// member joins that one war — and a war you open on any member brings the rest to its side. Members keep a truce
// among themselves while it lasts. It ends with its war (peace with the leader ends it for all, as today), or when its
// leader falls; then none forms for coalitionCooldown turns.

const _diploCoalition = () => (G && G.diplomacy && G.diplomacy.coalition) || null;
function _diploInCoalition(fid) { const C = _diploCoalition(); return !!(C && C.members.indexOf(fid) >= 0); }
const _diploNames = ids => { const n = ids.map(_diploName); return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || ''; };

/** The powers that would league against you now. */
function diploCoalitionCandidates() {
  const S = G.diplomacy.subjects || {};
  return _diploFactionIds().filter(fid => {
    const f = G.diplomacy.factions[fid];
    if (!f || !f.contact || f.fallen || f.state === 'vassal' || S[fid]) return false;
    if (_DIPLO_PACTS.indexOf(f.state) >= 0) return false;                 // a pact or a truce with you holds
    if (!(f.state === 'war' || (f.opinion || 0) <= -50)) return false;
    return diploWaryOf(fid) >= _dc('coalitionWary', 10);
  });
}
/** Members at peace among themselves: wars between them end, and a truce holds `turns` (while it lasts, long). */
function _diploCoalitionPeace(members, turns) {
  const D = G.diplomacy, until = ((G && G.turn) || 1) + turns;
  if (!D.fvfTruceUntil) D.fvfTruceUntil = {};
  for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) {
    const x = members[i], y = members[j];
    const w = diploWarBetween(x, y);
    if (w) _diploEndWar(w, turns);
    else if (diploFvFState(x, y) === 'war') _diploPairTruce(x, y, turns);
    diploSetFvF(x, y, 'truce');
    D.fvfTruceUntil[x + ':' + y] = D.fvfTruceUntil[y + ':' + x] = until;
  }
}
function _diploFormCoalition(members) {
  const pk = II.utils.playerKey(), turn = (G && G.turn) || 1, me = II.flavour.playerName();
  const leader = members.slice().sort((a, b) => _diploStr(b) - _diploStr(a))[0];
  G.diplomacy.coalition = { leader, members: members.slice(), formed: turn, stage: 'demand' };
  _diploCoalitionPeace(members, 999);
  members.forEach(m => _diploHist(_diploRec(m), 'coalition', 'Joined the coalition against us'));
  diploQueueEvent({ factionId: leader, kind: 'coalition', color: '#e08040', title: 'A coalition forms against ' + me,
    text: _diploNames(members) + ' league together against ' + me + ', led by ' + _diploName(leader) + '. Their demand will follow.' });
  diploNews(turn, 'A coalition forms against ' + me + ', led by ' + _diploName(leader), 'coalition');
  if (typeof log === 'function') log('A coalition forms against ' + me + ': ' + _diploNames(members) + ', led by ' + _diploName(leader) + '.', 'ba', 'diplomacy');
  const w = diploWarBetween(pk, leader);
  if (w) { diploCoalitionMarch(leader, w); return; }                    // already at war: the rest join it now
  _aiQueueUltimatum(leader, _diploRec(leader), (G.regions || []).filter(r => r && !r.isSea && r.owner === leader), { coalition: members });
}
/** A war opened between you and a coalition member: the other members take its side, in that one war. */
function diploCoalitionMarch(fid, w) {
  const C = _diploCoalition(), pk = II.utils.playerKey();
  if (!C || C.members.indexOf(fid) < 0 || !w) return;
  const side = _wSide(w, fid);
  if (!side) return;
  if (C.stage !== 'war') C.warTurn = (G && G.turn) || 1;
  C.stage = 'war';
  const joined = C.members.filter(m => m !== fid && !_wSide(w, m) && diploOpenWar(m, pk, 'coalition', { join: { war: w, side } }));
  if (!joined.length) return;
  const turn = (G && G.turn) || 1;
  if (typeof log === 'function') log('The coalition marches: ' + _diploNames(joined) + ' join' + (joined.length === 1 ? 's' : '') + ' the war beside ' + _diploName(fid) + '.', 'ba', 'diplomacy');
  diploNews(turn, 'The coalition marches on ' + II.flavour.playerName(), 'coalition');
}
/** It breaks up (its demand met, its war over, its leader fallen): its truces run out as any other; none forms
 *  for coalitionCooldown turns. The last one is kept as it ended (G.diplomacy.coalitionLast). */
function diploEndCoalition(why) {
  const C = _diploCoalition();
  if (!C) return;
  const turn = (G && G.turn) || 1, me = II.flavour.playerName();
  _diploCoalitionPeace(C.members, _dc('coalitionCooldown', 10));
  G.diplomacy.coalitionLast = { leader: C.leader, members: C.members.slice(), formed: C.formed, warTurn: C.warTurn || null, ended: turn, why: why || '' };
  G.diplomacy.coalition = null;
  G.diplomacy.coalitionCooldownUntil = turn + _dc('coalitionCooldown', 10);
  diploNews(turn, 'The coalition against ' + me + ' breaks up', 'coalition');
  if (typeof log === 'function') log('The coalition against ' + me + ' breaks up' + (why ? ' — ' + why : '') + '.', 'ev', 'diplomacy');
}
/** Each turn (from the AI's diplomacy, diploCheckCoalition): keep it, or end it, or form one. */
function diploCoalitionTick() {
  ensureDiplomacyState();
  const D = G.diplomacy, pk = II.utils.playerKey(), turn = (G && G.turn) || 1, C = D.coalition;
  if (C) {
    C.members = C.members.filter(m => { const f = _diploRec(m); return f && !f.fallen && f.state !== 'vassal'; });
    if (C.members.indexOf(C.leader) < 0) return diploEndCoalition('its leader is gone');
    if (C.members.length < 2) return diploEndCoalition('too few remain');
    if (C.stage === 'war' && !diploWarBetween(pk, C.leader)) return diploEndCoalition('its war is over');
    // A demand that brought no war (the leader bound elsewhere, the answer lost): it melts away.
    if (C.stage === 'demand' && turn - C.formed > 6) return diploEndCoalition('its demand came to nothing');
    if (C.stage === 'war' && _dc('coalitionTogether', true)) _diploCoalitionAtWar(C);
    return;
  }
  if (turn < (D.coalitionCooldownUntil || 0)) return;
  const cand = diploCoalitionCandidates();
  if (cand.length >= _dc('coalitionMin', 3)) _diploFormCoalition(cand);
}

// ── Step 5: acting together, while its war lasts (§12.6; generals-and-late-game.md §8a) ──
// The fronts and the way through are the AI's (ai-coalition.js); here, each turn of its war: a member with no border
// with you pays the leader its subsidy; its goal met (too few members still that wary of you), the leader offers peace
// on what each side holds; from coalitionTireAfter turns, each member may tire and make its own peace.

/** A coalition's member other than its leader sues for no peace of its own while the coalition fights and has not
 *  tired (ai.js's counter-offer): only the leader's peace ends it, or you make one with a member. */
function diploHoldsRanks(fid) {
  const C = _diploCoalition();
  if (!C || C.stage !== 'war' || fid === C.leader || C.members.indexOf(fid) < 0 || !_dc('coalitionTogether', true)) return false;
  return ((G && G.turn) || 1) - (C.warTurn || 0) < _dc('coalitionTireAfter', 20);
}
/** Your war score at which power fid sues you for peace (ai.js's counter-offer): aiCounterOfferAt; a coalition's
 *  leader holds out for its goal until coalitionLeaderOfferAt, or until it tires. */
function diploCounterOfferAt(fid) {
  const C = _diploCoalition(), base = _dc('aiCounterOfferAt', 30);
  if (!C || C.stage !== 'war' || fid !== C.leader || !_dc('coalitionTogether', true)) return base;
  return ((G && G.turn) || 1) - (C.warTurn || 0) < _dc('coalitionTireAfter', 20) ? _dc('coalitionLeaderOfferAt', 50) : base;
}
/** Two powers on the same side of one war: friends against the other side (armies-support.js friendOf). */
function diploSameSide(a, b) {
  if (!_dc('coalitionTogether', true) || !a || !b || a === b) return false;
  return diploWarsOf(a).some(w => { const s = _wSide(w, a); return !!s && s === _wSide(w, b); });
}
function _diploCoalitionAtWar(C) {
  const pk = II.utils.playerKey(), turn = (G && G.turn) || 1, w = diploWarBetween(pk, C.leader);
  if (!w) return;
  // The subsidy: a member that doesn't border you pays the leader a share of its income.
  C.subsidy = {};
  C.members.forEach(m => {
    if (m === C.leader || _diploFactionsBorder(m, pk) || !G.aiGold) return;
    const pay = Math.round(_dc('coalitionSubsidy', 0.2) * _diploEconomy(m));
    if (pay <= 0) return;
    G.aiGold[m] = (G.aiGold[m] || 0) - pay;
    G.aiGold[C.leader] = (G.aiGold[C.leader] || 0) + pay;
    C.subsidy[m] = pay;
  });
  // Its goal: you cut back under the line it formed at — fewer than coalitionMin members still that wary of you.
  const stillWary = C.members.filter(m => diploWaryOf(m) >= _dc('coalitionWary', 10)).length;
  if (stillWary < _dc('coalitionMin', 3) && turn >= (C.goalOfferedTurn || 0) + _dc('coalitionGoalOfferEvery', 5)) {
    C.goalOfferedTurn = turn;
    diploQueueEvent({ factionId: C.leader, kind: 'peace_counter_offer', title: 'The coalition has what it came for',
      text: _diploName(C.leader) + ' and its allies have cut ' + II.flavour.playerName() + ' back, and offer peace on what each side holds.',
      yesLabel: 'Accept peace', noLabel: 'Fight on', data: { term: 'white', coalition: true } });
  }
  // It tires: from coalitionTireAfter turns of war, each member may make its own peace (the leader's ends it for all).
  if (turn - (C.warTurn || turn) < _dc('coalitionTireAfter', 20)) return;
  C.members.slice().forEach(m => {
    if (Math.random() >= _dc('coalitionTireChance', 0.15)) return;
    if (m === C.leader) { diploMakePeace(m, 8); diploNews(turn, _diploName(m) + ' tires of the war and makes peace', 'coalition'); return; }
    const mw = diploWarBetween(pk, m);
    if (mw) _diploLeaveWar(mw, m, 8);
    C.members = C.members.filter(x => x !== m);
    if (typeof log === 'function') log(_diploName(m) + ' tires of the war and makes its own peace.', 'go', 'diplomacy');
  });
}

// ── The demand, as you stand (§12.6) ─────────────────────────────────────────
// The user: "150 Au in turn 30 would be very cheap; it needs to be relative to the player at that time — releasing a
// vassal, or threatening war over a province."

/** A gold demand scaled to your income: kind 'ultimatum' | 'tribute'. */
function diploDemandGold(kind) {
  const k = _dc('demand', {});
  const inc = typeof calculateTotalIncome === 'function' ? calculateTotalIncome() : 0;
  return Math.max((k.min || {})[kind] || 80, Math.round(inc * ((k.incomeTurns || {})[kind] || 2) / 10) * 10);
}
/** The province of yours a demand names: the one with most of your towns beside the demanders', never your capital's;
 *  its towns, those beside them first, at most demand.provinceTowns. { name, regionIds } or null. */
function diploDemandProvince(demanders) {
  const pk = II.utils.playerKey(), home = typeof playerHomeProvinceKey === 'function' ? playerHomeProvinceKey() : null;
  const by = {};
  (G.regions || []).forEach(r => {
    if (!r || r.isSea || r.owner !== pk || !r.province || r.province === home) return;
    const beside = adj(r.id).some(n => { const x = R(n); return x && demanders.indexOf(x.owner) >= 0; });
    const p = by[r.province] = by[r.province] || { key: r.province, beside: 0, towns: [] };
    p.towns.push({ id: r.id, beside });
    if (beside) p.beside++;
  });
  const best = Object.values(by).filter(p => p.beside > 0).sort((a, b) => b.beside - a.beside)[0];
  if (!best) return null;
  const ids = best.towns.sort((a, b) => (b.beside ? 1 : 0) - (a.beside ? 1 : 0)).slice(0, (_dc('demand', {}).provinceTowns) || 4).map(t => t.id);
  return { name: (typeof PROVINCE_GROUPS !== 'undefined' && PROVINCE_GROUPS[best.key] && PROVINCE_GROUPS[best.key].name) || best.key, regionIds: ids };
}

// ── Pay them to strike (§12.8; the deal of §11, built on the coalition's fronts) ──
// Gold for a power to join your war on an enemy it can reach: the chance shown is the one rolled, and you pay only if
// it agrees. It joins your side of that war's record, and its hosts take that enemy as their front (ai-coalition.js).

/** Its price: strike.incomeTurns of its land's income, never under strike.yourTurns of yours, rounded to 10. */
function diploStrikePrice(fid) {
  const k = _dc('strike', {}), inc = typeof calculateTotalIncome === 'function' ? calculateTotalIncome() : 0;
  return Math.max(k.min || 150, Math.round(Math.max(_diploEconomy(fid) * (k.incomeTurns || 10), inc * (k.yourTurns || 1)) / 10) * 10);
}
/** Why power fid can't be paid to strike at all, or ''. */
function _diploStrikeBar(fid) {
  const f = _diploRec(fid), S = G.diplomacy.subjects || {}, C = _diploCoalition(), turn = (G && G.turn) || 1;
  if (!f || !f.contact || f.fallen) return 'Not met';
  if (isIndependentOwner(fid)) return 'Not a power';
  if (f.state === 'war') return 'At war with you';
  if (f.state === 'alliance') return 'Your ally: call them to arms';
  if (f.state === 'vassal' || (S[fid] && S[fid].liege === II.utils.playerKey())) return 'Your subject';
  if (C && C.members.indexOf(fid) >= 0) return 'In the coalition against you';
  if (f._strikeRefusedUntil && turn < f._strikeRefusedUntil) return 'Refused · ' + (f._strikeRefusedUntil - turn) + 't';
  return '';
}
function _diploStrikeChance(fid, target, reach) {
  const k = _dc('strike', {}), f = _diploRec(fid);
  let ch = (k.base || 0.3) + ((f && f.opinion) || 0) / 100 + (reach === 'border' ? (k.border || 0) : (k.wayOnly || 0));
  ch -= (k.perWar || 0) * diploWarsOf(fid).length;
  ch *= diploHistoryTargetMult(fid, target);
  if (_diploStr(target) > (k.stronger || 2) * _diploStr(fid)) ch *= (k.strongerMult || 0.5);
  return Math.max(0.05, Math.min(0.9, ch));
}
/** The enemies of yours fid could be paid to strike: each great power on the other side of a war of yours that it can
 *  reach (a border, or a way through free peoples) and is bound to no one on that side. [{ target, war, reach, chance }],
 *  likeliest first. */
function diploStrikeTargets(fid) {
  if (_diploStrikeBar(fid)) return [];
  const pk = II.utils.playerKey(), out = [];
  diploWarsOf(pk).forEach(w => {
    if (_wSide(w, fid)) return;
    const foes = _wParties(w, _wOther(_wSide(w, pk)));
    if (foes.some(y => y === fid || _diploBound(fid, y))) return;
    foes.forEach(t => {
      if (isIndependentOwner(t) || out.some(o => o.target === t)) return;
      const reach = _diploFactionsBorder(fid, t) ? 'border' : II.aiCoalition && II.aiCoalition.frontAgainst(fid, t) ? 'way' : null;
      if (reach) out.push({ target: t, war: w, reach, chance: _diploStrikeChance(fid, t, reach) });
    });
  });
  return out.sort((a, b) => b.chance - a.chance);
}
/** The verb: { ok, why, cost }. */
function diploCanStrike(fid) {
  const bar = _diploStrikeBar(fid);
  if (bar) return { ok: false, why: bar };
  if (!diploStrikeTargets(fid).length) {
    const pk = II.utils.playerKey();
    return { ok: false, why: diploWarsOf(pk).some(w => _wSide(w, fid) === _wSide(w, pk)) ? 'At your side' : 'Can reach none of your enemies' };
  }
  return { ok: true, cost: diploStrikePrice(fid) };
}
/** The roll: agreed, you pay, it joins your side and strikes `target`; refused, nothing paid, not again for a while. */
function diploPayToStrike(fid, target) {
  const o = diploStrikeTargets(fid).find(x => x.target === target);
  if (!o) return { ok: false, why: _diploStrikeBar(fid) || 'Can’t reach ' + _diploName(target) };
  const price = diploStrikePrice(fid), f = _diploRec(fid), pk = II.utils.playerKey(), turn = (G && G.turn) || 1;
  if ((G.gold || 0) < price) return { ok: false, why: 'Need ' + price + ' Au' };
  if (Math.random() >= o.chance) {
    f._strikeRefusedUntil = turn + (_dc('strike', {}).refusedTurns || 5);
    _diploHist(f, 'refused_strike', 'Would not strike ' + _diploName(target) + ' for our gold');
    if (typeof log === 'function') log(_diploName(fid) + ' will not strike ' + _diploName(target) + ' for your gold.', 'wa', 'diplomacy');
    return { ok: true, joined: false };
  }
  actions.payPower(fid, price, 'strike');
  _diploJoinWar(o.war, fid, _wSide(o.war, pk));
  f.strike = { target, turn };
  _diploHist(f, 'paid_strike', 'Took our gold to strike ' + _diploName(target));
  diploNews(turn, _diploName(fid) + ' joins the war on ' + _diploName(target), 'war');
  if (typeof log === 'function') log(_diploName(fid) + ' takes ' + price + ' Au and marches on ' + _diploName(target) + '.', 'go', 'diplomacy');
  return { ok: true, joined: true };
}
/** The enemy power fid was paid to strike, while it fights it on your side; else null. */
function diploStrikeTarget(fid) {
  const f = _diploRec(fid), s = f && f.strike;
  if (!s) return null;
  const pk = II.utils.playerKey(), w = diploWarBetween(fid, s.target);
  return w && _wSide(w, pk) && _wSide(w, fid) === _wSide(w, pk) ? s.target : null;
}

// ── Public II.* surface (same namespace as diplomacy.js) ─────────────────────
II.diplomacy = Object.assign(II.diplomacy || {}, {
  sameSide:            diploSameSide,
  holdsRanks:          diploHoldsRanks,
  counterOfferAt:      diploCounterOfferAt,
  formCoalition:       _diploFormCoalition,
  demandGold:          diploDemandGold,
  hostileBloc:         diploHostileBloc,
  coalition:           _diploCoalition,
  coalitionCandidates: diploCoalitionCandidates,
  addAE:       diploAddAE,
  aeRows:      diploAERows,
  waryOf:      diploWaryOf,
  cultureOf:   diploCultureOf,
  townCulture: diploTownCulture,
  strikePrice:   diploStrikePrice,
  strikeTargets: diploStrikeTargets,
  canStrike:     diploCanStrike,
  payToStrike:   diploPayToStrike,
  strikeTarget:  diploStrikeTarget,
});
