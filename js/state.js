// ── 2. GAME STATE ─────────────────────────────────────────────────────────────
// G is the single source of truth for all runtime game data.
// Everything that changes during a game lives here.
let G = {
  turn:           1,           // current turn number
  gold:           600,          // starting treasury (Au) — v1.1: raised from 380 to fund a real starter army on top of recurring upkeep
  phase:          'campaign',  // 'campaign' or 'battle'
  selected:       null,        // id of the currently selected region (or null)
  agents:         {},          // your agents (espionage.js): { id: { name, ops, postedTo, arrives, returns, lastOp } }
  intel:          {},          // what you know: { regionId | 'host:'+armyId: { report, turnsLeft } }
  start:          '272',       // the date the campaign opened at (start-dates.js); a save without one: 272
  regions:        NODES.map(n => ({ ...n })),  // live copy of all region data
  aiGold:         { rome:550, carthage:600, gaul:500, egypt:550, macedon:500, epirus:320, parthia:450, pontic:440, bithynia:400, attalid:420, galatia:300, cappadocia:380, seleucid:560, armenia:420 },
  sieges:         {},  // { [cityId]: { armyId, fortReduction } } — active sieges  // AI treasuries
  aiRel:          { rome:-12, carthage:-10, gaul:-10, egypt:-10, macedon:-10, epirus:-10, parthia:-20, pontic:-15, bithynia:-12, attalid:-10, galatia:-10, cappadocia:-8, seleucid:-18, armenia:-8 }, // AI relations (-100=war, 100=ally)
  aiPacts:        {},  // { factionId: { type:'nap'|'trade'|'alliance', turnsLeft:N } }
  pendingDipEvents: [], // AI-initiated diplomatic events queued for player response
  decisions:      [],  // open council and event choices, rebuilt from data on load (decisions.js)
  unrest:         0,     // 0–100; if >70 rebellions can occur
  warExhaustion:  0,     // 0–50; each battle raises it; it reduces total income
  roadsBuilt:     0,     // tracks total roads built (used in trade event bonus)
  eventLog:           [],    // lightweight history: [{ id, title, turn, type }]
  eventFiredThisTurn: false, // shared guard — prevents politics + random events both firing same turn
  recentEventIds:     [],    // last 6 event IDs for cooldown / dedup
  followUps:          [],    // promised follow-ups: [{ id, due, last, args, from }] (events-followups.js)
  charges:            [],    // charges running: [{ id, key, start, until, goal, args, from }] (events-charges.js)
  treasuryDryTold:    false, // the treasury's run-dry card shown for this dip below 0 (events-charges.js)
  journal:            [],    // the story pop-ups answered, the last 60, as the cards read (events-journal.js)
  capitalLost:    false, // true after the player's capital is lost; cleared on recapture
  /** Faction chosen at start ('rome', 'carthage', …) — the player's owner key (utils.js playerKey).
   *  Every power's entry in aiGold / aiRel is seeded above; seatPlayerFaction drops the player's. */
  playerCampaignFaction: 'rome',
  /** Difficulty chosen at campaign start ('easy'|'normal'|'hard'), locked for the run.
   *  See js/difficulty.js + DIFFICULTY_CONSTANTS. Old saves lack it → read as 'normal'. */
  difficulty:     'normal',
  towns:          {},    // province town ownership — populated by initTownOwnership()
  selectedArmy:   null,  // id of clicked army marker
  generals:       {},    // { [generalId]: { id, name, level, xp, skills:[], pendingSkillPick, battles, homeRegionId, armyId|null } }
  armies:         {},    // { armyId: { id, troops, …, homeRegionId: muster/origin (not unique per city), locationId } }
  troopProgress:  {},    // { [factionId]: { heavy, light, cav, arc, battleWins, lastGeneralLevel, lastGeneralBattles } }
  mercMarket: {
    turn: 0,             // the offers are kept for this turn, redrawn when it changes
    byRegion: {},        // { [regionId]: { ids: 4 MERC_POOL ids, tiers: the tier each rolled (MERC_TIER_ODDS) } }
  },
  townData:        {},    // { townId: { provinceId, name, type, troops, cavalry, archers, fort, road, buildings, acted } }
  townActions:     {},    // per-town actions used this turn: { townId: true }
  townRecruits:    {},    // recruit count this turn per city: { townId: 0..ARMY_RECRUIT_BRANCHES_PER_TURN }
  townLastPublicWorks: {},// last turn Public Works was invoked per region (Romanization cooldown). See js/romanization.js.
  // Note: each entry in G.regions also carries a `romanization` field (0..100, only
  // meaningful on the player's regions), seeded by initRomanizationDefaults() in
  // js/romanization.js. The companion fields `_romzNative`, `_romzColoniaBonus`,
  // and `_romzPostRebellionUntilTurn` are managed by the same module.
  // ── Politics — the player's council (Rome's Senate here; politics.ensurePoliticsState
  //    re-keys the bloc maps to any other faction's own). Slice owned by js/politics.js;
  //    mutated only through actions.shiftInfluence / nominateConsuls /
  //    skipNomination / crossRubicon. Default-init and
  //    save migration via politics.ensurePoliticsState() (called from loadGame).
  //    See docs/features/Implemented/politics-senate.md.
  politics: {
    mode: 'republic',                 // 'republic' | 'empire'
    influence: { optimates: 50, populares: 50, equites: 50, pontifices: 50 },
    consuls: null,                    // { factionId, military, civil, turnsLeft, perkAligned }
    cooldowns: { optimates: 0, populares: 0, equites: 0, pontifices: 0 },
    interregnumTurnsLeft: 0,
    lastSenateTurnHandled: 0,         // guards against repeat convenes on the same cadence turn
    patronFiredThisTurn: false,
    caesar: {
      arcStarted: false,
      arcStage: null,                 // 'rubicon'|'dictator'|'ides'|'lifelong'|'civilwar'|'scattered'|'restored'
      generalId: null,
      turnsInStage: 0,
      stalemateTurnsLeft: 0,
      civilWarTurnsLeft: 0,
    },
    history: [],                      // { turn, factionId, consuls:[genId,genId] }, capped
  },
  missions: {
    version: 1,
    byFaction: {},
    buffs: {
      global_income: 0,
      infantry_attack: 0,
      infantry_defense_owned: 0,
      morale_owned: 0,
      morale_global: 0,
      movement_pct: 0,
    },
    rewardHistory: [],
  },
  chronicle: [],                      // the record's lines, newest last, capped (chronicle.js)
  stats: {
    battlesWon:       0,
    battlesLost:      0,
    regionsConquered: 0,
    regionsLost:      0,   // towns of yours taken from you, not given (romanization.js captureRegion)
    turnCount:        0,
    // End-stats screen (L3). Additive + guarded via ensureStatsState() — old
    // saves back-fill these to 0 / []. See docs/features/Implemented/end-stats-screen.md.
    goldEarned:       0,   // Σ actions.gainGold
    goldSpent:        0,   // Σ actions.spendGold
    warsDeclared:     0,   // wars the player started (diploEnterWar aggressor=rome)
    subjectsTaken:    0,   // vassals + clients taken under Rome
    peakIncome:       0,   // highest single-turn income reached
    milestones:       [],  // curated campaign chronicle: [{turn, text, weight}]
    _milestoneFlags:  {},  // one-shot guards (province thresholds, first victory)
  }
};

// Battle version counter — incremented whenever a new battle starts.
// Each battle captures its version at creation; if it no longer matches,
// the animation loop silently stops. This prevents stacking loops.
let battleVersion = 0;

// Current battle command and playback speed — set by the HUD buttons during battle
let battleCommand = { mentality: 'balanced', formation: 'standard', speed: 1 };
