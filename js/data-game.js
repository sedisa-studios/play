// ─────────────────────────────────────────────────────────────────────────────
// data-game.js — game systems tables (§10-§14, §16-§21b), extracted from
// data.js in the 2026-05 cleanup (Phase 6).
//   §10 win condition · §11 romanization · §12 omens · §14 terrain
//   (§16–§18, the politics tables, moved to data-politics.js for F5)
//   §19 city building catalogue · §20 coastal provinces · §21/§21b city tiers
// Loads AFTER data-world.js and data-units-combat.js. Pure data.
// ─────────────────────────────────────────────────────────────────────────────

// ── §10  WIN CONDITION ────────────────────────────────────────────────────────
// How many provinces the player must hold to win: campaign map v3's ratio, 27 of 41, on the map's 55
// [TWEAK] Increase to make the game harder
const WIN_REGIONS = 36; // hold 36 of the 55 provinces to win


// ── §11  ROMANIZATION ────────────────────────────────────────────────────────
// Per-region civic integration system. Every region (when player-owned) has a
// 0..100 `romanization` score that buffers against rebellion and slowly grants
// a small income trickle once well-integrated. Conquered foreign land starts
// at 0; native and capital regions start fully integrated. See
// `docs/features/Implemented/romanization.md` for full design rationale.
//
// All values below are [TWEAK]-able. Logic that consumes them lives in
// `js/romanization.js`.
const ROMANIZATION = {
  // Starting values when a new campaign begins, or as load-migration defaults.
  startCap:      100,  // player's capital region (provinceCapital(playerHomeProvinceKey))
  startNative:   100,  // any region whose native owner == player's chosen faction
  startForeign:    0,  // everything else (conquered, neutral, foreign-held)

  // Per-turn accrual deltas for each player-owned region (summed, then clamped).
  // Sieges floor the per-region delta at 0 — they never *increase* romanization.
  accrual: {
    base:                 1, // held by player, no active siege
    road:                 1, // region has a road
    temple:               1, // region has a Temple building
    market:               1, // region has a Market (any tier)
    garrison:             1, // a friendly army is stationed in this region
    foreignLand:         -1, // region's native owner is a different faction
    siege:               -2, // an enemy siege is active on this region
    postRebellion:       -1, // grace period after a rebellion in this region
    postRebellionTurns:   5, // duration of the grace period
  },

  // While a previously-player-owned region is held by another faction, its
  // stored romanization decays toward 0 by this much per turn. A quickly
  // reconquered region mostly preserves its integration; a long-occupied one
  // loses it.
  foreignDecayPerTurn:   -2,

  // Player town actions (Integration group in the province panel).
  actions: {
    coloniaCost:                  120, // gold, one-shot per region
    coloniaFloor:                  25, // floors romanization at this value
    coloniaAccrualBonus:            1, // permanent +N/turn after founding
    publicWorksCost:               60, // gold, repeatable
    publicWorksGain:               10, // romanization granted
    publicWorksCooldownTurns:       3, // turns between Public Works on the same region
  },

  // Mechanical effects.
  effects: {
    rebellionWeightFloor: 1,           // minimum rebellion-pick weight per region
    unrestRecoveryCoeff: 0.05,         // floor(coeff * avgRomanization) extra unrest shed per turn (on top of base 3)
    incomeBonusThreshold: 60,          // romanization >= this contributes income bonus
    incomeBonusPerRegion:  1,          // Au/turn per qualifying region
  },

  // Threshold values that emit a log line when crossed upward (flavor only).
  logThresholds: [25, 50, 75, 100],

  // The system is faction-agnostic (the field is always `region.romanization`); what
  // the UI calls it is the player's flavour term `assimilation` (data-flavour.js).
};
window.ROMANIZATION = ROMANIZATION;

// ── §12  OMENS (Auguries — pre-battle wheel) ──────────────────────────────────
// Consumed by js/omens.js + battle.js. Wheel slice order = OMEN_WHEEL_ORDER in omens.js.
// `advanced`: what stands in for those parts in a battle Battle V3 fights (II.omens.forBattle), where changing formation
// costs nothing, there is no Volley and a drain on the army's morale takes ~2 points a battle. Its own: mods.attackerNerve /
// defenderNerve (what each unit's nerve starts from), mods.chargeMult (your horse's charges), oneShot.holdFirst (how many
// of your units hold instead of breaking, the first to break).
const OMENS = {
  eagles_east: {
    id: 'eagles_east', label: 'Eagles fly east', flavour: 'Eagles fly east, toward the enemy. The gods are with us.',
    iconClass: 'omen-ico--eagles-east', severity: 'good', weight: 1,
    starting: { attackerMorale: 10 }, mods: { dealMult: 1.05 }, oneShot: {},
  },
  clear_liver: {
    id: 'clear_liver', label: 'Clear liver', flavour: 'The victim’s liver is clean and whole. The gods accept the offering.',
    iconClass: 'omen-ico--clear-liver', severity: 'good', weight: 1,
    starting: {}, mods: { takeMult: 0.90 }, oneShot: {},
  },
  morning_thunder: {
    id: 'morning_thunder', label: 'Morning thunder', flavour: 'Thunder rolls over the enemy’s camp at dawn. They heard it too.',
    iconClass: 'omen-ico--morning-thunder', severity: 'good', weight: 1,
    starting: { defenderMorale: -10 }, mods: { defenderDrain: 0.02 }, oneShot: {},
    advanced: { mods: { defenderNerve: -10 } },
  },
  sacred_fire_steady: {
    id: 'sacred_fire_steady', label: 'Sacred fire steady', flavour: 'The altar fire burns tall and steady. The gods are listening.',
    iconClass: 'omen-ico--sacred-fire-steady', severity: 'good', weight: 1,
    starting: {}, mods: {}, oneShot: { rallyFirstClick: true, extraVolley: true },
    advanced: { oneShot: { rallyFirstClick: true, holdFirst: 1 } },
  },
  swift_omen: {
    id: 'swift_omen', label: 'Swift omen', flavour: 'Birds race past overhead. The gods have already made up their minds.',
    iconClass: 'omen-ico--swift-omen', severity: 'good', weight: 1,
    starting: {}, mods: { dealMult: 1.03 }, oneShot: { freeReform: true },
    advanced: { mods: { dealMult: 1.03, chargeMult: 1.20 }, oneShot: {} },
  },
  snake_at_altar: {
    id: 'snake_at_altar', label: 'Snake at the altar', flavour: 'A snake crosses the sacred ground. The men whisper about it.',
    iconClass: 'omen-ico--snake-at-altar', severity: 'bad', weight: 1,
    starting: { attackerMorale: -10 }, mods: { dealMult: 0.95 }, oneShot: {},
  },
  dark_liver: {
    id: 'dark_liver', label: 'Dark liver', flavour: 'The victim’s liver is dark and spotted. The seer looks away.',
    iconClass: 'omen-ico--dark-liver', severity: 'bad', weight: 1,
    starting: {}, mods: { takeMult: 1.10 }, oneShot: {},
  },
  raven_west: {
    id: 'raven_west', label: 'Raven flies west', flavour: 'A raven flies west, toward the land of the dead.',
    iconClass: 'omen-ico--raven-west', severity: 'bad', weight: 1,
    starting: { attackerMorale: -5 }, mods: { dealMult: 0.95 }, oneShot: {},
  },
  dropped_eagle: {
    id: 'dropped_eagle', label: 'Dropped standard', flavour: 'The standard-bearer stumbles at the gate and drops the standard.',
    iconClass: 'omen-ico--dropped-eagle', severity: 'bad', weight: 1,
    starting: { attackerMorale: -5 }, mods: { arrowDealMult: 0.90 }, oneShot: {},
  },
  cold_altar: {
    id: 'cold_altar', label: 'Cold altar', flavour: 'The altar fire will not light. The gods are not listening.',
    iconClass: 'omen-ico--cold-altar', severity: 'bad', weight: 1,
    starting: {}, mods: { attackerDrain: 0.02 }, oneShot: {},
    advanced: { mods: { attackerNerve: -10 } },
  },
  lightning_clear: {
    id: 'lightning_clear', label: 'Lightning in a clear sky', flavour: 'Lightning strikes out of a clear sky. No one knows what it means.',
    iconClass: 'omen-ico--lightning-clear', severity: 'weird', weight: 1,
    starting: { defenderMorale: -5 }, mods: {}, oneShot: { rallyFirstClick: true },
  },
  divided_omen: {
    id: 'divided_omen', label: 'Divided omen', flavour: 'The signs point both ways: a great victory, or a great loss.',
    iconClass: 'omen-ico--divided-omen', severity: 'weird', weight: 1,
    starting: {}, mods: { dealMult: 1.10, takeMult: 1.10 }, oneShot: {},
  },
};
window.OMENS = OMENS;

// ── §12b  NAVAL OMENS (sea auguries — naval pre-battle wheel) ──────────────────
// Mechanical mirror of the land twins (same starting/mods/oneShot; but a fleet has no formation to
// change, so Halcyon calm gives morale, and Fouled rigging weakens rams and volleys alike), with
// sea flavour, sea-icon classes, and a `seaState` mood that drives NAVAL.sea's
// atmosphere. Consumed by js/omens.js (domain:'sea') + js/battle-naval.js.
const NAVAL_OMENS = {
  sea_following_wind: {
    id: 'sea_following_wind', label: 'Following wind', flavour: 'The wind fills our sails. The gods speed us on.',
    iconClass: 'omen-ico--sea-wind', severity: 'good', weight: 1, seaState: 'clear',
    starting: { attackerMorale: 10 }, mods: { dealMult: 1.05 }, oneShot: {},
  },
  sea_calm_seas: {
    id: 'sea_calm_seas', label: 'Calm seas', flavour: 'The sea lies flat as glass. Steady decks take every blow.',
    iconClass: 'omen-ico--sea-calm', severity: 'good', weight: 1, seaState: 'calm',
    starting: {}, mods: { takeMult: 0.90 }, oneShot: {},
  },
  sea_dolphins: {
    id: 'sea_dolphins', label: 'Dolphins at the bow', flavour: 'Dolphins race the bow. The sea god swims with us, and the enemy sees it.',
    iconClass: 'omen-ico--sea-dolphin', severity: 'good', weight: 1, seaState: 'clear',
    starting: { defenderMorale: -10 }, mods: { defenderDrain: 0.02 }, oneShot: {},
  },
  sea_neptune: {
    id: 'sea_neptune', label: 'The sea-god’s blessing', flavour: 'The offering pours cleanly into the waves. The sea god accepts it.',
    iconClass: 'omen-ico--sea-trident', severity: 'good', weight: 1, seaState: 'golden',
    starting: {}, mods: {}, oneShot: { rallyFirstClick: true, extraVolley: true },
  },
  sea_halcyon: {
    id: 'sea_halcyon', label: 'Halcyon calm', flavour: 'A kingfisher rests on the calm water. The gods have already chosen.',
    iconClass: 'omen-ico--sea-halcyon', severity: 'good', weight: 1, seaState: 'calm',
    starting: { attackerMorale: 5 }, mods: { dealMult: 1.03 }, oneShot: {},
  },
  sea_albatross: {
    id: 'sea_albatross', label: 'Albatross circling', flavour: 'An albatross circles the masts. The crews go quiet.',
    iconClass: 'omen-ico--sea-albatross', severity: 'bad', weight: 1, seaState: 'overcast',
    starting: { attackerMorale: -10 }, mods: { dealMult: 0.95 }, oneShot: {},
  },
  sea_red_sky: {
    id: 'sea_red_sky', label: 'Red sky at morning', flavour: 'The sky is red at dawn. Every sailor knows the warning.',
    iconClass: 'omen-ico--sea-redsky', severity: 'bad', weight: 1, seaState: 'red',
    starting: {}, mods: { takeMult: 1.10 }, oneShot: {},
  },
  sea_gulls: {
    id: 'sea_gulls', label: 'Gulls turn inland', flavour: 'The gulls fly for the shore. They know something we don’t.',
    iconClass: 'omen-ico--sea-gulls', severity: 'bad', weight: 1, seaState: 'overcast',
    starting: { attackerMorale: -5 }, mods: { dealMult: 0.95 }, oneShot: {},
  },
  sea_fouled_rigging: {
    id: 'sea_fouled_rigging', label: 'Fouled rigging', flavour: 'A rope snaps and a sail flaps loose at the worst moment.',
    iconClass: 'omen-ico--sea-rigging', severity: 'bad', weight: 1, seaState: 'storm',
    starting: { attackerMorale: -5 }, mods: { dealMult: 0.90 }, oneShot: {},
  },
  sea_cross_swell: {
    id: 'sea_cross_swell', label: 'Cross swell', flavour: 'A choppy cross-sea breaks the rowers’ stroke and tires them.',
    iconClass: 'omen-ico--sea-swell', severity: 'bad', weight: 1, seaState: 'storm',
    starting: {}, mods: { attackerDrain: 0.02 }, oneShot: {},
  },
  sea_st_elmo: {
    id: 'sea_st_elmo', label: 'St. Elmo’s fire', flavour: 'Cold blue flames light the mastheads. Castor and Pollux are watching.',
    iconClass: 'omen-ico--sea-elmo', severity: 'weird', weight: 1, seaState: 'storm',
    starting: { defenderMorale: -5 }, mods: {}, oneShot: { rallyFirstClick: true },
  },
  sea_sea_fog: {
    id: 'sea_sea_fog', label: 'Sea-fog', flavour: 'Fog swallows both fleets. Fortune favours the bold.',
    iconClass: 'omen-ico--sea-fog', severity: 'weird', weight: 1, seaState: 'fog',
    starting: {}, mods: { dealMult: 1.10, takeMult: 1.10 }, oneShot: {},
  },
};
window.NAVAL_OMENS = NAVAL_OMENS;

