// ─────────────────────────────────────────────────────────────────────────────
// data-units-combat.js — units, combat, veterancy, generals data (§7-§9,
// §13-§13c, §15), extracted from data.js in the 2026-05 cleanup (Phase 6).
//   §7 FACTION_UNITS + TROOP_TREE_* · §7b battle sprite kits
//   §8 mercenaries · §9 generals data
//   §13 combat constants · §13b building income · §13c conquest constants
//   §15 veterancy + class stats + TROOP_TREES (computed at parse time)
// Loads AFTER data-world.js (uses FACTION_DATA keys), BEFORE data-game.js.
// Pure data + a one-line `factionUnits()` accessor that TROOP_TREES needs.
// ─────────────────────────────────────────────────────────────────────────────

// ── §7  UNITS & TROOP TREES ──────────────────────────────────────────────────
// FACTION_UNITS defines named units per class per faction.
// factionUnits(fid) and getTroopTree(fid) are tiny accessors that live
// next to their data because TROOP_TREES is computed from FACTION_UNITS at
// parse time.

// Unit class definitions per faction.
// heavy = heavy infantry (Barracks required), light = light infantry (no building)
// HP values drive makeInfantryUnit. Names appear in recruitment UI.
// look (optional): a signature-unit appearance, a UNIT_LOOKS id (§7b) — battle drawing only.
const FACTION_UNITS = {
  rome:    { heavy:{name:'Legionnaires',    hp:40}, light:{name:'Auxilia',         hp:22}, cav:{name:'Equites'},           arc:{name:'Sagittarii'      } },
  carthage:{ heavy:{name:'Sacred Band',     hp:33, look:'sacred_band'}, light:{name:'Libyan Spears',   hp:20}, cav:{name:'Punic Cavalry'},     arc:{name:'Balearic Slingers', look:'slinger'} },
  gaul:    { heavy:{name:'Chieftain Guard', hp:35},light:{name:'Warbands',         hp:24}, cav:{name:'Gallic Cavalry'},    arc:{name:'Skirmishers'      } },
  egypt:   { heavy:{name:'Cleruch Phalanx', hp:31}, light:{name:'Machimoi',        hp:20}, cav:{name:'Desert Cavalry'},    arc:{name:'Nubian Archers'   } },
  macedon: { heavy:{name:'Pezhetairoi',     hp:37}, light:{name:'Hypaspists',      hp:24, look:'hypaspist'}, cav:{name:'Companions'}, arc:{name:'Cretan Archers'   } },
  epirus:  { heavy:{name:'Epirote Guard',   hp:33}, light:{name:'Molossian Levies', hp:22}, cav:{name:'Epirote Horse'},     arc:{name:'Chaonian Archers' } },
  parthia: { heavy:{name:'Savaran',         hp:29}, light:{name:'Levy Spearmen',   hp:18}, cav:{name:'Parthian Lancers', look:'uu_parthian_lancer'}, arc:{name:'Horse Archers', look:'horse_archer'} },
  pontic:  { heavy:{name:'Chalkaspides',    hp:35}, light:{name:'Chalybes',        hp:22}, cav:{name:'Paphlagonian Horse'}, arc:{name:'Pontic Archers'   } },
  bithynia:{ heavy:{name:'Thracian Guard',  hp:33}, light:{name:'Propontis Levies', hp:20}, cav:{name:'Bithynian Horse'},   arc:{name:'Bithynian Archers'} },
  attalid: { heavy:{name:'Pergamene Phalanx',hp:35}, light:{name:'Mercenary Peltasts',hp:22}, cav:{name:'Attalid Companions'}, arc:{name:'Aegean Archers'  } },
  galatia: { heavy:{name:'Galatian Guard',  hp:33}, light:{name:'Tribal Warbands', hp:24}, cav:{name:'Tetrarch Cavalry'},  arc:{name:'Highland Javelinmen'} },
  cappadocia:{ heavy:{name:'Plateau Guard', hp:33}, light:{name:'Cappadocian Levies', hp:22}, cav:{name:'Ariarathid Horse'}, arc:{name:'Mountain Archers' } },
  seleucid:{ heavy:{name:'Argyraspides',    hp:35}, light:{name:'Pantodapoi',      hp:20}, cav:{name:'Companion Agema'},   arc:{name:'Syrian Archers'   } },
  armenia: { heavy:{name:'Azat Infantry',   hp:33}, light:{name:'Highland Levies', hp:22}, cav:{name:'Armenian Nobles'},   arc:{name:'Mountain Archers' } },
  neutral: { heavy:{name:'Warriors',        hp:31}, light:{name:'Militia',         hp:20}, cav:{name:'Horsemen'},          arc:{name:'Bowmen'           } },
};
// A minor people's roster, by its culture (docs/features/Implemented/culture-rosters.md): the four arms in their own names and,
// where they have one, looks. The names sit inside the tiers' "Veteran X", so none starts with a tier's word.
const CULTURE_UNITS = {
  celtic:    { heavy:{name:'Swordsmen', hp:31}, light:{name:'Tribal Levy', hp:20}, cav:{name:'Celtic Horse'}, arc:{name:'Slingers', look:'slinger'} },
  germanic:  { heavy:{name:'Retinue', hp:31}, light:{name:'Framea Spearmen', hp:20}, cav:{name:'Mounted Warriors'}, arc:{name:'Javelin Throwers', look:'javelineer'} },
  greek:     { heavy:{name:'Hoplites', hp:31}, light:{name:'Peltasts', hp:20}, cav:{name:'Hippeis'}, arc:{name:'Toxotai'} },
  italic:    { heavy:{name:'Apennine Warriors', hp:31}, light:{name:'Hill Levy', hp:20}, cav:{name:'Italic Horse'}, arc:{name:'Javelinmen'} },
  punic:     { heavy:{name:'Phoenician Spearmen', hp:31}, light:{name:'City Levy', hp:20}, cav:{name:'Iberian Horse'}, arc:{name:'Slingers', look:'slinger'} },
  iberian:   { heavy:{name:'Scutarii', hp:31}, light:{name:'Caetrati', hp:20}, cav:{name:'Iberian Horse'}, arc:{name:'Javelinmen'} },
  illyrian:  { heavy:{name:'Hill Spearmen', hp:31}, light:{name:'Sica Raiders', hp:20}, cav:{name:'Illyrian Horse'}, arc:{name:'Javelinmen', look:'javelineer'} },
  numidian:  { heavy:{name:'Numidian Spearmen', hp:31}, light:{name:'Tribal Skirmishers', hp:20}, cav:{name:'Numidian Horse'}, arc:{name:'Javelinmen'} },
  dacian:    { heavy:{name:'Falxmen', hp:31}, light:{name:'Comati', hp:20}, cav:{name:'Tarabostes Horse'}, arc:{name:'Archers'} },
  eastern:   { heavy:{name:'Kardakes', hp:31}, light:{name:'Levy', hp:20}, cav:{name:'Lancers'}, arc:{name:'Syrian Archers'} },
  steppe:    { heavy:{name:'Axemen', hp:31}, light:{name:'Herdsmen', hp:20}, cav:{name:'Lancers'}, arc:{name:'Horse Archers', look:'steppe_horse_archer'} },
  caucasian: { heavy:{name:'Shieldbearers', hp:31}, light:{name:'Hillmen', hp:20}, cav:{name:'Kartlian Riders'}, arc:{name:'Hill Archers'} },
  egyptian:  { heavy:{name:'Long Shields', hp:31}, light:{name:'Marshmen', hp:20}, cav:{name:'Nome Riders'}, arc:{name:'Nile Archers'} },
  arab:      { heavy:{name:'Caravan Guards', hp:31}, light:{name:'Desert Skirmishers', hp:20}, cav:{name:'Camel Riders', look:'camel'}, arc:{name:'Desert Archers'} },
};
// A faction's unit names and looks: its own, else its culture's, else the neutral list.
function factionUnits(fid) { return FACTION_UNITS[fid] || CULTURE_UNITS[((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid]) || {}).culture] || FACTION_UNITS.neutral; }

// Troop tier system: each (faction, class) gets a 3-tier progression.
// Tiers unlock from cumulative faction battle wins (TROOP_TREE_DEFAULT_UNLOCKS).
const TROOP_TREE_FACTIONS = [];   // the date's great powers (buildTroopTrees)
const TROOP_TREE_CLASS_ORDER = ['heavy', 'light', 'cav', 'arc'];
const TROOP_TREE_CLASS_LABELS = { heavy: 'Heavy Infantry', light: 'Light Infantry', cav: 'Cavalry', arc: 'Archers' };
/** Max distinct branches (heavy / light / cav / arc) you may levy per army per turn — 1 unit each. Does not use army.acted. */
const ARMY_RECRUIT_BRANCHES_PER_TURN = 3;
/** Mercenary bands hireable per army per turn; does not use army.acted (same as levy). */
const ARMY_MERC_PARTIES_PER_TURN = 1;
const TROOP_TREE_BASE_HP = { heavy: 30, light: 18, cav: 16, arc: 8 };
const TROOP_TREE_DEFAULT_UNLOCKS = {
  heavy: [{ level: 1, battles: 0 }, { level: 3, battles: 4 }, { level: 5, battles: 10 }],
  light: [{ level: 1, battles: 0 }, { level: 2, battles: 2 }, { level: 4, battles: 7 }],
  cav:   [{ level: 1, battles: 0 }, { level: 3, battles: 5 }, { level: 5, battles: 11 }],
  arc:   [{ level: 1, battles: 0 }, { level: 2, battles: 3 }, { level: 4, battles: 8 }],
};

// ── §7b  BATTLE SPRITE KITS ──────────────────────────────────────────────────
// The figure painters in unit-sprites.js paint a shared body per class, then
// compose the kit's named parts (part painters live there too). Each list is in
// PAINT ORDER — later parts overlap earlier ones, so reordering changes the art.
// FACTION_DATA.*.battleSprite picks the kit; colours come from FACTION_PAL, so
// one kit dresses many factions.
//   horse   — cavalry horse coat        bow — archer bow wood
//   arcMissile — what its archers loose when not arrows ('javelin': a people not known as archers)
const UNIT_DRAW_KITS = {
  rome: {
    heavy: ['mail_rings', 'helm_montefortino_bronze', 'plumes_hastati', 'shield_oval_spine', 'sword_gladius'],
    light: ['slung_javelin', 'cap_leather', 'shield_parma', 'javelins_pair'],
    cav:   ['crest_ridge', 'cloak_flowing', 'spear_raised'],
    arc:   ['helm_band'],
    horse: '#7a4818', bow: '#7a4818',
  },
  carthage: {
    heavy: ['helm_attic', 'shield_round', 'spear_short'],
    light: ['headband', 'shield_caetra', 'spear_light'],
    cav:   ['headband', 'spear_low'],
    arc:   ['headband'],
    horse: '#a07a48', bow: '#7a4818',
  },
  gaul: {
    heavy: ['helm_montefortino', 'shield_long', 'sword_long'],
    light: ['torso_bare', 'woad', 'hair_limed', 'shield_narrow', 'spear_light'],
    cav:   ['helm_finial', 'spear_heavy'],
    arc:   ['hood', 'face_open'],
    horse: '#5a3010', bow: '#7a4818',
  },
  egypt: {
    heavy: ['helm_attic', 'crest_plume', 'shield_round', 'pike_sarissa'],
    light: ['wig', 'collar', 'blade_bronze', 'shield_hide'],
    cav:   ['helm_plume', 'spear_short'],
    arc:   ['wig_short'],
    horse: '#9a6830', bow: '#5a2810',
  },
  macedon: {
    heavy: ['helm_phrygian', 'crest_plume', 'shield_slung', 'pike_sarissa'],
    light: ['hat_petasos', 'shield_pelta', 'javelin'],
    cav:   ['crest_plume', 'cloak_flowing_long', 'lance_xyston'],
    arc:   ['cap_leather'],
    horse: '#3a2010', bow: '#7a4818',
  },
  parthia: {
    heavy: ['armour_scale', 'helm_spangen', 'shield_round_small', 'spear_lance'],
    light: ['helm_conical', 'shield_buckler_wood', 'spear_light'],
    cav:   ['helm_finial', 'bow_horse'],
    arc:   ['helm_conical', 'scale_glints'],
    horse: '#2a1810', bow: '#5a2810',
  },
  pontic: {
    heavy: ['armour_bronze', 'shield_bronze', 'helm_phrygian_high', 'crest_plume_high', 'pike_sarissa_long'],
    light: ['armour_mail', 'face_bearded', 'helm_iron', 'shield_buckler_wood', 'javelin_iron'],
    cav:   ['armour_linen', 'cap_leather', 'lance_long'],
    arc:   ['armour_linen', 'cap_phrygian'],
    horse: '#4a3020', bow: '#5a2810',
  },
  neutral: {
    heavy: ['helm_cap', 'shield_plank', 'axe'],
    light: ['cloak_hooded', 'face_hooded', 'club'],
    cav:   ['cloak_short', 'spear_plain'],
    arc:   ['hood', 'face_shadowed'],
    horse: '#6a4828', bow: '#7a4818',
  },
  // Great powers that used to borrow a kit (battle-graphics-v2 slice 5).
  seleucid: {
    heavy: ['helm_phrygian', 'crest_plume', 'shield_silver', 'pike_sarissa_long'],
    light: ['slung_javelin', 'headcloth', 'shield_caetra', 'javelins_pair'],
    cav:   ['helm_boeotian', 'cloak_flowing_long', 'lance_xyston'],
    arc:   ['cap_pilos'],
    horse: '#5a4030', bow: '#6a3a18',
  },
  epirus: {
    heavy: ['helm_phrygian', 'crest_plume', 'shield_aspis', 'pike_sarissa'],
    light: ['cap_pilos', 'shield_caetra', 'javelin'],
    cav:   ['crest_plume', 'helm_boeotian', 'cloak_flowing', 'lance_xyston'],
    arc:   ['cap_pilos'],
    horse: '#4a3020', bow: '#6a3a18',
  },
  attalid: {
    heavy: ['armour_muscle', 'helm_attic', 'crest_hoplite', 'shield_slung', 'pike_sarissa'],
    light: ['slung_javelin', 'hat_petasos', 'shield_pelta', 'javelins_pair'],
    cav:   ['helm_boeotian', 'cloak_flowing_long', 'lance_xyston'],
    arc:   ['cap_pilos'],
    horse: '#7a5a3a', bow: '#6a3a18',
  },
  bithynia: {
    heavy: ['helm_phrygian_high', 'crest_plume_high', 'shield_oval_spine', 'spear_lance'],
    light: ['cap_pileus', 'rhomphaia'],
    cav:   ['slung_javelin', 'cap_pileus', 'cloak_flowing', 'javelins_cav'],
    arc:   ['cap_pileus'],
    horse: '#6a4a30', bow: '#5a2810',
  },
  cappadocia: {
    heavy: ['armour_scale', 'cap_tiara', 'shield_spara', 'spear_lance'],
    light: ['slung_javelin', 'cap_tiara', 'shield_buckler', 'javelins_pair'],
    cav:   ['slung_javelin', 'cap_tiara', 'cloak_flowing', 'javelins_cav'],
    arc:   ['cap_tiara'],
    horse: '#9a7048', bow: '#5a2810',
  },
  armenia: {
    heavy: ['mail_rings', 'cap_tiara', 'shield_round', 'spear_lance'],
    light: ['cap_tiara', 'shield_buckler_wood', 'javelin'],
    cav:   ['barding_scale', 'armour_scale_cav', 'tiara_points', 'lance_long'],
    arc:   ['cap_tiara'],
    horse: '#3a2818', bow: '#5a2810',
  },
  galatia: {
    heavy: ['torso_bare', 'torc', 'hair_limed', 'moustache', 'shield_long', 'sword_long'],
    light: ['slung_javelin', 'torso_bare', 'trousers_check', 'hair_limed', 'moustache', 'shield_narrow', 'javelins_pair'],
    cav:   ['crest_ridge', 'shield_cav_oval', 'cloak_flowing', 'spear_heavy'],
    arc:   ['slung_javelin', 'hair_long', 'javelin_throw'],
    arcMissile: 'javelin',   // its archers are javelinmen: they throw javelins (battle-vfx.js launchArrow)
    horse: '#5a3818', bow: '#7a4818',
  },
  // Culture kits (battle-graphics-v2 slice 4): the independent minors pick one via
  // FACTION_DATA.*.culture; the kit id is the culture name.
  celtic: {
    heavy: ['mail_rings', 'helm_montefortino', 'torc', 'shield_oval_spine', 'sword_long'],
    light: ['slung_javelin', 'trousers_check', 'hair_long', 'moustache', 'shield_narrow', 'javelins_pair'],
    cav:   ['cloak_short', 'shield_cav_oval', 'helm_finial', 'spear_heavy'],
    arc:   ['hair_long'],
    horse: '#6a4a2a', bow: '#7a4818',
  },
  iberian: {
    heavy: ['tunic_white', 'helm_crest_hair', 'shield_oval_spine', 'sword_falcata'],
    light: ['tunic_white', 'cap_sinew', 'shield_caetra', 'sword_falcata'],
    cav:   ['slung_javelin', 'shield_cav_round', 'cap_leather', 'javelins_cav'],
    arc:   ['slung_javelin', 'tunic_white', 'cap_sinew', 'javelin_throw'],
    arcMissile: 'javelin',   // its archers are javelinmen: they throw javelins (battle-vfx.js launchArrow)
    horse: '#5a3a20', bow: '#6a4020',
  },
  greek: {
    heavy: ['armour_muscle', 'helm_attic', 'crest_hoplite', 'shield_aspis', 'spear_hoplite'],
    light: ['slung_javelin', 'cap_pilos', 'shield_pelta', 'javelins_pair'],
    cav:   ['helm_boeotian', 'cloak_flowing', 'spear_raised'],
    arc:   ['cap_pilos'],
    horse: '#8a6a4a', bow: '#6a3a18',
  },
  germanic: {
    heavy: ['cloak_fur', 'hair_suebian', 'beard', 'shield_board', 'spear_framea'],
    light: ['torso_bare', 'trousers_plain', 'hair_knot', 'shield_board', 'spear_light'],
    cav:   ['cloak_short', 'shield_cav_round', 'spear_plain'],
    arc:   ['hair_knot'],
    horse: '#4a3420', bow: '#5a3818',
  },
  numidian: {
    heavy: ['tunic_long', 'hair_braided', 'shield_hide_round', 'spear_short'],
    light: ['slung_javelin', 'hair_braided', 'shield_hide_round', 'javelins_pair'],
    cav:   ['slung_javelin', 'hair_curly', 'shield_cav_round', 'javelins_cav'],
    arc:   ['slung_javelin', 'hair_braided', 'javelin_throw'],
    arcMissile: 'javelin',   // its archers are javelinmen: they throw javelins (battle-vfx.js launchArrow)
    horse: '#3a2414', bow: '#5a2810',
  },
  illyrian: {
    heavy: ['helm_illyrian', 'shield_round', 'sword_sica'],
    light: ['cap_illyrian', 'shield_buckler_wood', 'blade_curved'],
    cav:   ['crest_ridge', 'shield_cav_round', 'spear_low'],
    arc:   ['cap_illyrian'],
    horse: '#5a4028', bow: '#6a3818',
  },
  dacian: {
    heavy: ['cap_pileus', 'beard', 'falx'],
    light: ['slung_javelin', 'cap_pileus', 'beard', 'shield_pelta', 'javelins_pair'],
    cav:   ['cap_pileus', 'cloak_flowing', 'spear_heavy'],
    arc:   ['cap_pileus'],
    horse: '#6a4a30', bow: '#5a2810',
  },
  eastern: {
    heavy: ['robe_long', 'headcloth', 'shield_round', 'spear_framea'],
    light: ['headcloth', 'shield_buckler', 'blade_curved'],
    cav:   ['headcloth', 'cloak_flowing', 'lance_long'],
    arc:   ['headcloth'],
    horse: '#c0b090', bow: '#5a2810',
  },
  italic: {
    heavy: ['armour_discs', 'helm_montefortino', 'plumes_feather', 'shield_oval_spine', 'spear_lance'],
    light: ['helm_iron', 'shield_parma', 'javelin'],
    cav:   ['crest_plume', 'shield_cav_round', 'spear_raised'],
    arc:   ['slung_javelin', 'headband', 'javelin_throw'],
    arcMissile: 'javelin',   // its archers are javelinmen: they throw javelins (battle-vfx.js launchArrow)
    horse: '#7a5030', bow: '#7a4818',
  },
  // The new cultures (docs/features/Implemented/new-cultures.md). The steppe's archers ride: UNIT_LOOKS.steppe_horse_archer.
  steppe: {
    heavy: ['armour_scale', 'hood_pointed', 'beard', 'axe_sagaris'],
    light: ['slung_javelin', 'trousers_check', 'hood_pointed', 'shield_hide', 'javelins_pair'],
    cav:   ['armour_scale_cav', 'hood_pointed', 'kontos'],
    arc:   ['hood_pointed', 'gorytos'],
    horse: '#a08458', bow: '#5a2810',
  },
  caucasian: {
    heavy: ['armour_bronze', 'helm_hide', 'shield_oblong', 'spear_short'],
    light: ['slung_javelin', 'helm_hide', 'javelins_pair'],
    cav:   ['helm_hide', 'cloak_flowing', 'lance_long'],
    arc:   ['helm_hide'],
    horse: '#4a3020', bow: '#5a2810',
  },
  // the Nile (docs/features/egyptian-culture.md): the shield to the feet, the black wig, the white headcloth
  egyptian: {
    heavy: ['wig', 'collar', 'shield_full', 'spear_short'],
    light: ['wig', 'collar', 'javelins_pair'],
    cav:   ['headcloth', 'spear_plain'],
    arc:   ['headcloth'],
    horse: '#9a6830', bow: '#5a2810',
  },
  arab: {
    heavy: ['robe_long', 'hair_bound', 'shield_round', 'spear_short'],
    light: ['slung_javelin', 'hair_bound', 'shield_buckler', 'javelins_pair'],
    cav:   ['hair_bound', 'lance_long'],
    arc:   ['hair_bound'],
    horse: '#b89868', bow: '#5a2810',
  },
};
window.UNIT_DRAW_KITS = UNIT_DRAW_KITS;

