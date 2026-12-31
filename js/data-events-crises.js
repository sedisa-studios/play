// ─────────────────────────────────────────────────
// data-events-crises.js — the crises (docs/features/Implemented/events-v2.md §10): Famine, Plague, Mutiny and Unrest. Pure
// data: the engine is events-crises.js (II.crises). A crisis is a meter 0–100, fed each turn's end by its rows;
// over 40 it shows on the rail; at 100 it opens (stage 1, a card), four turns on still over 40 it worsens (stage
// 2, a card), and it ends relieved (the meter under 40, or its way out done) or unrelieved (four turns of stage
// 2) with a notice either way. One at a time; the AI has none.
//
// A crisis:
//   id · glyph       its id (kept in saves: G.crises) and its seal
//   names            on screen: name (the crisis), looms (its chip while it builds), meter (the meter's word),
//                    s1 · s2 (the stages' words)
//   order            a tie at 100 goes to the lower
//   town             the crisis's town ({city}, `rise: { at: 'crisis' }`): a city kind (random-events.js), or
//                    { default, <people>: a kind, or { id, else } (that town when it is yours, else the kind) } —
//                    never the capital while another town is yours
//   rows             what moves the meter each turn's end, each { k, label, … } read by the engine's DRIVERS:
//                    season { season, n } · besieged / blockaded / unsettled { n, max } (your towns so) ·
//                    quartered { past, n, max } (your land armies in your own towns past the first `past`) ·
//                    we { per } (war exhaustion / per) · weOver { over, n } · stores { granary, farm, max } ·
//                    base { n } · siege { n, max } (sieges you lay or suffer) · crowded { n, max } (a town with two
//                    armies of yours, or a garrison of 8+) · meterOver { of, over, n } · building { id, n, max } (your
//                    towns with it) · buildings { ids, n, max } (each of those buildings across your towns) ·
//                    strain { n: [tier 1, 2, 3] } · poor { n } · payInHand { turns, n } (your gold covers that many turns
//                    of army upkeep, and pay isn't short) · lostBattle / wonBattle { n, turns } (only your last battle
//                    counts: a defeat until a victory comes after it, and the other way round) · unrest { over, per }
//                    (either way). A row `whileOpen` counts only while its crisis is open. A label's {capital} and
//                    {<building>} are each people's own words (the Aqueduct of Rome, Egypt's Irrigation Canals).
//   own              each people's own row: { label, n, k, … } — noProvince { province } · homeUnsettled · poor ·
//                    any { of: [...] } · warBorder · lowNile · noFleet · warArmies { min } · blocMax { bloc | [blocs], max } ·
//                    capitalLacks { building } · hiredSiege · tradePact { unless } (a trade pact, and the capital
//                    without that building) · hasBuilding { building } · harborDry (a town of yours with a Harbor and no
//                    Waterworks) ·
//                    (a row may carry `noHarbor`, the row that counts in its place while you have no harbour and no ship) ·
//                    weArmies { we, min } · hiredShare { share } · noWin { turns } · blocGap { a, b, gap }
//   cost             what each stage costs while it lasts, the same for every people: unrest (a turn) · mods (a
//                    bundle while it holds: politics.activeModifiers) · open { desert } (as it opens; a number, or
//                    { default, <people>: n }) ·
//                    desertEvery (a stack every n turns) · garrison { n, at } (a turn) · thin (% of every land
//                    army's men a turn) · resist { n, at } (a turn) · noHeal · noGrow
//   cards            its four cards' records (below): s1 · s2 · good (relieved) · bad (unrelieved)
//   ways             each people's way out, taken on by a stage-1 answer's `charge: 'way'` (events-charges.js):
//                    { goal, turns, fail }. A way out is something you can always do and have never already done
//                    (the user's word, events-v2.md §10.15), counted from when it is taken on: buildings_built
//                    { kinds, more } (so many more levels of them across your towns) · towns_taken { more } ·
//                    battles_won_vs { of: 'any', more } · treasury_threshold { turns, more: true } (that much on top
//                    of what is there) · unrest_below_for_turns { under, for }. (events-charges.js also knows goals
//                    that can be done before they start, or barred by where you stand — a named province's town, a
//                    bloc or a state held — and no way out uses them.) Done, the crisis ends (its relieved card, `fxWay`);
//                    too late, `fail` is paid with a line in the chronicle and the crisis goes on.
// Loads after data-events.js, before random-events.js (which adds EVENT_CRISIS_RECORDS to its pool).
// ─────────────────────────────────────────────────

