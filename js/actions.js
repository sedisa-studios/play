// ── 7. PLAYER ACTIONS ─────────────────────────────────────────────────────────







{
  const _strategyBtn = document.getElementById('btn-strategy');
  if (_strategyBtn) {
    _strategyBtn.addEventListener('click', () => {
      // No argument: openFactionsModal picks Overview when the hub is present.
      if (typeof openFactionsModal === 'function') openFactionsModal();
    });
  }
  const _factionsClose = document.getElementById('factions-modal-close');
  if (_factionsClose) {
    _factionsClose.addEventListener('click', () => {
      if (typeof closeFactionsModal === 'function') closeFactionsModal();
    });
  }
  const _tabOverview = document.getElementById('factions-tab-overview');
  if (_tabOverview) {
    _tabOverview.addEventListener('click', () => {
      if (typeof setFactionsModalTab === 'function') setFactionsModalTab('overview');
    });
  }
  const _tabMilitary = document.getElementById('factions-tab-military');
  if (_tabMilitary) {
    _tabMilitary.addEventListener('click', () => {
      if (typeof setFactionsModalTab === 'function') setFactionsModalTab('military');
    });
  }
  const _tabDoctrine = document.getElementById('factions-tab-doctrine');
  if (_tabDoctrine) {
    _tabDoctrine.addEventListener('click', () => {
      if (typeof setFactionsModalTab === 'function') setFactionsModalTab('doctrine');
    });
  }
  const _tabDiplo = document.getElementById('factions-tab-diplomacy');
  if (_tabDiplo) {
    _tabDiplo.addEventListener('click', () => {
      if (typeof setFactionsModalTab === 'function') setFactionsModalTab('diplomacy');
    });
  }
  const _factionsModal = document.getElementById('factions-modal');
  if (_factionsModal) {
    _factionsModal.addEventListener('click', (ev) => {
      if (ev.target === _factionsModal && typeof closeFactionsModal === 'function') closeFactionsModal();
    });
  }
}

/** Send garrison troops from your city `regionId` (the selected one by default) to a
 *  neighbouring city of yours: those it can send to light on the map as an army's march
 *  does (army-orders.js); a click on one opens the transfer, which asks how many. */
function reinforceFromCity(regionId) {
  const region = R(regionId || G.selected);
  if (!region || region.owner !== II.utils.playerKey() || II.modals.garrisonSpare(region) < 1) return;
  const friendlyNeighbors = adj(region.id).map(R).filter(r => r && r.owner === II.utils.playerKey());
  if (!friendlyNeighbors.length) return;
  const kinds = {}, routes = [];
  friendlyNeighbors.forEach(t => { kinds[t.id] = 'march'; routes.push([region.id, t.id, 'march']); });
  II.armyOrders.focus({ kinds, routes, pick: toId => openCityReinforce(region.id, toId) });
}
II.province = Object.assign(II.province || {}, { reinforce: reinforceFromCity });

// btn-spy removed — espionage now in sidebar Intel section


// ── DIPLOMACY ─────────────────────────────────────────────────────────────────

// (diplomacy moved into factions sidebar)

// Opens (or closes) a floating diplomacy panel listing all AI factions with action buttons
// showDiplomacy removed — diplomacy is now in the factions sidebar

// Handles a diplomacy button click (called from injected HTML above).
// Phase 6: every action routes through the G.diplomacy state machine +
// transparent opinion modifiers (diplomacy-rework §4/§8). G.aiRel/G.aiPacts
// stay correct as derived shadows (rebuilt by the diplomacy helpers).
/** A treaty says what it does before it is signed, its effect on your council with it. True once confirmed. */
let _treatySigned = false;
function _treatyConfirm(factionId, action, title, text, deed) {
  if (_treatySigned) return true;
  II.dialog.confirm({ title, text, rows: politics.deedRows ? politics.deedRows(deed) : [], yes: 'Sign', no: 'Not now' }, () => {
    _treatySigned = true;
    try { doDiplomacyAction(factionId, action); } finally { _treatySigned = false; }   // (a throw left it set: W9)
    if (typeof updateFactionList === 'function') updateFactionList();
  });
  return false;
}

