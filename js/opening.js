// ── THE PUNIC OPENING ────────────────────────────────────────────────────────
//
// docs/features/Implemented/punic-opening.md. A scripted first act for the Rome campaign
// that steers the player toward the First Punic War instead of the currently
// optimal "eat the northern tribes" path — without railroading them.
//
// The sequence:
//   PROLOGUE  the player takes Senone-held Ariminum (the mission tree's own root
//             objective, pax_romana). Syracuse stands down so the south is quiet.
//   ACT 1     the SAME end-turn Ariminum falls (fallback: turn 8), the Mamertine
//             appeal arrives from Messana — the historical 264 BCE trigger, and
//             a genuine Senate choice.
//   ACT 2     intervene → Carthage declares in 1-2 turns.
//             decline   → Carthage consolidates Sicily and declares later, from
//             strength. Either way the war happens; the player picks the terms.
//   ACT 3     once Rome masses at the strait (an army at Rhegion — or already
//             across), Hiero II of Syracuse seeks terms. He flipped in 263 only
//             after Rome showed force; accepting binds Syracusae to Rome as a
//             defensible Roman city rather than an indefensible client.
//
// State lives on G.opening; absent (old saves, non-Rome starts) ⇒ every hook
// here is inert, so no SAVE_VERSION bump is needed.
//
// Load order: after diplomacy.js / diplomacy-subjects.js / armies-naval.js
// (uses their helpers at runtime), before endturn.js calls openingTick().
// ─────────────────────────────────────────────────────────────────────────────

const OPENING_CONSTANTS = {
  appealFallbackTurn:   8,    // fires even if the player ignores Ariminum
  declareAfterAccept:   2,    // turns from "answer the appeal" to the declaration
  declareAfterDecline: 14,    // Carthage takes its time — and grows
  hieroWarAgeFallback:  8,    // anti-stall if the player fights only at sea
};
window.OPENING_CONSTANTS = OPENING_CONSTANTS;

function _opState() {
  return (typeof G !== 'undefined' && G && G.opening) ? G.opening : null;
}
function _opRegion(id) { return (typeof R === 'function') ? R(id) : null; }
function _opLog(msg, kind) { if (typeof log === 'function') log(msg, kind || 'ev'); }

/**
 * Called once from II.intro.startCampaign() for a Rome start: the story's state only. What it plays on is the
 * campaign's start, the same in every campaign (campaign-starts.js): Rome knows Carthage of old (HISTORICAL_TIES,
 * Rivals for Sicily), and Carthage's host at Panormus (army_punic_sicily, keeping its post until the Punic war) and
 * its fleet on the Strait (army_punic_fleet) are Carthage's start.
 */
function openingSeedCampaign() {
  if (typeof G === 'undefined' || !G) return;
  if (!II.flavour.has('punicOpening') || !II.startDates.allows('stories', 'punicOpening')) return;
  G.opening = {
    stage: 'prologue',      // prologue → appealed → warStarted → resolved
    appealChoice: null,     // 'intervene' | 'decline'
    ariminumTurn: null,
    appealTurn: null,
    warTurn: null,
    hieroDone: false,
    truceUntilWar: true,    // Syracuse stands down while the opening is unresolved
  };
}

/**
 * Syracuse holds its hand during the prologue. Without this it raids Rhegion
 * from turn 2 (observed in playtest), which fights the narrative: the player is
 * supposed to be busy with Ariminum while the south stays ominously quiet.
 * Ends the moment the Punic war starts — or if the player attacks Syracuse.
 */
function openingSyracuseStandsDown(fid) {
  const S = _opState();
  if (!S || !S.truceUntilWar) return false;
  return fid === 'polis_syracuse';
}

/**
 * Carthage does not conquer Syracuse before the war. Holding only its Sicilian
 * start host was not enough (measured): aiFactionBrain musters fresh Carthaginian
 * hosts at Panormus which then took Syracusae on turn 2-3 anyway, deleting the
 * Hiero arc. This blocks the pairing itself — Carthage may campaign anywhere
 * else — and lifts the moment the Punic war begins. Historically the two were
 * allies against the Mamertines in 264, not rivals.
 */