// Which shipwrights build a navy (battle-graphics-v2 Phase 6): the hull family
// (NAVAL.HULLS, naval-ship-hulls.js) by a faction's own entry, then by its culture;
// `fallback` (the trireme, in the navy's own colours) for anything unlisted. The Celts sail
// the Veneti's oak ships, Parthia and Armenia the Gulf's sewn ships (naval-v2.md §21); the
// other eastern minors Punic hulls.
const NAVAL_CULTURES = {
  factions: { egypt: 'egyptian', parthia: 'parthian', armenia: 'parthian' },
  cultures: { italic: 'roman', greek: 'hellenistic', punic: 'punic', numidian: 'punic', eastern: 'punic', celtic: 'gallic',
    steppe: 'hellenistic', caucasian: 'hellenistic', egyptian: 'egyptian' },   // the steppe and Colchis sail Greek ships (their harbours are the Greek cities')
  fallback: 'roman',
};
window.NAVAL_CULTURES = NAVAL_CULTURES;

// How a town is built on the campaign map (campaign map v2 Phase 3, map-towns.js): by
// building tradition — the owner's culture — with a style of their own for the factions
// listed; `fallback` for anything unlisted. A captured town takes its new owner's.
const TOWN_CULTURES = {
  factions: {
    egypt: 'egyptian', macedon: 'macedonian', parthia: 'parthian', armenia: 'parthian',
    pontic: 'pontic', cappadocia: 'pontic',
    tribe_ligures: 'illyrian',   // dry-stone hill-forts under thatch, not the Gauls' roundhouses
  },
  cultures: {
    italic: 'roman', greek: 'hellenistic', punic: 'punic', celtic: 'gallic', illyrian: 'illyrian',
    germanic: 'germanic', dacian: 'dacian', iberian: 'iberian', numidian: 'numidian', eastern: 'punic',
    steppe: 'steppe', caucasian: 'caucasian', arab: 'arab', egyptian: 'egyptian',
  },
  // who builds otherwise outside its home province: Egypt's temple gates stand on the Nile, its towns in Crete, Cyprus and
  // Syria are Greek (docs/features/egyptian-culture.md)
  abroad: { egypt: 'hellenistic' },
  fallback: 'roman',
};
window.TOWN_CULTURES = TOWN_CULTURES;

// A host's standard on the campaign map (campaign map v2 Phase 4, map-hosts.js) — the
// STANDARDS painters there — by the owner's identity first, then a minor's culture (or
// its draw kit). Unmapped → pennant.
const HOST_STANDARDS = {
  factions: {
    rome: 'aquila', carthage: 'tanit', gaul: 'boar', egypt: 'fan', macedon: 'sun', parthia: 'draco', pontic: 'star',
    seleucid: 'anchor', epirus: 'sun', attalid: 'sun', bithynia: 'sun', galatia: 'boar', cappadocia: 'disc', armenia: 'disc',
  },
  cultures: {
    celtic: 'boar', iberian: 'horse', greek: 'sun', germanic: 'bull', numidian: 'horsetail', illyrian: 'snake',
    dacian: 'wolf', eastern: 'disc', italic: 'hand', steppe: 'stag', caucasian: 'disc', arab: 'disc', egyptian: 'fan',
  },
};
window.HOST_STANDARDS = HOST_STANDARDS;

// The light a sea omen sets, by its seaState (battle-graphics-v2 Phase 6), as
// BATTLE_OMEN_LIGHTS does on land: a calm sea at first light, a golden sea in a
// low warm sun, a red sky at dusk; storm, overcast and fog keep plain daylight
// under their weather. A clear sea keeps the battle's own rolled light.
const NAVAL_SEA_LIGHTS = { calm: 'dawn', golden: 'golden', red: 'dusk', storm: 'day', overcast: 'day', fog: 'day' };
window.NAVAL_SEA_LIGHTS = NAVAL_SEA_LIGHTS;

// ── §14  TERRAIN ──────────────────────────────────────────────────────────────
// Per-terrain battle modifiers. Consumed by battle.js where formation/cav
// multipliers compose. Legacy keys (med/forest/desert) kept for backward
// compat with province-driven auto-selection; new keys (plain/hill/river)
// added for the Battle Sandbox terrain picker.
//
//   cavMult        — multiplier on cavalry charge/movement effectiveness
//   arrowAccuracy  — multiplier on arrow damage (1.0 = unchanged)
//   defDefBonus    — flat bonus added to defender's effective defence stat
//   moraleDrain    — per-fighting-frame morale loss applied to BOTH sides
//   label          — display name in the sandbox HUD
const TERRAIN_TABLE = {
  plain:          { label: 'Open plain',     cavMult: 1.00, arrowAccuracy: 1.00, defDefBonus: 0,  moraleDrain: 0.00 },
  med:            { label: 'Open plain',     cavMult: 1.00, arrowAccuracy: 1.00, defDefBonus: 0,  moraleDrain: 0.00 }, // legacy alias of plain
  forest:         { label: 'Forest',         cavMult: 0.70, arrowAccuracy: 0.65, defDefBonus: 5,  moraleDrain: 0.00 },
  hill:           { label: 'Hill',           cavMult: 0.85, arrowAccuracy: 0.90, defDefBonus: 8,  moraleDrain: 0.00 },
  river_crossing: { label: 'River crossing', cavMult: 0.50, arrowAccuracy: 1.00, defDefBonus: 0,  moraleDrain: 0.00, attackerAttackMult: 0.85 },
  desert:         { label: 'Desert',         cavMult: 1.00, arrowAccuracy: 1.00, defDefBonus: 0,  moraleDrain: 0.04 },
  // Naval invasion (L6): assaulting a coast from the sea. The "landing penalty"
  // is disguised as terrain — like river_crossing, the ATTACKER (the landing
  // force wading ashore) fights weakened, cavalry barely land off boats, and the
  // defender holds the shoreline. No bespoke amphibious combat code; the existing
  // terrain-modifier pipeline carries it. Applied when armyAttack routes a
  // coastal assault through startBattle with battleContext.terrain='shore'.
  shore:          { label: 'Shore landing',  cavMult: 0.60, arrowAccuracy: 0.90, defDefBonus: 6,  moraleDrain: 0.00, attackerAttackMult: 0.80 },
};
window.TERRAIN_TABLE = TERRAIN_TABLE;
function getTerrainMod(key) {
  return TERRAIN_TABLE[key] || TERRAIN_TABLE.plain;
}
window.getTerrainMod = getTerrainMod;

// The provinces the map paints desert and forest (map-terrain.js biomeRaster) when its ground carries no
// biome of its own (campaign map v3's does). The desert set is also the arid climate (siege attrition,
// II.terrain.isArid). Battles read each town's own
// terrain instead (REGION_TERRAIN, below).
const TERRAIN_DESERT_PROVINCES = new Set([
  'mauretania', 'numidia', 'carthage', 'cyrenaica', 'egypt', 'judaea',
  'syria', 'mesopotamia', 'parthia',
]);
const TERRAIN_FOREST_PROVINCES = new Set([
  'britannia', 'gaul', 'germania', 'dacia', 'belgica',
]);
window.TERRAIN_DESERT_PROVINCES = TERRAIN_DESERT_PROVINCES;
window.TERRAIN_FOREST_PROVINCES = TERRAIN_FOREST_PROVINCES;

