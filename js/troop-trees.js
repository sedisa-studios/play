// ── TROOP TREES ──────────────────────────────────────────────────────────────
//
// Per-faction unit tier progression (T1 -> T2 -> T3). Tiers unlock from
// cumulative faction battle wins; current tier drives recruit cost, AI
// recruitment bias, and battle stats.
//
// Sections:
//   1. Progress state + metrics    — _defaultTroopProgressForFaction,
//                                    ensureTroopProgressState,
//                                    _troopMetricsForFaction, _tierFromMetrics
//   2. Unlock plumbing             — showTroopTierUnlockPopup,
//                                    populateBattleResultTroopTierSection,
//                                    updateTroopTreeUnlocks,
//                                    recordFactionTroopBattleWin
//   3. Faction stat lookups        — getFactionUnitStats / RecruitCostMultiplier
//                                    / CombatPowerMultiplier / AIRecruitBias
//   4. Recruitment helpers         — getTroopTreeProgressLines,
//                                    getRomeReinforceUiModel,
//                                    _pickRecruitPrimaryTier
//   5. Summary + lore render       — renderTroopTreeSummaryForFaction,
//                                    troopNodeLore
//   6. Troop trees                 — openTroopTreeModal (→ Strategy · Doctrine)
//
// External callers (runtime only):
//   ai.js, endturn.js          > recordFactionTroopBattleWin, updateTroopTreeUnlocks
//   army-bar.js, actions.js    > getTroopTree*, renderTroopTreeSummaryForFaction
//   battle.js                  > COMBAT_CONSTANTS, getUnitStats (data.js)
//   generals.js                > getFactionUnitStats (sometimes via metrics)
//
// Dependencies (resolved at runtime):
//   data.js  : TROOP_TREES, TROOP_TREE_FACTIONS, TROOP_TREE_CLASS_ORDER,
//              TROOP_TREE_CLASS_LABELS, TROOP_TREE_LORE, TROOP_TREE_DEFAULT_UNLOCKS,
//              FACTION_DATA, getTroopTree, factionUnits
//   utils.js : playerCampaignFactionId, fac
//   state.js : G
//   modals.js : setFactionsModalTab (called via typeof check)
// ─────────────────────────────────────────────────────────────────────────────

// ── 1-4. Logic, metrics, lookups, recruitment helpers ───────────────────────
function _defaultTroopProgressForFaction() {
  return { heavy: 1, light: 1, cav: 1, arc: 1, battleWins: 0, lastGeneralLevel: 1, lastGeneralBattles: 0 };
}

function ensureTroopProgressState() {
  if (!G.troopProgress || typeof G.troopProgress !== 'object') G.troopProgress = {};
  TROOP_TREE_FACTIONS.forEach(fid => {
    const cur = G.troopProgress[fid];
    if (!cur || typeof cur !== 'object') G.troopProgress[fid] = _defaultTroopProgressForFaction();
    const p = G.troopProgress[fid];
    TROOP_TREE_CLASS_ORDER.forEach(cls => {
      const tier = Number(p[cls] || 1);
      p[cls] = Math.max(1, Math.min(3, tier));
    });
    p.battleWins = Math.max(0, Number(p.battleWins || 0));
    p.lastGeneralLevel = Math.max(1, Number(p.lastGeneralLevel || 1));
    p.lastGeneralBattles = Math.max(0, Number(p.lastGeneralBattles || 0));
  });
}
window.ensureTroopProgressState = ensureTroopProgressState;

function _troopMetricsForFaction(fid, genHint) {
  const progress = (G.troopProgress && G.troopProgress[fid]) || _defaultTroopProgressForFaction();
  const m = { level: progress.lastGeneralLevel || 1, battles: progress.lastGeneralBattles || 0 };
  // An admiral's rank opens no tier of the land's (bug list C7): his, the player's as the AI's, never counted.
  const _land = g => g && !(typeof isAdmiral === 'function' && isAdmiral(g));
  if (genHint && typeof genHint === 'object' && _land(genHint)) {
    m.level = Math.max(m.level, Number(genHint.level || 1));
    m.battles = Math.max(m.battles, Number(genHint.battles || 0));
  }
  // A faction's unlocks read its OWN generals — G.generals holds every faction's, which once
  // inflated Rome's progress (playtest BUG2 root): an AI power's land generals carry its key, the
  // player's carry none. The AI's used to be read only from a general passed in with a win, and none
  // ever was: no AI power unlocked a tier.
  const _own = Object.values(G.generals || {}).filter(g => g && g.faction === fid && _land(g));
  const _pg = fid === playerCampaignFactionId()
    ? ((typeof playerGenerals === 'function') ? playerGenerals() : Object.values(G.generals || {}).filter(g => g && !g.faction)).filter(_land).concat(_own)
    : _own;
  _pg.forEach(gen => {
    m.level = Math.max(m.level, Number(gen.level || 1));
    m.battles = Math.max(m.battles, Number(gen.battles || 0));
  });
  m.battles = Math.max(m.battles, Number(progress.battleWins || 0));
  return m;
}

