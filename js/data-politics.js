// ─────────────────────────────────────────────────────────────────────────────
// data-politics.js — the ruling classes (F5, docs/features/Implemented/ruling-classes.md).
//   §16 senate factions · §17 imperial factions · §18 politics constants
//   (all three moved verbatim from data-game.js; §18 gained the F5 dials)
//   §18c RULING_CLASSES — one council per playable faction, Rome's = the Senate
// Loads AFTER data-game.js, BEFORE data-flavour.js / data.js. Pure data.
// ─────────────────────────────────────────────────────────────────────────────

// ── §16  SENATE FACTIONS (Politics — Republic-mode blocs) ─────────────────────
// Read-only data: each entry is a Senate bloc the player can elevate to the
// Consulship for a 5-turn term. Modifiers use ONLY the v1 ledger keys (see
// docs/features/Implemented/politics-senate.md §Modifier ledger). `eligibility.perkAny`
// is matched against gen.skills[] at nominate-time; if neither Consul matches,
// the term runs at half strength (POLITICS_CONSTANTS.halfStrengthMultiplier).
const SENATE_FACTIONS = {
  optimates: {
    label: 'Optimates',
    stance: 'war',
    flavour: 'Senatorial austerity keeps legions steady while incomes shrink beneath conservative vows.',
    glyph: 'capitolium',
    eligibility: { perkAny: ['cmdr_t1', 'cmdr_t2b', 'cmdr_t3b'] },
    modifiers: {
      battleMoraleBonus:  7,
      cityIncomeMult:    0.94,
    },
    locksAfter: ['populares'],
  },
  populares: {
    label: 'Populares',
    stance: 'land',
    flavour: 'Bread, circuses, and cheap levies — debt-relief optics spook elites.',
    glyph: 'cohors',
    eligibility: { perkAny: ['warrior_t1', 'cmdr_t2a'] },
    modifiers: {
      recruitGoldMult:      0.88,
      onNominateAddUnrest:  6,
    },
    locksAfter: ['optimates'],
  },
  equites: {
    label: 'Equites',
    stance: 'trade',
    flavour: 'Publicani skim trade charters while mercenary drafts patch budget holes.',
    glyph: 'equus',
    eligibility: { perkAny: ['state_t1', 'state_t2a', 'state_t2b'] },
    modifiers: {
      tradePactGoldMult:     1.33,
      mercCostMult:          0.85,
      warExhaustionPerTurn:  1,
    },
    locksAfter: ['pontifices'],   // publicani charters against sacred custom
  },
  pontifices: {
    label: 'Pontifices',
    stance: 'peace',
    flavour: 'Processions salve unrest even though gossip trails every embassy.',
    glyph: 'temple',
    eligibility: { perkAny: ['cmdr_t2a', 'warrior_t2a', 'tact_t1'] },
    modifiers: {
      endTurnReduceUnrestExtra:  2,
      spyDetectionMult:          1.15,
      cityIncomeMult:            0.93,
    },
    locksAfter: ['equites'],
  },
};
window.SENATE_FACTIONS = SENATE_FACTIONS;

// ── §17  IMPERIAL FACTIONS (Politics — Empire-mode blocs, v1 stub) ─────────────
// Dormant: Rome's arc ends at the Ides (diplomacy-politics-v2.md §4.2). Kept for the Principate's own design.
// Same ledger-key grammar as SENATE_FACTIONS. v1 stubs; no nomination
// cycle — these influence passively via court-intrigue events.
const IMPERIAL_FACTIONS = {
  praetorians: {
    label: 'Praetorian Camp',
    flavour: 'Bodyguard cohorts whose loyalty is rented, not given.',
    glyph: 'scutum',
    eligibility: { perkAny: ['cmdr_t1', 'cmdr_t2a'] },
    modifiers: {
      battleMoraleBonus:     5,
      warExhaustionPerTurn:  1,
    },
    locksAfter: ['court'],        // the guard against the household
  },
  court: {
    label: 'Domus Augusta',
    flavour: 'The imperial household — chamberlains, freedmen, favoured wives.',
    glyph: 'laurus',
    eligibility: { perkAny: ['state_t1', 'state_t2a', 'state_t2b'] },
    modifiers: {
      cityIncomeMult: 1.05,
      mercCostMult:   0.90,
    },
    locksAfter: ['praetorians'],
  },
  provincials: {
    label: 'Provinciales',
    flavour: 'Governors and informers feeding silver — and rumours — back to Rome.',
    glyph: 'urbs',
    eligibility: { perkAny: ['state_t1', 'cmdr_t2a'] },
    modifiers: {
      tradePactGoldMult: 1.15,
      spyDetectionMult:  0.92,
    },
    locksAfter: ['praetorians'],  // the provinces resent paying for the guard
  },
};
window.IMPERIAL_FACTIONS = IMPERIAL_FACTIONS;