// Signature units (battle-graphics-v2 slice 6). FACTION_UNITS.*.<cls>.look names one:
// its parts replace the kit's list for that class, in paint order like a kit list.
//   add    — parts painted after the kit's own list instead of replacing it (drop: kit parts it takes off)
//   drawAs — draw with another class's painter (parts then name that class's parts)
//   horse  — cavalry: horse coat colour instead of the kit's
//   iron   — cavalry: palette entries of its own over its people's (the Grivpanvar's steel, unit-sprites-horse.js)
// `general` is the commander's figure on the field (slice 8, display only).
const UNIT_LOOKS = {
  sacred_band:  { parts: ['armour_muscle', 'helm_attic', 'crest_hoplite', 'shield_aspis', 'spear_hoplite'] },
  cataphract:   { parts: ['barding_scale', 'armour_scale_cav', 'helm_finial', 'lance_long'] },
  horse_archer: { drawAs: 'cav', parts: ['helm_finial', 'bow_horse'] },
  // the steppe's archers ride and shoot, as Parthia's: the hood, the gorytos, the bow; grey-dun horses
  steppe_horse_archer: { drawAs: 'cav', parts: ['hood_pointed', 'gorytos', 'bow_horse'], horse: '#9a9078' },
  general:     { add: ['crest_plume', 'cloak_flowing_long'], horse: '#e8e4dc' },
  // the specials' kits (data-units-special.js; the triarius kneels with drawTriarius)
  uu_triarius:  { parts: ['mail_rings', 'helm_montefortino_bronze', 'beard_grey', 'shield_oval_spine', 'hasta_upright'] },
  uu_agrianian: { parts: ['cloak_zeira', 'slung_javelin', 'cap_fox', 'shield_pelta', 'javelins_pair'], missile: 'javelin' },   // (they throw their pair in Battle V3)
  uu_grivpanvar: { parts: ['barding_full', 'armour_scale_cav', 'helm_mask', 'kontos'], horse: '#3a2818', iron: { armor: '#747a86' } },
  // the Arverni's sworn men: mail, an iron helmet (not the line's horns), the torc, an oval shield, the long sword
  uu_soldurius: { parts: ['mail_rings', 'helm_montefortino', 'moustache', 'torc', 'shield_board', 'sword_long'] },
  // Pontus's hired Bastarnae: the Germanic kit in Pontus's colours
  uu_bastarna: { parts: ['cloak_fur', 'hair_suebian', 'beard', 'shield_board', 'spear_framea'] },
  // Egypt's belly-bowmen: the short wig and the linen corselet (drawBellyBow holds the gastraphetes)
  uu_bellybow: { parts: ['wig_short', 'armour_linen'] },
  // Parthia's cavalry line once the Grivpanvar are its only cataphracts: scale shirts, unarmoured horses
  uu_parthian_lancer: { parts: ['cap_tiara', 'armour_linen', 'lance_long'] },
  // Units drawn as what they are (docs/features/Implemented/unit-cards-v3.md): Macedon's Hypaspists as the hoplite-armed guard
  // (the heavy painter: the light one has no aspis); archers' looks that loose something else — the sling or the
  // javelin in place of the bow, and `missile` what flies (battle-vfx.js launchArrow); the hired bands' own figures
  // (MERC_POOL units[].figure)
  hypaspist:  { drawAs: 'heavy', parts: ['helm_attic', 'crest_hoplite', 'shield_aspis', 'spear_hoplite'] },
  slinger:    { add: ['sling'], drop: ['slung_javelin', 'javelin_throw'], missile: 'stone' },
  javelineer: { add: ['slung_javelin', 'javelin_throw'], drop: ['sling'], missile: 'javelin' },
  // the hired javelin riders (Tarentine, Numidian Horse): their kit's rider with javelins in hand, thrown in Battle V3
  // (docs/features/battle-v3-specials.md §14 JR1)
  javelin_rider: { add: ['slung_javelin', 'javelins_cav'], drop: ['spear_raised', 'spear_low', 'spear_heavy', 'spear_plain', 'spear_short', 'lance_long', 'lance_xyston', 'bow_horse', 'kontos'], missile: 'javelin' },
  axeman:     { parts: ['cloak_fur', 'hair_suebian', 'beard', 'shield_board', 'axe'] },
  gaesatus:   { parts: ['torso_bare', 'torc', 'hair_limed', 'moustache', 'shield_long', 'spear_short'] },
  camel:      { drawAs: 'camel' },
  // a band's men as its own kit draws the class, whatever look its troop tree's class has (the Greek Peltasts fight
  // with Macedon's tree but are no Hypaspists; the Iberian Scutarii with Carthage's but are no Sacred Band)
  own:        {},
};
window.UNIT_LOOKS = UNIT_LOOKS;

// ── §13  COMBAT CONSTANTS (unit-depth) ───────────────────────────────────────
// Shared by realtime battle + quick resolution; balance lives here.
const COMBAT_CONSTANTS = {
  defenceVsAttackWeight:   0.5,
  armourCapPct:           80,
  moraleHitPerSwing:       4,   // each man's own morale per hit (battle.js; breaking resistance)
  moraleFigureScaleBase:   3,
  chargeRequiresFreshGap:  150,
  peelMeleeDefMult:        0.5,
  freeStacksPerArmy:       4,
  /** Max unit stacks (tray cards) per army — enforced for performance. */
  maxUnitStacksPerArmy:   20,
  /** combined-stack-attack: XP share for a general who joined someone else's
   *  assault rather than commanding it. Full XP would make doom-stacking the
   *  fastest way to level an entire roster. */
  combinedSubordinateXpMult: 0.5,
  // Armies from next door (armies-support.js, live-defence.md §3 6b): how many hosts an AI group may add to an attack.
  support: { aiHelpers: 2 },
  /** quickBattle power-ratio resolution (docs/features/Implemented/combat-rebalance.md §9).
   *  Outcome = attacker/defender power ratio — the same power the AI decides with
   *  (_aiStatPow / _aiRegionDefPow) — then these curves turn the ratio into losses.
   *  Every number fitted to the battle sandbox's realtime battles (both sides
   *  AI-led, eight seeds a setup), so the auto-resolve gives what the battle
   *  would have. A side's power is the sum of its men's worth (ai-battle.js
   *  _qbWorth): his class's weight × how long he lasts against a typical blow
   *  (hp / ((1 − armour) × (worthBlow − 0.5 × defence))) ^ worthToughExp.
   *  Realtime is decided by the mix, not by attack: archers shoot the whole
   *  battle from behind the line, horse ride round it, and foot beyond the
   *  line's frontage add little — 59 foot alone lose to 44 of the usual mix. */
  quickResolve: {
    worthBlow:     20,    // the typical attack a man's toughness is read against
    worthToughExp: 0.57,   // (these worths, the screens, the edge and the rest: fitted to engine v2, combat-rebalance.md §11)
    worthArc:      6.1,   // an archer's class weight (foot = 1)
    worthArcDef:   10.5,  // … holding a line: he shoots at the whole advance (12.7 before, the same share)
    worthCav:      2.04,
    // The screen (§9h): archers can't be struck in melee while a man of their side's foot or horse
    // stands, and horse need foot to hold what they ride round — pure archers or pure horse lose to
    // the mix at any size. A class counts × floor + (1 − floor) × min(1, screen / (need × its men)) ^ exp.
    screenArc: 1.32,  screenArcFloor: 0.18, screenArcExp: 0.53,   // foot + horse per archer
    screenCav: 0.39, screenCavFloor: 0.05, screenCavExp: 1.3,   // foot per horseman
    worthUnit:     2.606, // a tier-1 host of no people (20/12/6/6) weighs what it did on the old ÷22 scale, where the AI's bars were set
    // The side that attacks, and a people's own, on either side: what the ladder of its battles left over (§11). Gaul's is its Fury.
    attackerEdge:  1.19,   // (1.08 until the formations of §13 took the AI's inflated Wedge and Phalanx from its defenders; 1.13 until
                           // 2026-12-21: fit-quick at 10 battles a case read the attacker 4 % low, more at its ceilings)
    // A general's character (ai-battle.js _qbCharacterK: his own, else his people's; yours Steady), by seat. Engine v2 gives one
    // only to the enemy's side, so only the holder's is measured (40 battles a character, 2026-12-21).
    character: { bold: { a: 1, d: 1.03 }, cautious: { a: 1, d: 1.02 } },
    attackerIdentity: { rome: 0.92, gaul: 1.12, egypt: 0.92 },
    defenderIdentity: { rome: 0.92 },
    // Advanced's (battle-mode.js: Battle V3), its own keys over these (ai-battle.js _qbQ). Fitted 2026-12-13 to V3's
    // battles, both sides the AI, laid out on their ground as its view lays them out: 80 ladders of 6 battles a rung
    // (each people attacking and defending, the mixes either side, the tiers, the specials, forest and hill; the balance
    // handover §6); refitted the same day after the AI's pressing and leaving and the horse's rally
    // (docs/features/Implemented/battle-v3-ai-initiative.md). Off where V3 is even: rms 23 % with Simple's, 10.5 % with these (12.5 % on the set
    // before). A people's strength counts alike attacking and defending; worthUnit keeps a tier-1 host on Simple's scale
    // (the AI's bars). The other specials' worths and the ground stay Simple's: V3 moved them little.
    // The skills: each chain down each path on two matchups, a chain's worth read where V3 turns even against its
    // skill-less general's (off: 14 % with Simple's k, 5 % with these); those not here moved nothing (Cavalry Master,
    // Disciplinarian — the AI never rests a block), the ambushes kept Simple's; Shock Assault and Dread Warlord are
    // measured only together (their product). The elephants: × 0.7 of Simple's, the best one worth over eight foes —
    // V3's is the foe's (× 0.2 against Gaul or Rome, × 2.3 against Parthia's horse), 17–19 % off either way.
    // Refitted 2026-12-21 after the enemy's brain, the generals' characters, the infantry's pace and the formations' width
    // (fit-quick had drifted to rms 8 %, Rome far underrated): 46 ladders of 6 battles a rung, both generals Steady at Normal,
    // fitted by likelihood on every rung (s 0.078), and 12 more for the ranks, the Commander chain and the ground: off rms 5.9 %.
    // Light foot count apart (worthLight), and a rank beyond what it adds to toughness (worthTier). The balance handover §9.
    advanced: {
      worthArc: 2.20, worthArcDef: 3.03, worthCav: 2.29, worthLight: 1.76, worthToughExp: 0.97, worthTier: 0.83, worthUnit: 3.83,
      screenArc: 3.42, screenArcFloor: 0.17,
      attackerEdge: 0.97,
      attackerIdentity: { rome: 0.95, carthage: 1.19, macedon: 0.83, gaul: 1.20, parthia: 1.21, egypt: 1.00, seleucid: 0.92,
        pontic: 1.00, epirus: 0.90, bithynia: 0.97, attalid: 1.01, galatia: 1.08, cappadocia: 0.95, armenia: 0.98 },
      defenderIdentity: { rome: 0.95, carthage: 1.19, macedon: 0.83, gaul: 1.20, parthia: 1.21, egypt: 1.00, seleucid: 0.92,
        pontic: 1.00, epirus: 0.90, bithynia: 0.97, attalid: 1.01, galatia: 1.08, cappadocia: 0.95, armenia: 0.98 },
      // V3's characters, by seat (36 ladders: six matchups, each character in each seat against Steady): Bold presses, Careful holds.
      character: { bold: { a: 1.07, d: 1 }, cautious: { a: 1, d: 1.03 }, cunning: { a: 1.02, d: 1.03 } },
      skills: {
        warrior_t1:  { k: 1.06 },
        warrior_t2b: { k: 1.20 },
        warrior_t3a: { k: 1.02 },
        warrior_t3b: { k: 1.01 },
        warrior_t3c: { k: 1.05 },
        cmdr_t1:     { k: 1.03 },
        cmdr_t2a:    { k: 1.25 },
        cmdr_t2b:    { k: 1.11 },
        cmdr_t2c:    { k: 1.02 },
        cmdr_t3a:    { k: 1.19 },
        cmdr_t3b:    { k: 1.13 },   // (1.39 until 2026-12-21: the Commander chain, laddered on two matchups, is × 0.81 of what it read)
        cmdr_t3c:    { k: 1.08 },
        tact_t2a:    { k: 1.04 },
        tact_t3a:    { k: 1.02 },
        tact_t2b:    { k: 1.07, ground: true },
        tact_t3b:    { k: 1.19, ground: true },
        tact_t3c:    { k: 1.01, ground: true },
      },
      specialWorth: { war_elephants: 1.8, royal_elephants: 1.8 },
    },
    wallsPerLevel: 0.32,  // the defender's power × (1 + 0.32 × fort)
    startMoraleExp: 0.49,  // power × (army morale start / 100) ^ this (discipline, generals, politics …)
    dealExp:       0.21,  // a damage multiplier m (the AI's combat boost, treasury strain) counts as m ^ this: melee is not the whole battle
    // A general as realtime feels him (combat-rebalance.md §10): both sides played as the AI plays, a ladder of defenders in engine v2, 8
    // seeds a rung, so about ±0.05. Being there, whoever he leads: his Lead, his Rally, his stratagems. His skills: a side's power × k,
    // what each adds to the skills it requires, as it comes in play; those that moved nothing aren't here. ground: only in forest or on
    // a hill. Terrain Expert is in _qbFieldK.
    generalK: 1.16,
    skills: {
      warrior_t1:  { k: 1.06 },
      warrior_t2b: { k: 1.045 },
      warrior_t3a: { k: 1.03 },
      warrior_t3b: { k: 1.06 },
      warrior_t3c: { k: 1.02 },
      cmdr_t1:     { k: 1.05 },
      cmdr_t2a:    { k: 1.06 },
      cmdr_t3b:    { k: 1.13 },
      cmdr_t3c:    { k: 1.03 },
      tact_t2a:    { k: 1.01 },
      tact_t2b:    { k: 1.07, ground: true },
      tact_t3b:    { k: 1.19, ground: true },
      tact_t3c:    { k: 1.08, ground: true },
    },
    rollSpread: 0.08,     // ±8% per-side battle luck: realtime turns from a sure loss to a sure win within ~15% of the men
    winLossNum: 0.85,     // attacker loss frac on a win = clamp(num/ratio − off, min, max)
    winLossOff: 0.28,
    winLossMin: 0.12,
    winLossMax: 0.65,
    lossBase:   0.84,     // attacker loss frac on a repulse = clamp(base + slope·(1−ratio), base, max): routed, near all of it
    lossSlope:  0,
    lossMax:    0.84,
    defBleed:   0.45,     // defender loss frac on a repulse = clamp(bleed·ratio, min, max)
    defBleedMin: 0.05,
    defBleedMax: 0.58,
    defRout:    0.88,     // a beaten defender's loss frac, of every troop type (the survivors fall back)
    // The answers (ai-battle.js _qbAnswer): of an enemy's beasts' or armoured horse's worth, each
    // answering unit per unit of them takes this share, at most `max`. Fitted to realtime on the
    // specials' fitted worths (battle sandbox, 12 seeds, both engines' mean; Carthage + 2 War Elephants
    // attacking a defence of 7 heavy, 4 light, 2 horse, 2 archers + 3 of the answer): Carthage's wins
    // 4 / 1 / 0 of 12 (realtime 7–3 / 2–4 / 0–0), and 12 against as many line units. No armoured-horse
    // share: the Belly-Bows' own worth holds Parthia (+ 2 Grivpanvar) to 4 of 12 (realtime 6 / 8–9),
    // against 12 with Egypt's line archers (realtime 12 / 12).
    answers: { beast: { spearWall: 0.18, hunter: 0.31, heavyBolt: 0.27 }, armouredHorse: { heavyBolt: 0 }, max: 0.9 },
    // A storm of walls (ai-battle.js _qbStormWalls; siege-v2.md §14k), fitted to the realtime storm
    // (siege-sim.js; by likelihood; refit to the storm's morale over 74 setups, scripts/storm-balance.js,
    // siege-morale.md §8): the defender's power × walls[what the works made of them]
    // × level[the walls' level] × (1 + fire × (the walls' arrows still flying − 1)) × (for a garrison under
    // small.below units, 1 − small.k × its share short: too few to man its walls) — the works differ
    // little at the same arrows; the arrows they silence (a level of wall each, siege.js effects) are most
    // of what they do. Luck the spread of the ratio's log; the losses the storm's own.
    storm: {
      attackerEdge: 1.13,   // the field's until 2026-12-21, which the storm was fitted on (its rules unchanged since; storm-balance rms 11 points)
      walls: { ladders: 2.12, tower: 1.86, ram: 1.94, both: 1.64, breach: 1.61 },
      level: [0.75, 1, 1.06],   // … × this by the walls' level, their height (walls 1, 2, 3; each class fitted apart moved alike)
      fire: 0.4,
      small: { below: 14, k: 0.3 },
      battery: { fire: 0.1, ballista: 0.5 },          // the walls' arrows less this share an engine of the battery (a ballista half one; 4 at most) — §14m
      engines: { walls: 0.17, silence: 1.6, ballista: 0.7 },   // walls 3: their towers' engines × (1 + walls / (1 + silence × the battery, a ballista 0.7))
      barricade: 0.05,   // × (1 + this a barricade across a street) — §15
      roofs: { ladders: 1, tower: 1, ram: 1.06, both: 1.03, breach: 1.13 },   // a flat-roofed town (men from its reserve on its roofs): × this by what the storm has — §15b, refit §15n (they tell where the storm pours into the streets under them: a breach, the gate; over the walls few get that far)
      // × this by the weather it is fought in (its arrows — the walls' count more than the storm's, so rain
      // helps the storm — and the morale it wears away): fitted to the realtime storm's win rate under each
      // (ram + ladders, ram + tower; 300 storms each, through the luck's spread) — §15l
      weather: { rain: 0.93, storm: 1.01, fog: 1, snow: 1.03, blizzard: 1.05, heat: 1.07, sandstorm: 0.97 },
      luck: 0.44,
      // The storm's nerve and blows (the fought storm, 400 storms a case, through the luck's spread): a damage multiplier counts in full; a
      // start's exponent by side, the attacker's nerve being what breaks an assault.
      dealExp: 1, startExp: { a: 0.95, d: 0.5 },
      // A general's skills in a storm, by the side he leads: what each adds to what it requires (battle.js _stormSides, siege-sim.js).
      skills: {
        warrior_t1:  { a: 1.15, d: 1.13 },
        warrior_t2b: { a: 1.07, d: 1.17 },
        warrior_t3b: { a: 1.25, d: 1.16 },
        warrior_t3c: { a: 1.10, d: 1 },
        cmdr_t1:     { a: 1.16, d: 1.13 },
        cmdr_t2a:    { a: 1.24, d: 1.08 },
        cmdr_t2c:    { a: 1.08, d: 1.02 },
        cmdr_t3a:    { a: 1.21, d: 1.04 },
        cmdr_t3b:    { a: 1, d: 1.21 },
      },
      winLossNum: 0.56, winLossOff: 0, winLossMin: 0.1, winLossMax: 0.65,   // the storm's loss on a win = clamp(num/ratio − off)
      repulse: 0.44,      // … beaten off: it breaks at a little under half
      defBleed: 0.37, defBleedMin: 0.1, defBleedMax: 0.45,                     // the garrison's, holding: × the ratio
      defRout: 1,         // … its forum lost: it has nowhere to run
    },
  },
};
window.COMBAT_CONSTANTS = COMBAT_CONSTANTS;

// ── §13f  ARMY MORALE — the cohesion model (battle-morale.js) ─────────────────
// docs/features/Implemented/battle-morale.md §4. Morale = start + mentality offset
// − lossWeight × (share of the army's weighted strength dead or fled) − drains
// − shocks + recovery.
const MORALE = {
  lossWeight: 130,                                  // L: points for losing the whole army (sandbox-calibrated, §9c)
  classWeight: { heavy: 1, light: 1, cav: 1.5, arc: 0.8 },
  fledWeight: 0.5,                                  // a man who fled counts half a dead one (§9c)
  startCap: 150,
  startFloor: 40,
  discipline: 15,                                   // FACTION_COMBAT_BONUSES kind 'discipline', attack and defence
  fortifiedWillLossMult: 0.8,                       // Egypt defending
  // Shocks: spikes that fade (half-life in seconds of fighting). A charge shakes a
  // side once per struck cohort per chargeWindow; wrappedPerSec while enemy files lap
  // round the end of its infantry (wrapMargin px beyond it).
  shockHalfLife: 2.5,
  // terror: a beast reaching a cohort (once per cohort per chargeWindow), this much for the whole army, a cohort its share; rampage: one of its own
  // beasts running amok (battle-traits.js, docs/features/Implemented/unique-units.md §7b).
  shocks: { charge: 2, cohortRout: 4, enemyCohortRout: 4, wrappedPerSec: 1, terror: 20, rampage: 4 },
  chargeWindow: 8,
  wrapMargin: 8,
  // Recovery: perSec while the side lost nobody, or a smaller share than the enemy,
  // over the last `window` seconds; never back above its start. Disciplinarian ×
  // disciplinarianMult; Living Legend + livingLegendPerSec, holding or not.
  recovery: { perSec: 0.5, window: 5, disciplinarianMult: 1.5, livingLegendPerSec: 1.67 },   // (a morale second is 0.15 of a real one in engine v2: Living Legend, +0.5 per 2 real s)
  // Bands (the HUD's word for a side's state): Steady ≥ shaken, Shaken ≥ wavering,
  // Wavering below it — where cohorts break — and Broken at 0.
  bands: { shaken: 60, wavering: 45 },
  // Cohort breaking: below bands.wavering, and only while below the enemy's morale,
  // each combat tick a side breaks a cohort with chance chancePerTick ×
  // (wavering − morale) / wavering, at most one per `cooldown` s (0.4 = every combat tick).
  // Which one: × baseMorale / the cohort's unit morale, × (1 + thinnedWeight × share
  // of it down), × frontWeight in the fighting line, ×
  // flankedWeight with enemy files wrapping within flankReach px, × nearRoutWeight
  // beside a broken cohort (`near` px).
  breaking: {
    chancePerTick: 1, cooldown: 0.4, baseMorale: 55,
    thinnedWeight: 2, frontWeight: 1.5, flankedWeight: 2, nearRoutWeight: 2,
    near: 20, flankReach: 80,
  },
  // Rally (a charge for every army led by a general, one more from Inspiring Presence,
  // one from an omen that promises it): +points morale, never above the start; shocks cleared; cohorts broken in the
  // last reformWindow seconds and still on the field turn and re-form. An AI side
  // spends its charge while it wavers and the enemy is Shaken or worse (a close fight).
  rally: { points: 15, reformWindow: 4 },
  // A side whose foot and horse still standing are fewer than quitShare of those it brought
  // quits the field: its archers and the last few don't wait to be cut down, and the battle
  // is lost (user, 2026-11-01: "the ending drags").
  quitShare: 0.1,
  // The player's live order. shockMult scales the blows (shocks, the ambush),
  // recoveryMult the recovery.
  mentality: {
    defensive:  { offset: -4, lossMult: 0.9, shockMult: 1,    recoveryMult: 1.5 },
    balanced:   { offset:  0, lossMult: 1,   shockMult: 1,    recoveryMult: 1 },
    aggressive: { offset:  6, lossMult: 1,   shockMult: 1.25, recoveryMult: 1 },
  },
};
window.MORALE = MORALE;

