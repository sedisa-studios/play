// ── 10. END TURN ──────────────────────────────────────────────────────────────

/** Ensure G.generals is keyed only by general id (migrate legacy region-keyed entries). */
function normalizeGeneralsState() {
  if (!G.generals || typeof G.generals !== 'object') return;
  const regionIds = new Set(G.regions.map(r => r.id));
  const out = {};
  for (const [key, gen] of Object.entries(G.generals)) {
    if (!gen || typeof gen !== 'object') continue;
    if (!gen.id) {
      if (typeof key === 'string' && key.startsWith('gen_')) gen.id = key;
      else if (regionIds.has(key)) gen.id = 'gen_legacy_' + key;
      else gen.id = 'gen_legacy_key_' + String(key).replace(/[^a-z0-9_]/gi, '_');
    }
    if (regionIds.has(key) && !gen.homeRegionId) gen.homeRegionId = key;
    if (gen.regionId && !gen.homeRegionId) gen.homeRegionId = gen.regionId;
    delete gen.regionId;
    // Migrate old single-perk field → skills array (v1.1 → v1.2)
    if (gen.perk && !Array.isArray(gen.skills)) {
      const _map = { attack: 'warrior_t1', defense: 'cmdr_t1', morale: 'cmdr_t2a',
                     resilience: 'cmdr_t2b', cavalry: 'warrior_t2a', income: 'state_t1',
                     logistics: 'state_t2a', fortify: 'state_t1' };
      const mapped = _map[gen.perk] || 'warrior_t1';
      const skills = [];
      // Ensure parent is present if T2 skill mapped
      const _tree = (typeof GENERAL_SKILL_TREE !== 'undefined') ? GENERAL_SKILL_TREE : [];
      const node = _tree.find(s => s.id === mapped);
      if (node && node.req && !skills.includes(node.req)) skills.push(node.req);
      if (!skills.includes(mapped)) skills.push(mapped);
      gen.skills = skills;
      delete gen.perk;
    }
    if (!Array.isArray(gen.skills)) gen.skills = [];
    // Picks waiting are a count now (a flag lost the second); an older save's true is one.
    gen.pendingSkillPick = +gen.pendingSkillPick || 0;
    // Wins are counted from here on; the battles fought before the count began are set aside.
    if (gen.wins == null) { gen.wins = 0; gen.recordFrom = gen.battles || 0; }
    // A man from before ages were kept is given one as the save loads, older the higher his rank.
    II.generals.age(gen);
    out[gen.id] = gen;
  }
  // playtest BUG5 migration: purge ORPHANED AI commanders — an AI general whose
  // host died used to be unlinked but kept, accumulating forever and littering
  // the map. Player generals are kept (an unassigned Roman general is a valid,
  // re-appointable state) — one whose army is gone is unassigned, not lost: a landing
  // wiped on the beach used to delete its fleet and leave every general aboard pointing
  // at it, gone from every roster. Idempotent; safe on every load.
  for (const id of Object.keys(out)) {
    const g = out[id];
    const stillCommanding = g.armyId && G.armies && G.armies[g.armyId];
    if (!g.faction) { if (g.armyId && !stillCommanding) g.armyId = null; continue; }   // player's → keep
    if (!stillCommanding) delete out[id];
  }
  G.generals = out;
  // A save from before generals left a fallen city: the ones left there come home.
  if (II.generals.rehomeStranded) II.generals.rehomeStranded(true);
}

function normalizeTroopProgressState() {
  if (typeof ensureTroopProgressState === 'function') {
    ensureTroopProgressState();
    return;
  }
  if (!G.troopProgress || typeof G.troopProgress !== 'object') G.troopProgress = {};
}

function normalizeArmyCompositionState() {
  if (typeof ensureAllArmiesTierComposition === 'function') {
    ensureAllArmiesTierComposition();
  }
  if (typeof ensureArmyStackXp === 'function') {
    Object.values(G.armies || {}).forEach(a => {
      if (!a) return;
      ensureArmyStackXp(a);
      if (a._raisedOnTurn == null) a._raisedOnTurn = G.turn || 1;
      // veterancy-tier-fusion: reconcile slot tiers with XP every load / normalize
      // so a stack whose XP crosses a threshold on save isn't stuck in t1 visually.
      if (typeof applyStackPromotionsForArmy === 'function' && typeof armyFidForVeterancy === 'function') {
        applyStackPromotionsForArmy(a, armyFidForVeterancy(a));
      }
      // individual-units PR 2: migrate legacy comp+stackXp → army.units[] (idempotent).
      // PR 3 will swap source of truth and remove the legacy fields. Until then both
      // representations coexist; readers (army-bar / ai / etc.) still use army.comp.
      if (typeof migrateStacksToUnits === 'function') {
        migrateStacksToUnits(a);
      }
      // mercenaries-v2: hired units carry their band; the old band records go (idempotent).
      if (typeof migrateMercBands === 'function') migrateMercBands(a);
      if (typeof clampArmyUnitStacksToCap === 'function') {
        clampArmyUnitStacksToCap(a);
      }
      if (typeof normalizeArmyUnitFigureScale === 'function') {
        normalizeArmyUnitFigureScale(a);
      }
      // naval-combat: ensure the fleet array exists on old (pre-1.3) saves, and
      // flag any sea-positioned / ship-bearing army as a naval entity.
      if (!Array.isArray(a.ships)) a.ships = [];
      if (a.naval == null) {
        a.naval = a.ships.length > 0 || ((typeof isSeaZone === 'function') && isSeaZone(a.locationId));
      }
    });
    // Refresh the global unit-id counter so newly-allocated ids don't collide.
    if (typeof syncUnitIdCounter === 'function') syncUnitIdCounter();
    // naval-combat: re-derive the ship-id counter from loaded fleets.
    if (typeof syncShipIdCounter === 'function') syncShipIdCounter();
    // naval-v2 §21: each ship's hull out of its people's whole (a save from before the seven navies keeps its share).
    if (II.navies) II.navies.fitAll();
  }
}

// Your capital, else a town of yours (utils.js factionCapitalRegion) — not Roma, nor the first town in the map's list
// (bug list C40: for any people but Rome that could be a far frontier town).
function _playerSeatId() {
  const seat = factionCapitalRegion(II.utils.playerKey());
  return seat ? seat.id : null;
}

function _reassignArmyHomeToRome(army, namePrefix) {
  const fromAdj = adj(army.locationId).find(id => R(id)?.owner === II.utils.playerKey());
  const homeAdj = adj(army.homeRegionId).find(id => R(id)?.owner === II.utils.playerKey());
  const dest = fromAdj || homeAdj || _playerSeatId();
  if (!dest) return false;
  army.homeRegionId = dest;
  const gen = armyGeneral(army);
  if (gen) gen.homeRegionId = dest;
  const dr = R(dest);
  if (dr && namePrefix) log(namePrefix + dr.name + '.', 'wa');
  return true;
}

// The End Turn check: what the turn still wants — the alert rail's own list
// (II.alerts.collect, alert-rail.js), so the two always agree — plus a full
// treasury. A dialog (II.dialog); every line is still a way there: a click closes
// the check and goes. Stay (Esc, a click outside) keeps the turn; End Turn ends it.
function _showIdleWarning(items, unspentGold, onConfirm) {
  const modal   = document.getElementById('idle-warning-modal');
  const content = document.getElementById('idle-warning-content');
  if (!modal || !content || !II.dialog) { onConfirm(); return; }
  const ico = II.dialog.ico;
  let html = items.map(it =>
    '<button type="button" class="dlg-alert' + (it.kind !== 'todo' ? ' dlg-alert--' + it.kind : '') + '" data-alert="' + it.id + '">'
    + ico(it.ico) + (it.n != null ? '<b>' + it.n + '</b>' : '') + '<span>' + escapeHtml(it.label) + '</span>'
    + (it.sub ? '<span class="dlg-alert__sub">' + escapeHtml(it.sub) + '</span>' : '')
    + '<span class="dlg-alert__go">Go</span></button>').join('');
  // What is left in the treasury, always: whatever else a city could do, it costs gold.
  if (unspentGold >= 100) {
    html += '<div class="dlg-alert">' + ico('aureus') + '<span>You have <b>' + Math.floor(unspentGold) + ' Au</b> unspent.</span></div>';
  }
  content.innerHTML = '<div class="dlg-alerts">' + html + '</div><p class="dlg-question">End the turn anyway?</p>';
  content.onclick = e => {
    const line = e.target.closest && e.target.closest('[data-alert]');
    if (!line) return;
    II.dialog.close(modal);
    II.alerts.go(line.getAttribute('data-alert'));
  };
  // a routine line muted from here too (alert-rail.js): the list drawn again without it, or the turn ended if none is left
  content.oncontextmenu = e => {
    const line = e.target.closest && e.target.closest('[data-alert]');
    if (!line) return;
    e.preventDefault();
    II.alerts.menu(line.getAttribute('data-alert'), e.clientX, e.clientY, () => _showIdleWarning(II.alerts.collect(), unspentGold, onConfirm));
  };
  document.getElementById('idle-warn-confirm').onclick = () => { II.dialog.close(modal); onConfirm(); };
  II.dialog.open(modal, { priority: II.nav ? II.nav.NAV_PRI.EVENT : undefined, layer: 'events:idle-warning', label: 'Idle warning' });
}

