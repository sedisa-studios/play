// ── MODALS (overlays, popovers, panels) ──────────────────────────────────────
//
// Lifecycle for the popup/panel windows that fly over the main game UI.
// Each modal exposes open/close (and update where applicable). Most of these
// modals operate on armies, which is why they used to live with army code.
//
// Sections:
//   1. Factions modal      — setFactionsModalTab, openFactionsModal,
//                            closeFactionsModal
//   2. Deploy modal        — deployArmy (opens), updateDeployUI, closeDeployModal
//   3. Transfer modal      — openArmyTransfer, openCityToArmyTransfer,
//                            openGarrisonExchange, openCityReinforce, _openTxModal,
//                            updateTransferUI, closeTransferModal

//   4. Mercenary picker    — openMercPicker, closeMercPicker
//   5. CAB unit detail     — openCabUnitDetailPanel, closeCabUnitDetailPanel (→ the unit stat panel)
//
// External callers:
//   HTML onclick handlers (deploy/transfer buttons, faction-modal tabs, etc.)
//   actions.js wires the top-level Realm button.
//
// Dependencies (resolved at runtime):
//   data.js   : FACTION_DATA, MERC_POOL, TROOP_TREES
//   utils.js  : R, adj, fac, playerCampaignFactionId
//   state.js  : G
//   armies.js : confirmDeployArmy, confirmTransfer, hireMercenaries (called from buttons)
//   troop-trees.js: getTroopTree, getFactionUnitStats
//   topbar/log: log, refresh
// ─────────────────────────────────────────────────────────────────────────────
// Diplomacy left Strategy for a panel of its own (diplomacy-ui.js). A request for its old tab — or the
// retired Factions tab — opens that panel instead, on the power a caller put in _diploSelectedFaction.
const _isDiplomacyTab = id => id === 'diplomacy' || id === 'factions';

window.setFactionsModalTab = function(tabId) {
  if (_isDiplomacyTab(tabId)) {
    if (II.diplomacyUi) II.diplomacyUi.open(window._diploSelectedFaction);
    return;
  }
  // Strategy is the Realm now (realm-ui.js): Overview and Army. Every retired tab still answers —
  // Military, Doctrine and the older Armies / Navy / Troops / Navy tree all land on Army.
  const ARMY = { army: 1, military: 1, doctrine: 1, armies: 1, navy: 1, troops: 1, navytree: 1 };
  const active = ARMY[tabId] ? 'army' : 'overview';
  const panes = { overview: document.getElementById('factions-tabcontent-overview'), army: document.getElementById('factions-tabcontent-army') };
  if (!panes.overview) return;
  Object.keys(panes).forEach(k => { if (panes[k]) panes[k].hidden = k !== active; });
  // The look of the chosen tab is the stylesheet's (`.ii-tabs__tab[aria-selected="true"]`, components.css).
  document.querySelectorAll('#factions-modal [data-realm-tab]').forEach(b =>
    b.setAttribute('aria-selected', b.getAttribute('data-realm-tab') === active ? 'true' : 'false'));
  if (II.realm) II.realm.render();
};

window.openFactionsModal = function(tabId) {
  if (_isDiplomacyTab(tabId)) { setFactionsModalTab(tabId); return; }
  const modal = document.getElementById('factions-modal');
  if (!modal) return;
  modal.classList.add('ii-modal--open');
  // No tab named means the Overview: the Realm answers "how am I doing" first.
  setFactionsModalTab(tabId || 'overview');
  if (II.realm) II.realm.watchFit();
  if (II.nav) II.nav.registerLayer('strategy:modal', {
    priority: II.nav.NAV_PRI.MODAL,
    group: 'panel',
    isOpen: () => { const m = document.getElementById('factions-modal'); return !!(m && m.classList.contains('ii-modal--open')); },
    close: window.closeFactionsModal,
    label: 'The Realm',
  });
};

window.closeFactionsModal = function() {
  const modal = document.getElementById('factions-modal');
  if (modal) modal.classList.remove('ii-modal--open');
  if (II.realm) II.realm.unwatchFit();
  if (II.help && II.help.hide) II.help.hide();
  if (II.nav) II.nav.unregisterLayer('strategy:modal');
};

window._deployRegionId = null;

/** Every man in a city's garrison, of any class, its people's specials too (a general needs three). */
function garrisonMen(r) {
  return II.dialog.garrisonCards(r).reduce((s, c) => s + c[1], 0);
}
/** The men a garrison can send out (deploy, reinforce): all but one heavy infantry, who holds the city. */
function garrisonSpare(r) {
  return garrisonMen(r) - Math.min(1, r.troops || 0);
}

