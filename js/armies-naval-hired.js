// ─────────────────────────────────────────────────────────────────────────────
// armies-naval-hired.js — hired squadrons (naval-v2.md §23), the sea's mercenaries. II.navalHired.
//
// As land's bands (Implemented/mercenaries-v2.md): a fleet of the player's lying beside one of their harbours has a
// Mercenaries tab in its dock (army-bar.js); each sea's market offers three squadrons a turn (NAVAL_SQUADRONS), each drawn with
// its veterancy by luck (MERC_TIER_ODDS); one squadron a fleet a turn, its ships joining the fleet at once, for a one-off
// price (the land's hire rule: its costs and unrest). A hired ship (`band`) is its people's ship with the squadron's edge
// (armies-naval.js shipStatsFor), drawn in the hirer's colours in an iron frame with its coin; it costs no upkeep, is
// never mended or re-manned, earns no XP, and deserts first when the treasury runs dry (armies.js). Only the player hires.
// Load order: after armies-naval.js and army-ui.js.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const RANK_XP = () => { const v = (typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.veterancy) || {}; return [0, v.xpToRank2 || 60, v.xpToRank3 || 200]; };
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const byId = id => NAVAL_SQUADRONS.find(q => q.id === id) || null;
  const pc = v => Math.round(Math.abs(v - 1) * 100) + ' %';

  /** A squadron's edge in words: "sharp helms 35 %, +10 % speed". */
  function edgeWords(q) {
    const e = q.edge || {}, w = [];
    if (e.helm) w.push('sharp helms ' + Math.round(e.helm * 100) + ' %');
    [['speed', 'speed'], ['ram', 'ram'], ['volley', 'arrows'], ['marines', 'marines'], ['range', 'range'], ['hull', 'hull']]
      .forEach(([k, word]) => { if (e[k] && e[k] !== 1) w.push('+' + pc(e[k]) + ' ' + word); });
    return w.join(', ');
  }
  /** What a squadron costs today: the land's hire rule (the player's own rule, politics, missions) on its price. */
  const costOf = q => (II.armies.mercHireCost ? II.armies.mercHireCost({ cost: q.cost, look: null }) : q.cost);

  /** This turn's offers on a sea: [{ …squadron, rank }]. Each sea draws its own on the turn's first look and keeps
   *  them for the turn (G.navalMarket.bySea), so fleets on different seas see different squadrons. */
  function offers(seaId) {
    if (typeof G === 'undefined' || !G) return [];
    if (!G.navalMarket || G.navalMarket.turn !== G.turn || !G.navalMarket.bySea) G.navalMarket = { turn: G.turn, bySea: {} };
    const key = String(seaId), M = G.navalMarket.bySea[key];
    const kept = M && Array.isArray(M.ids) ? M.ids.map((id, i) => byId(id) && Object.assign({}, byId(id), { rank: (M.ranks || [])[i] || 1 })).filter(Boolean) : [];
    if (kept.length) return kept;
    const odds = typeof MERC_TIER_ODDS !== 'undefined' ? MERC_TIER_ODDS : [1, 0, 0];
    const roll = () => { const r = Math.random(); return r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3; };
    const pool = NAVAL_SQUADRONS.slice(), picks = [];
    while (picks.length < NAVAL_SQUADRON_MARKET.offers && pool.length) picks.push(Object.assign({}, pool.splice(Math.floor(Math.random() * pool.length), 1)[0], { rank: roll() }));
    G.navalMarket.bySea[key] = { ids: picks.map(q => q.id), ranks: picks.map(q => q.rank) };
    return picks;
  }

  /** May this fleet hire now? → null, or why not. */
  function blocked(fleet) {
    if (!fleet || !isNavalArmy(fleet) || !II.utils.isPlayerKey(fleet.faction)) return 'Only your fleets hire.';
    if (!fleetPorts(fleet).length) return 'Squadrons are hired beside a harbour of yours — sail to one.';
    if (fleet.squadronTurn === G.turn) return 'This fleet has hired its squadron this turn; the market offers new squadrons next turn.';
    return null;
  }
  /** The Mercenaries tab is the fleet's beside a harbour of yours. */
  const here = fleet => !!fleet && isNavalArmy(fleet) && II.utils.isPlayerKey(fleet.faction) && fleetPorts(fleet).length > 0;

  /** Hire a squadron into the fleet: its ships join at once, at the veterancy they were offered with. → true when hired. */
  function hire(fleetId, id) {
    const fleet = G.armies[fleetId], why = blocked(fleet);
    if (why) { II.topbar.hint(why); return false; }
    const q = offers(fleet.locationId).find(o => o.id === id);
    if (!q) { II.topbar.hint('That squadron is not on the market this turn.'); return false; }
    const cost = costOf(q);
    if (G.gold < cost) { II.topbar.hint('Need ' + cost + ' Au to hire the ' + q.name + '.'); return false; }
    actions.spendGold(cost, 'merc_hire');
    II.audio.play('coins');
    const unrest = II.armies.mercHireRule ? II.armies.mercHireRule({}).unrest : 0;
    if (unrest) actions.addUnrest(unrest, 'mercenary_hire');
    const xp = RANK_XP()[(q.rank || 1) - 1] || 0;
    q.ships.forEach(([type, tier, n]) => {
      for (let i = 0; i < n; i++) {
        const sh = { id: 'ship_' + (_nextShipId++), type, tier, band: q.id, xp, vet: q.rank || 1 };
        if (q.base !== fleet.faction) sh.builder = q.base;
        const st = II.navies.shipStats(sh, fleet.faction);
        sh.hp = sh.maxHp = st.hull;
        fleet.ships.push(sh);
      }
    });
    fleet.squadronTurn = G.turn;
    log('The ' + q.name + ' join your fleet (' + cost + ' Au).', 'go');
    if (typeof markMarkersDirty === 'function') markMarkersDirty();
    if (typeof refresh === 'function') refresh();
    return true;
  }

  /** The market, as land's shelf (army-ui.js renderArmyMercTabHtml): each squadron its ships' places (painted by
   *  army-bar.js), its name with its luck's stars, its price — or why this fleet can't hire. */
  function marketHtml(fleet) {
    const why = blocked(fleet);
    if (why) return '<div class="cab-tray__note">' + esc(why) + '</div>';
    return '<div class="cab-shelf cab-shelf--bands">' + offers(fleet.locationId).map(q => {
      const cost = costOf(q), stars = q.rank > 1 ? ' ' + '★'.repeat(q.rank - 1) : '', edge = edgeWords(q);
      const art = q.ships.map(([type, tier, n]) => '<span class="cab-band__unit" data-ship-type="' + type + '" data-tier="' + tier + '" data-n="' + n
        + '" data-base="' + esc(q.base) + '"></span>').join('');
      return '<div class="cab-shelf__offer cab-shelf__offer--band"><span class="cab-shelf__art">' + art + '</span>'
        + '<span class="cab-shelf__name" title="' + esc(q.desc + (edge ? ' ' + edge[0].toUpperCase() + edge.slice(1) + '.' : '')) + '">' + esc(q.name) + stars + '</span>'
        + '<button type="button" class="cab-btn cab-btn--go" data-hire="' + esc(q.id) + '"' + (G.gold < cost ? ' disabled title="Need ' + cost + ' Au"' : '') + '>' + cost + ' Au</button>'
        + '</div>';
    }).join('') + '</div>';
  }

  /** A hired ship's squadron as a trait of the ship's panel (unit-stat-panel.js): { name, glyph, tip } | null. */
  function trait(sh) {
    const q = sh && byId(sh.band);
    if (!q) return null;
    const edge = edgeWords(q);
    return { key: 'hired', name: q.name, glyph: 'nummi', tip: q.desc + (edge ? ' ' + edge[0].toUpperCase() + edge.slice(1) + '.' : '')
      + ' Hired: no upkeep, never mended or re-manned, no experience after what it came with.' };
  }

  II.navalHired = Object.assign(II.navalHired || {}, { offers, here, blocked, hire, marketHtml, trait, edgeWords, costOf, byId });
})();