// Initialize income breakdown tooltip (static HTML + cached lookups)
_initIncomeTooltip();

// Season hover tooltip — shows per-season effects. The season's colour comes from
// [data-season] (topbar.css); a value's `kind` colours it: 'neg' bad, 'note' quiet.
(function _initSeasonTooltip() {
  const SEASON_EFFECTS = {
    Spring: [
      { label:'Income',   value:'Normal' },
      { label:'Farming',  value:'Recovering' },
      { label:'Note',     value:'Campaign season begins', kind:'note' },
    ],
    Summer: [
      { label:'Income',   value:'Normal' },
      { label:'Armies',   value:'Full movement' },
      { label:'Note',     value:'Best time to campaign', kind:'note' },
    ],
    Autumn: [
      { label:'Income',   value:'Normal' },
      { label:'Note',     value:'Prepare for winter', kind:'note' },
    ],
    Winter: [
      { label:'Income',   value:'-30% land income',       kind:'neg' },
      { label:'Armies',   value:'Normal movement' },
      { label:'Note',     value:'Stock the treasury now', kind:'note' },
    ],
  };
  const stat = document.getElementById('season-stat');
  const tip  = document.getElementById('season-tooltip');
  if (!stat || !tip) return;
  stat.addEventListener('mouseenter', () => {
    const s = SEASON_EFFECTS[season()] ? season() : 'Spring';
    const title = document.getElementById('season-tip-title');
    title.dataset.season = s;
    title.innerHTML = `<span class="roman-season-icon" data-season="${s}"></span>${s}`;
    document.getElementById('season-tip-effects').innerHTML = SEASON_EFFECTS[s].map(e =>
      `<div class="tb-tip__row"><span class="tb-tip__k">${e.label}</span>` +
      `<span${e.kind ? ` class="tb-tip__v--${e.kind}"` : ''}>${e.value}</span></div>`
    ).join('');
    tip.hidden = false;
  });
  stat.addEventListener('mouseleave', () => { tip.hidden = true; });
  // Also update the season icon color in updateTopbar
  const _origUpdate = updateTopbar;
})();

document.getElementById('btn-endturn').addEventListener('click', () => {
  if (G.phase === 'battle') return;
  // the turn still ending (its replay, its start): a second press is not a second turn (W4); in its start, what it
  // waits on shows (decisions.js)
  if (_endTurnRunning) { if (!(II.aiReplay && (II.aiReplay.active() || II.aiReplay.coming())) && II.decisions) II.decisions.endTurnBlocked(); return; }
  // A city taken and not yet settled is asked first (settlement.js): no turn ends past it.
  if (typeof showPendingSettlementOnCampaign === 'function' && showPendingSettlementOnCampaign(0)) return;
  // Nor past a choice that must be answered — a dispatch, a council's or an event's, the sitting (E
  // comes here too): it shows instead (decisions.js).
  if (II.decisions && II.decisions.endTurnBlocked()) return;
  // The End Turn check — skip it when nothing is outstanding
  const items       = (II.alerts && II.alerts.collect) ? II.alerts.collect() : [];
  const unspentGold = G.gold;
  if (items.length || unspentGold >= 100) {
    _showIdleWarning(items, unspentGold, II.endturn.play);
    return;
  }
  II.endturn.play();
});

// ───────────────────────────── SAVE / LOAD ─────────────────────────────
// Two manual slots (1, 2) plus an auto-save slot (auto). Each save stamps:
//   { version, timestamp, turn, gold, factionDisplay, data:G }
// Schema version stamp lets us refuse to load mismatched saves cleanly.
const SAVE_VERSION = '1.8';   // campaign map v3: 148 towns where they stood, 54 provinces, 32 seas — a clean break
const SAVE_VERSIONS_COMPATIBLE = ['1.8'];

/** Saves before 1.8 are on the old map (its towns' places, regions and seas are in G), so none
 *  loads (docs/features/Implemented/campaign-map-v3.md, the user: a clean break, no migration). */
function _saveLoadable(payload) {
  return !!payload && SAVE_VERSIONS_COMPATIBLE.includes(payload.version);
}
const SAVE_SLOTS = ['1', '2', '3', '4', '5', '6', '7']; // the manual slots; the auto-save is 'auto'
const SAVE_KEY = (slot) => 'imperium_save_' + slot;

function saveGame(slot) {
  if (II.endturn.working && II.endturn.working()) return false;   // (a turn half played is no world to save: endturn-pieces.js)
  if (G.phase !== 'campaign') {
    II.topbar.hint('Cannot save during battle.');
    return false;
  }
  try {
    // Fog of war: G.fog.explored is a Set, which JSON.stringify won't serialise. null when fog inactive.
    const fogData = (G.fog && G.fog.explored)
      ? { explored: Array.from(G.fog.explored) }
      : null;
    const payload = {
      version:         SAVE_VERSION,
      timestamp:       Date.now(),
      turn:            G.turn,
      gold:            G.gold,
      factionDisplay:  _saveFactionDisplayLabel(),
      ownedProvinces:  countOwnedProvinces(II.utils.playerKey()),
      difficulty:      G.difficulty || 'normal',
      data: {
        ...G,
        fog:   fogData,
        townData: undefined,   // the towns again (G.regions' own objects), rebuilt on load: a fifth of the save (W5)
        // the id counters, so a dead man's id or a lost army's is never handed out again after a load (W8)
        _idCounters: { gen: _nextGenId, army: _nextArmyId },
      },
    };
    localStorage.setItem(SAVE_KEY(slot), JSON.stringify(payload));
    if (window.M3 && M3.kept) M3.kept.saved();   // (the 3D map's world of this save, kept finished for the next launch)
    if (slot !== 'auto') II.topbar.hint('Game saved to slot ' + slot + '.', false);
    return true;
  } catch (e) {
    log('Save failed: ' + e.message, 'ba');
    // the autosave, once a session: said plainly, or Continue later opens an older turn without a word (W5)
    if (slot === 'auto' && !saveGame._warned && II.dialog) {
      saveGame._warned = true;
      // (after the AI's replay, not under it: the autosave runs halfway through the AI's turn — W17)
      const tell = () => {
        if (II.aiReplay && (II.aiReplay.active() || II.aiReplay.coming())) { setTimeout(tell, 500); return; }
        II.dialog.confirm({ title: 'The game could not be saved',
          text: 'The autosave failed (' + e.message + '). The browser\'s storage may be full: delete an old save on the Load page, then save again.',
          yes: 'OK', no: null }, () => {});
      };
      tell();
    }
    return false;
  }
}