/** Match confirmDeployArmy comp shape so computeArmyUpkeepGold preview matches post-deploy bill.
 *  `sp`, `spN`: a people's special going with it (its own upkeep, armies-special.js). */
function _previewDeployArmyForUpkeep(light, inf, cav, arc, homeRegionId, sp, spN) {
  const army = {
    homeRegionId: homeRegionId,
    locationId: homeRegionId,
    comp: {
      heavy: { t1: Math.max(0, inf), t2: 0, t3: 0 },
      light: { t1: Math.max(0, light), t2: 0, t3: 0 },
      cav: { t1: Math.max(0, cav), t2: 0, t3: 0 },
      arc: { t1: Math.max(0, arc), t2: 0, t3: 0 },
    },
    troops: Math.max(0, inf),
    lightInf: Math.max(0, light),
    cavalry: Math.max(0, cav),
    archers: Math.max(0, arc),
  };
  if (sp && spN > 0) {
    army.comp[sp.cls].t1 += spN;
    army.units = Array.from({ length: spN }, () => ({ cls: sp.cls, tier: 1, special: sp.id }));
  }
  return army;
}

window.deployArmy = function(regionId) {
  const region = R(regionId);
  if (!region || region.owner !== II.utils.playerKey()) return;
  if (garrisonSpare(region) < 1) { II.topbar.hint('No troops to spare in ' + region.name + '.'); return; }

  window._deployRegionId = regionId;
  const maxLight = region.lightInf || 0;
  const maxInf = Math.max(0, (region.troops || 0) - 1);
  const maxCav = region.cavalry || 0;
  const maxArc = region.archers || 0;

  const lightS = document.getElementById('deploy-light');
  lightS.max = maxLight; lightS.value = Math.round(maxLight * 0.5);
  const infS = document.getElementById('deploy-inf');
  infS.max = maxInf; infS.value = Math.max(1, Math.round(maxInf * 0.5));
  const cavS = document.getElementById('deploy-cav');
  cavS.max = maxCav; cavS.value = Math.round(maxCav * 0.5);
  const arcS = document.getElementById('deploy-arc');
  arcS.max = maxArc; arcS.value = Math.round(maxArc * 0.5);

  document.getElementById('dep-light-row').hidden = !(maxLight > 0);
  document.getElementById('dep-inf-row').hidden = !(maxInf > 0);
  document.getElementById('dep-cav-row').hidden = !(maxCav > 0);
  document.getElementById('dep-arc-row').hidden = !(maxArc > 0);
  // the people's special in the garrison, by its own row (armies-special.js): as many as an army may hold
  const sp = II.armies.specialOf ? II.armies.specialOf(II.utils.playerKey()) : null;
  const maxSp = sp ? Math.min(II.armies.garrisonSpecialCount(region, sp.id), sp.recruit.perArmy) : 0;
  const spRow = sp ? _depSpecialRow(sp) : document.getElementById('dep-sp-row');
  if (spRow) {
    const s = document.getElementById('deploy-sp');
    if (s) { s.max = maxSp; s.value = Math.round(maxSp * 0.5); }
    spRow.hidden = !(maxSp > 0);
  }
  // The garrison → the army it becomes, under the general stationed here if there is one.
  const modal = document.getElementById('army-deploy-modal');
  const gen = (typeof getGeneralAtRegion === 'function') ? getGeneralAtRegion(regionId) : null;
  const route = modal.querySelector('[data-dlg-route]');
  if (route) route.innerHTML = II.dialog.routeHtml(
    { k: 'From the garrison of', name: region.name, tile: { town: region.id } },
    gen ? { k: 'A new army under', name: gen.name, tile: { gen: gen.id } }
        : { k: 'A new army', name: 'without a general', tile: { glyph: 'vexillum' } });
  II.dialog.open(modal, { label: 'Deploy army', onClose: () => { window._deployRegionId = null; } });
  updateDeployUI();
};

