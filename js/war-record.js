// ── WAR RECORD ───────────────────────────────────────────────────────────────
// The battles of the last few turns, kept for the map (campaign map v2 Phase 5:
// a clash mark for the round, then a scar). actions.recordBattle is the one way
// in; G.battles (additive, guarded — no SAVE_VERSION bump) holds each battle
// until its scar has faded:
//   { t: the turn it was fought, ai: fought in the AI's phase, at: the region or
//     sea zone, from: the attacker's place (null if unknown), att, def: owner
//     keys, win: 'att' | 'def', you: the player fought }
// A battle's round is the turn the player first sees it in: their own at once,
// the AI's after the end-turn's G.turn++ (which runs after runAI).
// II.warRecord.ageOf(b): 0 this round, 1–SCAR_TURNS a scar, beyond that gone.
// Read by js/map-war.js; the diplomacy ledger counts each battle as it comes in.
// ─────────────────────────────────────────────────────────────────────────────

window.actions = window.actions || {};

(function () {
  const SCAR_TURNS = 3;
  const ageOf = b => (G.turn || 1) - (b.t + (b.ai ? 1 : 0));

  // rec: { at, from, att, def, win: 'att' | 'def', ai, facts } — facts, where the player is a side: the battle's
  // for the reactions (events-reactions.js battle: your general, your losses' share, the odds, walls, a capital).
  actions.recordBattle = function (rec) {
    if (!rec || !rec.at || !rec.att || !rec.def) return;
    const kept = Array.isArray(G.battles) ? G.battles.filter(b => ageOf(b) <= SCAR_TURNS) : [];
    kept.push({
      t: G.turn || 1, ai: !!rec.ai, at: String(rec.at), from: rec.from != null ? String(rec.from) : null,
      att: rec.att, def: rec.def, win: rec.win === 'att' ? 'att' : 'def',
      you: II.utils.isPlayerKey(rec.att) || II.utils.isPlayerKey(rec.def),
    });
    G.battles = kept;
    // A town's garrison learns from a battle at its town that its side still holds when it is recorded — held, or lost
    // before the capture that starts it again (veterancy.js; generals-and-late-game.md §7c).
    const T = R(rec.at);
    if (T && !T.isSea && T.owner === rec.def && typeof grantGarrisonXp === 'function') grantGarrisonXp(T, rec.win === 'def');
    // The war's own ledger counts it too: its score reads battles won and lost (diplomacy.js).
    if (II.diplomacy && II.diplomacy.noteBattle) II.diplomacy.noteBattle(rec.att, rec.def, rec.win);
    if (window.politics && politics.scipioNoteBattle) politics.scipioNoteBattle(rec);   // Rome: Scipio's victories
    if (window.politics && politics.pyrrhusNoteBattle) politics.pyrrhusNoteBattle(rec);   // Macedon: Pyrrhus beaten
    if (window.politics && politics.principateNoteBattle) politics.principateNoteBattle(rec);   // the Arverni: the consul beaten
    if (window.politics && politics.magasNoteBattle) politics.magasNoteBattle(rec);   // Egypt: Magas or Antiochus beaten
    if (window.politics && politics.ktistesNoteBattle) politics.ktistesNoteBattle(rec);   // Pontus: a story host beaten
    if (window.politics && politics.arsacesNoteBattle) politics.arsacesNoteBattle(rec);   // Parthia: the Great King beaten
    // The crises (events-crises.js): your last battle won and lost; a way out that wants wins (events-charges.js).
    if (II.crises) II.crises.noteBattle(rec);
    if (II.subjectEvents) II.subjectEvents.noteBattle(rec);   // a subject's army beside you in it (events-subjects.js)
    if (II.charges && II.charges.noteBattle) II.charges.noteBattle(rec);
    if (window.politics && politics.promise) politics.promise.noteBattle(rec);   // a promise of a great power beaten, or a battle at sea
    if (rec.facts && II.reactions) II.reactions.battle(rec, rec.facts);
  };

  II.warRecord = Object.assign(II.warRecord || {}, {
    SCAR_TURNS,
    ageOf,
    battles: () => (Array.isArray(G.battles) ? G.battles : []),
  });
})();
