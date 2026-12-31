// ── DIPLOMACY — SUBJECTS, CLIENTAGE & TRANSIT ────────────────────────────────
// Split from diplomacy.js (diplomacy-refinement D4) — the ai-battle.js pattern:
// this file contributes to the SAME II.diplomacy namespace via Object.assign.
// Loads immediately AFTER diplomacy.js; the shared module helpers it calls
// (ensureDiplomacyState, _diploRec, _diploHist, _dc, _diploName, diploGrantCB,
// diploEnterWar, diploNews, rebuildLegacyAiRelFromDiplomacy, _diploBlocStrength,
// diploFvFState) are top-level declarations there and therefore global.
//
// Contents:
//   • Subject registry + lifecycle — vassals & clients, placate, break-free
//   • Demand Clientage for independent minors (strength does the talking)
//   • Military access & transit (canTransit / Request Passage / war expulsion)
// See docs/features/Implemented/diplomacy-subjugation.md for the design.

function diploIsSubject(fid) { ensureDiplomacyState(); return !!G.diplomacy.subjects[fid]; }
function diploSubjectType(fid) {
  ensureDiplomacyState();
  const s = G.diplomacy.subjects[fid];
  return s ? s.type : null;
}
function diploSubjectsOf(liege) {
  ensureDiplomacyState();
  const S = G.diplomacy.subjects;
  return Object.keys(S).filter(fid => S[fid] && S[fid].liege === liege);
}
/** A subject of yours sent at a power's city takes your side of your war with it (subjects-army.js), so your peace ends it for
 *  both. One bound to the other side (a truce of its own) stays out. False when it is no part of the war. */
function diploSubjectJoinsWar(sid, foe) {
  const pk = II.utils.playerKey(), w = diploWarBetween(pk, foe);
  if (!w) return false;
  if (_wSide(w, sid)) return true;
  if (_wParties(w, _wOther(_wSide(w, pk))).some(y => y === sid || _diploBound(sid, y))) return false;
  _diploJoinWar(w, sid, _wSide(w, pk));
  return true;
}
function diploMakeVassal(fid, liege) {
  ensureDiplomacyState();
  liege = liege || II.utils.playerKey();
  if (liege === II.utils.playerKey()) _diploDeed('subjectGained', _diploName(fid) + ' kneels');
  // §8b: spheres don't nest — vassalizing a power releases all ITS clients.
  for (const sid in G.diplomacy.subjects) {
    if (G.diplomacy.subjects[sid] && G.diplomacy.subjects[sid].liege === fid) {
      delete G.diplomacy.subjects[sid];
      diploNews((G && G.turn) || 1, _diploName(sid) + ' slips free as its liege falls under ' + _diploName(liege), 'sphere', [sid, liege]);
    }
  }
  G.diplomacy.subjects[fid] = { type: 'vassal', liege, sinceTurn: (G && G.turn) || 1, loyalty: 50 };
  const f = _diploRec(fid);
  if (f) {
    // Vassalage IS the peace: the war ends into the vassal state, no truce.
    f.state = 'vassal';
    f.stateUntil = null;
    f.pact = null;
    f.war = null;
    f.warStart = null;
    f.cb = null;
    _diploHist(f, 'vassalized', liege === II.utils.playerKey() ? 'Accepted vassalage under us' : 'Vassalized by ' + _diploName(liege));
    // The terms imposed replace the war's grievances: a new vassal starts sullen, not rebellious (D26).
    if (liege === II.utils.playerKey()) {
      f.modifiers = (f.modifiers || []).filter(m => m && m.value >= 0);
      addOpinionModifier(fid, { id: 'terms_imposed', label: 'Terms imposed on us', value: _dc('vassalTermsOpinion', -10), decayPerTurn: 1, expiresTurn: null });
      _diploChartSubject(fid);
    }
  }
  if (typeof log === 'function' && liege === II.utils.playerKey()) {
    log(_diploName(fid) + ' bends the knee — they are now our vassal.', 'ev', 'diplomacy');
  }
  if (liege === II.utils.playerKey()) {   // L3 stat + milestone
    if (G.stats) G.stats.subjectsTaken = (G.stats.subjectsTaken || 0) + 1;
    if (typeof recordMilestone === 'function') recordMilestone(_diploName(fid) + ' bends the knee (vassal)', 7);
  }
  if (II.siege) II.siege.liftBarred();   // the peace that made them a vassal ends the war's sieges
  if (II.liveDefence) II.liveDefence.recheck();   // …and its attack waiting on a defence card
  rebuildLegacyAiRelFromDiplomacy();
}
function diploMakeClient(fid, liege) {
  ensureDiplomacyState();
  liege = liege || II.utils.playerKey();
  if (liege === II.utils.playerKey()) _diploDeed('subjectGained', _diploName(fid) + ' swears to you');
  if (diploIsWard(fid)) {                        // no longer free: the guarantee has nothing left to guard (§3.1)
    _diploEndGuarantee(fid);
    if (typeof log === 'function' && liege !== II.utils.playerKey()) log(_diploName(fid) + ' swears to ' + _diploName(liege) + '; our guarantee lapses.', 'wa', 'diplomacy');
  }
  G.diplomacy.subjects[fid] = { type: 'client', liege, sinceTurn: (G && G.turn) || 1, loyalty: 50 };
  if (liege === II.utils.playerKey()) _diploChartSubject(fid);
  // Minors carry no bilateral faction record — the registry entry is the state.
  if (liege === II.utils.playerKey()) {   // L3 stat + milestone
    if (G.stats) G.stats.subjectsTaken = (G.stats.subjectsTaken || 0) + 1;
    if (typeof recordMilestone === 'function') recordMilestone(_diploName(fid) + ' accepts clientage (client)', 7);
  }
}
/** A client already sworn when the campaign opens (data-starts.js CAMPAIGN_STARTS): no oath to tell, no deed, stat or
 *  milestone, and an old tie's loyalty, over the ladder's floor (sociusLoyalty) so it climbs from the first turn.
 *  `fromStart`: it is not one you won (missions-engine.js clients_count). */
