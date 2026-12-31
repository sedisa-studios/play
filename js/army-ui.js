// ── ARMY UI (HTML rendering) ─────────────────────────────────────────────────
//
// HTML for the army dock's Recruit and Mercenaries tabs (army-bar.js; the merc market dialog,
// modals.js), and the helpers the dock and the orders use. No game-state mutations live here —
// those are in armies.js.
//
// Sections:
//   1. The garrison pull       — _armyCanPullGarrison
//   2. The dock's tabs         — renderArmyRecruitTabHtml,
//                                renderArmyMercTabHtml (also the market dialog),
//                                getMercMarketOffersForTurn
//   3. UI wrappers             — recruitArmyTierUnitUi
//   4. Helpers                 — _escapeStrategyUiText, _adjacentBoardableFleets, boardFleetChoose
//
// External callers (runtime only):
//   army-bar.js, army-orders.js, armies.js, generals.js, modals.js
//
// Dependencies (resolved at runtime):
//   data.js     : MERC_POOL, TROOP_TREES, ARMY_RECRUIT_BRANCHES_PER_TURN
//   utils.js    : R, adj, fac
//   state.js    : G
//   armies.js   : recruitArmyTierUnit, armyLevyCost, boardFleet
//   troop-trees : getTroopTree
//   topbar/log  : log
// ─────────────────────────────────────────────────────────────────────────────
/** Whether the army can take troops from the garrison where it stands: a city of yours, not
 *  pacifying, with more than the one heavy infantry a city keeps (or any horse or archers). */
function _armyCanPullGarrison(army) {
  const c = R(army.locationId);
  return !!c && regionOwnedByPlayer(c)
    && !(typeof regionIsPacifying === 'function' && regionIsPacifying(c))
    && ((c.troops || 0) > 1 || (c.cavalry || 0) > 0 || (c.archers || 0) > 0
      || (II.armies.garrisonSpecials ? II.armies.garrisonSpecials(c).length > 0 : false));
}

/** The dock's Recruit tab (army-bar.js): a shelf, as the city dock's (city-dock.css) — per
 *  branch the unit's card (army-bar.js paints it into the [data-offer] place), its name, and its
 *  price as Levy's button, or why not in its place. A click on the card opens its stats
 *  (unit-stat-panel.js); the rules are the tab's tooltip. */
window.renderArmyRecruitTabHtml = function (army) {
  const client = II.diplomacy.clientLandOf(R(army.locationId));
  if (client) return _clientRecruitShelfHtml(army, client);
  if (!regionOwnedByPlayer(R(army.locationId))) {
    return '<div class="cab-tray__note">Levies are raised only in ' + _escapeStrategyUiText(II.flavour.playerName())
      + '\'s lands or a client\'s — march into them to recruit.</div>';
  }
  const pf = playerCampaignFactionId();
  const tree = getTroopTree(pf);
  const levied = _ensureArmyRecruitLevyClasses(army);
  const sp = II.armies.specialOf ? II.armies.specialOf(pf) : null;
  const room = typeof armyUnitStackCapacityRemaining === 'function' ? armyUnitStackCapacityRemaining(army) : Infinity;
  return '<div class="cab-shelf">' + TROOP_TREE_CLASS_ORDER.map(cls => {
    const node = tree[cls][0], cost = armyLevyCost(cls, pf);
    const why = levied.includes(cls) ? 'levied' : levied.length >= ARMY_RECRUIT_BRANCHES_PER_TURN ? levied.length + ' of ' + ARMY_RECRUIT_BRANCHES_PER_TURN + ' this turn'
      : getFactionUnitStats(pf, cls).tier < 1 ? 'not yet open' : room < 1 ? 'no room' : '';
    return '<div class="cab-shelf__offer' + (why ? ' is-off' : '') + '" data-recruit-cls="' + cls + '" data-recruit-tier="1" data-recruit-fid="' + pf + '">'
      + '<span class="cab-shelf__art" data-offer="' + cls + '"></span>'
      + '<span class="cab-shelf__name">' + _escapeStrategyUiText(node.name) + '</span>'
      + (why ? '<span class="cab-shelf__why">' + why + '</span>'
        : '<button type="button" class="cab-btn cab-btn--go" data-levy="' + cls + '"' + (G.gold < cost ? ' disabled title="Need ' + cost + ' Au"' : '') + '>' + cost + ' Au</button>')
      + '</div>' + (sp && sp.cls === cls ? _specialOfferHtml(army, sp, pf) : '');
  }).join('') + '</div>';
};