window.doDiplomacyAction = function (factionId, action, target) {
  const name = (FACTION_DATA[factionId] || {}).name || factionId;
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  const f = (G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions[factionId] : null;
  if (!f) { II.topbar.hint('No diplomatic record for ' + name + '.'); return false; }
  const opinion = (typeof f.opinion === 'number') ? f.opinion : 0;
  const turn = G.turn || 1;
  const refuse = (msg) => { II.topbar.hint(msg); II.audio.play('diploRefused'); return false; };

  if (!f.contact && action !== 'declare_war') {
    return refuse('You have not made contact with ' + name + ' yet.');
  }

  switch (action) {
    case 'tribute': {
      if (G.gold < 80) return refuse('Need 80 Au for tribute.');
      if (II.diplomacy.tributeCooldown(factionId).blocked) return refuse(name + ' has your tribute already.');
      actions.payPower(factionId, 80, 'tribute');
      f.lastTributeTurn = turn;
      addOpinionModifier(factionId, { id: 'tribute_paid', label: 'We paid tribute',
        value: 20, decayPerTurn: 1, expiresTurn: turn + 20 });
      log('Tribute sent to ' + name + '. (+20 opinion)', 'go', 'diplomacy');
      break;
    }
    case 'nap': {
      const pay = II.diplomacy.canSpendInfluence('nap');      // Influence, not gold (diplomacy-v3.md §11.1)
      if (!pay.ok) return refuse(pay.why + ' for a non-aggression pact.');
      if (opinion <= -20) return refuse(name + ' will not sign a NAP (opinion too low).');
      if (f.state === 'war') return refuse('End the war before pacting with ' + name + '.');
      if (!_treatyConfirm(factionId, action, 'A pact with ' + name + '?', pay.cost + ' ' + II.diplomacy.influenceWord() + '. Neither of you may attack for 6 turns.', 'pactSigned')) return true;
      actions.spendInfluence(pay.cost, 'nap');
      diploSetPact(factionId, 'nap', 6, 'active_nap', 'Non-aggression pact', 8);
      II.audio.play('diploAccepted');
      log('Non-Aggression Pact signed with ' + name + ' · 6 turns.', 'go', 'diplomacy');
      break;
    }
    case 'trade': {
      if (opinion <= 10) return refuse(name + ' will not trade (opinion too low).');
      if (['peace', 'cold_war', 'nap'].indexOf(f.state) < 0) return refuse('You cannot open a trade with ' + name + ' now.');
      const gain = II.diplomacy.tradeIncome(factionId);
      if (!_treatyConfirm(factionId, action, 'Trade with ' + name + '?', '+' + gain + ' Au a turn to you, and as much to them, until war or until one of you ends it.', 'tradeSigned')) return true;
      II.diplomacy.signTrade(factionId);
      II.audio.play('diploAccepted');
      log('Trade with ' + name + ': +' + gain + ' Au a turn.', 'go', 'diplomacy');
      break;
    }
    case 'bond': {
      const can = II.diplomacy.canBond(factionId), words = II.flavour.t('bond');
      if (!can.ok) return refuse(can.why + '.');
      if (!_treatyConfirm(factionId, action, words.verb + ' with ' + name + '?', can.cost + ' ' + II.diplomacy.influenceWord()
        + '. They think better of you for long; war on them while it stands costs you more and marks you an oathbreaker.', 'pactSigned')) return true;
      II.diplomacy.makeBond(factionId);
      II.audio.play('diploAccepted');
      break;
    }
    case 'share_maps': {
      const can = II.diplomacy.canShareMaps(factionId);
      if (!can.ok) return refuse(can.why + '.');
      II.diplomacy.shareMaps(factionId);
      break;
    }
    case 'end_trade': {
      if (!f.trade) return refuse('You do not trade with ' + name + '.');
      II.dialog.confirm({ title: 'End your trade with ' + name + '?', text: '−' + II.diplomacy.tradeIncome(factionId) + ' Au a turn. Their opinion of you falls by 10, fading.', yes: 'End it', no: 'Keep it', danger: true }, () => {
        II.diplomacy.endTrade(factionId);
        log(II.flavour.playerName() + ' ends its trade with ' + name + '.', 'wa', 'diplomacy');
        refresh();
      });
      return true;
    }
    case 'alliance': {
      const pay = II.diplomacy.canSpendInfluence('alliance');
      if (!pay.ok) return refuse(pay.why + ' for an alliance.');
      if (opinion <= 60) return refuse(name + ' will not ally (opinion must exceed 60).');
      if (f.state === 'war') return refuse('End the war before allying with ' + name + '.');
      if (!_treatyConfirm(factionId, action, 'An alliance with ' + name + '?', pay.cost + ' ' + II.diplomacy.influenceWord() + '. Each of you is called to the other’s wars.', 'pactSigned')) return true;
      actions.spendInfluence(pay.cost, 'alliance');
      diploSetPact(factionId, 'alliance', 999, 'active_alliance', 'Alliance', 30);
      II.audio.play('diploAccepted');
      log('Military Alliance forged with ' + name + '!', 'go', 'diplomacy');
      break;
    }
    case 'declare_war': {
      if (!f.contact) return refuse('You have not made contact with ' + name + '.');
      if (f.state === 'war') return refuse('Already at war with ' + name + '.');
      if (f.state === 'truce' || f.state === 'nap' || f.state === 'alliance') {   // a trade ends with the declaration
        return refuse('A standing agreement with ' + name + ' must be broken first.');
      }
      // The declaration on the pop-up (diplomacy-cards.js, events-v2.md §8.13): each goal you may pick an answer
      // carrying its price; Cancel.
      II.diplomacyCards.declare(factionId, diploWarGoalsFor(factionId), function (chosen) {
        // The one door (diplomacy.js): the goal's price, the war, its line, the intervention roll, the scene.
        if (!II.diplomacy.declareWar(factionId, chosen.noCb ? 'no_cb' : chosen.id, chosen.cbId || null, chosen.label)) {
          II.topbar.hint('War cannot be declared on ' + name + ' now.');
          return;
        }
        if (typeof renderDiplomacyDetailPanel === 'function') renderDiplomacyDetailPanel();
        if (typeof updateFactionList === 'function') updateFactionList();
      });
      return true;
    }
    case 'negotiate_peace': {
      // diplomacy-subjugation: replaces the blind sue_for_peace RNG roll. This
      // action only toggles the terms picker in the detail panel; the terms
      // themselves resolve deterministically through diploOfferPeaceTerms
      // (war score vs term cost) — one engine for player, AI and ultimatums.
      if (f.state !== 'war') return refuse('You are not at war with ' + name + '.');
      window._diploPeaceOpen = (window._diploPeaceOpen === factionId) ? null : factionId;
      if (typeof renderDiplomacyDetailPanel === 'function') renderDiplomacyDetailPanel();
      return true;
    }
    case 'request_passage': {
      // §5: goodwill, not a bribe — the deterministic chance shown in the
      // tooltip is exactly what diploRequestPassage rolls.
      const res = (typeof diploRequestPassage === 'function')
        ? diploRequestPassage(factionId) : { ok: false, why: 'Unavailable' };
      if (!res.ok) return refuse(res.why || 'They will not hear it.');
      break;
    }
    case 'demand_tribute': {
      const cool = (typeof diploTributeDemandCooldown === 'function')
        ? diploTributeDemandCooldown(factionId) : { blocked: false, turnsLeft: 0 };
      if (cool.blocked) {
        return refuse(name + ' already paid tribute (' + cool.turnsLeft + 't left).');
      }
      const romeStr = (typeof _diploStr === 'function') ? _diploStr(II.utils.playerKey()) : 0;
      const facStr = (typeof _diploStr === 'function') ? _diploStr(factionId) : 1;
      if (!(romeStr > facStr * 2 && opinion < 0)) return refuse(name + ' scorns the demand.');
      // Out of their treasury, not out of the air (bug list C15): what they have, at most; nothing to pay, no demand.
      const pay = II.diplomacy.tributeDemandSum(factionId);
      if (pay < 1) return refuse(name + '’s treasury is empty.');
      const cd = (typeof DIPLOMACY_CONSTANTS !== 'undefined'
        && DIPLOMACY_CONSTANTS.demandTributeCooldown) || 12;
      f.lastTributeDemandTurn = turn;
      actions.gainGold(pay, 'tribute_demand');
      if (G.aiGold && typeof G.aiGold[factionId] === 'number') G.aiGold[factionId] = Math.max(0, G.aiGold[factionId] - pay);
      addOpinionModifier(factionId, { id: 'tribute_demanded_paid', label: 'We were forced to pay tribute',
        value: -15, decayPerTurn: 1, expiresTurn: turn + cd });
      log(name + ' yields ' + pay + ' Au to ' + II.flavour.playerName() + '’s demand.', 'go', 'diplomacy');
      break;
    }
    case 'call_to_arms': {
      // §3, Allies: the chance shown on the verb is the one rolled; refused, the alliance stands.
      const res = II.diplomacy.callToArms(factionId);
      if (!res.ok) return refuse(res.why || 'They will not hear it.');
      break;
    }
    case 'strike': {
      // Gold for them to strike your enemy (diplomacy-v3.md §12.8): its card, each enemy (or `target` alone) at the
      // chance rolled; paid only if they agree.
      const can = II.diplomacy.canStrike(factionId);
      if (!can.ok) return refuse(can.why + '.');
      const targets = II.diplomacy.strikeTargets(factionId).filter(o => !target || o.target === target);
      if (!targets.length) return refuse(name + ' cannot reach that enemy.');
      II.diplomacyCards.strike(factionId, targets, can.cost, t => {
        const res = II.diplomacy.payToStrike(factionId, t);
        if (!res.ok) { refuse(res.why + '.'); return; }
        II.audio.play(res.joined ? 'diploAccepted' : 'diploRefused');
        if (typeof rebuildLegacyAiRelFromDiplomacy === 'function') rebuildLegacyAiRelFromDiplomacy();
        refresh();
      });
      return true;
    }
    case 'break_alliance': {
      if (f.state !== 'alliance') return refuse('You are not allied with ' + name + '.');
      II.dialog.confirm({ title: 'Break your alliance with ' + name + '?', text: 'Their opinion of you falls by 30, fading.', rows: politics.deedRows ? politics.deedRows('declareNoClaim') : [], yes: 'Break it', no: 'Keep it', danger: true }, () => {
        diploBreakAlliance(factionId);
        if (politics.onDeed) politics.onDeed('declareNoClaim', 'The broken alliance with ' + name);
        log(II.flavour.playerName() + ' breaks its alliance with ' + name + '.', 'ba', 'diplomacy');
        refresh();
      });
      return true;
    }
    default:
      return refuse('Unknown diplomatic action.');
  }

  if (typeof rebuildLegacyAiRelFromDiplomacy === 'function') rebuildLegacyAiRelFromDiplomacy();
  refresh();
  return true;
};

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
// actions.js attaches everything to window.actions; II.actions is an alias so
// new code can use either path. Use window.actions for compatibility with the
// many existing call sites.
II.actions = window.actions;