window.updateDeployUI = function() {
  const region = R(window._deployRegionId);
  if (!region) return;
  const lightEl = document.getElementById('deploy-light');
  const infEl = document.getElementById('deploy-inf');
  const cavEl = document.getElementById('deploy-cav');
  const arcEl = document.getElementById('deploy-arc');
  const maxStacks = (typeof getArmyMaxUnitStacks === 'function')
    ? getArmyMaxUnitStacks()
    : ((typeof COMBAT_CONSTANTS !== 'undefined' && COMBAT_CONSTANTS && COMBAT_CONSTANTS.maxUnitStacksPerArmy) || 20);
  let lightC = parseInt(lightEl.value) || 0;
  let infC = parseInt(infEl.value) || 0;
  let cavC = parseInt(cavEl.value) || 0;
  let arcC = parseInt(arcEl.value) || 0;
  if (lightC + infC + cavC + arcC > maxStacks) {
    let rem = maxStacks;
    lightC = Math.min(lightC, rem); rem -= lightC;
    infC = Math.min(infC, rem); rem -= infC;
    cavC = Math.min(cavC, rem); rem -= cavC;
    arcC = Math.min(arcC, rem);
    lightEl.value = String(lightC);
    infEl.value = String(infC);
    cavEl.value = String(cavC);
    arcEl.value = String(arcC);
  }
  const men = lightC + infC + cavC + arcC;
  // the special's row, when it shows: a place in the army each
  const sp = II.armies.specialOf ? II.armies.specialOf(II.utils.playerKey()) : null;
  const spRow = document.getElementById('dep-sp-row'), spEl = document.getElementById('deploy-sp');
  let spC = sp && spRow && !spRow.hidden && spEl ? (parseInt(spEl.value) || 0) : 0;
  if (spC > maxStacks - men) { spC = Math.max(0, maxStacks - men); spEl.value = String(spC); }
  if (sp && spRow && !spRow.hidden) {
    document.getElementById('dv-sp').textContent = spC;
    document.getElementById('gr-sp').textContent = II.armies.garrisonSpecialCount(region, sp.id) - spC;
    II.dialog.setCardCount(spRow.querySelector('.dlg-unit'), spC);
  }
  document.getElementById('dv-light').textContent = lightC;
  document.getElementById('dv-inf').textContent = infC;
  document.getElementById('dv-cav').textContent = cavC;
  document.getElementById('dv-arc').textContent = arcC;
  document.getElementById('gr-light').textContent = (region.lightInf||0) - lightC;
  document.getElementById('gr-inf').textContent = region.troops  - infC;
  document.getElementById('gr-cav').textContent = region.cavalry - cavC;
  document.getElementById('gr-arc').textContent = (region.archers||0) - arcC;
  // Each row's card shows what goes with the army, as the tray will.
  const modal = document.getElementById('army-deploy-modal');
  [['dep-light-row', lightC], ['dep-inf-row', infC], ['dep-cav-row', cavC], ['dep-arc-row', arcC]].forEach(([rid, n]) =>
    II.dialog.setCardCount(modal.querySelector('#' + rid + ' .dlg-unit'), n));
  const ico = II.dialog.ico;
  let upkeepHtml = '';
  if (men + spC > 0 && typeof computeArmyUpkeepGold === 'function' && window._deployRegionId) {
    const preview = _previewDeployArmyForUpkeep(lightC, infC, cavC, arcC, window._deployRegionId, sp, spC);
    const up = computeArmyUpkeepGold(preview);
    upkeepHtml = '<span class="dlg-summary__item">' + ico('aureus') + 'Upkeep <b>' + up + '</b> Au/turn</span>'
      + '<span class="dlg-summary__note">The four cheapest stacks in an army pay no upkeep.</span>';
  }
  const lightShown = !document.getElementById('dep-light-row').hidden;
  document.getElementById('deploy-summary').innerHTML =
    '<span class="dlg-summary__item">' + ico('cohors') + 'Deploying <b>' + (lightShown ? lightC + 'l ' : '') + infC + 'i ' + cavC + 'c ' + arcC + 'a' + (spC ? ' ' + spC + '★' : '') + '</b></span>'
    + upkeepHtml;
  const b = document.getElementById('deploy-confirm-btn');
  if (b) b.disabled = (men + spC === 0);
};

window.closeDeployModal = function() {
  II.dialog.close('army-deploy-modal');
  window._deployRegionId = null;
};

window.openArmyTransfer = function(armyId) {
  const army = G.armies[armyId];
  if (!army) return;
  const loc = R(army.locationId);
  if (!loc) return;
  const gen = armyGeneral(army);
  // a class's row leaves out its specials: they move by their own row (_txSpecial)
  const KEY = { heavy: 'troops', light: 'lightInf', cav: 'cavalry', arc: 'archers' };
  const less = k => (army[k] || 0) - (army.units || []).filter(u => u && u.special && KEY[u.cls] === k).length;
  window._txState = {
    mode: 'army_to_city', srcId: armyId, dstId: loc.id,
    srcLabel: 'Army of ' + (gen?.name || loc.name),
    dstLabel: loc.name + ' garrison',
    maxLight: less('lightInf'), maxInf: less('troops'), maxCav: less('cavalry'), maxArc: less('archers'),
    actionLabel: 'Transfer to City', titleLabel: 'Transfer Units to City',
  };
  _openTxModal(false);
};

