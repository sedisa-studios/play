// ── DIPLOMACY — THE MINOR PEOPLES: their men, and what their kin remember ─────
// docs/features/Implemented/diplomacy-v3.md §10. Same namespace as diplomacy.js (II.diplomacy); loads after
// diplomacy-subjects.js.
//
// A client gives men, conquest gives gold. Call their men: a client's own band (PEOPLE_BANDS) joins an army of
// yours beside it, free, once every levyEvery turns, for levyLoyalty of its loyalty, at its stage's tier. And its
// band is always on your markets, cheap and with no unrest (army-ui.js, armies.js).
// Kin remember: one standing per culture, −100..+100, moved by your deeds toward its peoples (kinDeeds), drifting
// back toward 0; Demand's bar and Sponsor's price for that culture are × (1 − standing / 100).

const _DIPLO_STAGE_TIER = { amicus: 1, socius: 2, civitas: 3 };

/** A people's band, its MERC_POOL record: its own, else its culture's. */
function diploPeopleBand(tid) {
  const id = PEOPLE_BANDS.byPeople[tid] || PEOPLE_BANDS.byCulture[(FACTION_DATA[tid] || {}).culture];
  return (id && MERC_POOL.find(b => b.id === id)) || null;
}
/** A client people of yours (a vassal great power sends no levy: it fights your wars). */
function _diploMyClient(sid) {
  const s = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[sid];
  return s && s.liege === II.utils.playerKey() && s.type === 'client' ? s : null;
}
const _diploBandSize = band => band.units.reduce((t, l) => t + (l.n || 0), 0);
/** The client whose land a town is (yours, a minor people), or null: there your armies hire and raise its men only. */
function diploClientLandOf(region) {
  return region && !region.isSea && _diploMyClient(region.owner) ? region.owner : null;
}
/** A client's men come at its stage: Amicus I, Socius II, Civitas III. */
function diploClientTier(sid) {
  const s = _diploMyClient(sid);
  return (s && _DIPLO_STAGE_TIER[s.stage || 'amicus']) || 1;
}

// ── Call their men ───────────────────────────────────────────────────────────

/** Your armies that may take a client's men: on land, in its land or in a town of yours beside it. */
function diploLevyArmies(sid) {
  const pk = II.utils.playerKey();
  return Object.values(G.armies || {}).filter(a => {
    if (!a || a.naval || (a.faction && a.faction !== pk)) return false;
    const here = R(a.locationId);
    if (!here || here.isSea) return false;
    return here.owner === sid || (here.owner === pk && adj(here.id).some(n => { const r = R(n); return r && r.owner === sid; }));
  });
}
/** Can client sid send its men now? { ok, why, band, tier, army }: the army with the most men that has room. */
function diploCanCallMen(sid) {
  ensureDiplomacyState();
  const s = _diploMyClient(sid);
  const band = s && diploPeopleBand(sid);
  if (!band) return { ok: false, why: 'not your client' };
  if (s.exempt) return { ok: false, why: 'exempt from war', band, tier: diploClientTier(sid) };
  const tier = diploClientTier(sid);
  const wait = typeof s.lastLevyTurn === 'number' ? Math.max(0, s.lastLevyTurn + _dc('levyEvery', 10) - ((G && G.turn) || 1)) : 0;
  if (wait) return { ok: false, why: 'again in ' + wait + 't', band, tier };
  const near = diploLevyArmies(sid);
  const army = near.filter(a => armyUnitStackCapacityRemaining(a) >= _diploBandSize(band))
    .sort((a, b) => (b.units || []).length - (a.units || []).length)[0];
  if (!army) return { ok: false, why: near.length ? 'no room' : 'no army beside them', band, tier };
  return { ok: true, band, tier, army };
}
/** Its men join the army diploCanCallMen picked. */
function diploCallMen(sid) {
  const can = diploCanCallMen(sid);
  if (!can.ok) return can;
  const s = G.diplomacy.subjects[sid], band = can.band;
  const hired = { isMerc: true, spriteFaction: band.spriteFaction || 'neutral', look: band.look || null, band: band.id };
  band.units.forEach(l => addUnitsToArmy(can.army, l.cls, can.tier, l.n || 0, hired));
  s.lastLevyTurn = (G && G.turn) || 1;
  s.loyalty = Math.max(0, (s.loyalty != null ? s.loyalty : 50) - _dc('levyLoyalty', 10));
  const gen = typeof armyGeneral === 'function' ? armyGeneral(can.army) : null;
  if (typeof log === 'function') log(_diploName(sid) + ' sends ' + band.name + ' to ' + (gen ? gen.name + '’s army' : 'your army') + '.', 'go', 'diplomacy');
  return { ok: true };
}
/** Your clients' bands, for every market of yours: at the client's stage, priced and hired as clientBandPriceMult
 *  says (armies.js). Each offer's key is its own, so two clients of one culture are two offers. */