// ── §13g  BATTLE ENGINE v2 — lines that bend (battle-sim.js) ──────────────────
// docs/features/Implemented/battle-engine-v2.md §12. The lines (battle-line.js) move and draw the army;
// v2 decides who fights whom along them. Distances in battle px, cohesion in points
// out of 100. Each blow is still struck by battle.js's maths.
const BATTLE_SIM_V2 = {
  combatEvery: 22,         // sim steps between combat ticks — the speed button never changes it
  // The pace: the share of each blow, charge and arrow (damage and the man's nerve) and of
  // each second on the morale clock, so a battle runs 1 / pace times longer —
  // the lines press and spark as fast, the outcome comes slower (about a minute — user,
  // 2026-11-01). Each
  // cohort's nerve and the bend below are per combat tick at pace 1. (0.1 → 0.15 once the lines
  // held back further and the reserve went in by order: ~40 s from the charge with the player
  // answering, ~75 s idle, ~45 s at 200 figures a class — user, "tune the pace". 0.15 → 0.12 when the nerve lost per man rose to 1.3: the same ~40 s.)
  pace: 0.12,
  // Each file fights the file before it: in every band (a loose file deep and a little
  // more, so a warband's files and a legion's meet one to one), the foremost men of
  // the two sides trade blows when they stand within `reach` — `share` of such pairs each
  // combat tick. A man wheeled round the end of the enemy's line (battle-line.js's hook)
  // with no enemy in his own band strikes the nearest enemy within `wrapReach`, in the flank.
  melee: { band: 24, reach: 30, share: 1, wrapReach: 44,
    rider: 1 },   // a rider among the enemy's foot: struck by the nearest foot man within reach, at this of a blow (0: never)
  // A formation whose blows shake the cohort they land on (nerve a combat tick at pace 1: the wedge's point).
  shock: {},   // none for now: the Wedge's point shook too hard (2e — its +20 % blows carry it)
  allRound: { testudo: true },   // shields on every side: no flank, no rear
  ownGive: { crescent: true, feint: true },   // formations that give ground by design: no bend on top
  // Damage on a man struck on his flank / from behind.
  face: { flank: 1.25, rear: 1.5 },
  // The bend, band by band (melee.band px of the field): a side's share of the blows over the
  // `window` bands either side of a band (dealt − taken) / both, eased `ease` a tick; below
  // −threshold the band gives ground `rate` × the shortfall px a tick, up to `max`; while it
  // holds its own it takes `recover` px a tick back; with no one before it, `recoverIdle`
  // (unpaced, a walk). Each man stands back his band's give, eased between band centres.
  bend: { ease: 0.3, threshold: 0.03, rate: 25, max: 64, recover: 3, recoverIdle: 2, window: 2 },
  // A cohort's own nerve: each man lost costs lossK × 100 / its men at the start (the Breaking
  // mark at about half dead, broken at about 77 %, from the front alone: user, 2026-11-06); struck on
  // a flank / from behind costs per combat tick; a charge (once per chargeWindow steps), a
  // people's beast within reach (terror, a window of its own) and a neighbour breaking once. It
  // breaks at 0 — at waverBreak while its army wavers — and recovers out of the fight.
  cohesion: { lossK: 1.3, flankPerTick: 3, rearPerTick: 6, charged: 10, terror: 10, chargeWindow: 100,
    neighbourBroke: 8, neighbourReach: 40, recoverPerTick: 0.5, waverBreak: 30,
    restRecoverPerTick: 4, restedNerve: 70,   // a relieved cohort mends this fast, and is a reserve again here
    turnedNerve: 50 },   // a cohort turned back from breaking — by a Rally, or Fury of Battle — stands with this
  // Moments on the line (battle-sim-moments.js): an end is Lapped at lapHeat (flank and rear
  // blows near it, cooling lapCool a tick), or when the enemy's main body stands overlapPx past it
  // with lapMen of his men within lapReach of its front; Overlap when it reaches overlapPx past his.
  // A main body: its men but the endTrim share furthest out at each end;
  // Breaking under breakingNerve (at most maxBreaking shown, as of Gap: a front cohort gone). An AI side
  // answers after aiDelayTicks (a tick is combatEvery sim steps; a cohort goes from Breaking to broken in
  // 1 to 3); an answered moment stays quiet coolTicks. A guarding wing rides at enemy men
  // within guardReach of the end (guardSlack inside it), else waits guardBack behind and
  // guardOff beyond it. A wing with no enemy horse on its half of the field waits there too —
  // Open flank — until it is sent in (Charge); it never rides at the enemy's foot by itself.
  // Time runs at `slow` while the player has a moment open.
  moments: { lapHeat: 2, lapCool: 0.85, overlapPx: 34, lapMen: 5, lapReach: 120, endTrim: 0.03, breakingNerve: 35, maxBreaking: 2, aiDelayTicks: 2,
    coolTicks: 20, guardReach: 160, guardSlack: 30, guardBack: 40, guardOff: 50, slow: 0.25,
    hold: 0.4, breakingHold: 10 },   // a moment up holds to this share of its threshold (Breaking: this much nerve above)
  // The lines (battle-line.js, battle-engine-v2.md §14): each side's foot one line of files. In
  // the fight a file stands `gap` px before the enemy's man in its file, stepping at most `reach`
  // px past its place; an end ordered to wrap wheels round the enemy's as far as it stands beyond,
  // at most `hookMax`, and closes `hookClose` of the way to his end, so its men reach him (that end
  // read moving at most `endEase` px a tick). While the
  // line's men are below `thin` of those it deployed it raises a Gap (the Reserve answer), every
  // `joinEvery` ticks at most; a broken cohort's place is
  // filled from the reserve by itself while `fillBreaks` (a relieved one's always). The horse stand in squadrons of
  // `squadron.men`, `files` across, the next row `gap` px behind; the archers in companies
  // `interval` files apart, `gap` px behind the foot's rearmost men, rows `rowGap` apart.
  lines: {
    // (The reserve goes in by order — the Reserve answer — user, 2026-11-01: fillBreaks false.)
    gap: 8, reach: 240, hookMax: 72, hookClose: 0.6, endEase: 0.5, joinEvery: 80, thin: 0.7, fillBreaks: false,
    // (A wing's band — the camera sizes it by battle-line.js wingNeed — holds `stack` squadrons
    // stacked, and a wing short of one squadron only the files its riders fill `ranks` deep; `wingGap` px
    // more clear ground to the foot; each side holds back at least
    // `standOff` of the field before the charge — less room, and the camera zooms out.)
    squadron: { men: 25, files: 4, ranks: 4, gap: 30, stack: 2 },
    wingGap: 50, standOff: 0.06,
    reserveGap: 36,    // px more between the line and the first row behind it, so the line's bend (bend.max) rarely reaches the reserve (not the Shield Wall's: rowGap)
    extendMax: 0.25,   // the Reserve answer lengthens each end of the line this share of its band at most
    archers: { gap: 90, interval: 2, rowGap: 30 },
    // Each formation's settings over its culture's Line (FORMATION_STYLES): spacing, ranks,
    // ranksMax, lines, order, lightFront, scatter and ragged as the styles have them; gapless —
    // no intervals; arrow — px the line stands back a px off its centre; bow — px its ends stand
    // back; give — ground it gives in the fight { centre, rate px a tick, max }; hookMax — it
    // wheels round by itself, this far; step — px a file may step past its place to meet the
    // enemy (the Wedge holds its arrow); stiff — its share of the bend; heavyRanks — the
    // phalanx's pike wall this deep, at the band's middle; lightRanks — its light troops this deep
    // beside it, to lightRanksMax where room is short, any more waiting behind in rows reserveRanks
    // deep; rowGap — px to the row behind.
    formations: {
      wedge:      { arrow: 0.55, step: 40, ragged: 0 },
      testudo:    { spacing: 'testudo', gapless: true, ragged: 0, scatter: 0, stiff: 0.5 },
      phalanx:    { spacing: 'testudo', gapless: true, ranks: 16, ranksMax: 24, heavyRanks: 16, lightRanks: 3, lightRanksMax: 10, reserveRanks: 6, lines: 1,
                    order: 'lightFlanks', lightFront: false, ragged: 0, scatter: 0, stiff: 0.5 },
      shieldwall: { spacing: 'testudo', gapless: true, ranks: 4, ranksMax: 10, lines: 2, lightFront: true,
                    rowGap: 16, ragged: 0, scatter: 0, stiff: 0.5 },
      crescent:   { spacing: 'testudo', gapless: true, ranks: 6, ranksMax: 16, lines: 1, order: 'heavyFlanks',
                    lightFront: false, ragged: 0, bow: 64, give: { centre: true, rate: 0.6, max: 100 }, hookMax: 120 },
      feint:      { spacing: 'loose', scatter: 2, give: { rate: 0.25, max: 150 } },
    },
  },
  // The AI's formation (battle-sim-ai.js): each its culture may take scores `base` + its `terms`
  // (each × a share of a side's figures: own… / foe… Heavy, Light, Cav, Arc) + a roll up to
  // `whim`; the best is taken for the battle.
  ai: {
    // Its character: its general's own (generals.js generalCharacter), else from its doctrine's aggression (AI_DOCTRINES; none — a minor — is
    // Steady): Bold from `boldFrom` up, Cautious under `cautiousTo`. Each adds to the scores
    // below (form / front / horse) and answers a moment after `answer` combat ticks.
    personas: {
      boldFrom: 0.75, cautiousTo: 0.45,
      bold:     { answer: 1, form: { wedge: 0.4 }, front: { wide: 0.3 }, horse: { massed: 0.3 } },
      steady:   { answer: 2 },
      cunning:  { answer: 2, form: { feint: 0.4, crescent: 0.4 }, horse: { massed: 0.3 } },
      cautious: { answer: 3, form: { testudo: 0.3, shieldwall: 0.3, phalanx: 0.2 }, front: { deep: 0.3 } },
    },
    whim: 0.6,
    // Not in the running where its army can't stand in it: a phalanx wants pikes, and `lightPerHeavy` light for each to hold its ends
    // (8 heavy + 2 horse + 2 archers v Rome's 8 + 4 + 2 + 2, 8 seeds, by its light: 1 — 3 wins, in the line 6; 2 — 8 and 5; 3 — 8 and 2).
    needs: { phalanx: { lightPerHeavy: 0.25 } },
    base: { standard: 1, wedge: 0.5, testudo: 0.6, phalanx: 0.7, shieldwall: 0.4, crescent: 0.6, feint: 0.3 },
    terms: {
      wedge:      { ownCav: 2.5 },
      testudo:    { foeArc: 1.6 },
      phalanx:    { ownHeavy: 0.8, foeCav: -2 },
      shieldwall: { foeHeavy: 0.8, foeArc: 0.6 },
      crescent:   { ownCav: 2.5, foeCav: -0.8 },
      feint:      { ownCav: 1.5, ownArc: 1.5, foeHeavy: 0.4 },
    },
    // Its plan before the charge (§15): each front and each horse plan scores `base` + its terms
    // (× the odds: its share of foot / horse less the enemy's) + the roll; the best is taken.
    plan: {
      front: { wide: { base: 0.6, footOdds: -2 }, even: { base: 1 }, deep: { base: 0.6, footOdds: 2 } },
      horse: { both: { base: 1 }, massed: { base: 0.5, cavOdds: 3 } },
    },
  },
  // The horse's charge cycle (battle.js, battle-sim-moments.js): after a charge a rider wheels back
  // toward his squadron's middle (± `rallyJitter` px up and down the field), and, re-armed, charges
  // again once no more than `reform` of its riders are still re-forming — at most `waitMax` sim
  // steps past his own re-arm. (Each charge used to wheel him outward: over a long fight the horse
  // piled against the field's edge and came back to the line in single file — user, 2026-11-01.)
  // A wing sent in (Charge) rides round the end of the enemy's foot and strikes its back
  // (battle-sim-moments.js _roundTarget): past that end at `pass` px clear (the outermost rider
  // `lanes` px wider; a charge strikes at 28, the foot at melee.reach), round behind his rearmost
  // men by `back`, in along his back from `inset` px inside the end. Less than `room` px of the
  // horse's ground beyond his end: straight at him, as before.
  horse: { rallyJitter: 20, reform: 0.34, waitMax: 100,
    round: { pass: 40, lanes: 30, back: 40, inset: 16, room: 44 } },
  // The general on the field (battle-sim-general.js, §16b): he stands `back` px behind his foot's
  // rearmost men at the left, the centre or the right of the line (a sixth in from an end, or its
  // middle), riding there at `ride` px a sim step. Cohorts within his `reach` (an ellipse, px) lose
  // `reachNerve` of the nerve they would; a Rally re-forms only the cohorts broken in it. Lead, once
  // a battle: `lead.secs` behind the first ranks (`lead.behind` px), the cohorts in his reach
  // striking ×`lead.blows`, each second a `lead.woundPerSec` chance he is wounded — carried
  // `wound.back` px further back, his army a `wound.shock` morale shock, no reach for the rest of the
  // battle; in the campaign his army holds `wound.turns` turns (generals.js). An AI side's general
  // rides to the stretch with most of its moments, looking every `aiEvery` combat ticks, and leads
  // when its morale stands `aiLead[its character]` above the enemy's (Cautious: never). tip — the
  // ?'s rows beside his answers.
  general: {
    back: 40, ride: 2.5, reach: { rx: 240, ry: 150 }, reachNerve: 0.8,
    lead: { secs: 8, behind: 20, blows: 1.2, woundPerSec: 0.03 },
    wound: { back: 80, shock: 10, turns: 2 },
    aiEvery: 10, aiLead: { bold: 5, steady: 15 },
    tip: [
      { name: 'Reach', does: 'Cohorts in it lose a fifth less nerve; a Rally re-forms only these', when: 'Always' },
      { name: 'Lead', does: 'Those strike a fifth harder; he may be wounded', when: '8 s' },
    ],
  },
  // Stratagems (battle-sim-stratagems.js, §16a): besides Rally, one from the general's main path
  // (the path he holds most skills in), one from the side's people, one from a good omen; each
  // once a battle. name / does / when — the dock's button and the ?'s row; cat — its primary
  // category; kind — 'instant' | 'timed' (`secs` of battle time) | 'cond' (armed, it fires at its
  // moment); needs — what must stand on the field for it to be offered, and to stay in the dock
  // (own / foe: 'horse', 'archers', 'reserve'). The rest are each one's numbers.
  stratagems: {
    general: { warrior: 'charge', commander: 'brace', tactician: 'focus', statesman: 'terms' },
    people: { rome: 'pila', carthage: 'round', parthia: 'parth', egypt: 'raid', pontic: 'close', gaul: 'cry', macedon: 'gap' },
    omen: { extraVolley: 'volley' },
    // A stratagem's one throw (Volley, Pila, Parthian shot) strikes at this share of a full
    // missile, not the pace's (a full one: a volley turned +4 battles in 12 — it lands all at once
    // on the front rank).
    missileWeight: 0.3,
    rally: { name: 'Rally', does: 'Army morale +15; just-broken cohorts re-form', when: 'Instant' },
    list: {
      // The riders wheeling back re-arm at once; their next re-arm takes `rearmMult` as long.
      charge: { name: 'Charge again', does: 'Riders wheeling back charge again at once', when: 'Instant',
        cat: 'Mobility & Tempo', kind: 'instant', needs: { own: ['horse'] }, rearmMult: 2 },
      // The next charge on the foot: for `secs` from its first blow, the cohorts it strikes lose
      // no nerve to it and the army no shock (its blows land).
      brace: { name: 'Brace', does: 'Next charge on your foot: its blows land, no nerve lost', when: 'On a charge',
        cat: 'Defence', kind: 'cond', needs: { foe: ['horse'] }, secs: 2 },
      focus: { name: 'Concentrate fire', does: 'Archers shoot only the enemy’s shakiest cohort', when: '6 s',
        cat: 'Tactical & Positioning', kind: 'timed', secs: 6, needs: { own: ['archers'] } },
      // The next enemy front cohort under moments.breakingNerve lays down its arms.
      terms: { name: 'Offer terms', does: 'Next enemy cohort near breaking lays down its arms', when: 'Near their break',
        cat: 'Morale', kind: 'cond' },
      // The next reserve into the line throws as it comes within `reach` px of the enemy: its
      // foremost `share` of men, each at the nearest enemy man within `range`.
      pila: { name: 'Pila', does: 'Next reserve into the line throws first', when: 'On relief',
        cat: 'Offence', kind: 'cond', needs: { own: ['reserve'] }, reach: 70, range: 120, share: 0.5 },
      // A wing with no enemy horse on its half rides `back` px behind its own army to the other.
      round: { name: 'Ride round', does: 'A wing with no horse before it rides to the other', when: 'On an open flank',
        cat: 'Tactical & Positioning', kind: 'cond', needs: { own: ['horse'], foe: ['horse'] }, back: 40 },
      // Each rider looses at the nearest enemy within `range` px; those within `fight` px of one
      // wheel back to re-form.
      parth: { name: 'Parthian shot', does: 'Riders loose an arrow; those fighting ride back', when: 'Instant',
        cat: 'Mobility & Tempo', kind: 'instant', needs: { own: ['horse'] }, range: 200, fight: 40 },
      raid: { name: 'Raid the archers', does: 'Horse ride for their archers, then back', when: '8 s',
        cat: 'Tactical & Positioning', kind: 'timed', secs: 8, needs: { own: ['horse'], foe: ['archers'] } },
      close: { name: 'Close ranks', does: 'Next cohort to break doesn’t shake its neighbours', when: 'On your break',
        cat: 'Defence', kind: 'cond' },
      // A shock on the enemy army's morale, fading as any (MORALE.shockHalfLife).
      cry: { name: 'War cry', does: 'Enemy morale −5, fading', when: 'Instant',
        cat: 'Morale', kind: 'instant', shock: 5 },
      // On an enemy break, a free wing rides at the gap for `secs`, charging what stands beside it.
      gap: { name: 'Through the gap', does: 'On an enemy break, horse charge into the gap', when: 'On their break',
        cat: 'Offence', kind: 'cond', needs: { own: ['horse'] }, secs: 6, reach: 25 },
      volley: { name: 'Volley', does: 'Every archer looses at once', when: 'Instant',
        cat: 'Offence', kind: 'instant', needs: { own: ['archers'] } },
    },
  },
};
window.BATTLE_SIM_V2 = BATTLE_SIM_V2;

// One logical army unit expands to this many figures in realtime battle.
// Unit records store their current surviving battle figures in `figureCount`.
const UNIT_FIGURE_SCALE = 10;
window.UNIT_FIGURE_SCALE = UNIT_FIGURE_SCALE;

// Region/garrison battles still need hard caps for performance. Army battles
// that carry `army.units[]` use per-unit figure lists and are not capped here.
const BATTLE_FIGURE_CAPS = {
  heavy: 200,
  light: 200,
  cav:   200,
  arc:   200,
};
window.BATTLE_FIGURE_CAPS = BATTLE_FIGURE_CAPS;

/**
 * How far the per-class cap above stretches for a combined assault, so a stack of
 * several armies actually looks (and fights) bigger than one. See
 * `II.battleSpawn.figureCaps`. `maxArmies` bounds the multiplier — 3+ armies all
 * render at the same ceiling — and `touchMult` gives phones a lower one.
 */
const BATTLE_FIGURE_CAP_SCALING = {
  maxArmies: 3,
  touchMult: 0.6,
};
window.BATTLE_FIGURE_CAP_SCALING = BATTLE_FIGURE_CAP_SCALING;

// ── §13e  BATTLE FORMATIONS — Line / Wedge / a signature per culture ──────────
// Hoisted out of battle.js 2026-08-29. Two consumers need it and they run at
// different points in sim(): the melee/cavalry multipliers, and the arrow loop —
// which executes BEFORE the old local `formationMod` was declared, so it had
// hardcoded testudo's 0.5 rather than reading the table. Both read this now.
// Line is the basic choice, level with any other when the armies are alike; each other formation is
// an edge against a particular army and a cost elsewhere (the user, 2026-11-07; measured by army type,
// combat-rebalance.md §13). A charge carries dealMult as well as cavBonus, so a low blow with a good charge
// needs a high cavBonus.
//   Line:       balanced, +10% ranged effectiveness
//   Wedge:      your own horse: +30% cav charge; +10% melee, +15% melee taken
// The signatures — one per culture (FACTION_FLAVOUR formations):
//   Testudo (italic):        their archers: -50% arrow damage, no flank; -30% melee dealt, -10% melee taken
//   Phalanx (greek):         foot against foot: +25% melee dealt — but the enemy's cavalry
//                            charges strike it 50% harder (cavTakeMult)
//   Shield Wall (celtic …):  their archers and heavy foot: -10% melee and -20% arrow damage taken, -20% dealt
//   Crescent (punic):        your own horse on the wings: +40% cav charge; +5% melee taken (the centre gives ground)
//   Feigned Retreat (eastern, iberian, numidian): your horse and archers: +60% cav charge,
//                            +40% your archers, -5% melee taken; -25% melee dealt
// Crescent and Feigned Retreat replaced Skirmish and Harass 2026-10-25 (user: an archer
// screen can't hold ground once the lines meet; signature-formations.md round 4).
// cavTakeMult multiplies the defender's cavalry impact on this side (battle.js
// defCavImpMult); 1 when absent.
const FORMATION_MODS = {
  standard:   { dealMult:1.00, takeMult:1.00, cavBonus:1.00, arrowResist:1.00, rangedBonus:1.10 },
  wedge:      { dealMult:1.10, takeMult:1.15, cavBonus:1.30, arrowResist:1.00, rangedBonus:1.00 },
  testudo:    { dealMult:0.70, takeMult:0.90, cavBonus:0.80, arrowResist:0.50, rangedBonus:1.00 },
  phalanx:    { dealMult:1.25, takeMult:1.00, cavBonus:0.85, arrowResist:0.85, rangedBonus:0.90, cavTakeMult:1.50 },
  shieldwall: { dealMult:0.80, takeMult:0.90, cavBonus:0.90, arrowResist:0.80, rangedBonus:0.95 },
  crescent:   { dealMult:1.00, takeMult:1.05, cavBonus:1.40, arrowResist:1.00, rangedBonus:1.00 },
  feint:      { dealMult:0.75, takeMult:0.95, cavBonus:1.60, arrowResist:1.00, rangedBonus:1.40 },
};
const FORMATION_MODS_NEUTRAL = { dealMult:1, takeMult:1, cavBonus:1, arrowResist:1, rangedBonus:1 };

