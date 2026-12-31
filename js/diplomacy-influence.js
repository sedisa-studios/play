// ── DIPLOMACY — INFLUENCE: what asking a power costs, and the deals it buys ────
// docs/features/Implemented/diplomacy-v3.md §11. Same namespace as diplomacy.js (II.diplomacy); loads after
// diplomacy-peoples.js. The deals: a bond, maps shared, a pact renewed.
//
// Influence (each people's word for it: II.flavour.t('influence') — Rome's Auctoritas) pays for asking: a pact, its
// renewal, an alliance, a bond, a guarantee, a demand, a client admitted (DIPLOMACY_CONSTANTS.influenceCost). It grows
// each turn from a base and from your envoys, trade partners and subjects, up to a cap (influence). Gold stays for
// what is gold: tribute, gifts, a sponsored ruler, placating, hiring. G.diplomacy.influence; an older save starts at
// `start`.

/** Influence now. */
function diploInfluence() {
  ensureDiplomacyState();
  if (typeof G.diplomacy.influence !== 'number') G.diplomacy.influence = _dc('influence', {}).start || 0;
  return G.diplomacy.influence;
}
/** Its word in your people's tongue. */
function diploInfluenceWord() { return II.flavour.t('influence'); }
/** A deal's price in it (influenceCost). */
function diploInfluenceCost(kind) { return _dc('influenceCost', {})[kind] || 0; }

/** What it grows by each turn, as the ledger shows it: [{ label, n }] and the total. */
function diploInfluenceIncome() {
  ensureDiplomacyState();
  const k = _dc('influence', {}), pk = II.utils.playerKey();
  const envoys = Object.keys(G.diplomacy.envoys || {}).length;
  const trades = diploTradePartners().length;
  const subjects = Object.values(G.diplomacy.subjects || {}).filter(s => s && s.liege === pk).length;
  const rows = [{ label: 'Your standing', n: k.base || 0 },
    { label: 'Envoys in your corps', n: envoys * (k.perEnvoy || 0) },
    { label: 'Trade partners', n: trades * (k.perTrade || 0) },
    { label: 'Subjects', n: subjects * (k.perSubject || 0) }].filter(r => r.n);
  return { rows, total: rows.reduce((t, r) => t + r.n, 0) };
}
/** End of turn: it grows, up to the cap. */
function diploTickInfluence() {
  const cap = _dc('influence', {}).cap || 60;
  G.diplomacy.influence = Math.min(cap, diploInfluence() + diploInfluenceIncome().total);
}
/** Can you pay a deal's price? { ok, cost, why } — why in a few words: 'need 10 Auctoritas'. */
function diploCanSpendInfluence(kind) {
  const cost = diploInfluenceCost(kind);
  return diploInfluence() >= cost ? { ok: true, cost } : { ok: false, cost, why: 'Need ' + cost + ' ' + diploInfluenceWord() };
}

// The funnels (CLAUDE.md §4), beside the treasury's in economy.js (which loads after this file).
window.actions = window.actions || {};
/** Spend `amount` if you hold it: true; else false, nothing spent. */
actions.spendInfluence = function (amount, reason) {
  if (!(amount > 0)) return true;
  if (diploInfluence() < amount) return false;
  G.diplomacy.influence -= amount;
  return true;
};
/** Gain `amount`, up to the cap. */
actions.gainInfluence = function (amount, reason) {
  G.diplomacy.influence = Math.min(_dc('influence', {}).cap || 60, diploInfluence() + amount);
};

// ── The deals (§11) ──────────────────────────────────────────────────────────

