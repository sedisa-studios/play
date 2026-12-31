/* ============================================================================
 * data-battle-rts-lands.js — the lands a Battle V3 field may lie in (docs/features/Implemented/battle-obstacles.md; read through
 * battle-rts-land.js). Each:
 *   trees       the kinds in its woods, by their share (none: no wood grows there); lone: those that stand alone
 *   orchard     what its orchards grow (people: as its people plant — olives, fruit —, held to what grows there)
 *   edge        how a field's edge is kept where its people's way doesn't fit the land (hedge → stone)
 *   solid, past, strip, wing   what lies on its fields (battle-rts-obstacles.js lay; no solid: an open land)
 *   ruin, wall  how those are built: stone (dressed), field (field stones, charred timbers), mud (brick)
 *   meadow      its grass: hay and lush (the shares of the ground that stand tall, that are short and green), path
 *               (trodden ways), flowers, straw (the tall grass's own ramp, or 'fern': bracken; none: the season's straw)
 *   flat        how much of the rolling ground and the hills about it there is (none: 1)
 *   mountains   on how many sides, how high (× the country's)
 *   wild        the open country round the field (battle-rts-country.js), as shares of view3d.country.wild; hedged: its
 *               lines of trees stand on hedges; flocks: what grazes
 *   rocks       rock fields in the near land (× view3d.pieces.near)
 * ==========================================================================*/