// What each formation is called (HUD buttons, the battle result line, the battle
// sandbox), its tagline and its note in the strategy hub. Which formations a side may
// choose is its flavour's `formations` list (data-flavour.js): Line and Wedge for
// everyone, plus its culture's signature in the HUD's third slot.
const FORMATION_INFO = {
  standard: { label: 'Line',    sub: 'the default' },
  wedge:    { label: 'Wedge',   sub: 'break the line',
              note: 'Wedge trades survivability for shock &mdash; it is the cavalry formation.' },
  testudo:  { label: 'Testudo', sub: 'weather the storm',
              note: 'Testudo halves incoming arrows and can\'t be flanked, at the cost of nearly a third of your damage, so it answers archers, not infantry.' },
  phalanx:  { label: 'Phalanx', sub: 'the wall of pikes',
              note: 'Phalanx hits a quarter harder and gives ground slowly: best foot against foot. Enemy horse strike it half again as hard &mdash; guard its flanks with your own.' },
  shieldwall: { label: 'Shield Wall', sub: 'hold until the charge',
              note: 'Shield Wall takes less from blades and arrows alike, at the cost of a fifth of your damage &mdash; hold, then charge.' },
  crescent: { label: 'Crescent', sub: 'the Cannae trap',
              note: 'Crescent bows the light centre out and holds the heavy foot back on the wings: the centre gives ground, the wings close round the enemy, and your horse charge far harder. The foot take a little more.' },
  feint:    { label: 'Feigned Retreat', sub: 'the Parthian shot',
              note: 'Feigned Retreat gives ground through the fight and draws the enemy on: for an army of horse and archers: far sharper arrows and charges, a much softer blow of your own &mdash; switch back to turn on him.' },
};
window.FORMATION_INFO = FORMATION_INFO;

// Deploy-lattice footprint per class, in logical px (battle-spawn.js).
//   x    — rank to rank along the battle axis. Archers and horse: the widest body,
//          measured from the painters without weapons or shields, + 2 px for the
//          render jitter (±1) — foot archer 18 / horse archer 19 and every horse
//          19 → 21. Infantry stand tighter on purpose (user, 2026-10-20: 18 read too
//          loose): 15 for a 16 px body, so shoulders just touch.
//   y    — file to file across the frontage: crowd depth — the rear man's head and
//          torso stay clear, only his legs pass behind the man in front.
//   yMax — how far a small army may spread its files to fill the band.
// testudo is the tight shell: shoulder to shoulder, files closer than the line.
// minScale floors the even squeeze a block takes when it cannot fit its depth
// budget at full footprint (huge combined stacks, phone screens).
const BATTLE_FORMATION_SPACING = {
  inf:     { x: 15, y: 17, yMax: 28 },
  testudo: { x: 15, y: 14, yMax: 14 },
  loose:   { x: 18, y: 20, yMax: 30 },   // warbands, skirmishers, eastern archer screens
  arc:     { x: 21, y: 18, yMax: 27 },
  cav:     { x: 21, y: 20, yMax: 24 },
  beast:   { x: 34, y: 26, yMax: 32 },   // a people's beasts (the elephants), led out ahead of the foot
  minScale: 0.25,
};

// Cohort-block formation styles (battle-formation.js, docs/features/Implemented/battle-formations.md).
// A style sets how a side groups its figures into blocks of whole units and lays the
// blocks out per formation button. Faction → style by its own entry (none today), then by its
// `culture`; anything unlisted is `generic`. Styles missing from `styles` fall back to generic.
//   cohort [min, max, aim] — infantry block size: about `aim` blocks per side, each
//                            min–max figures (whole units); ranks — least block depth;
//                            ranksMax — deepest a block may stand before the layout
//                            gives up blocks across for it (wide, shallow cohorts);
//                            lines — how many lines the infantry front is built in:
//                            cohorts across = cohorts / lines. The view chooser finds
//                            the band height for that broad front (cavalry wings
//                            sized to their squadrons, camera, crisp zoom) before it
//                            lets the infantry stack into more lines.
//   arcCohort / arcRanks, cavSquadron / cavRanks — the same for archers / cavalry;
//   cavRanksMax          — squadrons stand abreast, one line per wing, at most this
//                          deep (the view chooser grows the wing band to make room)
//   gapX / gapY          — px between lines (front to back) / between blocks in a line
//   arcSpacing           — footprint row for the archers (default 'arc')
//   lightFront           — light cohorts form the front line(s), heavy behind, for
//                          the whole battle. Changes who melee meets first; measured
//                          with the battle sandbox's A/B batch (light front vs mixed)
//   closeRanks           — once the lines meet, the engaged line closes its intervals:
//                          its cohorts widen to share the line's span, at least this
//                          deep (a line too small for that draws in on its centre)
//   standard / wedge / testudo / phalanx / shieldwall / crescent / feint — arrangement per formation:
//     arrange  — 'lines': cohorts fill the band line by line, extra cohorts behind;
//                'quincunx': lines alternate S and S−1 blocks, each line centred, so
//                every block covers a gap of the line ahead; 'chevron': tip line of
//                one cohort, each line behind one wider (arrowhead)
//     spacing  — the footprint row from BATTLE_FORMATION_SPACING; gap — × gaps (0:
//                blocks close up file to file, one unbroken front)
//     ranks / ranksMax / lines — the style's, for this formation only
//     interval — gap between blocks in a line as a share of a block's width
//     leadGap  — px of extra ground between the light lines out front and the rest
//     lightFront — false: this formation stands in one line whatever the style
//                (the Crescent: a light centre between heavy wings)
//     give     — ground given while the lines fight: { rate (px a tick), max (px),
//                centre (most of it at the centre of the line, none on the wings) }; a
//                block giving ground doesn't step up to meet the enemy, so he follows.
//                Any other formation takes it back (battle-formation.js tick)
//     hookMax  — px the front files past the enemy's flank may wrap round it (72)
//     order    — 'lightFlanks' / 'heavyFlanks': which kind holds the ends of each
//                line (only reorders a line along the front — front-line class
//                parity is unchanged)
//     bow      — px the flanks stand back from the centre (a crescent bowed forward)
//     ragged   — up to this many px of stagger per block (uneven fronts)
//     scatter  — up to this many px of loose, per-man offset inside a block
//     close    — false: once the lines meet this formation keeps its blocks' shape
//                (no closing intervals, reinforcing or wrapping — testudo shells);
//                'slide': the same, but the cohorts fighting in front stand together
//                on the centre, so a wedge re-forms its point as cohorts fall
const FORMATION_STYLES = {
  styles: {
    generic: {
      cohort: [30, 60, 8], ranks: 4, ranksMax: 7, lines: 2, arcCohort: [20, 40, 4], arcRanks: 3, arcRanksMax: 5,
      cavSquadron: [25, 50, 4], cavRanks: 3, cavRanksMax: 5,
      gapX: 28, gapY: 16, lightFront: true, closeRanks: 3,
      standard: { arrange: 'lines' },
      wedge:    { arrange: 'chevron', close: 'slide' },
      testudo:  { arrange: 'lines', spacing: 'testudo', gap: 0.5, close: false },
      // The signatures (docs/features/Implemented/signature-formations.md):
      // one unbroken wall of pikes at least sixteen deep (the syntagma's file) — deeper, up to
      // 24, rather than a second line when the band is short — light troops on both flanks;
      phalanx:    { arrange: 'lines', spacing: 'testudo', gap: 0, ranks: 16, ranksMax: 24, lines: 1, order: 'lightFlanks' },
      // shoulder to shoulder, each kind one unbroken wall across the band, the heavy wall
      // close behind the light;
      shieldwall: { arrange: 'lines', spacing: 'testudo', gap: 0, ranks: 4, ranksMax: 10, lines: 1, leadGap: 16 },
      // the Cannae crescent: one unbroken line, the light troops bowed out in the centre
      // and the heavy foot held back on both wings; in the fight the centre gives ground
      // and the wings reach round the enemy's flanks;
      crescent:   { arrange: 'lines', spacing: 'testudo', gap: 0, ranks: 6, ranksMax: 16, lines: 1,
                    lightFront: false, order: 'heavyFlanks', bow: 64,
                    give: { centre: true, rate: 0.6, max: 150 }, hookMax: 120 },
      // the feigned retreat: the foot in open order; in the fight the whole side gives
      // ground steadily and draws the enemy on.
      feint:      { arrange: 'lines', spacing: 'loose', scatter: 2, give: { rate: 0.25, max: 240 } },
    },
    // Triplex acies: three lines of cohorts in quincunx (4-3-3 for ten cohorts), each
    // line covering the intervals of the one ahead.
    roman: {
      cohort: [30, 60, 10], lines: 3,
      standard: { arrange: 'quincunx', interval: 0.6 },
    },
    // One deep front of big blocks (syntagmata) with clear intervals between them — the
    // Phalanx button closes them into one wall; the light troops guard both its flanks.
    phalanx: {
      cohort: [60, 128, 4], ranks: 8, ranksMax: 12, lines: 1, gapY: 16, lightFront: false, closeRanks: 8,
      standard: { arrange: 'lines', order: 'lightFlanks' },
    },
    // Carthage's line is plain (the crescent is its own button); its heavy (Libyan)
    // cohorts come in pairs (heavyFlanks), so the Crescent has one for each wing.
    punic: {
      standard: { arrange: 'lines', order: 'heavyFlanks' },
    },
    // A few big, loose war-bands with ragged fronts.
    warband: {
      cohort: [60, 120, 4], ranks: 6, ranksMax: 10, gapY: 22, closeRanks: 5,
      standard: { arrange: 'lines', spacing: 'loose', ragged: 18, scatter: 2 },
    },
    // Many small, loose bands in an open chequer.
    skirmish: {
      cohort: [20, 40, 12], ranks: 3, ranksMax: 5, lines: 3, gapX: 36, gapY: 24,
      standard: { arrange: 'quincunx', spacing: 'loose', scatter: 2 },
    },
    // A thin screen of levies in front of wide, loose archer screens.
    eastern: {
      ranks: 3, ranksMax: 5, lines: 1, gapY: 10, arcSpacing: 'loose',
      standard: { arrange: 'lines' },
    },
  },
  factions: {},
  cultures: {
    italic: 'roman', greek: 'phalanx', punic: 'punic',
    celtic: 'warband', germanic: 'warband', dacian: 'warband', illyrian: 'warband', steppe: 'warband',
    iberian: 'skirmish', numidian: 'skirmish', eastern: 'eastern', egyptian: 'punic',
  },
};

// ── §13a  FACTION COMBAT BONUSES ─────────────────────────────────────────────
// The single source of truth for what a faction's battle bonus is CALLED and
// what it DOES. Read by two consumers that used to disagree by construction:
//   · battle.js  — the attacker "active bonuses" panel (uses name + short)
//   · intro.js   — the faction-select bonus chips (uses name + effect)
// Numbers here describe logic that lives in battle.js; they are documentation of
// it, not the mechanism. If a multiplier changes there, change the text here.
//
//   kind 'discipline' → the flat +15 starting morale, attacking or defending
//                       (battle-morale.js disciplineFor).
//                       Held by every great power EXCEPT Gaul.
//   kind 'unique'     → a faction-only effect.
//   cond              → gate the battle panel applies before listing it.
const FACTION_COMBAT_BONUSES = {
  rome:     [{ kind:'discipline', name:'Roman Discipline',       short:'+15 morale', effect:'+15 starting morale, attacking or defending — legions hold long after lesser armies break.' }],
  carthage: [{ kind:'discipline', name:'Punic Order',            short:'+15 morale', effect:'+15 starting morale, attacking or defending.' }],
  pontic:   [{ kind:'discipline', name:'Pontic Steel',           short:'+15 morale', effect:'+15 starting morale, attacking or defending.' }],
  gaul:     [{ kind:'unique',     name:'Berserker Fury',         short:'+20% atk, +15% dmg taken', effect:'Attacks at +20%, but takes 15% more damage in return. The only great power without the +15 discipline morale.' }],
  egypt:    [{ kind:'discipline', name:'Royal Cadre',            short:'+15 morale', effect:'+15 starting morale, attacking or defending.' },
             { kind:'unique', side:'defender', name:'Fortified Will', short:'morale loss ×0.8', effect:'Loses morale 20% more slowly when defending its own ground.' }],
  // Hammer & Anvil was implemented 2026-08-29 (battle.js atkCavImpMult). Until
  // then it was a label with no mechanic behind it. Attacker-only, and it needs
  // both arms on the field — the `cond` is what the battle panel gates on.
  macedon:  [{ kind:'discipline', name:'Macedonian Drill',       short:'+15 morale', effect:'+15 starting morale, attacking or defending.' },
             { kind:'unique',     name:'Hammer & Anvil',         short:'cav ×1.55', cond:'macedonHA', effect:'Cavalry impact ×1.55 when cavalry and infantry take the field together.' }],
  parthia:  [{ kind:'discipline', name:'Host Resolve',           short:'+15 morale', effect:'+15 starting morale, attacking or defending.' },
             { kind:'unique', side:'both',     name:'Cataphract Supremacy', short:'cav floor ×1.2', effect:'Cavalry never falls below ×1.2 effectiveness, whatever the terrain.' }],
  // Disciplined powers that are not player-selectable — battle-panel labels only.
  epirus:     [{ kind:'discipline', name:'Epirote Resolve',       short:'+15 morale', effect:'+15 starting morale, attacking or defending.' }],
  bithynia:   [{ kind:'discipline', name:'Propontis Guard',       short:'+15 morale', effect:'+15 starting morale, attacking or defending.' }],
  attalid:    [{ kind:'discipline', name:'Pergamene Discipline',  short:'+15 morale', effect:'+15 starting morale, attacking or defending.' }],
  galatia:    [{ kind:'discipline', name:'Galatian Fury',         short:'+15 morale', effect:'+15 starting morale, attacking or defending.' }],
  cappadocia: [{ kind:'discipline', name:'Plateau Crown',         short:'+15 morale', effect:'+15 starting morale, attacking or defending.' }],
  seleucid:   [{ kind:'discipline', name:'Successor Discipline',  short:'+15 morale', effect:'+15 starting morale, attacking or defending.' }],
  armenia:    [{ kind:'discipline', name:'Highland Crown',        short:'+15 morale', effect:'+15 starting morale, attacking or defending.' }],
};


// ── §13b  ECONOMY — building income (single source) + civic stipend ───────────
/** Per-city building gold/turn. `market[tier]` where tier 0 = none, 1..3 = market levels. */
const BUILDING_INCOME = {
  market: [0, 20, 38, 64],
  granary: 5,
};
window.BUILDING_INCOME = BUILDING_INCOME;

const ECON_CONSTANTS = {
  perCityStipend: 15,
};
window.ECON_CONSTANTS = ECON_CONSTANTS;

// ── §13c  CONQUEST — token occupation + pacification (anti-snowball) ───────────
/** See docs/features/Implemented/conquest-rebalance.md */
const CONQUEST_CONSTANTS = {
  tokenOccupation: { troops: 1, cavalry: 0, archers: 0 },
  pacificationIncomeMult: 0.5,   // a city's income while it resists (OCCUPATION below)
};
window.CONQUEST_CONSTANTS = CONQUEST_CONSTANTS;
// The most a city's garrison holds of each class, however the men come in (an army's transfer,
// a city's, an army disbanding home); the rest stay with the army or are named lost.
const GARRISON_CAPS = { troops: 99, lightInf: 30, cavalry: 30, archers: 20 };
window.GARRISON_CAPS = GARRISON_CAPS;

// ── §13c-b  CONQUEST — four ways to take a city, then holding it ──────────────
/** See docs/features/Implemented/occupation-rework.md and docs/features/resistance-v2.md. `resistance`: what the AI's
 *  conquest starts with (as before resistance v2); `anger`: what yours does, on top of the town's lasting part (§9.2). */
const SETTLEMENT_POLICIES = {
  sack: {
    id: 'sack', label: 'Sack', glyph: 'sacculus',
    resistance: 70, anger: 40, unrest: 8,
    lootIncomeTurns: 4,      // loot: the tier it loses (TIER_PROMOTE_COST) + this many turns of its income
    populationKeep: 0.5,     // its people after — and under the lost tier's line
  },
  occupy: {
    id: 'occupy', label: 'Occupy', glyph: 'vexillum',
    resistance: 40, anger: 20, unrest: 3,
  },
  integrate: {
    id: 'integrate', label: 'Integrate', glyph: 'forum',
    resistance: 20, anger: 5, unrest: 1, romanizationDelta: 8,
    goldPerTier: 30,
  },
  restore: {                 // back to its own people (nativeIndependentOwnerForRegion), as your client
    id: 'restore', label: 'Restore', glyph: 'libra',
    clientLoyalty: 60,
  },
  grant: {                   // to a subject whose army helped take it (subjects-bond.js); kept instead, it resents it
    id: 'grant', label: 'Grant', glyph: 'signum',
  },
};
window.SETTLEMENT_POLICIES = SETTLEMENT_POLICIES;

// Holding it (settlement.js). region.resistance is a taken city's ANGER, 0–100: it falls with the men in it. The AI's
// cities are pacifying while it is above 0, as before. Yours (resistance v2, docs/features/resistance-v2.md §9) also
// resist with a LASTING part, how foreign their people is to yours, which only assimilation wears away; what your men
// don't hold of the two (the pressure) costs income, locks the city, may make it rise, and stirs the realm.
const OCCUPATION = {
  fallBase: 4,               // resistance lost a turn…
  fallPerUnit: 4,            // …and per unit of its owner's in the city (its garrison and any army there)
  fallMax: 30,
  holdPerUnit: 10,           // what each unit holds down
  riseDiv: 200,              // a turn's chance to rise: (resistance − hold) / riseDiv × (1 + unrest / 100)…
  riseMax: 0.25,             // …at most this. Only the player's cities rise.
  retaken: 10,               // a city retaken (yours lately), or taken with no choice
  risingGarrison: { troops: 3, lightInf: 2 },   // its people's men once it has risen
  // ── resistance v2: the player's cities ──
  lasting: {
    same: 0, kin: 30, foreign: 50,   // a town's people against yours: whoever held it as the campaign opened (NODES)
    hard: 15,                        // on top, in a province that fought every conqueror (not for its own people)
    hardProvinces: ['hispania', 'lusitania', 'judaea', 'brigantia', 'caledonia', 'belgica', 'egypt'],
    kinPairs: [['italic', 'greek'], ['greek', 'eastern'], ['greek', 'illyrian'], ['punic', 'numidian'], ['punic', 'iberian'],
      ['celtic', 'germanic'], ['celtic', 'iberian'], ['illyrian', 'dacian'], ['eastern', 'steppe'], ['eastern', 'caucasian'], ['eastern', 'arab']],
    endAt: 90,                       // assimilation that wears it away: base × (1 − assimilation / endAt)
  },
  unitHold: 10,                      // what each unit of yours in the city holds down (garrison or army)…
  guardHold: 3,                      // …and each of its own town guards (the garrison its tier grows, TIER_GARRISON_CAP)
  tollPerPoint: 1,                   // the city's income lost, in %, a point of pressure…
  tollMax: 50,                       // …at most
  lockAt: 25,                        // from this pressure it can't recruit, build or be drawn from (pacifying)
  riseOver: 10,                      // over this it may rise: (pressure − riseOver) / riseDiv2 × (1 + unrest / 100)…
  riseDiv2: 300,
  riseMax2: 0.2,                     // …at most
  unrestPer: 60,                     // the realm's unrest +1 a turn for each this many points of pressure, all cities
  garrisonUpkeepShare: 0.5,          // a garrison unit beyond its town guards pays this share of its class's army upkeep,
                                     // only in a city that still has a lasting part (still foreign)
};
window.OCCUPATION = OCCUPATION;

// ── §13d  SIEGES — a siege on the map (siege.js; data-siege.js holds its works and food) ─
// A walled city is stormed in the storm's own battle (siege-battle.js, its numbers siege-sim.js
// TUNE) and auto-resolved by COMBAT_CONSTANTS.quickResolve.storm.
const SIEGE_CONSTANTS = {
  // Defender morale pressure from a sustained siege.
  moralePenaltyPerTurn:       4,
  moralePenaltyCap:          18,
  moralePenaltyBreachBonus:   4,
  // Attacker attrition risk per turn (raised in winter/desert or for a small army).
  attackerAttritionBase:   0.12,
};
window.SIEGE_CONSTANTS = SIEGE_CONSTANTS;

// ── §13d-b  FORT ARCHITECTURE — culture family per defender (battle-graphics-v2 Phase 4) ─
// Which builders' fort a battle draws: the defender's culture (FACTION_DATA.*.culture), or a
// faction's own entry where it differs (none today); `fallback` for an identity with neither.
// The same lookup as FORMATION_STYLES.
const FORT_CULTURES = {
  factions: {},
  cultures: {
    italic: 'roman', greek: 'hellenistic', punic: 'punic',
    celtic: 'gallic', germanic: 'gallic', dacian: 'gallic', illyrian: 'gallic', iberian: 'gallic',
    numidian: 'punic', eastern: 'punic',
    steppe: 'gallic', caucasian: 'hellenistic', arab: 'punic', egyptian: 'hellenistic',
  },
  fallback: 'roman',
};
window.FORT_CULTURES = FORT_CULTURES;