function openingBlocksAttack(fid, target) {
  const S = _opState();
  if (!S) return false;
  if (!target || target.owner !== 'polis_syracuse') return false;
  if (fid !== 'carthage') return false;
  // Holds until the HIERO ARC RESOLVES, not merely until war starts. Releasing
  // at the declaration let Carthage take Syracusae on the very next turn, which
  // killed the arc before it could fire (playtest) — and it was backwards
  // anyway: in 264 Carthage and Syracuse were CO-BELLIGERENTS against Rome.
  // They become enemies only once Hiero picks a side, which is what this arc is.
  return !S.hieroDone;
}

/** Syracuse does not plead for anyone's protection while Hiero's arc is open: the arc is how it comes to
 *  Rome (or Carthage), not a minor's plea (ai.js). */
function openingHoldsSyracuse(fid) {
  const S = _opState();
  return !!S && !S.hieroDone && fid === 'polis_syracuse';
}

/** Rome has soldiers in Sicily — the condition that actually moved Hiero. */
/**
 * Rome is projecting force at the strait — the condition that actually moved
 * Hiero. Primarily a Roman army standing at **Rhegion**, the toe of Italy: that
 * is where Appius Claudius massed in 264 before crossing, and it is what Syracuse
 * could see from across the water.
 *
 * It deliberately does NOT require boots in Sicily. There is no land route onto
 * the island without transiting Syracuse — which meant clienting them, the very
 * trap this arc exists to remove. Requiring Sicily made the trigger unreachable
 * in normal play (playtest). Presence in Sicily naturally still counts: it is
 * strictly more force projection, not less.
 */
function _opRomanForceAtTheStrait() {
  const isRoman = a => a && (!a.faction || a.faction === II.utils.playerKey())
    && !((typeof isNavalArmy === 'function') && isNavalArmy(a));
  const armies = Object.values(G.armies || {});
  // The strait: an army massed at Rhegion, in full view of Sicily.
  if (armies.some(a => isRoman(a) && String(a.locationId) === 'rhegion')) return true;
  // Already across (or holding Sicilian ground) — obviously still qualifies.
  if ((G.regions || []).some(r => r && r.province === 'sicilia' && r.owner === II.utils.playerKey())) return true;
  const inSicily = id => { const r = _opRegion(id); return !!(r && r.province === 'sicilia'); };
  return armies.some(a => isRoman(a) && inSicily(a.locationId));
}

/** The Senate does not merely vote money — it raises a consular army and sends
 *  it to the strait. Appius Claudius massed at Rhegion in 264 before crossing.
 *
 *  It carries mechanical weight too. Act 3 needs a FIELD army at Rhegion, but
 *  Rome already OWNS Rhegion (garrison 6/1/2/1), so the player has no reason to
 *  park one there and nothing in the game hints that they should. Without this
 *  the arc's likeliest ending is silence. */
function _opRaiseConsularArmy() {
  const id = 'army_consular_sicily';
  if (!_opRegion('rhegion') || typeof G.armies !== 'object' || G.armies[id]) return null;
  const a = G.armies[id] = {
    id,
    // Rome-only arc: the player is Rome.
    faction: II.utils.playerKey(),
    homeRegionId: 'rhegion', locationId: 'rhegion',
    generalId: null,          // the player appoints one; general-less armies are fine
    troops: 0, lightInf: 0, cavalry: 0, archers: 0,
    mercHiredThisTurn: false, units: [], ships: [],
    acted: false, _raisedOnTurn: (G && G.turn) || 1,
  };
  // A consular army has a consul. createGeneral() is the PLAYER path (AI hosts go
  // through createAiGeneralAt), so this commander is promotable, takes the land
  // skill tree, and can be reassigned like any other.
  if (typeof createGeneral === 'function' && G.generals) {
    const gen = createGeneral('rhegion');
    if (gen) {
      G.generals[gen.id] = gen;
      gen.armyId = id;
      a.generalId = gen.id;
    }
  }
  // Real unit records, so it fights and renders like any other host.
  if (typeof addUnitsToArmy === 'function') {
    addUnitsToArmy(a, 'heavy', 1, 4);
    addUnitsToArmy(a, 'arc',   1, 2);
    addUnitsToArmy(a, 'cav',   1, 2);
  } else {
    a.troops = 4; a.archers = 2; a.cavalry = 2;
  }
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  return id;
}