// Generated by scripts/terrain-audit.js --bake (docs/features/Implemented/campaign-terrain.md §3) — do not edit by
// hand: each town's battle terrain ('med' open plain | 'hill' | 'forest' | 'desert') and the ground's
// cover ('grass' | 'forest' | 'scrub' | 'sand'), from the map's own data round the town, with the user's
// overrides (in the script). Rerun after the regions or the ground are re-baked.
const REGION_TERRAIN = {
  kabalaka: ['med', 'grass'],
  artaxata: ['hill', 'grass'],
  tigranocerta: ['hill', 'grass'],
  ephesus: ['med', 'grass'],
  pergamon: ['med', 'grass'],
  sardes: ['med', 'grass'],
  bastarnae: ['med', 'grass'],
  tyras: ['forest', 'forest'],
  atrebates: ['forest', 'forest'],
  nervii: ['forest', 'forest'],
  nicaea: ['med', 'grass'],
  nicomedia: ['med', 'grass'],
  chersonesus: ['med', 'grass'],
  neapolis_sc: ['med', 'grass'],
  panticapaeum: ['med', 'grass'],
  phanagoria: ['med', 'grass'],
  eboracum: ['forest', 'forest'],
  votadini: ['forest', 'forest'],
  camulodunum: ['forest', 'forest'],
  isca: ['forest', 'forest'],
  londinium: ['forest', 'forest'],
  ordovices: ['hill', 'forest'],
  mons_graupius: ['hill', 'forest'],
  mazaca: ['med', 'grass'],
  tarsus: ['med', 'grass'],
  carthago: ['hill', 'scrub'],
  leptis: ['desert', 'sand'],
  utica: ['hill', 'scrub'],
  langobardi: ['forest', 'forest'],
  teutoburg: ['forest', 'forest'],
  cimbri: ['forest', 'forest'],
  teutones: ['forest', 'forest'],
  aquileia: ['hill', 'grass'],
  mediolanum: ['med', 'grass'],
  dioscurias: ['hill', 'grass'],
  phasis: ['hill', 'grass'],
  knossos: ['hill', 'grass'],
  salamis: ['med', 'grass'],
  berenice: ['med', 'grass'],
  cyrene: ['hill', 'scrub'],
  apulum: ['hill', 'grass'],
  sarmizegetusa: ['hill', 'grass'],
  alexandria: ['med', 'grass'],
  memphis: ['med', 'grass'],
  pelusium: ['med', 'grass'],
  thebes_eg: ['hill', 'scrub'],
  dodona: ['hill', 'grass'],
  nicopolis: ['hill', 'grass'],
  ancyra: ['med', 'grass'],
  iconium: ['med', 'grass'],
  alesia: ['forest', 'forest'],
  avaricum: ['forest', 'forest'],
  bibracte: ['med', 'grass'],
  burdigala: ['med', 'grass'],
  darioritum: ['forest', 'forest'],
  gergovia: ['hill', 'forest'],
  lugdunum: ['med', 'grass'],
  massilia: ['med', 'grass'],
  aquae_gr: ['forest', 'forest'],
  hermunduri: ['forest', 'forest'],
  manching: ['forest', 'forest'],
  mogontiacum: ['forest', 'forest'],
  vetera: ['forest', 'forest'],
  athenae: ['med', 'grass'],
  sparta_t: ['hill', 'grass'],
  cruachan: ['forest', 'forest'],
  dun_ailinne: ['forest', 'forest'],
  emain_macha: ['forest', 'forest'],
  arse: ['med', 'grass'],
  caesaraugusta: ['med', 'grass'],
  carthago_nova: ['med', 'grass'],
  corduba: ['hill', 'grass'],
  emerita: ['med', 'grass'],
  gades: ['med', 'grass'],
  lancia: ['med', 'grass'],
  numantia: ['med', 'grass'],
  armazi: ['hill', 'grass'],
  arduba: ['hill', 'grass'],
  dardania: ['med', 'grass'],
  dyrrhachium: ['med', 'grass'],
  salonae: ['hill', 'grass'],
  caesarea_j: ['desert', 'sand'],
  hierosolyma: ['hill', 'scrub'],
  petra: ['desert', 'sand'],
  tyrus: ['med', 'grass'],
  genua: ['forest', 'forest'],
  bracara: ['med', 'grass'],
  olisipo: ['med', 'grass'],
  corinthus: ['med', 'grass'],
  pella: ['med', 'grass'],
  thessalonika: ['med', 'grass'],
  maeotae: ['forest', 'forest'],
  tanais: ['med', 'grass'],
  barium: ['med', 'grass'],
  rhegion: ['hill', 'grass'],
  tarentum: ['med', 'grass'],
  maroboduum: ['med', 'grass'],
  caesarea_m: ['hill', 'scrub'],
  tingis: ['hill', 'scrub'],
  volubilis: ['hill', 'scrub'],
  arbela: ['med', 'grass'],
  babylon: ['med', 'grass'],
  edessa: ['desert', 'sand'],
  hatra: ['desert', 'sand'],
  nisibis: ['desert', 'sand'],
  narbo: ['med', 'grass'],
  cartena: ['hill', 'scrub'],
  cirta: ['hill', 'scrub'],
  carnuntum: ['forest', 'forest'],
  eravisci: ['med', 'grass'],
  savaria: ['forest', 'forest'],
  vindobona: ['forest', 'forest'],
  ecbatana: ['hill', 'scrub'],
  nisa: ['desert', 'sand'],
  seleucia: ['med', 'grass'],
  amisus: ['med', 'grass'],
  sinope: ['med', 'grass'],
  trapezus: ['hill', 'grass'],
  ancona: ['hill', 'grass'],
  ariminum: ['med', 'grass'],
  capua: ['med', 'grass'],
  neapolis: ['hill', 'grass'],
  roma_cap: ['med', 'grass'],
  aleria: ['hill', 'grass'],
  caralis: ['med', 'grass'],
  aorsi: ['med', 'grass'],
  siraces: ['med', 'grass'],
  chaedini: ['forest', 'forest'],
  gautae: ['forest', 'forest'],
  scandia: ['forest', 'forest'],
  gerrhus: ['med', 'grass'],
  olbia: ['med', 'grass'],
  panormus: ['med', 'grass'],
  syracusae: ['med', 'grass'],
  lugii: ['forest', 'forest'],
  rugii: ['forest', 'forest'],
  semnones: ['forest', 'forest'],
  gutar: ['forest', 'forest'],
  suiones: ['forest', 'forest'],
  antiochia: ['med', 'grass'],
  apamea: ['med', 'grass'],
  damascus: ['desert', 'sand'],
  palmyra: ['desert', 'sand'],
  byzantium: ['med', 'grass'],
  helis: ['med', 'grass'],
  philippopolis: ['med', 'grass'],
  tylis: ['med', 'grass'],
  gutones: ['forest', 'forest'],
  vandili: ['forest', 'forest'],
};
// Generated likewise (§4a): every attack whose march meets a drawn river — [from, to, river, x, y], the
// crossing in map art px: on the two towns' border or between them (both ways), or in the attacked
// town's land (its army crosses its own land's rivers unopposed). map-terrain.js draws a ford there.
const RIVER_CROSSINGS = [
  ['atrebates', 'alesia', 'Sequana', 959, 544],   // Atrebates → Alesia
  ['pelusium', 'alexandria', 'Nilus', 2231, 1476],   // Pelusium → Alexandria
  ['sinope', 'amisus', 'Halys', 2480, 909],   // Sinope → Amisus
  ['amisus', 'ancyra', 'Halys', 2377, 967],   // Amisus → Ancyra
  ['mazaca', 'ancyra', 'Halys', 2373, 993],   // Mazaca → Ancyra
  ['hatra', 'arbela', 'Tigris', 2940, 1174],   // Hatra → Arbela
  ['kabalaka', 'arbela', 'Araxes', 3048, 1013],   // Kabalaka → Arbela
  ['nisibis', 'arbela', 'Tigris', 2902, 1138],   // Nisibis → Arbela
  ['tigranocerta', 'arbela', 'Tigris', 2843, 1089],   // Tigranakert → Arbela
  ['phasis', 'armazi', 'Cyrus', 2909, 866],   // Phasis → Armazi
  ['narbo', 'arse', 'Iberus', 638, 912],   // Naro → Arse
  ['phasis', 'artaxata', 'Cyrus', 2885, 905],   // Phasis → Artaxata
  ['avaricum', 'atrebates', 'Sequana', 892, 529],   // Avaricum → Atrebates
  ['bibracte', 'atrebates', 'Sequana', 933, 534],   // Bibracte → Atrebates
  ['darioritum', 'atrebates', 'Sequana', 833, 484],   // Darioritum → Atrebates
  ['atrebates', 'avaricum', 'Liger', 872, 566],   // Atrebates → Avaricum
  ['bibracte', 'avaricum', 'Liger', 886, 603],   // Bibracte → Avaricum
  ['darioritum', 'avaricum', 'Liger', 765, 581],   // Darioritum → Avaricum
  ['ecbatana', 'babylon', 'Tigris', 3073, 1336],   // Ecbatana → Babylon
  ['hatra', 'babylon', 'Euphrates', 3002, 1319],   // Hatra → Babylon
  ['tylis', 'bastarnae', 'Danuvius', 2038, 773],   // Tylis → Bastarnae
  ['atrebates', 'bibracte', 'Sequana', 933, 534],   // Atrebates → Bibracte
  ['avaricum', 'bibracte', 'Liger', 886, 603],   // Avaricum → Bibracte
  ['olisipo', 'bracara', 'Durius', 176, 869],   // Olisipo → Bracari
  ['narbo', 'burdigala', 'Garumna', 687, 715],   // Naro → Burdigala
  ['thessalonika', 'byzantium', 'Hebrus', 1992, 928],   // Thessalonika → Byzantium
  ['eravisci', 'carnuntum', 'Danuvius', 1626, 598],   // Eravisci → Carnuntum
  ['volubilis', 'cartena', 'Mulucha', 337, 1236],   // Volubilis → Siga
  ['emerita', 'carthago_nova', 'Baetis', 405, 1048],   // Vettones → Mastia
  ['hierosolyma', 'damascus', 'Iordanes', 2510, 1375],   // Hierosolyma → Damascus
  ['eravisci', 'dardania', 'Savus', 1700, 745],   // Eravisci → Dardani
  ['sarmizegetusa', 'dardania', 'Danuvius', 1813, 761],   // Sarmizegetusa → Dardani
  ['avaricum', 'darioritum', 'Liger', 726, 574],   // Avaricum → Darioritum
  ['babylon', 'ecbatana', 'Tigris', 3073, 1336],   // Babylon → Ecbatana
  ['antiochia', 'edessa', 'Euphrates', 2633, 1133],   // Antiochia → Edessa
  ['apamea', 'edessa', 'Euphrates', 2640, 1142],   // Apamea → Edessa
  ['mazaca', 'edessa', 'Euphrates', 2639, 1102],   // Mazaca → Edessa
  ['palmyra', 'edessa', 'Euphrates', 2666, 1184],   // Palmyra → Edessa
  ['trapezus', 'edessa', 'Euphrates', 2678, 1085],   // Trapezus → Edessa
  ['bracara', 'emerita', 'Tagus', 223, 949],   // Bracari → Vettones
  ['carthago_nova', 'emerita', 'Baetis', 397, 1046],   // Mastia → Vettones
  ['numantia', 'emerita', 'Tagus', 319, 949],   // Numantia → Vettones
  ['carnuntum', 'eravisci', 'Danuvius', 1626, 598],   // Carnuntum → Eravisci
  ['dardania', 'eravisci', 'Danuvius', 1694, 721],   // Dardani → Eravisci
  ['emerita', 'gades', 'Baetis', 209, 1088],   // Vettones → Gadir
  ['olbia', 'gerrhus', 'Borysthenes', 2384, 636],   // Olbia → Gerrhus
  ['lugii', 'gutones', 'Vistula', 1702, 350],   // Lugii → Gutones
  ['arbela', 'hatra', 'Tigris', 2940, 1174],   // Arbela → Hatra
  ['babylon', 'hatra', 'Euphrates', 3002, 1319],   // Babylon → Hatra
  ['palmyra', 'hatra', 'Euphrates', 2780, 1223],   // Palmyra → Hatra
  ['sarmizegetusa', 'helis', 'Danuvius', 1989, 784],   // Sarmizegetusa → Helis
  ['damascus', 'hierosolyma', 'Iordanes', 2510, 1375],   // Damascus → Hierosolyma
  ['arbela', 'kabalaka', 'Araxes', 3048, 1013],   // Arbela → Kabalaka
  ['nisa', 'kabalaka', 'Cyrus', 3129, 942],   // Nisa → Kabalaka
  ['semnones', 'langobardi', 'Albis', 1372, 350],   // Semnones → Langobardi
  ['gergovia', 'lugdunum', 'Liger', 916, 667],   // Gergovia → Lugudunon
  ['eravisci', 'lugii', 'Viadua', 1627, 510],   // Eravisci → Lugii
  ['maroboduum', 'lugii', 'Albis', 1535, 467],   // Boihaemum → Lugii
  ['maroboduum', 'manching', 'Danuvius', 1346, 531],   // Boihaemum → Manching
  ['vindobona', 'manching', 'Danuvius', 1417, 556],   // Vindobona → Manching
  ['lugii', 'maroboduum', 'Albis', 1535, 467],   // Lugii → Boihaemum
  ['semnones', 'maroboduum', 'Albis', 1449, 440],   // Semnones → Boihaemum
  ['gergovia', 'massilia', 'Rhodanus', 915, 755],   // Gergovia → Massilia
  ['ariminum', 'mediolanum', 'Padus', 1186, 710],   // Ariminum → Mediolanum
  ['thebes_eg', 'memphis', 'Nilus', 2344, 1752],   // Thebes → Memphis
  ['arse', 'narbo', 'Iberus', 638, 912],   // Arse → Naro
  ['arbela', 'nisibis', 'Tigris', 2902, 1138],   // Arbela → Nisibis
  ['carthago_nova', 'numantia', 'Tagus', 500, 903],   // Mastia → Numantia
  ['emerita', 'numantia', 'Durius', 478, 864],   // Vettones → Numantia
  ['hatra', 'palmyra', 'Euphrates', 2780, 1223],   // Hatra → Palmyra
  ['alexandria', 'pelusium', 'Nilus', 2256, 1474],   // Alexandria → Pelusium
  ['armazi', 'phasis', 'Cyrus', 2909, 866],   // Armazi → Phasis
  ['dardania', 'philippopolis', 'Hebrus', 1876, 866],   // Dardani → Philippopolis
  ['semnones', 'rugii', 'Viadua', 1521, 343],   // Semnones → Rugii
  ['dardania', 'sarmizegetusa', 'Danuvius', 1822, 751],   // Dardani → Sarmizegetusa
  ['arbela', 'seleucia', 'Tigris', 3020, 1280],   // Arbela → Seleucia
  ['hermunduri', 'semnones', 'Albis', 1389, 403],   // Hermunduri → Semnones
  ['langobardi', 'semnones', 'Albis', 1400, 362],   // Langobardi → Semnones
  ['maroboduum', 'semnones', 'Albis', 1449, 440],   // Boihaemum → Semnones
  ['amisus', 'sinope', 'Halys', 2480, 909],   // Amisus → Sinope
  ['memphis', 'thebes_eg', 'Nilus', 2344, 1752],   // Memphis → Thebes
  ['byzantium', 'thessalonika', 'Hebrus', 1992, 928],   // Byzantium → Thessalonika
  ['tylis', 'thessalonika', 'Hebrus', 1961, 876],   // Tylis → Thessalonika
  ['arbela', 'tigranocerta', 'Tigris', 2823, 1080],   // Arbela → Tigranakert
  ['edessa', 'tigranocerta', 'Tigris', 2759, 1079],   // Edessa → Tigranakert
  ['phasis', 'tigranocerta', 'Euphrates', 2800, 962],   // Phasis → Tigranakert
  ['trapezus', 'tigranocerta', 'Euphrates', 2738, 988],   // Trapezus → Tigranakert
  ['edessa', 'trapezus', 'Euphrates', 2689, 987],   // Edessa → Trapezus
  ['tigranocerta', 'trapezus', 'Euphrates', 2738, 988],   // Tigranakert → Trapezus
  ['bastarnae', 'tylis', 'Danuvius', 2038, 773],   // Bastarnae → Tylis
  ['thessalonika', 'tylis', 'Hebrus', 1961, 876],   // Thessalonika → Tylis
  ['tyras', 'tylis', 'Danuvius', 2168, 716],   // Tyras → Tylis
  ['tylis', 'tyras', 'Danuvius', 2168, 716],   // Tylis → Tyras
  ['eravisci', 'vandili', 'Vistula', 1739, 497],   // Eravisci → Vandili
  ['manching', 'vindobona', 'Danuvius', 1498, 567],   // Manching → Vindobona
];
// The straits an army crosses by boat (LAND_LINKS, but for Athenae–Sparta): fought as a landing (§4b).
const STRAIT_LINKS = [
  ['rhegion', 'syracusae'], ['byzantium', 'nicomedia'], ['byzantium', 'nicaea'], ['byzantium', 'pergamon'],
  ['panticapaeum', 'phanagoria'], ['aleria', 'caralis'],
  ['atrebates', 'londinium'], ['gades', 'tingis'], ['votadini', 'emain_macha'], ['teutones', 'scandia'],
];
window.REGION_TERRAIN = REGION_TERRAIN;
window.RIVER_CROSSINGS = RIVER_CROSSINGS;
window.STRAIT_LINKS = STRAIT_LINKS;
/** A town's own battle terrain: 'med' (open plain) | 'hill' | 'forest' | 'desert'. */
function regionTerrainKey(region) {
  return (region && REGION_TERRAIN[region.id] && REGION_TERRAIN[region.id][0]) || 'med';
}
window.regionTerrainKey = regionTerrainKey;

