// ─────────────────────────────────────────────────────────────────────────────
// data-siege.js — what a siege builds (docs/features/Implemented/siege-v2.md §3b, §9a, §10): the works of its three
// fronts — the gate and a stretch of wall either side — and its battery's engines; and the storm's
// picture (§9b, §12–13): each people's town, the land round it, the light. Pure data; siege.js builds the
// works turn by turn, siege-town.js / siege-art.js / siege-scene.js paint the storm.
// Load order: with the data files, before data.js.
// ─────────────────────────────────────────────────────────────────────────────

const SIEGE_WORKS = {
  // The gate. opens: once it stands, the gate is a way in.
  gate: [
    { id: 'axes', name: 'Axes',          turns: 0, glyph: 'incus' },
    { id: 'ram',  name: 'Ram',           turns: 1, glyph: 'testudo', opens: true },
    { id: 'fire', name: 'Fire the gate', turns: 2, glyph: 'torch',   opens: true },
  ],
  // A stretch of wall. way: a way up onto the walls; breach: the wall comes down; notOnRock: no mine
  // under a city on rock.
  wall: [
    { id: 'ladders', name: 'Ladders',     turns: 0, glyph: 'columna' },
    { id: 'tower',   name: 'Siege tower', turns: 2, glyph: 'turris', way: true },
    { id: 'ramp',    name: 'Ramp',        turns: 3, glyph: 'montes', way: true },
    { id: 'mine',    name: 'Mine',        turns: 3, glyph: 'mine',   breach: true, notOnRock: true },
  ],
  // The garrison's answer (siege-v2.md §15): a barricade across the street behind a way in.
  defence: [
    { id: 'barricade', name: 'Barricade', turns: 1, glyph: 'plaustrum' },
  ],
  // The battery: one engine a turn of the kind it builds, up to SIEGE_RULES.batteryMax.
  battery: [
    { id: 'catapult', name: 'Catapults', one: 'catapult', glyph: 'fulmen' },
    { id: 'ballista', name: 'Ballistae', one: 'ballista', glyph: 'pilum' },
  ],
};

const SIEGE_RULES = {
  fronts: ['gate', 'left', 'right'],
  // A siege laid: what each front builds first (the free works — axes, ladders — stand at once).
  start: { gate: 'ram', left: 'ladders', right: 'ladders', battery: null },
  // The AI's: a tower against one stretch, catapults in the battery.
  startAi: { gate: 'ram', left: 'tower', right: 'ladders', battery: 'catapult' },
  batteryMax: 4,
  batterPerCatapult: 15,   // breach (%) each standing catapult knocks off the walls a turn
  sweepPerBallista: 0.25,  // the walls' arrows (in levels of wall) each ballista silences in the storm …
  sweepMax: 0.75,          // … up to this (a full battery about a work's worth: siege-v2.md §14m)
  ballistaPickEvery: 2,    // with two ballistae or more, one man of the garrison's in ten picked off every this many turns
  rockTerrain: ['hill'],   // REGION_TERRAIN keys no mine is dug under
  // Food (§3c): a city's stores when the siege is laid, in turns — by its size and its granary. Each
  // turn of siege eats one; a port the besiegers' fleet doesn't blockade eats one every other turn.
  // Out of food, the garrison thins each turn; starved this many turns, the city opens its gates.
  foodBase: 2,
  foodPerTier: 1,
  foodGranary: 3,
  starveThin: 0.2,         // the garrison's share lost each turn without food (one unit at least)
  starveTurns: 2,
  // Relief (§3d): an AI host beside a city of its own besieged strikes the besiegers when it and the
  // garrison are this much the stronger.
  aiReliefRatio: 1.2,
  // An AI host besieges a walled town it can't storm when hunger will take it within this many turns (its stores
  // and the starving): not fed by sea, and no relief at hand (ai.js _aiHungerSiege; generals-and-late-game.md §7c).
  aiHungerTurns: 10,
  // The garrison bars the streets behind the ways in, one at a time (an AI's from the siege's this-many-th
  // turn, behind the works that open a way first; yours where you choose).
  aiBarricadeFrom: 2,
  // The AI storms once its works stand and its odds (quickBattle's even ratio, the storm's sums) are at
  // least this; besieging this many turns, it takes the worse.
  aiStormOdds: 1,
  aiStormLate: 10,
  aiStormLateOdds: 0.8,
};