function diploSeedClient(fid, liege) {
  ensureDiplomacyState();
  if (G.diplomacy.subjects[fid] || !(G.regions || []).some(r => r && !r.isSea && r.owner === fid)) return false;
  G.diplomacy.subjects[fid] = { type: 'client', liege, sinceTurn: (G && G.turn) || 1, loyalty: _dc('sociusLoyalty', 60) + 5, stage: 'amicus',
    stageTurns: 0, belowFloorTurns: 0, fromStart: true };
  if (liege === II.utils.playerKey()) _diploChartSubject(fid);
  return true;
}
function diploReleaseSubject(fid) {
  ensureDiplomacyState();
  const s = G.diplomacy.subjects[fid];
  if (!s) return;
  if (II.subjects) II.subjects.sendHome(fid);                 // its armies off your land
  if (s.liege === II.utils.playerKey()) { _diploDeed('subjectLost', _diploName(fid) + ' goes free'); diploKinDeed(fid, 'release'); }
  diploWarsOf(fid).forEach(w => _diploLeaveWar(w, fid, 8));   // released, it leaves your wars
  delete G.diplomacy.subjects[fid];
  const f = _diploRec(fid);
  if (f && f.state === 'vassal') {
    f.state = 'truce';
    f.stateUntil = ((G && G.turn) || 1) + _dc('releaseTruceTurns', 8);
    addOpinionModifier(fid, { id: 'released', label: 'They set us free', value: _dc('releasedOpinion', 15), decayPerTurn: 1, expiresTurn: null });
    _diploHist(f, 'released', 'Released from vassalage');
  }
  if (typeof log === 'function' && s.liege === II.utils.playerKey()) {
    log(_diploName(fid) + ' is released from our suzerainty.', 'ev', 'diplomacy');
  }
  rebuildLegacyAiRelFromDiplomacy();
}
/**
 * Remove subjects that have been CONQUERED out of existence — and the clients of a liege that has
 * (syracuse-client-trap.md; diplomacy-politics-v2.md §3 point 1). The registry used to outlive the
 * faction and every system that walks it treated the ghost as alive. Now one sweep for whoever holds
 * no city (diploSweepFallen, diplomacy.js): their entries, wars, envoys and dispatches go with them.
 *
 * Idempotent; safe to call every turn and after any conquest. Returns how many fell.
 */
function diploPruneDeadSubjects() {
  return diploSweepFallen();
}

/**
 * A protected client should be a speed bump, not a free province. While its
 * liege is at war, a client's home garrison is topped up with a free local levy
 * (no gold, no host drain) — the same shape as the AI's rear-garrison rule.
 * Skips sieged / pacifying cities. Applies to any liege, so AI spheres behave
 * identically. Tunable: DIPLOMACY_CONSTANTS.clientWartimeGarrisonFloor.
 */
function diploTickClientGarrisons() {
  ensureDiplomacyState();
  const S = G.diplomacy.subjects;
  if (!S) return;
  const floor = _dc('clientWartimeGarrisonFloor', 5);
  if (floor <= 0) return;
  const F = G.diplomacy.factions || {};
  const liegeAtWar = (liege) => {
    if (liege === II.utils.playerKey()) return Object.keys(F).some(x => F[x] && F[x].state === 'war');
    const rec = F[liege];
    if (rec && rec.state === 'war') return true;                     // at war with Rome
    return diploWarsOf(liege).length > 0;                            // with anyone (bug C42: G.aiWars was never written)
  };
  for (const sid in S) {
    const s = S[sid];
    if (!s || !liegeAtWar(s.liege)) continue;
    (G.regions || []).forEach(r => {
      if (!r || r.isSea || r.owner !== sid) return;
      if (G.sieges && G.sieges[r.id]) return;
      if (typeof regionIsPacifying === 'function' && regionIsPacifying(r)) return;
      const cur = (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0);
      if (cur >= floor) return;
      r.lightInf = (r.lightInf || 0) + (floor - cur);                // free local levy
    });
  }
}

// ── Subject stage ladder — Amicus → Socius → Civitas ────────────────────────
// docs/features/Implemented/clientage-rework.md §4.3.1. Rome's real path to incorporation
// (amicitia → foedus → civitas); the Social War was fought because long-standing
// socii demanded civitas, so "annex" is literally the grant of citizenship.
//
// Reaching `civitas` UNLOCKS the annex action — it does not perform it. Annexing
// is the interesting decision; auto-annexing would make the ladder a waiting
// animation, and a quiet frontier client that pays tribute, costs no unrest and
// needs no garrison can be worth keeping as it is.
const DIPLO_STAGES = ['amicus', 'socius', 'civitas'];

function diploSubjectStage(fid) {
  ensureDiplomacyState();
  const s = G.diplomacy.subjects[fid];
  return s ? (s.stage || 'amicus') : null;
}

/**
 * One turn of ladder progress for a subject. Called from the loyalty drift.
 *
 * The clock PAUSES below the floor rather than resetting (§4.3.3): Rome is at
 * war most of the time, and a rule that only advances during peace would be
 * unreachable in a real campaign. Only a full demotion — `stageDemotionGrace`
 * consecutive turns under the floor — rolls the relationship back.
 */
function diploTickSubjectStage(s) {
  if (!s || s.liege !== II.utils.playerKey()) return;
  if (!s.stage) { s.stage = 'amicus'; s.stageTurns = 0; s.belowFloorTurns = 0; }

  const floor = _dc('sociusLoyalty', 60);
  const loyalty = (s.loyalty != null) ? s.loyalty : 50;
  const need = (s.stage === 'amicus') ? _dc('sociusTurns', 8) : _dc('civitasTurns', 10);

  if (loyalty >= floor) {
    s.belowFloorTurns = 0;
    if (s.stage === 'civitas') return;                   // top of the ladder
    s.stageTurns = (s.stageTurns || 0) + 1;
    if (s.stageTurns >= need) {
      const next = DIPLO_STAGES[DIPLO_STAGES.indexOf(s.stage) + 1];
      s.stage = next;
      diploKinDeed(_diploSidOf(s), 'stageUp');
      if (s.lostStage === next) s.lostStage = null;
      s.stageTurns = 0;
      if (typeof log === 'function') {
        log(_diploName(_diploSidOf(s)) + ' is now ' + II.flavour.t('subjects')[next]
          + (next === 'civitas' ? ' — they may be admitted to the realm.' : ' — a sworn ally of ' + II.flavour.playerName() + '.'), 'ev', 'diplomacy');
      }
    }
    return;
  }

  // Below the floor: stall, and demote only after a sustained slide.
  s.belowFloorTurns = (s.belowFloorTurns || 0) + 1;
  if (s.belowFloorTurns >= _dc('stageDemotionGrace', 3) && s.stage !== 'amicus') {
    s.lostStage = s.stage;
    s.stage = DIPLO_STAGES[DIPLO_STAGES.indexOf(s.stage) - 1];
    delete s.admitSeen;                      // (the rail says so again when it is ready once more)
    s.stageTurns = 0;
    s.belowFloorTurns = 0;
    if (typeof log === 'function') {
      log(_diploName(_diploSidOf(s)) + ' slips back to ' + II.flavour.t('subjects')[s.stage] + ' — the tie is fraying.', 'wa', 'diplomacy');
    }
  }
}

/** Registry entries carry no id of their own; recover it for logging. */
function _diploSidOf(s) {
  for (const sid in G.diplomacy.subjects) if (G.diplomacy.subjects[sid] === s) return sid;
  return '?';
}