// ── §15  BATTLE SCENE THEMES (visual-only terrain × season backdrops) ─────────
// Combat still reads TERRAIN_TABLE above. These aliases choose only the backdrop
// archetype so hills / river crossings keep their modifiers while borrowing the
// plains scene until dedicated variants exist.
const BATTLE_SCENE_TERRAIN_ALIASES = {
  plain: 'med',
  med: 'med',
  hill: 'med',
  river_crossing: 'med',
  forest: 'forest',
  desert: 'desert',
  shore: 'med',   // L6: borrows the plains backdrop; battle-scene.js overlays sea + ships on the attacker side
};

const BATTLE_SCENE_THEMES = {
  med: {
    Spring: {
      label: 'Spring Plains',
      skyStops: [{ at:0, color:'#78aee0' }, { at:0.58, color:'#b9d8a8' }, { at:1, color:'#aac57f' }],
      groundStops: [{ at:0, color:'#6e9147' }, { at:0.48, color:'#4f742f' }, { at:1, color:'#30491b' }],
      horizonTint: 'rgba(112,145,118,0.35)',
      horizonStyle: 'hills',
      fieldTexture: 'grass',
      groundArt: 'meadow',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'pollen',
      mudRate: 1.0,
      dustRate: 0.6,
      bloodContrast: 1.0,
      snowGround: false,
      decorationPalette: { hill:'rgba(83,106,122,0.30)', path:'rgba(88,70,38,0.10)', foreground:'#2d4016', grass:'rgba(48,88,26,0.82)', bush:'rgba(53,92,31,0.58)', bushHi:'rgba(82,128,48,0.42)' },
    },
    Summer: {
      label: 'Summer Plains',
      skyStops: [{ at:0, color:'#7ea8d8' }, { at:0.55, color:'#c8d8a8' }, { at:1, color:'#b8c090' }],
      groundStops: [{ at:0, color:'#82773a' }, { at:0.46, color:'#665d2b' }, { at:1, color:'#3f3e1b' }],
      horizonTint: 'rgba(220,190,112,0.30)',
      horizonStyle: 'hills',
      fieldTexture: 'grass',
      groundArt: 'meadow',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'shimmer',
      mudRate: 0.4,
      dustRate: 1.3,
      bloodContrast: 1.0,
      snowGround: false,
      decorationPalette: { hill:'rgba(98,108,118,0.32)', path:'rgba(94,66,31,0.16)', foreground:'#323514', grass:'rgba(86,88,27,0.84)', bush:'rgba(82,88,34,0.52)', bushHi:'rgba(122,120,54,0.34)' },
    },
    Autumn: {
      label: 'Autumn Plains',
      skyStops: [{ at:0, color:'#87a3c6' }, { at:0.56, color:'#d6b37b' }, { at:1, color:'#9f7c4a' }],
      groundStops: [{ at:0, color:'#806335' }, { at:0.48, color:'#5b4724' }, { at:1, color:'#342a17' }],
      horizonTint: 'rgba(172,103,48,0.33)',
      horizonStyle: 'hills',
      fieldTexture: 'grass',
      groundArt: 'meadow',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'leaves',
      mudRate: 0.9,
      dustRate: 0.8,
      bloodContrast: 1.05,
      snowGround: false,
      decorationPalette: { hill:'rgba(112,92,82,0.35)', path:'rgba(76,48,24,0.16)', foreground:'#2d2612', grass:'rgba(105,70,28,0.72)', bush:'rgba(118,68,28,0.52)', bushHi:'rgba(168,96,38,0.34)' },
    },
    Winter: {
      label: 'Winter Plains',
      skyStops: [{ at:0, color:'#aebdc9' }, { at:0.58, color:'#d4d8d2' }, { at:1, color:'#aab1ad' }],
      groundStops: [{ at:0, color:'#a4ad94' }, { at:0.52, color:'#767f69' }, { at:1, color:'#4c5548' }],
      horizonTint: 'rgba(220,230,232,0.44)',
      horizonStyle: 'hills',
      fieldTexture: 'frost',
      groundArt: 'meadow',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'snow',
      mudRate: 1.2,
      dustRate: 0.3,
      bloodContrast: 1.35,
      snowGround: true,
      decorationPalette: { hill:'rgba(130,142,150,0.34)', path:'rgba(92,78,58,0.12)', foreground:'#364036', grass:'rgba(206,214,198,0.55)', bush:'rgba(116,126,108,0.34)', bushHi:'rgba(230,235,226,0.42)' },
    },
  },

  forest: {
    Spring: {
      label: 'Spring Forest',
      skyStops: [{ at:0, color:'#617f96' }, { at:1, color:'#7d9b7b' }],
      groundStops: [{ at:0, color:'#314d22' }, { at:1, color:'#16280e' }],
      horizonTint: 'rgba(170,200,176,0.35)',
      horizonStyle: 'treeLine',
      fieldTexture: 'forestFloor',
      groundArt: 'forest',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'pollen',
      mudRate: 1.1,
      dustRate: 0.35,
      bloodContrast: 1.0,
      snowGround: false,
      decorationPalette: { trunk:'#352409', leaf:'rgba(38,94,24,0.82)', leaf2:'rgba(72,132,42,0.48)', floor:'#121c08', grass:'rgba(30,72,14,0.90)', mist:'rgba(178,210,188,0.40)' },
    },
    Summer: {
      label: 'Summer Forest',
      skyStops: [{ at:0, color:'#2a3544' }, { at:1, color:'#3d5248' }],
      groundStops: [{ at:0, color:'#283c18' }, { at:1, color:'#142208' }],
      horizonTint: 'rgba(160,175,185,0.42)',
      horizonStyle: 'treeLine',
      fieldTexture: 'forestFloor',
      groundArt: 'forest',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'shimmer',
      mudRate: 0.7,
      dustRate: 0.7,
      bloodContrast: 1.0,
      snowGround: false,
      decorationPalette: { trunk:'#2e1e08', leaf:'rgba(18,58,10,0.82)', leaf2:'rgba(48,108,28,0.48)', floor:'#0f1808', grass:'rgba(25,58,12,0.90)', mist:'rgba(160,175,185,0.42)' },
    },
    Autumn: {
      label: 'Autumn Forest',
      skyStops: [{ at:0, color:'#4f5d70' }, { at:1, color:'#755f44' }],
      groundStops: [{ at:0, color:'#46351e' }, { at:1, color:'#21170c' }],
      horizonTint: 'rgba(190,126,62,0.38)',
      horizonStyle: 'treeLine',
      fieldTexture: 'forestFloor',
      groundArt: 'forest',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'leaves',
      mudRate: 1.0,
      dustRate: 0.5,
      bloodContrast: 1.08,
      snowGround: false,
      decorationPalette: { trunk:'#2b1b08', leaf:'rgba(122,58,18,0.82)', leaf2:'rgba(190,104,32,0.50)', floor:'#1c1107', grass:'rgba(110,58,18,0.74)', mist:'rgba(170,118,70,0.33)' },
    },
    Winter: {
      label: 'Winter Forest',
      skyStops: [{ at:0, color:'#687888' }, { at:1, color:'#9ea8a8' }],
      groundStops: [{ at:0, color:'#586452' }, { at:1, color:'#2a3129' }],
      horizonTint: 'rgba(220,228,232,0.48)',
      horizonStyle: 'treeLine',
      fieldTexture: 'frost',
      groundArt: 'forest',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'snow',
      mudRate: 1.25,
      dustRate: 0.25,
      bloodContrast: 1.4,
      snowGround: true,
      decorationPalette: { trunk:'#2b251c', leaf:'rgba(58,76,54,0.56)', leaf2:'rgba(212,222,218,0.38)', floor:'#1d241e', grass:'rgba(206,214,208,0.62)', mist:'rgba(225,232,235,0.45)' },
    },
  },

  desert: {
    Spring: {
      label: 'Spring Desert',
      skyStops: [{ at:0, color:'#d6d7b4' }, { at:0.48, color:'#d8bc78' }, { at:1, color:'#bd8f52' }],
      groundStops: [{ at:0, color:'#d2a95d' }, { at:0.44, color:'#ba8844' }, { at:1, color:'#85602f' }],
      horizonTint: 'rgba(210,170,95,0.35)',
      horizonStyle: 'dunes',
      fieldTexture: 'sand',
      groundArt: 'desert',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'none',
      mudRate: 0.3,
      dustRate: 1.0,
      bloodContrast: 1.0,
      snowGround: false,
      decorationPalette: { mesa:'rgba(110,84,55,0.30)', dune:'rgba(195,150,55,0.45)', duneHi:'rgba(235,205,105,0.22)', scrub:'#7a552b', sandLine:'rgba(110,75,25,0.05)' },
    },
    Summer: {
      label: 'Summer Desert',
      skyStops: [{ at:0, color:'#f0e0a8' }, { at:0.45, color:'#e0c070' }, { at:1, color:'#c89850' }],
      groundStops: [{ at:0, color:'#dcb060' }, { at:0.4, color:'#c89848' }, { at:1, color:'#986830' }],
      horizonTint: 'rgba(255,210,140,0.40)',
      horizonStyle: 'dunes',
      fieldTexture: 'sand',
      groundArt: 'desert',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'shimmer',
      mudRate: 0.15,
      dustRate: 1.6,
      bloodContrast: 0.95,
      snowGround: false,
      decorationPalette: { mesa:'rgba(110,75,45,0.28)', dune:'rgba(195,150,55,0.45)', duneHi:'rgba(235,200,95,0.20)', scrub:'#8a5828', sandLine:'rgba(110,75,25,0.06)' },
    },
    Autumn: {
      label: 'Autumn Desert',
      skyStops: [{ at:0, color:'#d4b47b' }, { at:0.52, color:'#c8874e' }, { at:1, color:'#8e5c3a' }],
      groundStops: [{ at:0, color:'#c49050' }, { at:0.43, color:'#a8723e' }, { at:1, color:'#74502c' }],
      horizonTint: 'rgba(190,102,52,0.34)',
      horizonStyle: 'dunes',
      fieldTexture: 'sand',
      groundArt: 'desert',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'none',
      mudRate: 0.2,
      dustRate: 1.15,
      bloodContrast: 1.05,
      snowGround: false,
      decorationPalette: { mesa:'rgba(98,58,38,0.32)', dune:'rgba(180,112,50,0.42)', duneHi:'rgba(230,166,82,0.20)', scrub:'#704827', sandLine:'rgba(88,50,24,0.06)' },
    },
    Winter: {
      label: 'Cold Desert',
      skyStops: [{ at:0, color:'#b9c4ca' }, { at:0.54, color:'#d6d3c2' }, { at:1, color:'#b9a884' }],
      groundStops: [{ at:0, color:'#c4a56f' }, { at:0.45, color:'#a88a5d' }, { at:1, color:'#75634c' }],
      horizonTint: 'rgba(205,215,220,0.35)',
      horizonStyle: 'dunes',
      fieldTexture: 'sand',
      groundArt: 'desert',   // battle-graphics-v2 Phase 5: pixel ground (battle-scene-ground.js)
      ambient: 'none',
      mudRate: 0.25,
      dustRate: 0.65,
      bloodContrast: 1.15,
      snowGround: false,
      decorationPalette: { mesa:'rgba(86,88,92,0.26)', dune:'rgba(172,142,92,0.40)', duneHi:'rgba(220,215,188,0.22)', scrub:'#665846', sandLine:'rgba(76,80,88,0.05)' },
    },
  },
};