/** The Recruit tab in a client's land (diplomacy-v3.md §10.2): its people's men only, a line of its band a card (painted
 *  by army-bar.js as the market's bands are), at your levy price for the branch, under the same branches a turn. */
function _clientRecruitShelfHtml(army, sid) {
  const band = II.diplomacy.peopleBand(sid), tier = II.diplomacy.clientTier(sid), pf = playerCampaignFactionId();
  const levied = _ensureArmyRecruitLevyClasses(army), room = armyUnitStackCapacityRemaining(army);
  const sf = (band.spriteFaction && /^[a-z]+$/i.test(band.spriteFaction)) ? band.spriteFaction : 'neutral';
  const look = (band.look && /^[a-z]+$/i.test(band.look)) ? band.look : sf;
  return '<div class="cab-shelf">' + band.units.map(l => {
    const cost = armyLevyCost(l.cls, pf);
    const why = levied.includes(l.cls) ? 'levied' : levied.length >= ARMY_RECRUIT_BRANCHES_PER_TURN ? levied.length + ' of ' + ARMY_RECRUIT_BRANCHES_PER_TURN + ' this turn'
      : room < 1 ? 'no room' : '';
    return '<div class="cab-shelf__offer' + (why ? ' is-off' : '') + '">'
      + '<span class="cab-shelf__art"><span class="cab-band__unit" data-band="' + _escapeStrategyUiText(band.id) + '" data-cls="' + l.cls + '" data-tier="' + tier
      + '" data-n="1" data-sf="' + sf + '" data-look="' + look + '" title="' + _escapeStrategyUiText(l.name) + '"></span></span>'
      + '<span class="cab-shelf__name">' + _escapeStrategyUiText(l.name) + '</span>'
      + (why ? '<span class="cab-shelf__why">' + why + '</span>'
        : '<button type="button" class="cab-btn cab-btn--go" data-levy="client:' + l.cls + '"' + (G.gold < cost ? ' disabled title="Need ' + cost + ' Au"' : '') + '>' + cost + ' Au</button>')
      + '</div>';
  }).join('') + '</div>';
}

/** The people's special on the Recruit shelf, right after its column's offer (armies-special.js
 *  armyGate: the city the army stands in, its room, this turn's levies). Its card is painted by
 *  army-bar.js into [data-offer-special]; the click on its card opens its stats. */
function _specialOfferHtml(army, sp, pf) {
  const g = II.armies.specialArmyGate(army);
  return '<div class="cab-shelf__offer cab-shelf__offer--special' + (g.why ? ' is-off' : '') + '" data-recruit-cls="' + sp.cls
    + '" data-recruit-tier="1" data-recruit-fid="' + pf + '" data-recruit-special="' + sp.id + '">'
    + '<span class="cab-shelf__art" data-offer-special="' + sp.id + '" data-cls="' + sp.cls + '"></span>'
    + '<span class="cab-shelf__name">' + _escapeStrategyUiText(sp.name) + '</span>'
    + (g.why ? '<span class="cab-shelf__why">' + _escapeStrategyUiText(g.why) + '</span>'
      : '<button type="button" class="cab-btn cab-btn--go" data-levy="special"' + (G.gold < g.cost ? ' disabled title="Need ' + g.cost + ' Au"' : '') + '>' + g.cost + ' Au</button>')
    + '</div>';
}

/** The dock's Mercenaries tab (army-bar.js), and the market dialog (modals.js openMercPicker):
 *  this turn's four bands as a shelf, as the Recruit tab's — per band a hired card for each of its
 *  lines at the tier the offer rolled (army-bar.js paints the .cab-band__unit places), its name,
 *  and its price as its button, or why not in the button's place. */