/** Turns of held loyalty still needed before the next stage. */
function diploStageProgress(fid) {
  ensureDiplomacyState();
  const s = G.diplomacy.subjects[fid];
  if (!s) return null;
  const stage = s.stage || 'amicus';
  // At the top, loyalty under the floor stalls it too: not ready to admit until it recovers, and it
  // slips back if it doesn't (D32).
  if (stage === 'civitas') {
    const low = (s.loyalty != null ? s.loyalty : 50) < _dc('sociusLoyalty', 60);
    return { stage, label: II.flavour.t('subjects')[stage], done: !low, stalled: low, remaining: 0 };
  }
  const need = (stage === 'amicus') ? _dc('sociusTurns', 8) : _dc('civitasTurns', 10);
  return {
    stage, label: II.flavour.t('subjects')[stage], done: false,
    remaining: Math.max(0, need - (s.stageTurns || 0)),
    stalled: ((s.loyalty != null ? s.loyalty : 50) < _dc('sociusLoyalty', 60)),
  };
}

/**
 * Enrol an annexed subject's standing armies into Rome.
 *
 * Their units keep class, tier, veterancy XP and figure count — a seasoned
 * warband stays seasoned — but lose their native identity so they resolve
 * through ROME's troop tree and sprites: same soldiers, Roman equipment and
 * drill. Mercenary bands are left alone; they are contracted, not enfranchised.
 *
 * The old foreign commander is retired and a Roman general takes the host, which
 * is also what makes the army commandable — a faction-tagged general is one the
 * player cannot order.
 */
function _diploEnrollSubjectArmies(fid) {
  const out = { armies: 0, units: 0, generalNames: [] };
  if (!G.armies) return out;
  for (const aid in G.armies) {
    const a = G.armies[aid];
    if (!a || a.faction !== fid) continue;

    a.faction = II.utils.playerKey();
    a.owner = II.utils.playerKey();
    a.acted = true;                       // they enrol this turn, they don't march
    // another people's special becomes your unit of its class: no people holds another's (armies-special.js)
    if (II.armies.convertForeignSpecials) II.armies.convertForeignSpecials(a, a.faction);

    if (Array.isArray(a.units)) {
      a.units.forEach(u => {
        if (!u || u.isMerc) return;       // hired bands keep their own colours
        u.spriteFaction = null;           // draw as Roman
        u.name = null;                    // resolve the name from Rome's tree
        out.units++;
      });
    }

    // Retire the foreign commander; Rome appoints its own.
    const oldGen = a.generalId && G.generals ? G.generals[a.generalId] : null;
    if (oldGen) { delete G.generals[a.generalId]; }
    a.generalId = null;
    if (typeof createGeneral === 'function' && G.generals) {
      const gen = createGeneral(a.homeRegionId || a.locationId);
      if (gen) {
        // Inherit the host's experience — the men are the same men.
        if (oldGen) {
          gen.level = oldGen.level || 1;
          gen.xp = oldGen.xp || 0;
          gen.battles = oldGen.battles || 0;
        }
        gen.armyId = a.id;
        delete gen.faction;               // untagged => the player commands it
        G.generals[gen.id] = gen;
        a.generalId = gen.id;
        out.generalNames.push(gen.name);
      }
    }
    if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(a);
    if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(a);
    out.armies++;
  }
  return out;
}

/**
 * Grant citizenship — the annex. Only from `civitas`.
 *
 * Their regions become Rome's at `annexRomanization`, with no pacification
 * timer and no unrest: the whole point of the slow road is that the land
 * arrives integrated, where a conquered province starts at 0 and needs a road,
 * temple, market and a pinned garrison for ~25 turns to catch up.
 */
function diploAnnexSubject(fid) {
  ensureDiplomacyState();
  const s = G.diplomacy.subjects[fid];
  if (!s || s.liege !== II.utils.playerKey()) return { ok: false, why: 'Not our subject' };
  if ((s.stage || 'amicus') !== 'civitas') {
    return { ok: false, why: 'They must reach ' + II.flavour.t('subjects.civitas') + ' first' };
  }
  const bar = diploAnnexBar(fid);
  if (bar) return { ok: false, why: bar };
  const pay = diploCanSpendInfluence('annex');          // Influence, not gold (diplomacy-v3.md §11.1)
  if (!pay.ok || !actions.spendInfluence(pay.cost, 'annex_subject')) return { ok: false, why: pay.why };
  return Object.assign(diploAdmitSubject(fid, { cost: pay.cost }), { cost: pay.cost });
}
/** Why a subject at the top of its ladder can't be admitted now, in a word or two, or ''. Not under the ladder's loyalty;
 *  not while it is besieged or fights a war of its own: the land would change hands under an enemy's siege lines, and the
 *  besieger storm it at once (D8). A war of yours it fights at your side is no bar: it goes on fighting it in your realm. */
function diploAnnexBar(fid) {
  const s = G.diplomacy.subjects[fid], FvF = G.diplomacy.factionVsFaction || {}, floor = _dc('sociusLoyalty', 60);
  if ((s.loyalty != null ? s.loyalty : 50) < floor) return 'Loyalty below ' + floor;
  if ((G.regions || []).some(r => r && !r.isSea && r.owner === fid && G.sieges && G.sieges[r.id])) return 'Under siege';
  const own = k => FvF[k] === 'war' && k.split(':')[0] === fid && !diploWarBetween(II.utils.playerKey(), k.split(':')[1]);
  return Object.keys(FvF).some(own) ? 'At war' : '';
}
/** A subject of yours admitted to the realm, past the ladder's gates (the annex's, above, or a story's: Berenice brings
 *  Cyrene home, politics-magas.js): its towns yours with no resistance, its hosts enrolled, its own clients yours.
 *  opts.cost: the Influence the annex cost, for the log. */