window.BATTLE_SCENE_TERRAIN_ALIASES = BATTLE_SCENE_TERRAIN_ALIASES;
window.BATTLE_SCENE_THEMES = BATTLE_SCENE_THEMES;

// ── Omen → battle-sky treatment (Phase 3, visual-only) ───────────────────────
// Maps the rolled omen (OMEN_WHEEL_ORDER in omens.js + the no-augury fallback)
// to an atmosphere style drawn by js/battle-scene.js. Unmapped / clear omens
// resolve to 'none'. This changes no combat math — omen mods stay in OMENS.
const BATTLE_OMEN_SKIES = {
  morning_thunder:    'storm',     // dark sky + intermittent lightning
  lightning_clear:    'lightning', // lightning out of a clear sky: it clears the weather (battle-weather.md §5)
  sacred_fire_steady: 'golden',    // warm divine glow
  dark_liver:         'overcast',  // desaturated grey pall
  cold_altar:         'overcast',
  raven_west:         'ravens',    // flock crossing the horizon
  // Clear / neutral omens — no special treatment:
  eagles_east:        'none',
  clear_liver:        'none',
  swift_omen:         'none',
  snake_at_altar:     'none',
  dropped_eagle:      'none',
  divided_omen:       'none',
  no_augury:          'none',
  none:               'none',
};
window.BATTLE_OMEN_SKIES = BATTLE_OMEN_SKIES;

// battle-graphics-v2 Phase 5: the battle's light — its time of day. Visual only.
// Rolled per battle from these weights; the few omens that speak of the sky or the
// hour set it instead (BATTLE_OMEN_LIGHTS, by omen id). A storm or overcast sky
// (above) with no light of its own keeps plain daylight under its gloom.
const BATTLE_TIMES_OF_DAY = [
  { id: 'dawn',   weight: 2 },   // a cool, misty first light
  { id: 'day',    weight: 3 },   // plain daylight
  { id: 'bright', weight: 2 },   // a hard, clear noon
  { id: 'golden', weight: 2 },   // a warm, low afternoon sun
  { id: 'dusk',   weight: 2 },   // a red dusk
];
const BATTLE_OMEN_LIGHTS = {
  morning_thunder:    'dawn',    // thunder at first light
  sacred_fire_steady: 'golden',
  lightning_clear:    'eerie',   // lightning out of a clear sky
  divided_omen:       'dusk',    // the sun and the moon both up
};
window.BATTLE_TIMES_OF_DAY = BATTLE_TIMES_OF_DAY;
window.BATTLE_OMEN_LIGHTS = BATTLE_OMEN_LIGHTS;

// ── §19  CITY BUILDING CATALOG (city-building.md §2) ──────────────────────────
// Pure data. 15 buildings × 5 categories. Each `tiers[]` entry is one level:
//   { cost, buildTime, desc, flavour }. `prereq` is checked by canBuildHere():
//   building (id→minLevel), tier (min region.tier), trait (REGION_TRAITS type
//   on region/province), coastal (region borders a sea zone — regionIsCoastal),
//   road (region.road), unlock (G.missions.unlocks id — mission coupling).
// `effect` is descriptive metadata; the engine interprets it in CB-PR4/PR8.
// Removed 2026-08-30: drill_field and watchtower. Both were purchasable and both
// were completely inert — nothing anywhere reads garrison morale, a troop-tier
// unlock, or watchtower vision. The watchtower's stated effect (seeing adjacent
// regions' troop counts) is in any case already granted to everyone for free:
// fogVisibleSet() adds every player region AND its adjacent ring. Old saves that
// built either keep the key at level 1 — it renders nowhere, and citySlotsUsed
// falls back to slotCost 1, so it just occupies its slot until demolished.
const BUILDING_CATALOG = {
  // I — Military
  barracks: { id:'barracks', name:'Barracks', category:'military', slotCost:1, maxLevel:1,
    tiers:[{cost:120,buildTime:2,desc:'Unlocks heavy-infantry recruiting',flavour:'Drill yards and barrack blocks — the army begins here.'}],
    effect:{ recruitUnlock:'heavy' } },
  stable: { id:'stable', name:'Stable', category:'military', slotCost:1, maxLevel:1,
    tiers:[{cost:120,buildTime:2,desc:'Unlocks cavalry recruiting',flavour:'Remounts, farriers, and the smell of the horse lines.'}],
    effect:{ recruitUnlock:'cav' } },
  archery_range: { id:'archery_range', name:'Archery Range', category:'military', slotCost:1, maxLevel:1,
    tiers:[{cost:100,buildTime:2,desc:'Unlocks archer recruiting',flavour:'Butts and bowyers behind the walls.'}],
    effect:{ recruitUnlock:'arc' } },
  // II — Economy
  market: { id:'market', name:'Market', category:'economy', slotCost:1, maxLevel:3,
    tiers:[
      {cost:80,buildTime:1,desc:'+income (Market)',flavour:'Stalls, scales, and the chink of coin.'},
      {cost:150,buildTime:2,desc:'+income (Grand Market)',flavour:'Caravans now break their journey here.'},
      {cost:280,buildTime:3,desc:'+income (Trade Hub)',flavour:'A clearing-house for half the province.'}],
    effect:{ incomeFromTable:'market' } },
  granary: { id:'granary', name:'Granary', category:'economy', slotCost:1, maxLevel:1,
    tiers:[{cost:90,buildTime:2,desc:'Winter-attrition immunity; +5 Au/turn',flavour:'Full silos mean a city that does not starve in the snow.'}],
    effect:{ winterImmune:true, incomeFlat:5, popPerTurn:1 } },
  mine: { id:'mine', name:'Mine', category:'economy', slotCost:1, maxLevel:1,
    prereq:{ site:['mine','hill'] },   // a mining town (NODES type) or hill country (REGION_TERRAIN): buildingSiteFits
    tiers:[{cost:140,buildTime:3,desc:'+20 Au/turn',flavour:'Galleries follow the ore into the hill.'}],
    effect:{ incomeFlat:20 } },
  farm: { id:'farm', name:'Farm', category:'economy', slotCost:1, maxLevel:2,
    tiers:[
      {cost:70,buildTime:2,desc:'+10 Au/turn; +1 pop/turn',flavour:'Terraced fields feed the walls.'},
      {cost:130,buildTime:2,desc:'+22 Au/turn; +2 pop/turn',flavour:'Irrigation turns the hinterland green.'}],
    effect:{ incomeByLevel:[10,22], popByLevel:[1,2] } },
  // III — Civic
  temple: { id:'temple', name:'Temple', category:'civic', slotCost:1, maxLevel:3,
    tiers:[
      {cost:90,buildTime:2,desc:'-3 unrest/turn (Shrine)',flavour:'A modest altar and a tended flame.'},
      {cost:180,buildTime:3,desc:'-6 unrest/turn (Temple)',flavour:'Columns, a cult statue, a resident priesthood.'},
      {cost:320,buildTime:3,desc:'-10 unrest/turn (Grand Temple)',flavour:'A sanctuary that draws pilgrims from afar.'}],
    effect:{ unrestByLevel:[3,6,10], popPerTurnHalf:1 } },
  aqueduct: { id:'aqueduct', name:'Waterworks', category:'civic', slotCost:1, maxLevel:1,
    prereq:{ tier:3 },
    tiers:[{cost:200,buildTime:3,desc:'+5 Au/turn; +2 pop/turn',flavour:'Arches stride across the valley bearing clean water.'}],
    effect:{ romanizationRatePct:0.08, incomeFlat:5, popPerTurn:2 } },
  basilica: { id:'basilica', name:'Court', category:'civic', slotCost:1, maxLevel:1,
    prereq:{ building:{ temple:1 } },
    tiers:[{cost:160,buildTime:3,desc:'-2 unrest; +6 Au/turn',flavour:'Magistrates dispense justice beneath the great hall.'}],
    effect:{ unrestFlat:2, incomeFlat:6, publicWorksHalf:true } },
  forum: { id:'forum', name:'Assembly Hall', category:'civic', slotCost:1, maxLevel:1,
    prereq:{ tier:5 },
    tiers:[{cost:250,buildTime:3,desc:'-10% building cost empire-wide',flavour:'The heart of public life — the city argues here.'}],
    effect:{ buildCostPctEmpire:-0.10 } },
  // V — Trade
  harbor: { id:'harbor', name:'Harbor', category:'trade', slotCost:1, maxLevel:3,
    prereq:{ coastal:true },
    tiers:[
      {cost:180,buildTime:3,desc:'+12 Au/turn; builds Biremes',flavour:'Moles and quays open the city to the sea.'},
      {cost:320,buildTime:3,desc:'+25 Au/turn; builds Triremes',flavour:'A great port — fleets winter in its basin.'},
      {cost:480,buildTime:4,desc:'+40 Au/turn; builds Quinqueremes',flavour:'A naval arsenal — the finest war-galleys are laid down here.'}],
    effect:{ incomeByLevel:[12,25,40], navalTrade:true, recruitsShips:true } },
  trade_post: { id:'trade_post', name:'Trade Post', category:'trade', slotCost:1, maxLevel:1,
    prereq:{ road:true },
    tiers:[{cost:120,buildTime:2,desc:'+4 Au/turn per road-linked owned neighbour (cap +20)',flavour:'A staging yard where the road brings custom.'}],
    effect:{ incomePerRoadNeighbour:4, incomePerRoadNeighbourCap:20 } },
};
window.BUILDING_CATALOG = BUILDING_CATALOG;

