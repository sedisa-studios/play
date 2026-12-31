// ─────────────────────────────────────────────────────────────────────────────
// province-ui.js — opening a city, the city list, and the verbs the city dock uses for your city
// (pvAct, pvBuild, pvBuildWarship, pvRecruitCost). Every city opens in the dock (city-dock.js):
// yours to run, someone else's to read and act on; the province view it replaced was deleted
// in the campaign UI rework (slice 3). Extracted from province.js in the 2026-05 cleanup
// (Phase 6); loads immediately after province.js. The module-scoped `let pvProvince` /
// `pvSelectedTownId` state lives here (the city dock sets them). Functions here call into
// province.js (per-town helpers, city-tier accessors, building helpers) and the rest of the
// codebase via global functions.
//
// The II.province.* attachment for the full province surface lives at the bottom of this file —
// runs after both this and province.js have parsed.
// ─────────────────────────────────────────────────────────────────────────────

let pvProvince      = null; // the open city's province group id
let pvSelectedTownId = null;  // the open city
let pvNavSort = 'name';   // the city list's order: 'name' | 'build' | 'tier'

/** Open a region — from the map, the city list, the alert rail — in the dock: a city, or a sea's or
 *  uncharted land's card alone. */
function openProvinceViewForRegion(regionId) {
  if (!regionId) return;
  II.cityDock.open(regionId);
}
window.openProvinceViewForRegion = openProvinceViewForRegion;

// Build a building in the open city
window.pvBuild = function(key) {
  // CITY-AS-REGION: build into the selected city. Ownership is the city's own.
  const town = pvSelectedTownId ? G.townData[pvSelectedTownId] : null;
  if (!town) { II.topbar.hint('Select a city first.'); return; }

  // CB-PR4: validate via the single canBuildHere gate (owner / pacify / slot /
  // tier / prereq / terrain / coastal / road / mission-unlock).
  const chk = (typeof canBuildHere === 'function') ? canBuildHere(town, key) : { ok:true };
  if (!chk.ok) { II.topbar.hint(town.name + ': ' + (chk.reason || 'cannot build that here') + '.'); return; }

  const nb = (typeof nextBuildTier === 'function') ? nextBuildTier(town, key) : null;
  if (!nb) { II.topbar.hint('Cannot build ' + key + ' here.'); return; }
  const baseCost = (nb.tier && nb.tier.cost) || 0;
  const buildTime = Math.max(1, (nb.tier && nb.tier.buildTime) || 1);
  const cost = (typeof effectiveBuildCost === 'function') ? effectiveBuildCost(town, baseCost) : baseCost;
  const cat = (typeof BUILDING_CATALOG !== 'undefined') ? BUILDING_CATALOG : null;
  const label = (cat && cat[key] && cat[key].id) ? key : key;

  if (G.gold < cost) { II.topbar.hint('Need ' + cost + ' Au to build ' + label + '.'); return; }
  if (typeof treasuryStrain === 'function' && !treasuryStrain(G.gold).canRecruit) {
    II.topbar.hint('Treasury too strained to build or upgrade while in deficit.');
    return;
  }

  // Spend now; queue the project — standing when turn `completesTurn` begins.
  actions.spendGold(cost, 'building_' + key);
  if (!Array.isArray(town.construction)) town.construction = [];
  town.construction.push({
    buildingId: key,
    targetLevel: nb.level,
    startedTurn: G.turn,
    completesTurn: (G.turn || 1) + buildTime,
    paidCost: cost,
  });

  SFX.build();
  log(label + ' begins construction in ' + town.name + ' (' + buildTime + ' turn' + (buildTime===1?'':'s') + ').','go');

  syncProvinceAggregate(pvProvince);
  updateTopbar();
  refresh();
};

// What a city's recruit costs today: its base price, the province's recruit discount, then the
// politics and mission multipliers — the price the city dock shows is the price pvAct charges.
const PV_RECRUIT_BASE = { recruit_light: 55, recruit_heavy: 130, recruit_cav: 95, recruit_arc: 90 };
function pvRecruitCost(type, provinceId) {
  const trait = REGION_TRAITS[provinceId || pvProvince];
  const disc = trait && trait.type === 'recruit_discount' ? trait.value : 0;
  let mult = 1;
  if (window.politics && typeof politics.activeModifiers === 'function') {
    const rm = politics.activeModifiers().recruitGoldMult;
    if (typeof rm === 'number') mult = rm;
  }
  if (typeof missionUnlockEcon === 'function') {
    const urm = missionUnlockEcon().recruitMult;
    if (typeof urm === 'number') mult *= urm;
  }
  if (typeof getMissionBuffValue === 'function') {
    const rcb = getMissionBuffValue('recruit_cost_pct') || 0;
    if (rcb !== 0) mult *= (1 + rcb);
  }
  return Math.round(PV_RECRUIT_BASE[type] * (1 - disc) * mult);
}
window.pvRecruitCost = pvRecruitCost;