function diploAdmitSubject(fid, opts) {
  ensureDiplomacyState();
  const s = G.diplomacy.subjects[fid];
  if (!s || s.liege !== II.utils.playerKey()) return { ok: false, why: 'Not our subject' };
  const theirs = (G.regions || []).filter(r => r && !r.isSea && r.owner === fid);
  const cost = opts && opts.cost;
  diploAddAE('annexTown', theirs.length, diploCultureOf(fid));              // the powers count the land it brings (diplomacy-v3.md §12)
  // Their standing armies take the oath first — their hosts must be yours before their land changes
  // hands, or the capture's overrun rule scatters them.
  const enrolled = _diploEnrollSubjectArmies(fid);
  // Its own clients come with it, at the first stage (§3.1).
  diploSubjectsOf(fid).forEach(sid => {
    G.diplomacy.subjects[sid] = { type: 'client', liege: II.utils.playerKey(), sinceTurn: (G && G.turn) || 1, loyalty: G.diplomacy.subjects[sid].loyalty };
    _diploChartSubject(sid);
  });
  const rom = (s.type === 'vassal') ? _dc('annexRomanizationVassal', 70) : _dc('annexRomanization', 95);
  // Out of the registry first: as its last city goes, the funnel clears its records (D4) — a subject
  // still listed would be mourned as conquered.
  delete G.diplomacy.subjects[fid];
  _diploDeed('subjectAdmitted', _diploName(fid) + ' joins the realm');
  _diploQuietCapture = true;
  // Their cities through the capture funnel (the towns' mirror, the specials, a second capital
  // demoted, an agent there recalled — D35), with no resistance and their harbours whole: they
  // joined willingly.
  theirs.forEach(r => {
    const ships = r.ships;
    r.ships = [];
    actions.captureRegion(r.id, II.utils.playerKey());
    if (ships) { II.navies.handOver(ships, fid, II.utils.playerKey()); r.ships = ships; }
    r.romanization = Math.max(r.romanization || 0, rom);
    r.resistance = 0;
    r.lastingAdj = (r.lastingAdj || 0) - II.settlement.base(r);   // it joined willingly: it resists nothing, for good
    delete r._aiAssaultTurn;
  });
  _diploQuietCapture = false;
  const taken = theirs.length;
  if (typeof markOwnershipDirty === 'function') markOwnershipDirty();
  if (typeof markIncomeDirty === 'function') markIncomeDirty();
  if (typeof rebuildLegacyAiRelFromDiplomacy === 'function') rebuildLegacyAiRelFromDiplomacy();

  if (typeof log === 'function') {
    log(_diploName(fid) + ' joins the realm — ' + taken + ' region'
      + (taken === 1 ? '' : 's') + ' join ' + II.flavour.playerName() + ' already integrated' + (cost ? ' (−' + cost + ' ' + II.flavour.t('influence') + ')' : '') + '.', 'ev', 'diplomacy');
    if (enrolled.armies > 0) {
      log('Their ' + enrolled.armies + ' host' + (enrolled.armies === 1 ? '' : 's') + ' (' + enrolled.units
        + ' units) enrol as ' + II.flavour.adj() + ' auxiliaries under ' + (enrolled.generalNames.join(' and ') || 'new command') + '.', 'ev', 'diplomacy');
    }
  }
  if (typeof recordMilestone === 'function') {
    recordMilestone(_diploName(fid) + ' annexed into ' + II.flavour.playerName(), 8);
  }
  if (II.cutscene) II.cutscene.play('annex', { you: II.utils.playerKey(), them: fid });   // the boundary stone (cutscene.js)
  return { ok: true, regions: taken, romanization: rom };
}

// §6: Placate — pay to raise loyalty; the carrot beside Demand Extra Tribute's
// stick. Without a lever UP, rebellion would be pure attrition to watch.
function diploPlacateSubject(fid) {
  ensureDiplomacyState();
  const s = G.diplomacy.subjects[fid];
  if (!s || s.liege !== II.utils.playerKey()) return { ok: false, why: 'Not your subject' };
  const turn = (G && G.turn) || 1;
  const cd = _dc('placateCooldown', 5);
  if (s._lastPlacated && turn - s._lastPlacated < cd) {
    return { ok: false, why: 'Envoys already sent — again in ' + (cd - (turn - s._lastPlacated)) + 't' };
  }
  const cost = _dc('placateCost', 60);
  if (G.gold < cost) return { ok: false, why: 'Need ' + cost + ' Au' };
  if (typeof actions !== 'undefined') actions.spendGold(cost, 'placate_subject');
  s.loyalty = Math.min(100, (s.loyalty != null ? s.loyalty : 50) + _dc('placateLoyalty', 15));
  s._lastPlacated = turn;
  if (typeof log === 'function') {
    log('Gifts and envoys to ' + _diploName(fid) + ' — loyalty rises to ' + Math.round(s.loyalty) + '.', 'ev', 'diplomacy');
  }
  return { ok: true };
}

function diploSubjectBreakFree(fid) {
  ensureDiplomacyState();
  const s = G.diplomacy.subjects[fid];
  if (!s) return;
  if (II.subjects) II.subjects.sendHome(fid);                 // its armies off your land (subjects-army.js)
  const wasVassal = s.type === 'vassal';
  const liege = s.liege;
  if (liege === II.utils.playerKey()) _diploDeed('subjectLost', _diploName(fid) + ' breaks free');
  diploWarsOf(fid).forEach(w => _diploLeaveWar(w, fid, 8));   // risen, it leaves your side of your wars
  delete G.diplomacy.subjects[fid];
  if (liege === II.utils.playerKey() && wasVassal && _diploRec(fid)) {
    // A rebelling vassal starts an independence war; the player gets the CB.
    const f = _diploRec(fid);
    f.state = 'peace';                        // no longer 'vassal': the door lets the rising through
    diploGrantCB(fid, 'rebellion', 'Rebellion', 12);
    diploOpenWar(fid, II.utils.playerKey(), 'rebellion');
    diploQueueEvent({ factionId: fid, kind: 'independence', title: _diploName(fid) + ' rises against you', text: 'Your vassal renounces your rule and fights for its freedom.' });
  }
  if (typeof log === 'function' && liege === II.utils.playerKey()) {
    log(_diploName(fid) + ' renounces our suzerainty!', 'ba', 'diplomacy');
  }
  // the rising's scene (player-liege only), at the turn start: this runs while the turn is computed (C41)
  if (liege === II.utils.playerKey() && II.cutscene) II.cutscene.queue('rebellion', { rebel: fid, liege });
  rebuildLegacyAiRelFromDiplomacy();
}