// Category → accent colour (UI tiles, CB-PR6).
const BUILDING_CATEGORY_COLOR = {
  military:'#c0463c', economy:'#d8a838', civic:'#5aa05a', strategic:'#4a78c0', trade:'#b8823a',
};
window.BUILDING_CATEGORY_COLOR = BUILDING_CATEGORY_COLOR;

// ── §20  COASTAL PROVINCES (Harbor prereq — city-building.md §9 #13) ──────────
// Province ids whose cities may build a Harbor. Tunable in playtest.
// COASTAL_PROVINCES removed 2026-09-01 — replaced by regionIsCoastal() in
// utils.js, which asks the map instead of a hand-kept province list. See the
// comment there for why a province-level flag could never be correct.

// ── §21  CITY TIERS (city-building.md §1.5) ──────────────────────────────────
const TIER_SLOT_CAP       = { 1:2, 2:3, 3:4, 4:5, 5:6 };
const TIER_NAMES          = { 1:'Village', 2:'Town', 3:'City', 4:'Metropolis', 5:'Capital' };
// Population needed to be ELIGIBLE to promote INTO this tier.
const TIER_POP_THRESHOLDS = { 2:30, 3:70, 4:130, 5:200 };
// Flat Au/turn added on top of region.income, by current tier.
const TIER_INCOME         = { 1:5, 2:12, 3:25, 4:50, 5:90 };
// Au cost to promote INTO this tier.
const TIER_PROMOTE_COST   = { 2:150, 3:350, 4:700, 5:1500 };
// Auto-spawn base-garrison cap per category, by current tier.
const TIER_GARRISON_CAP   = {
  1:{ inf:0, cav:0, arc:0 },
  2:{ inf:1, cav:0, arc:0 },
  3:{ inf:2, cav:0, arc:1 },
  4:{ inf:3, cav:1, arc:1 },
  5:{ inf:5, cav:2, arc:2 },
};
const TIER_GLYPH_VIEWBOX   = 24;
const TIER_GLYPH_SVG_CONTENT = {
  1:
    '<rect x="8" y="5" width="8" height="2" fill="currentColor"/>' +
    '<rect x="10" y="7" width="4" height="11" fill="currentColor"/>' +
    '<rect x="7" y="18" width="10" height="2.4" fill="currentColor"/>' +
    '<rect x="11.7" y="8" width="0.5" height="9" fill="#0a0500" opacity="0.25"/>',
  2:
    '<path fill="currentColor" fill-rule="evenodd" d="M 3 19 L 3 9 Q 3 4 12 4 Q 21 4 21 9 L 21 19 L 17 19 L 17 11 Q 17 8 12 8 Q 7 8 7 11 L 7 19 Z"/>' +
    '<rect x="2" y="19" width="20" height="1.6" fill="currentColor"/>',
  3:
    '<path fill="currentColor" d="M 2.5 8 L 12 3 L 21.5 8 Z"/>' +
    '<rect x="2.5" y="8" width="19" height="2" fill="currentColor"/>' +
    '<rect x="3.8" y="10.5" width="2" height="6.5" fill="currentColor"/>' +
    '<rect x="7.6" y="10.5" width="2" height="6.5" fill="currentColor"/>' +
    '<rect x="14.4" y="10.5" width="2" height="6.5" fill="currentColor"/>' +
    '<rect x="18.2" y="10.5" width="2" height="6.5" fill="currentColor"/>' +
    '<rect x="2.2" y="17.2" width="19.6" height="2" fill="currentColor"/>' +
    '<rect x="1.6" y="19.2" width="20.8" height="1.2" fill="currentColor"/>',
  4:
    '<path fill="currentColor" fill-rule="evenodd" d="M 1.5 4 L 22.5 4 L 22.5 20 L 1.5 20 Z M 4 11 L 4 18.5 L 7.5 18.5 L 7.5 11 Q 7.5 9.4 5.75 9.4 Q 4 9.4 4 11 Z M 9.5 8 L 9.5 18.5 L 14.5 18.5 L 14.5 8 Q 14.5 5.8 12 5.8 Q 9.5 5.8 9.5 8 Z M 16.5 11 L 16.5 18.5 L 20 18.5 L 20 11 Q 20 9.4 18.25 9.4 Q 16.5 9.4 16.5 11 Z"/>' +
    '<rect x="9" y="2.4" width="6" height="1.6" fill="currentColor"/>',
  5:
    '<g fill="currentColor">' +
      '<ellipse cx="17.3" cy="6.0" rx="1.55" ry="0.75" transform="rotate(35 17.3 6.0)"/>' +
      '<ellipse cx="19.5" cy="9.0" rx="1.7" ry="0.85" transform="rotate(65 19.5 9.0)"/>' +
      '<ellipse cx="20.2" cy="12.5" rx="1.7" ry="0.85" transform="rotate(95 20.2 12.5)"/>' +
      '<ellipse cx="19.0" cy="16.0" rx="1.7" ry="0.85" transform="rotate(125 19.0 16.0)"/>' +
      '<ellipse cx="16.3" cy="18.6" rx="1.6" ry="0.8" transform="rotate(155 16.3 18.6)"/>' +
      '<ellipse cx="6.7" cy="6.0" rx="1.55" ry="0.75" transform="rotate(-35 6.7 6.0)"/>' +
      '<ellipse cx="4.5" cy="9.0" rx="1.7" ry="0.85" transform="rotate(-65 4.5 9.0)"/>' +
      '<ellipse cx="3.8" cy="12.5" rx="1.7" ry="0.85" transform="rotate(-95 3.8 12.5)"/>' +
      '<ellipse cx="5.0" cy="16.0" rx="1.7" ry="0.85" transform="rotate(-125 5.0 16.0)"/>' +
      '<ellipse cx="7.7" cy="18.6" rx="1.6" ry="0.8" transform="rotate(-155 7.7 18.6)"/>' +
      '<path d="M 10.3 20 L 13.7 20 L 14.2 21.6 L 12 21 L 9.8 21.6 Z"/>' +
    '</g>' +
    '<path fill="currentColor" d="M 12 7.2 L 13.3 11 L 17.2 11 L 14.05 13.3 L 15.2 17 L 12 14.8 L 8.8 17 L 9.95 13.3 L 6.8 11 L 10.7 11 Z"/>',
};
window.TIER_SLOT_CAP = TIER_SLOT_CAP;
window.TIER_NAMES = TIER_NAMES;
window.TIER_POP_THRESHOLDS = TIER_POP_THRESHOLDS;
window.TIER_INCOME = TIER_INCOME;
window.TIER_PROMOTE_COST = TIER_PROMOTE_COST;
window.TIER_GARRISON_CAP = TIER_GARRISON_CAP;

// ── §21b  STARTING-TIER OVERRIDES (city-building.md §1.5) ─────────────────────
// Per-node starting tier, history-weighted (size/wealth of each city c. late
// Republic) with income as tie-breaker. Read FIRST by _cityStartingTierSeed
// (province.js) — overrides the owner/capital heuristic. Tier 5 stays
// EXCLUSIVE to the 7 faction political homes; conquering any T5 demotes it to
// T4 (actions.captureRegion). Tune freely here — single source of truth.
//   5 Capital · 4 Metropolis · 3 City · 2 Town · 1 Village
const STARTING_TIER_OVERRIDES = {
  // ── Tier 5 — faction political capitals (game rule, not just history) ──
  roma_cap:5, carthago:5, gergovia:5, pella:5, nisa:5, alexandria:5, amisus:5,

  // ── Tier 4 — the great metropoleis of antiquity ──
  athenae:4,        // Athens — cultural metropolis of the Greek world
  antiochia:4,      // Antioch — Seleucid megacity, one of the largest in the east
  babylon:4,        // Babylon — ancient megacity on the Euphrates
  seleucia:4,       // Seleucia-on-Tigris — rivalled Babylon, ~half-million souls
  pergamon:4,       // Pergamon — Attalid capital, Library second only to Alexandria
  ephesus:4,        // Ephesus — greatest port-metropolis of Ionia
  syracusae:4,      // Syracuse — largest Greek city of the west
  carthago_nova:4,  // Mastia - southeastern Iberian harbour before Qart Hadasht
  memphis:4,        // Memphis — vast ancient capital of Egypt
  sinope:4,         // Sinope — the richest city of the Black Sea's southern shore
  massilia:4,       // Massalia — dominant Greek thalassocratic port of the west

  // ── Tier 3 — provincial capitals & major regional centres ──
  neapolis:3,       // Neapolis — major Campanian Greek port
  capua:3,          // Capua — wealthy Campanian ally of Rome
  corinthus:3,      // Corinth — great commercial city of Greece
  thessalonika:3,   // Thessalonica — chief Macedonian port-city
  nicomedia:3,      // Nicomedia — Bithynian royal capital
  cyrene:3,         // Cyrene — wealthy Cyrenaican metropolis
  utica:3,          // Utica — senior Punic city of Africa
  cirta:3,          // Cirta — Numidian royal capital
  damascus:3,       // Damascus — ancient great caravan city
  philippopolis:3,  // Philippopolis — chief Thracian royal city
  hierosolyma:3,    // Jerusalem — great temple-city of Judaea
  ecbatana:3,       // Ecbatana — Median/Parthian royal seat
  sarmizegetusa:3,  // Sarmizegetusa — Dacian royal fortress-capital
  carnuntum:3,      // Carnuntum — key Danubian seat (later legionary capital)
  artaxata:3,       // Artaxata — Armenian royal capital
  byzantium:3,      // Byzantion — strategic strait city
  salonae:3,        // Salona — chief Dalmatian city
  lugdunum:3,       // Lugudunon - central Gallic hub before the Roman colony
  narbo:3,          // Naro - Volcae coastal gateway before Narbo Martius
  mediolanum:3,     // Mediolanum — leading Cisalpine city
  aquileia:2,       // Tergeste — north-Adriatic pre-colonial gateway
  olisipo:3,        // Olisipo — principal Atlantic Lusitanian port
  emerita:3,        // Vettones - leading interior Iberian tribal centre

  // ── Tier 2 — towns of regional note ──
  ancona:2, ariminum:2, rhegion:2, panormus:2, caesaraugusta:2, bracara:2, londinium:2,
  camulodunum:2, eboracum:2, mogontiacum:2, vetera:2, vindobona:2, savaria:2,
  tingis:2, pelusium:2, knossos:2, apulum:2, maroboduum:2, nicopolis:2,
  panticapaeum:3, phanagoria:2, phasis:2,
  nicaea:2, ancyra:2, iconium:2, tigranocerta:2, nisibis:2, palmyra:2, leptis:2,
  sparta_t:2,       // Sparta — proud but militarily diminished by this era
  thebes_eg:2,      // Thebes (Egypt) — a shadow of its pharaonic greatness
  nervii:2,         // Nervii oppidum — fierce but a tribal seat, not a city
  alesia:3,         // Alesia — Mandubian hill-fort, neighbour to the Arverni
  avaricum:2,       // Avaricum - Bituriges oppidum in central Gaul
  darioritum:2,     // Darioritum - Veneti harbour-land in Armorica
  lancia:2,         // Lancia - Asturian hill-centre in northern Hispania
  arse:2,           // Arse - Edetani town before later Saguntum

  // ── Tier 1 — frontier villages & minor settlements ──
  isca:1, mons_graupius:1, aquae_gr:1, teutoburg:1, atrebates:1, cartena:1,
  caesarea_m:1, volubilis:1, berenice:1, dodona:1, hatra:1, caesarea_j:1, arduba:1,
  ordovices:1, votadini:1,

  // ── Province Map Builder additions ──
  tarentum:3,       // Taras — greatest Greek city of southern Italy
  corduba:3,        // Corduba — wealthy Baetican centre on the Baetis
  dyrrhachium:3,    // Dyrrhachium — great Adriatic port, gate of the Via Egnatia
  burdigala:2, barium:2, caralis:2,
  aleria:1,         // Aleria — modest Corsican harbour-colony

  // ── Campaign map v3's new towns (docs/features/Implemented/new-peoples.md "Starting towns") ──
  tyrus:3, apamea:3, sardes:3, gades:3, olbia:3, salamis:3,
  tarsus:2, edessa:2, arbela:2, petra:2, numantia:2, bibracte:2, tylis:2, manching:2, helis:2, trapezus:2, emain_macha:2, tyras:2, gerrhus:2, tanais:2, chersonesus:2, dioscurias:2, kabalaka:2, armazi:2,
  dardania:1, hermunduri:1, langobardi:1, neapolis_sc:1, eravisci:1, cruachan:1, dun_ailinne:1, cimbri:1, teutones:1, scandia:1, gautae:1, suiones:1, gutar:1, chaedini:1, semnones:1, rugii:1, lugii:1, gutones:1, vandili:1, bastarnae:1, maeotae:1, siraces:1, aorsi:1,
};
window.STARTING_TIER_OVERRIDES = STARTING_TIER_OVERRIDES;
window.TIER_GLYPH_VIEWBOX = TIER_GLYPH_VIEWBOX;
window.TIER_GLYPH_SVG_CONTENT = TIER_GLYPH_SVG_CONTENT;

