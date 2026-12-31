// ─────────────────────────────────────────────────────────────────────────────
// data-flavour.js — the faction flavour registry (docs/features/Implemented/faction-flavour.md).
//
// What a faction calls its things, how its generals are named and drawn, which
// faction-only systems it runs. II.flavour.of(fid) (flavour.js) resolves an entry as
//
//   default  ←  cultures[FACTION_DATA[fid].culture]  ←  factions[fid]
//
// Objects merge key by key; strings and arrays replace. `default` is neutral — never
// Rome — so a faction with no entry of its own reads plain words, and a new faction
// is covered by its culture the day it gets a FACTION_DATA row.
//
// Rome's entry is today's text, word for word: Rome reads exactly as it did before
// the registry existed.
//
// Pure data. Loads after data-game.js.
// ─────────────────────────────────────────────────────────────────────────────

const FACTION_FLAVOUR = {
  default: {
    terms: {
      // adj: the people as an adjective ('Roman'). Every culture has one; read it through
      // II.flavour.adj(), which says 'your' for an identity with none.
      // The body that answers to the ruler: 'the Senate'. And its displeasure as a whole
      // phrase, verb agreeing ('the Companions disapprove').
      // Under the people's standard, for the chronicle's milestones ('10 provinces under the eagle').
      underBanner: 'under your banner',
      council: 'the council',
      councilDisapproves: 'the council disapproves',
      // Where word of the realm's affairs arrives: 'the Forum'.
      forum: 'the capital',
      // A field army, and armies; a company of it; its line soldiers, as the help names them.
      army: 'Army',
      armies: 'Armies',
      cohort: 'company',
      soldiers: 'Spearmen',
      // The client ladder's three stages (diplomacy-subjects.js).
      subjects: { amicus: 'Friend', socius: 'Ally', civitas: 'Integrated', admit: 'Integrate them' },
      envoy: 'Envoy',
      // What asking a power costs (diplomacy-v3.md §11.1); and the bond sealed with one: its verb, the reason it
      // gives them to think well of you, and the one when you go to war on them.
      influence: 'Influence',
      bond: { verb: 'Royal marriage', made: 'Bound by a royal marriage', broken: 'They broke the marriage bond' },
      // Who reads the omens before a battle (seer), before a sea battle (seaSeer), the
      // body of them (seers), and the act (augury).
      seer: 'the seer',
      seaSeer: 'the seer',
      seers: 'seers',
      augury: 'divination',
      auguries: 'Omens read',     // the end-of-campaign count of them
      omenTitle: 'Omens',         // the omen wheel's heading
      // A settlers' colony, and the action that founds one.
      colony: 'Colony',
      colonyVerb: 'Found a colony',
      // One of your agents, before its name (espionage.js): 'Agent Lucius'.
      agent: 'Agent',
      // The end of the campaign: the headline won / lost, and the last line of a win.
      endWin: 'Victory!',
      endLose: 'The Realm Falls...',
      endWinLine: 'A new empire is born!',
      // The assimilation system (region.romanization) — its name, adjective and participle.
      assimilation: { noun: 'Assimilation', adj: 'Integrated', past: 'integrated', verb: 'integrates' },
      // A general's command title by level: 1–2, 3–4, 5–6, 7–8.
      ranks: ['Commander', 'General', 'High General', 'Warlord'],
      // An admiral's title by level, as `ranks` is a general's (generalCommandTitle, sea).
      seaRanks: ['Ship Captain', 'Squadron Captain', 'Admiral', 'High Admiral'],
      // A warship's class by tier (I–III), and what its people's ships do best (the battle HUD, the ship's panel). Read by the
      // ship's people (II.navies.of): a prize keeps its builder's words.
      shipClasses: ['Bireme', 'Trireme', 'Quinquereme'],
      navyStyle: '',
    },
    namePool: 'default',          // GENERAL_NAME_POOLS key when the faction has no pool of its own
    namedPortraits: {},           // a named general (lower-case, single-spaced) → a named bust (general-portraits.js)
    omens: {},                    // { id: { label, flavour } } over OMENS / NAVAL_OMENS (the mechanics stay theirs)
    buildings: {},                // { id: { name, flavour: [per tier] } } over BUILDING_CATALOG
    formations: ['standard', 'wedge'],   // what the player may order (FORMATION_INFO ids); the third is the signature
    modules: [],                  // faction-only systems it runs (II.flavour.has): senate, punicOpening, and the
                                  // each council's story (politics-arcs.js), under its first arc's name: jealousy
                                  // (Parthia), barcid, druidsBan, nativeRevolt (Egypt), acclaim (Macedon), greekOrPersian
    knownWorld: null,             // KNOWN_WORLD key: the coasts charted at campaign start (none → owned land + one ring)
    // Hiring a band (armies.js mercHireRule): the unrest it stirs at home, its price, and the price
    // of a band of one's own people. The Hellenistic courts hired as a matter of course.
    mercs: { unrest: 0, costMult: 1, kinCostMult: 1 },
    // The welcome Notice that opens a campaign (intro.js showWelcomePopup): to whom, the title line, a letter from
    // the faction's own people on the day you take power, who wrote it, and the button. A faction without its own
    // reads this, with no letter.
    pitch: '',   // its campaign in a line (each faction's own)
    welcome: { to: 'Welcome to Imperium Invictum', title: 'Your realm awaits its commander.', letter: '', from: '', go: 'March Forth' },
  },

  cultures: {
    // Mercs: a citizen levy's distrust of foreign swords — the rule every faction paid until 2026-10-31.
    italic:   { namePool: 'italic',   terms: { seer: 'the haruspex', seaSeer: 'the augur', seers: 'augurs', augury: 'augury', omenTitle: 'Auspicia', adj: 'Italic' }, formations: ['standard', 'wedge', 'testudo'], mercs: { unrest: 3 },
      // its rite before battle, borrowed: Rome's auspices (omen-visuals.md §19)
      omenRite: 'chickens', camp: 'castra' },
    greek:    { formations: ['standard', 'wedge', 'phalanx'], namePool: 'greek',    terms: { seer: 'the seer', seaSeer: 'the seer', seers: 'seers', augury: 'sacrifice', omenTitle: 'Sphagia', adj: 'Greek', influence: 'Prestige', assimilation: { noun: 'Hellenization', adj: 'Hellenic', past: 'hellenized', verb: 'hellenizes' },
                subjects: { amicus: 'Philos', socius: 'Symmachos', civitas: 'Politeia', admit: 'Grant the politeia' } },
      // its rite before battle, borrowed: a Greek army sacrificed at the line (Xenophon; Plataea) (omen-visuals.md §19)
      omenRite: 'sphagia', camp: 'line' },
    // Mercs: Carthage fought its wars with hired men — the market's best customer pays less.
    punic:    { formations: ['standard', 'wedge', 'crescent'], namePool: 'carthage', terms: { seer: 'the priest of Baal', seaSeer: 'the priest of Melqart', seers: 'priests', augury: 'sacrifice', omenTitle: 'The Sacrifice', adj: 'Punic', assimilation: { noun: 'Punicization',  adj: 'Punic',    past: 'punicized', verb: 'punicizes' } },
                mercs: { costMult: 0.9 },
      // its rite before battle, borrowed: Carthage's gods (omen-visuals.md §19)
      omenRite: 'smoke', camp: 'punic' },
    // Mercs: a chief takes a kindred warband for less.
    celtic:   { formations: ['standard', 'wedge', 'shieldwall'], namePool: 'celtic',   terms: { seer: 'the druid', seaSeer: 'the druid', seers: 'druids', augury: 'druid-lore', omenTitle: 'The Druids Speak', adj: 'Celtic', influence: 'Renown', assimilation: { noun: 'Celticization', adj: 'Celtic',   past: 'celticized', verb: 'celticizes' },
                bond: { verb: 'Exchange hostages', made: 'Hostages exchanged', broken: 'They abandoned their hostages' } },
                mercs: { kinCostMult: 0.85 },
      // its rite before battle, borrowed: the Celtic war-band in its wagon ring (omen-visuals.md §19)
      omenRite: 'hare', camp: 'wagons', seaCamp: 'beach' },
    eastern:  { formations: ['standard', 'wedge', 'feint'], namePool: 'parthia',  terms: { seer: 'the magus', seaSeer: 'the magus', seers: 'magi', augury: 'fire-reading', omenTitle: 'The Sacred Fire', adj: 'Eastern', influence: 'Glory' },
      // its rite before battle, borrowed: the fire cult (Strabo's fire temples) (omen-visuals.md §19)
      omenRite: 'fire', camp: 'horselines', seaCamp: 'beach' },
    iberian:  { formations: ['standard', 'wedge', 'feint'], namePool: 'iberian', terms: { seer: 'the seer', seaSeer: 'the seer', seers: 'seers', augury: 'sacrifice', omenTitle: 'The Sacrifice', adj: 'Iberian' },
      // its rite before battle, borrowed: the Lusitanians read the victim's entrails (Strabo) (omen-visuals.md §19)
      omenRite: 'sphagia', camp: 'wagons', seaCamp: 'beach', seerLook: 'iberian' },
    numidian: { formations: ['standard', 'wedge', 'feint'], namePool: 'numidian', terms: { seer: 'the priest of Baal Hammon', seaSeer: 'the priest', seers: 'priests', augury: 'sacrifice', omenTitle: 'The Sacrifice', adj: 'Numidian' },
      // its rite before battle, borrowed: Baal Hammon's priests; horsemen in tents (omen-visuals.md §19)
      omenRite: 'smoke', camp: 'horselines', seaCamp: 'beach', seerLook: 'numidian' },
    germanic: { formations: ['standard', 'wedge', 'shieldwall'], namePool: 'germanic', terms: { seer: 'the seeress', seaSeer: 'the seeress', seers: 'seeresses', augury: 'lot-casting', omenTitle: 'The Seeress Speaks', adj: 'Germanic' },
      // its rite before battle, borrowed: the wagon fort (the Cimbri); a seeress (Tacitus) (omen-visuals.md §19)
      omenRite: 'hare', camp: 'wagons', seaCamp: 'beach', seerLook: 'seeress' },
    illyrian: { formations: ['standard', 'wedge', 'shieldwall'], namePool: 'illyrian', terms: { seer: 'the seer', seaSeer: 'the seer', seers: 'seers', augury: 'sacrifice', omenTitle: 'The Sacrifice', adj: 'Illyrian' },
      // its rite before battle, borrowed: sacrifice before battle, as their Greek neighbours (omen-visuals.md §19)
      omenRite: 'sphagia', camp: 'wagons' },
    dacian:   { formations: ['standard', 'wedge', 'shieldwall'], namePool: 'dacian', terms: { seer: 'the priest of Zalmoxis', seaSeer: 'the priest', seers: 'priests', augury: 'star-reading', omenTitle: 'The Stars of Zalmoxis', adj: 'Dacian' },
      // its rite before battle, borrowed: Deceneus taught them the stars (Jordanes) (omen-visuals.md §19)
      omenRite: 'comet', camp: 'wagons', seaCamp: 'beach', seerLook: 'dacian' },
    // campaign map v3 (docs/features/Implemented/new-cultures.md): the steppe's and the desert's feint, the Caucasus' great shields
    steppe:    { formations: ['standard', 'wedge', 'feint'], namePool: 'steppe', terms: { seer: 'the soothsayer', seaSeer: 'the soothsayer', seers: 'soothsayers', augury: 'rod-reading', omenTitle: 'The Soothsayers', adj: 'Steppe' },
      // its rite before battle, borrowed: Scythian soothsayers read bundles of rods (Herodotus) (omen-visuals.md §19)
      omenRite: 'fire', camp: 'horselines', seaCamp: 'beach', seerLook: 'soothsayer' },
    caucasian: { formations: ['standard', 'wedge', 'shieldwall'], namePool: 'caucasian', terms: { seer: 'the magus', seaSeer: 'the magus', seers: 'magi', augury: 'fire-reading', omenTitle: 'The Sacred Fire', adj: 'Caucasian' },
      // its rite before battle, borrowed: the fire came from Persia (omen-visuals.md §19)
      omenRite: 'fire', camp: 'horselines', seaCamp: 'beach' },
    // the Nile's towns (docs/features/egyptian-culture.md): the great shields; Egypt the power, a Greek court, has its own
    egyptian:  { formations: ['standard', 'wedge', 'shieldwall'], namePool: 'egyptian', terms: { seer: 'the priest of Amun', seaSeer: 'the priest of Isis', seers: 'priests', augury: 'oracle', omenTitle: 'The Oracle of Amun', adj: 'Egyptian' },
      omenRite: 'barque', camp: 'shrine', seaCamp: 'beach' },
    arab:      { formations: ['standard', 'wedge', 'feint'], namePool: 'arab', terms: { seer: 'the kahin', seaSeer: 'the kahin', seers: 'kahins', augury: 'sacrifice', omenTitle: 'The Sacred Stones', adj: 'Arab' },
      // its rite before battle, borrowed: their sacred standing stones (omen-visuals.md §19)
      omenRite: 'smoke', camp: 'horselines', seaCamp: 'beach', seerLook: 'kahin' },
  },

  factions: {
    rome: {
      // its campaign in a line: the campaign's end lists every people by it (endturn-screen.js)
      pitch: 'One call for help from Sicily, and you are at war with Carthage.',
      welcome: {
        to: 'To the Consul of the Republic',
        title: 'The Roman Republic calls you to lead her legions.',
        letter: 'Tarentum’s citadel is ours. Pyrrhus’s captain sailed home with his life and little else, and the spoils will bring the Anio’s water to the city. All Italy south of the Senones now answers to Rome — but answering is not obeying. Bind the allies, watch the Gauls beyond Ancona, and mark the strait at Rhegion: Carthage and Syracuse both say Sicily is theirs.',
        from: 'The Senate, in the Curia Hostilia',
        go: 'Take the Fasces',
      },
      terms: {
        adj: 'Roman',
        underBanner: 'under the eagle',
        council: 'the Senate',
        councilDisapproves: 'Senate disapproves',
        forum: 'the Forum',
        army: 'Legion',
        armies: 'Legions',
        cohort: 'cohort',
        soldiers: 'Legionaries',
        subjects: { amicus: 'Amicus', socius: 'Socius', civitas: 'Civitas', admit: 'Grant citizenship' },
        envoy: 'Legatus',
        influence: 'Auctoritas',
        bond: { verb: 'Exchange hostages', made: 'Hostages exchanged', broken: 'They abandoned their hostages' },
        seer: 'the haruspex',
        seaSeer: 'the augur',
        seers: 'augurs',
        augury: 'augury',
        auguries: 'Auguries',
        omenTitle: 'Auspicia',
        colony: 'Colonia',
        colonyVerb: 'Found a Roman colony',
        agent: 'Speculator',
        endWin: 'Victoria!',
        endLose: 'Roma Cadit...',
        endWinLine: 'The Republic becomes an Empire!',
        assimilation: { noun: 'Romanization', adj: 'Roman', past: 'romanized', verb: 'romanizes' },
        ranks: ['Legate', 'General of the Legions', 'Imperator', 'Dux Exercituum'],
        seaRanks: ['Trierarchus', 'Navarchus', 'Praefectus Classis', 'Praefectus Orae Maritimae'],
        navyStyle: 'Boarders',
      },
      omens: {
        eagles_east: { flavour: 'Eagles fly east, toward the enemy. Jupiter is with us.' },
        clear_liver: { flavour: 'The haruspex finds the liver clean and whole. The gods accept the offering.' },
        swift_omen: { label: 'Swift augury' },
        dark_liver: { flavour: 'The liver is dark and spotted. The haruspex looks away.' },
        raven_west: { flavour: 'A raven flies west, toward the dead. Pluto is calling.' },
        dropped_eagle: { flavour: 'The aquilifer stumbles at the gate and drops the eagle.' },
        lightning_clear: { flavour: 'Lightning out of a clear sky. Jupiter is awake, but for whom?' },
        divided_omen: { flavour: 'The augurs read the signs both ways: a great victory, or a great loss.' },
        sea_dolphins: { flavour: 'Dolphins race the bow. Neptune swims with us, and the enemy sees it.' },
        sea_neptune: { label: 'Neptune’s blessing' },
      },
      buildings: {
        barracks: { flavour: ['Drill yards and barrack blocks — the legion begins here.'] },
        stable:   { flavour: ['Remounts, farriers, and the smell of the turma.'] },
        aqueduct: { name: 'Aqueduct' },
        basilica: { name: 'Basilica' },
        forum:    { name: 'Forum', flavour: ['The heart of public life — the Republic argues here.'] },
      },
      modules: ['senate', 'punicOpening'],
      omenRite: 'chickens',         // the augury's rite (omen-rites-art.js, F6) …
      camp: 'castra',               // … in the camp a field battle opens in (omen-camp-art.js)
      omenLines: {                  // the general's line after the sign (omen-camp.js)
        good: 'The chickens have eaten. To the line!',
        bad: 'Then they can eat after we win. To the line!',
        weird: 'Make of it what you will. To the line!',
        none: 'Put the cage away. The line is ready.',
      },
      wallOmenLines: {              // on its own walls, holding them against a storm (omen-camp-walls.js)
        good: 'The chickens have eaten. To the walls!',
        bad: 'Then they can eat after we hold. To the walls!',
        weird: 'Make of it what you will. To the walls!',
        none: 'Put the cage away. The walls are manned.',
      },
      knownWorld: 'rome',
      namedPortraits: { 'gaius julius caesar': 'caesar', 'gaius iulius caesar': 'caesar' },
      // Its dispatches in its own voice (events-v2.md §11.3; diplomacy.js _diploVoice): by kind, the variant by the deal's term or the demand.
      dispatches: {
        tribute_demand: { title: 'Stipendium', latin: 'Tribute for Rome',
          text: 'The Senate and People of Rome require {gold} Au of you, as a mark of respect for the Roman people’s majesty. Refused, it will be collected by a consul.' },
        ai_peace_demand: { title: 'Leges Pacis', latin: 'Rome’s Price for Peace',
          text: {
            cede: 'The Senate has decreed it: {town}, handed over to the Roman people. Until then, the legions stay in the field.',
            reparations: 'The Senate has decreed it: {gold} Au, paid to the Roman people. Until then, the legions stay in the field.',
          } },
        peace_counter_offer: { title: 'Pax Oblata', latin: 'Rome Offers Peace',
          text: {
            cede: 'Rome does not sue for peace; it offers it. The Senate will yield {town}.',
            reparations: 'Rome does not sue for peace; it offers it. The Senate will pay reparations.',
            white: 'Rome does not sue for peace; it offers it. Peace without terms.',
          } },
        ultimatum: { title: 'Clarigatio', latin: 'The Fetials Demand Redress',
          text: {
            pay: '“Hear, Jupiter; hear, you borders.” The fetials stand at your frontier and demand {gold} Au in tribute for the Roman people, or war.',
            cede: '“Hear, Jupiter; hear, you borders.” The fetials stand at your frontier and demand {town} for the Roman people, or war.',
            release: '“Hear, Jupiter; hear, you borders.” The fetials stand at your frontier and demand that {subject} go free, or war.',
          } },
        alliance_offer: { title: 'Societas', latin: 'Rome Proposes an Alliance',
          text: 'The Senate offers {player} an alliance on the old terms: the same friends and the same enemies, and each to come to the other’s defence.' },
        trade_offer: { title: 'Commercium', latin: 'The Right of Trade',
          text: 'The Senate grants your merchants the right of trade in Roman markets.' },
        nap_offer: { title: 'Fides', latin: 'Rome Gives Its Word',
          text: 'The Senate swears before Jupiter that Rome and {player} will not make war on each other.' },
        envoy_gift: { title: 'Munera', latin: 'Gifts from the Senate',
          text: 'Roman envoys bring what the Senate gives its friends: a gold bowl, an ivory staff and a purple-bordered toga.' },
        border_incident: { title: 'Rixa in Finibus', latin: 'A Brawl on the Border',
          text: 'A Roman patrol and one of yours have fought on the border, and there are dead on both sides. The Senate has been assured its men stood on Roman ground.' },
        carve_up: { title: 'Bellum Commune', latin: 'A Common War',
          text: 'The Senate proposes that Rome and {player} make war on {target} from two sides, each keeping the lands it takes first.' },
      },
    },
    // The six below: docs/features/Implemented/flavour-<id>.md (gaul → flavour-gaul.md, pontic →
    // flavour-pontic.md), agreed with the user 2026-10-23.
    carthage: {
      // its campaign in a line: the campaign's end lists every people by it (endturn-screen.js)
      pitch: 'An empire held together by its fleet.',
      welcome: {
        to: 'To the Suffete of the Year',
        title: 'The counting-houses of Carthage open their ledgers for you.',
        letter: 'The year’s silver is counted, and the count is good. Our garrison holds Panormus and the island’s west; Syracuse holds the east and forgets nothing. Gadir, beyond the Pillars, keeps faith, and behind Gadir lie the silver hills of Iberia. Rome, fresh from Tarentum, swears our ships came there to aid her enemies. Let her swear. Coin outlasts oaths.',
        from: 'The Council of Elders',
        go: 'Set Sail',
      },
      terms: {
        adj: 'Carthaginian',
        underBanner: 'under the sign of Tanit',
        council: 'the Council of Elders',
        councilDisapproves: 'the Council of Elders disapproves',
        forum: 'the citadel',
        cohort: 'contingent',
        soldiers: 'Libyans',
        subjects: { amicus: 'Tributary', socius: 'Allied Kingdom', civitas: 'Libyphoenician', admit: 'Admit as Libyphoenicians' },
        seer: 'the priest of Baal',
        seaSeer: 'the priest of Melqart',
        seers: 'priests',
        augury: 'sacrifice',
        auguries: 'Sacrifices',
        omenTitle: 'The Sacrifice',
        colony: 'New City',
        colonyVerb: 'Found a new city',
        endWin: 'The Sea Is Ours!',
        endWinLine: 'The Middle Sea is a Punic lake!',
        endLose: 'The New City burns...',
        ranks: ['Captain', 'General', 'High General', 'Shofet'],
        seaRanks: ['Ship Captain', 'Trierarch', 'Navarch', 'Lord of the Cothon'],
        navyStyle: 'Rams',
      },
      omens: {
        eagles_east:        { label: 'The crescent of Tanit', flavour: 'The new moon rises over the camp. Tanit is with us.', iconClass: 'omen-ico--tanit-crescent' },
        clear_liver:        { label: 'A clean sacrifice', flavour: 'The victim dies quietly and its entrails are clean. Baal accepts it.' },
        morning_thunder:    { label: 'Baal’s thunder', flavour: 'Baal Hammon thunders over the enemy’s camp. They heard it too.' },
        sacred_fire_steady: { label: 'Melqart’s fire', flavour: 'Melqart’s fire burns tall and steady on the altar.' },
        swift_omen:         { label: 'A fair wind', flavour: 'Gulls fly inland on a sea wind. The gods have made up their minds.' },
        snake_at_altar:     { label: 'A dead dove', flavour: 'One of Tanit’s doves falls dead at the altar.', iconClass: 'omen-ico--dead-dove' },
        dark_liver:         { label: 'A spoiled sacrifice', flavour: 'The victim struggles and its entrails are black. The priest turns away.' },
        raven_west:         { label: 'Vultures to the west', flavour: 'Vultures fly west, toward the land of the dead.' },
        dropped_eagle:      { label: 'Wet slings', flavour: 'Night rain has soaked the Balearic slingers’ cords.', iconClass: 'omen-ico--wet-slings' },
        cold_altar:         { label: 'The incense dies', flavour: 'The incense smoulders and goes out on the altar.' },
        lightning_clear:    { label: 'Fire from a clear sky', flavour: 'Lightning out of a clear sky. Baal Hammon is restless.' },
        divided_omen:       { label: 'Tanit’s two faces', flavour: 'The priests read the victim two ways: Tanit’s favour, or her anger.' },
      },
      omenRite: 'smoke',            // the incense on the altar, the twelve stelae (omen-rites-art.js, F6) …
      camp: 'punic',                // … in a camp of many peoples (omen-camp-art.js)
      omenLines: {                  // the general's line after the sign (omen-camp.js)
        good: 'Baal has answered. To your lines!',
        bad: 'Then we win without his blessing. To your lines!',
        weird: 'Let the priests argue. To your lines!',
        none: 'Let the fire be, priest. The army is ready.',
      },
      wallOmenLines: {              // on its own walls, holding them against a storm (omen-camp-walls.js)
        good: 'Baal has answered. To the walls!',
        bad: 'Then we hold without his blessing. To the walls!',
        weird: 'Let the priests argue. To the walls!',
        none: 'Let the fire be, priest. The walls are manned.',
      },
      buildings: {
        barracks: { name: 'Mercenary Camp', flavour: ['Libyans, Iberians, Gauls and Greeks, drilled to Punic orders.'] },
        market:   { name: 'Emporium', flavour: ['Purple cloth, ivory, silver and wine change hands at the quay.',
          'Warehouses fill with tin from the Atlantic and gold from beyond the desert.',
          'Punic shekels set the price of goods from Gades to Tyre.'] },
        temple:   { name: 'Temple of Tanit', flavour: ['Tanit and Baal Hammon, the city’s lady and lord.',
          'Rows of stelae, each carved with Tanit’s sign, fill the sacred precinct.',
          'A great sanctuary — captains vow a share of their cargo here before they sail.'] },
        aqueduct: { name: 'Cisterns', flavour: ['Vaulted cisterns hold the winter rains for the dry months.'] },
        basilica: { name: 'Hall of Judges', flavour: ['The judges of the Hundred and Four sit here.'] },
        forum:    { name: 'Council House', flavour: ['Where the elders meet and the people’s assembly is called.'] },
        harbor:   { name: 'Cothon', flavour: ['The great round war-harbour, its island the admiral’s tower.',
          'Ship-sheds ring the basin; every hull can be hauled up dry.',
          'Two hundred and twenty ship-sheds, each fronted by Ionic columns.'] },
      },
      knownWorld: 'carthage',
      modules: ['barcid'],
      dispatches: {
        tribute_demand: { title: 'Carthage Presents Its Account',
          text: 'The suffetes have entered {gold} Au against your name, the price of the city’s goodwill. Unpaid accounts are collected by Carthage’s hired armies.' },
        ai_peace_demand: { title: 'Carthage Names Its Price',
          text: {
            cede: 'The Elders have reckoned the cost of this war and settled on {town}. It comes cheaper to you than another year of fighting.',
            reparations: 'The Elders have reckoned the cost of this war and settled on {gold} Au. It comes cheaper to you than another year of fighting.',
          } },
        peace_counter_offer: { title: 'Carthage Cuts Its Losses',
          text: {
            cede: 'The suffetes judge this war a poor investment. They offer {town} to close it.',
            reparations: 'The suffetes judge this war a poor investment. They will pay reparations to close it.',
            white: 'The suffetes judge this war a poor investment. They propose to close it without terms.',
          } },
        ultimatum: { title: 'Carthage’s Final Offer',
          text: {
            pay: 'The suffetes do not bargain twice: {gold} Au in tribute, or Carthage will spend ten times as much on war with you.',
            cede: 'The suffetes do not bargain twice: {town}, or Carthage will spend whatever it costs to take it.',
            release: 'The suffetes do not bargain twice: set {subject} free, or Carthage will spend whatever it costs to do it for you.',
          } },
        alliance_offer: { title: 'A Partnership in War',
          text: 'The Elders propose a partnership in war: Carthage’s fleets and armies at your call, and yours at Carthage’s.' },
        trade_offer: { title: 'A Contract from Carthage',
          text: 'The merchant houses offer a contract: open markets between us.' },
        nap_offer: { title: 'A Covenant Before Baal',
          text: 'The suffetes propose a covenant sworn before Baal Hammon and Melqart: neither of us lifts a hand against the other. War between neighbours is poor business.' },
        envoy_gift: { title: 'Gifts from Carthage',
          text: 'Punic envoys arrive with purple cloth, ivory and a chest of silver. They have been told to note what you send back.' },
        border_incident: { title: 'Dead on the Punic Border',
          text: 'Carthage’s hired men and your patrol have come to blows on the border, with dead on both sides. The suffetes note that hired men cost money to replace.' },
        carve_up: { title: 'Carthage Proposes a Venture',
          text: 'The Elders propose a venture: Carthage and {player} attack {target} at once, and each keeps what it takes first.' },
      },
    },
    gaul: {
      // its campaign in a line: the campaign's end lists every people by it (endturn-screen.js)
      pitch: 'Unite Gaul, before Rome does it for you.',
      welcome: {
        to: 'To the High Chief of the Arverni',
        title: 'The Arverni have rallied their warbands behind your banner.',
        letter: 'The cattle are counted, and a hearth burns on every hill of the plateau. Gergovia stands, Lugudunon keeps the rivers, and the Volcae of Naro still send their tribute. But the Mandubii keep Alesia’s gates shut to us, the Belgae answer to no one, and the Greeks of Massilia write letters to Rome. Gaul has many kings. It has never had one voice.',
        from: 'Spoken by the druids at Gergovia',
        go: 'Sound the Carnyx',
      },
      terms: {
        adj: 'Gallic',
        underBanner: 'under the boar standard',
        council: 'the council of chiefs',
        councilDisapproves: 'the council of chiefs disapproves',
        forum: 'the chieftain’s hall',
        cohort: 'warband',
        soldiers: 'Warriors',
        subjects: { amicus: 'Client Tribe', socius: 'Sworn Ally', civitas: 'Kindred', admit: 'Admit as kin' },
        seer: 'the druid',
        seaSeer: 'the druid',
        seers: 'druids',
        augury: 'druid-lore',
        auguries: 'Druid rites',
        omenTitle: 'The Druids Speak',
        colony: 'Dunon',
        colonyVerb: 'Found a dunon',
        endWin: 'Gaul Is One!',
        endWinLine: 'From the Rhine to the Pyrenees, every tribe follows the Arverni!',
        endLose: 'The Arverni are scattered...',
        ranks: ['Champion', 'Chieftain', 'Vergobret', 'Rix'],
        seaRanks: ['Shipmaster', 'Sea Champion', 'Sea Chieftain', 'Rix of the Coasts'],
        shipClasses: ['Oak Coaster', 'Oak Ship', 'High Oak Ship'],
        navyStyle: 'Oak and sail',
      },
      omens: {
        eagles_east:        { label: 'Ravens of Lugus', flavour: 'Ravens settle on the hill. Lugus is with us.', iconClass: 'omen-ico--gaul-ravens' },
        clear_liver:        { label: 'Mistletoe on the oak', flavour: 'The druids find mistletoe on an oak. A rare and holy sign.', iconClass: 'omen-ico--gaul-mistletoe' },
        morning_thunder:    { label: 'Taranis thunders', flavour: 'Taranis thunders over the enemy’s camp at dawn.' },
        sacred_fire_steady: { label: 'The grove is still', flavour: 'Not a leaf moves in the sacred grove. The gods are listening.', iconClass: 'omen-ico--gaul-grove' },
        swift_omen:         { label: 'The hare runs sunwise', flavour: 'The druid lets a hare go and it runs with the sun. The gods have chosen.', iconClass: 'omen-ico--gaul-hare-sun' },
        snake_at_altar:     { label: 'The battle-crow', flavour: 'A crow lands on the boar standard and will not leave. The war goddess is hungry.', iconClass: 'omen-ico--gaul-battle-crow' },
        dark_liver:         { label: 'Blood in the spring', flavour: 'The sacred spring runs red. The druids say nothing.', iconClass: 'omen-ico--gaul-spring-blood' },
        raven_west:         { label: 'The hare runs widdershins', flavour: 'The hare runs against the sun. A bad sign.', iconClass: 'omen-ico--gaul-hare-widder' },
        dropped_eagle:      { label: 'The boar falls', flavour: 'The bronze boar slips off its pole as the line forms.', iconClass: 'omen-ico--gaul-boar-falls' },
        cold_altar:         { label: 'A dead hearth', flavour: 'The war council’s fire will not light.' },
        lightning_clear:    { label: 'Taranis strikes', flavour: 'Lightning out of a clear sky. Taranis is restless.' },
        divided_omen:       { label: 'The two-faced head', flavour: 'The druids read the signs two ways and argue over them.', iconClass: 'omen-ico--gaul-two-faces' },
      },
      omenRite: 'hare',             // the hare let go in the stone ring (omen-rites-art.js, F6) …
      camp: 'wagons',               // … at the edge of the oaks, inside the wagon ring (omen-camp-art.js)
      seaCamp: 'beach',             // at sea: on the dunes before sailing (omen-camp-beach.js)
      omenLines: {                  // the chief's line after the sign (omen-camp.js)
        good: 'The gods run with us! Forward!',
        bad: 'Then we take what the gods will not give. Forward!',
        weird: 'Let the druids argue. Forward!',
        none: 'Keep your hare, druid. We are ready.',
      },
      wallOmenLines: {              // on its own walls, holding them against a storm (omen-camp-walls.js)
        good: 'The gods stand on our rampart! To the walls!',
        bad: 'Then we hold what the gods will not. To the walls!',
        weird: 'Let the druids argue. To the walls!',
        none: 'Keep your hare, druid. Every man to the rampart.',
      },
      buildings: {
        barracks:   { name: 'Warriors’ Hall', flavour: ['Where the chief’s sworn men eat, boast and train.'] },
        temple:     { name: 'Sacred Grove', flavour: ['A nemeton, hung with offerings and heads of the honoured dead.',
          'A ditched enclosure — shields and swords, bent for the gods, lie in its pits.',
          'A great sanctuary where the druids of many tribes meet once a year.'] },
        aqueduct:   { name: 'Holy Spring', flavour: ['A spring-shrine whose waters heal and whose goddess listens.'] },
        basilica:   { name: 'Druids’ Court', flavour: ['The druids judge quarrels between families and tribes.'] },
        forum:      { name: 'Chieftains’ Hall', flavour: ['The council of chiefs gathers under its rafters.'] },
        trade_post: { name: 'Wine Trader', flavour: ['Amphorae come up the rivers; the chiefs pay in slaves and silver.'] },
      },
      knownWorld: 'gaul',
      modules: ['druidsBan'],
      dispatches: {
        tribute_demand: { title: 'The Arverni Want Their Due',
          text: 'The king of the Arverni has given you peace and had nothing for it. Send {gold} Au, or his warriors will come and fetch it.' },
        ai_peace_demand: { title: 'The Arverni Claim the Victory',
          text: {
            cede: 'The king of the Arverni has beaten you, and his warriors want land for it. Give him {town}, and he will take them home.',
            reparations: 'The king of the Arverni has beaten you, and his warriors want gold for it. Give him {gold} Au, and he will take them home.',
          } },
        peace_counter_offer: { title: 'Peace from the Arverni',
          text: {
            cede: 'The king of the Arverni has fought you long enough to know your worth. He gives you {town} and peace, sworn by the gods his people swear by.',
            reparations: 'The king of the Arverni has fought you long enough to know your worth. He sends gold for your dead and peace, sworn by the gods his people swear by.',
            white: 'The king of the Arverni has fought you long enough to know your worth. He offers peace and nothing more, sworn by the gods his people swear by.',
          } },
        ultimatum: { title: 'An Oath by Taranis',
          text: {
            pay: 'The king of the Arverni has sworn by Taranis before all his chiefs: you will send him {gold} Au, or his warriors will march.',
            cede: 'The king of the Arverni has sworn by Taranis before all his chiefs: you will give him {town}, or his warriors will march.',
            release: 'The king of the Arverni has sworn by Taranis before all his chiefs: you will set {subject} free, or his warriors will march.',
          } },
        alliance_offer: { title: 'The Arverni Pledge Their Spears',
          text: 'The king of the Arverni offers his spears for yours, and will drink to it at his own table: your enemies are his, and his are yours.' },
        trade_offer: { title: 'Gold from the Arverni',
          text: 'The king of the Arverni sends gold and asks trade between your people and his. A gift taken is a bond, and he will remember it.' },
        nap_offer: { title: 'The Arverni Swear Peace',
          text: 'The king of the Arverni will swear by the gods his people swear by to keep his spears out of your land, and asks the same oath of you.' },
        envoy_gift: { title: 'The Arverni Send Gifts',
          text: 'The king of the Arverni sends a gold torc, a pair of hunting hounds and a horse with a bronze-studded bridle. Among his people, a gift is a debt.' },
        border_incident: { title: 'A Cattle Raid Gone Wrong',
          text: 'Young men of the Arverni went raiding for cattle and met your patrol, and there are dead on both sides. The king answers that a young man who never raids is no man at all.' },
        carve_up: { title: 'A Great Raid',
          text: 'The king of the Arverni will fall on {target} from his side, and asks you to do the same from yours. Whoever gets there first keeps the plunder.' },
      },
    },
    egypt: {
      // its campaign in a line: the campaign's end lists every people by it (endturn-screen.js)
      pitch: 'The richest kingdom, and two kings march on Alexandria at once.',
      welcome: {
        to: 'To King Ptolemy, at Alexandria',
        title: 'The crown of the Ptolemies is yours, and a war with it.',
        letter: 'The Nile rose well, and the granaries of Memphis are full to the rafters. That is the good news. Antiochus’s army is on the coast road to Gaza, Magas of Cyrene has married his daughter and his war, and our fleet must hold Tyre, Cyprus and Crete at once. The Treasury can pay for this war. It would rather pay for its end.',
        from: 'Your dioiketes, for the Treasury',
        go: 'Set the Seal',
      },
      terms: {
        adj: 'Egyptian',
        underBanner: 'under the falcon of Horus',
        council: 'the King’s Friends',
        councilDisapproves: 'the King’s Friends disapprove',
        forum: 'the palace',
        soldiers: 'Phalangites',
        subjects: { amicus: 'Tributary', socius: 'Royal Ally', civitas: 'Nome', admit: 'Enrol in the nomes' },
        seer: 'the priest of Amun',
        seaSeer: 'the priest of Isis',
        seers: 'priests',
        augury: 'oracle',
        auguries: 'Oracles sought',
        omenTitle: 'The Oracle of Amun',
        colony: 'Cleruchy',
        colonyVerb: 'Settle a cleruchy',
        endWin: 'Pharaoh Eternal!',
        endWinLine: 'The Two Lands and the sea bow to the house of Ptolemy!',
        endLose: 'The house of Ptolemy falls...',
        assimilation: { noun: 'Egyptianization', adj: 'Egyptian', past: 'egyptianized', verb: 'egyptianizes' },
        ranks: ['Hegemon', 'Strategos', 'Epistrategos', 'Strategos Autokrator'],
        seaRanks: ['Trierarch', 'Archikybernetes', 'Navarch', 'Nesiarch'],
        navyStyle: 'Engines',
      },
      omens: {
        eagles_east:        { label: 'The falcon of Horus', flavour: 'A falcon rises with the sun. Horus leads the king’s army.', iconClass: 'omen-ico--egypt-falcon' },
        clear_liver:        { label: 'A good flood', flavour: 'The Nile flooded high and kind this year. The gods bless the land.', iconClass: 'omen-ico--egypt-flood' },
        morning_thunder:    { label: 'Set’s wind', flavour: 'Set’s dust storms whirl through the enemy’s camp.', iconClass: 'omen-ico--egypt-set-wind' },
        sacred_fire_steady: { label: 'The temple lamps', flavour: 'The lamps before the god burn steady all night.' },
        swift_omen:         { label: 'The ibis of Thoth', flavour: 'An ibis crosses the river. Thoth has already written the outcome.', iconClass: 'omen-ico--egypt-ibis' },
        snake_at_altar:     { label: 'Locusts', flavour: 'Locusts darken the sky over the camp, like the plagues of old.', iconClass: 'omen-ico--egypt-locusts' },
        dark_liver:         { label: 'The Apis turns away', flavour: 'The sacred Apis bull turns away from the priest’s hand.', iconClass: 'omen-ico--egypt-apis' },
        raven_west:         { label: 'Jackals in the west', flavour: 'Jackals howl from the western desert, the land of the dead.', iconClass: 'omen-ico--egypt-jackal' },
        dropped_eagle:      { label: 'Sand in the strings', flavour: 'The desert wind has blown sand into every bowstring.', iconClass: 'omen-ico--egypt-sand-bow' },
        cold_altar:         { label: 'The myrrh dies', flavour: 'The myrrh smoulders and goes out before the god.' },
        lightning_clear:    { label: 'Rain on Thebes', flavour: 'Rain falls on Thebes. The priests have never seen it before.', iconClass: 'omen-ico--egypt-rain' },
        divided_omen:       { label: 'Horus and Set', flavour: 'The signs can be read for Horus or for Set.' },
      },
      omenRite: 'barque',           // Amun's barque carried along the sherds (omen-rites-egypt.js, F6) …
      camp: 'shrine',               // … before the god's shrine-tent, among palms (omen-camp-egypt.js)
      seaCamp: 'beach',             // at sea: on the quay before sailing (omen-camp-beach.js)
      omenLines: {                  // the general's line after the sign (omen-camp.js)
        good: 'Amun has chosen the king. To your lines!',
        bad: 'Then the king’s spears will answer for him. To your lines!',
        weird: 'Let the priests read it at their leisure. To your lines!',
        none: 'Leave the god in his shrine, prophet. The army is ready.',
      },
      wallOmenLines: {              // on its own walls, holding them against a storm (omen-camp-walls.js)
        good: 'Amun has chosen the king. To the walls!',
        bad: 'Then the king’s spears will answer for him. To the walls!',
        weird: 'Let the priests read it at their leisure. To the walls!',
        none: 'Leave the god in his shrine, prophet. The walls are manned.',
      },
      buildings: {
        temple:   { name: 'Temple of Serapis', flavour: ['The Ptolemies’ god, Greek and Egyptian at once.',
          'A pylon gate before a Greek colonnade; the old priests and the new rites share one court.',
          'A Serapeum to rival Alexandria’s — the sick sleep in its halls to dream a cure.'] },
        aqueduct: { name: 'Irrigation Canals', flavour: ['New canals carry the flood further into the desert.'] },
        granary:  { name: 'Royal Granary', flavour: ['The grain of the Two Lands, counted by the king’s scribes.'] },
        basilica: { name: 'Hall of Judges', flavour: ['Greek and Egyptian judges, each for their own.'] },
        forum:    { name: 'Royal Quarter', flavour: ['Palaces, gardens and the offices of the king’s Friends.'] },
        harbor:   { name: 'Great Harbour', flavour: ['Moles and quays in the shadow of a lighthouse.',
          'Grain ships of the Two Lands load here for every port of the sea.',
          'The royal dockyards, where the king’s great “twenties” and “thirties” are laid down.'] },
      },
      knownWorld: 'egypt',
      modules: ['nativeRevolt'],
      dispatches: {
        tribute_demand: { title: 'A Debt to King Ptolemy',
          text: 'The King’s Friends write that you owe King Ptolemy {gold} Au, as is fitting. The scribes have entered the debt, and the king’s soldiers settle what the scribes enter.' },
        ai_peace_demand: { title: 'King Ptolemy’s Peace',
          text: {
            cede: 'The gods have given King Ptolemy this war, and his scribes have drawn up the peace: {town}, entered among the king’s possessions.',
            reparations: 'The gods have given King Ptolemy this war, and his scribes have drawn up the peace: {gold} Au, weighed in full at Alexandria.',
          } },
        peace_counter_offer: { title: 'The King’s Generosity',
          text: {
            cede: 'King Ptolemy, generous as the gods are generous to him, will cede {town} for peace.',
            reparations: 'King Ptolemy, generous as the gods are generous to him, will pay reparations for peace.',
            white: 'King Ptolemy, generous as the gods are generous to him, will grant peace without terms.',
          } },
        ultimatum: { title: 'By Order of the King',
          text: {
            pay: 'King Ptolemy has ordered it, and his scribes have written it out: {gold} Au in tribute, paid in full, or war.',
            cede: 'King Ptolemy has ordered it, and his scribes have written it out: {town}, handed to his officers, or war.',
            release: 'King Ptolemy has ordered it, and his scribes have written it out: {subject}, released from your hand, or war.',
          } },
        alliance_offer: { title: 'An Alliance with the House of Ptolemy',
          text: 'King Ptolemy offers {player} an alliance under the gods: his ships and soldiers in your wars, and yours in his.' },
        trade_offer: { title: 'The Dioiketes Proposes Trade',
          text: 'The king’s dioiketes proposes trade and sends silver in advance, counted to the obol.' },
        nap_offer: { title: 'A Pact in Two Scripts',
          text: 'King Ptolemy proposes that neither side move against the other. His scribes have written the pact out in Greek and in the priests’ script.' },
        envoy_gift: { title: 'Gifts from Alexandria',
          text: 'Envoys from Alexandria bring linen, glass and a gilded bust of Serapis, each piece listed on a papyrus with its weight and its worth.' },
        border_incident: { title: 'A Report from the Border',
          text: 'The king’s officers report a clash between patrols on the border, the dead of both sides counted and named. The report does not say who struck first.' },
        carve_up: { title: 'Egypt Proposes a Joint War',
          text: 'King Ptolemy proposes a joint campaign against {target}. His scribes have already drawn the map, and each army keeps what it takes first.' },
      },
    },
    macedon: {
      // its campaign in a line: the campaign's end lists every people by it (endturn-screen.js)
      pitch: 'Pyrrhus is back, and he wants your throne.',
      welcome: {
        to: 'To King Antigonus, at Pella',
        title: 'The phalanx of Alexander awaits your command, Basileus.',
        letter: 'Five summers since Lysimachia, the army still remembers who broke the Gauls. The pikes are drilled, and Acrocorinth is ours: one fetter on Greece. But Athens and Sparta still call themselves free, and the Thracian chiefs pay whom they please. And Pyrrhus is home in Epirus with more veterans than silver to pay them. Such a man does not sit still.',
        from: 'The Companions, for the army',
        go: 'Lower the Sarissas',
      },
      terms: {
        adj: 'Macedonian',
        underBanner: 'under the Argead star',
        council: 'the Companions',
        councilDisapproves: 'the Companions disapprove',
        forum: 'the court',
        cohort: 'syntagma',
        soldiers: 'Pezhetairoi',
        augury: 'sacrifice',
        auguries: 'Sacrifices',
        omenTitle: 'Sphagia',
        colony: 'Polis',
        colonyVerb: 'Found a polis',
        endWin: 'Heir of Alexander!',
        endWinLine: 'The empire of Alexander is whole again!',
        endLose: 'The house of Antigonus falls...',
        ranks: ['Lochagos', 'Taxiarch', 'Strategos', 'Somatophylax'],
        seaRanks: ['Trierarch', 'Epistoleus', 'Navarch', 'Strategos of the Fleet'],
        navyStyle: 'Heavy decks',
      },
      omens: {
        eagles_east:        { label: 'Zeus’s eagle', flavour: 'An eagle flies on the right, as it did for Alexander at Gaugamela.' },
        clear_liver:        { label: 'A fair sacrifice', flavour: 'The victim’s liver is whole and bright. The sacrifice is good.' },
        morning_thunder:    { label: 'Thunder on the right', flavour: 'Zeus thunders on the right. He speaks for us.' },
        sacred_fire_steady: { label: 'Hestia’s fire', flavour: 'Hestia’s fire burns tall and steady on the altar.' },
        swift_omen:         { label: 'Birds on the right', flavour: 'Birds fly fast on the right. The gods have chosen.' },
        snake_at_altar:     { label: 'The victim bolts', flavour: 'The ram breaks away from the altar and runs.', iconClass: 'omen-ico--mac-victim-bolts' },
        dark_liver:         { label: 'A liver without a lobe', flavour: 'The liver is missing a lobe. The seer will not speak.' },
        raven_west:         { label: 'Birds on the left', flavour: 'Crows cross on the left. A bad sign.' },
        dropped_eagle:      { label: 'Wet strings', flavour: 'Night dew has soaked the Cretan archers’ bowstrings.', iconClass: 'omen-ico--wet-strings' },
        cold_altar:         { label: 'The altar will not take', flavour: 'The altar fire will not burn the offering.' },
        lightning_clear:    { label: 'Zeus’s bolt', flavour: 'Lightning out of a clear sky. Zeus is awake, but for whom?' },
        divided_omen:       { label: 'Delphi’s riddle', flavour: 'The answer comes like Delphi’s: it can be read two ways.' },
      },
      omenRite: 'sphagia',          // the sacrifice at the line (omen-rites-art.js, F6) …
      camp: 'line',                 // … the phalanx already drawn up (omen-camp-art.js)
      omenLines: {                  // the general's line after the sign (omen-camp.js)
        good: 'The gods have spoken for us. Make ready, Macedonians!',
        bad: 'The gods test us. Show them what the phalanx is.',
        weird: 'Let the seers argue. The phalanx does not.',
        none: 'Keep your knife, seer. The phalanx is ready.',
      },
      wallOmenLines: {              // on its own walls, holding them against a storm (omen-camp-walls.js)
        good: 'The gods have spoken for us. To the walls, Macedonians!',
        bad: 'The gods test us. Let them see how Macedonians hold a wall.',
        weird: 'Let the seers argue. The walls will not.',
        none: 'Keep your knife, seer. The walls are manned.',
      },
      seaOmenLines: { none: 'Keep your knife, seer. The fleet is ready.' },
      buildings: {
        barracks: { name: 'Gymnasium', flavour: ['Where the young men drill the sarissa and learn the phalanx.'] },
        market:   { name: 'Agora', flavour: ['The city’s market and meeting-place.',
          'Stoas line the square; the agoranomoi check every weight and measure.',
          'Merchants from Rhodes to the Euxine strike their bargains here.'] },
        aqueduct: { name: 'Fountain House', flavour: ['Clean water piped to a colonnaded fountain.'] },
        basilica: { name: 'Stoa', flavour: ['A long colonnade where the magistrates sit and the city talks.'] },
        forum:    { name: 'Basileion', flavour: ['The royal palace, with its halls of audience.'] },
      },
      knownWorld: 'macedon',
      modules: ['acclaim'],
      dispatches: {
        tribute_demand: { title: 'King Antigonus Asks a Token',
          text: 'King Antigonus to {player}, greeting. Send {gold} Au as a token of your goodwill to the Macedonians, and you will be spared their visit. Farewell.' },
        ai_peace_demand: { title: 'The Phalanx Has Spoken',
          text: {
            cede: 'King Antigonus to {player}, greeting. The war is decided, and the price of peace is {town}. Farewell.',
            reparations: 'King Antigonus to {player}, greeting. The war is decided, and the price of peace is {gold} Au. Farewell.',
          } },
        peace_counter_offer: { title: 'King Antigonus Proposes Peace',
          text: {
            cede: 'King Antigonus to {player}, greeting. We judge that this war has served its purpose, and offer {town}. Farewell.',
            reparations: 'King Antigonus to {player}, greeting. We judge that this war has served its purpose, and offer reparations. Farewell.',
            white: 'King Antigonus to {player}, greeting. We judge that this war has served its purpose, and offer peace without terms. Farewell.',
          } },
        ultimatum: { title: 'A Letter Without Greeting',
          text: {
            pay: 'King Antigonus to {player}. Send {gold} Au in tribute, or the Macedonians will come for it.',
            cede: 'King Antigonus to {player}. Hand over {town}, or the Macedonians will come for it.',
            release: 'King Antigonus to {player}. Set {subject} free, or the Macedonians will come and do it.',
          } },
        alliance_offer: { title: 'An Alliance with Macedon',
          text: 'King Antigonus to {player}, greeting. We propose an alliance: each to come to the other’s aid in war with all his strength, by land and by sea. Farewell.' },
        trade_offer: { title: 'Timber from Macedon',
          text: 'King Antigonus to {player}, greeting. We propose trade: Macedonian timber and pitch for what your country grows. Farewell.' },
        nap_offer: { title: 'It Seems Good to the King',
          text: 'King Antigonus to {player}, greeting. It seems good to us that neither of us makes war on the other. Farewell.' },
        envoy_gift: { title: 'Gifts from Pella',
          text: 'Envoys from Pella bring silver cups, a Thessalian horse and a letter in the king’s own hand, which says little and says it well.' },
        border_incident: { title: 'A Clash on the Border',
          text: 'King Antigonus to {player}, greeting. Our men and yours have fought on the border, and both have dead to bury; we are asking our officers how it began. Farewell.' },
        carve_up: { title: 'King Antigonus Proposes a War',
          text: 'King Antigonus to {player}, greeting. We propose that you and we take the field against {target} together, and that each keep what his army takes. Farewell.' },
      },
    },
    epirus:     { terms: { adj: 'Epirote' }, knownWorld: 'epirus' },
    parthia: {
      // its campaign in a line: the campaign's end lists every people by it (endturn-screen.js)
      pitch: 'One city, a few horsemen, and the greatest empire of the age next door.',
      welcome: {
        to: 'To Arsaces, Chief of the Parni',
        title: 'The eastern horizon belongs to the Arsacid cavalry.',
        letter: 'The herds wintered well on the grass at Nisa, and every Parni boy can shoot from the saddle at the gallop. That is all we have, and it is enough. The king’s satraps sit in Seleucia and Ecbatana and call this land his. Their king is at war with Egypt, far to the west. A man who rides fast could take a great deal before Antiochus turns his head.',
        from: 'The elders of the Parni, at the fire',
        go: 'To Horse',
      },
      terms: {
        adj: 'Parthian',
        underBanner: 'under the Arsacid banner',
        council: 'the Megistanes',
        councilDisapproves: 'the Megistanes disapprove',
        forum: 'the court',
        cohort: 'banner',
        soldiers: 'Savaran',
        subjects: { amicus: 'Tributary', socius: 'Vassal King', civitas: 'Kinsman', admit: 'Admit as kinsmen' },
        seer: 'the magus',
        seaSeer: 'the magus',
        seers: 'magi',
        augury: 'fire-reading',
        auguries: 'Fire rites',
        omenTitle: 'The Sacred Fire',
        colony: 'Dastgird',
        colonyVerb: 'Found a dastgird',
        endWin: 'King of Kings!',
        endWinLine: 'The Arsacids rule from the Euphrates to the Oxus!',
        endLose: 'The Arsacid line is broken...',
        assimilation: { noun: 'Persianization',  adj: 'Persian', past: 'persianized', verb: 'persianizes' },
        ranks: ['Captain of Horse', 'Spahbed', 'Marzban', 'Surena'],
        seaRanks: ['Boatmaster', 'Captain of Ships', 'Lord of the Gulf', 'Spahbed of the Sea'],
        shipClasses: ['Gulf Boat', 'Sewn Ship', 'Great Sewn Ship'],
        navyStyle: 'Archers',
      },
      omens: {
        eagles_east:        { label: 'Eagle of the sunrise', flavour: 'An eagle climbs out of the sunrise. The king’s glory is with us.' },
        clear_liver:        { label: 'Pure haoma', flavour: 'The magi press the haoma and it runs clear. The gods guard the army.', iconClass: 'omen-ico--parthia-haoma' },
        morning_thunder:    { label: 'Mithra at dawn', flavour: 'Thunder rolls out of the sunrise. Mithra rides against the oath-breaker.' },
        sacred_fire_steady: { label: 'The fire stands tall', flavour: 'The camp’s sacred fire burns straight and bright.' },
        swift_omen:         { label: 'The good wind', flavour: 'A wind rises at our backs. Vayu runs ahead of the horses.', iconClass: 'omen-ico--parthia-wind' },
        snake_at_altar:     { label: 'Creeping things', flavour: 'Snakes at the fire altar. Ahriman’s creatures are out.' },
        dark_liver:         { label: 'A smoking flame', flavour: 'The sacred fire smokes and gutters. The magi look away.', iconClass: 'omen-ico--parthia-smoke' },
        raven_west:         { label: 'Crows from the north', flavour: 'Crows come out of the north, where the demons live.' },
        dropped_eagle:      { label: 'Slack bowstrings', flavour: 'Damp night air has slackened every bowstring in the camp.', iconClass: 'omen-ico--parthia-slack-bow' },
        cold_altar:         { label: 'The fire will not wake', flavour: 'The magi blow on the embers, but the fire will not light.' },
        lightning_clear:    { label: 'Mithra’s spear', flavour: 'Lightning out of a clear sky. No one can say who it was meant for.' },
        divided_omen:       { label: 'Twin fires', flavour: 'The flame splits in two. The magi argue: Ohrmazd or Ahriman?', iconClass: 'omen-ico--parthia-twin-fires' },
      },
      omenRite: 'fire',             // the sacred fire walking the twelve bowls (omen-rites-parthia.js, F6) …
      camp: 'horselines',           // … in the open, felt tents and the horse lines (omen-camp-parthia.js)
      seaCamp: 'beach',             // at sea: on the river bank before sailing (omen-camp-beach.js)
      omenLines: {                  // the general's line after the sign (omen-camp.js)
        good: 'The fire has spoken for the King of Kings. To horse!',
        bad: 'Then our arrows will speak instead. To horse!',
        weird: 'Let the magi quarrel over it. To horse!',
        none: 'Let the fire burn, magus. The horses are saddled.',
      },
      wallOmenLines: {              // on its own walls, holding them against a storm (omen-camp-walls.js)
        good: 'The fire has spoken for the King of Kings. To the walls!',
        bad: 'Then our arrows will speak from the walls instead.',
        weird: 'Let the magi quarrel over it. To the walls!',
        none: 'Let the fire burn, magus. The archers are on the walls.',
      },
      seaOmenLines: {
        good: 'The fire has spoken for the King of Kings. To the oars!',
        bad: 'Then our arrows will speak instead. To the oars!',
        weird: 'Let the magi quarrel over it. To the oars!',
        none: 'Let the fire burn, magus. The ships are manned.',
      },
      buildings: {
        market:     { name: 'Bazaar', flavour: ['Stalls, scales and the cry of the caravan-masters.',
          'Roofed lanes of shops — pepper from India, lapis from Bactria.',
          'Merchants from the Oxus to the Euphrates settle their accounts here.'] },
        temple:     { name: 'Fire Temple', flavour: ['An ever-burning flame, tended by the magi.',
          'A domed fire-house; the magi tend it veiled, lest their breath defile the flame.',
          'A royal fire, burning since the king’s crowning — pilgrims come from distant satrapies.'] },
        aqueduct:   { name: 'Qanat', flavour: ['Hand-dug channels carry the mountain’s water under the plain.'] },
        basilica:   { name: 'House of Judgement', flavour: ['The king’s judges hear the province’s quarrels.'] },
        forum:      { name: 'Royal Hall', flavour: ['The heart of the city — the satrap holds court here.'] },
        stable:     { name: 'Nisaean Stud', flavour: ['The great horses of Media, bred for the cataphracts.'] },
        trade_post: { name: 'Caravanserai', flavour: ['A walled yard where the silk road rests.'] },
      },
      knownWorld: 'parthia',
      modules: ['jealousy'],
      dispatches: {
        tribute_demand: { title: 'The King of Kings Expects a Gift',
          text: 'Thus says Arsaces, King of Kings: those who live at his borders send him gifts. Yours is {gold} Au; if it does not come, his riders will.' },
        ai_peace_demand: { title: 'The Mercy of Arsaces',
          text: {
            cede: 'Thus says Arsaces, King of Kings: you are beaten, and he is merciful. Give him {town}, and he will leave you the rest.',
            reparations: 'Thus says Arsaces, King of Kings: you are beaten, and he is merciful. Pay him {gold} Au, and he will leave you the rest.',
          } },
        peace_counter_offer: { title: 'The King of Kings Grants Peace',
          text: {
            cede: 'Thus says Arsaces, King of Kings: he has tired of this war. He gives you {town}, which is more than you have earned.',
            reparations: 'Thus says Arsaces, King of Kings: he has tired of this war. He sends you silver, which is more than you have earned.',
            white: 'Thus says Arsaces, King of Kings: he has tired of this war. He takes nothing from you, which is more than you have earned.',
          } },
        ultimatum: { title: 'The Last Word of Arsaces',
          text: {
            pay: 'Thus says Arsaces, King of Kings: pay him {gold} Au in tribute, or face his riders. There is no third choice.',
            cede: 'Thus says Arsaces, King of Kings: give him {town}, or face his riders. There is no third choice.',
            release: 'Thus says Arsaces, King of Kings: let {subject} go, or face his riders. There is no third choice.',
          } },
        alliance_offer: { title: 'The Right Hand of Arsaces',
          text: 'Thus says Arsaces, King of Kings: he will count you among his allies, and his riders will ride against your enemies. Few are offered so much.' },
        trade_offer: { title: 'The Caravans of Arsaces',
          text: 'Thus says Arsaces, King of Kings: his caravans will trade in your markets. He sends silver, which is generous.' },
        nap_offer: { title: 'The King of Kings Will Spare You',
          text: 'Thus says Arsaces, King of Kings: his riders will not cross your border, if yours do not cross his. He swears it by Mithra, who watches over oaths.' },
        envoy_gift: { title: 'Gifts from the King of Kings',
          text: 'Envoys of the King of Kings bring a Nisaean horse, a gilded bridle and a robe from the royal wardrobe, so that you may see what a king’s gift looks like.' },
        border_incident: { title: 'The King’s Riders on the Border',
          text: 'Some of the King’s riders met some of your men on the border, and there are dead on both sides. The King of Kings has been told, and was not greatly troubled.' },
        carve_up: { title: 'The King of Kings Calls a Hunt',
          text: 'Thus says Arsaces, King of Kings: he will ride against {target}, and you may ride with him. What each brings down, each keeps.' },
      },
    },
    pontic: {
      // its campaign in a line: the campaign's end lists every people by it (endturn-screen.js)
      pitch: 'A young kingdom in the hills above the Black Sea, and an heir with his own army.',
      welcome: {
        to: 'To King Mithridates, the Founder',
        title: 'You have the hills. Now take the sea.',
        letter: 'Nine years since you took the crown at Cimiata, and you rule these valleys and one port. The harbour every captain wants is Sinope, and Sinope bows to nobody. The Persian lords want a Great King, the Greek cities want a Basileus, and you cannot yet be both. And over the hills, the Galatians graze at Ancyra. They are never full.',
        from: 'The royal council',
        go: 'To the Euxine',
      },
      terms: {
        adj: 'Pontic',
        underBanner: 'under the star and crescent',
        council: 'the royal council',
        councilDisapproves: 'the royal council disapproves',
        forum: 'the king’s court',
        soldiers: 'Chalkaspides',
        subjects: { amicus: 'Tributary', socius: 'Client Kingdom', civitas: 'Royal Province', admit: 'Make a royal province' },
        seer: 'the magus',
        seaSeer: 'the priest of Poseidon',
        seers: 'magi',
        auguries: 'Rites',
        omenTitle: 'Fire and Sea',
        augury: 'divination',       // (its own: the Greek culture's 'sacrifice' is not Pontus's word)
        colony: 'Royal City',
        colonyVerb: 'Found a royal city',
        endWin: 'Eupator!',
        endWinLine: 'From the Euxine to the Aegean, all bow to the house of Mithridates!',
        endLose: 'The Black Sea kingdom falls...',
        assimilation: { adj: 'Pontic' },
        ranks: ['Lochagos', 'Strategos', 'Satrap', 'Karanos'],
        seaRanks: ['Trierarch', 'Navarch', 'Archinavarch', 'Lord of the Euxine'],
        navyStyle: 'Raiders',
      },
      omens: {
        eagles_east:        { label: 'The king’s comet', flavour: 'The comet of the king’s birth burns in the east again. The army takes heart.', iconClass: 'omen-ico--pontic-comet' },
        clear_liver:        { label: 'The moon of Men', flavour: 'The moon rides full and clear. Men, lord of oaths, holds his shield over the army.', iconClass: 'omen-ico--pontic-moon' },
        morning_thunder:    { label: 'Stars fall on the foe', flavour: 'Stars fall over the enemy’s camp. Their sentries saw them come down.', iconClass: 'omen-ico--pontic-falling-stars' },
        sacred_fire_steady: { label: 'The morning star', flavour: 'The morning star rises bright and steady. Mithra is coming with the dawn.', iconClass: 'omen-ico--pontic-morning-star' },
        swift_omen:         { label: 'The Pleiades rise', flavour: 'The Seven Sisters climb out of the sea. The season for war has come.', iconClass: 'omen-ico--pontic-pleiades' },
        snake_at_altar:     { label: 'A star falls on us', flavour: 'A falling star comes down inside our own camp. The men saw where it struck.', iconClass: 'omen-ico--pontic-star-falls' },
        dark_liver:         { label: 'A clouded moon', flavour: 'Cloud swallows the moon. Men has turned his face from the army.', iconClass: 'omen-ico--pontic-clouded-moon' },
        raven_west:         { label: 'The red wanderer', flavour: 'The red star of war burns low in the west. The magi will not say whose blood it wants.', iconClass: 'omen-ico--pontic-red-star' },
        dropped_eagle:      { label: 'Sea mist', flavour: 'Mist rolls in off the Euxine and drowns the stars. Every bowstring is soaked.', iconClass: 'omen-ico--pontic-mist' },
        cold_altar:         { label: 'No moon', flavour: 'The moon does not rise. The army waits for the dawn in the dark.', iconClass: 'omen-ico--pontic-no-moon' },
        lightning_clear:    { label: 'The star that stays', flavour: 'One star stays in the sky after the dawn has put out the rest. A sign, but for whom?', iconClass: 'omen-ico--pontic-star-stays' },
        divided_omen:       { label: 'Two tails', flavour: 'The comet’s tail splits in two. The magus reads glory, the Greek seer ruin.', iconClass: 'omen-ico--pontic-two-tails' },
      },
      omenRite: 'comet',            // the falling stars over twelve signs, read before dawn (omen-rites-pontus.js, F6) …
      camp: 'euxine',               // … over the king's camp (omen-camp-pontus.js)
      omenLines: {                  // the general's line after the sign (omen-camp.js)
        good: 'The king’s star burns for us! To your lines!',
        bad: 'Then we make our own fortune. To your lines!',
        weird: 'Let the magi and the seers argue it out. To your lines!',
        none: 'The sky can keep its secrets, magus. We march at first light.',
      },
      wallOmenLines: {              // on its own walls, holding them against a storm (omen-camp-walls.js)
        good: 'The king’s star burns for us! To the walls!',
        bad: 'Then we make our own fortune. To the walls!',
        weird: 'Let the magi and the seers argue it out. To the walls!',
        none: 'The sky can keep its secrets, magus. The walls are manned.',
      },
      seaOmenLines: { none: 'The sky can keep its secrets, magus. We sail at first light.' },
      buildings: {
        market:     { name: 'Agora', flavour: ['Greek merchants, Persian silver, Scythian grain.',
          'Salted tunny, ship-timber and Chalybian iron fill the colonnades.',
          'Ships from every Euxine port unload at the king’s market.'] },
        temple:     { name: 'Temple of Men', flavour: ['The moon-god of Pontus, lord of oaths and kings.',
          'The god’s own villages and fields are worked by his temple servants.',
          'The kings swear their royal oath here: by their fortune and by Men Pharnakou.'] },
        forum:      { name: 'Royal Hall', flavour: ['The king’s hall at the heart of the city.'] },
        trade_post: { name: 'Grain Exchange', flavour: ['Bosporan wheat bought and shipped across the sea.'] },
      },
      knownWorld: 'pontic',
      modules: ['greekOrPersian'],
      dispatches: {
        tribute_demand: { title: 'King Mithridates Requires Tribute',
          text: 'King Mithridates to {player}, greeting. My fathers took tribute from greater neighbours than you: send me {gold} Au, and do not make me send for it.' },
        ai_peace_demand: { title: 'Victory to the House of Mithridates',
          text: {
            cede: 'King Mithridates to {player}, greeting. Fortune has judged between us. Give me {town}, and I will call it peace.',
            reparations: 'King Mithridates to {player}, greeting. Fortune has judged between us. Pay me {gold} Au, and I will call it peace.',
          } },
        peace_counter_offer: { title: 'A Wise King’s Peace',
          text: {
            cede: 'King Mithridates to {player}, greeting. Fortune turns, as the Greeks say, and a wise king turns with it: I offer {town}.',
            reparations: 'King Mithridates to {player}, greeting. Fortune turns, as the Greeks say, and a wise king turns with it: I offer reparations.',
            white: 'King Mithridates to {player}, greeting. Fortune turns, as the Greeks say, and a wise king turns with it: I offer peace without terms.',
          } },
        ultimatum: { title: 'King Mithridates Will Not Wait',
          text: {
            pay: 'King Mithridates to {player}: {gold} Au in tribute, or war. I have sworn it by my fortune and by Men Pharnakou.',
            cede: 'King Mithridates to {player}: {town}, or war. I have sworn it by my fortune and by Men Pharnakou.',
            release: 'King Mithridates to {player}: {subject} set free, or war. I have sworn it by my fortune and by Men Pharnakou.',
          } },
        alliance_offer: { title: 'An Alliance Sworn to Zeus Stratios',
          text: 'King Mithridates, of the blood of Darius, to {player}, greeting. I offer an alliance sworn at the altar of Zeus Stratios: whoever makes war on one of us makes war on both.' },
        trade_offer: { title: 'The Markets of the Euxine',
          text: 'King Mithridates to {player}, greeting. I open my markets to you: Chalybian iron, ship-timber from the hills and the grain that comes over the sea.' },
        nap_offer: { title: 'A Royal Oath of Peace',
          text: 'King Mithridates to {player}, greeting. I will swear by Men Pharnakou, by whom the kings of my house swear, to keep the peace with you, and you will swear by your gods.' },
        envoy_gift: { title: 'Gifts from the King of Pontus',
          text: 'The king’s envoys bring Persian carpets, Greek silver and a letter tracing the king’s ancestors back to Darius.' },
        border_incident: { title: 'Blood on the Pontic Border',
          text: 'The king’s Persian horsemen and your men have clashed on the border, with dead on both sides. The king’s court blames the horsemen; the horsemen blame you.' },
        carve_up: { title: 'A War of Successors',
          text: 'King Mithridates to {player}, greeting. Let us march on {target} together and divide it as the Successors divided Alexander’s empire: each what he can hold.' },
      },
    },
    bithynia:   { terms: { adj: 'Bithynian' }, knownWorld: 'bithynia' },
    attalid:    { terms: { adj: 'Pergamene' }, knownWorld: 'attalid' },
    galatia:    { terms: { adj: 'Galatian' }, knownWorld: 'galatia' },
    cappadocia: { terms: { adj: 'Cappadocian' }, knownWorld: 'cappadocia' },
    seleucid:   { terms: { adj: 'Seleucid', assimilation: { adj: 'Seleucid' } }, knownWorld: 'seleucid' },
    armenia:    { terms: { adj: 'Armenian' }, knownWorld: 'armenia' },
  },
};
window.FACTION_FLAVOUR = FACTION_FLAVOUR;