// ── §15  VETERANCY — tier-as-rank (see docs/features/Implemented/veterancy-tier-fusion.md) ─
// One rank: tier (I–III). XP drives promotion directly across two thresholds.
// `level` is gone — there's no separate level number, no tierFromLevel table.
// Calibrated to current XP grants (~31 XP per typical win battle):
//   • T2 promotion at ~3 battles    (Veteran)
//   • T3 promotion at ~10-11 battles (Elite)
// Scale upward if the map grows; downward for shorter scenarios.
const VETERANCY = {
  /** Cumulative XP to reach the given tier. Tier 1 is recruit baseline (0 XP). */
  xpToTier2: 90,
  xpToTier3: 340,
  /** Hard ceiling — XP grants stop accruing past this. Prevents save bloat on long-running armies. */
  xpCap:     380,

  /** Per levy stack each battle (not split across the army — large rosters no longer dilute XP). */
  xpWinPerStack: 26,
  xpLossPerStack: 11,
  /** Legacy: pooled bonus / N — used only if xpWinPerStack / xpLossPerStack are omitted. */
  xpWinBonus: 50,
  xpLossBonus: 15,
  xpPerKill: 18,
  xpPerDmgTaken: 1.2,
  xpRoutedShare: 0.35,
  /** AI standing armies: passive drill per turn (owner not 'rome'). */
  xpPerTurnExistedEarly: 45,
  xpPerTurnExistedLate: 22,
};
window.VETERANCY = VETERANCY;

/** Tier 1 neutral baselines — HP stays on tree nodes; these scale by tier + faction tilt.
 *  (2026-11-02 balance pass, unique-units plan §19b: foot +2 defence; archers 14 → 11 attack, 6 → 8 upkeep.) */
const CLASS_STAT_BASE = {
  heavy: { attack: 22, defence: 20, armour: 35, morale: 55, charge: 0, upkeep: 8 },
  light: { attack: 20, defence: 16, armour: 15, morale: 50, charge: 0, upkeep: 5 },
  cav:   { attack: 18, defence: 12, armour: 20, morale: 60, charge: 18, upkeep: 11 },
  arc:   { attack: 11, defence: 8, armour: 5, morale: 45, charge: 0, upkeep: 8 },
};
const TIER_STAT_MULT = [1.00, 1.12, 1.25];
const TIER_UPKEEP_MULT = [1.00, 1.12, 1.28];

/** Additive deltas per class on top of CLASS_STAT_BASE (v1 faction identity). */
const FACTION_CLASS_STAT_TILTS = {
  rome:    { heavy: { defence: 4, armour: 5 }, light: { morale: 2 }, cav: {}, arc: {} },
  carthage:{ heavy: { attack: 3 }, light: {}, cav: { attack: 4 }, arc: { attack: 3 } },
  gaul:    { heavy: { attack: 5, armour: -5 }, light: { attack: 3, morale: 5 }, cav: { charge: 6 }, arc: {} },
  egypt:   { heavy: { defence: 4 }, light: { armour: 3 }, cav: {}, arc: { attack: 3 } },
  macedon: { heavy: { defence: 6, armour: 3 }, light: {}, cav: { charge: 6, attack: 3 }, arc: { attack: 2 } },
  parthia: { heavy: {}, light: {}, cav: { attack: 2, charge: 5, armour: 10 }, arc: { attack: 5, morale: 4 } },
  pontic:  { heavy: { defence: 3, attack: 2 }, light: { attack: 2 }, cav: { charge: 4 }, arc: { attack: 3 } },
  seleucid:{ heavy: { defence: 4, armour: 2 }, light: {}, cav: { charge: 4, armour: 5 }, arc: { attack: 2 } },
  armenia: { heavy: { defence: 3, morale: 3 }, light: { defence: 2 }, cav: { charge: 4, armour: 10 }, arc: { attack: 2 } },
  epirus:  { heavy: { defence: 5, armour: 2 }, light: {}, cav: { charge: 5 }, arc: {} },
  bithynia:{ heavy: { defence: 3 }, light: { defence: 2 }, cav: {}, arc: { attack: 2 } },
  attalid: { heavy: { defence: 2, attack: 2 }, light: {}, cav: { attack: 2 }, arc: { attack: 3 } },
  galatia: { heavy: { attack: 4, armour: -4 }, light: { attack: 3 }, cav: { charge: 5 }, arc: {} },
  cappadocia: { heavy: { defence: 4 }, light: {}, cav: { attack: 2 }, arc: { attack: 2 } },
  neutral: { heavy: {}, light: {}, cav: {}, arc: {} },
};
// A culture roster's tilts (culture-rosters.md), within the great powers' range.
const CULTURE_CLASS_STAT_TILTS = {
  celtic:    { heavy: { attack: 4, armour: -3 }, light: { morale: 3 }, cav: { charge: 4 }, arc: {} },
  germanic:  { heavy: { morale: 4 }, light: { attack: 2 }, cav: {}, arc: {} },
  greek:     { heavy: { defence: 4 }, light: {}, cav: {}, arc: { attack: 2 } },
  italic:    { heavy: { defence: 2 }, light: {}, cav: {}, arc: {} },
  punic:     { heavy: { defence: 3 }, light: {}, cav: {}, arc: {} },
  iberian:   { heavy: { attack: 2 }, light: { attack: 3 }, cav: { attack: 2 }, arc: {} },
  illyrian:  { heavy: { defence: 2 }, light: { attack: 2 }, cav: {}, arc: {} },
  numidian:  { heavy: { armour: -2 }, light: {}, cav: { attack: 3, morale: 3 }, arc: {} },
  dacian:    { heavy: { attack: 5, armour: -3 }, light: {}, cav: {}, arc: {} },
  eastern:   { heavy: { defence: 2 }, light: {}, cav: {}, arc: { attack: 3 } },
  steppe:    { heavy: { attack: 2 }, light: {}, cav: { charge: 4 }, arc: { attack: 3, morale: 2 } },
  caucasian: { heavy: { defence: 4 }, light: {}, cav: {}, arc: {} },
  arab:      { heavy: { defence: 2 }, light: {}, cav: { defence: 2, charge: -2 }, arc: { attack: 2 } },
  egyptian:  { heavy: { defence: 4 }, light: { attack: 2 }, cav: {}, arc: { attack: 2 } },
};

function _scaledClassStats(tiltMap, cls, tierIndex) {
  const base = CLASS_STAT_BASE[cls];
  const tilt = tiltMap[cls] || {};
  const sm = TIER_STAT_MULT[tierIndex] || 1;
  const um = TIER_UPKEEP_MULT[tierIndex] || 1;
  let attack    = Math.round(((base.attack  || 0) + (tilt.attack  || 0)) * sm);
  let defence   = Math.round(((base.defence || 0) + (tilt.defence || 0)) * sm);
  let armour    = Math.round(((base.armour  || 0) + (tilt.armour  || 0)) * sm);
  let morale    = Math.round(((base.morale  || 0) + (tilt.morale  || 0)) * sm);
  let charge    = cls === 'cav'
    ? Math.round(((base.charge || 0) + (tilt.charge || 0)) * sm)
    : 0;
  const upkeep  = Math.round(((base.upkeep || 0) + (tilt.upkeep || 0)) * um);
  armour = Math.max(0, Math.min(95, armour));
  morale = Math.max(5, Math.min(120, morale));
  attack = Math.max(1, attack);
  defence = Math.max(0, defence);
  return { attack, defence, armour, morale, charge, upkeep };
}

// One troop tree from a roster (a FACTION_UNITS or CULTURE_UNITS row) and its tilts.
function _troopTreeOf(fu, tilts) {
  const sm = _scaledClassStats;
  return {
    heavy: [
      { tier: 1, name: fu.heavy.name, hp: fu.heavy.hp,
        ...sm(tilts, 'heavy', 0), unlock: TROOP_TREE_DEFAULT_UNLOCKS.heavy[0], recruitMult: 1.00, aiRecruitBias: 1.00 },
      { tier: 2, name: 'Veteran ' + fu.heavy.name, hp: Math.round(fu.heavy.hp * 1.18),
        ...sm(tilts, 'heavy', 1), unlock: TROOP_TREE_DEFAULT_UNLOCKS.heavy[1], recruitMult: 1.18, aiRecruitBias: 1.10 },
      { tier: 3, name: 'Elite ' + fu.heavy.name, hp: Math.round(fu.heavy.hp * 1.33),
        ...sm(tilts, 'heavy', 2), unlock: TROOP_TREE_DEFAULT_UNLOCKS.heavy[2], recruitMult: 1.36, aiRecruitBias: 1.20 },
    ],
    light: [
      { tier: 1, name: fu.light.name, hp: fu.light.hp,
        ...sm(tilts, 'light', 0), unlock: TROOP_TREE_DEFAULT_UNLOCKS.light[0], recruitMult: 1.00, aiRecruitBias: 1.00 },
      { tier: 2, name: 'Seasoned ' + fu.light.name, hp: Math.round(fu.light.hp * 1.16),
        ...sm(tilts, 'light', 1), unlock: TROOP_TREE_DEFAULT_UNLOCKS.light[1], recruitMult: 1.14, aiRecruitBias: 1.08 },
      { tier: 3, name: 'Elite ' + fu.light.name, hp: Math.round(fu.light.hp * 1.28),
        ...sm(tilts, 'light', 2), unlock: TROOP_TREE_DEFAULT_UNLOCKS.light[2], recruitMult: 1.26, aiRecruitBias: 1.16 },
    ],
    cav: [
      { tier: 1, name: fu.cav.name, hp: 16,
        ...sm(tilts, 'cav', 0), unlock: TROOP_TREE_DEFAULT_UNLOCKS.cav[0], recruitMult: 1.00, aiRecruitBias: 1.00 },
      { tier: 2, name: 'Veteran ' + fu.cav.name, hp: 19,
        ...sm(tilts, 'cav', 1), unlock: TROOP_TREE_DEFAULT_UNLOCKS.cav[1], recruitMult: 1.20, aiRecruitBias: 1.12 },
      { tier: 3, name: 'Noble ' + fu.cav.name, hp: 22,
        ...sm(tilts, 'cav', 2), unlock: TROOP_TREE_DEFAULT_UNLOCKS.cav[2], recruitMult: 1.40, aiRecruitBias: 1.22 },
    ],
    arc: [
      { tier: 1, name: fu.arc.name, hp: 8,
        ...sm(tilts, 'arc', 0), unlock: TROOP_TREE_DEFAULT_UNLOCKS.arc[0], recruitMult: 1.00, aiRecruitBias: 1.00 },
      { tier: 2, name: 'Veteran ' + fu.arc.name, hp: 10,
        ...sm(tilts, 'arc', 1), unlock: TROOP_TREE_DEFAULT_UNLOCKS.arc[1], recruitMult: 1.15, aiRecruitBias: 1.08 },
      { tier: 3, name: 'Master ' + fu.arc.name, hp: 12,
        ...sm(tilts, 'arc', 2), unlock: TROOP_TREE_DEFAULT_UNLOCKS.arc[2], recruitMult: 1.30, aiRecruitBias: 1.16 },
    ],
  };
}
// (built at parse, and again when the start date changes a people's units: start-dates.js)
const TROOP_TREES = {}, CULTURE_TROOP_TREES = {};   // a minor fights with its culture's roster (CULTURE_UNITS), else the neutral tree
function buildTroopTrees() {
  const powers = typeof FACTION_DATA === 'undefined' ? Object.keys(FACTION_UNITS) : Object.keys(FACTION_DATA).filter(f => !FACTION_DATA[f].independent);
  TROOP_TREE_FACTIONS.splice(0, TROOP_TREE_FACTIONS.length, ...powers);
  Object.keys(TROOP_TREES).forEach(fid => { if (!FACTION_UNITS[fid]) delete TROOP_TREES[fid]; });
  Object.keys(FACTION_UNITS).forEach(fid => { TROOP_TREES[fid] = _troopTreeOf(factionUnits(fid), FACTION_CLASS_STAT_TILTS[fid] || FACTION_CLASS_STAT_TILTS.neutral); });
  Object.keys(CULTURE_UNITS).forEach(c => { CULTURE_TROOP_TREES[c] = _troopTreeOf(CULTURE_UNITS[c], CULTURE_CLASS_STAT_TILTS[c] || FACTION_CLASS_STAT_TILTS.neutral); });
}
buildTroopTrees();

/** Full troop-tree node for faction × class × tier (1–3). */
function getUnitStats(fid, cls, tier) {
  const tree = getTroopTree(fid);
  const branch = tree && tree[cls];
  if (!branch || !branch.length) return getTroopTree('neutral')[cls][0];
  const t = Math.max(1, Math.min(3, Number(tier) || 1));
  return branch[t - 1];
}

/** Resolve stats for an army tray stack `{ fid, cls, tier }`. */
function getUnitStatsForStack(stack) {
  if (!stack || !stack.cls) return null;
  const fid = stack.fid || ((typeof playerCampaignFactionId === 'function') ? playerCampaignFactionId() : 'rome');
  const tier = Math.max(1, Math.min(3, Number(stack.tier) || 1));
  return getUnitStats(fid, stack.cls, tier);
}
window.getUnitStats = getUnitStats;
window.getUnitStatsForStack = getUnitStatsForStack;

function getTroopTree(fid) {
  return TROOP_TREES[fid] || CULTURE_TROOP_TREES[((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid]) || {}).culture] || TROOP_TREES.neutral;
}

// Flavour text for troop tier nodes (shown in the tooltip / tree UI).
// A javelin people's ranged men (UNIT_DRAW_KITS.*.arcMissile), whatever tree they fight with (troop-trees.js troopNodeLore).
const TROOP_TREE_LORE_JAVELIN = ['Javelinmen screening the line before it closes.', 'Veteran skirmishers who throw, fall back and throw again.', 'Master javelinmen who break a charge before it lands.'];
const TROOP_TREE_LORE = {
  rome: {
    heavy: ['Citizen levies with shield-wall discipline.', 'Veterans forged by hard frontier campaigns.', 'Elite legionaries feared across the Mediterranean.'],
    light: ['Allied auxilia used for screening and skirmish.', 'Drilled cohorts with better endurance.', 'Veteran auxilia trusted in rough terrain.'],
    cav: ['Roman horse guarding flanks and pursuing routes.', 'Seasoned equites used for decisive charges.', 'Noble cavalry for elite flanking actions.'],
    arc: ['Basic bowmen supporting line infantry.', 'Campaign archers with disciplined volleys.', 'Master sagittarii with lethal precision.'],
  },
  carthage: {
    heavy: ['Mixed citizen and allied infantry core.', 'Sacred formations with stronger staying power.', 'Elite Punic guard lines at full readiness.'],
    light: ['Flexible Libyan infantry for fast engagements.', 'Seasoned line-breakers in close support.', 'Elite expeditionary infantry for decisive pushes.'],
    cav: ['Citizen and Libyan horse of Carthage, who rode down Regulus at Tunis.', 'Veteran horse pin and peel enemy flanks.', 'Noble cavalry dominates open-ground pursuit.'],
    arc: ['Slingers and bowmen suppress enemy front lines.', 'Veteran missile troops with better focus.', 'Master skirmishers dictating early tempo.'],
  },
  gaul: {
    heavy: ['Warband champions leading tribal charges.', 'Veterans hardened by repeated frontier wars.', 'Elite bodyguards sworn to chieftains.'],
    light: ['Fast warbands built for shock and movement.', 'Seasoned raiders with stronger cohesion.', 'Elite skirmish fighters for ambush-heavy warfare.'],
    cav: ['Mounted nobles used for fast disruption.', 'Veteran riders with better charge timing.', 'Elite heavy horse for devastating impact.'],
    arc: ['Basic skirmishers screening tribal assaults.', 'Veteran throwers with tighter coordination.', 'Master hunters specialized in pick-off fire.'],
  },
  egypt: {
    heavy: ['Macedonian settlers in the pike line, each with land for his service.', 'Veteran cleruchs who have held the line before.', 'The king’s own household phalanx.'],
    light: ['Egyptian soldiers with hide shields and short blades.', 'Veteran machimoi who know the river and the desert.', 'Picked Egyptian companies of the king’s guard.'],
    cav: ['Desert riders controlling maneuver lanes.', 'Veteran cavalry with improved pursuit.', 'Elite horse formations for decisive flanks.'],
    arc: ['Nubian bowmen with sustained support fire.', 'Veteran archers with improved accuracy.', 'Master archers delivering lethal volley pressure.'],
  },
  macedon: {
    heavy: ['Pike formations anchoring battle lines.', 'Veteran pike blocks with superior cohesion.', 'Elite pezhetairoi for shock front control.'],
    light: ['Support infantry guarding pike vulnerabilities.', 'Seasoned line infantry for rough terrain fighting.', 'Elite hypaspists for high-risk breakthroughs.'],
    cav: ['Companion cavalry for decisive strikes.', 'Veteran companions with superior timing.', 'Elite horse for rapid kill-zone exploitation.'],
    arc: ['Skirmish support for phalanx advances.', 'Veteran archers extending pressure windows.', 'Master archers enabling control-oriented fights.'],
  },
  parthia: {
    heavy: ['Armored core held for key engagements.', 'Veteran armored infantry with stubborn defense.', 'Elite savaran supports high-value breakthroughs.'],
    light: ['Levy infantry screens mobile formations.', 'Seasoned infantry for defensive holds.', 'Elite line support for mixed-arms pressure.'],
    cav: ['Horsemen built for harassment and retreat fire.', 'Veteran riders with superior maneuver warfare.', 'Elite lancers and nobles crush broken lines.'],
    arc: ['Horse archers define battlefield rhythm.', 'Veteran archers increase sustained attrition.', 'Master horse archers dominate ranged duels.'],
  },
  pontic: {
    heavy: ['Bronze-shielded infantry holding the Pontic line.', 'Veteran Chalkaspides drilled in Macedonian pike tactics.', 'Elite shock infantry feared across the Black Sea coast.'],
    light: ['Iron-working Chalybes hardened by mountain warfare.', 'Seasoned hillmen with superior endurance and reach.', 'Elite skirmishers exploiting terrain on every front.'],
    cav: ['Black Sea riders screening and harassing the flanks.', 'Veteran Paphlagonian horse with decisive charge timing.', 'Elite heavy cavalry crushing exposed infantry lines.'],
    arc: ['Pontic bowmen suppressing enemy advances.', 'Veteran archers with disciplined long-range volleys.', 'Master Euxine archers dictating tempo from distance.'],
  },
  seleucid: {
    heavy: ['Silver-shielded infantry anchoring the royal host.', 'Veteran phalanx formations hardened by satrapal wars.', 'Elite Argyraspides holding the line for the king.'],
    light: ['Mixed levies screening the phalanx and baggage.', 'Seasoned eastern infantry for rough ground and sieges.', 'Elite auxiliaries binding city and satrapy into one army.'],
    cav: ['Royal cavalry ready to break exposed flanks.', 'Veteran agema horse with decisive charge discipline.', 'Elite companions carrying Hellenistic shock tactics eastward.'],
    arc: ['Syrian archers supporting the slow advance.', 'Veteran bowmen extending pressure across open ground.', 'Master archers shaping battles before the phalanx closes.'],
  },
  armenia: {
    heavy: ['Azat infantry holding mountain passes.', 'Veteran highland nobles with stronger cohesion.', 'Elite royal guards defending the Armenian crown.'],
    light: ['Highland levies raised from valley communities.', 'Seasoned hill fighters used to rough ground.', 'Elite skirmish infantry for narrow passes and raids.'],
    cav: ['Armenian nobles controlling the approach roads.', 'Veteran horsemen with disciplined countercharges.', 'Elite cavalry breaking armies trapped below the heights.'],
    arc: ['Mountain archers screening the highland lines.', 'Veteran bowmen firing from ridges and walls.', 'Master archers punishing exposed armies in broken terrain.'],
  },
  neutral: {
    heavy: ['Local fighters defending ancestral ground.', 'Seasoned warriors with stronger morale.', 'Elite champions rallying local defenders.'],
    light: ['Militia raised for rapid local response.', 'Seasoned militias for prolonged defense.', 'Elite militias used in critical battles.'],
    cav: ['Regional riders for scouting and pursuit.', 'Veteran horsemen with stronger battlefield control.', 'Elite riders for decisive chases.'],
    arc: ['Bowmen supporting local garrisons.', 'Veteran archers improving defensive pressure.', 'Master bowmen punishing exposed units.'],
  },
};