function loadGame(slot) {
  let before = null;   // the game as it was, until the load is through: a step that throws puts it back (bug list W2)
  try {
    const raw = localStorage.getItem(SAVE_KEY(slot));
    if (!raw) { II.topbar.hint('No save in slot ' + slot + '.'); return false; }
    const payload = JSON.parse(raw);
    if (!_saveLoadable(payload)) {
      log('Save is from a different game version (' + payload.version +
          ' vs ' + SAVE_VERSION + '). Cannot load.', 'ba');
      return false;
    }
    // (the demo plays one people: another's campaign needs the full game — edition.js)
    if (!II.edition.plays((payload.data && payload.data.playerCampaignFaction) || 'rome')) {
      log('This campaign needs the full game.', 'ba');
      return false;
    }
    // (its start date: a game without that date's world can't open it — start-dates.js)
    const start = (payload.data && payload.data.start) || II.startDates.FIRST;
    if (!II.startDates.has(start)) {
      log('This campaign opens at a date this version of the game does not have.', 'ba');
      return false;
    }
    // Nothing of the game before stays on screen: an open pop-up would answer the old campaign.
    if (II.decisions) II.decisions.clearScreen();
    // …nor a Tutorial tour's holds (its pop-ups held, its build lock): a loaded tour takes them up again (tutorial.js).
    if (II.tutorial && II.tutorial.letGo) II.tutorial.letGo();
    // …nor the turn in flight: its replay, its battles' claims, its scenes, its timers (bug list W4).
    _stopTheTurn();
    // Restore G — Sets need to be rebuilt from arrays
    const restored = payload.data;
    before = Object.assign({}, G);
    before._idsWere = { gen: _nextGenId, army: _nextArmyId };   // (the counters too: put back with it)
    Object.keys(G).forEach(k => { delete G[k]; });
    Object.assign(G, restored);
    G.start = start;
    II.startDates.apply(start);
    delete G.moved;   // saves before 2026-12-20 carry the cities that had acted, once dimmed on the map
    delete G.spied;   // espionage rework: saves before it carry the old per-turn set
    // Fog of war: rebuild the explored Set; a pre-fog save has no fog key and
    // loads fully lit (G.fog = null ⇒ fog inactive — no migration needed).
    G.fog = (restored.fog && Array.isArray(restored.fog.explored))
      ? { explored: new Set(restored.fog.explored) }
      : null;
    // The battle record (war-record.js) is additive: a save without one starts it empty,
    // never with the battles of whatever was being played before the load.
    G.battles = Array.isArray(restored.battles) ? restored.battles : [];
    if (typeof markFogDirty === 'function') markFogDirty();
    if (!G.playerCampaignFaction) G.playerCampaignFaction = 'rome';
    if (typeof window.syncChosenFactionFromSave === 'function') window.syncChosenFactionFromSave(G.playerCampaignFaction);
    // Difficulty (added L2): old saves lack it → Normal. A fresh page load reset
    // AI_BALANCE to defaults, so re-bake the save's level onto it.
    if (!G.difficulty) G.difficulty = 'normal';
    if (typeof applyDifficulty === 'function') applyDifficulty(G.difficulty);
    // Old saves may still have owner `neutral` — assign tribal flavor per province
    if (typeof migrateNeutralOwnersOnLoadedSave === 'function') migrateNeutralOwnersOnLoadedSave();
    // A town the map gained since the save (Genua and the Ligures, 2026-11-17): its record as a new campaign starts it
    if (typeof NODES !== 'undefined') {
      const have = new Set(G.regions.map(r => r.id));
      for (const n of NODES) if (!have.has(n.id)) G.regions.push({ ...n });
    }
    // Rebuild G.townData alias mapping (G.regions entries are full objects)
    G.townData = {};
    for (const region of G.regions) G.townData[region.id] = region;
    syncProvinceSeats();
    // Mission state (added post-v0.9) — normalize missing fields for older saves.
    if (typeof ensureMissionState === 'function') ensureMissionState();
    // Stats state (added L3) — back-fill new counters + milestone chronicle.
    if (typeof ensureStatsState === 'function') ensureStatsState();
    // Politics state (added v1.1) — default-init any missing sub-keys.
    if (window.politics && typeof politics.ensurePoliticsState === 'function') politics.ensurePoliticsState();
    // Diplomacy state machine + AI strategy (improved-ai/diplomacy rework Phase 0)
    // — lazy-migrate from G.aiRel/G.aiPacts; no SAVE_VERSION bump, no behaviour change.
    if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
    if (typeof ensureAiStrategyState === 'function') ensureAiStrategyState();
    // City-building (CB-PR1) — lazy-migrate flat building shape on old saves
    // (coerce booleans→int levels, add new catalog ids, ensure construction[]).
    if (typeof normalizeCityBuildingState === 'function') normalizeCityBuildingState();
    if (typeof reseedCityTiersOnce === 'function') reseedCityTiersOnce();
    normalizeGeneralsState();
    syncGeneralAndArmyIdCounters();
    normalizeTroopProgressState();
    normalizeArmyCompositionState();
    // Romanization state (added post-v0.9) — seed defaults for any region missing
    // the field, and refresh per-region native flags from the static NODES data.
    if (typeof initRomanizationDefaults === 'function') initRomanizationDefaults();
    if (typeof migrateSettlementPending === 'function') migrateSettlementPending();
    // Map overlay is UI state (not saved) — a loaded campaign opens in Political.
    if (window.II && II.mapModes) II.mapModes.reset();
    // Ownership/markers changed wholesale on load — bump the map cache version so
    // the border/owner-union/label/marker caches rebuild from the loaded state.
    // Without this they stay keyed to the turn-1 map (the loaded map looked stale).
    if (typeof markOwnershipDirty === 'function') markOwnershipDirty();
    // Refresh UI
    if (typeof refresh === 'function') refresh();
    if (typeof updateFactionList === 'function') updateFactionList();
    if (II.chronicle) II.chronicle.changed();   // (the save's own, in G; one from before it was saved starts empty)
    II.topbar.hint('Game loaded from slot ' + slot + ' (turn ' + payload.turn + ').', false);
    // A demo campaign past its last turn: the end of the demo again (edition.js)
    // (once the campaign is on screen: the title loads the last save behind it; a new campaign since is not over)
    if (II.edition.over()) {
      const inGame = () => !(II.frontDoor && II.frontDoor.stage) || II.frontDoor.stage() === 'game';
      const show = () => { if (!II.edition.over()) return; if (inGame()) II.endturn.showDemoEnd(); else setTimeout(show, 400); };
      setTimeout(show, 0);
      return true;
    }
    // The save's open decisions and the turn's dispatches show again (held behind the title's dive).
    if (II.decisions) II.decisions.resume();
    // …and Rome's opening cards queued in the turn the save was made but not yet shown (opening.js).
    if (II.opening && II.opening.showPending) II.opening.showPending();
    // …and a city taken as that turn ended, still waiting for its choice (settlement.js; W7).
    if (typeof showPendingSettlementOnCampaign === 'function') showPendingSettlementOnCampaign(400);
    return true;
  } catch (e) {
    console.error('Load failed', e);
    if (before) _putBackAfterFailedLoad(before);
    try { log('Load failed: ' + e.message, 'ba'); } catch (e2) { console.error(e2); }
    return false;
  }
}

// A load that threw partway: the game before it, whole again. The load's steps only touched the save's objects, so
// G's old keys are as they were; what reads G from outside it is set again.
function _putBackAfterFailedLoad(before) {
  const ids = before._idsWere;
  delete before._idsWere;
  Object.keys(G).forEach(k => { delete G[k]; });
  Object.assign(G, before);
  II.startDates.apply(G.start || II.startDates.FIRST);
  syncProvinceSeats();
  // the id counters as they were: the failed save's would hand out ids still in use (W8 with W2)
  if (ids) { _nextGenId = ids.gen; _nextArmyId = ids.army; }
  try {
    if (typeof window.syncChosenFactionFromSave === 'function' && G.playerCampaignFaction) window.syncChosenFactionFromSave(G.playerCampaignFaction);
    if (typeof applyDifficulty === 'function') applyDifficulty(G.difficulty || 'normal');
    if (typeof markFogDirty === 'function') markFogDirty();
    if (typeof markOwnershipDirty === 'function') markOwnershipDirty();
    if (typeof refresh === 'function') refresh();
  } catch (e) { console.error('Putting the game back after a failed load', e); }
}

function deleteSave(slot) {
  localStorage.removeItem(SAVE_KEY(slot));
  log('Save slot ' + slot + ' deleted.', 'wa');
}

function _saveFactionDisplayLabel() {
  const fid = II.utils.playerKey();
  if (typeof fac === 'function') {
    const f = fac(fid);
    if (f && f.name) return f.name;
  }
  return fid;
}

function getSaveInfo(slot) {
  try {
    const raw = localStorage.getItem(SAVE_KEY(slot));
    if (!raw) return null;
    const payload = JSON.parse(raw);
    const pf = payload.data && payload.data.playerCampaignFaction;
    let factionDisplay = payload.factionDisplay;
    if (pf && typeof fac === 'function') {
      const f = fac(pf);
      if (f && f.name) factionDisplay = f.name;
    }
    return {
      version:        payload.version,
      timestamp:      payload.timestamp,
      turn:           payload.turn,
      gold:           payload.gold,
      factionDisplay: factionDisplay,
      faction:        pf || null,          // the owner key, for the slot's medallion
      ownedProvinces: payload.ownedProvinces,
      difficulty:     payload.difficulty || 'normal',
      compatible:     _saveLoadable(payload),
    };
  } catch (e) { return null; }
}

/** 'normal' → 'Normal'. Used in save-slot metadata + settings display. */
function _difficultyLabel(level) {
  const s = String(level || 'normal');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function hasAnySave() {
  return SAVE_SLOTS.concat('auto').some(slot => getSaveInfo(slot));
}

// The front door (title, faction stage, the dive) holds the screen until the HUD comes in.
function isIntroScreenVisible() {
  return document.body.classList.contains('at-title-screen');
}

function setTitleScreenActive(active) {
  document.body.classList.toggle('at-title-screen', !!active);
}

// The system panels (main menu, save / load, hotkeys) are dialogs on the shell at
// --z-system (600), over the title screen and the game alike — the inline z-index
// !important the title screen used to write is gone with them.

function pickNewestCompatibleSave() {
  const candidates = SAVE_SLOTS.concat('auto').map(slot => ({ slot, info: getSaveInfo(slot) }))
    .filter(s => s.info && s.info.compatible);
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.info.timestamp - a.info.timestamp);
  return candidates[0];
}