window.openCityToArmyTransfer = function(armyId) {
  const army = G.armies[armyId];
  if (!army) return;
  const loc = R(army.locationId);
  if (!loc || loc.owner !== II.utils.playerKey()) {
    II.topbar.hint('Army must be in ' + II.flavour.adj('a') + ' city to pull from garrison.'); return;
  }
  if (typeof regionIsPacifying === 'function' && regionIsPacifying(loc)) {
    II.topbar.hint(loc.name + ' is locked: hold more of its resistance before drawing on its garrison.'); return;
  }
  const gen = armyGeneral(army);
  window._txState = {
    mode: 'city_to_army', srcId: loc.id, dstId: armyId,
    srcLabel: loc.name + ' garrison',
    dstLabel: 'Army of ' + (gen?.name || II.flavour.playerName()),
    maxLight: loc.lightInf||0, maxInf: Math.max(0, (loc.troops||0) - 1),
    maxCav: loc.cavalry||0, maxArc: loc.archers||0,
    actionLabel: 'Add to Army', titleLabel: 'Pull from Garrison',
    armyStackCapRemaining: (typeof armyUnitStackCapacityRemaining === 'function')
      ? armyUnitStackCapacityRemaining(army)
      : 20,
  };
  _openTxModal(false);
};

// Garrison ⇄ (the dock's command): one dialog both ways. It opens on sending troops to the
// garrison — on taking them when the army has none to send — and its arrow turns the way round.
window.openGarrisonExchange = function(armyId) {
  const army = G.armies[armyId];
  if (!army) return;
  const has = (army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0) > 0;
  if (!has && II.armyUi.canPullGarrison(army)) window.openCityToArmyTransfer(armyId);
  else window.openArmyTransfer(armyId);
};

// The town reinforced: how exposed it is (its land borders with towns not yours — a sea is no border) and its walls.
function _reinforceNote(t) {
  const pk = II.utils.playerKey();
  const enemy = adj(t.id).filter(id => { const r = R(id); return r && !isSeaZone(id) && r.owner !== pk; }).length;
  const threat = enemy === 0 ? ['safe', 'Safe — no enemy borders']
               : enemy === 1 ? ['warn', 'Low threat — 1 enemy border']
               : ['loss', 'High threat — ' + enemy + ' enemy borders'];
  return '<span class="dlg-route__threat dlg-route__threat--' + threat[0] + '">' + threat[1] + '</span>'
    + (t.fort > 0 ? ' · ' + II.dialog.ico('turris') + 'walls ' + t.fort : '');
}

window.openCityReinforce = function(fromId, toId) {

  const from = R(fromId), to = R(toId);
  if (!from || !to) return;
  window._txState = {
    mode: 'city_to_city', srcId: fromId, dstId: toId,
    srcLabel: from.name, dstLabel: to.name, dstNote: _reinforceNote(to),
    maxLight: from.lightInf||0, maxInf: Math.max(0, (from.troops||0)-1),
    maxCav: from.cavalry||0, maxArc: from.archers||0,
    actionLabel: 'Reinforce', titleLabel: 'Reinforce Province',
  };
  _openTxModal(false);
};