// pvAct — the open city's one action a turn, and its recruits
window.pvAct = function(type) {
  // CITY-AS-REGION: each city IS a region. Ownership check goes against the
  // selected city directly. The legacy R(pvProvince) returned null because
  // pvProvince is a province group ID, not a region ID.
  const town = pvSelectedTownId ? G.townData[pvSelectedTownId] : null;
  if (!town) { II.topbar.hint('Select a city first.'); return; }
  if (town.owner !== II.utils.playerKey()) { II.topbar.hint(town.name + ' is not under ' + II.flavour.adj() + ' control.'); return; }
  if (!G.townRecruits) G.townRecruits = {};
  const _isRecruitType = ['recruit_light','recruit_heavy','recruit_cav','recruit_arc','recruit_special','legion','aux','cav'].indexOf(type) >= 0;
  // the city's one action a turn (fort, road, colony, public works); recruiting has its own count, below
  if (!_isRecruitType && G.townActions[town.id]) { II.topbar.hint(town.name + ' has already acted this turn.'); return; }
  if (_isRecruitType && (G.townRecruits[town.id] || 0) >= ARMY_RECRUIT_BRANCHES_PER_TURN) {
    II.topbar.hint(town.name + ' has already recruited ' + ARMY_RECRUIT_BRANCHES_PER_TURN + ' times this turn.'); return;
  }
  if (G.phase !== 'campaign') { II.topbar.hint('Cannot act right now.'); return; }

  const _recruitTypes = ['recruit_light', 'recruit_heavy', 'recruit_cav', 'recruit_arc', 'recruit_special', 'legion', 'aux', 'cav'];
  if (_recruitTypes.indexOf(type) >= 0 && typeof regionIsPacifying === 'function' && regionIsPacifying(town)) {
    II.topbar.hint(town.name + ' is locked: hold more of its resistance to recruit there.');
    return;
  }

  if (typeof treasuryStrain === 'function' && !treasuryStrain(G.gold).canRecruit) {
    if (type === 'recruit_light' || type === 'recruit_heavy' || type === 'recruit_cav' || type === 'recruit_arc' || type === 'legion' || type === 'aux') {
      II.topbar.hint('Treasury too strained to recruit.');
      return;
    }
  }

  const _fdsc = REGION_TRAITS[pvProvince]?.type === 'fort_discount'    ? REGION_TRAITS[pvProvince].value : 0;
  const bldgs = II.province.workingBuildings(town);

  const _pf = (typeof playerCampaignFactionId === 'function') ? playerCampaignFactionId() : II.utils.playerKey();
  const _fu = factionUnits(_pf);
  if (type === 'recruit_special') {
    // the people's special, one into the garrison (armies-special.js: its building, its province, its cap)
    if (!II.armies.recruitSpecialIntoCity(town.id)) return;
  } else if (type === 'recruit_light') {
    const cost = pvRecruitCost('recruit_light');
    if (G.gold < cost) { II.topbar.hint('Not enough gold.'); return; }
    town.lightInf = (town.lightInf||0) + 2; actions.spendGold(cost, 'recruit_light'); G.townRecruits[town.id] = (G.townRecruits[town.id]||0)+1;
    if (typeof bumpMissionCounter === 'function') bumpMissionCounter('unitsRecruitedTotal', 2);
    log(_fu.light.name + ' recruited in ' + town.name + '. +2 light infantry.','go');
  } else if (type === 'recruit_heavy') {
    if (!bldgs.barracks) { II.topbar.hint(_pvNiceName('barracks') + ' required in ' + town.name + '.'); return; }
    const cost = pvRecruitCost('recruit_heavy');
    if (G.gold < cost) { II.topbar.hint('Not enough gold.'); return; }
    town.troops += 4; actions.spendGold(cost, 'recruit_heavy'); G.townRecruits[town.id] = (G.townRecruits[town.id]||0)+1;
    if (typeof bumpMissionCounter === 'function') bumpMissionCounter('unitsRecruitedTotal', 4);
    log(_fu.heavy.name + ' raised in ' + town.name + '. +4 heavy infantry.','go');
  } else if (type === 'recruit_cav') {
    if (!bldgs.stable) { II.topbar.hint(_pvNiceName('stable') + ' required in ' + town.name + '.'); return; }
    const cost = pvRecruitCost('recruit_cav');
    if (G.gold < cost) { II.topbar.hint('Not enough gold.'); return; }
    town.cavalry += 2; actions.spendGold(cost, 'recruit_cav'); G.townRecruits[town.id] = (G.townRecruits[town.id]||0)+1;
    if (typeof bumpMissionCounter === 'function') bumpMissionCounter('unitsRecruitedTotal', 2);
    log('Cavalry in ' + town.name + '. +2 cavalry.','go');
  } else if (type === 'recruit_arc') {
    if (!bldgs.archery_range) { II.topbar.hint(_pvNiceName('archery_range') + ' required in ' + town.name + '.'); return; }
    const cost = pvRecruitCost('recruit_arc');
    if (G.gold < cost) { II.topbar.hint('Not enough gold.'); return; }
    town.archers += 2; actions.spendGold(cost, 'recruit_arc'); G.townRecruits[town.id] = (G.townRecruits[town.id]||0)+1;
    if (typeof bumpMissionCounter === 'function') bumpMissionCounter('unitsRecruitedTotal', 2);
    log('Archers in ' + town.name + '. +2 archers.','go');
  } else if (type === 'fort') {
    if (typeof regionIsPacifying === 'function' && regionIsPacifying(town)) {
      II.topbar.hint(town.name + ' is locked: hold more of its resistance to build there.'); return;
    }
    const cost = 200 - _fdsc;
    if (G.gold < cost || town.fort >= 3) { II.topbar.hint('Cannot upgrade fort.'); return; }
    town.fort++; actions.spendGold(cost, 'fort'); G.townActions[town.id] = true;
    actions.reduceUnrest(3, 'fort_upgrade');
    log('Fort upgraded to lv ' + town.fort + ' in ' + town.name + '.','go');
  } else if (type === 'road') {
    if (typeof regionIsPacifying === 'function' && regionIsPacifying(town)) {
      II.topbar.hint(town.name + ' is locked: hold more of its resistance to build there.'); return;
    }
    if (G.gold < 100 || town.road) { II.topbar.hint('Cannot build road.'); return; }
    town.road = true; actions.spendGold(100, 'road'); G.townActions[town.id] = true;
    if (typeof markIncomeDirty === 'function') markIncomeDirty();   // road changes income
    G.roadsBuilt = (G.roadsBuilt||0) + 1;
    log('Road built in ' + town.name + '. Income +20%.','go');
  } else if (type === 'colonia') {
    if (!actions.foundColonia(town.id)) return;
  } else if (type === 'public_works') {
    if (!actions.publicWorks(town.id)) return;
  }

  syncProvinceAggregate(pvProvince);
  updateTopbar();
  refresh();
};