// ── Guarantees (diplomacy-politics-v2.md §3 point 6, §3.1) ───────────────────
// A free minor people under your word, for one price: a great power that takes a town from it hands
// you a claim and a call. It lapses when the people swears to anyone or falls, or when someone you are
// bound to takes its town; taking its town yourself breaks your word. (A great power guaranteed in an
// older save keeps its f.guarantee.)
function _diploWards() {
  if (!G.diplomacy.wards || typeof G.diplomacy.wards !== 'object') G.diplomacy.wards = {};
  return G.diplomacy.wards;
}
function diploIsWard(id) { return !!(G && G.diplomacy && G.diplomacy.wards && G.diplomacy.wards[id]); }
function _diploEndGuarantee(id) {
  const f = _diploRec(id);
  if (f && f.guarantee) { f.guarantee = false; removeOpinionModifier(id, 'guarantee'); }
  if (G.diplomacy.wards) delete G.diplomacy.wards[id];
}
/** Your word to a free people: { ok, cost, why }. */
function diploCanGuarantee(tid) {
  ensureDiplomacyState();
  const cost = diploInfluenceCost('guarantee');        // Influence, not gold (diplomacy-v3.md §11.1)
  if (typeof isIndependentOwner === 'function' && !isIndependentOwner(tid)) return { ok: false, cost, why: 'Not a free people' };
  if (G.diplomacy.subjects[tid]) return { ok: false, cost, why: 'Already sworn' };
  if (diploIsWard(tid)) return { ok: false, cost, why: 'Guaranteed' };
  if (!_diploMinorBordersPlayer(tid)) return { ok: false, cost, why: 'They do not border your land' };
  return diploCanSpendInfluence('guarantee');
}
function diploGuarantee(tid) {
  const can = diploCanGuarantee(tid);
  if (!can.ok) return can;
  actions.spendInfluence(can.cost, 'guarantee');
  _diploWards()[tid] = (G && G.turn) || 1;
  diploKinDeed(tid, 'guarantee');
  if (typeof log === 'function') log(II.flavour.playerName() + ' guarantees the freedom of ' + _diploName(tid) + '.', 'go', 'diplomacy');
  return { ok: true };
}
/** A subject of yours hides nothing: its towns are on your charts (D39). */
function _diploChartSubject(sid) {
  if (!II.fog || !II.fog.active() || !II.fog.reveal) return;
  (G.regions || []).forEach(r => { if (r && !r.isSea && r.owner === sid && !II.fog.isExplored(r.id)) II.fog.reveal(r.id); });
}