/** Hiero's terms, guarded — callable from more than one stage.
 *
 *  Why not only from 'warStarted': the consular army stands at Rhegion from the
 *  turn the appeal is answered, Carthage does not declare for two more turns, and
 *  Syracusae is ONE land move from Rhegion (they share 24 polygon vertices).
 *  Waiting for the war would hand the player an army next to Syracuse inside a
 *  window where taking it silently deletes the arc — Syracuse holds exactly one
 *  region, so conquering it flips syracuseAlive false and the event never fires.
 *
 *  Returns true when the arc is finished with (fired, or dead on its guards). */
function _opTryHiero(ignoreStrait) {
  const S = _opState();
  if (!S || S.hieroDone) return false;
  const sub = (G.diplomacy && G.diplomacy.subjects) ? G.diplomacy.subjects['polis_syracuse'] : null;
  const syracuseFree = !sub || sub.liege === II.utils.playerKey();
  // Syracusae itself still Syracuse's: with it in another's hands (Carthage's), accepting would take it from them for
  // nothing (bug list C14), so the arc ends, as it does when Syracuse falls.
  const syracuseAlive = (_opRegion('syracusae') || {}).owner === 'polis_syracuse';
  if (!syracuseFree || !syracuseAlive) { S.hieroDone = true; return true; }
  if (!ignoreStrait && !_opRomanForceAtTheStrait()) return false;
  if (_opFire('hiero')) { S.hieroDone = true; return true; }
  return false;
}