// ── The storm's town (siege-v2.md §9b, §12; the passed mock-up) ───────────────
// Each people's town: its fort kit family (battle-fort-kits.js) and style of building, its walls'
// face, battlements and tower roofs, its centre (the forum's kind) and its height (the hill's); roofArchers: its
// flat roofs carry archers in a storm (§15).
const SIEGE_TOWN_LOOKS = {
  greek:    { fam: 'hellenistic', style: 'med', wallTex: 'ashlar', merlon: 'square', towerRoof: 'pyramid', forum: 'agora', hill: 'acropolis' },
  roman:    { fam: 'roman', style: 'med', wallTex: 'ashlar', merlon: 'square', towerRoof: 'flat', forum: 'forum', hill: 'capitol' },
  punic:    { fam: 'punic', style: 'pun', wallTex: 'plaster', merlon: 'stepped', towerRoof: 'flat', forum: 'pmarket', hill: 'tophet', roofArchers: true },
  gallic:   { fam: 'gallic', style: 'gal', wallTex: 'murus', merlon: 'stake', towerRoof: 'thatch', forum: 'gmarket', hill: 'sanctuary' },
  egypt:    { fam: 'egyptian', style: 'egy', wallTex: 'mud', merlon: 'round', towerRoof: 'flat', forum: 'agora', hill: 'pylon', roofArchers: true },
  seleucid: { fam: 'hellenistic', style: 'sel', wallTex: 'ashlar', merlon: 'square', towerRoof: 'flat', forum: 'agora', hill: 'acropolis' },
  parthian: { fam: 'eastern', style: 'est', wallTex: 'mud', merlon: 'stepped', towerRoof: 'flat', round: true, forum: 'bazaar', hill: 'firetemple', roofArchers: true },
};
// What each people calls the town's centre (its look's forum: the storm's steps, its battery's aim, its moments).
window.SIEGE_CENTRE_WORDS = { forum: 'Forum', agora: 'Agora', pmarket: 'Market', gmarket: 'Market', bazaar: 'Bazaar' };
// Whose town is which: a faction's own, else its culture's (FACTION_DATA.culture), else the fallback.
const SIEGE_TOWNS = {
  factions: { macedon: 'greek', epirus: 'greek', attalid: 'greek', bithynia: 'greek', rome: 'roman', egypt: 'egypt',
    seleucid: 'seleucid', pontic: 'seleucid', cappadocia: 'seleucid', carthage: 'punic', gaul: 'gallic', galatia: 'gallic',
    parthia: 'parthian', armenia: 'parthian' },
  cultures: { italic: 'roman', greek: 'greek', punic: 'punic', numidian: 'punic', celtic: 'gallic', germanic: 'gallic',
    dacian: 'gallic', illyrian: 'gallic', iberian: 'gallic', eastern: 'seleucid',
    steppe: 'gallic', caucasian: 'greek', arab: 'punic', egyptian: 'egypt' },
  abroad: { egypt: 'greek' },   // outside its home province (TOWN_CULTURES.abroad)
  fallback: 'roman',
};
// What each district builds, by style: [type, weight].
const SIEGE_DISTRICTS = {
  med: {
    gate:  [['shops', 3], ['tavern', 2], ['stable', 2], ['warehouse', 2], ['house', 2], ['townhouse', 1]],
    civic: [['shops', 2], ['insula', 2], ['townhouse', 2], ['shrine', 0.6], ['domus', 1], ['tavern', 1]],
    craft: [['smithy', 2], ['potter', 1.5], ['warehouse', 2], ['house', 3], ['shops', 1]],
    rich:  [['domus', 3], ['garden', 1.5], ['townhouse', 2], ['shrine', 0.4]],
    res:   [['house', 4], ['townhouse', 3], ['insula', 1.5], ['shops', 1], ['garden', 0.5], ['smithy', 0.4], ['tavern', 0.6]],
  },
  pun: {
    gate:  [['shops', 3], ['tavern', 1.5], ['warehouse', 3], ['house', 2], ['stable', 1]],
    civic: [['shops', 2], ['towerhouse', 2], ['townhouse', 2], ['shrine', 0.6], ['domus', 1]],
    craft: [['dyeworks', 2.5], ['potter', 1.5], ['warehouse', 2], ['house', 3]],
    rich:  [['domus', 3], ['garden', 2], ['towerhouse', 1.5]],
    res:   [['house', 4], ['townhouse', 3], ['towerhouse', 2], ['shops', 1], ['garden', 0.6]],
  },
  gal: {
    gate:  [['pen', 2], ['granary', 2], ['round', 3], ['smithy', 1], ['longhouse', 1]],
    civic: [['bigRound', 2], ['round', 2], ['longhouse', 2], ['granary', 1]],
    craft: [['smithy', 2], ['tannery', 2], ['round', 3], ['granary', 1], ['potter', 1]],
    rich:  [['compound', 3], ['bigRound', 2], ['granary', 1]],
    res:   [['round', 4], ['bigRound', 1.5], ['longhouse', 2], ['pen', 1], ['granary', 1]],
  },
  egy: {    // Alexandria's kind: a Greek grid of mudbrick, whitewash and sandstone; dovecotes, palms
    gate:  [['shops', 3], ['warehouse', 3], ['mudhouse', 3], ['stable', 1.5]],
    civic: [['townhouse', 2], ['shops', 2], ['mudhouse', 2], ['shrine', 0.4], ['domus', 1]],
    craft: [['potter', 2], ['warehouse', 2], ['mudhouse', 3], ['dovecote', 1.2]],
    rich:  [['domus', 3], ['garden', 2], ['townhouse', 1]],
    res:   [['mudhouse', 5], ['dovecote', 1.2], ['townhouse', 1.5], ['garden', 0.8], ['shops', 0.8]],
  },
  sel: {    // the Seleucid East: a Greek city on older ground, tile and mudbrick side by side
    gate:  [['shops', 3], ['tavern', 1.5], ['warehouse', 2], ['mudhouse', 2], ['house', 2]],
    civic: [['insula', 1.5], ['townhouse', 2], ['shops', 2], ['shrine', 0.4], ['domus', 1]],
    craft: [['smithy', 1.5], ['potter', 1.5], ['mudhouse', 3], ['warehouse', 1.5]],
    rich:  [['domus', 3], ['garden', 2], ['domehouse', 1]],
    res:   [['house', 3], ['mudhouse', 3], ['townhouse', 2], ['domehouse', 1], ['garden', 0.5]],
  },
  est: {    // the Parthian city: mudbrick, flat roofs with carpets, domes, iwans, a bazaar
    gate:  [['caravanserai', 2], ['shops', 2], ['mudhouse', 3], ['stable', 1.5]],
    civic: [['iwan', 1.2], ['domehouse', 2], ['shops', 2], ['mudhouse', 2]],
    craft: [['potter', 2], ['smithy', 1.5], ['mudhouse', 3], ['dyeworks', 1]],
    rich:  [['iwan', 2], ['garden', 2], ['domehouse', 2]],
    res:   [['mudhouse', 5], ['domehouse', 2], ['garden', 0.6], ['shops', 0.6]],
  },
};
// A type's lot: width min/max, depth min/max (m).
const SIEGE_LOTS = {
  house: [8, 12, 7, 9], townhouse: [7, 10, 8, 10], insula: [14, 20, 10, 12], shops: [12, 18, 7, 9], domus: [16, 22, 14, 18],
  warehouse: [18, 26, 9, 11], smithy: [8, 11, 7, 8], potter: [10, 13, 7, 8], tavern: [12, 15, 8, 9], stable: [10, 14, 8, 9],
  shrine: [10, 13, 9, 11], garden: [10, 18, 10, 14], towerhouse: [6, 8, 7, 8], dyeworks: [12, 16, 8, 10],
  round: [8, 10, 8, 9], bigRound: [12, 15, 12, 13], longhouse: [14, 20, 7, 8], granary: [6, 8, 5, 6], pen: [10, 14, 8, 10],
  tannery: [9, 12, 6, 7], compound: [18, 24, 14, 16],
  mudhouse: [7, 12, 7, 9], dovecote: [5, 7, 5, 6], domehouse: [9, 13, 9, 11], iwan: [18, 24, 14, 18], caravanserai: [22, 30, 16, 20],
};

