// ─────────────────────────────────────────────────────────────────────────────
// data-units-special.js — each people's special (docs/features/Implemented/unique-units.md)
// A special is a unit of its own that sits in one of the four columns (`cls`) and counts as that
// class wherever a class is counted; its stats, body, card and traits are its own. One per people,
// keyed by its owner key, so no people can ever raise another's: Rome's, Pontus's, Macedon's,
// Parthia's, Gaul's, Carthage's and Egypt's.
// Loads after data-units-combat.js. Pure data.
//
//   id      — the unit record's `special`
//   cls     — the column it sits in, and the class it counts as
//   name    — the unit; man — one of them; prefix — its tier names, as the troop trees'
//   body    — its painter and cell (unit-sprites-parts-beasts.js; the triarius and the belly-bowman,
//             unit-sprites-parts.js),
//             or a class's; `look` its kit (UNIT_LOOKS)
//   figures — a unit's figures on the field (UNIT_FIGURE_SCALE is 10)
//   stats   — tier I; II and III scale by TIER_STAT_MULT, SPECIAL_TIER_HP and TIER_UPKEEP_MULT
//   speed   — × its class's pace on the field
//   traits  — its behaviours in a field battle (battle-traits.js), with their numbers:
//             trample { men struck a charge, reach (px from the first), dmg (× the charge's blow) };
//             terror { reach (px), horse (× a horse charge's blow on it) };
//             rampage { panicPerHit (its own morale, each step it is wounded), reach (px), strike
//             (× its blow on its own men as it runs) };
//             reserve { reach (px: no enemy nearer, it kneels while it stands still) };
//             steady { mult (× its side's chance a cohort breaks, while one stands out of the fight),
//             reach (px), nerve (engine v2: × the nerve a cohort before it loses — as a general's
//             reach, the stronger of the two) }; spearWall { take (× a horse's or beast's charge on it), back
//             (× its blow back on the charger) };
//             javelins { range (px from the enemy's front it throws at), weight (× an arrow's hit) };
//             hunter { mult (× its blows and javelins on beasts), panic (a struck
//             beast's morale), charged (× their charge on it) }; evade { take (× a horse's charge
//             on it), px (it falls back) }; roughGround (no defence bonus for the enemy's hill or
//             forest, no river penalty attacking);
//             kontos { reach (px behind the first), dmg (× the charge's blow on the man behind him) };
//             armoured { missile (× an arrow's or javelin's hit on it) }; tire { speed (× its pace after
//             its first charge) }; legs { mult (× a foot soldier's blow on it) }; sworn (it never flees or
//             breaks on its own nerve);
//             assault { ticks (combat ticks from its unit's first blow), mult (× its blows till then) };
//             unshaken (a charge or a beast costs its army no nerve);
//             heavyBolt { every (it looses every n-th volley), mult (× the bolt's hit), armour (the share
//             of an armoured man's turning that counts against it; shields' arrowResist never does), aim
//             (px, engine v2: the crew looses at the nearest armoured rider or beast this near, else as
//             any archer), panic (a struck beast's morale: maddened, it runs amok through its own side) }
//   deploy  — where it stands: front · wing · screen · line · reserve · rear
//   recruit — cost; the building its city needs (and `also` a second); the provinces it is raised in
//             (and their word); `minTier` the city's least tier; how many an army and a garrison may hold
//   moraleWeight — one figure lost weighs as this many men in its army's morale
//   worth   — auto-resolve weight a unit; null: read from its stats as any unit's is. Fitted where
//             the formula missed realtime (it reads no traits): between a ladder attacking and one holding,
//             2 units in an army of 14 (combat-rebalance.md §11)
//   lore    — per tier; sheet — the faction screen's ? (one line of history, three rows)
// Every number is a first guess, fitted in the special's phase (plan §9).
// ─────────────────────────────────────────────────────────────────────────────
const SPECIAL_TIER_HP = [1, 1.18, 1.33];
// Prices: each a premium, the elephants dearest (the user, 2026-11-02: "premium but not as much as
// elephant", then 30–40 % cheaper) — elephants 750 / 100, Grivpanvar 360 / 50, Soldurii 300 / 40,
// triarii 290 / 40, Bastarnae 260 / 35, Belly-Bows 230 / 30, Agrianians 200 / 25.
const SPECIAL_UNITS = {
  rome: {
    id: 'triarii', cls: 'heavy',
    name: 'Triarii', man: 'Triarius', prefix: ['', 'Veteran ', 'Elite '],
    body: 'triarius', look: 'uu_triarius', figures: 10,
    stats: { hp: 48, attack: 24, defence: 30, armour: 50, morale: 70, charge: 0, upkeep: 40 },
    traits: { reserve: { reach: 60 }, steady: { mult: 0.6, reach: 60, nerve: 0.8 }, spearWall: { take: 0.5, back: 0.8 } },
    deploy: 'reserve',
    recruit: { cost: 290, building: 'barracks', provinces: ['rome'], where: 'Italia', perArmy: 3, perGarrison: 2 },
    moraleWeight: null,
    worth: 2.1,   // fitted to realtime (combat-rebalance.md §11): 2.13 attacking, 2.09 holding; the formula reads no traits
    lore: ['The legion\'s oldest men, kneeling behind the line with the hasta planted.',
      'Men who have seen the line give way, and closed it.',
      'Grey veterans of a dozen campaigns: when it comes to them, it holds.'],
    sheet: { history: '"It has come to the triarii": the legion\'s last line (Livy 8.8).',
      rows: ['Wait in the last line', 'Steady the line ahead', 'Break the charge'] },
  },
  pontic: {
    id: 'bastarnae', cls: 'heavy',
    name: 'Bastarnae', man: 'Bastarna', prefix: ['', 'Veteran ', 'Elite '],
    body: 'heavy', look: 'uu_bastarna', figures: 10,
    stats: { hp: 54, attack: 32, defence: 26, armour: 30, morale: 65, charge: 0, upkeep: 35 },
    traits: { assault: { ticks: 12, mult: 1.5 }, unshaken: {} },
    deploy: 'line',
    // over the sea from the Danube mouth: any city of Pontus's with its Barracks and a Harbor
    recruit: { cost: 260, building: 'barracks', also: 'harbor', provinces: null, where: null, perArmy: 3, perGarrison: 2 },
    moraleWeight: null,
    worth: 1.9,   // fitted to realtime (combat-rebalance.md §12): 1.22 attacking, 2.50 holding; the formula reads no traits
    lore: ['Big men from the Danube mouth, hired across the Euxine with their own chiefs.',
      'Warriors who have broken a line at the first rush, and know it.',
      'Mithridates\' own Bastarnae, "the bravest race of all".'],
    sheet: { history: '"The bravest race of all", said Mithridates (Appian, Mithr. 69).',
      rows: ['Crushing first clash', 'Charges don\'t shake them', 'Big men, slow to fall'] },
  },
  macedon: {
    id: 'agrianians', cls: 'light',
    name: 'Agrianians', man: 'Agrianian', prefix: ['', 'Veteran ', 'Elite '],
    body: 'light', look: 'uu_agrianian', figures: 10,
    stats: { hp: 30, attack: 24, defence: 22, armour: 20, morale: 65, charge: 0, upkeep: 25 },
    traits: { javelins: { range: 70, weight: 1.5 }, hunter: { mult: 1.6, panic: 3, charged: 0.5 }, evade: { take: 0.6, px: 14 }, roughGround: {} },
    deploy: 'screen',
    recruit: { cost: 200, building: null, provinces: ['macedonia', 'thrace'], where: 'Macedonia and Thrace', perArmy: 3, perGarrison: 2 },
    moraleWeight: null,
    worth: 1.6,   // fitted to realtime (combat-rebalance.md §11): 1.21 attacking, 1.98 holding; the formula reads no traits
    lore: ['Hillmen from the upper Strymon, a pair of javelins and a pelta each.',
      'Skirmishers who know how a charge comes, and how to step out of its way.',
      'Alexander\'s favourites: first up the rock, first among the chariots.'],
    sheet: { history: 'They took Darius\'s chariots at Gaugamela, 331 BCE.',
      rows: ['Hunt elephants', 'Javelins at the head of the line', 'At home on rough ground'] },
  },
  parthia: {
    id: 'grivpanvar', cls: 'cav',
    name: 'Grivpanvar', man: 'Grivpanvar', prefix: ['', 'Veteran ', 'Royal '],
    body: 'cav', look: 'uu_grivpanvar', figures: 10,
    stats: { hp: 26, attack: 26, defence: 16, armour: 60, morale: 65, charge: 34, upkeep: 50 },
    traits: { kontos: { reach: 20, dmg: 0.6 }, armoured: { missile: 0.35 }, tire: { speed: 0.7 }, legs: { mult: 1.3 } },
    deploy: 'wing',
    recruit: { cost: 360, building: 'stable', provinces: ['parthia'], where: 'Parthia', perArmy: 2, perGarrison: 2 },
    moraleWeight: null,
    worth: 3.5,   // fitted to realtime (combat-rebalance.md §12): 3.43 attacking, 3.52 holding; the formula reads no traits
    lore: ['The Arsacid nobility in iron to the hooves, the kontos in both hands.',
      'Lancers who have ridden through a Roman line and come back.',
      'Surena\'s own: the king\'s lancers, the last word of a Parthian battle.'],
    sheet: { history: 'Surena\'s iron lancers at Carrhae, 53 BCE.',
      rows: ['The lance runs through two', 'Arrows glance off', 'Slow, and they tire'] },
  },
  gaul: {
    id: 'soldurii', cls: 'heavy',
    name: 'Soldurii', man: 'Soldurius', prefix: ['', 'Veteran ', 'Elite '],
    body: 'heavy', look: 'uu_soldurius', figures: 10,
    stats: { hp: 46, attack: 30, defence: 24, armour: 45, morale: 75, charge: 0, upkeep: 40 },
    traits: { sworn: {}, armoured: { missile: 0.7 } },
    deploy: 'line',
    recruit: { cost: 300, building: 'barracks', provinces: ['gaul'], where: 'Gaul', perArmy: 3, perGarrison: 2 },
    moraleWeight: null,
    worth: 2.1,   // fitted to realtime (combat-rebalance.md §11): 1.53 attacking, 2.75 holding; the formula reads no traits
    lore: ['A chief\'s sworn men, in mail and with the long sword, fed at his table.',
      'Men who have stood by their lord through a lost day and come home with him.',
      'The Arverni kings\' own: they share their chief\'s fortune, and his death.'],
    sheet: { history: 'Sworn to their chief: none was known to outlive him (Caesar, BG 3.22).',
      rows: ['They never flee', 'Mail against arrows', 'Hold to the last'] },
  },
  egypt: {
    id: 'gastraphetai', cls: 'arc',
    name: 'Belly-Bows', man: 'Belly-bowman', prefix: ['', 'Veteran ', 'Royal '],
    body: 'bellybow', look: 'uu_bellybow', figures: 10,
    stats: { hp: 12, attack: 24, defence: 12, armour: 15, morale: 50, charge: 0, upkeep: 30 },
    traits: { heavyBolt: { every: 2, mult: 1.5, armour: 0.5, aim: 720, panic: 4 } },
    deploy: 'rear',
    // the engineers of a great city: an Archery Range in a city of tier 4 or more (Alexandria is 5)
    recruit: { cost: 230, building: 'archery_range', provinces: null, where: null, minTier: 4, perArmy: 3, perGarrison: 2 },
    moraleWeight: null,
    worth: 1,   // fitted to realtime (combat-rebalance.md §12): 1.08 attacking, 0.89 holding; the formula reads no traits
    lore: ['Alexandrian engineers\' bows, spanned against the belly, a heavy bolt in the groove.',
      'Crews who have sent a bolt through a shield and the man behind it.',
      'The king\'s own artillerists: slow to span, and nothing stops what they loose.'],
    sheet: { history: 'Alexandria\'s engineers, paid by the kings (Philo, Belopoeica 50–51).',
      rows: ['A heavy bolt, half as often', 'Shields don\'t stop it', 'Made for armour'] },
  },
  carthage: {
    id: 'war_elephants', cls: 'cav',
    name: 'War Elephants', man: 'War elephant', prefix: ['', 'Veteran ', 'Elite '],
    body: 'elephant', figures: 3,
    stats: { hp: 160, attack: 26, defence: 10, armour: 45, morale: 50, charge: 40, upkeep: 100 },
    speed: 0.55,
    traits: { beast: {}, trample: { men: 4, reach: 22, dmg: 0.75 }, terror: { reach: 90, horse: 0.5 }, rampage: { panicPerHit: 2, reach: 12, strike: 0.6 } },
    deploy: 'front',
    // a premium, not a line unit: beyond the starting treasury, so a mid-game prize, and dear to keep
    // (100 Au a turn, stats.upkeep) — the user, 2026-11-02
    recruit: { cost: 750, building: 'stable', provinces: ['carthage', 'numidia', 'mauretania'], where: 'Africa', minTier: 4, perArmy: 2, perGarrison: 2 },
    moraleWeight: 5,
    worth: 2.6,   // fitted to realtime (combat-rebalance.md §12): 1.93 attacking, 3.29 holding; the formula reads no traits
    lore: ['North African forest elephants, smaller than the Indian kind, a mahout on every neck.',
      'Beasts that have smelled blood and stood the trumpets.',
      'Old bulls that know the battle line, and the mahouts who know them.'],
    sheet: { history: 'Xanthippus\'s hundred broke Regulus\'s legions at Tunis, 255 BCE.',
      rows: ['Trample through the line', 'Horses won\'t face them', 'Maddened, they turn on their own'] },
  },
};

