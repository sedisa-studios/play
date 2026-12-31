// ─────────────────────────────────────────────────
// data-events.js — the random events, one record each (docs/features/Implemented/events-v2.md §2.2). Pure data:
// the engine is random-events.js, which reads a record for both the card and what it does, so the two
// can't say different things. The councils' own events stay in data-politics-events.js and join the
// same pool (politics-events.js).
//
// A record:
//   id        kept in saves (G.recentEventIds, G.decisions, G.eventLog): never rename one
//   weight    its share of the roll, always given
//   kind      what its card is about (EVENT_KINDS, data-event-kinds.js), where nothing else on it says so
//   tone      'good' | 'bad' | ''    (the pop-up's eyebrow and glyph; bad luck weighs bad events up)
//   when      its gate (below); every city and general its choices name must also be there
//   module    only a people that runs this system (II.flavour.has: 'senate')
//   factions  only these peoples · not: never these · cultures: only these cultures
//   place     the city it is about, picked when it fires (a kind of city, below): without one it can't fire
//   man       the general it is about, picked when it fires: 'senior' (the highest, level 2+) ·
//             'proud' (the highest of level 3+ with 5 battles) · 'field' (one whose army stands outside your land).
//             His bust takes the emblem's place.
//             manOptional: no man never holds the card back (a version's noMan: { body, fx } stands in) ·
//             manFor: [peoples] only these peoples' versions are about him
//   neighbour the power it is about, picked when it fires: 'border' (its land touches yours) · 'met' ·
//             'unmet' — a great power still on the map · 'watch' (on your border, else at war with you) · 'beaten'
//             (the one you last beat at sea, any people that still holds a town)
//   of        a follow-up's parent (events-v2.md §7.2): weight 0, it comes only when a choice promises it
//             (`then`), about the parent's own city (as its own place), man and power, or not at all
//   wait      a follow-up's turns past its due turn it may wait for its gate before it lapses (default 0)
//   art       { level: 1 | 2 | 3, of? } its picture's level (events-v2.md §2.10): level 1 is img/events/<id>,
//             2 and 3 <id>-<people>; a version may name its own (`pic`)
//   recheck   its gate is asked again each time it shows: a card held a turn lapses once it fails
//   on        a reaction (events-v2.md §9, events-reactions.js): the moment it answers — victory · defeat ·
//             siege · death · war · peace · contact · lost. Weight 0: the moment brings it, its general, its
//             power and its town in the args, as `man`, `neighbour` and `place` 'moment' (a dead man's name and
//             bust kept). `scale`: its gold, prices, unrest and blocs times the lost town's weight (1 / 2 / 3)
//   beat      a historical moment (events-v2.md §11.4, events-beats.js): its condition; weight 0, prio 2, once a
//             campaign. power: the power it is about (its {neighbour}, whom opinion and claims reach), or 'taker'
//             (the power that took your town, the one lostLately counts)
//   base      the plain text and effects: scaffolding, until every people has its own version
//   versions  { <faction>: … } a people's own: eyebrow, title, latin, short, body, fx, choices, pic. A
//             version's choices go over the base's one by one; a choice with no effect of its own keeps
//             the base's (text only: the gap check in the debug panel lists it as words, not its own).
//             when, place: its own gate and city kind for that people (Egypt's thaw in Autumn, events-v2.md §11.9 8).
//             titleMany (and latinMany, its subtitle): its title when its place is several towns ('risen'). standing: what holds while it
//             is up, in its box under the story (not an effect): 'strain' (the empty treasury's, with its
//             numbers as it bites now) or [{ label, value, glyph, tone }]. capital: { title, latin, body }, a
//             town lost's words when it is your capital (what its fall cost under the story). ofAge: { body },
//             a general's death's words when he died of his years, not in battle (generals.js)
//
// Its words (title, latin, short, body, eyebrow, a choice's label and preview) may hold tokens: {city}
// (its place) · {province} (the place's) · {capital} · {general} (its man) · {neighbour} (its power) ·
// {count} (how many towns, with 'risen': 'Two') · {raiders} (the people across its town's border, EVENT_RAIDERS
// below) · {people} · {adj} · any word of the people's flavour by
// its key ({council}, {army}, {seers} …). A capital first letter capitalises the word ({Council}). A
// token the record can't fill is a gap.
//
// A choice: label, preview, tone, then its effects. A notice's effects are its `fx`, in the same keys.
//   cost      a price, barred below it            gold     gained (+) or lost (−), never below 0
//   unrest    ± the realm's                       we       ± war-weariness
//   blocs     { bloc: ± } the council's; { port: {…}, inland: {…} } by whether the record's town is a port
//   timed     { turns, mods, label, tone, id? } a bundle for N turns (its id the record's, or its own)
//   troops    { n, at, unit?, cap? } or a list    fort     { n, at }  ± walls, 0–3
//   income    { n, at } ± a city's, for good      xp       ± the man's XP (no battle counted)
//   colony    { at } a Colonia in that city, free (actions.grantColonia), unless it has one
//   resist    { n, at } ± a city's resistance, 0–100: above 0 it is pacifying again (settlement.js)
//   building  { n, at, id? } ± a level of the building named, or of the city's best; never under 1 —
//             a fall past it puts the building out for repair for the turn (province.js)
//   general   'new' (level 1) | 'new2' (level 2) at `at`, `name` a named man ('Xanthippus') · 'son' (level 2, his
//             father's family name, at the capital) · 'dismiss' the man
//   skill     the man gains a skill pick          ready    the man's army may move again this turn
//   then      { id, in: [min, max] } a promise: the follow-up `id` comes that many turns on (not shown);
//             { id, or, odds, in } a gamble: `id` at those odds, else `or`;
//             { id, on: 'peace' } at your next peace, in that reaction's place
//   charge    '<id>' takes on a charge (EVENT_CHARGES, below): a goal with a clock and an ending either way
//   desert    { n } the army unpaid: n stacks leave your armies, hired bands first
//   opinion   { n } the record's power's opinion of you (fading a point a turn) · { n, of: 'foes' } every
//             power at war with it · or a list of both                (events-reactions.js, as are the three below)
//   claim     { turns } a claim on the record's power, to take its town back
//   loyalty   ± every subject of yours            siege    { breach, food } the record's siege: breach
//             (0–100), the town's food (turns of stores)
//   veterans  { tier } a unit of your line foot at that tier joins the army nearest your capital (or a new one)
//   hire      { at, band? } a band from that town's market, or that MERC_POOL band, joins the army nearest it,
//             no hire to pay
//   intel     { turns } the record's power's largest land army seen on the map    omen  'good' your next battle's
//             sign is a good one        (the four above are events-catalogue.js's)
//   meter     { n } the crisis's meter at once · { rate, turns } a row among its drivers for some turns ·
//             of: 'famine' that crisis's meter, open or not (without it, the open crisis's)
//   rise      { at, n } a town of yours rises (never the capital), then the next most restless up to n
//   thin      { pct } every land army of yours loses that share of its men · { pct, of: 'man' } the man's army
//             (the three above are events-crises.js's)
//   none      nothing at all
// A crisis's card (data-events-crises.js, events-crises.js) adds: crisis, stage (1 · 2 · 'good' · 'bad'),
// prio 1, place and neighbour 'crisis' (the crisis's town and power); `charge: 'way'` (its way out); on the
// relieved card fxWay (its effects when the way out ended it) and byWay (a sentence more then).
// A story about one city moves that city (resist, building, its garrison, its income); the realm's
// unrest is for stories about the whole realm (events-v2.md §2.3).
// Gold and prices are Au, or a share of a turn's income: { turns: 0.5 }, plus { per: 'road' |
// 'assimilated', each } for each road or each city of yours that has taken to your ways.
// A city `at`: random · border (beside an independent) · frontier (beside anyone's land) ·
// outlying (a frontier city, not the capital) · wallable (a frontier city under the top wall) · largest ·
// largest2 · richest · poorest · port · fortified · built (one with a building) · capital · all · restless ·
// hungriest (both never the capital) · raided (beside a tribe, else any frontier town) · assimilated (the town most taken to your ways) · road (a town a road runs
// through) · crisis (the crisis's town) · settle (a frontier town without a Colonia, for `colony`) · a town's id ('athenae'), when it is yours. It is picked when the event fires and kept, so the
// card and the effect agree; without `at` an effect is about the record's place. Three more name cities
// that aren't yours, or follow the place: risen (the turn's risen towns, the one that mattered most
// first; kept while it isn't yours) · lost (a charge's city, kept whoever holds it) · beside (your cities
// beside the record's place; there may be none).
//
// when: turnMin, war, tradePact, coastal, seasons, won, unrestMin, weMin, blocMin, blocMax, any: [...],
//       regionsMin, provincesMin, roadsMin, assimilated (a city at least this far), garrisonMin,
//       generalsMax, seaWin (a sea battle won in the last three turns), fleet, poor (the treasury under
//       half a turn's income, or spending more than it earns), broke (the treasury below 0)
// Loads before random-events.js.
// ─────────────────────────────────────────────────