// A people's special has its own row (docs/features/Implemented/unique-units.md): how many may move this
// way — the giver's, as far as the receiver has room for them.
function _txSpecial(s) {
  const A = II.armies, sp = A.specialOf ? A.specialOf(II.utils.playerKey()) : null;
  if (!sp) return { sp: null, max: 0 };
  const rq = sp.recruit, inCity = id => A.garrisonSpecialCount(R(id), sp.id), roomIn = id => Math.max(0, rq.perGarrison - inCity(id));
  let max = 0;
  if (s.mode === 'army_to_city') max = Math.min(A.armySpecialCount(G.armies[s.srcId], sp.id), roomIn(s.dstId));
  else if (s.mode === 'city_to_army') max = Math.min(inCity(s.srcId), Math.max(0, rq.perArmy - A.armySpecialCount(G.armies[s.dstId], sp.id)));
  else if (s.mode === 'city_to_city') max = Math.min(inCity(s.srcId), roomIn(s.dstId));
  return { sp, max };
}
// A special's row in a move dialog (transfer, deploy), made once under the class rows, in their markup.
// o: { after (the row it follows), row, slider, value, keepHtml, on (the dialog's update) }
function _specialRow(sp, o) {
  let row = document.getElementById(o.row);
  if (!row) {
    const prev = document.getElementById(o.after);
    if (!prev || !prev.parentNode) return null;
    row = document.createElement('div');
    row.id = o.row; row.className = 'dlg-move'; row.hidden = true;
    prev.parentNode.insertBefore(row, prev.nextSibling);
  }
  if (row.getAttribute('data-sp') !== sp.id) {
    row.setAttribute('data-sp', sp.id);
    row.innerHTML = '<span class="dlg-unit" data-art="unit" data-cls="' + sp.cls + '" data-special="' + sp.id + '" data-n="0"><span class="dlg-unit__n">0</span></span>'
      + '<div class="dlg-move__main"><div class="dlg-move__head"><span>' + escapeHtml(sp.name) + '</span><b id="' + o.value + '">0</b></div>'
      + '<input type="range" id="' + o.slider + '" class="range-slider" min="0" max="0" value="0" oninput="' + o.on + '()">'
      + '<div class="dlg-move__keep">' + o.keepHtml + '</div></div>';
  }
  return row;
}
const _txSpecialRow = sp => _specialRow(sp, { after: 'tx-arc-row', row: 'tx-sp-row', slider: 'tx-sp', value: 'tv-sp',
  on: 'updateTransferUI', keepHtml: '<span id="tk-sp">—</span> stay behind' });
const _depSpecialRow = sp => _specialRow(sp, { after: 'dep-arc-row', row: 'dep-sp-row', slider: 'deploy-sp', value: 'dv-sp',
  on: 'updateDeployUI', keepHtml: 'The garrison keeps <span id="gr-sp">—</span>' });

function _openTxModal(defaultMax) {
  const s = window._txState; if (!s) return;
  const modal = document.getElementById('transfer-modal');
  const title = modal.querySelector('[data-dlg-title]');
  if (title) title.innerHTML = II.dialog.ico('cohors', 'ii-modal__glyph') + escapeHtml(s.titleLabel);
  document.getElementById('tx-confirm-btn').textContent = s.actionLabel;
  // Who gives → who receives: a city by its town, an army by its general.
  const end = (isArmy, id, label, k, note) => {
    const g = isArmy && G.armies[id] ? armyGeneral(G.armies[id]) : null;
    return { k, name: label, note, tile: isArmy ? (g ? { gen: g.id } : { glyph: 'vexillum' }) : { town: id } };
  };
  // Between an army and the garrison it stands in, the arrow turns the way round
  // (openGarrisonExchange): taking needs troops in the garrison, sending troops in the army.
  const army = G.armies[s.mode === 'army_to_city' ? s.srcId : s.dstId];
  let swap = null;
  if (army && s.mode === 'army_to_city' && II.armyUi.canPullGarrison(army)) swap = 'Take troops from the garrison instead';
  else if (army && s.mode === 'city_to_army' && (army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0) > 0) swap = 'Send troops to the garrison instead';
  const route = modal.querySelector('[data-dlg-route]');
  if (route) route.innerHTML = II.dialog.routeHtml(
    end(s.mode === 'army_to_city', s.srcId, s.srcLabel, 'From'),
    end(s.mode === 'city_to_army', s.dstId, s.dstLabel, 'To', s.dstNote), swap);
  if (!modal._txSwapBound) {
    modal._txSwapBound = true;
    modal.addEventListener('click', e => {
      const st = window._txState;
      if (!st || !(e.target.closest && e.target.closest('[data-dlg-swap]'))) return;
      if (st.mode === 'army_to_city') window.openCityToArmyTransfer(st.srcId);
      else if (st.mode === 'city_to_army') window.openArmyTransfer(st.dstId);
    });
  }

  const setSlider = (id, rowId, max) => {
    const sl = document.getElementById(id), row = document.getElementById(rowId);
    sl.max = max; sl.value = defaultMax ? max : Math.round(max*0.5);
    row.hidden = !(max > 0);
  };
  setSlider('tx-light','tx-light-row', s.maxLight||0);
  setSlider('tx-inf',  'tx-inf-row',   s.maxInf);
  setSlider('tx-cav',  'tx-cav-row',   s.maxCav);
  setSlider('tx-arc',  'tx-arc-row',   s.maxArc);
  const spx = _txSpecial(s);
  s.maxSp = spx.max;
  if (spx.sp && _txSpecialRow(spx.sp)) setSlider('tx-sp', 'tx-sp-row', spx.max);
  else { const r = document.getElementById('tx-sp-row'); if (r) r.hidden = true; }
  II.dialog.open(modal, { label: s.titleLabel, onClose: () => { window._txState = null; } });
  updateTransferUI();
}