// Re-render the city dock and the city list, whichever is open. Safe to call any time
// (refresh() does, after every change).
function refreshProvinceViewIfOpen() {
  II.cityDock.refresh();
  if (document.body.classList.contains('show-popup-overview')) renderPvNavigator();   // the city list, while it shows
}

// The city closes and the selection clears: a click on the empty map, an army taking the dock.
function closeProvinceView() {
  II.cityDock.close(true);
  pvProvince = null;
  pvSelectedTownId = null;
  G.selected = null;
  document.getElementById('tooltip').style.display = 'none';
  updateSidebar(); drawMap();
  if (typeof updateCampaignPanelLayout === 'function') {
    requestAnimationFrame(updateCampaignPanelLayout);
  }
}

// ── The city list (#city-nav-sidebar): your cities — where each is and what it waits for ──
// A row: the town as the map paints it, the name, its role and province, and its state if it has one
// (Build: it can, Locked, or what is being built and its turns). Under them what to compare the towns by: its income,
// its free building slots and its chance of rising this turn, each only if it has one (the user, 2026-12-20).
// Sorted by name, by what can build (those first), or by tier; a row opens the city in the dock. The
// list never scrolls: its rows go to one line (name and state) when they don't all fit, and past
// that it pages (‹ 1/2 ›), the open city's page shown — army-bar.js fitList, as the army list.
const _cityNavPaging = { page: 0, pageFor: null };
function _pvCityState(city) {
  const p = buildingsInConstruction(city)[0];
  if (typeof regionIsPacifying === 'function' && regionIsPacifying(city)) return { key: 'spent', word: 'Locked', rank: 3 };
  if (p) return { key: 'busy', word: _pvNiceName(p.buildingId) + ' · ' + Math.max(0, (p.completesTurn || 0) - (G.turn || 0)) + ' t', rank: 1 };
  return cityCanBuild(city) ? { key: 'ready', word: 'Build', rank: 0 } : { key: '', word: '', rank: 2 };
}