// ── §22  DIPLOMACY — subjugation / peace-deal constants ──────────────────────
// Every tunable of docs/features/Implemented/diplomacy-subjugation.md in one table (same
// pattern as SIEGE_CONSTANTS / CONQUEST_CONSTANTS). Checkpoint letters mark
// when each group goes live: A peace core, B war start, C living empire,
// D living world. Logic files read this table — balancing is a one-file edit.
const DIPLOMACY_CONSTANTS = {
  // ── A · War score (diploWarScore, −100..+100 from Rome's perspective) ──
  // From the war's own ledger (G.diplomacy.wars, diplomacy-politics-v2.md D18): what your side took
  // from theirs in this war — not by a turn-1 city grab, a conquest elsewhere or a recruitment.
  warScoreRegionWeight:   10,    // per net town taken from the other side in this war
  warScoreBattleWeight:   6,     // per net battle won against the other side in this war …
  warScoreArmyWeight:     40,    //   … up to this much, either way
  warScoreRampTurns:      8,     // war-young damper: positive score is capped at
                                 //   (warTurns / ramp) × 100 — full terms need a
                                 //   sustained war, vassalize only after ~8 turns
  warScoreDragAfterTurns: 10,    // stalemate drag: −N/turn past this
  warScoreDragPerTurn:    2,
  warScoreWePerPoint:     5,     // −1 score per this much player war exhaustion

  // ── A · Peace-term ladder + war-goal discounts (diploPeaceTermCost) ──
  termLadder: { white: 0, reparations: 25, cede: 45, cede_capital: 70, release_client: 45, vassalize: 75 },
  goalDiscounts: {
    conquest:    { cede: 30, cede_capital: 55 },
    subjugation: { vassalize: 55 },
    retaliation: { reparations: 10 },
    protection:  { reparations: 15 },
  },
  restorePrice: 15,              // a Protection war: every peace returns your client's lost towns, at this on top
  stubbornnessPivot: 0.5,        // cost × (1 + (pivot − doctrine peaceAcceptThreshold))

  // ── A · Reparations + peace/WE coupling ──
  reparationsIncomeMult: 4,      // × their per-turn bloc income
  reparationsMin: 80,
  reparationsMax: 300,
  peaceWeRelief: { white: 8, reparations: 8, cede: 8, vassalize: 12 },

  // ── A · powerRatio bloc strength blend (liege + subjects) ──
  powerTroopWeight:    2,
  powerIncomeWeight:   1,
  powerProvinceWeight: 8,
  verdictDominant:   2.0,        // ratio ≥ → 'dominant'
  verdictOutmatched: 0.7,        // ratio ≤ → 'outmatched'

  // ── B · War start ──
  forgeClaimTurns: 3, forgeClaimDetect: 0.18,
  joinInBase: 0.25, joinInBorderRome: 0.15, joinInColdWar: 0.10,
  oathbreakerTurns: 20, oathbreakerJoinIn: 0.10,

  // ── C · Living empire ──
  loyaltyRebelBelow: 25, loyaltyRebelChance: 0.20,
  placateCost: 60, placateLoyalty: 15, placateCooldown: 5,
  // A protected client should be a speed bump, not a free province: while its
  // liege is at war its home garrison is topped up to this with a free local
  // levy (no gold, no host drain). See docs/features/Implemented/syracuse-client-trap.md.
  clientWartimeGarrisonFloor: 5,
  // ── Clientage acceptance (docs/features/Implemented/clientage-rework.md §2) ────────────
  // Was a flat 2.5x and FREE, which made every bordering minor a guaranteed
  // one-click client the moment Rome's bloc outgrew them — permanently, since
  // Rome grows and a tribe does not. The requirement now RISES with how many
  // clients you have recently taken (the warlord effect).
  // diplomacy-v3.md §10: 12× and 3× at 300 Au (were 6×, 1.2× at 200), each × what that people's kin think of you.
  clientageRatio: 12, clientageSponsorRatio: 3, clientageSponsorCost: 300,
  warlordPenaltyPerClient: 0.35, // each recent client raises the bar
  warlordDecayTurns: 15,         // ...but only clients taken within this window count
  refusalCooldownTurns: 5,       // a scorned minor will not re-entertain you at once
  refusalStubbornness: 0.15,     // ...and each refusal stiffens them
  clientageActionsPerTurn: 1,    // no mass-converting a border in one end-turn

  // ── Subject stage ladder (clientage-rework.md §4.3.1) ──────────────────────
  // Amicus -> Socius -> Civitas, driven by sustained loyalty. Reaching Civitas
  // UNLOCKS the annex action rather than performing it.
  sociusLoyalty: 60, sociusTurns: 8, civitasTurns: 10,
  stageDemotionGrace: 3,         // turns below the floor before dropping a stage
  annexRomanization: 95,         // annexed land arrives integrated...
  annexRomanizationVassal: 70,   // ...vassals are far larger, so less so

  // ── Loyalty pacing (clientage-rework.md §4.3.3) ────────────────────────────
  // The flat -3 "dwarfed" penalty made the ladder impossible: at peace with an
  // envoy the net drift was exactly 0, so a client parked at 50 forever. The
  // penalty now eases as the relationship matures, and an envoy can actually
  // drive progress.
  envoyLoyaltyOnLadder: 2,
  dwarfPenaltyByStage: { amicus: -3, socius: -2, civitas: -1 },
  passageTurns: 6, passageBase: 0.30, passageOpinionSlope: 0.008, passageRefusalTurns: 5,

  // ── D · Living world ──
  fvfSettleAfter: 8, fvfSettleChance: 0.15, fvfTruceTurns: 10,
  // The call to arms (diplomacy-politics-v2.md §3): an ally's chance is this + (opinion − 60) / 100,
  // less 0.15 if it is already fighting elsewhere. Attacked and refused, the alliance breaks; asked
  // and refused, it stands, and they won't be asked again for callRefusalTurns.
  allyDefendBase: 0.6, allyJoinBase: 0.45, callRefusalTurns: 5,
  retaliationAfterTruce: 10,     // a war opened on you: your claim on them outlives the truce by this
  // Opinion sees what you do (diplomacy-politics-v2.md §3 point 5): each town you take, down to a floor;
  // fading a point a turn.
  townTakenOpinion: -15, townTakenFloor: -45, clientTownTakenOpinion: -8, clientTownTakenFloor: -24,
  vassalTermsOpinion: -10, releasedOpinion: 15, releaseTruceTurns: 8,
  aiClientCap: 3,
  aiCounterOfferAt: 30,          // AI sues for peace when Rome's score ≥ this
  aiCounterOfferCooldown: 4,     // turns between counter-offers per faction
  aiDemandAt: 40,                // AI dictates terms when Rome's score ≤ −this
                                 //   (cede demanded at −this−20; else indemnity)
  aiDemandCooldown: 5,
  // Player Demand Tribute is a one-off shakedown, not a drip. Matches the
  // tribute_demanded_paid resentment window (expiresTurn = turn + 12).
  demandTributeCooldown: 12,
  tributeCooldown: 10,           // tribute you send (+20, fading 1 a turn): half faded before another buys anything
  aiRepeatCooldown: 8,           // turns before a power puts the same proposal to you again
  aiNapOfferChance: 0.08,        // per turn: wary neighbour proposes a NAP
  aiGiftChance: 0.06,            // per turn: envoy-gift goodwill event

  // ── R9 · Flavour / decision events (per-turn odds, rate-limited) ──
  evtBorderIncidentChance: 0.05, // frontier scuffle with a peace neighbour
  evtCarveUpChance: 0.05,        // warm neighbour proposes a joint war…
  evtCarveUpCooldown: 10,        // …at most once per this many turns (global)
  evtMinorPleadChance: 0.04,     // threatened minor begs for protection
  evtAutonomyChance: 0.06,       // mid-loyalty vassal petitions for relief
  evtAutonomyReliefTurns: 10,    // granted: half tribute for this long
  evtSuccessionChance: 0.04,     // client ruler dies — pick the successor
  evtSuccessionCost: 60,         // installing a loyalist costs this

  // ── R7 · Diplomatic Corps (envoy agents) ──
  envoyCost: 120,                // recruit price
  envoyCap: 3,                   // max envoys in service
  envoyOpinionPerTurn: 2,        // presence bonus growth per turn at a court…
  envoyOpinionCap: 20,           // …up to this ceiling (fades after they leave)
  envoyLoyaltyPerTurn: 1,        // stationed at a subject: loyalty per turn

  // ── History (docs/features/Implemented/diplomacy-v3.md §7, HISTORICAL_TIES in data-world.js) ──
  strangersOpinion: -5,          // a power with no history meets you at this…
  strangersFade: 0.5,            //   …gone after 10 turns
  // Between two AI powers, their row's value v steers them: whom a host attacks (a rival's town counts
  // 1 + |v| × rivalTarget more, a friend's 1 / (1 + v × friendTarget)) and how soon a war between them
  // settles (fvfSettleChance × (1 + v × rivalSettle) for rivals, at least 0.3×; × (1 + v × friendSettle)).
  historyAi: { rivalTarget: 0.01, friendTarget: 0.05, rivalSettle: 0.017, friendSettle: 0.067 },
  // Opinion that builds (diplomacy-v3.md §3.1): a peace that holds, a word kept; and your size, once.
  dwarfedOpinion: -10,           // you hold twice their towns, or twice their men
  peaceHoldsEvery: 3,            // +1 for every this many turns of unbroken peace with them…
  peaceHoldsMax: 15,             //   …up to this; a war starts it over
  keptWordOpinion: 5,            // a truce or pact served to its end…
  keptWordMax: 15,               //   …adds this, up to this, for good
  // Trade (diplomacy-v3.md §3.2): no price, no timer; it ends in war or when one side ends it.
  tradeShare: 0.15,              // each side earns this share of the smaller economy a turn
  tradePartnersMax: 20,          // "Trade between us": +1 a turn while it runs, up to this; fades after
  tradeEndBelow: -20,            // they end it under this opinion (the NAP bar)
  // Influence (diplomacy-v3.md §11.1): what asking costs, in place of gold. It starts at `start`, holds at most
  // `cap`, and grows each turn by `base`, and as much again for each envoy, trade partner and subject of yours.
  influence: { start: 10, cap: 60, base: 2, perEnvoy: 1, perTrade: 1, perSubject: 1 },
  // Its price for each deal. Gold stays for what is gold: tribute, gifts, a sponsored ruler, placating, hiring.
  influenceCost: { nap: 10, renew: 6, alliance: 25, bond: 15, guarantee: 8, demand: 12, annex: 20 },
  bondOpinion: 20, bondFade: 0.2, bondBroken: -30,   // a bond: its goodwill, fading a point every 5 turns; war breaks it
  mapsOpinion: 5, mapsFade: 0.25,                     // maps shared: a little goodwill, gone in 20 turns
  // Aggressive expansion (diplomacy-v3.md §12; generals-and-late-game.md §8 step 2, as diplomacy-rework.md §17.2
  // designed it): kept by culture, 0–100 each, under the culture of the people a deed falls on; `oaths` count with
  // everyone. Each fades, faster in peace. A met power holds against you, as "wary", each culture's share × its
  // concern for it (CULTURE_CONCERN, data-world.js; `other` for one it doesn't list), × `near` if it borders you
  // or `far` if not.
  ae: { town: 2, declare: 1, declareNoCause: 4, client: 2, vassal: 5, annexTown: 1, truceBroken: 12, allianceBroken: 6, bondBroken: 6,
        oaths: ['truceBroken', 'allianceBroken', 'bondBroken'], other: 0.1,
        fadePeace: 0.5, fadeWar: 0.2, near: 1, far: 0.5 },   // near/far doubled once kept by culture (§12.3)
  joinInWithCause: 0.5,          // dominant over your target, a war with a just cause still rolls joiners, at this share
  // A coalition (diplomacy-v3.md §12.4): this many met powers, each hostile to you (at war, or at −50 or worse), each
  // at least this wary of your aggression, and none bound to you by a pact. After it ends, none forms for a while.
  coalitionMin: 3, coalitionWary: 10, coalitionCooldown: 10,
  // Acting together (§12.6; generals-and-late-game.md §8a): each member's front, side by side, a way through free
  // peoples at most `coalitionWayThrough` towns deep, `coalitionSubsidy` of a borderless member's income to the leader a
  // turn; its goal met it offers peace (again every `coalitionGoalOfferEvery` turns refused); from `coalitionTireAfter`
  // turns of war each member leaves at `coalitionTireChance` a turn. coalitionTogether false: step 4 alone (the measure).
  coalitionTogether: true, coalitionWayThrough: 3, coalitionSubsidy: 0.2, coalitionGoalOfferEvery: 5,
  coalitionTireAfter: 20, coalitionTireChance: 0.15,
  coalitionLeaderOfferAt: 50,    // until it tires, a coalition's leader sues for peace only at your war score this high (not 30); its members not at all
  // A demand as you stand (§12.6): gold at this many turns of your income (at least `min`); a province at most this many towns.
  demand: { incomeTurns: { ultimatum: 3, tribute: 1.5 }, min: { ultimatum: 150, tribute: 80 }, provinceTowns: 4 },
  // Pay them to strike (§12.8): its price `incomeTurns` of its land's income, never under `yourTurns` of yours (nor
  // `min`), paid only if it agrees. The chance rolled: `base` + its opinion of you / 100, + `border` if it borders your
  // enemy (+ `wayOnly` if only a way through free peoples reaches it), − `perWar` for each war it is in, × its history
  // with your enemy (historyAi), × `strongerMult` if your enemy is over `stronger` times its strength. Refused: not again
  // for `refusedTurns`.
  strike: { incomeTurns: 10, yourTurns: 1, min: 150, base: 0.3, border: 0.15, wayOnly: -0.1, perWar: 0.15, stronger: 2, strongerMult: 0.5, refusedTurns: 5 },
  aiTradeOfferAbove: 10,         // a power offers you a trade over this opinion: your own bar (it was 30)
  // Minor peoples (diplomacy-v3.md §10): a client gives men, and their kin remember what you do to them.
  levyEvery: 10,                 // Call their men: a client's band, once every this many turns…
  levyLoyalty: 10,               //   …for this much of its loyalty, and no gold; tier I/II/III by its stage
  clientBandPriceMult: 0.5,      // its band on your markets: this share of the price, and no unrest
  kinFadePerTurn: 0.2,           // a culture's standing drifts back toward 0 by this a turn (a point every 5)
  // A people you gave a town back to, and it alone (bug list D11): this share off what Demand and Sponsor ask of you,
  // fading to nothing over so many turns; another town given back starts it again.
  restoredCut: 0.25, restoredTurns: 20,
  // Your deeds toward a people, to its whole culture's standing (−100..+100); Demand's bar and Sponsor's price
  // for that culture × (1 − standing / 100).
  // What a subject's army does (js/subjects-army.js, docs/features/Implemented/subjects-at-war.md). A client's army at full strength:
  // base, a unit and its tier a city, and rankUnits at its rank; its men its rank's tier, a unit a turn, a new army
  // raiseAfter turns after the last is gone. reach: how many provinces from its land it goes, by rank (a vassal anywhere).
  // attackLoyalty: what an order to attack costs, by rank. Under loyalty it takes none. An attack is given up after attackTurns.
  subjectArmy: { base: 5, rankUnits: [0, 2, 4], raiseAfter: 3, reach: [1, 3, 99], attackLoyalty: [5, 3, 0], loyalty: 35, attackTurns: 12 },
  // What a subject is worth, and what keeps it (js/subjects-bond.js). tribute: the share of what its cities earn, by its
  // rank; tax: the switch — its share of that, and the loyalty it moves a turn; exemptMult: exempt from war, its tribute
  // × this, and exemptBack the loyalty it costs to call it back. strength: your subjects' strength together as a share of
  // yours, from where each of them feels it a turn. works: what each building you raise in its city gives. Arming it:
  // armPrice a unit, armMax at most at once. A city of yours granted: grantLoyalty; one taken with its help and kept: −prizeKept.
  subjectBond: { tribute: { client: [0.15, 0.20, 0.25], vassal: [0.10, 0.15, 0.20] },
    tax: { low: { k: 0.5, loyalty: 1 }, normal: { k: 1, loyalty: 0 }, high: { k: 1.5, loyalty: -1 } },
    exemptMult: 2, exemptBack: 10, strength: [[0.6, -1], [1.2, -2]],
    works: { market: 3, barracks: 2, temple: 1 }, armPrice: 40, armMax: 5, grantLoyalty: 20, prizeKept: 5 },
  kinDeeds: { sack: -15, occupy: -5, integrate: 0, restore: 10, demand: -5, stageUp: 5, release: 10, pleaAnswered: 5, pleaRefused: -5, guarantee: 5 },
};
window.DIPLOMACY_CONSTANTS = DIPLOMACY_CONSTANTS;