// ── The storm's scene: the land, the light (siege-v2.md §12–13) ──────────────
// The land round the city, its region's: the game's terrain and cover (REGION_TERRAIN) as a kind.
const SIEGE_LANDS = {
  plain:  { terrain: 'med', cover: 'grass' },
  hills:  { terrain: 'hill', cover: 'grass' },
  forest: { terrain: 'forest', cover: 'forest' },
  scrub:  { terrain: 'hill', cover: 'scrub' },
  desert: { terrain: 'desert', cover: 'sand' },
};
// Where the shadows fall, away from the hour's sun as the field puts it (battle-scene.js _SUN: by day
// and in the golden hour on the right, low on the left at dawn, low on the right at dusk): x across
// and d back per metre of height, k their strength. Under a grey sky (grey) nothing casts a shadow;
// snow lies on the town under snowfall, and in any winter off the arid lands.
const SIEGE_LIGHT = {
  suns: { day: { x: -0.55, d: 0.26, k: 1 }, bright: { x: -0.22, d: 0.14, k: 1 }, golden: { x: -1.1, d: 0.3, k: 0.9 },
    dawn: { x: 1.5, d: 0.35, k: 0.7 }, dusk: { x: -1.5, d: 0.35, k: 0.65 }, eerie: { x: -0.3, d: 0.15, k: 0.35 } },
  grey: ['overcast', 'rain', 'storm', 'fog', 'snow', 'blizzard', 'sandstorm'],
  snowfall: ['snow', 'blizzard'],
  winterSnow: 0.7,
};

window.SIEGE_WORKS = SIEGE_WORKS;
window.SIEGE_RULES = SIEGE_RULES;
window.SIEGE_TOWN_LOOKS = SIEGE_TOWN_LOOKS;
window.SIEGE_TOWNS = SIEGE_TOWNS;
window.SIEGE_DISTRICTS = SIEGE_DISTRICTS;
window.SIEGE_LOTS = SIEGE_LOTS;
window.SIEGE_LANDS = SIEGE_LANDS;
window.SIEGE_LIGHT = SIEGE_LIGHT;