// ── §18  POLITICS CONSTANTS (every magic number used by the feature) ──────────
const POLITICS_CONSTANTS = {
  senateCadenceTurns:       5,
  senateFirstTurn:          6,     // not turn 1: no general has a skill yet, so the
                                   // opening consulship was always unaligned
  consulshipLengthTurns:    5,
  // Proportional, not flat. A flat 1/turn against a 5-turn cadence cancelled the
  // -5 ignore penalty to the point, so an unnominated bloc oscillated 45..50 for
  // the whole campaign and the opposition threshold (20) was unreachable.
  // Proportional decay leaves the middle sticky and pulls the extremes back fast.
  influenceDriftPct:     0.04,     // fraction of the distance to 50, per turn
  influenceDriftSnap:     0.5,     // closer than this, settle on 50
  influenceOnNominate:     15,
  influenceOnIgnore:       -5,
  influenceOnPatronAccept:  5,
  influenceOnPatronRefuse:-10,
  patronGiftCost:          40,   // turning an offer down with gifts: no offence
  patronRivalLoss:          5,   // accepting one: the bloc's rival notices
  deedCapPerTurn:           8,   // the most your deeds abroad can move a bloc in a turn (politics-deeds.js)
  patronEventChancePct:    30,     // when influence >= 70
  oppositionEventChancePct:25,     // when influence <= 20
  patronThresholdHigh:     70,
  oppositionThresholdLow:  20,
  cooldownTurns:            5,
  interregnumIncomePct:    -0.05,
  interregnumIncomeTurns:   5,
  interregnumUnrest:        1,
  halfStrengthMultiplier:   0.5,
  historyCap:              20,
  // Patronage — the per-turn lever. Courting costs gold that scales with the
  // bloc's standing (cheap to rescue, dear to top up); denouncing costs unrest
  // and hands ground to a rival, which is the only route down to the
  // opposition threshold that the player controls.
  courtCostBase:           60,
  courtCostPerPoint:        2,
  courtGain:                8,
  courtCooldownTurns:       3,
  denounceLoss:            10,
  denounceRivalGain:        5,
  denounceUnrest:           3,
  denounceCooldownTurns:    4,
  protegeGainPerTurn:       2,     // per idle aligned commander, passive
  // F5 — the favour and assembly styles (ruling-classes.md §2). Rome never reads these.
  favourMinHoldTurns:       5,     // the favour may move this long after it was granted
  favourUpkeep:             1,     // the favourite's influence lost each turn
  favourHalfBelow:         50,     // below this the favourite serves at half strength
  jiltLoss:                15,     // the old favourite's loss when the favour moves
  jiltUnrest:               3,
  voteHighestBonus:        20,     // chance to carry = influence, +this if the bloc stands highest
  voteMin:                 10,
  voteMax:                 95,
  refuseLoss:              10,     // a refused course: its bloc's loss
  refuseUnrest:             3,
  caesar: {
    rubiconPopularesThreshold: 70,
    // Rubicon requires the named Caesar general (Bellum Gallicum mission
    // reward "Gaius Julius Caesar", flagged isCaesar); politics.caesarGeneral()
    // finds him. No Triumph system in v1.
    rubiconWins:                5,     // Caesar crosses once he has won this many battles
    // Caesar dead before the Rubicon: your most famous general may march on Rome in his place (the most wins first)
    // — rank (level) and wins at least these (generals-and-late-game.md §6).
    marchLevel:                 5,
    marchWins:                  5,
    dictatorTurns:             10,
    civilWarTurns:              5,
    idesProtectGoldCost:      200,
    influenceSupportPop:       20,
    influenceSupportOpt:      -20,
    stalemateTurns:             5,
    civilWarRebelStacks:        2,
    // Each risen town raises a host that marches on Roma: this share of your largest army, within these bounds.
    civilWarHostShare:          0.6,
    civilWarHostMin:           10,
    civilWarHostMax:           30,
    civilWarGenerals: ['Marcus Antonius', 'Publius Ventidius', 'Gaius Trebonius'],
    dictatorBundle: {
      cityIncomeMult:               1.08,
      recruitGoldMult:              0.90,
      endTurnReduceUnrestExtra:        2,
      battleMoraleBonus:               8,
    },
    // On top of the consulship, while Caesar lives as Dictator for life.
    lifelongBundle: {
      cityIncomeMult:               1.04,
      recruitGoldMult:              0.95,
      endTurnReduceUnrestExtra:        2,
      battleMoraleBonus:               4,
    },
  },
  // Carthage's Barcid Ascendancy (politics-arcs.js): the Barcid dead before the crown, his brothers take up the
  // cause in turn, each two years younger than the last (generals-and-late-game.md §6).
  // Rome's story since 2026-11-17 (politics-scipio.js; docs/features/Implemented/signature-stories-pass.md §2): Publius Cornelius
  // Scipio comes on a card (scipio_choice) with your first town in Spain, or by byTurn, at the head of his army; his
  // brother after him, once. hailWins: the victories that bring the next step.
  scipio: {
    name: 'Publius Cornelius Scipio',
    brother: 'Lucius Cornelius Scipio',
    spain: ['hispania', 'lusitania'],
    byTurn: 25,
    hailWins: 3,
    army: { heavy: [3, 2], light: [2, 1], cav: [1, 1], special: 2 },
    // The Republic's road. Africa: at war with Carthage, his victories at africaWins; the volunteers who join him; the
    // turns to take a town of Carthage's homeland; Zama, the host Carthage recalls with Hannibal (the user: "make him
    // strong", elephants). The trials: the Optimates at trialAt, trialWait turns after the last step.
    africaWins: 5,
    volunteers: { heavy: [2, 2] },
    africaTurns: 15,
    zama: { general: 'Hannibal Barca', level: 6, heavy: [6, 3], light: [3, 2], cav: [4, 2], special: 4 },
    trialAt: 60,
    trialWait: 8,
    // what each ending leaves, for good (politicsArcs.bundles)
    africanus: { battleMoraleBonus: 3 },
    princeps: { cityIncomeMult: 1.05, endTurnReduceUnrestExtra: 1 },
    ingrata: { endTurnReduceUnrestExtra: 2 },
    // The king's road. The gates: his army in Rome's home province, or kingWait turns after the crown. Opened: the
    // kingship for kingTurns (its bundle; the sittings held), the Republic's men raising loyalists towns whose hosts march
    // on Roma for warTurns. Shut: his own legions march on Roma for warTurns. The knives' price: base, and a share of the
    // treasury, more with the Optimates' anger. What each ending leaves for good.
    kingWait: 6,
    kingTurns: 10,
    warTurns: 5,
    loyalists: 2,
    loyalistNames: ['Quintus Fabius Maximus', 'Marcus Claudius Marcellus'],
    kingship: { cityIncomeMult: 1.08, recruitGoldMult: 0.90, endTurnReduceUnrestExtra: 1, battleMoraleBonus: 8 },
    knives: { base: 200, share: 0.25 },
    kingdom: { cityIncomeMult: 1.08, recruitGoldMult: 0.90, battleMoraleBonus: 6, endTurnReduceUnrestExtra: 2 },
    saved: { battleMoraleBonus: 2, endTurnReduceUnrestExtra: 1 },
  },
  // Egypt's story since 2026-11-18 (politics-magas.js; docs/features/Implemented/signature-stories-pass.md §5): the King in Cyrene.
  // On `turn`, Two Kings March: Magas (`magas`: his host by class [count, tier]) sets out from Cyrene, `desert` turns
  // crossing to Alexandria, and turns back `turnBack` turns after he set out (the Libyans rise behind him); Antiochus
  // (`antiochus`) from `from` (else the Seleucids' town nearest your capital by land), going home after `turns`. Meet
  // them: Cleruchs +10 and `rideOut` for 5 turns. Hire the Galatians: `galatians.cost`, the `galatians.band` band joins
  // your army nearest Alexandria. The Queen at Pelusium `pelusium.after` turns into the march: fortify as she says for
  // `pelusium.cost` (the walls +1, the garrison +`pelusium.troops`). The Galatians plot `galatians.plotAfter` turns after
  // they were hired: maroon them, or pay `galatians.payOff`. Berenice's card `berenice.after` turns after Magas is home.
  // Magas dies `berenice.dies` turns after her answer: betrothed, she deals with Apama's prince and Cyrene comes home
  // (Berenice's Lock: `lock` for good, Apama spared or sent home moves Antiochus's opinion by `apamaOpinion`); refused,
  // Demetrius rules Cyrene and brings `demetriusTroops` more to its garrison.
  magas: {
    turn: 3,
    magas: { name: 'Magas', level: 5, host: { heavy: [4, 2], light: [3, 1], cav: [3, 2] }, desert: 2, turnBack: 5 },
    antiochus: { name: 'Antiochus', level: 6, host: { heavy: [6, 2], light: [3, 1], cav: [3, 2] }, from: 'damascus', turns: 12 },
    rideOut: { battleMoraleBonus: 3 },
    galatians: { cost: 150, band: 'galatian', plotAfter: 3, payOff: 200 },
    pelusium: { after: 2, cost: 100, troops: 6 },
    berenice: { after: 3, dies: 12 },
    lock: { cityIncomeMult: 1.05 },
    apamaOpinion: 10,
    demetriusTroops: 4,
  },
  // Pontus's story since 2026-11-22 (politics-ktistes.js; docs/features/Implemented/signature-stories-pass.md §6): the Founder's
  // Crown. As `heir.turn` ends (so it opens the next turn: turn 1 → the card starts turn 2) the Founder's Heir: Ariobarzanes (`heir.name`, level `heir.level`) and his household's army
  // (`heir.army`, by class [count, tier]) at the capital; riding with the Persian Houses adds `heir.persianCav` horse, staying
  // among the Greek Cities brings `heir.greekTurns` of income; either side `heir.bloc` influence. (Gold in this story is in
  // turns of income, random-events.js eventTurnIncome, fixed when the card opens.) On `galatians.turn` the Galatians at
  // the Door: hire them (the `galatians.band` band joins your army, Galatia's opinion +`galatians.opinion`), pay them off
  // (`galatians.payTurns`, the same opinion; at war already, `galatians.peaceTurns` buys peace), or let
  // them come: war with Galatia, and a war-band (`galatians.host`, its chief `galatians.chief`) waits `galatians.hold`
  // turn(s) at Ancyra, then marches on your capital, going home after `galatians.turns`. Beaten: peace (truce
  // `galatians.truce` turns), Hill Tribes +`galatians.peaceBloc`, and `galatians.peaceMods` for good.
  ktistes: {
    heir: { turn: 1, name: 'Ariobarzanes', level: 4, army: { heavy: [3, 2], light: [2, 1], cav: [2, 2] }, persianCav: 1, greekTurns: 0.25, bloc: 8 },
    galatians: { turn: 6, band: 'galatian', opinion: 15, payTurns: 0.3, peaceTurns: 0.4, chief: 'Lutarius', level: 5,
      host: { heavy: [6, 1], light: [3, 1], cav: [1, 1] }, hold: 1, turns: 12, truce: 10, peaceBloc: 8, peaceMods: { mercCostMult: 0.9 } },
    // As `throne.turn` ends, the Throne of Cappadocia, by who holds Mazaca. Cappadocia's: offer the Founder's daughter
    // (`throne.dowryTurns`, Greeks +`throne.bloc`: Cappadocia your vassal, `throne.marriageOpinion` in place of the terms
    // imposed), demand his submission (Persians +`throne.bloc`, Cappadocia at war with you, Armenia comes), or let Antiochus
    // have the match. Yours: hold Mazaca (`throne.hold`: its walls +1, its garrison +troops), meet them in the field
    // (`throne.rideOut` for 5 turns), or pay Armenia to keep him (`throne.payTurns`, Armenia's opinion
    // +`throne.armeniaOpinion`). Armenia comes once: Ariaramnes (`armenia.general`, level `armenia.level`) with its host
    // (`armenia.host`) from Armenia's town nearest Mazaca, held `armenia.hold` turn(s), marching on Mazaca if it is yours,
    // else on your town nearest it; home after `armenia.turns`; beaten, Armenia makes peace (truce `armenia.truce`).
    throne: { turn: 10, dowryTurns: 1, bloc: 5, marriageOpinion: 15, hold: { turns: 0.3, troops: 4 }, rideOut: { battleMoraleBonus: 3 },
      payTurns: 1, armeniaOpinion: 20 },
    armenia: { general: 'Ariaramnes', level: 6, host: { cav: [6, 2], heavy: [3, 2], arc: [3, 1] }, hold: 1, turns: 12, truce: 10 },
    // As `crown.turn` ends (it opens turn 25, about 266 BC) the Founder Dies: his heir (a kinsman if Ariobarzanes is dead)
    // picks the crown once, for good: the tiara (`crown.tiara`; Persians +`crown.bloc`, Greeks −), the diadem
    // (`crown.diadem`; the other way), or both (`crown.bothTurns` of income, unrest +`crown.bothUnrest`, each +`crown.bothBloc`;
    // `crown.both`). The reward runs whole once Cappadocia is settled and Ariobarzanes wears the crown, at `crown.half`
    // otherwise; the House of Mithridates (the ending) fixes it when no story army is left in the field.
    crown: { turn: 24, tiara: { battleMoraleBonus: 3 }, diadem: { tradePactGoldMult: 1.15 }, both: { battleMoraleBonus: 2, tradePactGoldMult: 1.08 },
      bothTurns: 0.5, bothUnrest: 6, bloc: 15, bothBloc: 5, half: 0.5 },
  },
  // Parthia's story since 2026-11-22 (politics-arsaces.js; docs/features/Implemented/signature-stories-pass.md §7): the Day of
  // Liberty. Gold here is in turns of income (random-events.js eventTurnIncome), fixed when the card opens.
  // As `brother.turn` ends (it opens turn 2) the King's Brother: Tiridates (level `brother.level`, his army by class
  // [count, tier]) at Nisa; the Dahae's way adds `dahaeArc` horse archers and the skill `dahaeSkill`, Suren's the skill
  // `surenSkill`; either side `bloc` influence. The News Reaches Antioch once you hold `news.towns` of the towns the
  // Seleucids started with, or on `news.turn`: he marches `news.march` turns later and his war with Egypt ends (a truce
  // of `egyptTruce`). Pay Ptolemy (`ptolemy.turns` of income): `later` turns later, `fewer` units short, Egypt fights on.
  // Ready the horse: Suren +`horse.bloc`, `horse.mods` for `horse.turns`. Gifts (`gifts.turns`): `later` turns later,
  // Magi +`gifts.bloc`. The Great King (`king`) gathers at `from` (else the Seleucid capital, else their richest town):
  // `base` units, +`perTown` a town you took from him, up to `max`, by `mix` (class: [share, tier]). Meet him: Suren
  // +`meet.bloc`, `meet.mods` for `meet.turns`. Pull back: each town he retakes keeps `pull.garrison` of his units (never
  // below `pull.floor`); `pull.dahae` [count, tier] horse archers join you. Kneel (`kneel.turns` of income): peace, a
  // truce of `kneel.truce`, he goes home. Unbeaten after `king.turns` he goes home too. Beaten, he is taken: ransom him
  // (`taken.ransom` turns of income, a truce of `taken.truce`), trade him for the Seleucid towns of the province where
  // they hold most beside yours (up to `taken.cede`, never their capital; peace, Karen +`taken.karen`), or keep him (the
  // `taken.rise` Seleucid towns furthest from their capital rise and break free (rebelOwnerForRegion); their opinion `taken.opinion`,
  // Suren +`taken.suren`, Magi `taken.magi`).
  arsaces: {
    brother: { turn: 1, name: 'Tiridates', level: 3, army: { arc: [3, 2], cav: [1, 1] }, dahaeArc: 1, dahaeSkill: 'tact_t1', surenSkill: 'warrior_t1', bloc: 8 },
    news: { towns: 2, turn: 12, march: 3, egyptTruce: 10,
      ptolemy: { turns: 1.5, later: 4, fewer: 3 }, horse: { bloc: 5, mods: { battleMoraleBonus: 4 }, turns: 8 }, gifts: { turns: 0.5, later: 2, bloc: 6 } },
    king: { name: 'Antiochus', level: 6, from: 'antiochia', base: 10, perTown: 1, max: 18, turns: 15,
      mix: { heavy: [0.4, 2], cav: [0.25, 2], arc: [0.15, 1], light: [0.2, 1] } },
    meet: { bloc: 6, mods: { battleMoraleBonus: 5 }, turns: 8 },
    pull: { garrison: 2, floor: 4, dahae: [3, 2], bloc: 6, suren: -4 },
    kneel: { turns: 2, truce: 10, karen: 6, suren: -10 },
    taken: { ransom: 3, truce: 10, cede: 3, karen: 6, rise: 3, opinion: -30, suren: 6, magi: -6 },
    // Crowned at Asaak, the turn after any ending: the horse (`crown.horse.cav` horsemen a turn into the court's garrison),
    // the fire or the road (their `mods` for good), with their blocs; at `crown.half` after kneeling or his going home.
    crown: { half: 0.5, horse: { cav: 1, suren: 10, dahae: 5 }, fire: { mods: { endTurnReduceUnrestExtra: 2 }, magi: 10 },
      road: { mods: { cityIncomeMult: 1.05 }, karen: 10 } },
  },
  // The Arverni's story since 2026-11-17 (politics-principate.js; docs/features/Implemented/signature-stories-pass.md §4): the
  // first people of Gaul. On `turn` the druids ask who leads Gaul; your league is `league` of these Gallic peoples
  // (each by its home town: your client at any stage, or the town yours). Gifts and hostages: their price, and how much
  // easier your clientage lands with them (`giftsMult` on the strength they ask) for `giftsTurns`. The warband:
  // its men (`band`, [count, tier] by class) join your army nearest your capital, free. (A free people's town needs no
  // grounds for war, so the warband brings men, not a claim.)
  // The Aedui look to Rome once `aeduiAt` of the league are with you and they are not: courting them costs `aeduiCost`.
  // Massilia calls Rome `rome.after` turns after the league is made, or on `rome.turn` at the latest: the consul
  // (`rome.general`, level `rome.level`) and his host set out from Rome's town nearest your capital by land and march on
  // your capital; paying him off costs `rome.cost`, and the league breaks: each client of yours among the peoples loses
  // `breakLoyalty`.
  principate: {
    turn: 4,
    league: 3,
    peoples: { tribe_aedui: 'bibracte', tribe_mandubii: 'alesia', tribe_bituriges: 'avaricum', tribe_bituriges_vivisci: 'burdigala', tribe_veneti: 'darioritum', tribe_volcae: 'narbo' },
    giftsCost: 150,
    giftsMult: 0.7,
    giftsTurns: 20,
    band: { heavy: [2, 1], cav: [2, 1] },
    aeduiAt: 2,
    aeduiCost: 200,
    rome: { after: 2, turn: 40, cost: 300, general: 'Quintus Fabius Maximus', level: 5, host: { heavy: [6, 2], light: [3, 1], cav: [3, 1] }, turns: 12 },
    breakLoyalty: 20,
    // The gathering at the Carnutes, the turn after Rome comes: the druids at `mark` or more name your best general
    // war-leader (`morale` while the consul's war lasts) and each people of the league sends `band`; under it they bar
    // him (the old ban: −10 morale until the `offering`) and the least loyal client of the league goes home.
    gather: { mark: 50, morale: 6, offering: 150, band: { heavy: [1, 1] } },
    // The Principate of Gaul (the consul beaten, or his army broken): your Celtic clients' loyalty climbs `loyaltyAdd` a
    // turn more and never falls under `loyaltyFloor`. The consul's year: `rome.turns` after he sets out, he goes home.
    won: { loyaltyAdd: 2, loyaltyFloor: 50 },
  },
  // Macedon's story since 2026-11-17 (politics-pyrrhus.js; docs/features/Implemented/signature-stories-pass.md §3): the Eagle of
  // Epirus. On `turn` Pyrrhus marches on Pella from Epirus at the head of `host` ([count, tier] a class); the Galatians' price and the men they add to the capital's garrison; the turns before he leaves for the
  // Peloponnese whatever happens; the Phalanx's mark below which half an army goes over to him.
  pyrrhus: {
    turn: 3,
    general: 'Pyrrhus',
    level: 7,
    host: { heavy: [6, 2], light: [3, 1], cav: [5, 2] },   // no elephants: Epirus has none of its own (the user)
    galatians: { cost: 150, troops: 6 },
    rideOut: { battleMoraleBonus: 3 },
    leaveTurns: 10,
    levyMark: 40,
    tombsTurns: 4,   // the tombs at Aegae: this many turns into his war, or as soon as he takes a town of yours
    tombsCost: 100,  // what the tombs cost to restore quietly
    // his head: Epirus's opinion of you, moved by how you treat it; what each ending leaves for good
    honour: 25,
    armyKing: { battleMoraleBonus: 3, recruitGoldMult: 0.95 },
    wonBack: { battleMoraleBonus: 1 },
    sonWait: 6,   // turns after his death before his son raids and Athens rises (the beats' story: 'pyrrhus_dead')
  },
  // Hannibal comes on a card (arc_barcid_hannibal) with your first town in Spain, or at Carthage by hannibalByTurn
  // whatever the road you took to Rome; the card starts the story.
  barcid: {
    hannibal: 'Hannibal Barca',
    spain: ['hispania', 'lusitania'],
    hannibalByTurn: 25,
    // the army he comes with: [count, tier] a class, and his people's special (Carthage's war elephants)
    army: { heavy: [2, 2], light: [2, 1], cav: [1, 1], special: 2 },
    brothers: ['Hasdrubal Barca', 'Mago Barca'],
  },
};
window.POLITICS_CONSTANTS = POLITICS_CONSTANTS;