// What each trait is called and does, for the stat panel's Traits rows (one short line each).
const SPECIAL_TRAIT_INFO = {
  beast:   { name: 'Beast',   glyph: 'miles',  tip: 'Three huge beasts, not ten men: slow to start, hard to stop.' },
  trample: { name: 'Trample', glyph: 'ictus',  tip: 'Its charge strikes every man along its path, not only the first.' },
  terror:  { name: 'Terror',  glyph: 'larva',  tip: 'The cohorts it reaches are shaken. Horses won\'t face it: their charge on it strikes at half.' },
  rampage: { name: 'Rampage', glyph: 'signum', tip: 'Missiles and wounds madden it. Broken, it runs back through its own side.' },
  reserve:     { name: 'Reserve',      glyph: 'cohors',   tip: 'Waits, kneeling, in the last line; closes up as the line ahead thins or breaks.' },
  steady:      { name: 'Steady',       glyph: 'fractum',  tip: 'While they stand out of the fight, the line ahead breaks less often.' },
  spearWall:   { name: 'Spear wall',   glyph: 'scutum',   tip: 'Horse and beasts charging them strike at half, and take a blow back.' },
  javelins:    { name: 'Javelins',     glyph: 'pilum',    tip: 'One throw as the lines close, then they fight as light foot.' },
  hunter:      { name: 'Hunter',       glyph: 'insidiae', tip: 'They strike beasts harder and madden them; a beast\'s charge on them strikes at half.' },
  evade:       { name: 'Evade',        glyph: 'umbra',    tip: 'Charged by horse, they give way: the blow lands lighter and they fall back.' },
  roughGround: { name: 'Rough ground', glyph: 'montes',   tip: 'Hills, forest and rivers cost them nothing.' },
  kontos:      { name: 'Kontos',       glyph: 'conti',    tip: 'The long lance runs on through the man it strikes: their charge strikes the man behind him too.' },
  armoured:    { name: 'Armoured',    glyph: 'testudo',  tip: 'Their armour turns arrows and javelins: they strike them at less than full force.' },
  tire:        { name: 'Tire',         glyph: 'hora',     tip: 'Slower after their first charge, for the rest of the battle.' },
  legs:        { name: 'Bare legs',    glyph: 'equus',    tip: 'Foot fighting them hand to hand strike harder: the horses\' legs are bare.' },
  assault:     { name: 'Assault',      glyph: 'furor',    tip: 'Their first clash lands hardest: for its first seconds their blows strike half again as hard.' },
  unshaken:    { name: 'Unshaken',     glyph: 'columna',  tip: 'Charges and beasts don\'t shake them: their army loses no nerve to one.' },
  heavyBolt:   { name: 'Heavy bolt',   glyph: 'arcus',    tip: 'They loose every second volley, a heavier bolt, at armoured horse and beasts first: shields don\'t stop it, armour only half, and it maddens a beast.' },
  sworn:       { name: 'Sworn',        glyph: 'vexillum', tip: 'They never flee or break on their own: they hold until they fall or their army breaks.' },
};