// ── §8  MERCENARIES ──────────────────────────────────────────────────────────
// The bands for hire (docs/features/Implemented/mercenaries-v2.md §6), paid once.
// spriteFaction: the people whose troop tree gives the band's men their base stats
//   (getUnitStats at the band's tier).
// look: the kit and colours they wear — a faction or a culture kit (UNIT_DRAW_KITS /
//   FACTION_PAL key); looks only.
// units: the band's lines — class, how many units, the men's own name, and their edge over the
//   base in stat points (attack, defence, armour, charge, hp). No morale edges, and charge only on horse: neither of those
//   changed a fought battle (docs/features/Implemented/auto-resolve-hired-edges-handover.md §9).
// sling: its archers are slingers (the campaign map draws a sling).
// figure (on a line): how its men are drawn, a UNIT_LOOKS id over their troop tree's (battle-spawn.js; draw only).
// (The archer bands a fifth dearer in the 2026-11-02 balance pass, unique-units plan §19b.)
const MERC_POOL = [
  // the West
  { id:'balearic',   name:'Balearic Slingers',      cost:295, spriteFaction:'carthage', look:'iberian', sling:true, desc:'Island specialists — deadly slingers.',
    units:[{ cls:'arc', n:4, name:'Balearic slinger', edge:{ attack:3 }, figure:'slinger' }] },
  { id:'numidian',   name:'Numidian Skirmishers',   cost:235, spriteFaction:'carthage', look:'numidian', desc:'Swift North African raiders. Lethal in skirmish.',
    units:[{ cls:'cav', n:1, name:'Numidian rider' }, { cls:'arc', n:3, name:'Numidian javelinman', figure:'javelineer' }] },
  { id:'numidian_horse', name:'Numidian Horse',     cost:250, spriteFaction:'carthage', look:'numidian', desc:'Bareback riders who never stand still.',
    units:[{ cls:'cav', n:4, name:'Numidian horseman', figure:'javelin_rider' }] },
  { id:'libyan',     name:'Libyan Spearmen',        cost:195, spriteFaction:'carthage', look:'carthage', desc:'Coastal levies — sturdy spear wall.',
    units:[{ cls:'heavy', n:5, name:'Libyan spearman', edge:{ defence:2 } }] },
  { id:'iberian',    name:'Iberian Swords',         cost:175, spriteFaction:'carthage', look:'iberian', desc:'Veteran swordsmen from the Atlantic coast.',
    units:[{ cls:'heavy', n:3, name:'Scutarius', edge:{ attack:2 }, figure:'own' }, { cls:'cav', n:1, name:'Iberian rider' }] },
  { id:'celtiberian', name:'Celtiberian Warband',   cost:225, spriteFaction:'gaul', look:'iberian', desc:'Hill clans of the high meseta, sword and javelin.',
    units:[{ cls:'heavy', n:3, name:'Celtiberian swordsman' }, { cls:'light', n:2, name:'Celtiberian skirmisher' }] },
  { id:'lusitanian', name:'Lusitanian Skirmishers', cost:190, spriteFaction:'neutral', look:'iberian', desc:'Fast guerrillas from the western hills.',
    units:[{ cls:'light', n:4, name:'Lusitanian raider' }, { cls:'arc', n:1, name:'Lusitanian javelinman', figure:'javelineer' }] },
  { id:'gallic',     name:'Gallic Warbands',        cost:185, spriteFaction:'gaul', look:'celtic', desc:'Fierce hillmen who fight for plunder.',
    units:[{ cls:'light', n:4, name:'Gallic warrior' }] },
  { id:'gaesatae',   name:'Gaesatae',               cost:210, spriteFaction:'gaul', look:'celtic', desc:'Spearmen of the Alps who fight naked for pay and glory.',
    units:[{ cls:'heavy', n:4, name:'Gaesatus', edge:{ attack:4, armour:-5 }, figure:'gaesatus' }] },
  { id:'belgae',     name:'Belgae Axemen',          cost:205, spriteFaction:'gaul', look:'germanic', desc:'Heavy axes from the northern forests.',
    units:[{ cls:'heavy', n:3, name:'Belgic axeman', edge:{ attack:2 }, figure:'axeman' }, { cls:'cav', n:1, name:'Belgic rider', edge:{ attack:2 } }] },
  { id:'germanic',   name:'Germanic Warriors',      cost:175, spriteFaction:'gaul', look:'germanic', desc:'Men from beyond the Rhine, come south for silver.',
    units:[{ cls:'light', n:4, name:'Germanic warrior' }] },
  { id:'ligurian',   name:'Ligurian Hillmen',       cost:165, spriteFaction:'neutral', look:'celtic', desc:'Tough mountain folk of the Ligurian coast.',
    units:[{ cls:'light', n:4, name:'Ligurian hillman', edge:{ defence:2 } }] },
  // Italy
  { id:'italic',     name:'Italic Socii',           cost:215, spriteFaction:'rome', look:'italic', desc:'Allied Italian horse and foot.',
    units:[{ cls:'heavy', n:3, name:'Italic footman' }, { cls:'cav', n:2, name:'Italic horseman' }] },
  { id:'mamertine',  name:'Mamertine Swords',       cost:220, spriteFaction:'rome', look:'italic', desc:'The Campanians who took Messana by the sword.',
    units:[{ cls:'heavy', n:4, name:'Mamertine', edge:{ attack:2 } }] },
  { id:'campanian',  name:'Campanian Horse',        cost:200, spriteFaction:'rome', look:'italic', desc:'The best horse in Italy, for whoever pays.',
    units:[{ cls:'cav', n:3, name:'Campanian rider', edge:{ charge:3 } }] },
  // Greece and the Balkans
  { id:'cretan',     name:'Cretan Archers',         cost:300, spriteFaction:'macedon', look:'greek', desc:'The finest archers in the Mediterranean.',
    units:[{ cls:'arc', n:4, name:'Cretan archer', edge:{ attack:3 } }] },
  { id:'greek',      name:'Greek Peltasts',         cost:188, spriteFaction:'macedon', look:'greek', desc:'Disciplined javelineers from the old poleis.',
    units:[{ cls:'light', n:2, name:'Peltast', figure:'own' }, { cls:'arc', n:2, name:'Greek javelinman', figure:'javelineer' }] },
  { id:'arcadian',   name:'Arcadian Hoplites',      cost:230, spriteFaction:'macedon', look:'greek', desc:'Hoplites of the hill country who hire out by the city.',
    units:[{ cls:'heavy', n:4, name:'Arcadian hoplite', edge:{ defence:3 } }] },
  { id:'thessalian', name:'Thessalian Cavalry',     cost:265, spriteFaction:'macedon', look:'greek', desc:'Heavy Greek horse — shock on the flank.',
    units:[{ cls:'cav', n:3, name:'Thessalian horseman', edge:{ charge:4 } }] },
  { id:'tarentine',  name:'Tarentine Horse',        cost:210, spriteFaction:'epirus', look:'greek', desc:'Javelin riders of Taras, quick to strike and away.',
    units:[{ cls:'cav', n:3, name:'Tarentine rider', figure:'javelin_rider' }] },
  { id:'rhodian',    name:'Rhodian Slingers',       cost:228, spriteFaction:'attalid', look:'greek', sling:true, desc:'Islanders who out-range archers.',
    units:[{ cls:'light', n:2, name:'Rhodian marine', edge:{ attack:2 } }, { cls:'arc', n:3, name:'Rhodian slinger', edge:{ attack:2 }, figure:'slinger' }] },
  { id:'illyrian',   name:'Illyrian Raiders',       cost:175, spriteFaction:'epirus', look:'illyrian', desc:'Coast raiders of the Adriatic.',
    units:[{ cls:'light', n:4, name:'Illyrian raider', edge:{ attack:2 } }] },
  { id:'thracian',   name:'Thracian Raiders',       cost:212, spriteFaction:'pontic', look:'dacian', desc:'Brutal mountain fighters from the Haemus.',
    units:[{ cls:'heavy', n:3, name:'Rhomphaia man', edge:{ attack:3 } }, { cls:'arc', n:1, name:'Thracian archer', edge:{ attack:3 } }] },
  { id:'dacian',     name:'Dacian Falxmen',         cost:215, spriteFaction:'neutral', look:'dacian', desc:'Two-handed falxes that cut through shields.',
    units:[{ cls:'heavy', n:4, name:'Falxman', edge:{ attack:4, defence:-2 } }] },
  { id:'bithynian',  name:'Bithynian Peltasts',     cost:170, spriteFaction:'bithynia', look:'bithynia', desc:'Thracian-born skirmishers of the Bosporus shore.',
    units:[{ cls:'light', n:4, name:'Bithynian peltast' }] },
  // Asia
  { id:'galatian',   name:'Galatian Mercenaries',   cost:205, spriteFaction:'galatia', look:'galatia', desc:'Celtic migrants who hire out to every king in Asia.',
    units:[{ cls:'heavy', n:5, name:'Galatian warrior' }] },
  { id:'pontic_aux', name:'Colchian Spears',        cost:218, spriteFaction:'pontic', look:'pontic', desc:'Black Sea coast — iron discipline.',
    units:[{ cls:'heavy', n:4, name:'Colchian spearman', edge:{ defence:2 } }, { cls:'arc', n:1, name:'Colchian archer', edge:{ defence:2 } }] },
  // (horse archers are Parthia's archer line, which rides; the Scythians ride in the steppe kit)
  { id:'scythian',   name:'Scythian Horse Archers', cost:320, spriteFaction:'parthia', look:'steppe', desc:'Steppe riders — arrows without end.',
    units:[{ cls:'arc', n:3, name:'Scythian horse archer', figure:'steppe_horse_archer' }] },
  { id:'syrian',     name:'Syrian Horse Archers',   cost:300, spriteFaction:'parthia', look:'eastern', desc:'Masters of the hit-and-run.',
    units:[{ cls:'arc', n:4, name:'Syrian horse archer', figure:'horse_archer' }] },
  { id:'parthian_aux', name:'Mesopotamian Scouts',  cost:255, spriteFaction:'seleucid', look:'eastern', desc:'Desert-hardened riders and bowmen.',
    units:[{ cls:'light', n:2, name:'Mesopotamian scout' }, { cls:'cav', n:1, name:'Mesopotamian rider' }, { cls:'arc', n:2, name:'Mesopotamian bowman' }] },
  { id:'arab',       name:'Arab Camel Riders',      cost:230, spriteFaction:'seleucid', look:'arab', desc:'Desert riders whose camels unsettle horses.',
    units:[{ cls:'cav', n:3, name:'Camel rider', edge:{ defence:2 }, figure:'camel' }] },
  // (Parthia's cavalry is the line drawn as cataphracts; Armenia's colours)
  { id:'armenian',   name:'Armenian Cataphracts',   cost:260, spriteFaction:'parthia', look:'armenia', desc:'Horse and rider armoured from head to hoof.',
    units:[{ cls:'cav', n:2, name:'Cataphract', edge:{ armour:10 }, figure:'cataphract' }] },
  { id:'cappadocian', name:'Cappadocian Horse',     cost:215, spriteFaction:'cappadocia', look:'eastern', desc:'Horsemen of the high plateau.',
    units:[{ cls:'cav', n:3, name:'Cappadocian rider' }] },
  // Egypt and beyond
  { id:'egyptian',   name:'Nile Rivermen',          cost:225, spriteFaction:'egypt', look:'egypt', desc:'Ptolemaic veterans — mixed arms.',
    units:[{ cls:'heavy', n:3, name:'Nile footman' }, { cls:'cav', n:1, name:'Nile rider' }, { cls:'arc', n:1, name:'Nile bowman' }] },
  { id:'nubian',     name:'Nubian Bowmen',          cost:305, spriteFaction:'egypt', look:'egypt', desc:'Longbows from beyond the cataracts.',
    units:[{ cls:'arc', n:5, name:'Nubian bowman', edge:{ attack:2 } }] },
  { id:'machimoi',   name:'Machimoi',               cost:210, spriteFaction:'egypt', look:'egyptian', desc:'The native Egyptian warrior class, behind shields down to their feet.',
    units:[{ cls:'heavy', n:4, name:'Machimos', edge:{ defence:2 } }] },
];
// A band on the market rolls its experience when drawn: the chance of tier I, II, III.
const MERC_TIER_ODDS = [0.70, 0.25, 0.05];

// A minor people's own band (docs/features/Implemented/diplomacy-v3.md §10.2): the men a client sends you (Call their men), and
// its offer on your markets. Its own where the pool has one, else its culture's. MERC_POOL ids.
const PEOPLE_BANDS = {
  byCulture: { celtic: 'gallic', iberian: 'iberian', numidian: 'numidian_horse', germanic: 'germanic', greek: 'greek',
    illyrian: 'illyrian', dacian: 'dacian', eastern: 'parthian_aux', italic: 'italic',
    steppe: 'scythian', caucasian: 'pontic_aux', arab: 'arab', egyptian: 'machimoi' },
  byPeople: {
    tribe_insubres_cis: 'gaesatae', tribe_ligures: 'ligurian', tribe_nervii: 'belgae', tribe_atrebates: 'belgae',
    tribe_lusitani: 'lusitanian', tribe_bracari: 'lusitanian', tribe_astures: 'celtiberian', tribe_vettones: 'celtiberian', tribe_sedetani: 'celtiberian',
    tribe_iol_maures: 'numidian', tribe_tingitan_maures: 'numidian', tribe_volubilis_maures: 'numidian',
    tribe_odrysians: 'thracian', polis_sparta: 'arcadian', tribe_palmyrene_clans: 'arab',
  },
};

// ── §9  GENERALS (DATA) ──────────────────────────────────────────────────────
// Name pools by playable faction (used at intro and when promoting from armies).
const ROMAN_FIRST = ['Marcus','Gaius','Lucius','Publius','Quintus','Titus',
  'Gnaeus','Appius','Manius','Aulus','Servius','Spurius'];
const ROMAN_CLAN  = ['Julius','Cornelius','Valerius','Aemilius','Fabius',
  'Claudius','Sempronius','Licinius','Calpurnius','Pompeius','Cassius',
  'Junius','Terentius','Servilius','Manlius'];

/**
 * Random general names per playable campaign faction (intro selection).
 * Mix of attested or famous figures + generic plausible names for the culture.
 * A faction without a pool uses its culture's (FACTION_FLAVOUR namePool), else `default`.
 */
const GENERAL_NAME_POOLS = {
  default: {
    first: ['Aster', 'Doros', 'Brannos', 'Teutas', 'Arsakes', 'Lucan', 'Sabas', 'Indos', 'Moricas', 'Amyntor'],
    last: ['the Elder', 'the Younger', 'the Bold', 'the Wise', 'the Red', 'the Stern', 'the Swift', 'the Tall'],
  },
  rome: { first: ROMAN_FIRST, last: ROMAN_CLAN },
  carthage: {
    first: ['Hamilcar', 'Hannibal', 'Hasdrubal', 'Mago', 'Hanno', 'Bomilcar', 'Gisco', 'Adherbal', 'Maharbal', 'Carthalo', 'Phylarchus', 'Mastanabal'],
    // no Barca: the house of Barca is the story's (politics-arcs.js), its men come from it alone
    last: ['Hannonis', 'Gisgo', 'Carthalo', 'Magonis', 'Eshmuniat', 'Sidonian', 'of Tyre', 'of Utica', 'Magi', 'of Hadrumetum', 'Phoenicus', 'Melqartim']
  },
  gaul: {
    first: ['Vercingetorix', 'Brennus', 'Ambiorix', 'Dumnorix', 'Commius', 'Lucterius', 'Critognatus', 'Convictolitavis', 'Viridomarus', 'Catuvellus', 'Orgetorix', 'Segovax'],
    last: ['Arvernus', 'Biturix', 'Carnute', 'Senomanus', 'Ducarius', 'Epasnactus', 'Vertiscus', 'of the Belgae', 'of the Arverni', 'the Red', 'Venetus', 'Elder']
  },
  egypt: {
    first: ['Ptolemy', 'Magas', 'Agathocles', 'Sosibius', 'Scopas', 'Leonidas', 'Patroclus', 'Cleomenes', 'Galates', 'Menelaus', 'Theodotus', 'Pausanias'],
    last: ['Philadelphus', 'Philopator', 'Neos', 'Theos', 'Soter', 'Epigonos', 'of Cyrene', 'Memphites', 'Alexandrin', 'Lagid', 'Euerge', 'Basileus']
  },
  macedon: {
    first: ['Philip', 'Antigonus', 'Demetrius', 'Perseus', 'Lysimachus', 'Cassander', 'Philopoemen', 'Cleitus', 'Antipater', 'Seleucus', 'Craterus', 'Parmenion'],
    last: ['Poliorcetes', 'Doson', 'Gonatas', 'Megas', 'Philadelphus', 'Antipatrid', 'of Macedon', 'Son of Philip', 'Edonian', 'Peon', 'Alorus', 'Craterid']
  },
  parthia: {
    first: ['Surena', 'Orodes', 'Phraates', 'Pacorus', 'Gotarzes', 'Sinatruces', 'Artabanus', 'Vonones', 'Vologases', 'Hyastes', 'Mithridates', 'Frates'],
    last: ['Suren', 'Arsacid', 'Ashk', 'Spahbod', 'Parthicus', 'Surenas', 'Aporus', 'of Nisa', 'Arsaces', 'Drangiana', 'Margiana', 'Hycranus']
  },
  pontic: {
    first: ['Mithridates', 'Archelaus', 'Neoptolemus', 'Diophantus', 'Machares', 'Pharnaces', 'Polemon', 'Cotys', 'Metrophanes', 'Arcathius', 'Neoptios', 'Xenares'],
    last: ['Eupator', 'Dionysus', 'Ponticus', 'of Amisus', 'Philadelphus', 'Chrestus', 'Monimachus', 'the Young', 'the Sixth', 'Scythicus', 'Sword-Bearer', 'Basileus']
  },
  seleucid: {
    first: ['Seleucus', 'Antiochus', 'Achaeus', 'Apollonius', 'Patrocles', 'Hermogenes', 'Theodotus', 'Nicanor', 'Diodotus', 'Andromachus', 'Molon', 'Zeuxis'],
    last: ['Nicator', 'Soter', 'Theos', 'Hierax', 'Epiphanes', 'of Antioch', 'of Seleucia', 'Satrapes', 'Philadelphus', 'Basileus', 'Strategos', 'Nikatorid']
  },
  armenia: {
    first: ['Tigranes', 'Artavasdes', 'Zariadres', 'Artaxias', 'Mithridates', 'Radamist', 'Vonones', 'Erato', 'Sophene', 'Arshak', 'Vagharsh', 'Khosrov'],
    last: ['Orontid', 'Artaxiad', 'of Artaxata', 'of Tigranakert', 'Highland King', 'Satrap', 'Azat', 'Nakharar', 'Bagratid', 'Armenian', 'of Sophene', 'Basileus']
  },
  // the powers with no pool, and a pool per culture for the minors (docs/features/Implemented/culture-rosters.md)
  epirus: {
    first: ['Pyrrhus', 'Neoptolemus', 'Alexander', 'Helenus', 'Ptolemy', 'Aeacides', 'Alcetas', 'Arybbas', 'Milo', 'Cineas', 'Charops', 'Antinous'],
    last: ['Aeacid', 'of the Molossians', 'of the Chaonians', 'of Ambracia', 'of Dodona', 'son of Aeacides', 'of the Thesprotians', 'of Passaron', 'the Eagle'],
  },
  bithynia: {
    first: ['Zipoetes', 'Nicomedes', 'Ziaelas', 'Prusias', 'Boteiras', 'Bas', 'Menas', 'Socrates'],
    last: ['of Nicomedia', 'of the Thyni', 'son of Zipoetes', 'Epiphanes', 'Philopator', 'of the Propontis', 'of Prusa', 'of Chalcedon'],
  },
  attalid: {
    first: ['Philetairos', 'Eumenes', 'Attalus', 'Athenaeus', 'Epigenes', 'Dionysodorus', 'Andronicus'],
    last: ['of Pergamon', 'Soter', 'Philadelphus', 'son of Attalus', 'of Tieion', 'Attalid', 'of Mysia', 'of Elaia'],
  },
  galatia: {
    first: ['Deiotarus', 'Brogitarus', 'Ortiagon', 'Comboiomarus', 'Gaulotus', 'Leonnorius', 'Lutarius', 'Cassignatus', 'Epossognatus', 'Amyntas'],
    last: ['of the Tolistobogii', 'of the Tectosages', 'of the Trocmi', 'Tetrarch', 'of Ancyra', 'of Pessinus', 'of Tavium', 'of Gordion'],
  },
  cappadocia: {
    first: ['Ariarathes', 'Ariobarzanes', 'Orophernes', 'Ariamnes', 'Holophernes', 'Mithrobuzanes', 'Datames', 'Gordius', 'Sisines'],
    last: ['of Mazaca', 'Philopator', 'Eusebes', 'son of Ariarathes', 'of Comana', 'Ariarathid', 'of Tyana', 'of Melitene'],
  },
  celtic: {
    first: ['Brennus', 'Bolgius', 'Cambaules', 'Cerethrius', 'Comontorius', 'Cavarus', 'Aneroëstes', 'Concolitanus', 'Britomartus', 'Cassivellaunus', 'Caratacus', 'Diviciacus'],
    last: ['of the Boii', 'of the Insubres', 'of the Senones', 'of the Volcae', 'of the Britons', 'of the Brigantes', 'of the Belgae', 'the Red', 'of the Hills'],
  },
  germanic: {
    first: ['Ariovistus', 'Maroboduus', 'Arminius', 'Segestes', 'Inguiomerus', 'Boiorix', 'Teutobod', 'Lugius', 'Claodicus', 'Caesorix', 'Catumerus', 'Vannius'],
    last: ['of the Suebi', 'of the Chatti', 'of the Cherusci', 'of the Cimbri', 'son of Segimer', 'the Tall', 'the Fair', 'the Wolf'],
  },
  greek: {
    first: ['Aratus', 'Philopoemen', 'Cleomenes', 'Xanthippus', 'Agathocles', 'Hiero', 'Machanidas', 'Nabis', 'Lydiadas', 'Diaeus'],
    last: ['of Sparta', 'of Corinth', 'of Sicyon', 'of Athens', 'of Syracuse', 'of Massilia', 'of Megalopolis', 'of Byzantium', 'of Achaea'],
  },
  italic: {
    first: ['Gaius', 'Herius', 'Statius', 'Numerius', 'Ovius', 'Marius', 'Trebius', 'Vibius', 'Pacius'],
    last: ['Pontius', 'Egnatius', 'Papius', 'Lafrenius', 'Vettius', 'Pompaedius', 'Paccius', 'Statilius'],
  },
  iberian: {
    first: ['Indibilis', 'Mandonius', 'Istolatius', 'Indortes', 'Orissus', 'Edeco', 'Allucius', 'Thurrus', 'Retogenes', 'Megaravicus', 'Olonicus', 'Punicus'],
    last: ['of the Ilergetes', 'of the Edetani', 'of the Turdetani', 'of the Lusitani', 'of the Vettones', 'of Numantia', 'Caraunios', 'of the Mountains'],
  },
  illyrian: {
    first: ['Bardylis', 'Glaucias', 'Cleitus', 'Agron', 'Teuta', 'Scerdilaidas', 'Pleuratus', 'Gentius', 'Monunius', 'Longarus', 'Demetrius', 'Bato'],
    last: ['of the Taulantii', 'of the Ardiaei', 'of the Dardani', 'of the Delmatae', 'of the Breuci', 'of Pharos', 'of Scodra', 'son of Pleuratus'],
  },
  numidian: {
    first: ['Syphax', 'Masinissa', 'Gala', 'Gulussa', 'Micipsa', 'Jugurtha', 'Vermina', 'Bocchus', 'Naravas', 'Mazaetullus', 'Capussa'],
    last: ['of the Massylii', 'of the Masaesyli', 'son of Gala', 'of Cirta', 'of Siga', 'of the Mauri', 'of Volubilis', 'the Horseman'],
  },
  dacian: {
    first: ['Dromichaetes', 'Burebista', 'Decebalus', 'Diurpaneus', 'Zalmodegikos', 'Rhemaxos', 'Oroles', 'Rholes', 'Dapyx', 'Zyraxes', 'Seuthes', 'Cotys', 'Teres'],
    last: ['of the Getae', 'of the Dacians', 'of the Odrysae', 'of Helis', 'son of Teres', 'Tarabostes', 'of Sarmizegetusa', 'the Capped'],
  },
  steppe: {
    first: ['Ateas', 'Agaros', 'Skilurus', 'Palakus', 'Saitaphernes', 'Idanthyrsus', 'Scyles', 'Ariapeithes', 'Gatalos', 'Spadines', 'Abeacus', 'Zorsines', 'Eunones', 'Amage', 'Tirgatao'],
    last: ['of the Royal Scythians', 'of the Siraces', 'of the Aorsi', 'of the Maeotae', 'son of Skilurus', 'of Neapolis', 'of the Don', 'the Archer'],
  },
  caucasian: {
    first: ['Pharnavaz', 'Saurmag', 'Mirian', 'Pharnajom', 'Kuji', 'Artoces', 'Pharnabazus', 'Oroezes', 'Cosis'],
    last: ['of Mtskheta', 'of Armazi', 'of the Kura', 'Eristavi', 'Spaspeti', 'of Kabalaka', 'of the Albani', 'son of Pharnavaz'],
  },
  egyptian: {
    first: ['Horwennefer', 'Ankhwennefer', 'Petosiris', 'Nectanebo', 'Tachos', 'Amasis', 'Inaros', 'Amyrtaeus', 'Khababash', 'Petubastis', 'Harsiese', 'Djedhor'],
    last: ['of Thebes', 'of Memphis', 'of Sais', 'of Mendes', 'of the Marshes', 'of Hermopolis', 'of the Delta', 'son of Inaros', 'son of Petosiris'],
  },
  arab: {
    first: ['Aretas', 'Obodas', 'Malichus', 'Rabbel', 'Syllaeus', 'Zabdibelus', 'Zabdiel', 'Iamblichus', 'Sampsiceramus'],
    last: ['of the Nabataeans', 'of Petra', 'of Qedar', 'son of Aretas', 'of Hegra', 'of the Incense Road', 'of Bostra', 'of the Tents'],
  },
};