/** A bond with a power, sealed in your people's words (II.flavour.t('bond')): { ok, why, cost }. Once a power. */
function diploCanBond(fid) {
  const f = _diploRec(fid);
  if (!f || !f.contact || f.fallen) return { ok: false, why: 'Not met' };
  if (f.bond) return { ok: false, why: 'Bound already' };
  if (f.state === 'war') return { ok: false, why: 'End the war first' };
  if (f.state === 'truce' || f.state === 'vassal') return { ok: false, why: 'Not now' };
  if ((f.opinion || 0) <= 20) return { ok: false, why: 'Opinion must exceed 20' };
  return diploCanSpendInfluence('bond');
}
function diploMakeBond(fid) {
  const can = diploCanBond(fid);
  if (!can.ok || !actions.spendInfluence(can.cost, 'bond')) return can;
  const f = _diploRec(fid), words = II.flavour.t('bond');
  f.bond = { turn: (G && G.turn) || 1 };
  addOpinionModifier(fid, { id: 'bond', label: words.made, value: _dc('bondOpinion', 20), decayPerTurn: _dc('bondFade', 0.2), expiresTurn: null });
  _diploDeed('pactSigned', words.verb + ' with ' + _diploName(fid));
  _diploHist(f, 'bond', words.made);
  if (typeof log === 'function') log(words.made + ': ' + II.flavour.playerName() + ' and ' + _diploName(fid) + ' are bound.', 'go', 'diplomacy');
  return { ok: true };
}
/** War between you ends a bond. Yours to break (yours): it costs their opinion more, and the world calls you an
 *  oathbreaker; theirs to break, it simply ends. */
function diploBreakBond(fid, yours) {
  const f = _diploRec(fid);
  if (!f || !f.bond) return;
  f.bond = null;
  removeOpinionModifier(fid, 'bond');
  _diploHist(f, 'bond_broken', 'The bond is broken');
  if (!yours) return;
  addOpinionModifier(fid, { id: 'bond_broken', label: II.flavour.t('bond').broken, value: _dc('bondBroken', -30), decayPerTurn: 1, expiresTurn: null });
  diploAddAE('bondBroken');
  _diploBrandOathbreaker(II.flavour.playerName() + ' breaks the bonds it swore', fid);
}

/** Your maps shared with a power: { ok, why }. Free; once a power. */
function diploCanShareMaps(fid) {
  const f = _diploRec(fid);
  if (!f || !f.contact || f.fallen) return { ok: false, why: 'Not met' };
  if (f.mapsShared) return { ok: false, why: 'Shared' };
  if (f.state === 'war') return { ok: false, why: 'End the war first' };
  if ((f.opinion || 0) < 0) return { ok: false, why: 'Opinion must be 0 or better' };
  return { ok: true, cost: 0 };
}
/** Their towns and the land around them charted for you; a little goodwill. (The AI keeps no fog.) */
function diploShareMaps(fid) {
  const can = diploCanShareMaps(fid);
  if (!can.ok) return can;
  const f = _diploRec(fid);
  f.mapsShared = (G && G.turn) || 1;
  (G.regions || []).forEach(r => { if (r && !r.isSea && r.owner === fid) II.fog.reveal(r.id); });
  addOpinionModifier(fid, { id: 'maps_shared', label: 'We shared our maps', value: _dc('mapsOpinion', 5), decayPerTurn: _dc('mapsFade', 0.25), expiresTurn: null });
  _diploHist(f, 'maps_shared', 'Maps shared');
  if (typeof log === 'function') log(II.flavour.playerName() + ' and ' + _diploName(fid) + ' share their maps.', 'go', 'diplomacy');
  if (typeof drawMap === 'function') drawMap();
  return { ok: true };
}

/** A pact of non-aggression renewed at its end (its card, diplomacy.js): six turns more, a word kept. */
function diploRenewNap(fid) {
  const f = _diploRec(fid);
  if (!f || f.state !== 'nap' || !actions.spendInfluence(diploInfluenceCost('renew'), 'nap_renew')) return false;
  const turn = (G && G.turn) || 1;
  f.stateUntil = Math.max(f.stateUntil || turn, turn) + 6;
  f.pact = { type: 'nap', turnsLeft: f.stateUntil - turn };
  _diploKeptWord(fid);
  _diploDeed('pactSigned', 'The pact with ' + _diploName(fid) + ' renewed');
  _diploHist(f, 'pact_renewed', 'Non-aggression pact renewed · 6t');
  rebuildLegacyAiRelFromDiplomacy();
  return true;
}

// ── Public II.* surface (same namespace as diplomacy.js) ─────────────────────
II.diplomacy = Object.assign(II.diplomacy || {}, {
  canBond:          diploCanBond,
  makeBond:         diploMakeBond,
  canShareMaps:     diploCanShareMaps,
  shareMaps:        diploShareMaps,
  influence:        diploInfluence,
  influenceWord:    diploInfluenceWord,
  influenceCost:    diploInfluenceCost,
  influenceIncome:  diploInfluenceIncome,
  canSpendInfluence: diploCanSpendInfluence,
});