function diploClientBandOffers() {
  const S = (G.diplomacy && G.diplomacy.subjects) || {};
  return Object.keys(S).filter(_diploMyClient).map(sid => {
    const band = diploPeopleBand(sid);
    return band && Object.assign({}, band, { key: 'client:' + sid, client: sid, tier: diploClientTier(sid),
      name: band.name + ' · ' + _diploName(sid) });
  }).filter(Boolean);
}

// ── Kin remember ─────────────────────────────────────────────────────────────

/** A minor people's culture (null for a great power or the rebels). */
function diploPeopleCulture(tid) {
  const d = tid && FACTION_DATA[tid];
  return d && d.independent && d.culture ? d.culture : null;
}
/** A culture's peoples, in words: "Numidian peoples". */
const _diploKinWord = c => ((FACTION_FLAVOUR.cultures[c] && FACTION_FLAVOUR.cultures[c].terms && FACTION_FLAVOUR.cultures[c].terms.adj) || c) + ' peoples';
/** A culture's standing toward you, −100..+100. */
function diploKinStanding(culture) {
  const K = G.diplomacy && G.diplomacy.kin;
  return culture && K && typeof K[culture] === 'number' ? K[culture] : 0;
}
/** × on Demand's bar and Sponsor's price for a people: what its kin think of you. */
function diploKinMult(tid) { return 1 - diploKinStanding(diploPeopleCulture(tid)) / 100; }
/** A deed toward a people (kinDeeds): its whole culture remembers. */
function diploKinDeed(tid, deed) {
  const c = diploPeopleCulture(tid), v = _dc('kinDeeds', {})[deed] || 0;
  if (!c || !v) return;
  if (!G.diplomacy.kin || typeof G.diplomacy.kin !== 'object') G.diplomacy.kin = {};
  G.diplomacy.kin[c] = Math.max(-100, Math.min(100, (G.diplomacy.kin[c] || 0) + v));
}
/** A town given back to its people (settlement.js Restore, a Protection war's): they remember it themselves, on top of
 *  their kin. G.diplomacy.restored[tid]: the turn it was given. */
function diploNoteRestored(tid) {
  if (!tid) return;
  if (!G.diplomacy.restored || typeof G.diplomacy.restored !== 'object') G.diplomacy.restored = {};
  G.diplomacy.restored[tid] = G.turn || 1;
}
/** What that takes off Demand's and Sponsor's asking for them now: { cut (0–1), left (turns) }. */
function diploRestoredCut(tid) {
  const at = G.diplomacy && G.diplomacy.restored && G.diplomacy.restored[tid], n = _dc('restoredTurns', 20);
  const left = typeof at === 'number' ? Math.max(0, Math.min(n, at + n - (G.turn || 1))) : 0;
  return { cut: _dc('restoredCut', 0.25) * left / n, left };
}
/** End of turn: each standing drifts back toward 0; a town given back long ago is forgotten. */
function diploTickKin() {
  const T = G.diplomacy && G.diplomacy.restored;
  if (T) Object.keys(T).forEach(tid => { if (!diploRestoredCut(tid).left) delete T[tid]; });
  const K = G.diplomacy && G.diplomacy.kin, f = _dc('kinFadePerTurn', 0.2);
  if (!K) return;
  Object.keys(K).forEach(c => {
    K[c] = K[c] > 0 ? Math.max(0, K[c] - f) : Math.min(0, K[c] + f);
    if (Math.abs(K[c]) < 0.5) delete K[c];
  });
}
/** The cultures whose standing isn't 0, for the Clients tab: [{ culture, word, value }]. */
function diploKinRows() {
  const K = (G.diplomacy && G.diplomacy.kin) || {};
  return Object.keys(K).map(c => ({ culture: c, value: Math.round(K[c]),
    word: _diploKinWord(c) }))
    .filter(r => r.value !== 0).sort((a, b) => a.value - b.value);
}

// ── Public II.* surface (same namespace as diplomacy.js) ─────────────────────
II.diplomacy = Object.assign(II.diplomacy || {}, {
  peopleBand:       diploPeopleBand,
  clientLandOf:     diploClientLandOf,
  clientTier:       diploClientTier,
  canCallMen:       diploCanCallMen,
  callMen:          diploCallMen,
  clientBandOffers: diploClientBandOffers,
  peopleCulture:    diploPeopleCulture,
  kinStanding:      diploKinStanding,
  kinMult:          diploKinMult,
  kinDeed:          diploKinDeed,
  kinRows:          diploKinRows,
  kinWord:          _diploKinWord,
  noteRestored:     diploNoteRestored,
  restoredCut:      diploRestoredCut,
});