window.updateTransferUI = function() {
  const s = window._txState; if (!s) return;
  let light = parseInt(document.getElementById('tx-light').value)||0;
  let inf   = parseInt(document.getElementById('tx-inf').value)||0;
  let cav   = parseInt(document.getElementById('tx-cav').value)||0;
  let arc   = parseInt(document.getElementById('tx-arc').value)||0;
  if (s.mode === 'city_to_army' && Number.isFinite(s.armyStackCapRemaining)) {
    const capTot = Math.max(0, s.armyStackCapRemaining);
    if (light + inf + cav + arc > capTot) {
      let rem = capTot;
      const l = Math.min(light, rem); rem -= l;
      const i = Math.min(inf, rem); rem -= i;
      const c = Math.min(cav, rem); rem -= c;
      const a = Math.min(arc, rem);
      document.getElementById('tx-light').value = String(l);
      document.getElementById('tx-inf').value = String(i);
      document.getElementById('tx-cav').value = String(c);
      document.getElementById('tx-arc').value = String(a);
      light = l; inf = i; cav = c; arc = a;
    }
  }
  // the special's row, when the player's people have one and it shows: a place in the army each
  const spRow = document.getElementById('tx-sp-row'), spEl = document.getElementById('tx-sp');
  let sp = spRow && !spRow.hidden && spEl ? (parseInt(spEl.value) || 0) : 0;
  if (sp && s.mode === 'city_to_army' && Number.isFinite(s.armyStackCapRemaining)) {
    const left = Math.max(0, s.armyStackCapRemaining - (light + inf + cav + arc));
    if (sp > left) { sp = left; spEl.value = String(sp); }
  }
  if (spRow && !spRow.hidden) {
    document.getElementById('tv-sp').textContent = sp;
    document.getElementById('tk-sp').textContent = (s.maxSp || 0) - sp;
    II.dialog.setCardCount(spRow.querySelector('.dlg-unit'), sp);
  }
  document.getElementById('tv-light').textContent = light;
  document.getElementById('tv-inf').textContent   = inf;
  document.getElementById('tv-cav').textContent   = cav;
  document.getElementById('tv-arc').textContent   = arc;
  // A city always keeps one heavy infantry back (its max is troops − 1), so count it in.
  const ti = (s.mode === 'city_to_city' || s.mode === 'city_to_army') ? 1 : 0;
  document.getElementById('tk-light').textContent = (s.maxLight||0) - light;
  document.getElementById('tk-inf').textContent   = s.maxInf - inf + ti;
  document.getElementById('tk-cav').textContent   = s.maxCav - cav;
  document.getElementById('tk-arc').textContent   = s.maxArc - arc;
  const modal = document.getElementById('transfer-modal');
  [['tx-light-row', light], ['tx-inf-row', inf], ['tx-cav-row', cav], ['tx-arc-row', arc]].forEach(([rid, n]) =>
    II.dialog.setCardCount(modal.querySelector('#' + rid + ' .dlg-unit'), n));
  // Into a city of yours still resisting (settlement.js, resistance v2): what its garrison alone makes of it, with these
  // men, once the army marches on: held, or its toll and its chance to rise.
  const occCity = (s.mode === 'army_to_city' || s.mode === 'city_to_city') ? R(s.dstId) : null;
  const left = occCity && II.settlement ? II.settlement.units(occCity, true) + light + inf + cav + arc + sp : 0;
  const occ = occCity && II.settlement && II.settlement.ifHeldBy ? II.settlement.ifHeldBy(occCity, left) : null;
  let occHtml = '';
  if (occ) {
    occHtml = '<span class="dlg-summary__item">' + II.dialog.ico('hora') + 'Garrison alone: '
      + (occ.rise > 0 ? '<b class="dlg-summary__risk">−' + occ.toll + '% · may rise ' + Math.round(occ.rise * 100) + '%</b>'
        : occ.pressure > 0 ? '<b class="dlg-summary__risk">−' + occ.toll + '% income</b>' : '<b class="dlg-summary__keep">held</b>') + '</span>';
  }
  document.getElementById('tx-summary').innerHTML =
    '<span class="dlg-summary__item">' + II.dialog.ico('cohors') + 'Moving <b>' + light + 'L ' + inf + 'H ' + cav + 'c ' + arc + 'a'
    + (sp ? ' ' + sp + '★' : '') + '</b></span>' + occHtml;
  const btn = document.getElementById('tx-confirm-btn');
  if (btn) btn.disabled = (light+inf+cav+arc+sp === 0);
};