// General skill tree — replaces the old single-perk system.
// Structure: 4 paths × (T1 + T2a/T2b/T2c + T3a/T3b/T3c) = 28 nodes. `home`: the skill acts on
// his home city (homeRegionId), so the general's profile shows it.
// Each general earns 1 point per level-up (5→8 level cap = 7 picks).
// req: null = entry node; req: 'id' = requires that node in skills[].
// does: the skill in a line of the general's page (generals-ui.js): [what it changes, by how much], no figure for a
// plain phrase; also: a second line, on the skill alone; camp: it acts on the campaign, not in battle; better: the
// skill that takes its place once learned (two skills that change the same thing add up otherwise). desc is the rule.
// ability: the skill brings him an ability in Battle V3 (BATTLE_RTS.general.abilities: Fury, Hold fast, Manoeuvre,
// Last Stand — docs/features/battle-v3-stratagems.md §4), besides what it does.
const GENERAL_SKILL_TREE = [
  // ── WARRIOR † (battle offense) ──────────────────────────────────────────
  { id: 'warrior_t1',  path: 'warrior',   tier: 1, req: null,           glyph: 'ictus',
    name: 'Fierce Commander',  desc: '+15% damage on melee and charges in battle.',
    does: ['Damage dealt', '+15%'] },
  { id: 'warrior_t2a', path: 'warrior',   tier: 2, req: 'warrior_t1',   glyph: 'eques',
    name: 'Cavalry Master',    desc: '+30% cavalry charge damage.',
    does: ['Cavalry charge damage', '+30%'] },
  { id: 'warrior_t2b', path: 'warrior',   tier: 2, req: 'warrior_t1',   glyph: 'fulmen',
    name: 'Shock Assault',     desc: 'Enemy starts −15 morale.',
    does: ['Enemy starting morale', '−15'] },
  { id: 'warrior_t2c', path: 'warrior',   tier: 2, req: 'warrior_t1',   glyph: 'fractum',
    name: 'Iron Discipline',   desc: 'Routed troops keep striking for 5 seconds as they fall back.',
    does: ['Routed {cohort}s fight on for 5 s'] },
  { id: 'warrior_t3a', path: 'warrior',   tier: 3, req: 'warrior_t2a',  glyph: 'conti',
    name: 'Grand Cavalry',     desc: 'Cavalry charges shake the cohort they strike twice as hard.',
    does: ['Morale damage of charges', '+100%'] },
  { id: 'warrior_t3b', path: 'warrior',   tier: 3, req: 'warrior_t2b',  glyph: 'larva',
    name: 'Dread Warlord',     desc: '+25% more damage dealt.',
    does: ['Damage dealt', '+25%'] },
  { id: 'warrior_t3c', path: 'warrior',   tier: 3, req: 'warrior_t2c',  glyph: 'furor', ability: 'fury',
    name: 'Fury of Battle',    desc: 'Once per battle, the first cohort of the army to break rallies and holds instead.',
    does: ['First broken {cohort} rallies'] },

  // ── COMMANDER ◈ (defense & morale) ──────────────────────────────────────
  { id: 'cmdr_t1',     path: 'commander', tier: 1, req: null,           glyph: 'testudo',
    name: 'Iron Wall',         desc: '−15% damage taken from melee in battle.',
    does: ['Damage taken', '−15%'] },
  { id: 'cmdr_t2a',    path: 'commander', tier: 2, req: 'cmdr_t1',      glyph: 'adlocutio',
    name: 'Inspiring Presence',desc: '+25 starting morale for own troops, and one more Rally per battle.',
    does: ['Starting morale', '+25'], also: ['Rallies per battle', '+1'] },
  { id: 'cmdr_t2b',    path: 'commander', tier: 2, req: 'cmdr_t1',      glyph: 'columna',
    name: 'Veteran Resolve',   desc: 'Army morale cannot fall below 20 — the army never breaks all at once. In a storm, only holding the walls.',
    does: ['Army morale stays above 20'], better: 'cmdr_t3b' },
  { id: 'cmdr_t2c',    path: 'commander', tier: 2, req: 'cmdr_t1',      glyph: 'vitis',
    name: 'Disciplinarian',    desc: 'Troops recover morale 50% faster mid-battle; cohorts pulled out of the fight steady again.',
    does: ['Morale recovery', '+50%'] },
  { id: 'cmdr_t3a',    path: 'commander', tier: 3, req: 'cmdr_t2a',     glyph: 'fornix',
    name: 'Living Legend',     desc: 'Troops recover +0.5 morale every 2 seconds of fighting, even while losing.',
    does: ['Morale while fighting', '+0.5 / 2 s'] },
  { id: 'cmdr_t3b',    path: 'commander', tier: 3, req: 'cmdr_t2b',     glyph: 'incus',
    name: 'Unbreakable',       desc: 'Army morale never falls and no cohort breaks: the army fights until it is nearly gone. In a storm, only holding the walls.',
    does: ['No {cohort} ever breaks'] },
  { id: 'cmdr_t3c',    path: 'commander', tier: 3, req: 'cmdr_t2c',     glyph: 'hora', ability: 'hold',
    name: 'Battle-Hardened',   desc: 'Damage grows as the battle goes on, up to +25% after about 75 seconds.',
    does: ['Late-battle damage', 'up to +25%'] },

  // ── TACTICIAN ✦ (battlefield tactics & movement) ────────────────────────
  { id: 'tact_t1',     path: 'tactician', tier: 1, req: null,           glyph: 'via',
    name: 'Quick March',       desc: '+1 army movement per turn on the campaign map.',
    does: ['Movement', '+1'], camp: true },
  { id: 'tact_t2a',    path: 'tactician', tier: 2, req: 'tact_t1',      glyph: 'latus',
    name: 'Flanking Expert',   desc: '+25% melee damage while your foot outnumber theirs.',
    does: ['Outnumbering damage', '+25%'], better: 'tact_t3a' },
  { id: 'tact_t2b',    path: 'tactician', tier: 2, req: 'tact_t1',      glyph: 'insidiae',
    name: 'Ambush Tactics',    desc: '35% chance to ambush in forest/hill — defender loses 20 morale at battle start.',
    does: ['Ambush in forest, hills', '35%'], better: 'tact_t3b' },
  { id: 'tact_t2c',    path: 'tactician', tier: 2, req: 'tact_t1',      glyph: 'montes',
    name: 'Terrain Expert',    desc: 'Cancels terrain attack penalties and halves the morale the ground drains from his troops.',
    does: ['No terrain attack penalty'], also: ['Morale drained by terrain', '−50%'] },
  { id: 'tact_t3a',    path: 'tactician', tier: 3, req: 'tact_t2a',     glyph: 'cornua', ability: 'manoeuvre',
    name: 'Master of Flanks',  desc: '+45% melee damage while your foot outnumber theirs, and it negates their terrain defence bonus.',
    does: ['Outnumbering damage', '+45%'], also: ['Ignores their terrain bonus'] },
  { id: 'tact_t3b',    path: 'tactician', tier: 3, req: 'tact_t2b',     glyph: 'umbra',
    name: 'Phantom Army',      desc: '75% ambush chance in forest/hill — defender loses 20 morale at battle start.',
    does: ['Ambush in forest, hills', '75%'] },
  { id: 'tact_t3c',    path: 'tactician', tier: 3, req: 'tact_t2c',     glyph: 'arx',
    name: 'Mountain Lord',     desc: '+20% damage in forest/hill. Victorious pursuit kills 30% of surviving defenders.',
    does: ['Damage in forest, hills', '+20%'], also: ['Killed in pursuit there', '30%'] },

  // ── STATESMAN ⊞ (province economy & logistics) ──────────────────────────
  { id: 'state_t1',    path: 'statesman', tier: 1, req: null,           glyph: 'sacculus', home: true,
    name: 'Tax Collector',     desc: '+10 Au a turn while his home city is yours.',
    does: ['Income from {home}', '+10 Au'], camp: true },
  { id: 'state_t2a',   path: 'statesman', tier: 2, req: 'state_t1',     glyph: 'plaustrum', home: true,
    name: 'Supply Lines',      desc: "+1 infantry a turn to his home city's garrison (up to its cap).",
    does: ['Garrison of {home}', '+1 a turn'], camp: true, better: 'state_t3a' },
  { id: 'state_t2b',   path: 'statesman', tier: 2, req: 'state_t1',     glyph: 'modius',
    name: 'Quartermaster',     desc: '−20% army upkeep for the linked army.',
    does: ['Army upkeep', '−20%'], camp: true, better: 'state_t3b' },
  { id: 'state_t2c',   path: 'statesman', tier: 2, req: 'state_t1',     glyph: 'plebs', home: true,
    name: 'Popular Rule',      desc: '−5 unrest a turn across the realm, while his home city is yours.',
    does: ['Unrest', '−5 a turn'], camp: true, better: 'state_t3c' },
  { id: 'state_t3a',   path: 'statesman', tier: 3, req: 'state_t2a',    glyph: 'clavis', home: true, ability: 'stand',
    name: 'Fortress Commander',desc: "+3 infantry a turn to his home city's garrison. Besiegers get no siege bonus against him.",
    does: ['Garrison of {home}', '+3 a turn'], also: ['Besiegers get no bonus'], camp: true },
  { id: 'state_t3b',   path: 'statesman', tier: 3, req: 'state_t2b',    glyph: 'cornucopia',
    name: 'Lord Provisioner',  desc: '−40% army upkeep for the linked army.',
    does: ['Army upkeep', '−40%'], camp: true },
  { id: 'state_t3c',   path: 'statesman', tier: 3, req: 'state_t2c',    glyph: 'spica', home: true,
    name: "People's Champion", desc: '−15 unrest a turn across the realm, while his home city is yours.',
    does: ['Unrest', '−15 a turn'], camp: true },
];
window.GENERAL_SKILL_TREE = GENERAL_SKILL_TREE;
// The abilities four of those skills bring in Battle V3 (`ability`; docs/features/battle-v3-stratagems.md §1, §4): each
// its name, its mark (the skill tree's badge, the battle's tile), its time in battle (s), what it does to his units
// near him. Its numbers and its look in battle: BATTLE_RTS.general.abilities.
const GENERAL_ABILITIES = {
  fury:      { name: 'Fury',       mark: 'gladius', secs: 15, does: 'strike harder' },
  hold:      { name: 'Hold fast',  mark: 'scutum',  secs: 15, does: 'take less harm' },
  manoeuvre: { name: 'Manoeuvre',  mark: 'ventus',  secs: 20, does: 'move faster and turn to meet a flank' },
  stand:     { name: 'Last Stand', mark: 'signum',  secs: 15, does: 'can’t break' },
};
window.GENERAL_ABILITIES = GENERAL_ABILITIES;
// The ability an AI general's skills make for first (generals.js _aiPickSkill; docs/features/battle-v3-ai.md §8, C3): by
// his character (GENERAL_CHARACTERS), the horse peoples'
// cultures (unless Cautious) Manoeuvre. He takes the skills on the way to it first, then picks as before.
const AI_GENERAL_ABILITY = { bold: 'fury', steady: 'hold', cautious: 'stand', cunning: 'manoeuvre', horse: 'manoeuvre',
  horseCultures: ['eastern', 'numidian', 'steppe', 'arab'] };
window.AI_GENERAL_ABILITY = AI_GENERAL_ABILITY;

// Each enemy general's character: how he judges a battle (docs/features/battle-ai-brain.md §18, §22), drawn from the man
// himself by his people's odds (generals.js generalCharacter). Yours have none: in battle you are the general.
const GENERAL_CHARACTERS = {
  steady:   { name: 'Steady',  mark: 'columna',  does: 'Weighs gain and risk alike' },
  bold:     { name: 'Bold',    mark: 'gladii',   does: 'Takes risks for a quick win' },
  cautious: { name: 'Careful', mark: 'testudo',  does: 'Strikes when he is sure' },
  cunning:  { name: 'Cunning', mark: 'insidiae', does: 'Sets baits and learns how you fight' },
};
window.GENERAL_CHARACTERS = GENERAL_CHARACTERS;
// In a hundred men of a people (its own entry first, then its culture's, then default): steady, bold, cautious, cunning.
const GENERAL_CHARACTER_ODDS = {
  default:   [40, 20, 25, 15],
  rome:      [50, 20, 20, 10],
  carthage:  [25, 15, 20, 40],
  gaul:      [15, 60, 10, 15],
  macedon:   [35, 35, 15, 15],
  epirus:    [30, 35, 20, 15],
  egypt:     [30, 10, 45, 15],
  seleucid:  [40, 20, 25, 15],
  pontic:    [25, 30, 15, 30],
  parthia:   [25, 20, 15, 40],
  armenia:   [30, 15, 40, 15],
  italic:    [45, 25, 20, 10],
  greek:     [35, 15, 35, 15],
  punic:     [25, 15, 20, 40],
  celtic:    [20, 55, 10, 15],
  germanic:  [20, 55, 10, 15],
  illyrian:  [20, 45, 10, 25],
  dacian:    [25, 40, 15, 20],
  iberian:   [20, 30, 15, 35],
  numidian:  [20, 25, 15, 40],
  eastern:   [30, 20, 20, 30],
  steppe:    [15, 35, 10, 40],
  arab:      [20, 25, 20, 35],
  caucasian: [35, 15, 35, 15],
  egyptian:  [40, 20, 20, 20],
};
window.GENERAL_CHARACTER_ODDS = GENERAL_CHARACTER_ODDS;

// ── §9b  NAVAL SKILL TREE (admirals — command:'sea') ─────────────────────────
// Full 28-node mirror of GENERAL_SKILL_TREE (4 paths × T1→T2a/b/c→T3a/b/c). Node
// ids map onto the same battle-mod hooks getAdmiralBattleMods produces. See
// docs/features/Implemented/naval-parity.md §1a.
const NAVAL_SKILL_TREE = [
  // ── NAVARCH ⚔ (ram & boarding offence) — mirrors Warrior ──────────────────
  { id: 'nav_t1',   path: 'navarch',      tier: 1, req: null,        glyph: 'rostrum',
    name: 'Ramming Speed',      desc: '+15% damage dealt by rams and arrows.',
    does: ['Damage dealt', '+15%'] },
  { id: 'nav_t2a',  path: 'navarch',      tier: 2, req: 'nav_t1',    glyph: 'corvus',
    name: 'Boarding Master',    desc: '+30% boarding strength from embarked marines.',
    does: ['Boarding strength', '+30%'] },
  { id: 'nav_t2b',  path: 'navarch',      tier: 2, req: 'nav_t1',    glyph: 'ophthalmos',
    name: 'Prow Terror',        desc: 'Enemy fleet starts −15 morale.',
    does: ['Enemy starting morale', '−15'] },
  { id: 'nav_t2c',  path: 'navarch',      tier: 2, req: 'nav_t1',    glyph: 'mergens',
    name: 'Fight to the Waterline', desc: 'Ships keep dealing damage while foundering.',
    does: ['Sinking ships fight on'] },
  { id: 'nav_t3a',  path: 'navarch',      tier: 3, req: 'nav_t2a',   glyph: 'naufragium',
    name: 'Sink on Impact',     desc: 'A ram on a crippled hull can sink it outright.',
    does: ['Rams can sink crippled ships'] },
  { id: 'nav_t3b',  path: 'navarch',      tier: 3, req: 'nav_t2b',   glyph: 'ketos',
    name: 'Dread Navarch',      desc: '+25% damage dealt.',
    does: ['Damage dealt', '+25%'] },
  { id: 'nav_t3c',  path: 'navarch',      tier: 3, req: 'nav_t2c',   glyph: 'signum',
    name: 'No Surrender',       desc: 'The fleet wavers only below 20 morale, not 40 (as Veteran Oarsmen).',
    does: ['Fleet holds until 20 morale'] },

  // ── HELMSMAN ⎈ (hull resilience & crew morale) — mirrors Commander ────────
  { id: 'helm_t1',  path: 'helmsman',     tier: 1, req: null,        glyph: 'carina',
    name: 'Reinforced Hull',    desc: '−15% hull damage taken.',
    does: ['Hull damage taken', '−15%'] },
  { id: 'helm_t2a', path: 'helmsman',     tier: 2, req: 'helm_t1',   glyph: 'remi',
    name: 'Steady Crews',       desc: '+25 starting fleet morale.',
    does: ['Starting morale', '+25'] },
  { id: 'helm_t2b', path: 'helmsman',     tier: 2, req: 'helm_t1',   glyph: 'remex',
    name: 'Veteran Oarsmen',    desc: 'The fleet wavers only below 20 morale, not 40.',
    does: ['Fleet holds until 20 morale'], better: 'helm_t3b' },
  { id: 'helm_t2c', path: 'helmsman',     tier: 2, req: 'helm_t1',   glyph: 'situla',
    name: 'Damage Control',     desc: '+1 fleet morale every second of the fight.',
    does: ['Morale a second', '+1'] },
  { id: 'helm_t3a', path: 'helmsman',     tier: 3, req: 'helm_t2a',  glyph: 'tympanum',
    name: 'Iron Discipline',    desc: '+2 fleet morale every second of the fight.',
    does: ['Morale a second', '+2'] },
  { id: 'helm_t3b', path: 'helmsman',     tier: 3, req: 'helm_t2b',  glyph: 'ancora',
    name: 'Unsinkable Will',    desc: 'The fleet never breaks; a ship may still flee.',
    does: ['The fleet never breaks'] },
  { id: 'helm_t3c', path: 'helmsman',     tier: 3, req: 'helm_t2c',  glyph: 'fluctus',
    name: 'Sea-Hardened',       desc: '+1.5% damage dealt every second of the fight, up to +30%.',
    does: ['Late-battle damage', 'up to +30%'] },

  // ── PILOT ✦ (manoeuvre, formation, wind, ambush) — mirrors Tactician ──────
  { id: 'pilot_t1',  path: 'pilot',       tier: 1, req: null,        glyph: 'velum',
    name: 'Swift Oars',         desc: '+1 fleet movement per turn on the campaign map.',
    does: ['Movement', '+1'], camp: true },
  { id: 'pilot_t2a', path: 'pilot',       tier: 2, req: 'pilot_t1',  glyph: 'tau',
    name: 'Crossing the T',     desc: '+25% damage while more of your ships fight than of theirs.',
    does: ['Outnumbering damage', '+25%'] },
  { id: 'pilot_t2b', path: 'pilot',       tier: 2, req: 'pilot_t1',  glyph: 'promunturium',
    name: 'Headland Ambush',    desc: 'On a coast or in a strait, the enemy fleet starts −12 morale.',
    does: ['Enemy morale near coasts', '−12'], better: 'pilot_t3b' },
  { id: 'pilot_t2c', path: 'pilot',       tier: 2, req: 'pilot_t1',  glyph: 'nubes',
    name: 'Weather Eye',        desc: 'Sea terrain never weakens your rams or arrows, and a wind in your face never slows you.',
    does: ['Ignores sea and wind penalties'] },
  { id: 'pilot_t3a', path: 'pilot',       tier: 3, req: 'pilot_t2a', glyph: 'orbis',
    name: 'Encirclement',       desc: '+45% damage ramming a side or stern; terrain and wind never weaken you, as with Weather Eye.',
    does: ['Ramming side or stern', '+45%'], also: ['Ignores sea and wind penalties'] },
  { id: 'pilot_t3b', path: 'pilot',       tier: 3, req: 'pilot_t2b', glyph: 'umbra-navis',
    name: 'Ghost Fleet',        desc: 'On a coast or in a strait, the enemy fleet starts −20 morale.',
    does: ['Enemy morale near coasts', '−20'] },
  { id: 'pilot_t3c', path: 'pilot',       tier: 3, req: 'pilot_t2c', glyph: 'fretum',
    name: 'Master of the Strait', desc: '+20% damage in coastal; pursuit sinks more fleeing ships.',
    does: ['Damage near coasts', '+20%'], also: ['Fleeing ships sunk', '30%'] },

  // ── QUARTERMASTER ⊞ (logistics, upkeep, port economy) — mirrors Statesman ─
  { id: 'quar_t1',  path: 'quartermaster', tier: 1, req: null,        glyph: 'portorium',
    name: 'Harbour Dues',       desc: '+10 Au a turn while his fleet lies beside a harbour of yours.',
    does: ['Income beside a harbour', '+10 Au'], camp: true },
  { id: 'quar_t2a', path: 'quartermaster', tier: 2, req: 'quar_t1',   glyph: 'costae', home: true,
    name: 'Shipwrights',        desc: '+1 warship buildable per turn at the linked harbour.',
    does: ['Ship limit at {home}', '+1 a turn'], camp: true },
  { id: 'quar_t2b', path: 'quartermaster', tier: 2, req: 'quar_t1',   glyph: 'tabula',
    name: 'Ship’s Purser',      desc: '−20% fleet upkeep.',
    does: ['Fleet upkeep', '−20%'], camp: true, better: 'quar_t3b' },
  { id: 'quar_t2c', path: 'quartermaster', tier: 2, req: 'quar_t1',   glyph: 'specula', home: true,
    name: 'Coastal Patrols',    desc: '−5 unrest a turn across the realm, while his home port is yours.',
    does: ['Unrest', '−5 a turn'], camp: true, better: 'quar_t3c' },
  { id: 'quar_t3a', path: 'quartermaster', tier: 3, req: 'quar_t2a',  glyph: 'navalia', home: true,
    name: 'Naval Arsenal',      desc: '+1 build/turn; the port resists blockade.',
    does: ['Ship limit at {home}', '+1 a turn'], also: ['Port resists blockade'], camp: true },
  { id: 'quar_t3b', path: 'quartermaster', tier: 3, req: 'quar_t2b',  glyph: 'diadema',
    name: 'Lord of the Fleet',  desc: '−40% fleet upkeep.',
    does: ['Fleet upkeep', '−40%'], camp: true },
  { id: 'quar_t3c', path: 'quartermaster', tier: 3, req: 'quar_t2c',  glyph: 'cothon', home: true,
    name: 'Harbour Master',     desc: '−15 unrest a turn across the realm, while his home port is yours.',
    does: ['Unrest', '−15 a turn'], camp: true },
];
window.NAVAL_SKILL_TREE = NAVAL_SKILL_TREE;