(function () {
  'use strict';

  window.BATTLE_RTS.landOf = {
    climate: { northern: 'temperate', highland: 'highland', mediterranean: 'mediterranean', arid: 'mediterranean' },
    steppe: ['scythia', 'sarmatia', 'maeotis'],
    nile: ['egypt', 'mesopotamia', 'parthia'], nileOf: ['egyptian', 'parthian', 'egypt', 'parthia'],   // (the sandbox: a style, or whose town it is)
    // (towns whose land is not their province's weather's: the warm coasts of the cold provinces, wet Colchis and the green
    // west of Spain and Gaul, the plateaus, the steppe's shore)
    towns: { tarsus: 'mediterranean', dyrrhachium: 'mediterranean', salonae: 'mediterranean', corinthus: 'mediterranean', pella: 'mediterranean', thessalonika: 'mediterranean', byzantium: 'mediterranean', chersonesus: 'mediterranean',
      dioscurias: 'highland', phasis: 'highland', trapezus: 'highland', arbela: 'highland', numantia: 'highland', lancia: 'highland', burdigala: 'temperate', bracara: 'temperate',
      panticapaeum: 'steppe', neapolis_sc: 'steppe', phanagoria: 'steppe' },
    // (the sandbox names no town: whose land it is tells the climate)
    people: { gallic: 'northern', germanic: 'northern', dacian: 'highland', illyrian: 'highland', pontic: 'highland', caucasian: 'highland', macedonian: 'highland' },
  };
  window.BATTLE_RTS.lands = {
    temperate: { trees: { oak: 1 }, lone: ['oak'], orchard: 'fruit', edge: {},
      solid: ['crag', 'crag', 'ruin'], past: ['crag', 'windfall', 'stones', 'hedge'], strip: ['windfall', 'hedge', 'windfall', 'wall'], wing: ['windfall', 'hedge', 'stones', 'crag'],
      ruin: 'field', wall: 'stone', meadow: { hay: 0.16, lush: 0.42, path: 1, flowers: 1.2 },
      mountains: { sides: [0, 1], h: 0.4 }, wild: { fields: 1, lines: 1.2, clumps: 1.2, lone: 1, hedged: true, flocks: ['sheep', 'ox'] }, rocks: 1 },
    highland: { trees: { oak: 1 }, lone: ['oak'], orchard: 'fruit', edge: { hedge: 'stone' },
      solid: ['crag', 'crag', 'ruin'], past: ['crag', 'stones', 'windfall', 'wall'], strip: ['wall', 'windfall', 'stones', 'thorn'], wing: ['crag', 'stones', 'windfall', 'wall'],
      ruin: 'field', wall: 'stone', meadow: { hay: 0.26, lush: 0.24, path: 1, flowers: 1 },
      mountains: { sides: [2, 2], h: 1 }, wild: { fields: 0.7, lines: 0.6, clumps: 1, lone: 1, hedged: false, flocks: ['sheep', 'sheep', 'ox'] }, rocks: 2 },
    mediterranean: { trees: { oak: 3, olive: 2, cypress: 1 }, lone: ['olive', 'cypress', 'oak'], orchard: 'people', edge: { hedge: 'stone' },
      solid: ['ruin', 'crag'], past: ['vines', 'wall', 'crag', 'stones'], strip: ['wall', 'vines', 'windfall', 'wall'], wing: ['vines', 'crag', 'stones', 'wall', 'thorn'],
      ruin: 'stone', wall: 'stone', meadow: { hay: 0.3, lush: 0.18, path: 1, flowers: 1 },
      mountains: { sides: [1, 2], h: 0.8 }, wild: { fields: 1, lines: 0.6, clumps: 0.8, lone: 1.2, hedged: false, flocks: ['sheep', 'sheep', 'ox'] }, rocks: 1 },
    steppe: { trees: null, lone: [], orchard: null, edge: { hedge: 'none', stone: 'none' },
      solid: [], past: ['stones', 'thorn'], strip: ['wagons', 'thorn', 'wagons'], wing: ['stones', 'thorn', 'wagons'],
      ruin: 'field', wall: 'stone', meadow: { hay: 0.95, lush: 0.05, path: 0.6, flowers: 0.6, straw: ['#5e5a2c', '#7c743a', '#9c904c', '#bcae66', '#d8cc88'] },
      flat: 0.55, mountains: { sides: [0, 0], h: 0 }, wild: { fields: 0, lines: 0, clumps: 0, lone: 0, hedged: false, flocks: ['horse', 'horse', 'sheep'] }, rocks: 0 },
    riverland: { trees: { palm: 1 }, lone: ['palm'], orchard: 'palm', edge: { hedge: 'mud', stone: 'mud', fence: 'mud' },
      solid: ['ruin'], past: ['ditch', 'wall', 'ruin'], strip: ['ditch', 'ditch', 'wall'], wing: ['ditch', 'ruin', 'wall'],
      ruin: 'mud', wall: 'mud', meadow: { hay: 0.1, lush: 0.5, path: 1, flowers: 0.35, straw: ['#3a4a1e', '#50602a', '#687a34', '#828f42', '#9ca456'] },
      flat: 0.3, mountains: { sides: [0, 0], h: 0 }, wild: { fields: 1.6, lines: 0.5, clumps: 0.6, lone: 0.8, hedged: false, flocks: ['ox', 'ox', 'sheep'] }, rocks: 0 },
    forest: { trees: { oak: 1 }, lone: ['oak'], orchard: 'fruit', edge: {},
      solid: ['crag'], past: ['windfall', 'stones', 'crag'], strip: ['windfall', 'windfall', 'thorn', 'stones'], wing: ['windfall', 'stones', 'crag', 'thorn'],
      ruin: 'field', wall: 'stone', meadow: { hay: 0.24, lush: 0.36, path: 1, flowers: 0, straw: 'fern' },
      mountains: { sides: [0, 1], h: 0.4 }, wild: { fields: 0.3, lines: 0, clumps: 2.4, lone: 1.2, hedged: false, flocks: [] }, rocks: 1 },
    scrub: { trees: { olive: 3, cypress: 1 }, lone: ['olive', 'olive', 'cypress'], orchard: 'olive', edge: { hedge: 'stone' },
      solid: ['crag', 'crag', 'ruin'], past: ['thorn', 'stones', 'wall', 'crag'], strip: ['thorn', 'wall', 'stones'], wing: ['crag', 'thorn', 'stones'],
      ruin: 'stone', wall: 'stone', meadow: { hay: 0.34, lush: 0, path: 1, flowers: 0 },
      mountains: { sides: [1, 2], h: 0.8 }, wild: { fields: 0.5, lines: 0, clumps: 0.7, lone: 1.4, hedged: false, flocks: ['goat', 'goat', 'sheep'] }, rocks: 3 },
    cliffs: { trees: { palm: 1 }, lone: [], orchard: 'palm', edge: { hedge: 'mud', stone: 'mud', fence: 'mud' },
      solid: ['crag', 'ruin', 'crag'], past: ['stones', 'thorn', 'crag'], strip: ['stones', 'wall', 'thorn'], wing: ['crag', 'stones', 'crag'],
      ruin: 'mud', wall: 'mud', meadow: { hay: 0.12, lush: 0, path: 1, flowers: 0 },
      mountains: { sides: [2, 2], h: 0.5 }, wild: { fields: 0.4, lines: 0, clumps: 0.15, lone: 0.1, hedged: false, flocks: ['goat'] }, rocks: 4 },
    sand: { trees: { palm: 1 }, lone: [], orchard: 'palm', edge: { hedge: 'mud', stone: 'mud' },
      solid: ['crag', 'crag', 'ruin'], past: ['stones', 'thorn', 'crag'], strip: ['stones', 'thorn', 'wall'], wing: ['crag', 'stones', 'thorn'],
      ruin: 'mud', wall: 'mud', meadow: null,
      mountains: { sides: [1, 2], h: 1 }, wild: { fields: 0, lines: 0, clumps: 0, lone: 0, hedged: false, flocks: [] }, rocks: 4 },
  };
})();