// ── Client states for minors (diplomacy-subjugation §7) ─────────────────────
// Lightweight — no opinion records for minors; strength does the talking.
function _diploMinorStrength(tid) {
  let s = 0;
  if (Array.isArray(G.regions)) {
    for (const r of G.regions) {
      if (r && !r.isSea && r.owner === tid) {
        s += (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0);
      }
    }
  }
  if (G.armies) {
    for (const id in G.armies) {
      const a = G.armies[id];
      if (a && a.faction === tid && !a.naval) {
        s += (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
      }
    }
  }
  return s;
}
function _diploMinorBordersPlayer(tid) {
  if (!Array.isArray(G.regions) || typeof adj !== 'function') return false;
  for (const r of G.regions) {
    if (!r || r.isSea || r.owner !== tid) continue;
    const ns = adj(r.id) || [];
    for (let i = 0; i < ns.length; i++) {
      const n = (typeof R === 'function') ? R(ns[i]) : null;
      if (n && n.owner === II.utils.playerKey()) return true;
    }
  }
  return false;
}
/**
 * How many clients Rome has taken RECENTLY — the warlord count.
 *
 * Decayed on purpose (`warlordDecayTurns`): a permanent tally would eventually
 * lock clientage off entirely in a long campaign, i.e. remove the system from
 * exactly the late game where you finally have the strength to use it. Decay
 * makes reputation a managed resource — space your acquisitions out — and gives
 * `diploReleaseSubject` a point, since releasing a client is otherwise pure loss.
 */
function _diploWarlordCount() {
  const turn = (G && G.turn) || 1;
  const win = _dc('warlordDecayTurns', 15);
  let n = 0;
  for (const sid in G.diplomacy.subjects) {
    const s = G.diplomacy.subjects[sid];
    if (!s || s.liege !== II.utils.playerKey()) continue;
    if (turn - (s.sinceTurn || 1) < win) n++;
  }
  return n;
}

/**
 * THE single source of truth for "can I client them, and what does it take?".
 *
 * Preview (diploClientageStatus) and enforcement (diploDemandClientage) both go
 * through here. They used to recompute the same numbers separately, so every
 * modifier added risked the button promising something the action would not do.
 *
 * @returns {{ratio,requiredRatio,sponsorRatio,given,baseRatio,warlordClients,refusals,borders,
 *            canDemand,canSponsor,cost,blockedBy,reasons:string[]}}
 */
function diploClientageRequirement(tid) {
  ensureDiplomacyState();
  const base = _dc('clientageRatio', 6.0);
  const warlord = _diploWarlordCount();
  const rec = (G.diplomacy.clientRefusals && G.diplomacy.clientRefusals[tid]) || null;
  const turn = (G && G.turn) || 1;
  const refusals = (rec && turn - (rec.lastTurn || 0) < _dc('refusalCooldownTurns', 5) * 3)
    ? (rec.count || 0) : 0;

  const kin = diploKinMult(tid);                       // what their kin think of you (diplomacy-v3.md §10.3)
  const gifts = (typeof politics !== 'undefined' && politics.principateClientMult && politics.principateClientMult(tid)) || 1;   // the Arverni's gifts and hostages
  const given = diploRestoredCut(tid), gave = 1 - given.cut;   // a town you gave back to them (bug list D11): off the strength and the price
  const requiredRatio = base
    * (1 + warlord * _dc('warlordPenaltyPerClient', 0.35))
    * (1 + refusals * _dc('refusalStubbornness', 0.15))
    * kin * gifts * gave;
  const sponsorRatio = _dc('clientageSponsorRatio', 1.2) * gave;

  const borders = _diploMinorBordersPlayer(tid);
  const ratio = _diploBlocStrength(II.utils.playerKey()).troops / Math.max(1, _diploMinorStrength(tid));

  const reasons = [];
  reasons.push('Base ' + base.toFixed(1) + '×');
  if (warlord > 0) {
    reasons.push('+' + Math.round(warlord * _dc('warlordPenaltyPerClient', 0.35) * 100)
      + '% — ' + warlord + ' recent client' + (warlord === 1 ? '' : 's') + ' (they see a warlord)');
  }
  if (refusals > 0) reasons.push('+' + Math.round(refusals * _dc('refusalStubbornness', 0.15) * 100) + '% — they have refused before');
  if (Math.round((kin - 1) * 100)) reasons.push((kin > 1 ? '+' : '−') + Math.abs(Math.round((kin - 1) * 100)) + '% — what their kin remember of you');
  if (Math.round(given.cut * 100)) reasons.push('−' + Math.round(given.cut * 100) + '% — you gave them back a town (' + given.left + ' turn' + (given.left === 1 ? '' : 's') + ' left)');
  if (gifts < 1) reasons.push('−' + Math.round((1 - gifts) * 100) + '% — your gifts and hostages');

  // Gates, most specific first, so the UI can say exactly what is wrong.
  let blockedBy = null;
  if (!borders) blockedBy = 'They do not border your territory';
  else if (rec && turn < (rec.until || 0)) blockedBy = 'They will not hear you again until turn ' + rec.until;
  else if ((G.diplomacy.clientActionsThisTurn || 0) >= _dc('clientageActionsPerTurn', 1)) {
    blockedBy = 'Only ' + _dc('clientageActionsPerTurn', 1) + ' clientage approach per turn';
  }

  const wouldDemand = ratio >= requiredRatio;
  const wouldSponsor = !wouldDemand && ratio >= sponsorRatio;
  const canDemand  = !blockedBy && wouldDemand;
  const canSponsor = !blockedBy && wouldSponsor;
  const blockWord = !blockedBy ? '' : !borders ? 'no border'
    : rec && turn < (rec.until || 0) ? 'refused · again in ' + (rec.until - turn) + 't' : 'approached this turn';

  return {
    ratio, requiredRatio, sponsorRatio, given, baseRatio: base, warlordClients: warlord, refusals,
    borders, canDemand, canSponsor, wouldDemand, wouldSponsor, blockedBy, blockWord, reasons,
    // Demand is asked in Influence (diplomacy-v3.md §11.1); a sponsored ruler is bought with gold.
    cost: Math.round((wouldDemand ? diploInfluenceCost('demand') : _dc('clientageSponsorCost', 300) * kin) * gave),
    costIn: wouldDemand ? 'influence' : 'gold',
  };
}

// Read-only preview for the UI — same numbers diploDemandClientage enforces,
// because both read diploClientageRequirement.
function diploClientageStatus(tid) {
  ensureDiplomacyState();
  const s = G.diplomacy.subjects[tid];
  if (s) return { subject: true, liege: s.liege };
  const req = diploClientageRequirement(tid);
  return Object.assign({ subject: false }, req);
}

function _diploNoteRefusal(tid) {
  ensureDiplomacyState();
  G.diplomacy.clientRefusals = G.diplomacy.clientRefusals || {};
  const turn = (G && G.turn) || 1;
  const rec = G.diplomacy.clientRefusals[tid] || { count: 0 };
  rec.count = (rec.count || 0) + 1;
  rec.lastTurn = turn;
  rec.until = turn + _dc('refusalCooldownTurns', 5);
  G.diplomacy.clientRefusals[tid] = rec;
}

function diploDemandClientage(tid) {
  ensureDiplomacyState();
  if (typeof isIndependentOwner === 'function' && !isIndependentOwner(tid)) {
    return { ok: false, why: 'Great powers are vassalized at the peace table, not demanded of' };
  }
  if (G.diplomacy.subjects[tid]) return { ok: false, why: 'Already a subject' };

  const req = diploClientageRequirement(tid);
  if (req.blockedBy) return { ok: false, why: req.blockedBy };

  const spend = (amount, tag) => {
    if (G.gold < amount) return false;
    if (typeof actions !== 'undefined') actions.spendGold(amount, tag);
    else G.gold -= amount;
    return true;
  };
  const noteAction = () => {
    G.diplomacy.clientActionsThisTurn = (G.diplomacy.clientActionsThisTurn || 0) + 1;
  };

  if (req.canDemand) {
    const cost = req.cost;
    if (!actions.spendInfluence(cost, 'demand_client')) {
      return { ok: false, why: 'Installing a client needs ' + cost + ' ' + diploInfluenceWord() };
    }
    diploMakeClient(tid, II.utils.playerKey());
    noteAction();
    diploKinDeed(tid, 'demand');
    diploAddAE('client', 1, diploCultureOf(tid));
    if (typeof log === 'function') {
      log(_diploName(tid) + ' submits and becomes ' + II.flavour.article(II.flavour.t('subjects.amicus').toLowerCase()) + ' of ' + II.flavour.playerName() + ' (−' + cost + ' ' + diploInfluenceWord() + ').', 'ev', 'diplomacy');
    }
    return { ok: true, mode: 'demand', cost };
  }

  if (req.canSponsor) {
    const cost = req.cost;
    if (!spend(cost, 'sponsor_client')) {
      return { ok: false, why: 'Sponsoring a client ruler needs ' + cost + ' Au' };
    }
    diploMakeClient(tid, II.utils.playerKey());
    noteAction();
    diploAddAE('client', 1, diploCultureOf(tid));
    if (typeof log === 'function') log('A friendly ruler is installed over ' + _diploName(tid) + ' (−' + cost + ' Au).', 'ev', 'diplomacy');
    return { ok: true, mode: 'sponsor', cost };
  }

  _diploNoteRefusal(tid);
  noteAction();
  if (typeof log === 'function') {
    log(_diploName(tid) + ' scorns the demand — you hold ' + req.ratio.toFixed(1)
      + '× their strength and they demand ' + req.requiredRatio.toFixed(1) + '×.'
      + (req.warlordClients > 0 ? ' They have watched what becomes of ' + II.flavour.playerName() + '’s friends.' : ''), 'wa', 'diplomacy');
  }
  return {
    ok: false, refused: true,
    why: 'Need ' + req.requiredRatio.toFixed(1) + '× their strength — or '
      + req.sponsorRatio.toFixed(1) + '× plus ' + req.cost + ' Au to sponsor a ruler',
  };
}

// ── Military access + transit (diplomacy-subjugation §5) ────────────────────
// LAND only — sea zones stay unowned pass-through for fleets. One validator
// for the march UI, moveArmy enforcement, and (later) AI transit.
function diploCanTransit(ownerFid, region) {
  if (!ownerFid || ownerFid === II.utils.playerKey()) return true;                 // own land
  ensureDiplomacyState();
  const S = G.diplomacy.subjects;
  if (S[ownerFid] && S[ownerFid].liege === II.utils.playerKey()) return true;      // subject land
  if (diploWarsOf(II.utils.playerKey()).some(w => _wSide(w, ownerFid) === _wSide(w, II.utils.playerKey()))) return true;   // one side of a war (§3.1)
  const f = G.diplomacy.factions[ownerFid];
  if (!f) return false;                                              // minors: never
  if (f.state === 'alliance' || f.state === 'trade') return true;    // mutual on pact
  if (f.militaryAccess && ((G && G.turn) || 1) < f.militaryAccess.expiresTurn) return true;
  return false;
}
// Deterministic acceptance chance — the UI shows exactly what will be rolled.
function diploPassageChance(fid) {
  const f = _diploRec(fid);
  if (!f || !f.contact) return 0;
  if (f.state !== 'peace' && f.state !== 'cold_war') return 0;
  const op = f.opinion || 0;
  if (op < 20) return 0;
  if (op >= 60 && f.state === 'peace') return 1;                     // goodwill auto-grant
  let ch = _dc('passageBase', 0.30) + (op - 20) * _dc('passageOpinionSlope', 0.008);
  if (f.state === 'cold_war') ch -= 0.20;
  // The enemy of my enemy marches through my land.
  for (const oid in G.diplomacy.factions) {
    const of = G.diplomacy.factions[oid];
    if (of && of.state === 'war' && typeof diploFvFState === 'function'
        && diploFvFState(fid, oid) === 'war') { ch += 0.15; break; }
  }
  let pat = 0.5;
  if (typeof AI_DOCTRINES !== 'undefined' && II.utils.aiDoctrineFor(fid) && II.utils.aiDoctrineFor(fid).identity
      && typeof II.utils.aiDoctrineFor(fid).identity.peaceAcceptThreshold === 'number') {
    pat = II.utils.aiDoctrineFor(fid).identity.peaceAcceptThreshold;
  }
  ch += (pat - 0.5) * 0.2;
  return Math.max(0.15, Math.min(0.85, ch));
}
// Goodwill, not a bribe: no gold — the roll is the diplomacy.
function diploRequestPassage(fid) {
  const f = _diploRec(fid);
  if (!f) return { ok: false, why: 'No record' };
  const turn = (G && G.turn) || 1;
  if (f.militaryAccess && turn < f.militaryAccess.expiresTurn) {
    return { ok: false, why: 'Passage already granted' };
  }
  if (f._passageRefusedUntil && turn < f._passageRefusedUntil) return { ok: false, why: _diploName(fid) + ' has refused you' };
  const ch = diploPassageChance(fid);
  if (ch <= 0) return { ok: false, why: 'They will not hear it — needs peace and opinion of 20 or better' };
  if (Math.random() < ch) {
    f.militaryAccess = { expiresTurn: turn + _dc('passageTurns', 6) };
    _diploHist(f, 'passage_granted', 'Granted military passage');
    if (typeof log === 'function') {
      log(_diploName(fid) + ' grants passage through their lands for ' + _dc('passageTurns', 6) + ' turns.', 'go', 'diplomacy');
    }
    return { ok: true, granted: true };
  }
  addOpinionModifier(fid, { id: 'passage_denied', label: 'They asked to march through our land',
    value: -5, decayPerTurn: 1, expiresTurn: turn + 8 });
  f._passageRefusedUntil = turn + _dc('passageRefusalTurns', 5);
  _diploHist(f, 'passage_denied', 'Refused us passage');
  if (typeof log === 'function') log(_diploName(fid) + ' denies passage.', 'wa', 'diplomacy');
  return { ok: true, granted: false };
}
// War revokes access — any player army caught on their land is escorted out
// to the nearest owned/subject region (one-time move, logged).
function _diploExpelPlayerArmiesFrom(fid) {
  if (!G || !G.armies || !Array.isArray(G.regions)) return;
  for (const id in G.armies) {
    const a = G.armies[id];
    if (!a || a.naval || (a.faction && a.faction !== II.utils.playerKey())) continue;
    const loc = (typeof R === 'function') ? R(a.locationId) : null;
    if (!loc || loc.isSea || loc.owner !== fid) continue;
    let best = null, bd = Infinity;
    const S = G.diplomacy.subjects;
    for (const r of G.regions) {
      if (!r || r.isSea) continue;
      if (!(r.owner === II.utils.playerKey() || (S[r.owner] && S[r.owner].liege === II.utils.playerKey()))) continue;
      const dx = (r.fx || 0) - (loc.fx || 0), dy = (r.fy || 0) - (loc.fy || 0);
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = r; }
    }
    if (best) {
      a.locationId = best.id;
      if (typeof log === 'function') {
        log('Our army is expelled from ' + _diploName(fid) + '’s territory and withdraws to ' + best.name + '.', 'wa', 'diplomacy');
      }
    }
  }
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
}

