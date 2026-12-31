// ─────────────────────────────────────────────────────────────────────────────
// IMPERIUM INVICTUM — data.js (orchestrator)
//
// The static tables live in the data-*.js files, which load before this one (the baked
// art tables after it). This is a thin orchestrator: it attaches the most used of them to
// II.data. The main ones:
//
//   data-world.js          — the map, the factions, the AI's doctrines, the provinces
//   data-units-combat.js   — units, troop trees, combat, generals' skills, ships
//                            (TROOP_TREES is computed at parse time from §7 + §15, so
//                            both must stay in that file)
//   data-game.js           — win condition, omens, terrain, city building, diplomacy
//   data-politics.js       — the councils
//
// Every file's row is in docs/file-reference.md; their load order is index.html's.
//
// Pure data only. No game logic, no DOM, no rendering, no event handlers. The only
// functions there build a table from the tables at parse time (buildTroopTrees) or look a
// row up (getUnitStats, getTerrainMod).
// ─────────────────────────────────────────────────────────────────────────────

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
// II.data is a roll-up of the most-referenced tables so consumers can do
// `II.data.OMENS` instead of relying on bare globals. All globals listed below
// were exposed via `window.X = X` from one of the three data-*.js files above.
window.II = window.II || {}; window.II.data = window.II.data || {};
Object.assign(window.II.data, {
  COMBAT_CONSTANTS:   window.COMBAT_CONSTANTS,
  FACTION_COMBAT_BONUSES: window.FACTION_COMBAT_BONUSES,
  FORMATION_MODS:     window.FORMATION_MODS,
  UNIT_DRAW_KITS:     window.UNIT_DRAW_KITS,
  CONQUEST_CONSTANTS: window.CONQUEST_CONSTANTS,
  SETTLEMENT_POLICIES: window.SETTLEMENT_POLICIES,
  ECON_CONSTANTS:     window.ECON_CONSTANTS,
  POLITICS_CONSTANTS: window.POLITICS_CONSTANTS,
  BUILDING_INCOME:    window.BUILDING_INCOME,
  BUILDING_CATALOG:   window.BUILDING_CATALOG,
  FACTION_FLAVOUR:    window.FACTION_FLAVOUR,
  OMENS:              window.OMENS,
  ROMANIZATION:       window.ROMANIZATION,
  SENATE_FACTIONS:    window.SENATE_FACTIONS,
  IMPERIAL_FACTIONS:  window.IMPERIAL_FACTIONS,
  RULING_CLASSES:     window.RULING_CLASSES,
  TIER_NAMES:         window.TIER_NAMES,
  TIER_INCOME:        window.TIER_INCOME,
  getUnitStats:       window.getUnitStats,
  getTerrainMod:      window.getTerrainMod,
  WEATHERS:           window.WEATHERS,        // data-weather.js (battle-weather.md)
  SEA_WEATHERS:       window.SEA_WEATHERS,
  WEATHER_LOOKS:      window.WEATHER_LOOKS,
  NAVAL_CONSTANTS:    window.NAVAL_CONSTANTS,
  WARSHIP_STATS:      window.WARSHIP_STATS,
  NAVAL_SIM:          window.NAVAL_SIM,
  getWarshipStats:    window.getWarshipStats,
});