window.renderArmyMercTabHtml = function (army) {
  const here = R(army.locationId);
  if (!here || !(regionOwnedByPlayer(here) || II.diplomacy.clientLandOf(here))) {
    return '<div class="cab-tray__note">Mercenaries are hired only in ' + _escapeStrategyUiText(II.flavour.playerName())
      + '\'s lands or a client\'s — march into them to hire.</div>';
  }
  if (army.mercHiredThisTurn) {
    return '<div class="cab-tray__note">This army has hired its band this turn; the market offers new bands next turn.</div>';
  }
  const room = (typeof armyUnitStackCapacityRemaining === 'function') ? armyUnitStackCapacityRemaining(army) : Infinity;
  return '<div class="cab-shelf cab-shelf--bands">' + window.getMercMarketOffersForTurn(army.locationId).map(m => {
    const cost = II.armies.mercHireCost(m);
    const lines = (m.units || []).filter(l => l.n > 0);
    const units = lines.reduce((s, l) => s + l.n, 0);
    const full = units > room;
    const id = _escapeStrategyUiText(m.id), hireKey = _escapeStrategyUiText(m.key || m.id);
    const sf = (m.spriteFaction && /^[a-z]+$/i.test(m.spriteFaction)) ? m.spriteFaction : 'neutral';
    const look = (m.look && /^[a-z]+$/i.test(m.look)) ? m.look : sf;
    const cards = lines.map(l => '<span class="cab-band__unit" data-band="' + id + '" data-cls="' + l.cls + '" data-tier="' + (m.tier || 1)
      + '" data-n="' + l.n + '" data-sf="' + sf + '" data-look="' + look + '" title="' + _escapeStrategyUiText(l.name) + '"></span>').join('');
    return '<div class="cab-shelf__offer cab-shelf__offer--band' + (full ? ' is-off' : '') + '">'
      + '<span class="cab-shelf__art">' + cards + '</span>'
      + '<span class="cab-shelf__name" title="' + _escapeStrategyUiText(m.desc) + '">' + _escapeStrategyUiText(m.name) + '</span>'
      + (full ? '<span class="cab-shelf__why" title="' + units + ' units; ' + room + ' free">no room</span>'
        : '<button type="button" class="cab-btn cab-btn--go" data-hire="' + hireKey + '"' + (G.gold < cost ? ' disabled title="Need ' + cost + ' Au"' : '') + '>' + cost + ' Au</button>')
      + '</div>';
  }).join('') + '</div>';
};

/** The four bands on offer in a city this turn: each city draws its own on the turn's first look and
 *  keeps them for the turn (G.mercMarket.byRegion), so armies in different cities see different bands. */
window.getMercMarketOffersForTurn = function (regionId) {
  if (typeof G === 'undefined' || !G) return [];
  if (!G.mercMarket || G.mercMarket.turn !== G.turn || !G.mercMarket.byRegion) {
    G.mercMarket = { turn: G.turn, byRegion: {} };
  }
  const pool = Array.isArray(MERC_POOL) ? MERC_POOL : [];
  const byId = Object.create(null);
  pool.forEach(function (m) { if (m && m.id) byId[m.id] = m; });

  // each offer is its band at the tier it rolled when drawn (MERC_TIER_ODDS): luck, at the same price
  const offer = (m, tier) => Object.assign({}, m, { tier: Math.max(1, Math.min(3, Number(tier) || 1)) });
  const key = String(regionId);
  const kept = G.mercMarket.byRegion[key];
  const cached = kept && Array.isArray(kept.ids)
    ? kept.ids.map((id, i) => byId[id] && offer(byId[id], (kept.tiers || [])[i])).filter(Boolean)
    : [];
  // Your clients' own bands stand on every market of yours, at their stage, cheap (diplomacy-v3.md §10.2); in a
  // client's land, its own band alone.
  const clients = II.diplomacy && II.diplomacy.clientBandOffers ? II.diplomacy.clientBandOffers() : [];
  const landOf = II.diplomacy && II.diplomacy.clientLandOf ? II.diplomacy.clientLandOf(R(regionId)) : null;
  if (landOf) return clients.filter(o => o.client === landOf);
  if (cached.length) return cached.concat(clients);

  const odds = (typeof MERC_TIER_ODDS !== 'undefined') ? MERC_TIER_ODDS : [1, 0, 0];
  const rollTier = () => { const r = Math.random(); return r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3; };
  const drawPool = pool.slice();
  const picks = [];
  while (picks.length < 4 && drawPool.length > 0) {
    picks.push(offer(drawPool.splice(Math.floor(Math.random() * drawPool.length), 1)[0], rollTier()));
  }
  G.mercMarket.byRegion[key] = { ids: picks.map(m => m.id), tiers: picks.map(m => m.tier) };
  return picks.concat(clients);
};