const EVENT_CRISES = [
  { id: 'famine', glyph: 'spica', order: 2,
    names: { name: 'Famine', looms: 'Famine looms', meter: 'Hunger', s1: 'Hunger', s2: 'Famine' },
    town: {
      default:  'hungriest',
      rome:     { id: 'capua', else: 'hungriest' },
      carthage: { id: 'utica', else: 'hungriest' },
      gaul:     { id: 'lugdunum', else: 'hungriest' },
      egypt:    { id: 'thebes_eg', else: 'hungriest' },
      macedon:  { id: 'thessalonika', else: 'hungriest' },
      parthia:  { id: 'ecbatana', else: 'hungriest' },
      pontic:   { id: 'sinope', else: 'hungriest' },
    },
    rows: [
      { k: 'season', season: 'Winter', n: 4, label: 'Winter' },
      { k: 'besieged', n: 4, max: 8, label: 'Towns of yours besieged' },
      { k: 'blockaded', n: 3, max: 6, label: 'Ports of yours blockaded' },
      { k: 'quartered', past: 2, n: 2, max: 6, label: 'Armies living off your land' },
      { k: 'we', per: 12, label: 'War exhaustion' },
      { k: 'stores', granary: 2, farm: 1, max: 10, label: '{granary} and {farm}' },
      { k: 'base', n: -4, label: 'The land feeds itself' },
    ],
    own: {
      rome:     { k: 'noProvince', province: 'sicilia', n: 3, label: 'Sicily\'s grain in other hands' },
      carthage: { k: 'any', of: [{ k: 'homeUnsettled' }, { k: 'poor' }], n: 3, label: 'The Libyan villages taxed to the bone' },
      gaul:     { k: 'warBorder', n: 3, label: 'The herds driven off by raiders' },
      egypt:    { k: 'lowNile', n: 6, label: 'The Nile rose only twelve cubits' },
      macedon:  { k: 'warArmies', min: 3, n: 3, label: 'The levy kept from its fields' },
      parthia:  { k: 'blocMax', bloc: 'dahae', max: 40, n: 3, label: 'The Dahae raiding the oases' },
      pontic:   { k: 'noFleet', n: 3, label: 'The Bosporan ships held in port', noHarbor: { k: 'capitalLacks', building: 'granary', n: 3, label: '{capital} without {granary}' } },
    },
    cost: {
      s1: { unrest: 2, mods: { recruitGoldMult: 1.1 } },
      s2: { unrest: 4, mods: { cityIncomeMult: 0.9 }, garrison: { n: -1, at: 'crisis' } },
    },
    cards: { s1: 'famine_s1', s2: 'famine_s2', good: 'famine_relieved', bad: 'famine_unrelieved' },
    ways: {
      rome:     { goal: { type: 'towns_taken', more: 2 }, turns: 6, fail: { unrest: 10 } },
      carthage: { goal: { type: 'buildings_built', kinds: ['granary', 'farm'], more: 2 }, turns: 6, fail: { resist: { n: 20 } } },
      gaul:     { goal: { type: 'battles_won_vs', of: 'any', more: 3 }, turns: 6, fail: { blocs: { warband: -6 } } },
      egypt:    { goal: { type: 'buildings_built', kinds: ['farm', 'granary'], more: 2 }, turns: 6, fail: { blocs: { priests: -6 } } },
      macedon:  { goal: { type: 'towns_taken', more: 1 }, turns: 4, fail: { unrest: 10 } },
      parthia:  { goal: { type: 'battles_won_vs', of: 'any', more: 3 }, turns: 6, fail: { blocs: { suren: -6 } } },
      pontic:   { goal: { type: 'towns_taken', more: 1 }, turns: 5, fail: { unrest: 10 } },
    } },

  { id: 'plague', glyph: 'larva', order: 3,
    names: { name: 'Plague', looms: 'Plague looms', meter: 'Fever', s1: 'Fever', s2: 'Plague' },
    town: {
      default:  'largest',
      rome:     'largest',
      carthage: 'largest',
      gaul:     { id: 'lugdunum', else: 'largest' },
      egypt:    { id: 'thebes_eg', else: 'largest' },
      macedon:  { id: 'thessalonika', else: 'largest' },
      parthia:  'frontier',
      pontic:   { id: 'sinope', else: 'port' },
    },
    rows: [
      { k: 'season', season: 'Summer', n: 4, label: 'Summer' },
      { k: 'siege', n: 4, max: 8, label: 'Sieges' },
      { k: 'crowded', n: 2, max: 6, label: 'Crowded camps and garrisons' },
      { k: 'meterOver', of: 'famine', over: 40, n: 3, label: 'Hunger' },
      { k: 'building', id: 'aqueduct', n: -2, max: 6, label: '{aqueduct}' },
      { k: 'season', season: 'Winter', n: -4, label: 'Winter' },
      { k: 'base', n: -3, label: 'It burns itself out' },
    ],
    own: {
      rome:     { k: 'capitalLacks', building: 'aqueduct', n: 3, label: '{capital} without {aqueduct}' },
      carthage: { k: 'hiredSiege', n: 3, label: 'Hired bands in a siege camp' },
      gaul:     { k: 'blocMax', bloc: 'druids', max: 40, n: 3, label: 'The druids unheeded' },
      egypt:    { k: 'lowNile', n: 3, label: 'Stagnant pools after a low Nile' },
      macedon:  { k: 'warArmies', min: 3, n: 3, label: 'The levy packed in its camps' },
      parthia:  { k: 'tradePact', unless: 'temple', n: 3, label: 'The caravans on the road' },
      pontic:   { k: 'harborDry', n: 3, label: 'Ships in your harbours' },
    },
    cost: {
      s1: { noHeal: true, noGrow: true },
      s2: { noHeal: true, noGrow: true, thin: 5, garrison: { n: -1, at: 'crisis' }, mods: { cityIncomeMult: 0.9 } },
    },
    cards: { s1: 'plague_s1', s2: 'plague_s2', good: 'plague_relieved', bad: 'plague_unrelieved' },
    ways: {
      rome:     { goal: { type: 'buildings_built', kinds: ['temple', 'aqueduct'], more: 1 }, turns: 6, fail: { blocs: { pontifices: -6 } } },
      carthage: { goal: { type: 'treasury_threshold', turns: 1, more: true }, turns: 4, fail: { we: 4 } },
      gaul:     { goal: { type: 'battles_won_vs', of: 'any', more: 3 }, turns: 6, fail: { blocs: { druids: -6 } } },
      egypt:    { goal: { type: 'buildings_built', kinds: ['temple', 'aqueduct'], more: 1 }, turns: 6, fail: { blocs: { alexandrians: -6 } } },
      macedon:  { goal: { type: 'buildings_built', kinds: ['aqueduct', 'temple'], more: 1 }, turns: 6, fail: { thin: { pct: 5 } } },
      parthia:  { goal: { type: 'buildings_built', kinds: ['temple'], more: 1 }, turns: 6, fail: { blocs: { magi: -6 } } },
      pontic:   { goal: { type: 'treasury_threshold', turns: 1, more: true }, turns: 4, fail: { blocs: { greeks: -6 } } },
    } },

  { id: 'mutiny', glyph: 'furor', order: 1,
    names: { name: 'Mutiny', looms: 'Mutiny looms', meter: 'Murmurs', s1: 'Murmurs', s2: 'Mutiny' },
    town: {
      default:  'restless',
      rome:     'frontier',
      carthage: { id: 'utica', else: 'outlying' },
      gaul:     'outlying',
      egypt:    { id: 'thebes_eg', else: 'restless' },
      macedon:  'largest',
      parthia:  'outlying',
      pontic:   'outlying',
    },
    rows: [
      { k: 'strain', n: [8, 12, 16], label: 'The treasury empty' },
      { k: 'poor', n: 4, label: 'Pay running short' },
      { k: 'lostBattle', n: 8, turns: 3, label: 'A battle lost' },
      { k: 'we', per: 12, label: 'War exhaustion' },
      { k: 'wonBattle', n: -4, turns: 3, label: 'A battle won' },
      { k: 'payInHand', turns: 2, n: -4, whileOpen: true, label: 'Pay in hand' },
      { k: 'base', n: -2, label: 'The camps settle' },
    ],
    own: {
      rome:     { k: 'weArmies', we: 30, min: 3, n: 3, label: 'Legions long in the field' },
      carthage: { k: 'hiredShare', share: 1 / 3, n: 3, label: 'Hired bands a third of the army' },
      gaul:     { k: 'noWin', turns: 8, n: 3, label: 'No victory in eight turns' },
      egypt:    { k: 'blocMax', bloc: 'cleruchs', max: 40, n: 3, label: 'The cleruchs neglected' },
      macedon:  { k: 'blocMax', bloc: 'phalanx', max: 40, n: 3, label: 'The Phalanx\'s grievances' },
      parthia:  { k: 'blocMax', bloc: ['suren', 'karen'], max: 40, n: 3, label: 'A great house slighted' },
      pontic:   { k: 'blocMax', bloc: 'hillTribes', max: 40, n: 3, label: 'The hill chiefs slighted' },
    },
    cost: {
      s1: { open: { desert: { default: 1, carthage: 2 } }, mods: { battleMoraleBonus: -3 } },   // Carthage fights with hired men (E3)
      s2: { desertEvery: 2, mods: { battleMoraleBonus: -6 } },
    },
    cards: { s1: 'treasury_dry_unpaid', s2: 'mutiny_s2', good: 'mutiny_relieved', bad: 'mutiny_unrelieved' },
    ways: {
      rome:     { goal: { type: 'towns_taken', more: 1 }, turns: 6, fail: { desert: { n: 1 } } },
      carthage: { goal: { type: 'treasury_threshold', turns: 1, more: true }, turns: 4, fail: { desert: { n: 1 } } },
      gaul:     { goal: { type: 'battles_won_vs', of: 'any', more: 3 }, turns: 6, fail: { blocs: { warband: -6 } } },
      egypt:    { goal: { type: 'buildings_built', kinds: ['farm'], more: 1 }, turns: 6, fail: { resist: { n: 15 } } },
      macedon:  { goal: { type: 'battles_won_vs', of: 'any', more: 3 }, turns: 6, fail: { blocs: { phalanx: -6 } } },
      parthia:  { goal: { type: 'towns_taken', more: 1 }, turns: 6, fail: { desert: { n: 1 } } },
      pontic:   { goal: { type: 'treasury_threshold', turns: 1, more: true }, turns: 4, fail: { blocs: { hillTribes: -6 } } },
    } },

  { id: 'unrest', glyph: 'plebs', order: 4,
    names: { name: 'Disorder', looms: 'Disorder builds', meter: 'Disorder', s1: 'Disorder', s2: 'Uprising' },
    town: {
      default:  'restless',
      rome:     'restless',
      carthage: { id: 'utica', else: 'restless' },
      gaul:     'restless',
      egypt:    { id: 'thebes_eg', else: 'restless' },
      macedon:  'restless',
      parthia:  'restless',
      pontic:   { id: 'sinope', else: 'restless' },
    },
    rows: [
      { k: 'unrest', over: 45, per: 2.5, label: 'Unrest' },
      { k: 'unsettled', n: 2, max: 6, label: 'Towns still unsettled' },
      { k: 'weOver', over: 30, n: 2, label: 'War exhaustion' },
      { k: 'buildings', ids: ['basilica', 'forum'], n: -1, max: 4, label: '{basilica} and {forum}' },
    ],
    own: {
      rome:     { k: 'blocMax', bloc: 'populares', max: 40, n: 3, label: 'The Populares shut out' },
      carthage: { k: 'homeUnsettled', n: 3, label: 'A Libyan town unsettled' },
      gaul:     { k: 'blocMax', bloc: 'nobles', max: 40, n: 3, label: 'The nobles slighted' },
      egypt:    { k: 'blocMax', bloc: 'priests', max: 40, n: 3, label: 'The priests slighted' },
      macedon:  { k: 'blocMax', bloc: 'philosophers', max: 40, n: 3, label: 'The philosophers unheard' },
      parthia:  { k: 'blocGap', a: 'suren', b: 'karen', gap: 30, n: 3, label: 'The great houses at odds' },
      pontic:   { k: 'blocMax', bloc: 'greeks', max: 40, n: 3, label: 'The Greek cities unheard' },
    },
    cost: {
      s1: { mods: { cityIncomeMult: 0.9 } },
      s2: { mods: { cityIncomeMult: 0.8 }, resist: { n: 10, at: 'crisis' } },
    },
    cards: { s1: 'unrest_s1', s2: 'unrest_s2', good: 'unrest_relieved', bad: 'unrest_unrelieved' },
    ways: {
      rome:     { goal: { type: 'unrest_below_for_turns', under: 40, for: 3 }, turns: 8, fail: { blocs: { populares: -6 } } },
      carthage: { goal: { type: 'unrest_below_for_turns', under: 40, for: 3 }, turns: 8, fail: { blocs: { landowners: -6 } } },
      gaul:     { goal: { type: 'unrest_below_for_turns', under: 40, for: 3 }, turns: 8, fail: { blocs: { nobles: -6 } } },
      egypt:    { goal: { type: 'unrest_below_for_turns', under: 40, for: 3 }, turns: 8, fail: { blocs: { treasury: -6 } } },
      macedon:  { goal: { type: 'unrest_below_for_turns', under: 40, for: 3 }, turns: 8, fail: { blocs: { philosophers: -6 } } },
      parthia:  { goal: { type: 'unrest_below_for_turns', under: 40, for: 3 }, turns: 8, fail: { resist: { n: 10 } } },
      pontic:   { goal: { type: 'unrest_below_for_turns', under: 40, for: 3 }, turns: 8, fail: { blocs: { greeks: -6 } } },
    } },
];