// ── Diplomatic Corps — envoy agents (diplomacy-refinement R7) ────────────────
// Recruit envoys, post them to a court; presence grows opinion (great powers)
// or loyalty (subjects) each turn until war throws them out.
// See docs/features/Implemented/diplomacy-envoys.md.
function _diploEnvoys() {
  ensureDiplomacyState();
  if (!G.diplomacy.envoys || typeof G.diplomacy.envoys !== 'object') G.diplomacy.envoys = {};
  return G.diplomacy.envoys;
}
/** What an envoy wins a turn, and the most opinion it can win, with the Embassy mission's bonus in: the tick and every
 *  panel read it here. `climbing` is a client below the last rank, `settled` any other subject. */
function diploEnvoyRates() {
  const k = 1 + ((G.missions && G.missions.buffs && G.missions.buffs.envoy_effect_pct) || 0);
  const at = (key, d) => Math.round(_dc(key, d) * k);
  return { opinion: at('envoyOpinionPerTurn', 2), opinionCap: at('envoyOpinionCap', 20),
    climbing: at('envoyLoyaltyOnLadder', 2), settled: at('envoyLoyaltyPerTurn', 1) };
}
function diploRecruitEnvoy() {
  const E = _diploEnvoys();
  const cap = _dc('envoyCap', 3);
  if (Object.keys(E).length >= cap) return { ok: false, why: 'The corps is full (' + cap + ' envoys)' };
  const cost = _dc('envoyCost', 120);
  if (G.gold < cost) return { ok: false, why: 'Need ' + cost + ' Au' };
  if (typeof actions !== 'undefined') actions.spendGold(cost, 'recruit_envoy');
  const id = 'env_' + ((G.turn || 1)) + '_' + Math.floor(Math.random() * 1e6);
  const base = (typeof pickRandomGeneralName === 'function') ? pickRandomGeneralName() : 'Gaius Fabius';
  E[id] = { id, name: II.flavour.t('envoy') + ' ' + String(base).split(' ')[0], postedTo: null, postedRegionId: null, sinceTurn: G.turn || 1 };
  if (typeof log === 'function') log(E[id].name + ' joins the diplomatic corps.', 'ev', 'diplomacy');
  return { ok: true, id };
}
/** A mission's reward: every client of yours grows more loyal. */
function diploRaiseClientLoyalty(amount) {
  ensureDiplomacyState();
  const pk = II.utils.playerKey();
  Object.values(G.diplomacy.subjects || {}).forEach(s => {
    if (s && s.liege === pk && s.type === 'client') s.loyalty = Math.min(100, (s.loyalty != null ? s.loyalty : 50) + amount);
  });
}
// Eligible courts: contacted great powers not at war with us, plus our subjects.
function diploEnvoyDestinations() {
  ensureDiplomacyState();
  const out = [];
  for (const fid in G.diplomacy.factions) {
    const f = G.diplomacy.factions[fid];
    if (f && f.contact && f.state !== 'war') out.push(fid);
  }
  for (const sid in G.diplomacy.subjects) {
    const s = G.diplomacy.subjects[sid];
    if (s && s.liege === II.utils.playerKey() && out.indexOf(sid) === -1) out.push(sid);
  }
  return out;
}
function diploPostEnvoy(envoyId, fid) {
  const E = _diploEnvoys();
  const env = E[envoyId];
  if (!env) return { ok: false, why: 'No such envoy' };
  if (!fid) {                                            // recall home
    if (env.postedTo && typeof log === 'function') {
      log(env.name + ' is recalled from the court of ' + _diploName(env.postedTo) + '.', 'ev', 'diplomacy');
    }
    env.postedTo = null; env.postedRegionId = null; env.sinceTurn = G.turn || 1;
    return { ok: true };
  }
  if (diploEnvoyDestinations().indexOf(fid) === -1) {
    return { ok: false, why: 'No court to attend there — needs contact and no open war' };
  }
  env.postedTo = fid;
  env.sinceTurn = G.turn || 1;
  // Anchor the map chip at their seat (capital preferred).
  let seat = null;
  for (const r of G.regions) {
    if (!r || r.isSea || r.owner !== fid) continue;
    if (!seat || r.capital) seat = r;
    if (r.capital) break;
  }
  env.postedRegionId = seat ? seat.id : null;
  if (typeof log === 'function') log(env.name + ' is posted to the court of ' + _diploName(fid) + '.', 'ev', 'diplomacy');
  return { ok: true };
}
// End-turn presence tick — called from diplomacyEndOfTurnTick (guarded).
function diploEnvoyTick() {
  const E = _diploEnvoys(), rates = diploEnvoyRates();
  const turn = (G && G.turn) || 1;
  for (const id in E) {
    const env = E[id];
    if (!env || !env.postedTo) continue;
    const fid = env.postedTo;
    const sub = G.diplomacy.subjects[fid];
    const f = G.diplomacy.factions[fid];
    // Validate the posting still makes sense (war / lost court → walk home).
    const courtGone = (!sub || sub.liege !== II.utils.playerKey()) && (!f || !f.contact || f.state === 'war');
    const ownsLand = Array.isArray(G.regions) && G.regions.some(r => r && !r.isSea && r.owner === fid);
    if (courtGone || !ownsLand) {
      if (typeof log === 'function') log(env.name + ' returns home — no court to attend at ' + _diploName(fid) + '.', 'wa', 'diplomacy');
      env.postedTo = null; env.postedRegionId = null;
      continue;
    }
    if (sub && sub.liege === II.utils.playerKey()) {
      // Stationed with a subject: steady loyalty work (Placate is the burst).
      // clientage-rework §4.3.3: raised from 1 to `envoyLoyaltyOnLadder` while
      // the subject is climbing. At 1 the envoy could not out-pace the dwarfed
      // penalty, so posting one at a client was a trickle with no destination.
      const _rate = ((sub.stage || 'amicus') !== 'civitas') ? rates.climbing : rates.settled;
      sub.loyalty = Math.min(100, (sub.loyalty != null ? sub.loyalty : 50) + _rate);
    } else if (f) {
      // At a great power's court: ONE growing, self-refreshing modifier — it
      // decays away within a few turns once the envoy leaves.
      const tenure = Math.max(1, turn - (env.sinceTurn || turn));
      const val = Math.min(rates.opinionCap, tenure * rates.opinion);
      addOpinionModifier(fid, { id: 'envoy_presence', label: 'Our envoy attends their court',
        value: val, decayPerTurn: 4, expiresTurn: turn + 3 });
    }
  }
}
// War expulsion — called from diploEnterWar (guarded).
function diploExpelEnvoysFrom(fid) {
  const E = _diploEnvoys();
  for (const id in E) {
    const env = E[id];
    if (!env || env.postedTo !== fid) continue;
    env.postedTo = null; env.postedRegionId = null;
    if (typeof log === 'function') {
      log(env.name + ' is expelled from ' + _diploName(fid) + '’s court as war begins.', 'wa', 'diplomacy');
    }
  }
}