function _continuePreviewLine(pick) {
  if (!pick || !pick.info) return '';
  const slotLabel = pick.slot === 'auto' ? 'Auto-save' : ('Slot ' + pick.slot);
  const fac = pick.info.factionDisplay || 'Campaign';
  const prov = pick.info.ownedProvinces != null ? pick.info.ownedProvinces : '?';
  return slotLabel + ' · Turn ' + pick.info.turn + ' · ' + fac + ' · ' + prov + ' provinces';
}

// The saves' menu, the settings and the shortcuts are the Main Menu's (main-menu.js), which reads
// the slots through II.endturn.

// A message with one button, where the browser's alert() used to be.
function _saveNotice(title, text) {
  II.dialog.confirm({ title, text, yes: 'OK', no: null });
}

function loadGameFromTitle(slot) {
  const info = getSaveInfo(slot);
  if (!info) {
    _saveNotice('Empty slot', 'No save in this slot.');
    return;
  }
  if (!info.compatible) {
    _saveNotice('Cannot load this save', 'This save is from game version ' + info.version + ' and cannot be loaded.');
    return;
  }
  II.dialog.confirm({ title: 'Continue this campaign?', text: _continuePreviewLine({ slot, info }), yes: 'Load' }, () => {
    if (II.mainMenu) II.mainMenu.close();
    resumeCampaignFromSave(slot);
  });
}

// From the title: the save's world, then the fall into your capital (front-door.js).
function resumeCampaignFromSave(slot) {
  const info = getSaveInfo(slot);
  if (!info || !info.compatible) {
    _saveNotice('No save to load', 'No compatible save found.');
    return;
  }
  if (II.frontDoor) II.frontDoor.resume(slot);
  else loadGame(slot);
}

// The title's menu shows the newest save as its Continue (front-door.js): a save made or deleted
// from the title redraws it.
function refreshContinueButton() {
  if (II.frontDoor) II.frontDoor.renderMenu();
}

window.loadGameFromTitle = loadGameFromTitle;
window.refreshContinueButton = refreshContinueButton;
window.setTitleScreenActive = setTitleScreenActive;

// The actual end-turn logic, extracted so the idle warning can defer it.
// ── The turn in flight ───────────────────────────────────────────────────────
// _turnGen: the campaign's count, raised by a load (or a failed turn) — the turn's timers and its start queue stop
// when it has moved on. _endTurnRunning: from End Turn to the turn's start queue — End Turn waits (bug list W4).
let _turnGen = 0, _endTurnRunning = false;

/** A load, or a turn that failed: nothing of the turn in flight goes on — its replay, its battles' claims, its
 *  scenes, its timers, its hold on the pop-ups (bug list W4). */
function _stopTheTurn() {
  _turnGen++;
  if (_endTurnRunning && typeof setEventsDeferred === 'function') setEventsDeferred(false);
  _endTurnRunning = false;
  if (II.aiReplay && II.aiReplay.cancel) II.aiReplay.cancel();
  if (II.liveDefence && II.liveDefence.reset) II.liveDefence.reset();
  if (II.cutscene && II.cutscene.reset) II.cutscene.reset();
}

/** A turn that threw partway (bug list W3): the pop-ups and End Turn let go, said plainly, the last autosave offered. */
function _endTurnFailed(e) {
  console.error('End turn failed', e);
  if (II.campaignSim) throw e;   // (the sandbox counts it)
  _stopTheTurn();
  try { log('The turn could not end: ' + e.message, 'ba'); } catch (e2) { console.error(e2); }
  // only the autosave: staying, End Turn again would run part of the turn twice (the user's call, 2026-12-14)
  const auto = typeof getSaveInfo === 'function' && getSaveInfo('auto');
  if (II.dialog) II.dialog.confirm({ title: 'The turn could not end',
    text: 'Something went wrong while the turn ended (' + e.message + ').' + (auto ? ' Your last autosave is safe: load it to go on.' : ' Start the campaign again from the title.'),
    yes: auto ? 'Load the autosave' : 'Back to the title', no: null }, () => { if (auto) loadGame('auto'); else location.reload(); });
}

// The turn begun: its pieces, to be played one after another (null: no turn now).
function _beginTurn() {
  if (G.phase === 'battle' || II.edition.over()) return null;   // (the demo's last turn played: edition.js)
  _endTurnRunning = true;
  return _endTurnSteps(_turnGen);
}
// The whole turn at once: the campaign sandbox, the debug tools. The player's End Turn: II.endturn.play (endturn-pieces.js).
function _runEndTurnLogic() {
  if (II.endturn.working && II.endturn.working()) return;       // (one being played in pieces)
  const turn = _beginTurn();
  if (!turn) return;
  try { for (const _ of turn) { /* at once */ } } catch (e) { _endTurnFailed(e); }
}