/** Stops click from bubbling to document (refresh replaces flyout DOM; outside-click would close recruit). Shift+click = up to 5 levy attempts (same branch usually stops after one). The `tier` argument is legacy — recruitment always adds Tier I. */
window.recruitArmyTierUnitUi = function (ev, armyId, classId, tier) {
  if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
  if (classId === 'special') { II.armies.recruitSpecialIntoArmy(armyId); return; }
  if (String(classId).indexOf('client:') === 0) { II.armies.recruitClientUnit(armyId, classId.slice(7)); return; }   // a client's man
  const n = (ev && ev.shiftKey) ? 5 : 1;
  recruitArmyTierUnit(armyId, classId, tier, n);
};

function _escapeStrategyUiText(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// naval-combat: every friendly fleet on a sea zone adjacent to this land army —
// the army may board any of them (the player picks when there's more than one).
function _adjacentBoardableFleets(army) {
  if (!army || ((typeof isNavalArmy === 'function') && isNavalArmy(army))) return [];
  const seaAdj = adj(army.locationId).filter(id => (typeof isSeaZone === 'function') && isSeaZone(id)).map(String);
  return Object.values(G.armies || {}).filter(a =>
    a && a.faction === army.faction && seaAdj.indexOf(String(a.locationId)) >= 0
    && ((typeof isNavalArmy === 'function') ? isNavalArmy(a) : (Array.isArray(a.ships) && a.ships.length)));
}
// Board dispatcher: one adjacent fleet boards directly; several open a pop-up
// picker (reusing the appoint modal) so the army card stays a single clean button.
window.boardFleetChoose = function (armyId) {
  const army = G.armies && G.armies[armyId];
  if (!army) return;
  const fleets = _adjacentBoardableFleets(army);
  if (!fleets.length) { II.topbar.hint('No adjacent fleet to board.'); return; }
  if (fleets.length === 1) { boardFleet(armyId, fleets[0].id); return; }
  if (!document.getElementById('appoint-general-modal')) { boardFleet(armyId, fleets[0].id); return; }
  // The appoint picker, one row per fleet: its admiral, where it lies, its ships, its room.
  II.dialog.pick('appoint-general-modal', {
    title: 'Board a Fleet', glyph: 'navis', cost: 0,
    lede: 'Choose which fleet these troops will board.',
    rows: fleets.map(f => {
      const gen = (typeof armyGeneral === 'function') ? armyGeneral(f) : null;
      const loc = R(f.locationId);
      const ships = { assault: 0, missile: 0 };
      (f.ships || []).forEach(s => { if (s && s.type === 'missile') ships.missile++; else ships.assault++; });
      const room = Math.max(0, ((typeof fleetMarineCapacity === 'function') ? fleetMarineCapacity(f) : 0) - (f.units || []).length);
      return { id: f.id, tile: gen ? { gen: gen.id } : { galley: true }, name: gen ? gen.name : 'Fleet',
        sub: escapeHtml(loc ? loc.name : '') + ' · room for ' + room, ships, go: 'Board' };
    }),
    onPick: fid => { boardFleet(armyId, fid); if (typeof hideArmyBar === 'function') hideArmyBar(); },
  });
};

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.armyUi = Object.assign(II.armyUi || {}, {
  renderRecruitTab:     window.renderArmyRecruitTabHtml,
  renderMercTab:        window.renderArmyMercTabHtml,
  canPullGarrison:      _armyCanPullGarrison,
  mercMarketOffers:     window.getMercMarketOffersForTurn,
  recruitTierUnit:      window.recruitArmyTierUnitUi,
});
