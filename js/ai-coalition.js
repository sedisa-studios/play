// ── AI — A COALITION'S MEMBERS ACT TOGETHER: their fronts ──────────────────────
// docs/features/Implemented/diplomacy-v3.md §12.6; the plan is generals-and-late-game.md §8a (step 5). Loads after ai-invasion.js;
// ai.js's ACT step hands each member's hosts its front as their goal town (_aiHostAttackOrMarch: first among the
// towns it can beat, never skipped for its agenda, marched toward over its own land when none is beatable).
//
// A front is a campaign, not one town: chosen again every turn, so a member that takes its front gets the next. A
// member that borders you: your weakest town beside its land (or your subject's), unwalled first, never your capital.
// One that doesn't: a way through free peoples — the next of their towns on the shortest land way to your border, at
// most coalitionWayThrough of them deep, never through another great power. (The subsidy for the rest, the goal and
// the tiring are the coalition's: diplomacy-coalition.js.) A power you paid to strike (§12.8) gets the same front
// against the enemy it was paid to strike.

/** The town power fid's hosts should strike now: its paid strike's front, else, a coalition's member, yours (or your
 *  subject's); null when it has none. */
function aiCoalitionFront(fid) {
  const paid = II.diplomacy.strikeTarget(fid);
  if (paid) return aiFrontAgainst(fid, paid);
  const C = II.diplomacy.coalition();
  if (!C || C.stage !== 'war' || C.members.indexOf(fid) < 0 || !DIPLOMACY_CONSTANTS.coalitionTogether) return null;
  const pk = II.utils.playerKey(), S = G.diplomacy.subjects || {};
  return _aiFront(fid, owner => owner === pk || !!(S[owner] && S[owner].liege === pk), factionCapitalRegion(pk));
}
/** fid's front against power `enemy` alone: its weakest town beside fid's land, never its capital, else the way through. */
function aiFrontAgainst(fid, enemy) {
  return _aiFront(fid, owner => owner === enemy, factionCapitalRegion(enemy));
}
function _aiFront(fid, theirs, cap) {
  const beside = (G.regions || []).filter(r => r && !r.isSea && theirs(r.owner) && !(cap && r.id === cap.id)
    && adj(r.id).some(n => { const x = R(n); return x && x.owner === fid; }));
  if (beside.length) {
    return beside.sort((a, b) => ((Number(a.fort) > 0) - (Number(b.fort) > 0)) || _aiRegionDefPow(a) - _aiRegionDefPow(b))[0];
  }
  return _aiCoalitionWayThrough(fid, theirs);
}

/** The next free people's town on fid's shortest land way to the land `theirs` owns, counting only free peoples'
 *  towns (its own land is free going), at most coalitionWayThrough deep; null if none. */
function _aiCoalitionWayThrough(fid, theirs) {
  const most = DIPLOMACY_CONSTANTS.coalitionWayThrough || 3;
  const free = r => r && !r.isSea && typeof isIndependentOwner === 'function' && isIndependentOwner(r.owner);
  // 0–1 search: stepping on its own land costs nothing, on a free people's town one; carrying the first such town.
  const best = {}, dq = [];
  (G.regions || []).forEach(r => { if (r && !r.isSea && r.owner === fid) { best[r.id] = 0; dq.push({ id: r.id, d: 0, first: null }); } });
  let found = null;
  while (dq.length) {
    const cur = dq.shift();
    if (cur.d > (best[cur.id] != null ? best[cur.id] : Infinity)) continue;
    for (const nId of adj(cur.id)) {
      const n = R(nId);
      if (!n || n.isSea) continue;
      if (theirs(n.owner)) { if (cur.first && (!found || cur.d < found.d)) found = { d: cur.d, first: cur.first }; continue; }
      const step = n.owner === fid ? 0 : free(n) ? 1 : null;    // never through another great power
      if (step === null) continue;
      const d = cur.d + step;
      if (d > most || (best[nId] != null && best[nId] <= d)) continue;
      best[nId] = d;
      const next = { id: nId, d, first: cur.first || (step ? n : null) };
      if (step) dq.push(next); else dq.unshift(next);
    }
  }
  return found ? found.first : null;
}

II.aiCoalition = Object.assign(II.aiCoalition || {}, { front: aiCoalitionFront, frontAgainst: aiFrontAgainst });