// Each yield: the screen may be drawn there. Nothing but the turn may touch the game meanwhile (endturn-pieces.js).
function* _endTurnSteps(gen) {
  SFX.endTurn(); // Can't end turn during a battle
  II.nav.clearScreen();   // the new turn starts on a clean map: no dock, panel or selection left open
  if (typeof markOwnershipDirty === 'function') markOwnershipDirty();

  G.stats.turnCount++;

  // Player income first, then upkeep (pay armies from this turn's revenue)
  const income = calculateTotalIncome();
  if (income > (G.stats.peakIncome || 0)) G.stats.peakIncome = income;   // L3 stat
  actions.gainGold(income, 'turn_income');

  let _playerUpkeep = 0;
  if (typeof computeArmyUpkeepGold === 'function') {
    Object.values(G.armies || {}).forEach(army => {
      if (!army) return;
      let cost = computeArmyUpkeepGold(army);
      if (cost <= 0) return;
      const home = R(army.homeRegionId);
      const owner = home && home.owner;
      if (owner === II.utils.playerKey()) {
        // Quartermaster / Lord Provisioner upkeep discount
        const _ag = army.generalId && G.generals && G.generals[army.generalId];
        if (_ag && Array.isArray(_ag.skills)) {
          if (_ag.skills.includes('state_t3b'))      cost = Math.round(cost * 0.60);
          else if (_ag.skills.includes('state_t2b')) cost = Math.round(cost * 0.80);
          else if (_ag.skills.includes('quar_t3b'))  cost = Math.round(cost * 0.60);  // Lord of the Fleet
          else if (_ag.skills.includes('quar_t2b'))  cost = Math.round(cost * 0.80);  // Ship's Purser
        }
        _playerUpkeep += cost;
      }
    });
    // Ships docked in your harbours, laid up at a share of a fleet's rate.
    if (typeof computeDockedUpkeepGold === 'function') _playerUpkeep += computeDockedUpkeepGold(II.utils.playerKey());
    // Garrisons beyond their town guards, in cities still foreign (resistance v2, settlement.js).
    if (II.settlement && II.settlement.garrisonUpkeep) _playerUpkeep += II.settlement.garrisonUpkeep();
    // The missions' upkeep reward (Veterani): a share off the whole bill.
    const _um = (II.missions && II.missions.upkeepMult) ? II.missions.upkeepMult() : 1;
    if (_um !== 1) _playerUpkeep = Math.round(_playerUpkeep * _um);
    if (_playerUpkeep > 0) {
      actions.spendGold(_playerUpkeep, 'upkeep');
      log('Army upkeep: −' + _playerUpkeep + ' Au.', 'wa');
    }
  }

  // Hold every event until the AI turn AND its replay are done — the player
  // must see what the enemy did before being handed a decision. Drained in
  // _afterAiTurnSequence below.
  if (typeof setEventsDeferred === 'function') setEventsDeferred(true);

  // The AI's moves are made now and shown by its replay: the living map holds each for its faction's card from
  // here (map-fx-changes.js, map-fx-moves.js). Said in this task, not later — a slow first paint after the turn
  // (the 2× map on a phone) outlasts the map's wait for a replay, and every move would play at once.
  if (II.aiReplay) II.aiReplay.expect();

  yield* aiTurn();
  yield;

  if (typeof applyAiDrillXpEndOfTurn === 'function') applyAiDrillXpEndOfTurn();

  // Overextension — controlling too many provinces raises unrest each turn
  // (City-as-region model: counts by province via capital ownership). This is the
  // structural imperial-sprawl pressure; romanisation offsets it via faster decay
  // (below) rather than by blocking the add.
  const ownedCount = countOwnedProvinces(II.utils.playerKey());
  const _overextension = II.romanization.overextensionUnrest(ownedCount);
  if (_overextension > 0) actions.addUnrest(_overextension, 'overextension');
  // L3 milestone chronicle: province-count thresholds, once each.
  // under the people's own standard (bug list T6, T10: every people's chronicle said "under the eagle")
  if (ownedCount >= 10) recordMilestoneOnce('prov10', '10 provinces ' + II.flavour.t('underBanner'), 5);
  if (ownedCount >= 20) recordMilestoneOnce('prov20', '20 provinces ' + II.flavour.t('underBanner'), 5);
  if (ownedCount >= (typeof WIN_REGIONS !== 'undefined' ? WIN_REGIONS : 27)) {
    recordMilestoneOnce('provWin', (typeof WIN_REGIONS !== 'undefined' ? WIN_REGIONS : 27) + ' provinces — an Empire is forged', 6);
  }

  // War exhaustion decays each turn
  if (G.warExhaustion > 0) G.warExhaustion = Math.max(0, G.warExhaustion - WAR_EXHAUSTION_DECAY);

  // Natural unrest decay each turn. Base 3 + romanisation recovery (Model A:
  // romanised empires stabilise by RECOVERING faster, not by silently absorbing
  // incoming unrest). Mission unrest_decay_pct speeds the whole thing further.
  actions.reduceUnrest(II.romanization.unrestDecay().total, 'natural_decay');

  // Taken cities settle with the men holding them; one of yours held too thinly may rise (settlement.js).
  if (II.settlement && II.settlement.tick) II.settlement.tick();

  // High unrest can now actually bite: a fragile (low-romanization) non-capital
  // region may revolt to its native owner. This call was missing, so revolts never
  // fired regardless of how high unrest climbed.
  if (typeof maybeRomanRebellionFromUnrest === 'function') maybeRomanRebellionFromUnrest();

  // Reset per-turn event guard (shared by random-events + politics)
  G.eventFiredThisTurn = false;

  // Generals who die of their years (generals.js; generals-and-late-game.md §4): yours told by the story slot below.
  actions.ageDeaths();

  yield;
  // The turn's story slot, in §2.1's order (events-v2.md): the crises — their meters, and a stage or an ending
  // due, its card taking the slot (events-crises.js, §10.3); a pop-up held back last turn, when the slot is free
  // (decisions.js); the charges checked, their endings due now (events-charges.js); a promise come due
  // (events-followups.js); the turn's risings on one card, the treasury run dry; a moment's reaction
  // (events-reactions.js); then the council, the opening and the roll.
  const _council = window.politics && politics.hasCouncil() && G.politics;
  if (_council) politics.syncState();   // a new non-Rome campaign starts on state.js's Rome blocs
  if (II.crises) II.crises.turnEnd();
  if (II.decisions) II.decisions.release();
  if (II.charges) II.charges.check();
  if (II.followUps) II.followUps.tick();
  if (II.beats) II.beats.tick();   // a historical moment, on the follow-ups' rank (events-beats.js)
  if (II.charges) II.charges.storiesNow();
  if (II.reactions) II.reactions.turnEnd();
  if (II.subjectEvents) II.subjectEvents.claim();   // a subject's, its card at your turn's start (events-subjects.js)

  // ── Politics (the player's council): drift, cooldowns, ledger extras, events, the arcs ──
  if (_council) {
    const _pmods = politics.activeModifiers();
    if (_pmods.endTurnReduceUnrestExtra > 0) {
      actions.reduceUnrest(_pmods.endTurnReduceUnrestExtra, 'politics_consuls');
    }
    if (_pmods.warExhaustionPerTurn) {
      G.warExhaustion = Math.max(0, Math.min(50, G.warExhaustion + _pmods.warExhaustionPerTurn));
    }
    politics.tickInfluence();
    politics.tickCooldowns();
    if (politics.promise) politics.promise.tick();   // a favourite's term served, its next promise (politics-promises.js)
    politics.maybeFirePatronEvent();
    politics.maybeFireOppositionEvent();
    politics.checkCaesarStageAdvance();
    if (window.politicsArcs) politicsArcs.tick();
    if (politics.scipioTick) politics.scipioTick();
  }

  yield;
  // Income breakdown for turn summary
  const _warTax = Math.floor(income * G.warExhaustion * 0.003);
  _turnReport.income    = income;
  _turnReport.breakdown = '+ ' + income + ' Au'
    + (_warTax > 0 ? '  (−' + _warTax + ' war tax)' : '')
    + (season() === 'Winter' ? '  · Winter attrition' : '');

  // Single pass: winter attrition + region traits + city building ticks
  const _isWinter = season() === 'Winter';
  const _doPopGar = typeof tickPopulationEndOfTurn    === 'function'
                 || typeof refillBaseGarrisonEndOfTurn === 'function'
                 || typeof tickConstructionEndOfTurn   === 'function';
  const provPassiveOnce = new Set();
  playerRegions().forEach(region => {
    // Winter attrition — Granary exempts
    if (_isWinter) {
      if (!II.province.workingBuildings(region).granary) {
        region.troops  = Math.max(1, region.troops - 1);
        if (region.archers > 0) region.archers = Math.max(0, region.archers - 1);
      }
    }
    // Province-keyed passives
    const idT = REGION_TRAITS[region.id];
    if (idT) {
      if (idT.type === 'cav_per_turn')     region.cavalry += idT.value;
      if (idT.type === 'inf_per_turn')     region.troops  += idT.value;
      if (idT.type === 'unrest_reduction') actions.reduceUnrest(idT.value, 'region_trait');
    }
    const pT = REGION_TRAITS[region.province];
    if (pT && !provPassiveOnce.has(region.province)) {
      provPassiveOnce.add(region.province);
      if (pT.type === 'cav_per_turn')     region.cavalry += pT.value;
      if (pT.type === 'inf_per_turn')     region.troops  += pT.value;
      if (pT.type === 'unrest_reduction') actions.reduceUnrest(pT.value, 'province_trait');
    }
    const _cityUnrestReduction = typeof cityUnrestReductionPerTurn === 'function'
                                   ? cityUnrestReductionPerTurn(region) : 0;
    if (_cityUnrestReduction > 0) actions.reduceUnrest(_cityUnrestReduction, 'city_buildings');
    // Population growth + garrison refill + construction tick (a plague stops the growth: events-crises.js)
    if (_doPopGar) {
      if (typeof tickPopulationEndOfTurn    === 'function' && !(II.crises && II.crises.holds('noGrow'))) tickPopulationEndOfTurn(region);
      if (typeof refillBaseGarrisonEndOfTurn === 'function') refillBaseGarrisonEndOfTurn(region);
      if (typeof tickConstructionEndOfTurn  === 'function') tickConstructionEndOfTurn(region);
    }
  });

  const _forumBasilicaReduction = (typeof empireForumBasilicaUnrestReduction === 'function') ? empireForumBasilicaUnrestReduction() : 0;
  if (_forumBasilicaReduction > 0) actions.reduceUnrest(_forumBasilicaReduction, 'forum_basilica_synergy');

  // Romanization tick: integrate player regions, decay foreign-held ones.
  if (typeof accrueRomanization === 'function')      accrueRomanization();
  if (typeof decayForeignRomanization === 'function') decayForeignRomanization();

  // ── General passive skills (garrison, upkeep already handled above) ────────
  for (const gen of Object.values(G.generals)) {
    if (!gen || !Array.isArray(gen.skills)) continue;
    if (gen.faction) continue;              // player's generals only (G.generals is global)
    const r = R(gen.homeRegionId);
    if (!r || r.owner !== II.utils.playerKey()) continue;
    // Supply Lines / Fortress Commander: garrison infantry per turn (capped at troopCap)
    const _gcap = r.troopCap || 12;
    if (gen.skills.includes('state_t3a')) {
      r.troops = Math.min(r.troops + 3, _gcap);
    } else if (gen.skills.includes('state_t2a')) {
      r.troops = Math.min(r.troops + 1, _gcap);
    }
    // Popular Rule / People's Champion (land) · Coastal Patrols / Harbour Master
    // (admiral): unrest reduction at the home (port) region.
    const _homeOrder = II.romanization.generalUnrestRelief(gen);
    if (_homeOrder > 0) actions.reduceUnrest(_homeOrder, 'commander_home_order');
  }
  yield;
  // naval-combat: fleets docked at a friendly harbour repair their hulls (every faction's).
  if (typeof repairFleetsAtPort === 'function') repairFleetsAtPort();
  window._pendingArmyBattleId = null;
  insertTurnHeader(_turnReport);
  G.turn++;
  G.townActions  = {};
  G.townRecruits = {};
  G.townShipBuilds = {};   // naval-combat: per-turn warship build cap counter
  // Decay intel — remove stale reports after 3 turns
  for (const id of Object.keys(G.intel)) {
    const entry = G.intel[id];
    if (typeof entry === 'object') {
      entry.turnsLeft--;
      if (entry.turnsLeft <= 0) delete G.intel[id];
    }
  }
  // The agents: caught or settled in, their reports renewed; disquiet fades, walls repaired.
  II.espionage.endTurn();
  // Fog of war: expired intel shrinks AI-marker visibility next frame.
  if (typeof markFogDirty === 'function') markFogDirty();
  // Unit healing: player army units recover 1 figure per turn (not mercs); not in a plague (events-crises.js)
  if (typeof unitFigureScale === 'function' && typeof rebuildLegacyShadowsFromUnits === 'function' && !(II.crises && II.crises.holds('noHeal'))) {
    const _maxFigs = unitFigureScale();
    Object.values(G.armies).forEach(army => {
      if (!army || (army.faction && army.faction !== II.utils.playerKey())) return;
      if (!Array.isArray(army.units) || army.units.length === 0) return;
      let _healed = false;
      army.units.forEach(u => {
        if (!u || u.isMerc) return;
        const fc = Number(u.figureCount) || 0;
        const full = u.special && II.armies.unitFullFigures ? II.armies.unitFullFigures(u) : _maxFigs;   // a special's own (armies-special.js)
        if (fc > 0 && fc < full) { u.figureCount = fc + 1; _healed = true; }
      });
      if (_healed) rebuildLegacyShadowsFromUnits(army);
    });
  }

  // Wounded generals a turn nearer whole (generals.js); yours named as they return to command.
  actions.healGenerals().forEach(g => {
    if (!g.faction) log(g.name + ' has healed of his wound and takes the field again.', 'go');
  });

  // Single pass: reset per-turn flags + handle stranded armies
  Object.values(G.armies).forEach(army => {
    army.acted = false;
    army.marchCount = 0;
    army.mercHiredThisTurn = false;
    if (Array.isArray(army.recruitLevyClasses)) army.recruitLevyClasses.length = 0;

    // improved-ai Phase 1: AI field hosts are owned by the AI loop — skip them
    if (army.faction && army.faction !== II.utils.playerKey()) return;
    const homeRegion = R(army.homeRegionId);
    if (!homeRegion || homeRegion.owner === II.utils.playerKey()) return;

    if (army.locationId !== army.homeRegionId) {
      const gen = armyGeneral(army);
      const label = (gen ? gen.name + "'s army" : 'An army') + ' regroups — new muster point: ';
      _reassignArmyHomeToRome(army, label);
      return;
    }

    // Standing in its own muster city when it fell: it falls back whole to a city of yours —
    // a neighbour, else any — and musters there. It used to dissolve into that city's garrison:
    // light infantry, archers and every rank lost, cavalry past 12 with them.
    const retreat = adj(army.locationId).find(id => R(id)?.owner === II.utils.playerKey())
      || _playerSeatId();
    const gen = armyGeneral(army);
    if (retreat) {
      army.locationId = retreat;
      army.homeRegionId = retreat;
      if (gen) gen.homeRegionId = retreat;
      log((gen ? gen.name + "'s army" : 'An army') + ' falls back to ' + R(retreat).name + '.', 'wa');
      return;
    }
    if (gen) {
      gen.armyId = null;
      delete G.generals[gen.id];
    }
    log('An army has been lost — no retreat possible.', 'ba');
    delete G.armies[army.id];
  });
  // A general whose army died after his city fell is waiting in enemy hands: home with the rest.
  if (II.generals.rehomeStranded) II.generals.rehomeStranded();
  yield;
  // punic-opening: the scripted first act gets its say BEFORE the random pool,
  // so a guaranteed story beat is never crowded out by a random event.
  // The turn's one story slot (G.eventFiredThisTurn) goes in this order (events-v2.md §2.1): what was
  // held from last turn (decisions.release, above), the council (patron, opposition, Caesar, the arcs),
  // the opening, then the roll. Notices and dispatches come after it, outside the slot.
  if (typeof openingTick === 'function') openingTick();
  rollForEvent();
  checkWinCondition();
  // The sieges: lifted where the army left or the war ended; the rest a turn on — their works, the
  // battery, the breach, the garrison's nerve, the attrition (siege.js).
  if (II.siege) II.siege.tick();
  yield;

  // ── Diplomatic pact processing ──────────────────────────────────────────────
  if (G.aiPacts) {
    // Phase 6: when the diplomacy state machine is authoritative it owns pact
    // expiry (diplomacyEndOfTurnTick → diploPactExpire, with G.aiPacts kept as
    // a derived shadow). Skip the legacy decrement/delete to avoid double-
    // expiry and duplicate "pact expired" logs.
    const _diploOwnsPacts = !!(G.diplomacy && G.diplomacy.version === 1);
    if (!_diploOwnsPacts) for (const [fid, pact] of Object.entries(G.aiPacts)) {
      pact.turnsLeft--;
      if (pact.turnsLeft <= 0) {
        const _pName = (FACTION_DATA[fid] || {}).name || fid;
        log(_pName + ' pact (' + pact.type + ') has expired.', 'wa');
        delete G.aiPacts[fid];
      }
    }
    // Trade income: each partner's share of the smaller economy (diplomacy-v3.md §3.2; theirs is paid in the diplomacy tick)
    const _partners = II.diplomacy.tradePartners();
    let _tradeIncome = _partners.reduce((s, fid) => s + II.diplomacy.tradeIncome(fid), 0);
    if (window.politics && typeof politics.activeModifiers === 'function') {
      const _tpm = politics.activeModifiers().tradePactGoldMult;
      if (typeof _tpm === 'number' && _tpm !== 1) _tradeIncome = Math.floor(_tradeIncome * _tpm);
    }
    if (typeof missionUnlockEcon === 'function') {
      const _utp = missionUnlockEcon().tradePactMult;
      if (typeof _utp === 'number' && _utp !== 1) _tradeIncome = Math.floor(_tradeIncome * _utp);
    }
    // Missions: flat per-pact bonus from trade_pact_income_flat reward buff.
    if (typeof getMissionBuffValue === 'function') {
      const _flat = getMissionBuffValue('trade_pact_income_flat') || 0;
      if (_flat > 0) _tradeIncome += _partners.length * _flat;
    }
    if (_tradeIncome > 0) {
      actions.gainGold(_tradeIncome, 'trade_pact_income');
      log('Trade agreement income: +' + _tradeIncome + ' Au.', 'go');
    }
  }

  // diplomacy-subjugation §6: tribute from subjects, a share of what their cities earn
  // (subjects-bond.js, DIPLOMACY_CONSTANTS.subjectBond). Deducted from the subject's own treasury where
  // tracked, so tribute keeps vassals militarily weak through the existing
  // strain mechanics (no separate army-cap rule needed).
  // syracuse-client-trap: prune conquered subjects before collecting tribute —
  // this runs before the diplomacy tick, so the registry must be clean here too.
  if (typeof diploPruneDeadSubjects === 'function') diploPruneDeadSubjects();
  if (G.diplomacy && G.diplomacy.subjects) {
    let _tribute = 0;
    for (const sid in G.diplomacy.subjects) {
      const s = G.diplomacy.subjects[sid];
      if (!s) continue;
      const pay = II.subjects.tribute(sid);       // its rank, the switch, its markets, exempt or not (subjects-bond.js)
      if (pay <= 0) continue;
      if (s.liege === II.utils.playerKey()) {
        _tribute += pay;
        if (G.aiGold && typeof G.aiGold[sid] === 'number') G.aiGold[sid] = Math.max(0, G.aiGold[sid] - pay);
      } else if (G.aiGold) {
        // §8b: AI-liege clients pay their liege — spheres run on the same rules.
        G.aiGold[s.liege] = (G.aiGold[s.liege] || 0) + pay;
        if (typeof G.aiGold[sid] === 'number') G.aiGold[sid] = Math.max(0, G.aiGold[sid] - pay);
      }
    }
    if (_tribute > 0) {
      actions.gainGold(_tribute, 'tribute');
      log('Tribute from subjects: +' + _tribute + ' Au.', 'go');
    }
  }

  // ── Phase 4: diplomacy — establish first contact by border, then run the
  // modifier-driven opinion tick (replaces ai.js's flat per-doctrine decay).
  // Runs post-runAI so this turn's AI moves/conquests register, post-G.turn++
  // so expiry/decay use the new turn number (same point as the intel decay).
  yield;
  if (II.diplomacy && II.diplomacy.sweepContact) II.diplomacy.sweepContact();
  if (II.subjectEvents) II.subjectEvents.turnEnd();
  if (typeof diplomacyEndOfTurnTick === 'function') diplomacyEndOfTurnTick();

  yield;
  // ── Queue AI-initiated diplomatic events ─────────────────────────────────
  processAIDiplomacy();
  if (typeof ensureMissionState === 'function') ensureMissionState();
  if (typeof tickMissionCounters === 'function') tickMissionCounters();

  if (typeof treasuryStrain === 'function') {
    const st = treasuryStrain(G.gold);
    if (G.gold < 0 && st.unrestPerTurn > 0) actions.addUnrest(st.unrestPerTurn, 'bankrupt');
    if (typeof treasuryStrainApplyTier3Disband === 'function') treasuryStrainApplyTier3Disband();
  }
  yield;
  // A moment of the AI's diplomacy, a contact or a siege's turn: its reaction while the story slot is still free,
  // or a declaration told as its notice (events-reactions.js).
  if (II.reactions) II.reactions.turnEnd();
  II.marches.turnBegins();   // the long marches go on (army-marches.js)
  // Auto-save (skip if mid-battle, and once the campaign is over: Continue would open the ended one — W6)
  yield;
  if (G.phase === 'campaign' && !G.campaignOver) saveGame('auto');
  yield 'show';                                                  // (the world whole again: from here it is shown)
  refresh();
  if (II.map.paintInSteps) II.map.paintInSteps();   // what the turn changed on the map, over a few frames (map-view.js)
  // After the AI-turn replay (or immediately if replay is absent/empty), open the
  // Chronicle and fire any queued diplomatic + senate events.
  const _senateConvenes = window.politics && typeof politics.checkSenateConvenes === 'function'
    && politics.checkSenateConvenes();

  // ── The turn-start queue (campaign map v2 Phase 7) ─────────────────────────
  // The map plays its changes first (II.mapFx.whenPlayed — the same gate the
  // settlement modal uses), then the queued pop-ups one at a time: the opening's
  // scripted beat, diplomacy's proposals, the deferred events, the sitting.
  // Previously proposals and events fired in the same tick, so an event (z 360)
  // opened on top of a proposal (z 295) and the player answered them
  // back-to-front; and an opening-beat turn swallowed the rest outright.
  function _turnStartPopupOpen() {
    const ev = document.getElementById('eventscreen');
    if (ev && ev.style.display === 'flex') return true;
    // A chained proposal reopens the modal 200 ms after the last one closed; a
    // poll can land inside that gap. The chain's own state is deterministic:
    // one shown this turn, under the 3-cap, more pending → it will continue.
    const dq = G.diplomacy;
    if (dq && dq._evTurn === G.turn && (dq._evShown || 0) > 0 && (dq._evShown || 0) < 3
        && Array.isArray(dq.pending) && dq.pending.length) return true;
    const pol = document.getElementById('politics-modal-root');
    if (pol && pol.innerHTML.trim()) return true;
    if (II.dialog && II.dialog.isOpen('settlement-modal')) return true;
    if (II.cutscene && II.cutscene.isPlaying()) return true;
    if (II.mapFx && II.mapFx.moments && II.mapFx.moments.playing()) return true;
    if (G.campaignOver) return true;   // the end screen: nothing of the turn opens around it (W6)
    return false;
  }
  // Advance once the screen has been clear for two polls in a row — however long the player reads.
  // (It used to fail open after 60 s and open the next pop-up over the one still being read; a step
  // the queue never reaches is still shown by End Turn, which waits on it — decisions.js.)
  // The turn's end over, however it ends — its start queue played through, stopped, or the campaign over: End Turn is
  // yours again and the pop-ups let go (bug list W4, W9). Not for a turn a load has replaced (gen).
  function _turnOver() {
    if (gen !== _turnGen) return;
    _endTurnRunning = false;
    if (typeof setEventsDeferred === 'function') setEventsDeferred(false);
  }
  // A later step of the turn (its timer, the replay's end, its start queue) that throws: as one in its first part (W3).
  const _guard = fn => function () {
    try { return fn.apply(this, arguments); }
    catch (e) { if (gen === _turnGen) _endTurnFailed(e); else console.error(e); }
  };
  function _whenTurnStartClear(fn) {
    let clearStreak = 0;
    const poll = _guard(function () {
      if (gen !== _turnGen) return;   // (a load since: another campaign's turn — W4)
      if (G.phase !== 'campaign') { _turnOver(); return; }   // (a battle: the queue stops, End Turn free)
      clearStreak = _turnStartPopupOpen() ? 0 : clearStreak + 1;
      if (clearStreak >= 2) { fn(); return; }
      setTimeout(poll, 150);
    });
    poll();
  }
  const _afterAiTurnSequence = _guard(function () {
    // FIRST statement, before any early return below: leaving the flag set would
    // silently swallow every future event for the rest of the campaign — a worse
    // bug than the one deferral fixes. The queue below drains it.
    if (typeof setEventsDeferred === 'function') setEventsDeferred(false);
    if (gen !== _turnGen) return;   // (a load since: another campaign — W4)
    // (the campaign over — a defeat in the AI's turn: nothing of the turn's start opens over the end screen, W6)
    if (G.phase !== 'campaign' || G.campaignOver) { _turnOver(); return; }
    const gate = (window.II && II.mapFx && II.mapFx.whenPlayed)
      ? II.mapFx.whenPlayed : function (cb) { cb(); };
    gate(_guard(function () {
      if (G.phase !== 'campaign' || G.campaignOver) { _turnOver(); return; }
      // the demo's last turn played (edition.js): its end, in the next turn's place
      if (II.edition.over()) { saveGame('auto'); _turnOver(); II.endturn.showDemoEnd(); return; }
      II.audio.play('turnStart');   // the map is yours again: the replay and its changes played
      // The chronicle rail is a side drawer — it covers no pop-up, so it opens first.
      if (typeof openChroniclePopup === 'function') openChroniclePopup();
      const steps = [
        // the turn's moments on the map first, everything else after them (map-fx-moments.js): a wall breached, the
        // camera there as it falls; the earth shaking, and its card
        function () { if (II.mapFx && II.mapFx.moments) II.mapFx.moments.playTurn(); },
        // punic-opening: the scripted beat is shown HERE, not inside the end-turn
        // logic — a popup opened mid-pipeline is overwritten by rollForEvent and
        // then buried under the AI-replay overlay, so the player never sees it.
        function () { if (typeof openingShowPending === 'function') openingShowPending(); },
        // a city taken as the turn ended (one that starved): how to take it, first
        function () { if (typeof showPendingSettlementOnCampaign === 'function') showPendingSettlementOnCampaign(0); },
        // the scenes kept from the end of the turn (a war on you, a rising: cutscene.js), before their notices
        function () { if (II.cutscene) II.cutscene.playQueued(); },
        function () { if (typeof showNextDiploEvent === 'function') showNextDiploEvent(); },
        function () { if (typeof drainDeferredEvents === 'function') drainDeferredEvents(); },
        // a subject's event, when no other story came: last of them, so the gold is what you have to answer it (events-subjects.js)
        function () { if (II.subjectEvents) II.subjectEvents.tick(); },
        function () { if (_senateConvenes && window.politics) politics.runSenateConvene(); },
      ];
      let i = 0;
      // End Turn waits until this has played through (W4): a quick second turn would run into it.
      const next = _guard(function () {
        if (gen !== _turnGen) return;
        if (G.phase !== 'campaign' || G.campaignOver) { _turnOver(); return; }
        // the turn's start played through: saved again, so a load starts the turn clean — after its replay, its battles,
        // its scenes and its offers (the save above is taken halfway through the AI's turn: bug list W13)
        if (i >= steps.length) { saveGame('auto'); _turnOver(); return; }
        steps[i++]();
        _whenTurnStartClear(next);
      });
      next();
    }));
  });
  setTimeout(_guard(function () {
    if (gen !== _turnGen) return;   // (a load since: another campaign — W4)
    // (not the campaign any more: the turn's pop-ups let go all the same, or they wait for ever — W9)
    if (G.phase !== 'campaign') { if (II.aiReplay) II.aiReplay.expect(false); _turnOver(); return; }
    const t0 = performance.now();
    const go = _guard(function () {
      if (gen !== _turnGen) return;
      // the turn's map still being laid out: its camera would cut the steps short (a page hidden meanwhile paints none)
      if (II.map.inSteps && II.map.inSteps() && performance.now() - t0 < 1500) { setTimeout(go, 16); return; }
      if (G.phase !== 'campaign') { if (II.aiReplay) II.aiReplay.expect(false); _turnOver(); return; }
      if (typeof II !== 'undefined' && II.aiReplay) {
        II.aiReplay.start(window._aiReplayQueue || [], _afterAiTurnSequence);
      } else {
        _afterAiTurnSequence();
      }
    });
    // the coming turn's scenes made first (cutscene.js): those kept for the turn start, and the sieges your
    // armies could begin — so each opens on its picture at once, not after seconds of drawing on a phone. The
    // living map holds the AI's moves for their replay meanwhile (expected since runAI above: map-fx-changes.js).
    if (II.cutscene && II.cutscene.prepareTurn) {
      II.cutscene.prepareTurn(II.armies.likelySieges ? II.armies.likelySieges() : []).then(go, go);
    } else go();
  }), 280);
}