window.closeTransferModal = function() {
  II.dialog.close('transfer-modal');
  window._txState = null;
};

// The mercenary market for an army: the dock's Mercenaries tab while the dock shows that army,
// else the market dialog.
window.openMercPicker = function (armyId) {
  const army = G.armies[armyId];
  if (!army) return;
  if (document.body.classList.contains('show-army-bar') && G.selectedArmy === armyId) {
    II.ui.armyBar.tab('merc');
    return;
  }
  const listEl = document.getElementById('merc-picker-list');
  const modal = document.getElementById('merc-picker-modal');
  if (!listEl || !modal) {
    II.topbar.hint('Mercenary market unavailable.');
    return;
  }
  listEl.setAttribute('data-army', army.id);
  listEl.innerHTML = renderArmyMercTabHtml(army);
  if (!listEl._hireBound) {
    listEl._hireBound = true;
    listEl.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-hire]');
      if (b && !b.disabled) hireMercenaries(listEl.getAttribute('data-army'), b.getAttribute('data-hire'));
    });
  }
  II.dialog.open(modal, { label: 'Mercenary market' });
  II.ui.armyBar.paintBands(listEl);
};

window.closeMercPicker = function () {
  II.dialog.close('merc-picker-modal');
};

// ── Campaign army tray: a dock card's unit (army-bar.js) → the unit stat panel ──
// The tray remembers the stack (_cabTraySelectedStack) so its card stays picked
// in the row.
window.openCabUnitDetailPanel = function (opts) {
  opts = opts || {};
  const fid = opts.fid || II.utils.playerKey();
  const cls = opts.cls;
  const tier = Math.max(1, Math.min(3, Number(opts.tier) || 1));
  const count = Math.max(0, Number(opts.count) || 0);
  const armyId = opts.armyId || null;
  // individual-units PR 5c: thread unitId through so the stat panel resolves
  // to the specific Unit record (not the band average).
  const unitId = opts.unitId || null;
  if (!cls) return;
  if (armyId) {
    window._cabTraySelectedStack = {
      fid: fid, cls: cls, tier: tier, count: count, armyId: armyId, unitId: unitId,
    };
  }
  if (typeof window.showUnitStatPanel === 'function') {
    window.showUnitStatPanel({
      fid: fid,
      cls: cls,
      tier: tier,
      armyId: armyId,
      unitId: unitId,
      mode: 'stack',
      stackCount: count,
    });
  }
};

window.closeCabUnitDetailPanel = function () {
  if (typeof window.closeUnitStatPanel === 'function') window.closeUnitStatPanel();
};

// Esc for unit-detail is now handled by II.nav.closeTopmost() via registered layer.