/** A city's figures in the list: income · free slots · its chance of rising. */
function _pvCityFigs(city) {
  const ico = g => '<span class="roman-ico roman-ico--' + g + '" aria-hidden="true"></span>';
  const free = regionIsPacifying(city) ? 0 : Math.max(0, citySlotCap(city) - citySlotsUsed(city));   // (a locked one builds nothing)
  const occ = II.settlement.view(city), rise = occ ? Math.round(occ.rise * 100) : 0;
  return '<span class="an-row__comp an-row__figs"><span title="Income a turn">' + ico('aureus') + regionNetIncome(city) + '</span>'
    + (free ? '<span title="Free building slots">' + ico('capitolium') + free + '</span>' : '')
    + (rise > 0 ? '<span class="an-row__rise" title="May rise this turn">' + ico('torch') + rise + '%</span>' : '') + '</span>';
}

/** Your cities in the city list's order (the dock's ‹ › step through them). */
function pvCityOrder(state) {
  const cities = playerRegions().slice();
  state = state || new Map(cities.map(c => [c.id, _pvCityState(c)]));
  return cities.sort((a, b) =>
    (pvNavSort === 'build' ? state.get(a.id).rank - state.get(b.id).rank : 0)
    || (pvNavSort === 'tier' ? (b.tier || 1) - (a.tier || 1) : 0)
    || String(a.name).localeCompare(String(b.name)));
}

function renderPvNavigator() {
  const listEl = document.getElementById('city-navigator-list');
  if (!listEl) return;
  const state = new Map(playerRegions().map(c => [c.id, _pvCityState(c)]));
  const cities = pvCityOrder(state);
  const count = document.getElementById('city-navigator-count');
  if (count) count.textContent = cities.length ? '· ' + cities.length : '';
  document.querySelectorAll('#city-nav-sort [data-sort]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-sort') === pvNavSort));
  });
  const open = II.cityDock.openId();
  // the same list in the same room, and the open city's row in it: its mark alone moves (every tap on a town had the list laid
  // out three or four times)
  const same = [cities.map(c => row(c, true) + c.tier + ',' + c.fort + ',' + Object.keys(c.buildings || {}).length).join(''), G.turn, _cityNavPaging.page, innerWidth, innerHeight,
    document.documentElement.style.cssText, ['cd-alone', 'dock-between', 'show-army-bar', 'show-city-dock'].map(k => +document.body.classList.contains(k)).join('')].join('/');
  const shown = [...listEl.querySelectorAll('.an-row')];
  if (same === _cityNavSame && (!open || shown.some(e => e.getAttribute('data-city') === open))) {
    shown.forEach(e => e.classList.toggle('an-selected', e.getAttribute('data-city') === open));
    return;
  }
  function row(c, plain) {
    const st = state.get(c.id), g = PROVINCE_GROUPS[c.province];
    return '<div class="an-row' + (c.id === open && plain !== true ? ' an-selected' : '') + '" data-city="' + escapeHtml(c.id) + '">'
      + '<span class="an-row__town" data-art="town" data-region="' + escapeHtml(c.id) + '"></span>'
      + '<span class="an-row__txt"><span class="an-row__name">' + escapeHtml(c.name) + '</span>'
      + '<span class="an-row__place">' + escapeHtml(pvCityRoleLabel(c) + (g ? ' · ' + g.name : '')) + '</span>' + _pvCityFigs(c) + '</span>'
      + (!st.word ? '' : '<span class="an-row__side"><span class="an-row__status an-row__status--' + st.key + '">' + escapeHtml(st.word) + '</span></span>')
      + '</div>';
  }
  const was = _cityNavPaging.page;
  const compact = II.ui.armyBar.fitList(listEl, document.getElementById('city-nav-pages'), cities, row, _cityNavPaging,
    cities.findIndex(c => c.id === open), open, '<div class="an-empty">You hold no cities.</div>');
  if (!compact) II.dialog.paintArt(listEl);
  _cityNavSame = _cityNavPaging.page === was ? same : '';        // (the page moved: read again next time)
}
let _cityNavSame = '';
window.renderPvNavigator = renderPvNavigator;