// Checks if the player has won or lost
function checkWinCondition() {
  // CITY-AS-REGION model: regions are now cities. A "province" is owned by
  // Rome iff Rome holds its capital city. The win threshold WIN_REGIONS now
  // measures owned provinces (36 of 55), not cities.
  const ownedProvinces = countOwnedProvinces(II.utils.playerKey());
  const ownedCities    = playerRegions().length;
  const _homeProv = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : 'rome';
  const capitalCity = (typeof provinceCapital === 'function') ? provinceCapital(_homeProv) : null;

  if (G.campaignOver) return;   // decided already: its end screen is up (W6)
  // Win
  if (ownedProvinces >= WIN_REGIONS) {
    G.campaignOver = 'won';
    const _arcLine = (window.politicsArcs && politicsArcs.endLine) ? politicsArcs.endLine() : '';
    _endWithScene(true, 'After ' + G.turn + ' turns, ' + II.flavour.playerName() + ' rules ' + ownedProvinces + ' provinces. ' + II.flavour.t('endWinLine') + (_arcLine ? ' ' + _arcLine : ''));
    return;
  }

  // Capital lost — severe crisis but NOT instant death (player capital follows campaign faction)
  if (capitalCity && capitalCity.owner !== II.utils.playerKey() && !G.capitalLost) {
    G.capitalLost = true;
    G.stats.battlesLost++;
    const _was = { gold: G.gold, we: G.warExhaustion, unrest: G.unrest };
    G.gold          = Math.max(0, Math.floor(G.gold * 0.4));
    G.warExhaustion = Math.min(50, G.warExhaustion + 20);
    actions.addUnrest(40, 'capital_lost');
    const _capNm = capitalCity.name || 'Capital';
    log(_capNm + ' has fallen! The treasury is raided, the realm in uproar.', 'ba', 'war');
    II.topbar.hint('Fight on: retake ' + _capNm + ' or conquer enough to forge a new empire.');
    recordMilestone(_capNm + ' has fallen!', 9);   // L3 chronicle
    const _fall = { id: capitalCity.id, by: capitalCity.owner, gold: _was.gold - G.gold, we: G.warExhaustion - _was.we, unrest: G.unrest - _was.unrest };
    // taken by a power: A City Lost, its capital version (events-reactions.js); a rising's: the crisis card
    if (!(II.reactions && II.reactions.capitalFallen(_fall))) showCapitalCrisis(_fall);
    return;
  }

  // Capital recaptured
  if (capitalCity && capitalCity.owner === II.utils.playerKey() && G.capitalLost) {
    G.capitalLost = false;
    actions.reduceUnrest(15, 'capital_recaptured');
    const _cn = capitalCity.name || 'Capital';
    log(_cn + ' recaptured! The heartland endures.', 'go', 'war');
    recordMilestone(_cn + ' retaken', 8);   // L3 chronicle
  }

  // True defeat — no cities left
  if (ownedCities === 0) {
    G.campaignOver = 'lost';
    if (II.aiReplay && II.aiReplay.active()) _stopTheTurn();   // (lost in the AI's turn: its replay goes, W6)
    _endWithScene(false, 'Every province has fallen. ' + II.flavour.playerName() + ' is no more.', capitalCity && capitalCity.owner);
  }
}