// ── ASSAULT CHOOSER (combined-stack-attack) ──────────────────────────────────
// docs/features/Implemented/combined-stack-attack.md. Armies stacked on one tile already
// DEFEND together; this lets the player send them in together. Alone on the tile
// → straight to the attack (no popup, no added friction for the common case).
(function () {
  const ROOT_ID = 'assault-chooser-root';
  let _state = null;                     // { armyId, targetId, joiners:Set }

  function _root() {
    let el = document.getElementById(ROOT_ID);
    if (!el) { el = document.createElement('div'); el.id = ROOT_ID; document.body.appendChild(el); }
    return el;
  }
  function _close() {
    const el = document.getElementById(ROOT_ID);
    if (el) el.innerHTML = '';
    _state = null;
    if (II.nav) II.nav.unregisterLayer('assault:chooser');
  }
  window.closeAssaultChooser = _close;

  /** Compact composition read-out for one army: "8H · 4L · 2C · 3A". */
  function _comp(a) {
    const parts = [];
    if (a.troops)   parts.push(a.troops + 'H');
    if (a.lightInf) parts.push(a.lightInf + 'L');
    if (a.cavalry)  parts.push(a.cavalry + 'C');
    if (a.archers)  parts.push(a.archers + 'A');
    return parts.length ? parts.join(' &middot; ') : 'no troops';
  }
  function _genLabel(a) {
    const g = (typeof armyGeneral === 'function') ? armyGeneral(a) : null;
    return g ? escapeHtml(g.name) : 'No commander';
  }
  function _total(a) {
    return (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
  }

  function _render() {
    if (!_state) return;
    const army = G.armies[_state.armyId];
    const target = R(_state.targetId);
    if (!army || !target) { _close(); return; }
    const allies = (typeof armyCoLocatedAllies === 'function') ? armyCoLocatedAllies(army) : [];

    const chosen = allies.filter(a => _state.joiners.has(a.id));
    const force = [army].concat(chosen);
    const totalTroops = force.reduce((s, a) => s + _total(a), 0);
    const totalStacks = force.reduce((s, a) => s + ((a.units || []).length), 0);

    const rows = allies.map(a => {
      const on = _state.joiners.has(a.id);
      return '<label class="assault-row' + (on ? ' assault-row--on' : '') + '">' +
        '<input type="checkbox" data-join="' + a.id + '"' + (on ? ' checked' : '') + '>' +
        '<span class="assault-row__body">' +
          '<span class="assault-row__name">' + _genLabel(a) + '</span>' +
          '<span class="assault-row__comp">' + _comp(a) + ' &middot; ' + _total(a) + ' troops &middot; ' +
            ((a.units || []).length) + ' stacks</span>' +
        '</span></label>';
    }).join('');

    _root().innerHTML =
      '<div id="assault-overlay" class="assault-overlay">' +
      '<div class="assault-card" role="dialog" aria-label="Assault on ' + escapeHtml(target.name) + '">' +
        '<h3 class="assault-card__title">Assault on ' + escapeHtml(target.name) + '</h3>' +
        '<p class="assault-card__lead">' + _genLabel(army) + ' leads the attack. ' +
          'Other armies on this tile may join the assault.</p>' +
        '<div class="assault-rows">' + rows + '</div>' +
        '<div class="assault-total">Attacking force: <b>' + totalTroops + '</b> troops &middot; ' +
          force.length + ' arm' + (force.length === 1 ? 'y' : 'ies') + ' &middot; ' + totalStacks + ' stacks</div>' +
        '<div class="assault-actions">' +
          '<button type="button" id="assault-go" class="btn assault-btn--go">' +
            (chosen.length ? '&#9876; Combined Assault' : '&#9876; Solo Attack') + '</button>' +
          '<button type="button" id="assault-cancel" class="btn assault-btn--cancel">Cancel</button>' +
        '</div>' +
      '</div></div>';

    const ov = document.getElementById('assault-overlay');
    if (ov) ov.addEventListener('click', e => { if (e.target === ov) _close(); });
    _root().querySelectorAll('input[data-join]').forEach(cb => {
      cb.addEventListener('change', () => {
        const id = cb.getAttribute('data-join');
        if (cb.checked) _state.joiners.add(id); else _state.joiners.delete(id);
        _render();
      });
    });
    const go = document.getElementById('assault-go');
    if (go) go.addEventListener('click', () => {
      const ids = Array.from(_state.joiners);
      const aid = _state.armyId, tid = _state.targetId;
      _close();
      window.armyAttack(aid, tid, ids);
    });
    const cancel = document.getElementById('assault-cancel');
    if (cancel) cancel.addEventListener('click', _close);
  }

  /**
   * Attack entry point used by the army card. Opens the chooser only when there
   * is a real choice to make; otherwise it is a straight passthrough to armyAttack.
   */
  window.beginArmyAssault = function (armyId, targetRegionId) {
    const army = G.armies[armyId];
    if (!army) return;
    const allies = (typeof armyCoLocatedAllies === 'function') ? armyCoLocatedAllies(army) : [];
    if (!allies.length) { window.armyAttack(armyId, targetRegionId); return; }
    _state = { armyId: armyId, targetId: targetRegionId, joiners: new Set() };
    _render();
    if (II.nav) II.nav.registerLayer('assault:chooser', {
      priority: II.nav.NAV_PRI.NESTED_MODAL,
      isOpen: () => !!_state,
      close: _close,
      label: 'Assault chooser',
    });
  };
})();

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.modals = Object.assign(II.modals || {}, {
  beginAssault:        window.beginArmyAssault,
  closeAssault:        window.closeAssaultChooser,
  // The Realm
  openFactions:        window.openFactionsModal,
  closeFactions:       window.closeFactionsModal,
  setFactionsTab:      window.setFactionsModalTab,
  // Deploy / transfer
  garrisonMen,
  garrisonSpare,
  deployArmy:          window.deployArmy,
  closeDeploy:         window.closeDeployModal,
  openArmyTransfer:    window.openArmyTransfer,
  openCityReinforce:   window.openCityReinforce,
  closeTransfer:       window.closeTransferModal,
  // Mercenaries
  openMerc:            window.openMercPicker,
  closeMerc:           window.closeMercPicker,
  // CAB unit detail
  openCabUnitDetail:   window.openCabUnitDetailPanel,
  closeCabUnitDetail:  window.closeCabUnitDetailPanel,
});