// ── §18b  STANCES AND DEEDS (diplomacy-politics-v2.md §4.4) ───────────────
// Each bloc holds one stance. A deed is something you choose to do abroad; it moves the blocs by stance.
const STANCES = {
  war:   { label: 'War',   glyph: 'gladii' },
  peace: { label: 'Peace', glyph: 'caduceus' },
  trade: { label: 'Trade', glyph: 'nummi' },
  land:  { label: 'Land',  glyph: 'spica' },
};
const POLITICS_DEEDS = {
  declareClaim:    { war: 4, peace: -2 },            // declare a war with a claim
  declareNoClaim:  { war: 2, peace: -6 },            // without one; break a truce or an alliance
  callAnswered:    { war: 2 },                       // answer a call to arms
  callDeclined:    { war: -3, peace: -3 },           // decline one, and the alliance breaks
  townTaken:       { war: 1, land: 1 },              // take a town in a war
  peaceGains:      { war: 3, peace: 2, land: 2 },    // reparations, a town, a client freed, vassalage
  peaceWhite:      { war: -2, peace: 3, trade: 1 },
  tributePaid:     { war: -5, peace: 1, land: -3 },  // accept an ultimatum, pay a tribute demanded, cede a town
  tradeSigned:     { peace: 1, trade: 4 },
  tradeBroken:     { trade: -4 },                    // declare war on a power you trade with
  pactSigned:      { war: -1, peace: 3, trade: 1 },  // a non-aggression pact or an alliance
  subjectGained:   { land: 3 },                      // a client or a vassal
  subjectAdmitted: { land: 4 },                      // annexed
  subjectLost:     { land: -4 },                     // lost or released
};
/** Each deed in a few words: the Politics panel's (what moves a bloc). */
const POLITICS_DEED_WORDS = {
  declareClaim: 'War, with a claim', declareNoClaim: 'War without one, a truce broken', callAnswered: 'An ally’s call answered',
  callDeclined: 'An ally’s call declined', townTaken: 'A town taken', peaceGains: 'Peace with gains', peaceWhite: 'A white peace',
  tributePaid: 'Tribute paid, a town ceded', tradeSigned: 'A trade pact', tradeBroken: 'War on a trade partner',
  pactSigned: 'A pact or alliance', subjectGained: 'A client gained', subjectAdmitted: 'A subject annexed', subjectLost: 'A subject lost',
};