function _tierFromMetrics(treeLine, metrics) {
  let tier = 1;
  treeLine.forEach(node => {
    if ((metrics.level || 1) >= node.unlock.level && (metrics.battles || 0) >= node.unlock.battles) tier = node.tier;
  });
  return tier;
}

function _troopUnlockText(node) {
  return 'Req: General L' + node.unlock.level + ' and ' + node.unlock.battles + ' battles';
}

/** A Notice for new unit tiers the player's doctrine unlocks: the dialog shell (II.dialog,
 *  dialogs.css) in the doctrine's olive (the battle result card's --brc-tier tokens), one
 *  row per unlock with the dock's card for that class dressed at its new tier. */
function showTroopTierUnlockPopup(unlockedArr) {
  if (!Array.isArray(unlockedArr) || !unlockedArr.length || !II.dialog) return;
  const prev = document.getElementById('troop-tier-unlock-overlay');
  if (prev) prev.remove();
  const D = II.dialog, NUM = ['I', 'II', 'III', 'IV', 'V'];
  const rows = unlockedArr.map(u => {
    const clsLabel = TROOP_TREE_CLASS_LABELS[u.classId] || u.classId;
    const nm = u.node && u.node.name ? u.node.name : clsLabel;
    const hp = u.node && u.node.hp != null ? ' · HP ' + u.node.hp : '';
    return '<div class="doctrine-notice__row">' + D.unitHtml(u.classId, NUM[u.tier - 1] || u.tier, u.tier)
      + '<div><div class="doctrine-notice__name">' + escapeHtml(nm) + '</div>'
      + '<div class="doctrine-notice__sub">Tier ' + u.tier + ' ' + escapeHtml(clsLabel) + hp + '</div></div></div>';
  }).join('');

  const overlay = document.createElement('div');
  overlay.id = 'troop-tier-unlock-overlay';
  overlay.className = 'ii-modal ii-modal--dialog ii-modal--above';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = '<div class="ii-modal__card ii-modal__card--dialog ii-modal__card--notice doctrine-notice">'
    + '<div class="ii-modal__head"><span class="ii-modal__title">' + D.ico('cohors', 'ii-modal__glyph')
    + (unlockedArr.length > 1 ? 'New unit tiers' : 'New unit tier') + '</span></div>'
    + '<p class="ii-modal__lede">Your doctrine has deepened — higher ranks are available to recruit and drill.</p>'
    + '<div class="ii-modal__body"><div class="doctrine-notice__list">' + rows + '</div></div>'
    + '<p class="doctrine-notice__hint">Open an army on the map and use Reinforce / recruit buttons to field these troops.</p>'
    + '<div class="ii-modal__actions"><button type="button" class="btn ii-modal__btn ii-modal__btn--go" data-dialog-close>Continue</button></div>'
    + '</div>';
  document.body.appendChild(overlay);
  D.open(overlay, { label: 'New unit tier', priority: II.nav ? II.nav.NAV_PRI.EVENT : undefined, onClose: () => overlay.remove() });
}
window.showTroopTierUnlockPopup = showTroopTierUnlockPopup;

/** Fills #brc-tier-wrap on the battle result card; clears buffer. No-op if empty. */
function populateBattleResultTroopTierSection() {
  const wrap = document.getElementById('brc-tier-wrap');
  if (!wrap) return;
  const buf = window._battleTierUnlockBuffer;
  if (!Array.isArray(buf) || !buf.length) {
    wrap.hidden = true;
    return;
  }
  const titleEl = document.getElementById('brc-tier-title');
  const subEl = document.getElementById('brc-tier-sub');
  const linesEl = document.getElementById('brc-tier-lines');
  const hintEl = document.getElementById('brc-tier-hint');
  if (titleEl) {
    titleEl.textContent = buf.length > 1 ? 'New unit tiers' : 'New unit tier';
  }
  if (subEl) {
    subEl.textContent = 'Your doctrine has deepened — higher ranks are available to recruit and drill.';
  }
  if (linesEl) {
    linesEl.innerHTML = '';
    buf.forEach(u => {
      const row = document.createElement('div');
      const clsLabel = TROOP_TREE_CLASS_LABELS[u.classId] || u.classId;
      const nm = u.node && u.node.name ? u.node.name : '';
      const hp = u.node && u.node.hp != null ? ' — HP ' + u.node.hp : '';
      row.textContent = 'Tier ' + u.tier + ' ' + clsLabel + ': ' + nm + hp;
      linesEl.appendChild(row);
    });
  }
  if (hintEl) {
    hintEl.textContent = 'Open an army on the map and use Reinforce / recruit buttons to field these troops.';
  }
  wrap.hidden = false;
  window._battleTierUnlockBuffer = [];
}
window.populateBattleResultTroopTierSection = populateBattleResultTroopTierSection;