/** The campaign's end: its scene first (cutscene.js: the people's own victory, or the exodus before whoever took
 *  the capital), then the end screen; at once if the scenes are off. */
function _endWithScene(won, message, takenBy) {
  if (!II.cutscene || !II.cutscene.isEnabled()) { showEndScreen(won, message); return; }
  const pk = II.utils.playerKey();
  II.cutscene.play(won ? 'won' : 'lost', won ? { you: pk } : { you: pk, them: takenBy && takenBy !== pk ? takenBy : null },
    () => showEndScreen(won, message, true));
}

// Count provinces a faction owns (a province is "owned" if the faction holds
// its capital city). Used by win condition and progress display.
const WAR_EXHAUSTION_DECAY = 2;   // [TWEAK] war exhaustion that fades each turn

/** Next end turn's war exhaustion as things stand: { rows: [{ label, value }], delta } — the fade,
 *  then the council's pull (politics.activeModifiers), as _runEndTurnLogic applies them. */
function warExhaustionForecast() {
  const we = G.warExhaustion || 0, rows = [];
  let after = Math.max(0, we - WAR_EXHAUSTION_DECAY);
  if (after !== we) rows.push({ label: 'Recovery', value: after - we });
  const pm = (window.politics && politics.hasCouncil() && G.politics) ? politics.activeModifiers() : null;
  if (pm && pm.warExhaustionPerTurn) {
    const was = after;
    after = Math.max(0, Math.min(50, after + pm.warExhaustionPerTurn));
    if (after !== was) rows.push({ label: 'Politics', value: after - was });
  }
  return { rows, delta: after - we };
}