// The paths of each tree, in the order the general's profile draws them (generals-ui.js): a name and
// a glyph for the column's head.
const GENERAL_SKILL_PATHS = {
  land: [{ key: 'warrior', label: 'Warrior', glyph: 'miles' }, { key: 'commander', label: 'Commander', glyph: 'aquila' },
         { key: 'tactician', label: 'Tactician', glyph: 'circinus' }, { key: 'statesman', label: 'Statesman', glyph: 'sella' }],
  sea:  [{ key: 'navarch', label: 'Navarch', glyph: 'tridens' }, { key: 'helmsman', label: 'Helmsman', glyph: 'gubernaculum' },
         { key: 'pilot', label: 'Pilot', glyph: 'stella' }, { key: 'quartermaster', label: 'Quartermaster', glyph: 'amphora' }],
};
window.GENERAL_SKILL_PATHS = GENERAL_SKILL_PATHS;

// Lookup helpers
window.getGeneralSkillById = function(id) { return GENERAL_SKILL_TREE.find(s => s.id === id) || null; };

// Level cap raised to 8 (7 picks). XP thresholds are cumulative.
const GENERAL_XP_TABLE = [0, 1, 2, 4, 7, 11, 16, 22];

// A general's age as he enters service, [youngest, oldest], by how he comes (generals.js, generalEntryAge;
// docs/features/generals-and-late-game.md §3). `old`: a man an old save brings, by his level (+3 a level).
const GENERAL_ENTRY_AGES = {
  appointed: [28, 45], son: [20, 26], event: [30, 45], ai: [28, 50], old: [28, 34],
};
// The chance a general dies of his years in a year, by age: [age, chance], straight between the points, the last
// from there on (generals.js ageDeathChance, which takes a season's share; generals-and-late-game.md §4).
const GENERAL_AGE_DEATH = [[45, 0.02], [50, 0.04], [55, 0.06], [60, 0.10], [65, 0.15], [70, 0.22], [75, 0.35]];
// The famous: always themselves, whoever leads their people.
const NAMED_GENERAL_CHARACTERS = {
  'Hannibal Barca': 'cunning', 'Hasdrubal Barca': 'steady', 'Mago Barca': 'bold', 'Publius Cornelius Scipio': 'cunning',
  'Quintus Fabius Maximus': 'cautious', 'Gaius Julius Caesar': 'bold', 'Marcus Antonius': 'bold', 'Publius Ventidius': 'cunning',
  'Gaius Trebonius': 'steady', 'Pyrrhus': 'bold', 'Antiochus': 'steady', 'Magas': 'cautious', 'Lutarius': 'bold', 'Ariaramnes': 'cautious',
  'Surena': 'cunning', 'Vercingetorix': 'bold', 'Viriathus': 'cunning', 'Boiorix': 'bold', 'Ariovistus': 'bold', 'Aretas': 'cautious',
  'Judas the Hammer': 'cunning', 'Baraz of the Alans': 'bold',
};
window.NAMED_GENERAL_CHARACTERS = NAMED_GENERAL_CHARACTERS;
// The men missions name come at their own age (missions-data.js, missions-engine.js's dynasty heirs).
const NAMED_GENERAL_AGES = {
  'Gaius Julius Caesar': 40, 'Hannibal Barca': 26, 'Publius Cornelius Scipio': 25, 'Lucius Cornelius Scipio': 27,
  'Ptolemy': 20, 'Pharnaces': 22, 'Hasdrubal Barca': 24, 'Mago Barca': 22, 'Vercingetorix': 22, 'Demetrius': 22, 'Octavianus': 19,
  'Ariobarzanes': 38,
};

// ── §16  NAVAL — warships + naval combat constants (naval-combat.md) ──────────
// Warships are a dedicated SEA-ONLY unit family kept in `army.ships[]` — NOT in
// `army.units[]` — so none of the four-land-class machinery (comp derivation,
// land-battle spawn, tray, upkeep at armies.js:180/1255) needs to learn a fifth
// class. Recruited only at cities with a Harbor (BUILDING_CATALOG.harbor, maxLevel
// 3); ship tier is gated by the Harbor level (lvl 1 → Bireme, 2 → Trireme, 3 → Quinquereme).
// Land troops may EMBARK (army.units[] carried while the army sits on a sea zone)
// but fight weakly as marines per NAVAL_CONSTANTS.embark* multipliers.
const NAVAL_CONSTANTS = {
  embarkAttackMult:   0.45,   // embarked land units hit at 45% of their land attack
  embarkMoraleMult:   0.80,   // shakier away from solid ground
  warshipUpkeepMult:  1.0,    // applied to ship.upkeep when charging fleet upkeep
  dockedUpkeepMult:   0.3,    // …and this share of it for a ship docked (laid up) in a harbour
  marineGold:         1,      // a marine taken on at one of your harbours (naval-v2.md §18)
  prizeCrew:          0.15,   // a ship taken by boarding sails on with this share of its marines
  // Coastal assault: capturing a coastal city from the sea requires surviving
  // embarked land units (warships alone can blockade / clear sea, never capture).
  assaultRequiresLand: true,
  // Sea terrains — the battlefield, applied equally to both fleets. ramMult scales
  // assault/ram damage and volleyMult scales missile fire. (A speedMult was
  // declared here until 2026-08-29 documenting a closing-speed effect that
  // battle-naval.js never read; removed rather than left as a false claim.)
  // `render` maps to the sea scene's art (its shoals are only drawn: naval-v2.md §20).
  defaultSeaTerrain: 'deep',
  seaTerrain: {
    deep:    { label: 'Deep Sea',    ramMult: 1.10, volleyMult: 1.00, render: 'open',  desc: 'Ramming +10%' },
    coastal: { label: 'Coastal Sea', ramMult: 0.92, volleyMult: 1.10, render: 'coast', desc: 'Missile +10%, ramming −8%' },
    strait:  { label: 'Strait',      ramMult: 1.00, volleyMult: 0.88, render: 'strait', desc: 'Missile −12%' },
  },
  // Ship veterancy (P2c) — battle XP promotes a ship through 3 ranks
  // (Green → Veteran → Elite), SEPARATE from its build tier (Quadrireme/Bireme/
  // Trireme). Each rank scales hull/ram/volley. Mirrors troop veterancy: surviving
  // ships gain XP after a battle; two thresholds set the rank.
  veterancy: {
    xpToRank2: 60, xpToRank3: 200, xpCap: 240,
    xpWin: 40, xpLoss: 16,
    mult:  [1.00, 1.15, 1.30],     // hull/ram/volley multiplier by rank (index = rank − 1)
    names: ['Green', 'Veteran', 'Elite'],
    pips:  ['', '★', '★★'],          // shown on the ship card at rank 2 / 3
  },
};
// Campaign per-zone terrain tags (WATER_SHAPES zone id → seaTerrain key). Unlisted
// zones default to `defaultSeaTerrain` (deep). Ids/names live in assets/water-names-v2.js.
const WATER_ZONE_TERRAIN = {
  // Narrows / channels → Strait
  sea_sicily: 'strait',
  sea_alboran: 'strait',      // the Strait of Gibraltar
  sea_channel: 'strait',
  // Enclosed basins, gulfs, island seas → Coastal Sea
  sea_aegean: 'coastal',
  sea_levantine: 'coastal',
  sea_egyptian: 'coastal',
  sea_libyan: 'coastal',
  sea_cretan: 'coastal',
  sea_syrtis: 'coastal',
  sea_biscay: 'coastal',
  sea_ligurian: 'coastal',
  sea_adriatic: 'coastal',
  sea_propontis: 'coastal',
  sea_black: 'coastal',
  sea_lion: 'coastal',
  sea_african: 'coastal',
  sea_tyrrhenian: 'coastal',
  sea_irish: 'coastal',
  // campaign map v3: the Danish straits, the North Sea's shallows, the Baltic, the Sea of Azov
  sea_skagerrak: 'strait',
  sea_kattegat: 'coastal',
  sea_bight: 'coastal',
  sea_southern: 'coastal',
  sea_baltic_w: 'coastal',
  sea_baltic_e: 'coastal',
  sea_azov: 'coastal',
  // Everything else (Atlantic, Western Ocean, North Sea, Jutland Sea, Ionian, Balearic, Sardinian) → Deep Sea (default)
};
window.WATER_ZONE_TERRAIN = WATER_ZONE_TERRAIN;

// Warships come in 3 TIERS (hull classes) × 2 TYPES (battlefield role), mirroring
// the land troop trees. Tier is gated by Harbor level (lvl 1→Bireme,
// 2→Trireme, 3→Quinquereme — two, three, five files of oars). Types:
//   assault — front line; rams + boards. High ram, heavy hull, more marines.
//   missile — second line; stands off and looses volleys. High volley, light hull.
const NAVAL_TIER_NAMES = { 1: 'Bireme', 2: 'Trireme', 3: 'Quinquereme' };
const NAVAL_TYPE_LABEL = { assault: 'Assault', missile: 'Missile' };

//   hull = ship HP · ram = ram/melee · volley = ranged · hullArmour = resist (0–95)
//   morale = crew morale · marineSlots = land stacks carried · cost/upkeep gold
const WARSHIP_STATS = {
  assault: [
    { tier: 1, hull: 130, ram: 34, volley: 4, hullArmour: 22, morale: 58, marines: 40, marineSlots: 6, cost: 120, upkeep: 11 },
    { tier: 2, hull: 165, ram: 42, volley: 5, hullArmour: 28, morale: 62, marines: 55, marineSlots: 8, cost: 190, upkeep: 16 },
    { tier: 3, hull: 205, ram: 52, volley: 6, hullArmour: 34, morale: 68, marines: 70, marineSlots: 10, cost: 270, upkeep: 22 },
  ],
  missile: [
    { tier: 1, hull: 110, ram: 10, volley: 26, hullArmour: 18, morale: 54, marines: 20, marineSlots: 4, cost: 130, upkeep: 12 },
    { tier: 2, hull: 140, ram: 12, volley: 34, hullArmour: 22, morale: 58, marines: 30, marineSlots: 6, cost: 200, upkeep: 17 },
    { tier: 3, hull: 175, ram: 14, volley: 44, hullArmour: 26, morale: 64, marines: 40, marineSlots: 8, cost: 280, upkeep: 23 },
  ],
};

// Each people's ships (naval-v2.md §5, §21): multipliers on WARSHIP_STATS (hull, ram, volley, marines; nerve on morale) and
// on the sim's speed and turn, armour added to hullArmour, and their traits. A ship's people is its builder's, so a prize keeps
// them. Cost and upkeep are the same for every people.
//   helm         the chance a bow-on ram swerves into the side
//   board        its squadrons start on Board, and its AI boards sooner; its marines fight × board
//   deck         its ram ships shoot × deck (high decks, archers aboard)
//   range        its ships stand off and shoot further
//   shootFleeing it keeps shooting while it flees
//   highSides    boarders on it fight at highSides
//   sail         no oars: its speed is the wind's (sail: { calm, k }), no ramming speed, rowers never tire
//   plan         how its AI opens: press · envelop (the wings swing wide) · standoff (the rams wait for them under the Bows)
const NAVAL_NAVIES = {
  rome:     { speed: 0.9, turn: 0.85, hull: 0.97, ram: 0.86, volley: 0.92, marines: 1, nerve: 1, armour: 0, helm: 0.08, board: 1, plan: 'press' },
  carthage: { speed: 1.14, turn: 1.25, hull: 0.96, ram: 1.04, volley: 0.95, marines: 0.96, nerve: 1.02, armour: 0, helm: 0.25, plan: 'envelop' },
  macedon:  { speed: 0.86, turn: 0.78, hull: 1.04, ram: 0.94, volley: 1.05, marines: 1.02, nerve: 1, armour: 2, helm: 0.12, plan: 'press' },
  egypt:    { speed: 0.86, turn: 0.78, hull: 1.06, ram: 0.86, volley: 1.32, marines: 0.94, nerve: 0.98, armour: 2, helm: 0.12, range: 1.22, plan: 'standoff' },
  pontic:   { speed: 1.18, turn: 1.32, hull: 0.94, ram: 1.02, volley: 0.98, marines: 1, nerve: 0.98, armour: 0, helm: 0.25, plan: 'envelop' },
  parthia:  { speed: 0.96, turn: 0.92, hull: 1, ram: 0.85, volley: 1.25, deck: 2.8, marines: 0.94, nerve: 0.98, armour: 0, helm: 0.1, range: 1.14, shootFleeing: true, plan: 'standoff' },
  gaul:     { speed: 0.98, turn: 0.64, hull: 1.55, ram: 0.8, volley: 0.8, deck: 2.2, marines: 1.02, nerve: 1.02, armour: 10, helm: 0.04, sail: { calm: 0.5, k: 1.2 }, highSides: 0.85, plan: 'press' },
};
// What a people's ships do differently, as the ship's panel and the sandbox show it (II.navies.traits): {…} is filled from its row.
const NAVAL_TRAIT_INFO = {
  board:        { name: 'Boards first',   glyph: 'corvus',       tip: 'Its ram ships go into battle on Board: they come alongside and grapple rather than ram.' },
  sail:         { name: 'Sails',          glyph: 'velum',        tip: 'No oars: it goes as the wind takes it, best with the wind behind and slowly into it, with no ramming speed. Its crews never tire.' },
  swift:        { name: 'Swift',          glyph: 'remi',         tip: 'Rows {speed} faster and turns {turn} tighter.' },
  heavy:        { name: 'Heavy',          glyph: 'remex',        tip: 'Rows {speed} slower and turns {turn} wider.' },
  helm:         { name: 'Sharp helms',    glyph: 'gubernaculum', tip: 'A ram that meets a bow swerves into the side {helm} of the time.' },
  range:        { name: 'Long range',     glyph: 'oculus',       tip: 'Shoots {range} further; its missile ships stand further off.' },
  deck:         { name: 'Fighting decks', glyph: 'turris',       tip: 'Its ram ships shoot {deck} times as hard as a galley\'s.' },
  shootFleeing: { name: 'Parthian shot',  glyph: 'sagittarii',   tip: 'Keeps shooting as it flees.' },
  highSides:    { name: 'High sides',     glyph: 'scutum',       tip: 'Boarders climbing its sides fight at {highSides} of their strength.' },
};
// Hired squadrons (naval-v2.md §23): the sea's market, as MERC_POOL is the land's. ships: [type, tier, n]; base: whose ships
// they are (their numbers and hull, NAVAL_NAVIES, in the hirer's colours); edge: on those, ×hull ram volley marines speed range,
// and helm a swerve chance of its own; cost: the one-off price. Hired at a harbour of the player's, beside the fleet; no upkeep,
// never mended or re-manned, no XP after the veterancy they come with (MERC_TIER_ODDS); they desert first when the treasury runs dry.
const NAVAL_SQUADRONS = [
  { id: 'rhodian',    name: 'Rhodian Squadron',       ships: [['assault', 2, 2]], base: 'macedon',  edge: { helm: 0.35, speed: 1.1 }, cost: 490,
    desc: 'The best seamen of the age, who broke lines rather than rammed them.' },
  { id: 'cretan',     name: 'Cretan Archers',         ships: [['missile', 1, 2]], base: 'macedon',  edge: { volley: 1.2 }, cost: 340,
    desc: 'Island bowmen who hire out their ships with their bows.' },
  { id: 'lembi',      name: 'Illyrian Lembi',         ships: [['assault', 1, 3]], base: 'pontic',   edge: { marines: 1.15 }, cost: 470,
    desc: 'Light, fast boats of the Adriatic, crowded with boarders.' },
  { id: 'cilician',   name: 'Cilician Pirates',       ships: [['assault', 1, 3]], base: 'carthage', edge: { speed: 1.1, marines: 1.1 }, cost: 480,
    desc: 'Corsairs of the rough coast, who sell their oars to any war.' },
  { id: 'phoenician', name: 'Phoenician Squadron',    ships: [['assault', 2, 2]], base: 'carthage', edge: { ram: 1.1 }, cost: 490,
    desc: 'The rowers of Tyre and Sidon, who taught Carthage to ram.' },
  { id: 'massaliot',  name: 'Massaliot Squadron',     ships: [['missile', 2, 2]], base: 'macedon',  edge: { range: 1.1 }, cost: 520,
    desc: 'The Greek city of the west, friend to whoever pays its harbour dues.' },
  { id: 'syracusan',  name: 'Syracusan Quinqueremes', ships: [['assault', 3, 2]], base: 'macedon',  edge: { hull: 1.1 }, cost: 700,
    desc: 'The great ships of Hieron\'s yards, with their crews.' },
  { id: 'veneti',     name: 'Veneti Oak-Ships',       ships: [['assault', 2, 2]], base: 'gaul',     edge: {}, cost: 490,
    desc: 'Oak ships of the Atlantic coast, under sail.' },
];
// The sea's market: squadrons offered a turn, one hired a fleet a turn.
const NAVAL_SQUADRON_MARKET = { offers: 3, perFleet: 1 };
// Who sails whose ships: the seven peoples their own; anyone else the people whose hulls they build, by faction, then culture.
const NAVAL_NAVY_OF = {
  factions: { armenia: 'parthia' },
  cultures: {
    italic: 'rome', iberian: 'rome', germanic: 'rome', illyrian: 'rome', dacian: 'rome',
    punic: 'carthage', numidian: 'carthage', eastern: 'carthage', greek: 'macedon', celtic: 'gaul',
    egyptian: 'egypt',
    steppe: 'macedon',   // no fleets of their own: the Greek cities' ships in their harbours
  },
  fallback: 'rome',
};

// The sea battle's rules (battle-sea-sim.js under data-battle-sea.js, docs/features/naval-v3.md; first naval-v2.md §12–16): one sea whatever the window, in units
// where a keel is 140, a fleet standing in its middle with water beyond each end of its line.
const NAVAL_SIM = {
  tick: 1 / 20,
  field: { w: 2700, h: 1700, open: [90, 1610] },
  keelHalf: 70, beam: 16,
  lineX: 880, rankBack: 190, rearMost: 90, shipGap: 128, wingGap: 150, rank: 4,   // where a fleet stands and how it's spaced: a rank behind a rank, and no further back than rearMost
  speed: { assault: 46, missile: 42, tierLoss: 0.05 },
  omenVolleys: { n: 3, k: 1.6 },               // the sea-god's blessing (an omen's extraVolley): each missile ship's first `n` volleys × k
  turn: { base: 62, perTier: 7 },             // a ship, degrees a second
  wheel: { base: 24, perShip: 1.5 },          // a squadron, degrees a second
  hit: { bow: 0.42, side: 1.9, stern: 1.25 }, // what each part of a hull is worth to a ram
  pace: 0.6,                                  // how long a fight lasts, apart from what it costs: every blow, volley and boarding does this share of its harm
  day: { base: 0.78, spread: 0.44 },          // each squadron's day: its rams, for the battle
  sprint: 1.7, sprintFrom: 340,               // ramming speed, and how far out an attack takes it up
  ramRun: { time: 3, cost: 0.35, min: 0.35 }, // the Ram order in a fight: how long the lunge lasts, what it costs the rowers, the least it needs
  pull: 3.2,                                  // Hold in a fight: how long the line backs away
  bowsFrom: 270,                              // how far the Bows stand from what they shoot at
  bowsWeight: 0.25, waverAt: 40, slide: 6,    // morale: what a Bows ship counts for against a ram ship; below waverAt a fleet wavers, its bar sliding this much a second
  maxT: 180, resolveT: 9,
  standoff: { near: 450, t: 20, wind: 0.25 },  // the AI standing off: it lets go when an enemy line is this near, or after t s; a wind past this against it changes its plan
  // The wind (naval-v2.md §20): its force by the weather (0–1), what it does at full force to a ship rowing straight with it or against it
  // (speed ±), to a volley shot with it or into it (±), how fast it drifts a ship with no way on (units a second); it
  // may veer a quarter turn once, between veerAt s.
  wind: { force: { calm: 0, clear: 0.6, overcast: 0.6, fog: 0.4, rain: 0.8, storm: 1 }, speed: 0.10, volley: 0.12, drift: 4, veerAt: [45, 75], veer: 0.4 },
};

function warshipTierName(tier) { return NAVAL_TIER_NAMES[Math.max(1, Math.min(3, Number(tier) || 1))]; }
function warshipName(type, tier) { return (NAVAL_TYPE_LABEL[type] || 'War') + ' ' + warshipTierName(tier); }

/** Full warship stat node for a { type, tier } ship (tier 1..3 by Harbor level). */
function getWarshipStats(type, tier) {
  const ty = (type === 'missile') ? 'missile' : 'assault';
  const t = Math.max(1, Math.min(3, Number(tier) || 1));
  const base = WARSHIP_STATS[ty][t - 1];
  return Object.assign({ name: warshipName(ty, t), type: ty, tier: t, cls: 'ship', domain: 'sea' }, base);
}

window.NAVAL_CONSTANTS = NAVAL_CONSTANTS;
window.NAVAL_TIER_NAMES = NAVAL_TIER_NAMES;
window.WARSHIP_STATS = WARSHIP_STATS;
window.NAVAL_NAVIES = NAVAL_NAVIES;
window.NAVAL_NAVY_OF = NAVAL_NAVY_OF;
window.NAVAL_TRAIT_INFO = NAVAL_TRAIT_INFO;
window.NAVAL_SQUADRONS = NAVAL_SQUADRONS;
window.NAVAL_SQUADRON_MARKET = NAVAL_SQUADRON_MARKET;
window.NAVAL_SIM = NAVAL_SIM;
window.warshipName = warshipName;
window.warshipTierName = warshipTierName;
window.getWarshipStats = getWarshipStats;