if (typeof window !== 'undefined') {
  window.diploRecruitEnvoy = diploRecruitEnvoy;
  window.diploEnvoyDestinations = diploEnvoyDestinations;
  window.diploPostEnvoy = diploPostEnvoy;
  window.diploEnvoyTick = diploEnvoyTick;
  window.diploExpelEnvoysFrom = diploExpelEnvoysFrom;
}
II.diplomacy = Object.assign(II.diplomacy || {}, {
  // Diplomatic Corps (diplomacy-envoys)
  recruitEnvoy:      diploRecruitEnvoy,
  envoyRates:        diploEnvoyRates,
  raiseClientLoyalty: diploRaiseClientLoyalty,
  envoyDestinations: diploEnvoyDestinations,
  postEnvoy:         diploPostEnvoy,
});

if (typeof window !== 'undefined') {
  window.diploIsSubject = diploIsSubject;
  window.diploSubjectType = diploSubjectType;
  window.diploSubjectsOf = diploSubjectsOf;
  window.diploMakeVassal = diploMakeVassal;
  window.diploMakeClient = diploMakeClient;
  window.diploReleaseSubject = diploReleaseSubject;
  window.diploPlacateSubject = diploPlacateSubject;
  window.diploSubjectBreakFree = diploSubjectBreakFree;
  window.diploClientageStatus = diploClientageStatus;
  window.diploDemandClientage = diploDemandClientage;
  window.diploClientageRequirement = diploClientageRequirement;
  window.diploTickSubjectStage = diploTickSubjectStage;
  window.diploStageProgress = diploStageProgress;
  window.diploAnnexSubject = diploAnnexSubject;
  window.diploSubjectStage = diploSubjectStage;
  window.diploCanTransit = diploCanTransit;
  window.diploPassageChance = diploPassageChance;
  window.diploRequestPassage = diploRequestPassage;
  window._diploExpelPlayerArmiesFrom = _diploExpelPlayerArmiesFrom;
}

if (typeof window !== 'undefined') {
  window.diploPruneDeadSubjects  = diploPruneDeadSubjects;
  window.diploTickClientGarrisons = diploTickClientGarrisons;
}

// ── Public II.* surface (additive — same namespace as diplomacy.js) ─────────
II.diplomacy = Object.assign(II.diplomacy || {}, {
  // Subjects (diplomacy-subjugation)
  isSubject:         diploIsSubject,
  subjectType:       diploSubjectType,
  subjectsOf:        diploSubjectsOf,
  makeVassal:        diploMakeVassal,
  makeClient:        diploMakeClient,
  seedClient:        diploSeedClient,
  releaseSubject:    diploReleaseSubject,
  pruneDeadSubjects: diploPruneDeadSubjects,
  tickClientGarrisons: diploTickClientGarrisons,
  placateSubject:    diploPlacateSubject,
  subjectBreakFree:  diploSubjectBreakFree,
  // Guarantees
  isWard:            diploIsWard,
  canGuarantee:      diploCanGuarantee,
  guarantee:         diploGuarantee,
  // Clientage (diplomacy-subjugation §7)
  clientageStatus:   diploClientageStatus,
  clientageRequirement: diploClientageRequirement,
  subjectStage:      diploSubjectStage,
  stageProgress:     diploStageProgress,
  annexSubject:      diploAnnexSubject,
  admitSubject:      diploAdmitSubject,
  demandClientage:   diploDemandClientage,
  // Transit (diplomacy-subjugation §5)
  canTransit:        diploCanTransit,
  passageChance:     diploPassageChance,
  requestPassage:    diploRequestPassage,
});
