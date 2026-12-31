/* ============================================================================
 * data-unit-tiers.js — what a unit's men have earned by their tier (docs/features/unit-sprites-v2.md, "Tiers").
 *
 * UNIT_TIER_TOUCHES[<kit>][<class>] = [tier I, tier II, tier III]: the small things painted on the battle's men over
 * their kit (unit-sprites-tiers.js TOUCHES holds the painters). A tier keeps what the ones before it had. Kits are
 * UNIT_DRAW_KITS' (data-units-combat.js); one without an entry, or without the class, wears its family's
 * (UNIT_TIER_FAMILY), or else `any`. The riders are dressed by
 * unit-sprites-horse.js, the beasts by their own painters.
 * ==========================================================================*/
const UNIT_TIER_TOUCHES = {
  any: {
    heavy: [['folds'], ['shoulders', 'greaves'], ['brow', 'emblem']],
    light: [['folds', 'sleeves', 'strap'], ['buckle', 'bracers'], ['leather_vest', 'emblem']],
    arc:   [['folds', 'sleeves', 'strap', 'bracers'], ['buckle', 'leather_vest'], ['feather', 'trim']],
  },
  // Rome: medals on the chest and the crest turned across the helmet; the light foot's wolf skin
  rome: {
    heavy: [['folds', 'pteruges'], ['shoulders', 'greaves'], ['phalerae', 'crest_fan', 'emblem']],
    light: [['folds', 'sleeves', 'strap'], ['pelt', 'buckle'], ['pelt_hood', 'bracers', 'emblem']],
    arc:   [['folds', 'sleeves', 'strap', 'bracers'], ['buckle', 'leather_vest'], ['feather', 'phalerae']],
  },
  // The Greeks' and Macedon's: greaves, linen, the star on the shield
  greek: {
    heavy: [['folds', 'pteruges'], ['shoulders', 'greaves'], ['brow', 'emblem', 'trim']],
    light: [['folds', 'sleeves', 'strap'], ['linen', 'buckle'], ['greaves', 'emblem', 'trim']],
    arc:   [['folds', 'sleeves', 'strap', 'bracers'], ['linen', 'buckle'], ['feather', 'trim']],
  },
  carthage: {
    heavy: [['folds', 'pteruges'], ['shoulders', 'greaves'], ['brow', 'emblem', 'trim']],
    light: [['folds', 'sleeves', 'strap'], ['linen', 'buckle', 'beard'], ['greaves', 'armrings', 'emblem']],
    arc:   [['folds', 'sleeves', 'strap'], ['pelt', 'buckle'], ['armrings', 'feather']],
  },
  // The Gauls': checked cloth, the torc, arm rings
  gaul: {
    heavy: [['folds', 'moustache'], ['checks', 'shoulders'], ['torc', 'brow', 'emblem']],
    light: [['bracers'], ['torc', 'buckle', 'moustache'], ['armrings', 'pelt', 'emblem']],
    arc:   [['folds', 'sleeves', 'strap', 'bracers'], ['checks', 'buckle'], ['torc', 'armrings']],
  },
  // Egypt's: the broad collar, the striped sash
  egypt: {
    heavy: [['folds'], ['greaves', 'sash'], ['wide_collar', 'brow', 'emblem']],
    light: [['folds', 'strap'], ['sash', 'bracers'], ['wide_collar', 'armrings']],
    arc:   [['folds', 'strap', 'bracers'], ['sash', 'armrings'], ['wide_collar', 'feather']],
  },
  // The people of the Nile's own: the linen corselet, the wig bound with a fillet, the broad collar; no metal on their legs
  egyptian: {
    heavy: [['folds', 'strap'], ['linen', 'sash', 'bracers'], ['wide_collar', 'fillet', 'armrings', 'emblem']],
    light: [['folds', 'strap'], ['sash', 'fillet'], ['wide_collar', 'armrings', 'feather']],
    arc:   [['folds', 'strap', 'bracers'], ['linen', 'sash'], ['wide_collar', 'armrings', 'feather']],
  },
  // Parthia's and the East's: beards, bordered robes, scales
  eastern: {
    heavy: [['folds'], ['beard', 'shoulders', 'trim', 'sash'], ['torc', 'emblem', 'brow']],
    light: [['folds', 'sleeves', 'strap'], ['beard', 'trim', 'sash'], ['scales', 'torc', 'emblem']],
    arc:   [['folds', 'sleeves', 'strap', 'bracers'], ['beard', 'trim', 'sash'], ['scales', 'torc']],
  },
  // The Thracians, the Dacians and their neighbours
  thracian: {
    heavy: [['folds'], ['shoulders', 'greaves'], ['armrings', 'brow', 'emblem', 'trim']],
    light: [['folds', 'sleeves', 'strap'], ['pelt', 'buckle'], ['greaves', 'armrings', 'emblem']],
    arc:   [['folds', 'sleeves', 'strap', 'bracers'], ['pelt', 'buckle'], ['armrings', 'feather']],
  },
  // The Germans and the steppe: furs, rings of bronze
  northern: {
    heavy: [['folds', 'strap'], ['pelt', 'armrings'], ['torc', 'emblem', 'buckle']],
    light: [['bracers'], ['pelt', 'buckle'], ['armrings', 'torc', 'emblem']],
    arc:   [['folds', 'sleeves', 'strap', 'bracers'], ['pelt'], ['armrings', 'torc']],
  },
  // The Iberians, the Italics, the Numidians: discs on the chest, bordered white cloth
  southern: {
    heavy: [['folds', 'strap'], ['greaves', 'trim'], ['phalerae', 'brow', 'emblem']],
    light: [['folds', 'sleeves', 'strap'], ['trim', 'bracers'], ['phalerae', 'armrings', 'emblem']],
    arc:   [['folds', 'sleeves', 'strap'], ['trim', 'bracers'], ['pelt', 'armrings']],
  },
};
const UNIT_TIER_FAMILY = {
  macedon: 'greek', seleucid: 'greek', epirus: 'greek', attalid: 'greek', pontic: 'greek', galatia: 'gaul', celtic: 'gaul',
  parthia: 'eastern', armenia: 'eastern', cappadocia: 'eastern', arab: 'eastern', caucasian: 'eastern',
  bithynia: 'thracian', dacian: 'thracian', illyrian: 'thracian',
  germanic: 'northern', steppe: 'northern', iberian: 'southern', italic: 'southern', numidian: 'southern',
};
// The metal a tier wears, as on its card (scripts/unit-card-art/tiers.js): at I hide in place of armour and helmet, at II
// his people's own, at III gilt — bright steel for the kits named. Shields and cloth never change: they tell the sides apart.
const UNIT_TIER_METAL = {
  1: { armor: '#7a502c', helm: '#8e6638' },
  3: { armor: '#d09a38', helm: '#dea038' },
  steel: { kits: ['parthia', 'armenia', 'cappadocia', 'eastern', 'steppe'], armor: '#9aa4b0' },
  hat: ['caucasian', 'arab', 'eastern', 'egyptian'],      // (a hide cap, a headcloth: never metal)
};
// The metal of a man's weapon by tier (docs/features/Implemented/weapons-in-pixels.md): bl a blade, blL its lit edge and point, blD its
// back; st, stL, stD a spear's or an axe's head; its socket; the hilt and the pommel; grip the leather wound about a shaft
// (null: his people's cloak). At I old dull iron in plain wood, at II good steel with bronze, at III bright steel, gilt.
const UNIT_TIER_ARMS = {
  1: { bl: '#a4a5a0', blL: '#cccdc6', blD: '#6c6c66', st: '#8c8d88', stL: '#b8b9b2', stD: '#5c5c56', socket: '#46403a', hilt: '#6b4a2a', hiltD: '#46301a', grip: '#5a3a20' },
  2: { bl: '#c2c8cc', blL: '#eceff0', blD: '#7c858c', st: '#a4acb2', stL: '#dde2e4', stD: '#666e76', socket: '#8a5c26', hilt: '#a8742e', hiltD: '#5a3818', grip: '#4a2c18' },
  3: { bl: '#d4dade', blL: '#fafaf4', blD: '#8a949c', st: '#b8c0c8', stL: '#f2f4f2', stD: '#727c86', socket: '#d8a032', hilt: '#e4b040', hiltD: '#8a2418', grip: null },
};
window.UNIT_TIER_ARMS = UNIT_TIER_ARMS;
window.UNIT_TIER_TOUCHES = UNIT_TIER_TOUCHES;
window.UNIT_TIER_METAL = UNIT_TIER_METAL;
window.UNIT_TIER_FAMILY = UNIT_TIER_FAMILY;