// ── §18c  RULING CLASSES (ruling-classes.md, ruling-<id>.md) ─────────────────
// One council per playable faction, read for the player only (the AI runs no
// politics). `style` picks the engine branch in politics.js: 'election' (a bloc
// and two seats for a fixed term, on a calendar), 'favour' (a standing grant that
// must be kept up), 'assembly' (a course put to a vote, one Speaker).
// Blocs use the SENATE_FACTIONS shape plus `course` (assembly) and `gift`
// (the patron's retinue: troops / cavalry at the capital, or gold).
// `words` fill {bloc} {rival} {old} {course} {n} {cost} {skills}. Rome's words are
// the Senate's text as it was, character for character.
// Signature arcs (and their text) live in politics-arcs.js.
const _OPPOSITION_LATIN_ROME = 'Factio Adversa';

const RULING_CLASSES = {
  rome: {
    style: 'election',
    glyph: 'capitolium',
    blocs: SENATE_FACTIONS,
    empireBlocs: IMPERIAL_FACTIONS,
    words: {
      topbar: 'Politics & Senate',
      councilTab: 'The Senate', blocWord: 'bloc', zoneHigh: 'offers a protégé',
      era: 'Year of the Consulship {n}',
      blocsHead: 'The blocs',
      officeHead: 'The consulship',
      officeCurrent: 'Current consulship',
      seat1: 'Military Consul', seat2: 'Civil Consul',
      vacancyName: 'Interregnum',
      vacancyPanel: 'No Consuls are seated.',
      vacancyLog: 'No Consuls elected. An interregnum weakens Rome\'s coffers.',
      calendarHead: 'The calendar', calendarRow: 'Senate sits',
      historyHead: 'Recent sessions',
      callHead: 'The Senate convenes',
      callBody: 'A new consulship is due this turn. Elevate a bloc for {n} turns, or let the seat stand empty.',
      callBtn: 'Choose Consuls',
      seatHeld: 'Holds the consulship', seatHigh: 'Commands the Senate',
      seatLow: 'Sidelined in the Forum', seatMid: 'In the Senate',
      logHigh: '{bloc} now command the Senate (influence {n}).',
      logFall: '{bloc} lose their grip on the Senate.',
      logLow: '{bloc} are sidelined in the Forum.',
      termEnded: 'The Consulship of the {bloc} has ended.',
      elected: 'The Senate elects Consuls of the {bloc}',
      court: 'Gifts and favours flow to the {bloc} ({cost} Au).',
      courtTip: 'Gifts and favours: influence +{n}',
      courtBtn: 'Court', denounceBtn: 'Denounce',
      denounce: 'Your orators denounce the {bloc} in the Forum',
      denounceRival: ' — the {rival} take the ground.',
      denounceHeld: 'They hold the consulship — wait out the term',
      popupTitle: 'The Senate Convenes',
      popupLede: 'Elevate a bloc to the Consulship for {n} turns, or skip into interregnum.',
      nominateBtn: 'Nominate Consuls', skipBtn: 'Skip · Interregnum',
      nudgeLead: 'The Senate convenes this turn — ', nudgeAct: 'nominate your Consuls',
      realm: 'Consulship of the {bloc}',
      modUnrestOnPick: 'Unrest on election',
      latin: 'Clientela', latinOpposition: _OPPOSITION_LATIN_ROME,
    },
    // The Kingdom of Rome (the Scipios' king's road, politics-scipio.js) turns the Senate to the favour style.
    kingdom: {
      style: 'favour',
      glyph: 'diadema',
      words: {
        topbar: 'Politics & the king’s court',
        councilTab: 'The king’s court',
        era: 'Year {n} of the kingdom',
        favourName: 'The King’s Favour',
        blocsHead: 'At court', officeHead: 'The king’s court',
        seat1: 'Master of the Horse', seat2: 'Prefect of the City',
        vacancyName: 'The King Alone',
        vacancyPanel: 'No bloc holds the king’s favour.',
        vacancyLog: 'The king withdraws his favour; the great families wait outside his door.',
        calendarRow: 'The favour may turn',
        historyHead: 'Past favourites',
        seatHeld: 'Holds the favour', seatHigh: 'Dominates the court', seatLow: 'Kept from the king', seatMid: 'At court',
        logHigh: 'The {bloc} now dominate the king’s court (influence {n}).',
        logFall: 'The {bloc} lose their hold on the court.',
        logLow: 'The {bloc} are kept from the king.',
        granted: 'The king grants his favour to the {bloc}',
        moved: 'The king turns from the {old} to the {bloc}. The {old} will not forget it.',
        slipping: 'The {bloc} take the king’s gifts and give little back.',
        court: 'Gifts from the king’s treasury go to the {bloc} ({cost} Au).',
        courtTip: 'The king’s gifts: influence +{n}',
        denounce: 'You disgrace the {bloc} before the court',
        denounceRival: ' — the {rival} take their place.',
        denounceHeld: 'They hold the favour — move it first',
        grantLede: 'Raise a bloc to the king’s favour. It stays until you move it — and it must be kept.',
        moveLede: 'Turn the king’s favour to another bloc. It stays until you move it again — no sooner than {n} turns.',
        grantBtn: 'Grant the favour', moveBtn: 'Move the favour', aloneBtn: 'The King Alone',
        nudgeLead: 'The king’s court waits on his favour — ', nudgeAct: 'grant it',
        realm: 'Favour of the {bloc}',
        modUnrestOnPick: 'Unrest on gaining favour',
        latin: 'The king’s court', latinOpposition: 'The king’s court',
      },
      help: {
        title: 'The King’s Court',
        html: '<p><span class="howto-sub">The four blocs</span>The <b>Optimates</b>, the <b>Populares</b>, the <b>Equites</b> and the <b>Pontifices</b> still hold influence, and each still has a rival. The Senate no longer elects: the king grants his favour to one bloc, and its effects apply while he keeps it.<span class="howto-sub">The favour</span>Grant it from the Politics panel. It must be kept with gifts, and it may move to another bloc no sooner than a few turns after it was given — never straight to the favourite’s rival.</p>',
      },
    },
    events: {
      patron: {
        title: 'A Patron of the {bloc}',
        body: 'A leading figure of the {bloc} offers their protégé to your service — a commander shaped in the bloc\'s mould. Accepting binds you to the faction; declining offends them; proposing your own terms leaves both sides uncommitted.',
        accept: 'Accept the patron\'s gift', acceptPreview: '"A commander shaped in the bloc\'s mould."',
        gifts: 'Send a gift in his place', giftsPreview: '"Neither gift nor offence."',
        decline: 'Decline politely', declinePreview: '"The offer is refused. They will remember it."',
        noPostLog: 'The patron\'s protégé could not find a posting.',
        fallbackName: 'Patron of {bloc}',
      },
      opposition: [
        { t: 'Forum Boycott',
          b: 'The {bloc}, denied the consulship, have organised a public boycott of the Forum. Merchants are being pressured not to trade on days when your allies hold the market. The streets are loud with their supporters.',
          c: ['Buy votes and flood the Forum with speakers', 'Denounce the boycott publicly', 'Let the boycott run its course'],
          p: ['"Money outlasts rhetoric."', '"Aggression from strength reads as confidence."', '"Inaction is its own answer — and not a good one."'] },
        { t: 'Hostile Motion',
          b: 'The {bloc} have tabled a motion in the Senate challenging the accounting of your last campaign. The motion is largely symbolic — but it is loud, embarrassing, and the wrong kind of attention at the wrong time. Your allies are asking whether you intend to respond.',
          c: ['Pay the senatorial bribe', 'Challenge the motion on the floor', 'Ignore it entirely'],
          p: ['"Silver lubricates even hostile gears."', '"Winning the floor costs something."', '"They will take silence as permission to escalate."'],
          w: ['The motion dies quietly', null, null] },
        { t: 'Leaked Correspondence',
          b: 'Letters — purportedly from your office — are circulating in the Forum. Whether they are authentic, forged, or selectively edited hardly matters now. They call leading figures of the {bloc} enemies of the state, and the damage is being done in public, one reading at a time.',
          c: ['Officially deny and issue a written correction', 'Silence those responsible', 'Maintain distance — you had nothing to do with it'],
          p: ['"A scandal answered quickly loses half its force."', '"Some things are best handled quietly."', '"Distance has its own kind of cost."'],
          w: [null, 'No public unrest', null] },
      ],
    },
  },

  carthage: {"style":"election","words":{"topbar":"Politics & the Elders"}},

  parthia: {"style":"favour","words":{"topbar":"Politics & the Megistanes"}},

  egypt: {"style":"favour","words":{"topbar":"Politics & the King’s Friends"}},

  pontic: {"style":"favour","words":{"topbar":"Politics & the royal council"}},

  gaul: {"style":"assembly","words":{"topbar":"Politics & the council of chiefs"}},

  macedon: {"style":"assembly","words":{"topbar":"Politics & the army assembly"}},
};
window.RULING_CLASSES = RULING_CLASSES;