// ── The cards (events-v2.md §10.4), event records like any other (data-events.js's header), each with `crisis`
// and `stage` (1 · 2 · 'good' · 'bad'). Weight 0: the crisis brings them. `prio: 1`: first in the queue (§2.1).
// Their place is the crisis's town ('crisis'), their power the crisis's ('crisis': the one a way out names, or
// none). A stage card's way out is the answer with `charge: 'way'` (each people's, from `ways` above). The
// relieved card has `fxWay` (when the way out ended it: `fx` and the way's reward) and `byWay` (a sentence more).
// The Mutiny's stage 1 is data-events.js's treasury_dry_unpaid (its id kept). Each people's words and answers are
// its version (events-v2-e5-words.md); the base is scaffolding.
const EVENT_CRISIS_RECORDS = [

  // ── Famine ────────────────────────────────────────────────────────────────
  { id: 'famine_s1', art: { level: 2 }, crisis: 'famine', stage: 1, prio: 1, weight: 0, tone: 'bad', place: 'crisis', neighbour: 'crisis',
    base: { eyebrow: 'The granaries', title: 'The Grain Runs Short',
      body: 'The granaries are a third full and bread has doubled in price. In {city} the queues at the distribution points grow longer every morning. Left alone, the hunger will become a famine.',
      choices: [
        { label: 'Bring the grain in by force', charge: 'way', preview: '"Take it where it grows."' },
        { label: 'Buy grain abroad', cost: { turns: 0.35 }, meter: { n: -35 }, preview: '"The merchants carry it, and take their share."' },
        { label: 'Ration the {army}', meter: { n: -20 }, troops: { n: -1, at: 'largest' }, unrest: 4, preview: '"Soldiers eat last. They understand this."' },
      ] },
    versions: {
      rome: { eyebrow: 'The aediles', title: 'Annona Deficit', latin: 'The Grain Runs Short',
        body: 'The aediles find the public granaries a third full. Bread has doubled in the Forum since the Kalends, and the Populares are already talking of a grain law.',
        choices: [
          { label: 'Take the grain where it grows', charge: 'way', preview: '"Every town we take is a granary we don\'t have to fill."' },
          { label: 'Buy grain from Sicily', cost: { turns: 0.35 }, meter: { n: -35 }, blocs: { equites: 4 }, preview: '"The merchants carry it, and take their share."' },
          { label: 'Pass a grain law', meter: { n: -20 }, blocs: { populares: 8, optimates: -8 }, timed: { turns: 5, mods: { cityIncomeMult: 0.9 }, label: 'city income −10%', tone: 'bad' }, preview: '"Cheap bread for the plebs, paid for by the treasury."' },
        ] },
    } },
  { id: 'famine_s2', art: { level: 2 }, crisis: 'famine', stage: 2, prio: 1, weight: 0, tone: 'bad', place: 'crisis', neighbour: 'crisis',
    base: { eyebrow: 'The granaries', title: 'Famine',
      body: 'There is no bread in {city}. The poor gather at the granaries\' doors, the great houses have barred theirs, and {council} looks to you.',
      choices: [
        { label: 'Open the emergency stores', cost: { turns: 0.5 }, meter: { n: -40 }, unrest: -6, preview: '"Every last measure, and pray for the harvest."' },
        { label: 'Send the hungry to the frontier', meter: { n: -25 }, troops: { n: 1, at: 'frontier' }, unrest: 4, preview: '"Land for those who will hold it."' },
        { label: 'Let it run its course', tone: 'bad', unrest: 12, preview: '"Famines end. So do the starving."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Forum', title: 'Fames', latin: 'The Plebs Go Hungry',
        body: 'There is no bread in the Forum. The tribunes harangue the crowd from the Rostra, and the great houses have barred their doors.',
        choices: [
          { label: 'Open the emergency stores', cost: { turns: 0.5 }, meter: { n: -40 }, unrest: -8, preview: '"Every public granary unsealed, down to the last measure."' },
          { label: 'Send the poor to found a colony', meter: { n: -30 }, blocs: { populares: 4 }, colony: { at: 'settle' }, preview: '"Land on the frontier, and fewer mouths in the city."' },
          { label: 'Let the Senate wait it out', unrest: 12, blocs: { optimates: 4 }, preview: '"The Optimates\' granaries are full. Their doors stay shut."' },
        ] },
    } },
  { id: 'famine_relieved', art: { level: 2 }, crisis: 'famine', stage: 'good', prio: 1, weight: 0, tone: 'good', place: 'crisis', neighbour: 'crisis',
    base: { eyebrow: 'The granaries', title: 'The Granaries Fill',
      body: 'Grain comes into {city} again, and the price of bread falls by half.',
      byWay: 'The grain you went after is in the stores.',
      fx: { unrest: -6 },
      fxWay: { unrest: -6, timed: { turns: 4, mods: { battleMoraleBonus: 3 }, label: 'morale +3' } } },
    versions: {
      rome: { eyebrow: 'The Pontifices', title: 'Gratiae Cereri', latin: 'Ceres Is Thanked',
        body: 'The grain fleet docks at Ostia and the price of bread falls by half. The Pontifices hold games for Ceres, and the plebs cheer the man who fed them.',
        byWay: 'The grain of the towns you took is in the stores, and the publicani are already bidding for their tithes.',
        fx: { blocs: { pontifices: 5 }, timed: { turns: 5, mods: { endTurnReduceUnrestExtra: 2 }, label: 'unrest −2 a turn' } },
        fxWay: { blocs: { pontifices: 5, equites: 5 }, timed: { turns: 5, mods: { endTurnReduceUnrestExtra: 2 }, label: 'unrest −2 a turn' } } },
    } },
  { id: 'famine_unrelieved', art: { level: 2 }, crisis: 'famine', stage: 'bad', prio: 1, weight: 0, tone: 'bad', place: 'crisis',
    base: { eyebrow: 'The granaries', title: 'Bread Riots in {city}',
      body: 'Hungry, {city} has stormed its granaries and shut its gates against your officials.',
      fx: { rise: { at: 'crisis' }, unrest: 6 } },
    versions: {
      rome: { eyebrow: 'The Forum', title: 'Seditio Frumentaria', latin: 'Bread Riots in {city}',
        body: 'The crowd has stormed the granaries on the Aventine. In {city} they seized your grain carts on the road and shut the gates against your officials.',
        fx: { rise: { at: 'crisis' }, blocs: { populares: 6 }, timed: { turns: 5, mods: { cityIncomeMult: 0.9 }, label: 'city income −10%', tone: 'bad' } } },
    } },

  // ── Plague ────────────────────────────────────────────────────────────────
  { id: 'plague_s1', art: { level: 2 }, crisis: 'plague', stage: 1, prio: 1, weight: 0, tone: 'bad', place: 'crisis', neighbour: 'crisis',
    base: { eyebrow: 'The physicians', title: 'Fever in the Camps',
      body: 'A fever runs through the camps and the crowded quarters of {city}. The sick do not heal and the healthy will not stay. The physicians ask for time, and for silver.',
      choices: [
        { label: 'Drive the sickness out', charge: 'way', preview: '"Do what the gods and the physicians ask."' },
        { label: 'Pay the physicians', cost: { turns: 0.3 }, meter: { n: -30 }, preview: '"Clean water, burned bedding, and a physician in every quarter."' },
        { label: 'Shut the gates of {city}', meter: { n: -20 }, income: { n: -4, at: 'crisis' }, preview: '"No one in, no one out."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Pontifices', title: 'Pestilentia', latin: 'Fever in the City',
        body: 'A fever has come up from the low ground by the Tiber into the crowded tenements, and the carts go out of the Esquiline gate every morning. The Pontifices have opened the Sibylline books. The books say to send for the healer god of Epidaurus.',
        choices: [
          { label: 'Build Aesculapius a temple', charge: 'way', preview: '"A temple in the city, and the god will come to live in it."' },
          { label: 'Hire Greek physicians', cost: { turns: 0.35 }, meter: { n: -35 }, blocs: { optimates: -4 }, preview: '"The Optimates trust no Greek with a knife."' },
          { label: 'Spread the couches for the gods', meter: { n: -20 }, blocs: { pontifices: 6, equites: -4 }, preview: '"Eight days of feasts for the gods, and every shop in the city shut."' },
        ] },
    } },
  { id: 'plague_s2', art: { level: 2 }, crisis: 'plague', stage: 2, prio: 1, weight: 0, tone: 'bad', place: 'crisis', neighbour: 'crisis',
    base: { eyebrow: 'The physicians', title: 'Plague',
      body: 'The fever has become a plague. Carts carry the dead out of {city} at dawn, and the camps empty of men who can stand.',
      choices: [
        { label: 'Burn the sick quarters', cost: { turns: 0.45 }, meter: { n: -40 }, unrest: 6, preview: '"Fire cleans what physicians cannot."' },
        { label: 'Disband the sickest companies', meter: { n: -25 }, thin: { pct: 10 }, preview: '"Send them home before they take the rest with them."' },
        { label: 'Wait for the cold', tone: 'bad', unrest: 10, preview: '"Winter has ended every plague so far."' },
      ] },
    versions: {
      rome: { eyebrow: 'The aediles', title: 'Lues', latin: 'The Dead in the Streets',
        body: 'The fever has reached the camps outside the walls. The aediles cannot find men enough to carry out the dead, and the families who can are leaving for their country estates. The Populares say the rich have run and left the poor to die.',
        choices: [
          { label: 'Pay for the dead carts and the physicians', cost: { turns: 0.5 }, meter: { n: -40 }, unrest: -6, preview: '"Every street cleared by night, at the treasury\'s cost."' },
          { label: 'Name a dictator to drive the nail', meter: { n: -25 }, blocs: { optimates: 6, populares: -8 }, preview: '"In the old days a dictator drove a nail into Jupiter\'s temple wall, and the plague stopped."' },
          { label: 'Let the rich go to their estates', blocs: { populares: -8 }, preview: '"The poor stay. They will remember who left."' },
        ] },
    } },
  { id: 'plague_relieved', art: { level: 2 }, crisis: 'plague', stage: 'good', prio: 1, weight: 0, tone: 'good', place: 'crisis',
    base: { eyebrow: 'The physicians', title: 'The Fever Breaks',
      body: 'The carts no longer go out at dawn. In {city} the markets open again, and the camps fill with men who can stand.',
      byWay: 'What you did is remembered as what ended it.',
      fx: { unrest: -4 },
      fxWay: { unrest: -6, timed: { turns: 4, mods: { recruitGoldMult: 0.9 }, label: 'recruits −10%' } } },
    versions: {
      rome: { eyebrow: 'The Pontifices', title: 'Pestilentia Finita', latin: 'The Fever Breaks',
        body: 'The carts go out of the Esquiline gate empty now. The families who fled come back to find their neighbours alive, and the Pontifices give thanks to Apollo the Healer.',
        byWay: 'Aesculapius has his new temple, and the sick sleep in its porch.',
        fx: { blocs: { populares: 4 }, unrest: -5 },
        fxWay: { blocs: { populares: 4, pontifices: 6 }, unrest: -5 } },
    } },
  { id: 'plague_unrelieved', art: { level: 2 }, crisis: 'plague', stage: 'bad', prio: 1, weight: 0, tone: 'bad', place: 'crisis', man: 'senior', manOptional: true, manFor: ['macedon'],
    base: { eyebrow: 'The physicians', title: 'The Plague Year',
      body: 'The plague has run through the realm. {city} has buried a third of its people and turned on the officials who could not save them.',
      fx: { rise: { at: 'crisis' }, thin: { pct: 10 } } },
    versions: {
      rome: { eyebrow: 'The Populares', title: 'Lues Castrensis', latin: 'The Fever Takes the Legions',
        body: 'The fever burned through the city and out into the camps. Whole maniples are on the sick-lists, and the Populares tell the Forum that the Senate let the poor die while it argued over a temple.',
        fx: { thin: { pct: 10 }, blocs: { populares: -8 } } },
    } },

  // ── Mutiny (its stage 1 is treasury_dry_unpaid, data-events.js) ────────────
  { id: 'mutiny_s2', art: { level: 2 }, crisis: 'mutiny', stage: 2, prio: 1, weight: 0, tone: 'bad', place: 'crisis', neighbour: 'crisis',
    base: { eyebrow: 'The camps', title: 'Mutiny',
      body: 'The men have chosen their own officers and refuse their orders. They say they will march when they are paid, and not before. The officers you sent are shut out of the camp.',
      choices: [
        { label: 'Pay them in full', cost: { turns: 0.55 }, meter: { n: -40 }, preview: '"Every coin owed, and a little more."' },
        { label: 'Hang the ringleaders', meter: { n: -25 }, desert: { n: 1 }, unrest: 4, preview: '"The rest will remember their oath."' },
        { label: 'Let them sit', tone: 'bad', unrest: 10, preview: '"They will tire before the treasury fills."' },
      ] },
    versions: {
      rome: { eyebrow: 'The legions', title: 'Seditio Militaris', latin: 'The Legions Choose Their Own Tribunes',
        body: 'The camp has thrown out its tribunes and chosen its own, two common soldiers who carry the fasces as if they were born to them. The legions say they will march when they are paid, and not before.',
        choices: [
          { label: 'Pay them, and the tribunes\' price', cost: { turns: 0.5 }, meter: { n: -40 }, blocs: { optimates: -4 }, preview: '"The Optimates call it paying for a mutiny. It is."' },
          { label: 'Execute the ringleaders before the legion', meter: { n: -25 }, blocs: { optimates: 6, populares: -8 }, preview: '"Thirty men in chains before the assembled legion, and the rest swear again."' },
          { label: 'Let them sit in their camp', blocs: { optimates: -8 }, preview: '"A legion that chooses its tribunes may choose its consul next."' },
        ] },
    } },
  { id: 'mutiny_relieved', art: { level: 3 }, crisis: 'mutiny', stage: 'good', prio: 1, weight: 0, tone: 'good', place: 'crisis',
    base: { eyebrow: 'The camps', title: 'The Standards Are Raised Again',
      body: 'The men have sworn their oath again before the standards, and the officers are back in their tents.',
      byWay: 'What you gave them settled it.',
      fx: { unrest: -4 },
      fxWay: { unrest: -4, timed: { turns: 4, mods: { battleMoraleBonus: 3 }, label: 'morale +3' } } },
    versions: {
      rome: { eyebrow: 'The legions', title: 'Sacramentum', latin: 'The Oath Sworn Again',
        body: 'The legions have sworn their oath again before the standards, every man by name. The tribunes are back in their tents and the camp keeps its watches.',
        byWay: 'The plunder of the town paid the arrears, and some over.',
        fx: { blocs: { optimates: 4 }, unrest: -5 },
        fxWay: { blocs: { optimates: 4 }, unrest: -5, timed: { turns: 5, mods: { battleMoraleBonus: 3 }, label: 'morale +3' } } },
    } },
  { id: 'mutiny_unrelieved', art: { level: 2 }, crisis: 'mutiny', stage: 'bad', prio: 1, weight: 0, tone: 'bad', place: 'crisis',
    base: { eyebrow: 'The camps', title: 'The Army Turns on You',
      body: 'The mutineers have marched out of the camps with their arms. Some have gone home; the rest have gone over to {city}, which has shut its gates on your officials.',
      fx: { desert: { n: 2 }, rise: { at: 'crisis' } } },
    versions: {
      rome: { eyebrow: 'The Optimates', title: 'Praesidium Deficit', latin: 'A Garrison Goes Over',
        body: 'The garrison of {city} has gone over, and the town with it: the men have chosen their own commander and shut the gates. A second camp has simply marched away. In the Senate the Optimates ask what kind of general loses his own soldiers.',
        fx: { rise: { at: 'crisis' }, desert: { n: 1 }, blocs: { optimates: -8 } } },
    } },

  // ── Unrest: Disorder, then Uprising ───────────────────────────────────────
  { id: 'unrest_s1', art: { level: 2 }, crisis: 'unrest', stage: 1, prio: 1, weight: 0, tone: 'bad', place: 'crisis', neighbour: 'crisis',
    base: { eyebrow: 'The magistrates', title: 'Disorder in the Provinces',
      body: 'Tax offices stormed, magistrates shut in their houses, a collector beaten in the street at {city}. {Council} wants it ended before it becomes an uprising.',
      choices: [
        { label: 'Calm the streets', charge: 'way', preview: '"Quiet first. Then the reckoning."' },
        { label: 'Remit the year\'s taxes', cost: { turns: 0.3 }, meter: { n: -30 }, preview: '"A light purse buys a quiet road."' },
        { label: 'March troops through {city}', meter: { n: -20 }, resist: { n: 10, at: 'crisis' }, preview: '"Discipline is its own argument."' },
      ] },
    versions: {
      rome: { eyebrow: 'The tribunes', title: 'Secessio Plebis', latin: 'The Plebs Withdraw',
        body: 'The plebs have walked out of the city to the Aventine, as their fathers did, and taken their tools with them. The shops are shut and the workshops silent. The tribunes say the plebs will come back when the Senate hears them.',
        choices: [
          { label: 'Bring the plebs home', charge: 'way', preview: '"Calm in the city, and they come back down the hill."' },
          { label: 'Grain and games', cost: { turns: 0.3 }, meter: { n: -35 }, blocs: { optimates: -4 }, preview: '"Bread for the plebs and games for the city. The Optimates call it bribery."' },
          { label: 'Let the tribunes pass a law', meter: { n: -20 }, blocs: { populares: 8, optimates: -8 }, preview: '"A law of the plebs binds the Senate too. The Optimates know it."' },
        ] },
    } },
  { id: 'unrest_s2', art: { level: 2 }, crisis: 'unrest', stage: 2, prio: 1, weight: 0, tone: 'bad', place: 'crisis', neighbour: 'crisis',
    base: { eyebrow: 'The magistrates', title: 'Uprising',
      body: 'The disorder has become an uprising. {city} is in the hands of the crowd, and other towns are watching to see what you do.',
      choices: [
        { label: 'Pardon them and pay', cost: { turns: 0.5 }, meter: { n: -40 }, unrest: -6, preview: '"Forgiveness, and silver to make it stick."' },
        { label: 'Make an example of {city}', meter: { n: -25 }, resist: { n: 20, at: 'crisis' }, unrest: 4, preview: '"The others will see what it costs."' },
        { label: 'Let it burn out', tone: 'bad', unrest: 10, preview: '"Fires go out."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Optimates', title: 'Seditio Servilis', latin: 'The Slaves Rise',
        body: 'While the city argued, the slaves of the great estates rose. They hold the roads around {city}, and the Optimates\' villas are burning.',
        choices: [
          { label: 'Hire men to hunt them down', cost: { turns: 0.5 }, meter: { n: -40 }, blocs: { optimates: 4 }, preview: '"Every road patrolled, at the treasury\'s cost."' },
          { label: 'Free the slaves who fight for Rome', meter: { n: -25 }, troops: { n: 1 }, blocs: { optimates: -8 }, preview: '"A cohort of freedmen. The Optimates count what they cost."' },
          { label: 'Leave it to the estate owners', unrest: 8, preview: '"The owners have more slaves than guards."' },
        ] },
    } },
  { id: 'unrest_relieved', art: { level: 2 }, crisis: 'unrest', stage: 'good', prio: 1, weight: 0, tone: 'good', place: 'crisis',
    base: { eyebrow: 'The magistrates', title: 'Order Returns',
      body: 'The magistrates sit again, the tax offices open, and {city} sends its petitions instead of its crowds.',
      byWay: 'The streets you calmed stay calm.',
      fx: { unrest: -4 },
      fxWay: { unrest: -4, gold: { turns: 0.2 }, timed: { turns: 5, mods: { endTurnReduceUnrestExtra: 2 }, label: 'unrest −2 a turn' } } },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Concordia', latin: 'Order Returns',
        body: 'The city is quiet again: the shops are open, the estates are worked, and the Senate vows a temple to Concord, as it does after every quarrel it survives.',
        byWay: 'The tribunes say the city was calmed by a man who listened, and for once the Senate agrees.',
        fx: { blocs: { populares: 4 }, unrest: -5 },
        fxWay: { blocs: { populares: 4 }, unrest: -5, timed: { turns: 5, mods: { endTurnReduceUnrestExtra: 2 }, label: 'unrest −2 a turn' } } },
    } },
  { id: 'unrest_unrelieved', art: { level: 3, of: 'towns_rise' }, crisis: 'unrest', stage: 'bad', prio: 1, weight: 0, tone: 'bad', place: 'crisis',
    base: { eyebrow: 'The magistrates', title: 'The Provinces Rise',
      body: 'The uprising has found its leaders. {city} has thrown out your garrison, and another town has followed it.',
      fx: { rise: { at: 'crisis', n: 2 } } },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Bellum Servile', latin: 'The Towns Rise',
        body: 'The rising has spread from the estates to the towns. {city} has thrown out its magistrates, and a second town has followed. The Optimates blame the tribunes, the tribunes blame the Optimates, and the city watches both.',
        fx: { rise: [{ at: 'crisis' }, { at: 'restless' }], blocs: { optimates: -6, populares: -6 } } },
    } },
];