function updateTroopTreeUnlocks(fid, genHint, opts) {
  ensureTroopProgressState();
  if (!TROOP_TREE_FACTIONS.includes(fid)) return [];
  const progress = G.troopProgress[fid];
  const metrics = _troopMetricsForFaction(fid, genHint);
  progress.lastGeneralLevel = Math.max(progress.lastGeneralLevel || 1, metrics.level || 1);
  progress.lastGeneralBattles = Math.max(progress.lastGeneralBattles || 0, metrics.battles || 0);
  const tree = getTroopTree(fid);
  const unlocked = [];
  TROOP_TREE_CLASS_ORDER.forEach(cls => {
    const nextTier = _tierFromMetrics(tree[cls], metrics);
    const curTier = Number(progress[cls] || 1);
    if (nextTier > curTier) {
      progress[cls] = nextTier;
      unlocked.push({ classId: cls, tier: nextTier, node: tree[cls][nextTier - 1] });
    }
  });
  const shouldLog = !opts || opts.log !== false;
  const suppressPopup = opts && opts.popup === false;
  if (shouldLog) {
    unlocked.forEach(u => {
      const factionName = fac(fid).name || fid;
      log(factionName + ' unlocks Tier ' + u.tier + ' ' + TROOP_TREE_CLASS_LABELS[u.classId] + ': ' + u.node.name + '.', fid === playerCampaignFactionId() ? 'ev' : 'go');
    });
  }
  if (unlocked.length && fid === playerCampaignFactionId() && !suppressPopup) {
    try {
      if (window._accumulateBattleTierUnlocks) {
        if (!window._battleTierUnlockBuffer) window._battleTierUnlockBuffer = [];
        unlocked.forEach(u => window._battleTierUnlockBuffer.push(u));
      } else {
        showTroopTierUnlockPopup(unlocked);
      }
    } catch (e) { /* ignore */ }
  }
  return unlocked;
}
window.updateTroopTreeUnlocks = updateTroopTreeUnlocks;

function recordFactionTroopBattleWin(fid, wins) {
  ensureTroopProgressState();
  if (!TROOP_TREE_FACTIONS.includes(fid)) return;
  const progress = G.troopProgress[fid];
  progress.battleWins = Math.max(0, Number(progress.battleWins || 0) + Math.max(1, Number(wins || 1)));
  updateTroopTreeUnlocks(fid, null, { log: false });
}
window.recordFactionTroopBattleWin = recordFactionTroopBattleWin;

function getFactionUnitStats(fid, cls) {
  const tree = getTroopTree(fid);
  const progress = (G.troopProgress && G.troopProgress[fid]) || _defaultTroopProgressForFaction();
  const activeTier = Math.max(1, Math.min(3, Number(progress[cls] || 1)));
  const node = tree[cls][activeTier - 1];
  return {
    tier: activeTier, name: node.name, hp: node.hp,
    attack: node.attack, defence: node.defence, armour: node.armour,
    morale: node.morale, charge: node.charge, upkeep: node.upkeep,
    recruitMult: node.recruitMult, aiRecruitBias: node.aiRecruitBias,
  };
}
window.getFactionUnitStats = getFactionUnitStats;

function getFactionRecruitCostMultiplier(fid, classes) {
  const clsList = Array.isArray(classes) && classes.length ? classes : TROOP_TREE_CLASS_ORDER;
  const total = clsList.reduce((sum, cls) => sum + (getFactionUnitStats(fid, cls).recruitMult || 1), 0);
  return total / Math.max(1, clsList.length);
}
window.getFactionRecruitCostMultiplier = getFactionRecruitCostMultiplier;

function getFactionAIRecruitBias(fid, cls) {
  return getFactionUnitStats(fid, cls).aiRecruitBias || 1;
}
window.getFactionAIRecruitBias = getFactionAIRecruitBias;