const EVENT_RECORDS = [

  // ── Notices: good ─────────────────────────────────────────────────────────

  // E6 (events-v2.md §11.1): a surplus to spend three ways — the treasury, the city's feast, the seed.
  { id: '_ev_abundantia', art: { level: 3 }, weight: 4, tone: 'good',
    base: { title: 'The Granaries Overflow', body: 'The summer rains came at exactly the right moment. Your grain stores are full, the harvest-tax has been collected without complaint, and the markets of your provinces bustle with traders. The treasurers report a surplus, and ask what is to be done with it.',
      choices: [
        { label: 'Sell it into the treasury', tone: 'good', gold: { turns: 0.4 }, preview: '"Grain rots. Silver keeps."' },
        { label: 'Feast the city', tone: 'good', unrest: -15, preview: '"A full belly forgives a great deal."' },
        { label: 'Store the seed for next year', tone: 'good', timed: { turns: 6, mods: { cityIncomeMult: 1.05 }, label: 'city income +5%', tone: 'good' }, preview: '"Next year\'s harvest starts in this year\'s barn."' },
      ] },
    versions: {
      rome: { eyebrow: 'The quaestors', title: 'Abundantia', latin: 'The Granaries Overflow',
        body: 'The summer rains came at exactly the right moment. The public granaries are full, the tithe has come in without complaint, and the markets bustle with traders. The quaestors report a surplus, and ask the Senate what is to be done with it.',
        choices: [
          { label: 'Sell it to the grain merchants', tone: 'good', gold: { turns: 0.4 }, blocs: { equites: 4 }, preview: '"The Equites know which ports are hungry, and what they\'ll pay."' },
          { label: 'Give it to the plebs', tone: 'good', unrest: -15, blocs: { populares: 4 }, preview: '"Cheap bread in the Forum, and the Populares take the credit."' },
          { label: 'Keep it as seed for next year', tone: 'good', timed: { turns: 6, mods: { cityIncomeMult: 1.05 }, label: 'city income +5%' }, blocs: { optimates: 4 }, preview: '"Thrift. For once the Optimates approve."' },
        ] },
    } },

  { id: '_ev_mare_nostrum_favours_the_bold', art: { level: 2 }, weight: 4, tone: 'good', when: { coastal: true, tradePact: true },
    base: { title: 'Eastern Trade Windfall', body: 'A merchant fleet has returned laden with goods from the eastern markets — silk, spices, and dyed cloth from Alexandria. The harbour-masters report record volumes this season, and the customs duties flow freely into your coffers.',
      fx: { gold: { turns: 0.25, per: 'road', each: 30 } } },
    versions: {
      rome: { eyebrow: 'The Equites', title: 'Mare Nostrum', latin: 'Eastern Trade Windfall',
        body: 'A merchant fleet out of Ostia has come back from the eastern markets laden with papyrus, perfume and dyed cloth from Alexandria. The harbour-masters report record cargoes and the customs duties are pouring in, and the Equites who put up the money for the voyage are very pleased with themselves.',
        fx: { gold: { turns: 0.25, per: 'road', each: 30 }, blocs: { equites: 4 } } },
    } },

  // E6: Rome's council takes it over as _cev_rome_grant (events-v2.md §11.2); kept, weight 0, for a save that holds it.
  { id: '_ev_dona_senatus', module: 'senate', weight: 0, tone: 'good',
    base: { title: 'Dona Senatus', latin: 'The Senate Awards a Grant', body: 'Word arrives from Rome: the Senate, moved by your campaigns and the territories brought under Roman dominion, has voted to release funds from the aerarium. It is a political gesture as much as a financial one — but the gold is real.',
      fx: { gold: { turns: 0.5 } } } },

  // C3: only a fleet that has just won at sea secures the lanes; the old "Carthage +15" was never applied.
  // E6: the power you beat at sea resents it; its enemies don't (events-v2.md §11.1).
  { id: '_ev_victoria_navalis', art: { level: 3 }, weight: 4, tone: 'good', when: { fleet: true, seaWin: true }, neighbour: 'beaten',
    base: { title: 'Dominion of the Seas', body: 'Your fleets have driven {neighbour}\'s ships from the principal sea lanes. Coastal trade flows unimpeded, grain shipments arrive on time, and enemy commerce is strangled at the source. The Treasury benefits directly.',
      fx: { gold: { turns: 0.3 }, opinion: [{ n: -10 }, { n: 5, of: 'foes' }] } },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Victoria Navalis', latin: 'Dominion of the Seas',
        body: 'The fleet has broken {neighbour}\'s ships and chased the rest into port. Their beaks are to hang on the Rostra, as Antium\'s do, and the grain ships come into Ostia without escort. The rowers, the poorest citizens of Rome, walk through the Forum today as if they owned it.',
        fx: { gold: { turns: 0.3 }, opinion: [{ n: -10 }, { n: 5, of: 'foes' }], blocs: { populares: 4 } } },
    } },

  { id: '_ev_adventus_ducis', kind: 'army', art: { level: 3 }, weight: 4, tone: 'good',
    base: { title: 'A Commander of Renown Arrives', body: 'A veteran officer — blooded in campaigns you have not yet fought — arrives at your camp and offers his sword. He is accompanied by a company of hardened soldiers who followed him out of loyalty rather than orders.',
      fx: { veterans: { tier: 2 } } },
    versions: {
      rome: { eyebrow: 'The legions', title: 'Adventus Ducis', latin: 'A Commander of Renown Arrives',
        body: 'A grey-haired centurion has come into camp with the men of his old century behind him. He was first spear of his legion under Curius Dentatus, and stood in the line at Beneventum when the elephants came. He asks for nothing but a place in the line, for him and for them, and the Forum already knows his name.',
        fx: { veterans: { tier: 2 }, blocs: { populares: 4 } } },
    } },

  { id: 'ver_novum', art: { level: 2 }, weight: 4, tone: 'good', when: { seasons: ['Spring'], turnMin: 3 },
    base: { title: 'The Spring Thaw', body: 'Winter breaks early and cleanly. The roads dry faster than usual, the rivers fall to safe fording levels, and the first grain shipments of the year arrive ahead of schedule. The men are restless in the good way — eager, not angry.',
      fx: { unrest: -8, troops: { n: 1, at: 'random', cap: true } } },
    versions: {
      rome: { eyebrow: 'The Pontifices', title: 'Ver Novum', latin: 'The Spring Thaw',
        body: 'March, the month of Mars. The Salii have danced through the city with the sacred shields, the war-trumpets have been purified, and the roads are dry enough to march. The new levy has mustered on the Campus Martius in good order and better spirits.',
        fx: { unrest: -6, troops: { n: 1, at: 'capital', cap: true }, blocs: { pontifices: 4 } } },
    } },

  { id: 'tributum_victorum', art: { level: 3 }, weight: 4, tone: 'good', when: { won: 3, assimilated: 25 }, place: 'assimilated',
    base: { title: 'The Conquered Pay', body: 'Your pacified territories are sending tribute. The tax collectors report that {city} and the other towns that have taken to your ways, seeing stability and opportunity in their submission, have doubled their regular payments. Gratitude — however calculated — has its uses.',
      fx: { gold: { turns: 0.1, per: 'assimilated', each: 20 } } },
    versions: {
      rome: { eyebrow: 'The quaestors', title: 'Tributum Victorum', latin: 'The Conquered Pay',
        body: '{city} has sent its tribute to the quaestors, and a contingent of its young men to serve with the legions, as an ally of Rome should. The other towns that have taken to Roman ways are paying theirs in full and on time.',
        fx: { gold: { turns: 0.1, per: 'assimilated', each: 20 }, troops: { n: 1, at: 'capital' } } },
    } },

  // E6: the report is about a real power's army, shown on the map (events-catalogue.js intel; events-v2.md §11.1).
  { id: 'speculatores', art: { level: 2 }, weight: 4, tone: 'good', when: { turnMin: 4 }, neighbour: 'watch',
    base: { title: 'Eyes in the Field', body: 'A report arrives from your spy network: garrison strengths, planned movements, internal tensions in {neighbour}\'s camps. The information is a few days old at best — but it is better than marching blind, and the intercepted trade manifests alone are worth something.',
      fx: { gold: { turns: 0.15 }, intel: { turns: 3 } } },
    versions: {
      rome: { eyebrow: 'The speculatores', title: 'Speculatores', latin: 'Eyes in the Field',
        body: 'Speculatores back from {neighbour}\'s land have brought a full account of its largest army: where it lies, how many, how well fed. They picked up a merchant\'s ledger on the way, worth something in itself. The Optimates like a war they can see coming.',
        fx: { gold: { turns: 0.1 }, intel: { turns: 3 }, blocs: { optimates: 4 } } },
    } },

  { id: 'via_militaris', art: { level: 3 }, weight: 4, tone: 'good', when: { roadsMin: 3 }, place: 'road',
    base: { title: 'The Road Pays for Itself', body: 'The merchant guilds of {city} report a record volume of trade traffic this season — attributing it directly to the road network your engineers have laid. Tolls, customs duties, transit fees: the bookkeepers barely had time to count it all. The road is paying its construction cost back, with interest.',
      fx: { gold: { turns: 0.15, per: 'road', each: 25 } } },
    versions: {
      rome: { eyebrow: 'The censors', title: 'Via Militaris', latin: 'The Road Pays for Itself',
        body: 'The road through {city} has paid for itself. The toll-houses are full, merchants who used to go by sea now go by road, and the censors who let the contracts to build it remind the Senate of their names at every sitting.',
        fx: { gold: { turns: 0.15, per: 'road', each: 25 }, blocs: { optimates: 4 } } },
    } },

  // ── Notices: bad ──────────────────────────────────────────────────────────

  // E6: merged into The Frontier Burns (events-v2.md §11.1); kept, weight 0, for a save that holds it.
  { id: '_ev_incursio_barbarorum', weight: 0, tone: 'bad',
    base: { title: 'Raiders at the Frontier', body: 'A courier arrives mud-splattered and breathless. Barbarian raiders have crossed the frontier, burned three villages, and disappeared back into the forests. The locals have fled to the nearest walled town. They are waiting to see what you do.',
      fx: { gold: { turns: -0.15 }, troops: { n: -3, at: 'border' } } },
    versions: { rome: { title: 'Incursio Barbarorum', latin: 'Raiders at the Frontier', body: 'A courier arrives mud-splattered and breathless. Barbarian raiders have crossed the frontier, burned three villages, and disappeared back into the forests. The locals have fled to the nearest walled town. They are waiting to see what Rome does.' } } },

  // A city with a building to damage; its walls crack too, where it has them.
  { id: '_ev_terrae_motus', weight: 4, tone: 'bad', place: 'built', art: { level: 1 }, moment: 'quake',
    base: { title: 'The Earth Shakes', body: 'A tremor rolls through {province} without warning. In {city} walls crack, a tower leans out over the street, and one of the great buildings comes down in a cloud of dust. The garrison spends the week shoring up what still stands rather than training. The engineers estimate months of repair work ahead.',
      fx: { fort: { n: -1 }, building: { n: -1 } } },
    versions: {
      rome: { eyebrow: 'The Pontifices', title: 'Terrae Motus', latin: 'The Earth Shakes',
        body: 'The earth shook under {city}. Walls cracked, a tower leaned out over the street, and one of the great buildings came down in a cloud of dust. The Senate has declared it a prodigy: the Pontifices have ordered days of prayer, and every shop in {capital} stays shut until the gods are appeased.',
        fx: { fort: { n: -1 }, building: { n: -1 }, blocs: { pontifices: 4, equites: -4 } } },
    } },

  // ── Choices ───────────────────────────────────────────────────────────────

  // The peace's reaction (events-v2.md §9; its id kept: saves). E4b (events-v2-e4-words.md §8): each people's
  // speaker and answers; Egypt's and Carthage's are their councils' old cards (The Veterans' Lots, The Mercenaries
  // at Sicca). The second answer is everyone's promise, due at the next peace.
  { id: '_ev_the_agrarian_debt', on: 'peace', weight: 0, tone: 'bad', art: { level: 3 },
    base: { title: 'The Agrarian Debt', latin: 'Veterans Ask for Their Due', short: 'Agrarian Debt',
      body: 'A delegation of veterans has arrived in the capital. Their spokesman, a grizzled old officer, lays it plainly: they have served their twenty years, buried their comrades in foreign soil, and returned to find their farms foreclosed by creditors. They want land — good land, close to home — or the treasury equivalent. The camps are listening.',
      choices: [
        { label: 'Grant the allotments', tone: 'good', cost: { turns: 0.3 }, unrest: -15, preview: '"The men are satisfied. Word spreads through the ranks."' },
        { label: 'Promise it after the next campaign', unrest: 5, then: { id: '_ev_the_agrarian_debt_due', on: 'peace' }, preview: '"A dangerous gamble — soldiers have long memories."' },
        { label: 'Refuse outright', tone: 'bad', unrest: 25, preview: '"The delegation leaves in cold silence. This will not be forgotten."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Populares', title: 'Lex Agraria', latin: 'The Veterans Ask for Land', short: '',
        body: 'The war is over, and a delegation of veterans has come to Rome. Their spokesman, a grizzled former centurion, lays it plainly: they served their years, buried their comrades in foreign soil, and came home to farms taken by creditors. They want land in a colony of their own. The camps are listening.',
        choices: [
          { label: 'Found a colony', tone: 'good', cost: { turns: 0.4 }, troops: { n: 2, at: 'settle' }, colony: { at: 'settle' }, blocs: { populares: 6, optimates: -6 }, preview: '"Veterans on the frontier: farmers who know how to hold a wall."' },
          { label: 'Promise it after the next campaign', unrest: 5, then: { id: '_ev_the_agrarian_debt_due', on: 'peace' }, preview: '"A dangerous gamble. Soldiers have long memories."' },
          { label: 'Refuse outright', tone: 'bad', unrest: 10, blocs: { populares: -6 }, preview: '"The delegation leaves in cold silence."' },
        ] },
    } },

  // The promise come due (events-v2-e4-words.md §9): its own card, words and answers; its pictures are the
  // peace's (decided 2026-11-10: the same situation, not seven more banners).
  { id: '_ev_the_agrarian_debt_due', of: '_ev_the_agrarian_debt', weight: 0, tone: 'bad', art: { level: 3 },
    base: { title: 'The Promise Comes Due', body: 'The war is over, and the veterans remember what you promised them before the last one.',
      choices: [
        { label: 'Keep it', tone: 'good', cost: { turns: 0.3 }, unrest: -10, preview: '"A promise kept is worth two armies."' },
        { label: 'Break it', tone: 'bad', unrest: 15, preview: '"They will not believe you a third time."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Populares', title: 'Promissum', latin: 'The Veterans Remember',
        body: 'Peace again, and the veterans you put off after the last war are back in the Forum. Their spokesman reminds you, politely, of what you promised. The new veterans stand behind him.',
        choices: [
          { label: 'Found the colony', tone: 'good', cost: { turns: 0.5 }, troops: { n: 2, at: 'settle' }, colony: { at: 'settle' }, blocs: { populares: 8, optimates: -6 }, preview: '"Late, and dearer, but kept."' },
          { label: 'Break your word', tone: 'bad', unrest: 15, blocs: { populares: -8 }, preview: '"Twice refused is never forgotten."' },
        ] },
    } },

  // E6: Raiders at the Frontier and The Frontier Burns as one (events-v2.md §11.1): the raiders named by the people
  // across the town's border ({raiders}, events-catalogue.js); let be, they come back bolder.
  { id: '_ev_limes_on_fire', kind: 'army', art: { level: 3 }, weight: 4, tone: 'bad', place: 'raided',
    base: { title: 'The Frontier Burns', body: '{Raiders} have crossed the frontier by {city} and burned three villages. The locals have fled behind its walls. They are waiting to see what you do. Each day without an answer emboldens the raiders further.',
      choices: [
        { label: 'Pay them to go', cost: { turns: 0.2 }, preview: '"Silver sends them home. It may also bring them back."' },
        { label: 'Send the garrison after them', tone: 'good', troops: { n: -2 }, unrest: -8, preview: '"The raid is repelled. Your arm is long."' },
        { label: 'Let them be', tone: 'bad', unrest: 6, then: { id: '_ev_limes_on_fire_back', in: [2, 4] }, preview: '"They will take what they came for, and remember the way."' },
      ] },
    versions: {
      rome: { eyebrow: 'The legate at {city}', title: 'Incursio', latin: 'The Frontier Burns',
        body: 'A rider has come in from {city} with his horse half dead under him. {Raiders} have crossed the border, burned the farms around the town and driven off the cattle, and the farmers are packed inside its walls. They are waiting to see what Rome does.',
        choices: [
          { label: 'Buy them off', cost: { turns: 0.2 }, blocs: { optimates: -4 }, preview: '"The last time Rome paid barbarians, Brennus threw his sword on the scales."' },
          { label: 'Send the garrison after them', tone: 'good', troops: { n: -2 }, unrest: -8, blocs: { optimates: 4 }, preview: '"Let them learn the road home is longer than the road in."' },
          { label: 'Let them be', tone: 'bad', unrest: 6, then: { id: '_ev_limes_on_fire_back', in: [2, 4] }, blocs: { populares: -4 }, preview: '"The settlers out there are citizens, and the Populares will say so."' },
        ] },
    } },

  { id: '_ev_limes_on_fire_back', art: { level: 3 }, of: '_ev_limes_on_fire', weight: 0, tone: 'bad', place: 'raided',
    base: { title: 'The Raiders Return', body: '{Raiders} have come back to {city}, bolder for having been left alone. This time they came for the town itself: the market is burned and the people blame you for it.',
      fx: { building: { n: -1 }, resist: { n: 15 } } },
    versions: {
      rome: { eyebrow: 'The legate at {city}', title: 'Iterum Ardet', latin: 'The Raiders Return',
        body: '{Raiders} have come back, more of them and bolder. This time they didn\'t stop at the farms: they got over {city}\'s wall by night and set the town alight. In the Senate the Optimates are asking who decided to wait.',
        fx: { building: { n: -1 }, resist: { n: 15 }, blocs: { optimates: -4 } } },
    } },

  // C2: the port is a coastal city of yours (it looked one up in a table keyed by province, and never found one).
  { id: '_ev_negotiatores_at_the_gate', art: { level: 3 }, weight: 3, tone: 'good', place: 'port',
    base: { title: 'The Merchants Seek a Privilege', body: 'A consortium of merchants — shipowners, grain traders, and money-changers — has sent a formal delegation to your council. They propose to finance a portion of your campaign costs in exchange for exclusive trading rights in the harbour of {city}. Their offer is legal, documented, and entirely self-serving.',
      choices: [
        { label: 'Accept their terms', tone: 'good', gold: { turns: 0.1 }, income: { n: -8, at: 'port' }, preview: '"They will grow rich on your success."' },
        { label: 'Negotiate a fairer arrangement', tone: 'good', gold: { turns: 0.05 }, preview: '"A fair deal — if such a thing exists with merchants."' },
        { label: 'Decline entirely', none: true, preview: '"Your affairs are not for sale. At least, not today."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Equites', title: 'Negotiatores', latin: 'The Merchants Seek a Privilege',
        body: 'A company of negotiatores from {city} (shipowners, grain-dealers, money-changers) has brought you a contract. They will advance part of the campaign\'s costs if the harbour dues of {city} are farmed to them for five years. The terms are legal, sealed and witnessed, and entirely in their favour. The Equites have read them already.',
        choices: [
          { label: 'Farm the dues to them', tone: 'good', gold: { turns: 0.1 }, income: { n: -8 }, blocs: { equites: 6 }, preview: '"The publicani will grow fat on {city}, and remember who fed them."' },
          { label: 'Let them supply the legions instead', tone: 'good', timed: { turns: 4, mods: { recruitGoldMult: 0.9 }, label: 'recruits 10% cheaper' }, blocs: { equites: 4 }, preview: '"Grain and boots for the army, at a price that leaves the treasury alone."' },
          { label: 'Rome\'s affairs are not for sale', blocs: { optimates: 4, equites: -4 }, preview: '"Senators don\'t keep shops. The Optimates are pleased."' },
        ] },
    } },

  // E6: a real hired band from the town's own market, its hire waived (events-catalogue.js hire; §11.1).
  { id: '_ev_foederati', art: { level: 3 }, weight: 3, tone: 'good', place: 'frontier',
    base: { title: 'The Warband Seeks Employment', short: 'Warband', body: 'A chieftain from beyond the frontier at {city} — perhaps two hundred spears behind him — has sent an emissary to your camp. He offers the services of his warriors, for pay. They are not your soldiers and will not fight like your soldiers, but they are fierce, fast, and available immediately.',
      choices: [
        { label: 'Hire them outright', tone: 'good', hire: {}, preview: '"Useful blades, whatever their origin."' },
        { label: 'Offer them land on the frontier', troops: { n: 2, at: 'frontier' }, unrest: 10, preview: '"Whether they stay loyal is another matter."' },
        { label: 'Send them away', none: true, preview: '"You have enough soldiers. For now."' },
      ] },
    versions: {
      rome: { eyebrow: 'The frontier', title: 'Foederati', latin: 'The Warband Seeks Employment', short: '',
        body: 'A war-chief has come in to {city} from beyond the frontier with a few hundred spears behind him, and offers them for pay. They are not Roman soldiers and will not fight like them, but they are fierce, fast and here now. The Senate has never liked a consul with an army of his own.',
        choices: [
          { label: 'Hire them', tone: 'good', hire: {}, blocs: { optimates: -4 }, preview: '"Useful blades, whatever the Senate says."' },
          { label: 'Settle them at {city} as allies', troops: { n: 2 }, blocs: { populares: -6 }, preview: '"Land for barbarians, and none for Rome\'s veterans. The Populares will say so in the Forum."' },
          { label: 'Send them away', blocs: { optimates: 4 }, preview: '"Rome has enough soldiers. For now."' },
        ] },
    } },

  // C4: the XP is what the card shows, and no battle is counted for it.
  { id: '_ev_clamor_militum', kind: 'army', weight: 3, tone: 'good', man: 'senior', art: { level: 3 },
    base: { title: 'The General Addresses His Men', body: 'Word reaches you from camp: {general} addressed the assembled army at dawn. Standing on the rampart without armour, he reminded the men of every battle they had survived, every march they had finished, every city they had taken. When it ended, the men struck their shields with their swords and called his name.',
      choices: [
        { label: 'Acknowledge {general}\'s leadership publicly', tone: 'good', xp: 1, unrest: -5, preview: '"His men will follow him anywhere now."' },
        { label: 'Reward him from the treasury', tone: 'good', cost: { turns: 0.2 }, xp: 2, preview: '"Gold confirms what words suggest."' },
        { label: 'Maintain your own authority', none: true, preview: '"One general\'s glory is another commander\'s problem."' },
      ] },
    versions: {
      rome: { eyebrow: 'The legions', title: 'Clamor Militum', latin: 'The General Addresses His Legion',
        body: 'Word reaches you from camp: {general} spoke to the legion at dawn. Standing on the rampart without armour, he reminded the men of every battle they had survived and every city they had taken. When he finished, they struck their shields with their swords and called his name.',
        choices: [
          { label: 'Have his speech read in the Forum', tone: 'good', xp: 1, unrest: -5, preview: '"The city hears what the legions heard."' },
          { label: 'Let the legions hail him imperator', tone: 'good', xp: 2, timed: { turns: 4, mods: { battleMoraleBonus: 3 }, label: 'morale +3' }, blocs: { optimates: -6 }, preview: '"Imperator, in the field. The Optimates know where that word leads."' },
          { label: 'Remind him whose legion it is', blocs: { optimates: 4 }, preview: '"The Senate is pleased. {general} is not."' },
        ] },
    } },

  // E6: Rome's council takes it over as _cev_rome_ambition (events-v2.md §11.2); kept, weight 0, for a save that holds it.
  { id: '_ev_ambition_stirs', module: 'senate', weight: 0, tone: 'bad',
    base: { title: 'Ambition Stirs', latin: 'A Senator Moves Against You', body: 'One of the senior senators — a man named Quintus Servilius Augurinus, with old money and older grudges — has begun questioning your command appointments publicly. His speeches in the Forum stop just short of direct accusation, but the implication is clear: he considers your methods reckless, your ambitions dangerous. He has allies. So do you. For now, it is words.',
      choices: [
        { label: 'Bribe his faction into silence', tone: 'good', cost: { turns: 0.25 }, preview: '"Money outlasts most principles."' },
        { label: 'Denounce him publicly', unrest: 10, we: -4, preview: '"Aggression reads as strength. Usually."' },
        { label: 'Ignore him and let it play out', tone: 'bad', unrest: 8, preview: '"Inattention is its own kind of answer."' },
      ] } },

  // E6 (events-v2.md §11.2, §2.5): the senator ignored in Ambition Stirs tables his motion, 2–4 turns on.
  { id: '_ev_rome_motion', art: { level: 2 }, of: '_cev_rome_ambition', weight: 0, tone: 'bad', factions: ['rome'],
    base: { eyebrow: 'The Optimates', title: 'Sententia Fabii', latin: 'Fabius Tables His Motion', body: 'The motion: that the Senate, not you, name the legates who serve under you. Gurges has counted the votes, and he has enough.',
      choices: [
        { label: 'Have a tribune veto it', blocs: { populares: 6, optimates: -6 }, unrest: 4, preview: '"One word from a tribune, and the Senate\'s vote is air."' },
        { label: 'Have the augurs find a flaw', cost: 80, blocs: { pontifices: 4, optimates: -4 }, preview: '"The birds were wrong on the day of the vote, so the vote is void."' },
        { label: 'Let it pass', tone: 'bad', blocs: { optimates: 6 }, timed: { turns: 5, mods: { battleMoraleBonus: -3 }, label: 'morale −3', tone: 'bad' }, preview: '"The legates are the Senate\'s men now, and the soldiers know it."' },
      ] } },

  // ── The historical moments (events-v2.md §11.4; events-beats.js) ──
  { id: 'iter_hiemale', kind: 'army', art: { level: 3 }, weight: 3, tone: 'bad', when: { seasons: ['Winter'] }, man: 'field',
    base: { title: 'The Hard March', body: 'A dispatch rider arrives from the field: {general}\'s army is stranded on open ground, its supply wagons stuck in frozen mud. The men have been marching for three days without a hot meal. {General} requests orders.',
      choices: [
        { label: 'Send supply wagons at once', cost: { turns: 0.2 }, preview: '"Gold buys warm meals and loyal soldiers."' },
        { label: 'March them back to winter quarters', tone: 'bad', thin: { pct: 10, of: 'man' }, preview: '"A hard march is better than a frozen death."' },
        { label: 'Hold position — the weather will break', tone: 'bad', unrest: 10, preview: '"The men will remember this — if they survive it."' },
      ] },
    versions: {
      rome: { eyebrow: 'The legions', title: 'Iter Hiemale', latin: 'The Hard March',
        body: 'A rider has come in from {general}\'s legion. It is on open ground beyond the frontier, its baggage stuck in frozen mud, and the men have marched three days without a hot meal. {general} asks for orders.',
        choices: [
          { label: 'Send the grain convoys', cost: { turns: 0.2 }, blocs: { equites: 4 }, preview: '"Gold buys warm meals and loyal legions. The contractors take their share."' },
          { label: 'Back to winter quarters', tone: 'bad', thin: { pct: 10, of: 'man' }, preview: '"A hard march home is better than a frozen death."' },
          { label: 'Hold them where they stand', tone: 'bad', thin: { pct: 5, of: 'man' }, blocs: { populares: -6 }, preview: '"The legions are citizens, and citizens vote."' },
        ] },
    } },

  { id: 'ludi_maximi', weight: 3, tone: 'good', when: { turnMin: 3 }, art: { level: 2 },
    base: { title: 'The Great Games', body: 'The people of {capital} are clamouring for a spectacle. It is the old formula: bread and games. The magistrates have a proposal ready — the contracts are written, the fighters booked, the beast-hunters paid. Spectacle does not come cheap. But neither does a restless mob.',
      choices: [
        { label: 'Fund the full Games', tone: 'good', cost: { turns: 0.35 }, unrest: -22, we: -3, preview: '"The crowd chants your name."' },
        { label: 'Fund a modest programme', tone: 'good', cost: { turns: 0.15 }, unrest: -12, preview: '"Adequate. The crowd is pleased, not ecstatic."' },
        { label: 'Cancel this season\'s Games', tone: 'bad', unrest: 12, preview: '"The empty arena is louder than a full one."' },
      ] },
    versions: {
      rome: { eyebrow: 'The aediles', title: 'Ludi Romani', latin: 'The Roman Games',
        body: 'The Ludi Romani are due, and the aediles have the programme ready: the procession down from the Capitol, the chariots in the Circus Maximus, the boxers and the beast-hunts. The crowd expects more every year. Whoever pays for it, the crowd will remember.',
        choices: [
          { label: 'Fund the full Games', tone: 'good', cost: { turns: 0.35 }, unrest: -22, we: -3, blocs: { populares: 4 }, preview: '"The Circus chants your name."' },
          { label: 'Let an ambitious aedile pay', tone: 'good', unrest: -12, blocs: { optimates: -4 }, preview: '"He pays now. The crowd votes for him later, and the Optimates know it."' },
          { label: 'Cancel this year\'s Games', tone: 'bad', unrest: 12, blocs: { pontifices: -6 }, preview: '"Jupiter\'s own games, cancelled. The pontiffs will speak of nothing else."' },
        ] },
    } },

  { id: 'prodigia', art: { level: 2 }, weight: 3, tone: '',
    base: { title: 'The Omens Are Spoken', body: 'The seers have read the entrails of the sacrificial ox and found them dark. A wolf was seen inside the city walls last night. Lightning struck the great temple twice in the same spot. The priests are divided: some call it warning, others call it blessing. The people are watching to see what you do.',
      choices: [
        { label: 'Have the signs read for the army', tone: 'good', cost: { turns: 0.1 }, omen: 'good', preview: '"The gods have chosen their side. Make sure the men hear it."' },
        { label: 'Declare the omens favourable — order a public feast', tone: 'good', cost: { turns: 0.1 }, unrest: -12, preview: '"Fortune favours the bold — and the loud."' },
        { label: 'Dismiss the priests — omens are superstition', tone: 'bad', unrest: 8, preview: '"The pious do not forgive impiety easily."' },
      ] },
    versions: {
      rome: { eyebrow: 'The augurs', title: 'Prodigia', latin: 'The Omens Are Spoken',
        body: 'The sacred chickens refused their grain this morning. A wolf was seen inside the walls, and lightning struck the temple of Jupiter twice in the same place. The augurs are divided: some call it a warning, others a blessing. The city is waiting to see what you do.',
        choices: [
          { label: 'Expiate the prodigies', tone: 'good', cost: { turns: 0.1 }, omen: 'good', blocs: { pontifices: 4 }, preview: '"The pontiffs prescribe the rites, and the chickens will eat before the next battle."' },
          { label: 'A feast for the gods in the Forum', tone: 'good', cost: { turns: 0.1 }, unrest: -12, preview: '"Couches for the gods, and bread for everyone else."' },
          { label: 'Dismiss the augurs', tone: 'bad', unrest: 8, blocs: { pontifices: -6 }, preview: '"The pious do not forgive impiety easily. Nor do the pontiffs."' },
        ] },
    } },

  // One city's fire, so it moves that city: its garrison, its resistance, a building's level (§2.3).
  { id: 'incendium', weight: 3, tone: 'bad', when: { regionsMin: 4 }, place: 'built', art: { level: 3 },
    base: { title: 'The Fire Spreads', body: 'A fire breaks out in the warehouse district of {city}. By the time the watch arrives it has jumped to three more blocks. The city\'s governor is asking for emergency funds and soldiers to help with the bucket chains. The wind is not helping.',
      choices: [
        { label: 'Send the fire brigades and emergency funds', tone: 'good', cost: { turns: 0.2 }, resist: { n: -10 }, preview: '"Swift response saves the city."' },
        { label: 'Turn out the garrison to contain the spread', troops: { n: -2 }, preview: '"Soldiers make poor firefighters — but fast ones."' },
        { label: 'Evacuate and let it burn out', tone: 'bad', building: { n: -1 }, resist: { n: 10 }, preview: '"Fire is impartial."' },
      ] },
    versions: {
      rome: { eyebrow: 'The prefect', title: 'Incendium', latin: 'The Fire Spreads',
        body: 'A fire has broken out in the warehouse district of {city}. By the time the watch arrived it had jumped to three more blocks. The town\'s prefect is asking for money and soldiers for the bucket chains. The wind is not helping.',
        choices: [
          { label: 'Send money and the night watch', tone: 'good', cost: { turns: 0.2 }, resist: { n: -10 }, preview: '"Swift silver saves a city."' },
          { label: 'Vow a temple to Vulcan', cost: { turns: 0.1 }, resist: { n: -5 }, blocs: { pontifices: 6 }, preview: '"The pontiffs approve. The wind may not."' },
          { label: 'Let it burn out', tone: 'bad', building: { n: -1 }, resist: { n: 10 }, blocs: { populares: -4 }, preview: '"The poor quarter burns first. The tribunes will say so."' },
        ] },
    } },

  // First contact's reaction (events-v2.md §9; its id kept: saves). E4b (events-v2-e4-words.md §10): each
  // people's own answer first; formalising (+15) and sending them away (−10, and a bloc of each people's) after.
  { id: 'legatio', on: 'contact', weight: 0, tone: 'good', neighbour: 'moment', art: { level: 3 },
    base: { title: 'Envoys From Afar', body: 'Envoys from {neighbour} have arrived in {capital}, richly dressed, bearing sealed letters and gifts. They propose a formal relationship: access to their markets and the right to pass through their land. Their offer asks little in return. For now.',
      choices: [
        { label: 'Accept the gifts, commit to nothing', gold: { turns: 0.15 }, preview: '"A gift accepted is not a promise made."' },
        { label: 'Formalise the relationship', tone: 'good', gold: { turns: 0.2 }, opinion: { n: 15 }, preview: '"New friends come with new opportunities."' },
        { label: 'Send them away', tone: 'bad', opinion: { n: -10 }, preview: '"Strength needs no friends — at least, that is what you tell yourself."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Legatio', latin: 'Envoys from {neighbour}',
        body: 'Envoys from {neighbour} have come to Rome, richly dressed, with sealed letters and gifts. The Senate will hear them in the temple of Bellona, outside the walls, as it hears every foreign power. They ask little. For now.',
        choices: [
          { label: 'Let the Senate treat with them', opinion: { n: 15 }, blocs: { optimates: 6 }, preview: '"The Senate likes to be asked."' },
          { label: 'Accept, and formalise it', tone: 'good', gold: { turns: 0.2 }, opinion: { n: 15 }, preview: '"New friends come with new opportunities."' },
          { label: 'Decline: Rome needs no such arrangements', tone: 'bad', opinion: { n: -10 }, blocs: { populares: 4 }, preview: '"The people have no love for foreign kings."' },
        ] },
    } },

  { id: 'magister_militum', kind: 'army', art: { level: 3 }, weight: 3, tone: 'good', when: { won: 4, generalsMax: 3 },
    base: { title: 'The Veteran Returns', body: 'A veteran officer — grey-haired, straight-backed, with the old scars that come from leading from the front rather than behind — has presented himself at your headquarters. He was dishonourably retired by a political rival seven years ago. He has heard of your campaigns and wants a command. His record speaks for him.',
      choices: [
        { label: 'Accept — give him a command immediately', tone: 'good', general: 'new', at: 'random', preview: '"His reputation alone is worth three companies."' },
        { label: 'Accept with a signing gift', tone: 'good', cost: { turns: 0.2 }, general: 'new2', at: 'random', preview: '"Experienced men deserve experienced pay."' },
        { label: 'Decline — we have enough commanders', none: true, preview: '"He accepts your answer with more grace than you deserve."' },
      ] },
    versions: {
      rome: { eyebrow: 'The legions', title: 'Evocatus', latin: 'The Veteran Returns',
        body: 'A grey-haired soldier has presented himself at your headquarters: a former military tribune with the scars of a man who led from the front. A rival in the Senate ended his career seven years ago. He has heard of your campaigns and wants a command. His record speaks for him.',
        choices: [
          { label: 'Give him a legion', tone: 'good', general: 'new', at: 'random', blocs: { optimates: -4 }, preview: '"His name alone is worth three cohorts. His old rival sits with the Optimates."' },
          { label: 'Accept, with a signing gift', tone: 'good', cost: { turns: 0.2 }, general: 'new2', at: 'random', preview: '"Experienced men deserve experienced pay."' },
          { label: 'Decline: Rome has enough commanders', none: true, preview: '"He takes your answer with more grace than you deserve."' },
        ] },
    } },

  // ── Choices: the rare, high stakes ────────────────────────────────────────

  // C1: the envoy is a price, barred below it — no branch hands the town over outside the capture funnel.
  // One town's treason, so it moves that town (§2.3): its resistance, its garrison, its levy.
  { id: 'defectio', weight: 1, tone: 'bad', when: { unrestMin: 40, regionsMin: 5 }, place: 'outlying', art: { level: 3 },
    base: { title: 'Treason in the Provinces', body: 'The governor of {city}, on your frontier, has sent a letter — politely worded, treasonous in substance. His town is considering renouncing your authority. He cites excessive taxation, insufficient protection, and the memory of how things were before you came. He has not yet acted. He is waiting to see if you can give him a reason not to.',
      choices: [
        { label: 'Send a generous envoy with silver', tone: 'good', cost: { turns: 0.4 }, resist: { n: -20 }, preview: '"Loyalty bought is still loyalty."' },
        { label: 'March the nearest army in immediately', troops: { n: -3, at: 'largest' }, resist: { n: 10 }, preview: '"Fear is faster than silver."' },
        { label: 'Address their grievances — reduce the local levy', tone: 'good', income: { n: -8 }, resist: { n: -20 }, preview: '"A genuine concession costs something."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Defectio', latin: 'Treason in the Provinces',
        body: 'The prefect of {city}, on your frontier, has sent a letter: politely worded, treasonous in substance. His town is thinking of renouncing Roman authority. He cites the taxes, the lack of protection, and how things were before Rome came. He has not acted yet. He is waiting to see if you can give him a reason not to.',
        choices: [
          { label: 'Send a legate with silver', tone: 'good', cost: { turns: 0.4 }, resist: { n: -20 }, preview: '"Loyalty bought is still loyalty."' },
          { label: 'March the nearest legion in', troops: { n: -3, at: 'largest' }, resist: { n: 10 }, blocs: { optimates: 4 }, preview: '"Fear is faster than silver. The Optimates approve."' },
          { label: 'Grant {city} the Latin right', tone: 'good', resist: { n: -20 }, blocs: { optimates: -6 }, preview: '"Citizens don\'t rebel. The Optimates think citizenship is wasted on them."' },
        ] },
    } },

  // E6: Rome's council takes it over as _cev_rome_account (events-v2.md §11.2); kept, weight 0, for a save that holds it.
  { id: '_ev_senatus_populusque', module: 'senate', weight: 0, tone: 'bad', when: { any: [{ turnMin: 8 }, { provincesMin: 10 }] },
    base: { title: 'Senatus Populusque', latin: 'The Senate Calls You to Account', body: 'A formal summons arrives from the Senate. The language is polished and technically respectful, but the meaning is plain: your campaigns have cost a great deal, certain financial arrangements have raised questions, and a formal accounting is expected. You may appear before the Senate and pay what they ask — or ignore the letter entirely, as some generals have done before you.',
      choices: [
        { label: 'Appear before the Senate and settle', tone: 'good', cost: { turns: 0.4 }, unrest: -15, preview: '"Submission purchased with silver."' },
        { label: 'Send a written defence and partial payment', cost: { turns: 0.2 }, unrest: -5, we: 3, preview: '"A compromise that satisfies no one entirely."' },
        { label: 'Ignore the summons entirely', tone: 'bad', unrest: 20, we: 8, preview: '"You are on campaign. The Senate is in Rome. For now, that is your defence."' },
      ] } },

  { id: '_ev_superbia', kind: 'army', weight: 1, tone: 'bad', man: 'proud', art: { level: 3 },
    base: { title: 'The General\'s Ultimatum', body: '{general}, your most experienced general, has sent a private letter. The tone is measured but the message is not: he has been passed over, underutilised, and given no share of the spoils. He mentions — casually, in a postscript — that he has received enquiries from other commands. He has not yet acted on them. He is telling you this as a courtesy.',
      choices: [
        { label: 'Reward him generously', tone: 'good', cost: { turns: 0.4 }, skill: true, preview: '"Loyalty has a price, and you have paid it."' },
        { label: 'Grant him independent command', tone: 'good', xp: 1, ready: true, preview: '"Give an ambitious man something to be ambitious about."' },
        { label: 'Dismiss {general} before he acts', tone: 'bad', general: 'dismiss', unrest: 10, we: -5, preview: '"Better to cut the branch than let it become the tree."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Optimates', title: 'Superbia', latin: 'The General\'s Ultimatum',
        body: '{general} has written to you privately. He has won your battles, he says, and been given no triumph, no province and no share of the spoils, and he names the men in the Senate who saw to it. In a postscript he mentions that other commands have been offered him. The Optimates already know about the letter.',
        choices: [
          { label: 'Pay his debts', tone: 'good', cost: { turns: 0.4 }, skill: true, blocs: { equites: 4 }, preview: '"His creditors are Equites. They are glad to be paid, and he is glad to be free of them."' },
          { label: 'Give him a province and its legions', tone: 'good', xp: 1, ready: true, blocs: { optimates: -6 }, preview: '"A proconsul with an army of his own. The Optimates have read their history."' },
          { label: 'Recall him to Rome', tone: 'bad', general: 'dismiss', blocs: { optimates: 6, populares: -6 }, preview: '"The Senate has its way. His soldiers will remember who recalled him."' },
        ] },
    } },

  // ── The reactions (events-v2.md §9): weight 0, each the moment's own (events-reactions.js), its general, its
  // power and its town in the args. E4b (events-v2-e4-words.md): each people's speaker, words and own answer
  // first; the two after keep one shape for every people, in each people's words. ─────────────────────────────
  { id: 'great_victory', on: 'victory', weight: 0, tone: 'good', man: 'moment', neighbour: 'moment', art: { level: 2 },
    base: { eyebrow: 'The army', title: 'A Great Victory', body: 'The enemy is broken and the field is yours. The army cheers {general} by name, and the news runs ahead of his dispatch to {capital}.',
      choices: [
        { label: 'Honour {general}', tone: 'good', cost: { turns: 0.3 }, xp: 1, unrest: -4, preview: '"Let the realm see what its army has done."' },
        { label: 'Press the advantage', charge: 'press_advantage', preview: '"The enemy is still reeling. Strike again."' },
        { label: 'Share the spoils with the men', cost: { turns: 0.3 }, timed: { turns: 4, mods: { battleMoraleBonus: 3 }, label: 'morale +3' }, preview: '"The soldiers call it pay."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Triumphus', latin: 'The Senate Votes a Triumph',
        body: 'News of {general}\'s victory reached the Forum before his dispatch did. The Senate has voted him a triumph: the procession, the captives, the laurel and the Capitol. The Populares cheer. The Optimates count how many triumphs one man may have.',
        choices: [
          { label: 'Hold the triumph', tone: 'good', cost: { turns: 0.3 }, blocs: { populares: 6, optimates: -6 }, xp: 1, timed: { turns: 4, mods: { endTurnReduceUnrestExtra: 2 }, label: 'unrest −2 a turn' }, preview: '"Let the city see what its legions have done."' },
          { label: 'Press the advantage', charge: 'press_advantage', preview: '"The enemy is still reeling. Strike again."' },
          { label: 'Share the spoils with the legions', cost: { turns: 0.3 }, timed: { turns: 4, mods: { battleMoraleBonus: 3 }, label: 'morale +3' }, blocs: { optimates: -4 }, preview: '"The Senate calls it buying soldiers. The soldiers call it pay."' },
        ] },
    } },

  // Press the Advantage's endings (§2–3 of the words): done, the shared reward and a bloc of each people's;
  // failed, a bloc's displeasure.
  { id: 'great_victory_pressed', of: 'great_victory', weight: 0, tone: 'good', art: { level: 3 },
    base: { title: 'The Advantage Pressed', body: 'Two more victories, one on the heels of the other. The enemy has stopped looking for a battle, and the army has stopped expecting to lose one.',
      fx: { timed: { id: 'press_advantage', turns: 5, mods: { battleMoraleBonus: 4 }, label: 'morale +4' }, gold: { turns: 0.25 } } },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Victoria Secunda', latin: 'The Advantage Pressed',
        body: 'Two more victories in as many months, and the enemy\'s envoys are asking what terms Rome would take. The camps are full of plunder, and the legions of confidence.',
        fx: { timed: { id: 'press_advantage', turns: 5, mods: { battleMoraleBonus: 4 }, label: 'morale +4' }, gold: { turns: 0.25 }, blocs: { populares: 4 } } },
    } },
  { id: 'great_victory_stalled', of: 'great_victory', weight: 0, tone: 'bad', art: { level: 3 },
    base: { title: 'The Moment Passes', body: 'The enemy has had time to gather itself. The chance the victory opened has closed, and the army knows it.',
      fx: { we: 3 } },
    versions: {
      rome: { eyebrow: 'The Optimates', title: 'Occasio Amissa', latin: 'The Moment Passes',
        body: 'The enemy has rallied, and the legions are where they were. In the Senate the Optimates ask why a triumph was voted for a war that isn\'t won.',
        fx: { blocs: { optimates: -6 } } },
    } },

  { id: 'defeat', on: 'defeat', weight: 0, tone: 'bad', man: 'moment', neighbour: 'moment', art: { level: 3 },
    base: { eyebrow: 'The army', title: 'The Survivors Come Home', body: 'The survivors are coming home along the roads, and every town they pass asks the same thing: how did {general} lose an army?',
      choices: [
        { label: 'Raise new levies', cost: { turns: 0.3 }, troops: { n: 2, at: 'capital' }, preview: '"The army is not lost while there are men to fill it."' },
        { label: 'Stand by {general}', unrest: 4, preview: '"Every general loses a battle. Not every one learns from it."' },
        { label: 'Give him up', tone: 'bad', general: 'dismiss', unrest: -4, preview: '"Someone must answer for it."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Clades', latin: 'The Senate Debates {general}\'s Recall',
        body: 'The survivors are coming home down the roads, and their stories reached the Forum first. In the Senate, men who never held a sword ask whether {general} should keep his.',
        choices: [
          { label: 'Decimate the cohorts that ran', timed: { turns: 4, mods: { battleMoraleBonus: 4 }, label: 'morale +4' }, blocs: { populares: -6 }, unrest: 5, preview: '"One in ten, by lot. The rest will not run again."' },
          { label: 'Stand by {general}', blocs: { optimates: -6 }, preview: '"The Optimates wanted a name to blame."' },
          { label: 'Recall him', tone: 'bad', general: 'dismiss', blocs: { optimates: 6 }, preview: '"The Senate has its culprit."' },
        ] },
    } },

  // The traitor's gate is a breach of 60, as Macedon's tower gives (decided 2026-11-10): a shortcut, not the town.
  { id: 'long_siege', on: 'siege', weight: 0, tone: '', place: 'moment', man: 'moment', art: { level: 3 },
    base: { eyebrow: 'The siege lines', title: 'The Fourth Turn Before {city}', body: 'The siege of {city} drags on. Hunger is in the camp as well as the town, and last night a man came out of a postern gate offering to sell the walls.',
      choices: [
        { label: 'Tighten the ring', we: 2, siege: { food: -1 }, preview: '"Not a cart, not a goat, not a jar of oil gets in."' },
        { label: 'Pay the traitor', cost: { turns: 0.5 }, siege: { breach: 60 }, preview: '"Every wall has a man inside it who wants to be rich."' },
        { label: 'Forage the country', we: -4, siege: { breach: -10 }, preview: '"Fed men dig faster — once they come back."' },
      ] },
    versions: {
      rome: { eyebrow: 'The legions', title: 'Obsidio', latin: 'The Siege of {city} Drags On',
        body: 'Four turns before {city}, and its walls are where they were. The legions are digging, the fodder is running short, and last night a man came out of the postern asking for the legate. A gate can open, he says, for a price.',
        choices: [
          { label: 'Ring {city} with a wall and a ditch', siege: { food: -2 }, we: 4, preview: '"Nothing goes in, nothing comes out. The legions dig."' },
          { label: 'Pay the traitor', cost: { turns: 0.5 }, siege: { breach: 60 }, blocs: { optimates: -4 }, preview: '"A gate is cheaper than a wall."' },
          { label: 'Forage the country', we: -4, siege: { breach: -10 }, preview: '"The men eat. The works wait."' },
        ] },
    } },

  { id: 'general_dies', on: 'death', weight: 0, tone: 'bad', man: 'moment', art: { level: 2 },
    base: { eyebrow: 'The army', title: '{general} Is Dead', body: '{general} fell with his army. The few who came back carried his body, and his household is waiting for it.',
      ofAge: { body: '{general} has died of his years. His household is waiting for his body, and his army for a new commander.' },
      choices: [
        { label: 'A funeral with honours', tone: 'good', cost: { turns: 0.3 }, unrest: -4, preview: '"The realm buries its own."' },
        { label: 'His son takes his place', general: 'son', preview: '"The son has his father’s name, and his father’s men."' },
        { label: 'Bury him quietly', unrest: 2, preview: '"Grief is a private thing. So is a defeat."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Optimates', title: 'Laudatio Funebris', latin: '{general} Is Dead',
        body: '{general} fell with his army. His family asks for the honours of a public funeral: the oration from the Rostra, his ancestors\' masks carried behind the bier. His son, they add, is of age.',
        ofAge: { body: '{general} has died, full of years. His family asks for the honours of a public funeral: the oration from the Rostra, his ancestors\' masks carried behind the bier. His son, they add, is of age.' },
        choices: [
          { label: 'A public funeral', tone: 'good', cost: { turns: 0.3 }, blocs: { optimates: 6 }, unrest: -5, preview: '"The whole city walks behind the masks of his ancestors."' },
          { label: 'His son takes his place', general: 'son', preview: '"His father\'s name will make him a legate before his time."' },
          { label: 'Bury him quietly', blocs: { optimates: -4 }, preview: '"His family will remember it in the Senate."' },
        ] },
    } },

  // The card is the declaration: it takes the place of the "{neighbour} declares war" notice.
  { id: 'war_on_you', on: 'war', weight: 0, tone: 'bad', neighbour: 'moment', art: { level: 3 },
    base: { eyebrow: 'War', title: '{neighbour} Declares War', body: 'Heralds from {neighbour} have come to {capital} with their declaration. The city has heard it, and the city is afraid.',
      choices: [
        { label: 'Call the levy', troops: { n: 3, at: 'capital' }, unrest: 4, preview: '"Every man who can hold a spear, to the walls."' },
        { label: 'Calm the capital', cost: { turns: 0.3 }, unrest: -8, preview: '"Bread, games and a confident face."' },
        { label: 'Send envoys to its enemies', cost: { turns: 0.15 }, opinion: { n: 10, of: 'foes' }, preview: '"The enemy of our enemy is listening."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Tumultus', latin: '{neighbour} Declares War',
        body: '{neighbour}\'s envoys have come before the Senate with a declaration of war. In the Forum the shops are shutting, and the old men talk of the Gauls who burned the city. The Senate waits for you to speak first.',
        choices: [
          { label: 'An emergency levy', troops: { n: 3, at: 'capital' }, blocs: { populares: -6 }, preview: '"Every man of age, to the Campus Martius."' },
          { label: 'Calm the city', cost: { turns: 0.3 }, unrest: -8, preview: '"Grain in the markets, games in the circus, and no panic."' },
          { label: 'Send envoys to its enemies', cost: { turns: 0.15 }, opinion: { n: 10, of: 'foes' }, preview: '"Every enemy of {neighbour} is a friend of Rome."' },
        ] },
    } },

  // Written for an ordinary town; `scale` doubles its gold, prices, unrest and blocs for a province's capital or
  // one of your richest third, and triples them for your capital, whose words are the version's `capital`.
  { id: 'city_lost', on: 'lost', weight: 0, tone: 'bad', place: 'moment', neighbour: 'moment', scale: true, art: { level: 3 },
    base: { eyebrow: 'The realm', title: '{city} Is Lost', body: '{neighbour} holds {city} now. The news came with the first who got out, and the realm wants to know who will answer for it.',
      capital: { title: '{city} Has Fallen', body: '{neighbour} holds {city}, your capital. Take it back, or hold enough of the world to forge an empire without it.' },
      choices: [
        { label: 'Take in its refugees', cost: { turns: 0.2 }, unrest: -6, preview: '"They lost their homes defending yours."' },
        { label: 'Swear to take {city} back', claim: { turns: 20 }, preview: '"Not one more town. And that one back."' },
        { label: 'Accept the loss', tone: 'bad', unrest: -4, preview: '"A realm that cannot lose a town cannot keep one."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Oppidum Amissum', latin: '{city} Is Lost',
        body: '{neighbour} holds {city}. In the Senate the question is not how but who: who commanded there, who sent too few men, who should answer for it.',
        capital: { title: 'Urbs Capta', latin: '{city} Has Fallen', body: '{neighbour} holds {city}. The magistrates have fled to the nearest loyal town, and the Senate meets wherever it can find a roof. Take it back, or build an empire without it.' },
        choices: [
          { label: 'Let the Senate name the guilty', blocs: { optimates: 6, populares: -4 }, preview: '"Someone will answer for {city}, and it won\'t be you."' },
          { label: 'Swear to take it back', claim: { turns: 20 }, blocs: { populares: 4 }, preview: '"Rome forgets nothing it has owned."' },
          { label: 'Accept it', tone: 'bad', unrest: -4, blocs: { optimates: -5 }, preview: '"The Senate calls it prudence. Some of it."' },
        ] },
    } },

  // ── The charges' stories (events-v2.md §8). Weight 0: the turn's state brings them (events-charges.js),
  // in the story slot; each answer's charge ends in one of its two endings. ──────────────────────────────

  { id: 'towns_rise', kind: 'army', weight: 0, tone: 'bad', place: 'risen', art: { level: 3 },
    base: { eyebrow: 'A rising', title: '{city} Rises', titleMany: '{Count} Towns Rise',
      body: '{city} has thrown out your garrison and shut its gates. Its people hold it for themselves now, and the towns around it are watching to see what you will do.',
      choices: [
        { label: 'Retake {city}', charge: 'retake', preview: '"Before the rot spreads."' },
        { label: 'Garrison the towns beside it', cost: { turns: 0.2 }, troops: { n: 2, at: 'beside' }, preview: '"Let it go, and keep the rest."' },
        { label: 'Let it go for now', tone: 'bad', unrest: 4, preview: '"There will be time."' },
      ] },
    // E3c (events-v2-e3-words.md §1): each people's speaker, title and own answer. When several towns rise,
    // {city} is the one that mattered most and the card's rows name the rest.
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Seditio', latin: '{city} Rises', titleMany: 'Seditio', latinMany: '{Count} Towns Rise',
        body: 'Word reaches the Forum: {city} has thrown out its garrison and barred its gates. The Senate wants to know who lost it, and what you mean to do. Every town in {province} is waiting for the answer.',
        choices: [
          { label: 'Retake {city}', charge: 'retake', preview: '"Before the rest of {province} learns the trick."' },
          { label: 'Send a legate with full powers', cost: { turns: 0.3 }, resist: { n: -15, at: 'beside' }, blocs: { optimates: 6 }, preview: '"A man of rank, with the province in his hand."' },
          { label: 'Let {city} go for now', tone: 'bad', blocs: { optimates: -5 }, preview: '"The Optimates will ask who lost it. Loudly."' },
        ] },
    } },
  // Retake done: shared, {city} settles faster and the realm calms; each people's one bloc on top (§2).
  { id: 'towns_rise_retaken', of: 'towns_rise', weight: 0, tone: 'good', place: 'random', art: { level: 3 },
    base: { eyebrow: 'A rising', title: '{city} Retaken',
      body: 'Your men are back inside {city}. The ringleaders are taken, and the town settles the faster for seeing it done.',
      fx: { resist: { n: -20 }, unrest: -8 } },
    versions: {
      rome: { eyebrow: 'The Populares', title: 'Seditio Oppressa', latin: '{city} Is Ours Again',
        body: '{city}\'s gates are open and its ringleaders are in chains. The Forum cheers a town brought back without a long war, and {province} settles down to pay its taxes.',
        fx: { resist: { n: -20 }, unrest: -8, blocs: { populares: 6 } } },
    } },
  // Retake failed: shared, your cities beside {city} grow restless again; each people's one bloc on top (§3).
  { id: 'towns_rise_lost', of: 'towns_rise', weight: 0, tone: 'bad', place: 'lost', art: { level: 3 },
    base: { eyebrow: 'A rising', title: '{city} Holds Out',
      body: '{city} still keeps its gates shut against you, and the towns beside it have noticed.',
      fx: { resist: { n: 15, at: 'beside' } } },
    versions: {
      rome: { eyebrow: 'The Optimates', title: 'Seditio Crescit', latin: 'The Rising Spreads',
        body: '{city} still holds out, and the towns around it have noticed. Garrison commanders write of insults in the streets and taxes paid late. In the Senate, the Optimates read the letters aloud.',
        fx: { resist: { n: 15, at: 'beside' }, blocs: { optimates: -6 } } },
    } },

  { id: 'treasury_dry', weight: 0, tone: 'bad', when: { broke: true }, recheck: true, art: { level: 3 },
    base: { eyebrow: 'The treasury', title: 'The Treasury Has Run Dry',
      body: 'Your treasurers report the chests empty and the pay of the {army} owed. Until the debt is cleared, the men fight with less heart and the cities grow restless.',
      standing: 'strain',
      choices: [
        { label: 'Fill the treasury', charge: 'fill_treasury', preview: '"Pay them before they pay themselves."' },
        { label: 'Borrow against the harvest', gold: { turns: 0.5 }, timed: { turns: 6, mods: { cityIncomeMult: 0.9 }, label: 'city income −10%', tone: 'bad' }, preview: '"The lenders are paid first."' },
        { label: 'Let it go for now', tone: 'bad', none: true, preview: '"The men can wait."' },
      ] },
    // E3c (events-v2-e3-words.md §4): what the strain does is drawn under the story by the engine (standing).
    versions: {
      rome: { eyebrow: 'The quaestors', title: 'Aerarium Vacuum', latin: 'The Treasury Has Run Dry',
        body: 'The quaestors open the aerarium for you, and there is nothing in it. The legions\' pay is due. The Equites have already sent a man to ask whether Rome would like a loan.',
        choices: [
          { label: 'Fill the aerarium', charge: 'fill_treasury', preview: '"Pay the legions before they pay themselves."' },
          { label: 'Borrow from the Equites', gold: { turns: 0.5 }, timed: { turns: 5, mods: { cityIncomeMult: 0.9 }, label: 'city income −10%', tone: 'bad' }, blocs: { equites: 6 }, preview: '"They lend at a price, and they collect it from your cities."' },
          { label: 'The legions will wait', tone: 'bad', blocs: { populares: -5 }, preview: '"Soldiers talk. The Populares listen."' },
        ] },
    } },
  // Fill done: each people's own reward (§5).
  { id: 'treasury_dry_filled', of: 'treasury_dry', weight: 0, tone: 'good', art: { level: 3 },
    base: { eyebrow: 'The treasury', title: 'The Arrears Are Paid',
      body: 'The chests hold enough to pay what was owed. The men take their silver, and the grumbling in the camps stops.',
      fx: { unrest: -10, timed: { turns: 5, mods: { battleMoraleBonus: 3 }, label: 'morale +3' } } },
    versions: {
      rome: { eyebrow: 'The legions', title: 'Stipendium Solutum', latin: 'The Arrears Are Paid',
        body: 'The pay-chests go out to the camps, every man paid to the last as. The centurions report the grumbling has stopped, and the Populares claim the credit.',
        fx: { timed: { turns: 5, mods: { battleMoraleBonus: 3 }, label: 'morale +3' }, blocs: { populares: 4 } } },
    } },
  // The army unpaid: the Mutiny's stage 1 (events-v2.md §10.2; data-events-crises.js), opened when Fill the
  // Treasury runs out or the Mutiny's meter reaches 100. Its id kept (saves, its banners). A stack leaves as it
  // opens (the crisis's cost); each people's words are E3c's, its answers E5's (events-v2-e5-words.md §12).
  { id: 'treasury_dry_unpaid', crisis: 'mutiny', stage: 1, prio: 1, weight: 0, tone: 'bad', place: 'crisis', neighbour: 'crisis', art: { level: 2 },
    base: { eyebrow: 'The camps', title: 'The Army Goes Unpaid',
      body: 'The pay never came. Some of the men have taken what they could carry and gone home, and those who stayed are sullen. The officers say the rest will follow, or worse.',
      choices: [
        { label: 'Find the arrears', charge: 'way', preview: '"Pay them what they are owed, and soon."' },
        { label: 'Pay a donative', cost: { turns: 0.4 }, meter: { n: -35 }, preview: '"Silver now, before they count their grievances."' },
        { label: 'Promise them plunder', meter: { n: -20 }, we: 4, preview: '"The next town will pay them."' },
      ] },
    versions: {
      rome: { eyebrow: 'The legions', title: 'Sine Stipendio', latin: 'The Legions Go Unpaid',
        body: 'The pay is late a second month, then a third. One morning a cohort is gone from the camp, its standard left planted in the mud. In the Forum, the Populares ask why soldiers go hungry while the treasury feeds contractors.',
        choices: [
          { label: 'Promise them the next town\'s plunder', charge: 'way', preview: '"Let the enemy pay the legions."' },
          { label: 'Pay the arrears in full', cost: { turns: 0.4 }, meter: { n: -35 }, blocs: { populares: 4 }, preview: '"Every man paid to the last as, and the Populares say it was their doing."' },
          { label: 'Give the veterans land instead', meter: { n: -20 }, blocs: { populares: 6, optimates: -6 }, preview: '"Public land in place of silver. The Optimates farm most of it."' },
        ] },
    } },
];

// ── The raiders ({raiders}, events-catalogue.js) ───────────────────────────────────────────────────────
// Across a town's border, a tribe (an independent of a tribal culture) is named by its own name; else the raiders are
// a people of the land's culture. A raid comes where a tribe borders you, if one does (random-events.js 'raided').
const EVENT_RAIDERS = {
  tribal: ['celtic', 'germanic', 'iberian', 'numidian', 'illyrian', 'dacian', 'eastern', 'steppe', 'caucasian', 'arab', 'egyptian'],
  by: {
    italic: 'the Ligurians', greek: 'the hill brigands', punic: 'the Numidians', celtic: 'the Gauls', eastern: 'the Saka',
    iberian: 'the Lusitani', numidian: 'the Numidians', germanic: 'the Germani', illyrian: 'the Illyrians', dacian: 'the Getae',
    steppe: 'the steppe riders', caucasian: 'the mountain peoples', arab: 'the desert tribes', egyptian: 'the marshmen',
  },
  default: 'the raiders',
  // a people's own: its borders by direction, read from its capital when no tribe borders the town (§4 32), or its
  // own word for a culture (the Greeks of Asia and Macedon call the Celts Galatians)
  people: {
    egypt: { west: 'the Libyans', east: 'the Nabataeans', south: 'the Blemmyes' },
    pontic: { by: { celtic: 'the Galatians', steppe: 'the Scythians' } },
    macedon: { by: { celtic: 'the Galatians', steppe: 'the Scythians' } },
  },
};

// ── The charges (events-v2.md §8.1) ───────────────────────────────────────────────────────────────────
// A goal with a clock, taken on by a choice (`charge: id`). G.charges holds the running ones; each turn's end
// checks them (events-charges.js). Never permanent: what a charge brings is its ending's. The crises' ways out
// are charges too, added by events-crises.js from data-events-crises.js (`charge: 'way'` on a crisis's card).
//   goal    one of the missions' objective checks (evalObjectiveSpec), its numbers from the event:
//           control_region_city (the parent's city) · treasury_threshold { turns, min } (a share of a turn's
//           income, fixed when it starts) · battles_won_total { more } · unrest_below_for_turns { under, for };
//           and the crises' own (data-events-crises.js's header)
//   turns   how long it runs
//   done · failed   its endings: follow-up records of its parent, due the turn's end it is met or runs out
//   opens   run out, it opens this crisis instead of a failed ending (the treasury: the Mutiny, events-crises.js)
//   title · line · reward   a charge with no card: its name, its line in the chronicle when it starts, and
//           what it pays when done (the missions' reward kinds); failed, it just ends
const EVENT_CHARGES = [
  { id: 'retake', goal: { type: 'control_region_city' }, turns: 6, done: 'towns_rise_retaken', failed: 'towns_rise_lost' },
  { id: 'fill_treasury', goal: { type: 'treasury_threshold', turns: 1, min: 100 }, turns: 6, done: 'treasury_dry_filled', opens: 'mutiny' },
  // the great victory's answer (events-v2.md §9.6); its reward the done ending's own
  { id: 'press_advantage', title: 'Press the Advantage', goal: { type: 'battles_won_total', more: 2 }, turns: 6,
    done: 'great_victory_pressed', failed: 'great_victory_stalled' },
];