// naval-combat: the city dock's shipyard → recruit logic in armies-naval.js.
window.pvBuildWarship = function (regionId, type) {
  if (typeof recruitWarship === 'function') recruitWarship(regionId, type);
  if (typeof refresh === 'function') refresh();
};

function getPvMarketTiers() {
  const m = (typeof BUILDING_INCOME !== 'undefined' && BUILDING_INCOME && BUILDING_INCOME.market)
    ? BUILDING_INCOME.market : [0, 20, 38, 64];
  return [
    { cost: 80, label: _pvNiceName('market'), desc: '+' + m[1] + ' Au / turn' },
    { cost: 150, label: 'Grand ' + _pvNiceName('market'), desc: '+' + m[2] + ' Au / turn' },
    { cost: 280, label: 'Trade Hub', desc: '+' + m[3] + ' Au / turn' },
  ];
}

// A building's catalog entry, name, description and flavour at a level (the city dock's cards).
function _pvCatDef(key) {
  return (typeof BUILDING_CATALOG !== 'undefined' && BUILDING_CATALOG[key]) || null;
}
function _pvNiceName(key) {
  return II.flavour.building(key).name;
}
function _pvBuildingDesc(key, level) {
  const def = _pvCatDef(key);
  const tier = def && def.tiers && def.tiers[Math.max(0, (level || 1) - 1)];
  return tier ? tier.desc : '';
}
function _pvBuildingFlavour(key, level) {
  return II.flavour.building(key).flavour[Math.max(0, (level || 1) - 1)] || '';
}

// The city list's close, sort and rows
const _cityNavClose = document.getElementById('city-nav-close');
if (_cityNavClose) _cityNavClose.addEventListener('click', function () {
  document.body.classList.add('city-nav-hidden');
  const sidebar = document.getElementById('city-nav-sidebar');
  if (sidebar) sidebar.setAttribute('aria-hidden', 'true');
});
const _cityNavSort = document.getElementById('city-nav-sort');
if (_cityNavSort) _cityNavSort.addEventListener('click', function (ev) {
  const b = ev.target.closest && ev.target.closest('[data-sort]');
  if (!b) return;
  pvNavSort = b.getAttribute('data-sort');
  renderPvNavigator();
});
// its pages, and a refit when its room changes (shown again, the dock grew, the window shrank) —
// army-bar.js loads after this file, so these wait for the page
document.addEventListener('DOMContentLoaded', function () {
  II.ui.armyBar.wirePager('city-nav-pages', _cityNavPaging, renderPvNavigator);
  const list = document.getElementById('city-navigator-list');
  if (list) II.ui.armyBar.watchList(list, renderPvNavigator);
});
const _cityNavList = document.getElementById('city-navigator-list');
if (_cityNavList) _cityNavList.addEventListener('click', function (ev) {
  const row = ev.target.closest && ev.target.closest('.an-row[data-city]');
  const r = row && R(row.getAttribute('data-city'));
  if (!r || !II.cityDock.walk(r.id)) return;
  // the map centred on it, as the army list does for an army
  II.map.centreOn(r);
});

// ── RESIZE HANDLER ────────────────────────────────────────────────────────────
// The map follows the window, wherever you are (a fullscreen or a resize, on the title or in a battle: back on the
// map it is the window's size, no black bar under it). (Its check for the old intro and faction screens went with
// them: bug list X7.)
window.addEventListener('resize', () => { resizeMap(); drawMap(); });

// NOTE: The game does not auto-start here.
// launchGame() is called by the faction select screen after the player picks a faction.

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.province = Object.assign(II.province || {}, {
  buildingSiteFits: buildingSiteFits,
  // Opening
  openForRegion:       window.openProvinceViewForRegion,
  cityOrder:           () => pvCityOrder(),
  canBuild:            cityCanBuild,
  // Construction
  build:               window.pvBuild,
  act:                 window.pvAct,
  cancelConstruction:  window.cancelConstruction,
  tickConstruction:    window.tickConstructionEndOfTurn,
  // City tier / population
  canPromote:          window.canPromote,
  promote:             window.promoteCity,
  cityTierName:        window.cityTierName,
  tierGarrisonCap:     window.tierGarrisonCap,
  tickPopulation:      window.tickPopulationEndOfTurn,
  // Buildings
  normalizeState:      window.normalizeCityBuildingState,
  buildingLevel:       window.buildingLevel,
  canBuildHere:        window.canBuildHere,
  effectiveBuildCost:  window.effectiveBuildCost,
});