// Each council's story on the Events panel's Story tab (js/events-story.js, docs/features/Implemented/events-story.md): its seal;
// the eyebrow its cards carry (its chapters are the journal's entries under it); its title banner, img/events/
// <banner>-<people> once painted (scripts/event-art-painted/scenes/<banner>.js), else the latest chapter's picture;
// and the lower corner the story's name sits in, the one its banner keeps quiet.
const STORY_LOOKS = {
  rome:     { seal: 'laurus',   eyebrow: 'The Scipios',              banner: 'story_scipios', name: 'right' },
  carthage: { seal: 'gladius',  eyebrow: 'The house of Barca',       banner: 'story_barca',   name: 'left' },
  macedon:  { seal: 'aquila',   eyebrow: 'The Eagle of Epirus',      banner: 'story_eagle',   name: 'right' },
  egypt:    { seal: 'sol',      eyebrow: 'The King in Cyrene',       banner: 'story_cyrene',  name: 'left' },
  gaul:     { seal: 'vexillum', eyebrow: 'The First People of Gaul', banner: 'story_gaul',    name: 'right' },
  parthia:  { seal: 'eques',    eyebrow: 'The Day of Liberty',       banner: 'story_liberty', name: 'right' },
  pontic:   { seal: 'diadema',  eyebrow: 'The Founder’s Crown',      banner: 'story_founder', name: 'left' },
};
window.STORY_LOOKS = STORY_LOOKS;