function getTroopTreeProgressLines(fid) {
  ensureTroopProgressState();
  const tree = getTroopTree(fid);
  const progress = G.troopProgress[fid] || _defaultTroopProgressForFaction();
  const metrics = _troopMetricsForFaction(fid, null);
  return TROOP_TREE_CLASS_ORDER.map(cls => {
    const tier = Number(progress[cls] || 1);
    const current = tree[cls][tier - 1];
    const next = tree[cls][tier] || null;
    return { classId: cls, label: TROOP_TREE_CLASS_LABELS[cls], tier, current, next, unlockText: next ? _troopUnlockText(next) : 'Max tier unlocked', metrics };
  });
}
window.getTroopTreeProgressLines = getTroopTreeProgressLines;

function getRomeReinforceUiModel() {
  ensureTroopProgressState();
  const fid = playerCampaignFactionId();
  const lines = getTroopTreeProgressLines(fid);
  return { lines, playerFactionId: fid };
}

/**
 * Primary levy pick for UI: always tier-1 (fresh recruits, 0 XP). Tree unlocks
 * cap veterancy promotions only — they do not change what tier new levies spawn at.
 */
function _pickRecruitPrimaryTier(cls, tree, baseForClass, gold, factionId) {
  const fid = factionId || playerCampaignFactionId();
  const unlocked = getFactionUnitStats(fid, cls).tier;
  const node = tree[cls][0];
  const cost = Math.round(baseForClass(cls) * (node.recruitMult || 1));
  if (unlocked < 1) return { tier: 1, cost, node, can: false };
  return { tier: 1, cost, node, can: gold >= cost };
}

// ── 5. Summary + lore rendering ─────────────────────────────────────────────

function renderTroopTreeSummaryForFaction(fid) {
  const factionId = TROOP_TREE_FACTIONS.includes(fid) ? fid : playerCampaignFactionId();
  const lines = getTroopTreeProgressLines(factionId);
  const m = _troopMetricsForFaction(factionId, null);
  let html = `<div style="background:rgba(20,10,0,0.45);border:1px solid #4a3210;border-radius:6px;padding:8px 10px;margin:6px 0">`;
  html += `<div style="font-size:10px;color:#f0c060;font-weight:bold;margin-bottom:5px">Troop Tree · Gen L${m.level} · ${m.battles} battles</div>`;
  lines.forEach(line => {
    const nextTxt = line.next ? ` → T${line.next.tier} (${line.unlockText})` : ' → MAX';
    html += `<div style="font-size:9px;color:#c8a060;line-height:1.5"><span style="color:#f0d060">${line.label}</span>: T${line.tier} ${line.current.name}${nextTxt}</div>`;
  });
  html += `</div>`;
  return html;
}
window.renderTroopTreeSummaryForFaction = renderTroopTreeSummaryForFaction;


function troopNodeLore(fid, cls, tier) {
  const factionLore = TROOP_TREE_LORE[fid] || TROOP_TREE_LORE.neutral;
  const kit = cls === 'arc' && typeof resolveBattleSpriteId === 'function' ? UNIT_DRAW_KITS[resolveBattleSpriteId(fid)] : null;
  const line = (kit && kit.arcMissile === 'javelin' && TROOP_TREE_LORE_JAVELIN) || factionLore[cls] || TROOP_TREE_LORE.neutral[cls];
  return line[Math.max(0, Math.min(line.length - 1, (tier || 1) - 1))] || '';
}

// ── 6. Troop trees: the Realm → Army ────────────────────────────────────────
// The trees live in the Realm's Army tab (realm-ui.js). The old standalone
// #troop-tree-modal could never open and was deleted in the 2026-10 campaign UI
// rework. Going through openFactionsModal also registers the Realm's Esc layer.
window.openTroopTreeModal = function() {
  if (typeof openFactionsModal === 'function') openFactionsModal('army');
};

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.troopTrees = Object.assign(II.troopTrees || {}, {
  ensureState:           window.ensureTroopProgressState,
  recordWin:             window.recordFactionTroopBattleWin,
  showTierUnlockPopup:   window.showTroopTierUnlockPopup,
  unitStats:             window.getFactionUnitStats,
  recruitCostMultiplier: window.getFactionRecruitCostMultiplier,
  aiRecruitBias:         window.getFactionAIRecruitBias,
  progressLines:         window.getTroopTreeProgressLines,
  renderSummary:         window.renderTroopTreeSummaryForFaction,
  openModal:             window.openTroopTreeModal,
});