function countOwnedProvinces(factionId) {
  let count = 0;
  // diplomacy-subjugation §8: for the player, a province whose capital is held
  // by a subject (vassal/client with the player as liege) counts too — vassal empires
  // are a real victory path.
  const S = (factionId === II.utils.playerKey() && G.diplomacy && G.diplomacy.subjects) ? G.diplomacy.subjects : null;
  for (const [, group] of Object.entries(PROVINCE_GROUPS)) {
    const cap = R(group.capitalId);
    if (!cap) continue;
    if (cap.owner === factionId) { count++; continue; }
    if (S && S[cap.owner] && S[cap.owner].liege === II.utils.playerKey()) count++;
  }
  return count;
}

/** The capital's fall: a decision in the save, so it waits for the AI's replay and survives a reload. */
function showCapitalCrisis(a) {
  II.decisions.open('capital_fallen', a);
}
II.decisions.define('capital_fallen', { prio: 5, build: a => {
  const cap = R(a.id), name = (cap && cap.name) || 'Your capital';
  const fd = typeof FACTION_DATA !== 'undefined' ? FACTION_DATA[a.by] : null;
  return {
    fid: fd && a.by !== 'neutral' ? a.by : null,
    eyebrow: II.flavour.has('senate') ? name + ' capta' : 'Your capital',
    title: name + ' Has Fallen',
    type: 'bad',
    body: (fd && a.by !== 'neutral' ? fd.name + ' holds ' : 'Rebels hold ') + name + '. Take it back, or hold ' + WIN_REGIONS + ' provinces and forge an empire without it.',
    effects: [
      a.gold > 0 && { type: 'gold_flat', params: { amount: -a.gold, where: 'The treasury is raided' } },
      a.unrest > 0 && { type: 'unrest_delta', params: { amount: a.unrest } },
      a.we > 0 && { type: 'war_exhaustion_delta', params: { amount: a.we } },
    ],
    link: { label: 'Show ' + name, go: () => { if (II.alerts && II.alerts.focus) II.alerts.focus(a.id); } },
    okLabel: 'Fight on',
  };
} });

// ── Campaign stats + milestone chronicle (L3) ──────────────────────────────
// docs/features/end-stats-screen.md. Additive + guarded — no SAVE_VERSION bump.

/** Back-fill any missing G.stats fields (old saves). Mirrors ensureMissionState. */
function ensureStatsState() {
  if (!G.stats || typeof G.stats !== 'object') G.stats = {};
  const s = G.stats;
  const nums = ['battlesWon', 'battlesLost', 'regionsConquered', 'regionsLost', 'turnCount',
                'goldEarned', 'goldSpent', 'warsDeclared', 'subjectsTaken', 'peakIncome'];
  for (const k of nums) if (typeof s[k] !== 'number') s[k] = 0;
  if (!Array.isArray(s.milestones)) s.milestones = [];
  if (!s._milestoneFlags || typeof s._milestoneFlags !== 'object') s._milestoneFlags = {};
}

/** Append a campaign milestone (curated chronicle, oldest-first). Capped at 60. */
function recordMilestone(text, weight) {
  ensureStatsState();
  G.stats.milestones.push({ turn: (G && G.turn) || 1, text: text, weight: weight || 1 });
  if (G.stats.milestones.length > 60) G.stats.milestones.shift();
}

/** Append a once-only milestone, guarded by a named flag (thresholds, first blood). */
function recordMilestoneOnce(flag, text, weight) {
  ensureStatsState();
  if (G.stats._milestoneFlags[flag]) return;
  G.stats._milestoneFlags[flag] = true;
  recordMilestone(text, weight);
}

// The end screen (showEndScreen) is endturn-screen.js.

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.endturn = Object.assign(II.endturn || {}, {
  run:                  _runEndTurnLogic,
  saveGame:             saveGame,
  loadGame:             loadGame,
  loadGameFromTitle:    loadGameFromTitle,
  deleteSave:           deleteSave,
  refreshContinueButton: refreshContinueButton,
  slots:                SAVE_SLOTS,
  saveInfo:             getSaveInfo,
  difficultyLabel:      _difficultyLabel,
  warExhaustionForecast: warExhaustionForecast,
});