// ── §22b · ESPIONAGE — the agents (js/espionage.js, docs/features/Implemented/espionage-rework.md) ──
// Every number is a starting point, unmeasured (espionage-rework.md §5).
const ESPIONAGE_CONSTANTS = {
  agentCost: 90,                 // recruit price
  agentCap: 2,                   // agents in service
  // An agent in place may be caught at each turn's end: base, + a wall level, + ten men of the
  // garrison, capped; × politics spyDetectionMult × the agent's rank.
  catchBase: 0.03, catchPerFort: 0.02, catchPerTenMen: 0.01, catchCap: 0.25,
  rankOps: [2, 5],               // operations come through → Veteran, Master
  rankMult: [1, 0.75, 0.5],      // risk × by rank
  ops: {
    sabotage:  { cost: 90,  risk: 0.20 },              // 2–3 of the garrison lost
    undermine: { cost: 110, risk: 0.25, turns: 2 },    // the walls a level lower until repaired
    stir:      { cost: 70,  risk: 0.15, disquiet: 25 },
    forge:     { cost: 100 },                          // its risk a turn: DIPLOMACY_CONSTANTS.forgeClaimDetect
  },
  disquietFade: 5,               // a turn
  disquietUnsettled: 50,         // from here the garrison stops growing and the income halves
  disquietRevolt: 100,
  // The AI's agents in your cities: caught by your walls and garrison.
  aiCatchBase: 0.10, aiCatchPerFort: 0.08, aiCatchPerTenMen: 0.03, aiCatchCap: 0.6,
  scoutHostCost: 50, scoutHostRisk: 0.12,
};
window.ESPIONAGE_CONSTANTS = ESPIONAGE_CONSTANTS;

// ── §23 · DIFFICULTY (Easy / Normal / Hard) ────────────────────────────────
// Chosen once at campaign start, locked for the run (see js/difficulty.js).
// Each level has an `ai` override block (keys copied onto window.AI_BALANCE by
// applyDifficulty — every AI consumer reads that object live) and a `player`
// block with two dials applied at the income + unrest funnels.
//
// NORMAL IS A DELIBERATE NO-OP: empty `ai` block + all-1.0 player dials, so
// Normal reproduces exactly the balance that ships today. Only Easy/Hard bend
// the curve. Numbers are playtest-tunable; Hard was tuned "nastier" per the
// L2 sign-off (see docs/features/Implemented/difficulty-settings.md).
const DIFFICULTY_CONSTANTS = {
  easy: {
    // AI-decision-smarts dials soften on Easy (combat/prowess/boldness down,
    // costs back to full, smaller garrison floor). Normal is the baseline
    // in _AI_BALANCE, so only the deltas from it are listed here.
    ai: { greatPowerIncomeMult: 0.70, tribeIncomeMult: 0.70,
          warDeclBase: 0.18, warDeclAggr: 0.30, maxHosts: 3,
          aiCombatMult: 1.00, aiGeneralProwess: 0.6, aiBoldness: 0.85, aiAnswerExtra: 3,
          aiRecruitCostMult: 1.00, aiBuildCostMult: 1.00,
          rearGarrisonFloor: 4, huntWeaknessBonus: 1.4 },
    player: { incomeMult: 1.15, unrestMult: 0.80 },
  },
  normal: {
    ai: {},                                   // AI_BALANCE defaults untouched (now carry teeth)
    player: { incomeMult: 1.00, unrestMult: 1.00 },
  },
  hard: {
    // AI-decision-smarts dials sharpen on Hard (combat/prowess/boldness up,
    // cheaper recruit/build, bigger concentration + garrison).
    ai: { greatPowerIncomeMult: 1.15, tribeIncomeMult: 1.15,   // AI richer than baseline
          warDeclBase: 0.48, warDeclAggr: 0.55, maxHosts: 7,
          aiCombatMult: 1.20, aiGeneralProwess: 1.4, aiBoldness: 1.20, aiAnswerExtra: -1,
          aiRecruitCostMult: 0.70, aiBuildCostMult: 0.75,
          maxConcentratedHosts: 3, rearGarrisonFloor: 6, huntWeaknessBonus: 2.4 },
    player: { incomeMult: 0.80, unrestMult: 1.40 },
  },
};
window.DIFFICULTY_CONSTANTS = DIFFICULTY_CONSTANTS;