function _opAtWarWithCarthage() {
  const f = (G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions['carthage'] : null;
  return !!(f && f.state === 'war');
}

/** Scripted declaration through the REAL diplomacy path (news, replay card, CB); told on the opening's own card
 *  rather than the everyday war notice. */
function _opCarthageDeclares() {
  const f = (G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions['carthage'] : null;
  if (!f || f.state === 'war') return false;
  f.contact = true;
  if (typeof window._aiDeclareWarNow === 'function') {
    if (!window._aiDeclareWarNow('carthage', f, { quiet: true })) return false;
    _opFire('war');
    return true;
  }
  // Fallback if the internal helper is unavailable: set the state directly.
  f.state = 'war';
  f.warStart = (G && G.turn) || 1;
  _opLog('Carthage declares war on Rome!', 'ba');
  _opFire('war');
  return true;
}

// ── The events ───────────────────────────────────────────────────────────────
// Each card under the war's name, with its painted picture (scripts/event-art-painted/scenes/punic_*.js), its
// sender's medal, in Carthage's colour (docs/features/cutscenes-v2.md §2).

const _OP_EYEBROW = 'The First Punic War';
function _opAccent() {
  return (typeof FACTION_DATA !== 'undefined' && FACTION_DATA.carthage && FACTION_DATA.carthage.light) || null;
}

function _opAppealEvent() {
  return {
    title: 'The Mamertine Appeal', latin: 'Legatio Mamertina', type: 'bad',
    eyebrow: _OP_EYEBROW, art: 'punic_appeal', accent: _opAccent(),
    body: 'Envoys from Messana stand before the Senate. The Mamertines — Campanian mercenaries who seized the city years ago — are caught between Hiero of Syracuse and a Punic garrison they invited in and now regret. They beg Rome for protection. The Senate is split: they are oath-breakers and cut-throats, and Messana sits across the water in the Punic sphere. But whoever holds the strait holds the road to Italy, and Carthage already has a foot in the door.',
    choices: [
      { label: 'Answer the appeal — cross the strait', type: 'bad',
        effects: [
          { type: 'gold_flat', params: { amount: 150, where: 'Senate funds for a war fleet — build a Harbor' } },
          { type: 'stat', params: { group: 'Rhegion', glyph: 'vexillum', name: 'Consular army', value: 'musters', tone: 'good', where: '4 legionary, 2 archer, 2 horse — hold it at the strait' } },
          { type: 'relations_delta', params: { label: 'Carthage', amount: -30 } },
          { type: 'stat', params: { group: 'Abroad', glyph: 'gladii', name: 'War with Carthage', value: 'certain', tone: 'bad' } },
        ],
        preview: '"Whoever holds the strait holds the road to Italy."',
        effect: () => {
          const S = _opState(); if (!S) return;
          S.appealChoice = 'intervene';
          S.appealTurn = (G && G.turn) || 1;
          const f = (G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions['carthage'] : null;
          if (f) {
            f.opinion = (f.opinion || 0) - 30;
            if (typeof addOpinionModifier === 'function') {
              addOpinionModifier('carthage', { id: 'mamertine', label: 'Rome intervened at Messana',
                value: -30, decayPerTurn: 0, expiresTurn: null });
            }
            if (typeof diploGrantCB === 'function') {
              diploGrantCB('carthage', 'mamertine_appeal', 'Protector of Messana', 30);
            }
          }
          // The naval nudge: this war forced Rome to build a fleet.
          if (typeof actions !== 'undefined' && actions.gainGold) actions.gainGold(150, 'senate_fleet_funds');
          _opLog('The Senate answers Messana. 150 Au voted for a war fleet — build a Harbor and lay down warships.', 'go');
          // Discoverability, not just force: Act 3 keys off an army at Rhegion and
          // nothing else in the game says so. Raising it here states the intent.
          if (_opRaiseConsularArmy()) {
            _opLog('A consular army musters at Rhegion, facing the strait — 4 legionary, 2 archer, 2 horse. Hold it there: Hiero of Syracuse is watching which way Rome moves.', 'go');
          }
        } },
      { label: 'Let Messana fall — Rome does not treat with brigands', type: '',
        effects: [
          { type: 'unrest_delta', params: { amount: 10 } },
          { type: 'stat', params: { group: 'Abroad', glyph: 'gladii', name: 'The Punic host in Sicily', value: 'grows', tone: 'bad', where: 'Not on Easy — Carthage reinforces its Sicilian army' } },
        ],
        preview: '"The reckoning comes later."',
        effect: () => {
          const S = _opState(); if (!S) return;
          S.appealChoice = 'decline';
          S.appealTurn = (G && G.turn) || 1;
          if (typeof actions !== 'undefined' && actions.addUnrest) actions.addUnrest(10, 'opening_decline');
          // Carthage consolidates: the Sicilian host swells.
          const host = G.armies && G.armies['army_punic_sicily'];
          if (host && (G.difficulty !== 'easy') && typeof addUnitsToArmy === 'function') {
            addUnitsToArmy(host, 'heavy', 1, 3); addUnitsToArmy(host, 'cav', 1, 1);
          }
          _opLog('Rome turns the Mamertines away. Punic power in Sicily grows unchecked.', 'wa');
        } },
    ],
  };
}

function _opHieroEvent() {
  return {
    title: 'Hiero Seeks Terms', latin: 'Hiero Pacem Petit', type: 'good',
    eyebrow: _OP_EYEBROW, art: 'punic_hiero', fid: 'polis_syracuse', accent: _opAccent(),
    body: 'Roman legions are massed at the strait, close to Sicilian soil, and Hiero II of Syracuse has read the wind. The tyrant who marched against Messana beside the Carthaginians now sends envoys to your camp: he offers peace, an indemnity, and grain for your legions. Sicily will belong to Rome or to Carthage before this war is done, and Hiero would sooner hand his city to you than watch it become a Punic province.',
    choices: [
      { label: 'Accept his alliance — Syracusae joins Rome', type: 'good',
        effects: [
          { type: 'region_gain', params: { label: 'Syracusae', where: 'A friendly accession — no pacification, no occupation, garrison holds' } },
          { type: 'troops_delta', params: { amount: 5, unit: 'garrison', where: 'Syracusae is raised to 5 heavy, 2 light, 2 archers' } },
        ],
        preview: '"The greatest city in Sicily is ours, and its walls are ours to hold."',
        effect: () => {
          const S = _opState(); if (S) S.hieroDone = true;
          // Clientage was the trap: a client is a separate faction, so Rome could
          // not garrison the city and Carthage took it for free (playtest).
          // Annexation makes it a real Roman tile the player can defend — framed
          // as Hiero binding his city to Rome, not a sack, so none of the
          // conquest penalties apply. docs/features/Implemented/syracuse-client-trap.md.
          const syr = _opRegion('syracusae');
          if (typeof diploReleaseSubject === 'function' &&
              G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects['polis_syracuse']) {
            delete G.diplomacy.subjects['polis_syracuse'];   // no ghost entry left behind
          }
          if (syr) {
            if (typeof actions !== 'undefined' && actions.captureRegion) {
              actions.captureRegion('syracusae', II.utils.playerKey());
            } else {
              syr.owner = II.utils.playerKey();
            }
            // A friendly accession, not a conquest: no pacification window, no
            // occupation token, no settlement prompt — and a garrison that holds.
            syr.resistance = 0;
            delete syr._settlementPending;
            syr.troops   = Math.max(syr.troops   || 0, 5);
            syr.lightInf = Math.max(syr.lightInf || 0, 2);
            syr.archers  = Math.max(syr.archers  || 0, 2);
            if (typeof markMarkersDirty === 'function') markMarkersDirty();
            if (typeof II !== 'undefined' && II.fog && II.fog.reveal) II.fog.reveal('syracusae');
          }
          // Rome now holds the greatest city in Sicily. Carthage does not sit out
          // the rest of the appeal timer for that. The timer existed to give the
          // Mamertine choice room to breathe; once Syracusae has changed hands
          // that room is spent, and the quiet turn between the accession and the
          // declaration read as a dead beat.
          if (S) S.declareNow = true;
          _opLog('Hiero binds Syracusae to Rome — the greatest city in Sicily is ours, and its walls are ours to hold.', 'go');
        } },
      { label: 'Take his friendship, demand nothing', type: 'good',
        effects: [
          { type: 'gold_flat', params: { amount: 250, where: 'Syracusan grain and silver reach the legions' } },
          { type: 'unrest_delta', params: { amount: -8 } },
          { type: 'stat', params: { group: 'Abroad', glyph: 'urbs', name: 'Syracuse', value: 'stays free' } },
        ],
        preview: '"Hiero keeps his city, and Rome keeps a friend."',
        effect: () => {
          const S = _opState(); if (S) S.hieroDone = true;
          // Minors carry no bilateral opinion record, so goodwill has to be paid
          // in something real — historically Hiero supplied Rome's armies with
          // grain for decades. Gold + relief is that, mechanically.
          if (typeof actions !== 'undefined') {
            if (actions.gainGold) actions.gainGold(250, 'hiero_friendship');
            if (actions.reduceUnrest) actions.reduceUnrest(8, 'hiero_friendship');
          }
          _opLog('Rome takes Hiero\'s hand and asks no tribute — Syracusan grain and silver reach the legions (+250 Au).', 'go');
        } },
      { label: 'Refuse — Syracuse will kneel or burn', type: 'bad',
        effects: [
          { type: 'stat', params: { group: 'Abroad', glyph: 'urbs', name: 'Syracuse', value: 'stays wary', tone: 'bad', where: 'It may yet seek Punic protection' } },
        ],
        preview: '"Syracuse looks to its walls."',
        effect: () => {
          const S = _opState(); if (S) { S.hieroDone = true; S.truceUntilWar = false; }
          _opLog('Rome spurns Hiero\'s envoys. Syracuse looks to its walls.', 'wa');
        } },
    ],
  };
}

/** Carthage's declaration (_opCarthageDeclares), on either path: Rome answered Messana, or turned it away. */
function _opWarEvent() {
  return {
    title: 'Carthage Declares War', latin: 'Bellum Punicum', type: 'bad',
    eyebrow: _OP_EYEBROW, art: 'punic_war', fid: 'carthage', accent: _opAccent(), sound: 'diploWar',
    body: 'In Carthage the elders have voted for war. The host marches out under the sign of Tanit, its elephants with it, and the fleet puts to sea to hold the strait: without Carthage\'s leave, its admiral boasts, Rome shall not so much as wash its hands in the sea. The old treaties are torn. It is war.',
    link: { label: 'Carthage ›', go: () => { if (typeof openDiplomacy === 'function') openDiplomacy('carthage'); } },
  };
}

/** The cards waiting to be shown, in order (an old save's single pendingEvent first). */
function _opPending(S) {
  if (!Array.isArray(S.pendingEvents)) S.pendingEvents = [];
  if (S.pendingEvent) { S.pendingEvents.unshift(S.pendingEvent); S.pendingEvent = null; }
  return S.pendingEvents;
}

/**
 * QUEUE a scripted event rather than showing it inline.
 *
 * openingTick() runs mid-pipeline (before rollForEvent, long before the AI
 * replay). Showing a popup there is useless: rollForEvent can replace it, and
 * the AI-replay overlay then covers the screen entirely — the player never sees
 * it. openingShowPending() below is called from _afterAiTurnSequence, the slot
 * where the chronicle / diplomacy events / senate already appear.
 */
function _opFire(kind) {
  const S = _opState();
  if (!S) return false;
  _opPending(S).push(kind);              // 'appeal' | 'hiero' | 'war' — the war and Hiero can come on one turn
  return true;
}

/** armyAttack() and armyBesiege() call this BEFORE a Roman attack or siege resolves, and the
 *  client button before Rome asks Syracuse to swear to it (a client made first only to
 *  hear Hiero offer terms after).
 *
 *  Marching on Syracusae is the likeliest way to lose the whole arc: Syracuse
 *  holds exactly ONE region, so taking it flips syracuseAlive false and Hiero
 *  never speaks — and the mission tree actively points the player at Sicilia.
 *  Historically Hiero sued for terms BECAUSE Rome came at him, so the approach
 *  should summon him, not delete him.
 *
 *  Interrupts once, never blocks: refusing his terms sets hieroDone, so the next
 *  attack goes straight through. Returns true when the attack should be held. */
function openingInterceptAttack(targetRegionId) {
  const S = _opState();
  if (!S || S.hieroDone) return false;
  // the town (an attack, a siege) or its people (the client button, diplomacy-ui-clients.js)
  if (String(targetRegionId) !== 'syracusae' && targetRegionId !== 'polis_syracuse') return false;
  // On the declined path Syracuse is already in Carthage's orbit — no terms to seek.
  if (S.appealChoice !== 'intervene') return false;
  // ignoreStrait: an army about to storm the city is, definitionally, at the strait.
  _opTryHiero(true);
  // _opTryHiero also returns true when its guards END the arc without firing
  // (Syracuse gone, or Carthage's client). Only hold the attack if an event is
  // genuinely queued, or we would silently swallow the player's move.
  if (_opPending(S).indexOf('hiero') < 0) return false;
  _opLog('Envoys from Syracuse reach you before you move on the city — Hiero would speak first.', 'ev');
  if (typeof openingShowPending === 'function') openingShowPending();
  return true;
}
window.openingInterceptAttack = openingInterceptAttack;

// The opening's cards are open choices (decisions.js): each a record in the save until it is answered, so a save made
// while one is up, or before it shows, brings it back (bug list C37). One whose moment has passed lapses: the appeal
// once answered, Hiero's terms once Syracusae is no longer his to give.
II.decisions.define('opening_appeal', { build: () => { const S = _opState(); return S && !S.appealChoice ? _opAppealEvent() : null; } });
II.decisions.define('opening_hiero', {
  build: () => { const syr = _opRegion('syracusae'); return _opState() && syr && syr.owner === 'polis_syracuse' ? _opHieroEvent() : null; },
  lapse: () => 'Syracusae fell before Hiero\'s envoys could speak.',
});
II.decisions.define('opening_war', { prio: 5, build: () => (_opState() ? _opWarEvent() : null) });

/** Called after the AI replay finishes — this is where the player actually sees it — and after a load. */
function openingShowPending() {
  const S = _opState();
  if (!S || !_opPending(S).length || !II.decisions) return false;
  S.pendingEvents.splice(0).forEach(k => II.decisions.open('opening_' + k));   // one up, the rest queued behind it
  return true;
}

// ── The per-turn driver ──────────────────────────────────────────────────────

/**
 * Called from the end-turn pipeline. Inert unless a Rome campaign seeded
 * G.opening. Each stage fires at most once.
 */
function openingTick() {
  const S = _opState();
  if (!S) return;
  const turn = (G && G.turn) || 1;

  // The war may start by the player's own hand (or an organic AI declaration) —
  // the script yields to whatever actually happened.
  if (S.stage !== 'warStarted' && S.stage !== 'resolved' && _opAtWarWithCarthage()) {
    S.stage = 'warStarted';
    S.warTurn = S.warTurn || turn;
    S.truceUntilWar = false;
  }

  if (S.stage === 'prologue') {
    // Watch for Ariminum — the mission tree's own first objective.
    const ariminum = _opRegion('ariminum');
    if (!S.ariminumTurn && ariminum && ariminum.owner === II.utils.playerKey()) S.ariminumTurn = turn;
    // Fire on the SAME end-turn Ariminum falls: take it on turn 1 and the envoys
    // are waiting when turn 2 opens. The old "wait one more turn" gap read as a
    // lull, and a lull invites the player to keep marching north instead of
    // turning to the Punic war — which is the whole point of this act.
    const readyByMission  = !!S.ariminumTurn;
    const readyByFallback = turn >= OPENING_CONSTANTS.appealFallbackTurn;
    if (readyByMission || readyByFallback) {
      if (_opFire('appeal')) S.stage = 'appealed';
    }
    return;
  }

  if (S.stage === 'appealed') {
    if (!S.appealChoice) return;                       // popup still open
    const wait = (S.appealChoice === 'intervene')
      ? OPENING_CONSTANTS.declareAfterAccept
      : OPENING_CONSTANTS.declareAfterDecline;
    // declareNow: Syracusae has just gone Roman by Hiero's own hand — the rest of
    // the wait is dropped so the declaration lands on THIS tick instead of leaving
    // an empty turn between the accession and the war.
    if (S.declareNow || turn >= (S.appealTurn || turn) + wait) {
      if (_opCarthageDeclares()) {
        S.stage = 'warStarted';
        S.warTurn = turn;
        S.truceUntilWar = false;
        // On the declined path Carthage has already drawn Syracuse into its orbit.
        if (S.appealChoice === 'decline' && typeof diploMakeClient === 'function' &&
            !(G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects['polis_syracuse'])) {
          diploMakeClient('polis_syracuse', 'carthage');
        }
      }
    }
    // Hiero can move BEFORE the declaration. The consular army is at Rhegion from
    // the moment the appeal is answered, so the trigger is already satisfied and
    // the two-turn wait is pure exposure — see _opTryHiero.
    if (S.appealChoice === 'intervene') _opTryHiero(false);
    // NO early return: fall through so Hiero can seek terms on the SAME turn the
    // war begins. Waiting a turn let Carthage take Syracusae first, which killed
    // the arc before it could fire (playtest).
    if (S.stage !== 'warStarted') return;
  }

  if (S.stage === 'warStarted') {
    // Any path that ends the arc marks it done, so the Carthage↔Syracuse block
    // above lifts — otherwise a concluded arc would freeze that pairing forever.
    if (S.hieroDone || S.appealChoice === 'decline') { S.stage = 'resolved'; S.hieroDone = true; return; }
    // Hiero moved when Roman soldiers actually reached Sicily (263 BCE), not on a
    // timer — the long war-age fallback only stops the arc becoming dead content.
    const warAge = turn - (S.warTurn || turn);
    // Guards (already our client? still alive?) live in _opTryHiero, shared with
    // the pre-declaration path above. Force at the strait is the real trigger; the
    // war-age fallback only stops the arc becoming dead content when the player
    // fights purely at sea.
    if (_opTryHiero(warAge >= OPENING_CONSTANTS.hieroWarAgeFallback)) S.stage = 'resolved';
  }
}

if (typeof window !== 'undefined') {
  window.openingSeedCampaign      = openingSeedCampaign;
  window.openingTick              = openingTick;
  window.openingSyracuseStandsDown = openingSyracuseStandsDown;
  window.openingBlocksAttack       = openingBlocksAttack;
  window.openingShowPending        = openingShowPending;
}

II.opening = Object.assign(II.opening || {}, {
  seed:            openingSeedCampaign,
  tick:            openingTick,
  syracuseQuiet:   openingSyracuseStandsDown,
  holdsSyracuse:   openingHoldsSyracuse,
  intercept:       openingInterceptAttack,
  blocksAttack:    openingBlocksAttack,
  showPending:     openingShowPending,
});
