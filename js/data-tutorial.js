// ─────────────────────────────────────────────────────────────────────────────
// data-tutorial.js — the tutorial's words (docs/features/Implemented/tutorial.md): each people's advisor and its
// first battle's town, the guided start's steps (§4) and the first battle's (§4a). Read by
// tutorial.js (Tutorial mode: the steps, their targets and gates) and tutorial-ui.js (the card).
//
// A step: { id, scene — 'campaign' (default) or 'battle'; target — a selector, or a key of
// tutorial.js's TARGETS; place — the card's side; title, text — its words; wait — the words while it
// waits, or got — its button ("Got it", "Next"); clear — 'dock': the card keeps off the whole dock;
// gate — tutorial.js's GATES key, what passes it; need — a GATES key that must hold (else a card
// leads back to it); over — the dialog it may sit over; far — only when the battle's town is more
// than one march away; free — no ring (beside its target, or under the top bars); cards — several
// cards in turn, each { target, place, title, text, got | wait }; mode — 'simple' or 'advanced': a battle step of
// that battle only (docs/features/battle-v3-campaign-link.md §13), the other's passed over; after — it comes after the
// charge }.
// Words in {braces} are filled in by tutorial.js: {click} Click / Tap, {pan} how to move the map,
// {capital}, {people}, {town} (the first battle's town), {owner} (its people), {whose} (", the Albani's",
// or ", a free city" when its people bear its name), {missionTown} (the
// first mission's town), {via} (the town to march through), {word} and {advisor} (the advisor's word
// and name), {seers}, {rite} (the rite button's words), {omen}, {does}, {omenTone}; in an Advanced battle {order}
// (right-click / tap) and {all} (how to choose every unit).
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

// The advisor of each people: an older man drawn by the general portrait code (draft names).
const TUTORIAL_ADVISORS = {
  rome:     { name: 'Marcus Valerius', word: 'legate' },
  carthage: { name: 'Bomilcar', word: 'captain' },
  gaul:     { name: 'Litavicos', word: 'champion' },
  egypt:    { name: 'Sostratos', word: 'hegemon' },
  macedon:  { name: 'Ameinias', word: 'Companion' },
  parthia:  { name: 'Mithrenes', word: 'captain of horse' },
  pontic:   { name: 'Diophantos', word: 'lochagos' },
};

// The first battle's town, where it is not the first mission's: a minor's town without walls (a power's
// at peace needs its war declared first, from Diplomacy; walls make it a storm, so Tutorial mode takes them down,
// tutorial.js startMode). Parthia's is the Albani's Kabalaka.
const TUTORIAL_TARGETS = {
  parthia: 'kabalaka',
};
// …and its garrison in Tutorial mode, where the town's own is too strong for a first army: Pontus's first mission is
// Sinope, twelve units behind walls against the ten Amisus can spare.
const TUTORIAL_GARRISONS = {
  sinope: { troops: 3, lightInf: 1, cavalry: 1, archers: 1 },
};

// How the map moves, by build.
// (by the map: the 3D one pans on a drag and turns on a right-drag, the 2D one pans on a right-drag — bug list T9)
const TUTORIAL_PAN = {
  pc:    'Drag the map to look around, right-drag to turn it, and scroll to come closer.',
  pc2d:  'Right-drag the map to look around, and scroll to come closer.',
  touch: 'Drag the map to look around, and pinch to come closer.',
};

// The card that leads back to the capital when a step needs its dock and it is shut.
const TUTORIAL_BACK_TO_CAPITAL = { target: 'capital', place: 'right', title: '{capital}', text: 'Open {capital} again to go on.', wait: '{click} {capital}' };

const TUTORIAL_END_TURN = 'When the season’s work is done: your income comes in and your armies are paid, then every other power moves. You will see what they did.';

// The guided start (§4): the town first, then building, recruiting, the general and his army, the
// battle, and Missions last. The dots count the campaign steps that apply; the battle counts its own.
const TUTORIAL_TOUR = [
  { id: 'hello', free: true, title: 'Your first year', got: 'Begin', gate: 'got',
    text: 'I am {advisor}, your {word}. I will show you how {people} is run, one thing at a time: do what I point at. Skip whenever you like; the campaign is yours either way.' },
  { id: 'capital', target: 'capital', place: 'right', title: 'Your capital',
    text: '<em>{capital}</em>, the seat of {people}. {click} it to see what a town of yours can do. {pan}', wait: '{click} {capital}', gate: 'dockOnCapital' },
  { id: 'dock', need: 'dockOnCapital', gate: 'got', cards: [
    { target: '#campaign-army-dock', place: 'above', clear: 'dock', title: '{capital}', text: 'A town of yours, opened in the dock. Everything it does is here.', got: 'Next' },
    { target: 'pages', place: 'above', clear: 'dock', title: 'Its three pages',
      text: '<em>Buildings</em> raise its income and open new troops. <em>Garrison</em>: the men who guard it. <em>Recruit</em>: new men for that garrison.', got: 'Next' },
    { target: '#cd-card [data-ccmd="appoint"]', place: 'above', clear: 'dock', title: 'Its orders',
      text: '<em>Appoint</em>, beside its name, names a general here, or an admiral where warships dock. <em>Reinforce</em>, on its Garrison page, sends spare men to a town of yours next door.', got: true },
  ] },
  { id: 'build', need: 'dockOnCapital', target: 'build', place: 'above', clear: 'dock', title: 'Build something',
    text: 'A new building, in an empty slot: it raises {capital}’s income or opens new troops, and takes gold and a few turns.', wait: 'Pick a building', gate: 'built',
    // (one picked: the rail above the cards, city-dock.js)
    textPicked: 'The bar above the cards shows what it gives and how many turns it takes. <em>Build</em>, at its right end, starts it for its price.', waitPicked: 'Build' },
  { id: 'recruit', need: 'dockOnCapital', target: 'recruit', place: 'above', clear: 'dock', title: 'New men',
    text: 'Raise them in {capital}. They join its garrison and wait there.', wait: 'Pick a unit', gate: 'recruited',
    textPicked: 'The bar above shows what they add and how many more you can raise this turn. <em>Recruit</em>, at its right end, raises them.', waitPicked: 'Recruit' },
  { id: 'general', need: 'dockOnCapital', target: 'appoint', place: 'above', clear: 'dock', title: 'A general to lead them',
    text: 'A garrison does not march. Appoint a {word}: he takes men out of it as an army. This first one is free; the next cost 80 gold.', wait: 'Appoint → General', gate: 'generalAppointed' },
  { id: 'army', target: 'deploy', over: 'army-deploy-modal', place: 'above', clear: 'dock', title: 'His army',
    text: 'Every man you can spare goes with him: the more men, the better your odds. One stays to hold {capital}.', wait: 'Deploy', gate: 'armyFormed' },
  { id: 'orders', target: 'army', place: 'right', title: 'Orders on the map', got: true, gate: 'got',
    text: 'With your army chosen, <em>gold</em> marks where it can march this turn, <em>red</em> where it can strike. {click} one to give the order.' },
  { id: 'march', far: true, target: 'via', place: 'right', title: '{town}', wait: 'March to {via}', gate: 'moved',
    text: '<em>{town}</em> lies beyond <em>{via}</em>. An army moves one town a turn: march to {via} first.' },
  { id: 'marchTurn', far: true, target: '#btn-endturn', place: 'below', title: 'The season turns', wait: 'End the turn', gate: 'turnEnded',
    text: TUTORIAL_END_TURN + ' Next season your army strikes from {via}.' },
  { id: 'strike', target: 'strike', place: 'right', title: '{town}', wait: 'Fight', gate: 'fought',
    text: 'The town your first mission asks for, one march away. Strike it: <em>Fight</em> to lead the battle yourself, <em>Auto-resolve</em> to let the dice decide.',
    textOther: '<em>{town}</em>{whose}, one march away: a first fight close to home. Strike it: <em>Fight</em> to lead the battle yourself, <em>Auto-resolve</em> to let the dice decide.',
    war: { title: 'War with the {owner}', wait: 'Confirm',
      text: 'Striking {town} means war. Every war is declared on a card like this: what it costs you, and who stands with whom. Confirm to go on.' } },

  // The first battle (§4a): its own count, "First battle · n of 6". The omen and its verdict come before the field and
  // are every battle's; then a Simple battle's four, and after them an Advanced battle's (mode).
  { id: 'omen', scene: 'battle', count: 1, target: 'omenBox', place: 'right', title: 'The omen', wait: '{rite}', gate: 'riteDone',
    text: 'Before a battle your {seers} may read the signs. What they find holds for this battle only, for good or ill.',
    textNone: 'Before a battle your {seers} may read the signs. Not today: this battle has no omen.' },
  { id: 'verdict', scene: 'battle', count: 2, target: '.omen-sky', place: 'right', pad: 10, title: '{omenTone}', wait: 'Accept the will of the gods', gate: 'onTheField',
    text: '<em>{omen}</em>: {does}. It holds for <em>this battle only</em>, and you will see it on your side’s card in the fight. Some omens help, some hurt, some cut both ways.',
    // (an Advanced battle shows it under the armies' names)
    textAdvanced: '<em>{omen}</em>: {does}. It holds for <em>this battle only</em>, and you will see it at the top in the fight. Some omens help, some hurt, some cut both ways.' },
  { id: 'field', scene: 'battle', mode: 'simple', count: 3, need: 'onTheField', gate: 'got', cards: [
    { target: 'genMark', place: 'below', title: 'Your general', got: 'Next',
      text: 'Men near him lose less nerve. {click} him to stand him on the left, centre or right. In the fight he can <em>Lead</em>, once: those around him strike harder, but he may be wounded.' },
    { target: 'frontMark', place: 'above', title: 'Your front', got: 'Next',
      text: '<em>Wide</em> puts one more cohort in your front line; <em>Deep</em> keeps one more back in reserve. {click} it to choose.' },
    { target: 'foeMark', place: 'above', title: 'Their line', got: true,
      text: 'How they stand is hidden. An agent in their town before you attack shows it here.' },
  ] },
  { id: 'lineOrders', scene: 'battle', mode: 'simple', count: 4, need: 'onTheField', target: 'orders', place: 'left', pad: 8, title: 'Your line’s orders', got: true, gate: 'got',
    text: 'How boldly it fights, and how it stands. Change them at any time, now or in the thick of it.' },
  { id: 'charge', scene: 'battle', mode: 'simple', count: 5, target: '#battle-charge-btn', place: 'above', title: 'The charge', wait: 'Order the charge', gate: 'charged',
    text: 'Nothing moves until you give the word.' },
  { id: 'fight', scene: 'battle', mode: 'simple', after: true, count: 6, kind: 'fight', gate: 'fightTold' },
  // An Advanced battle's (the user, 2026-11-29: the shorter set): its units, the charge, then — the battle held — the
  // order every first battle needs, and its clock (TUTORIAL_FIGHT_ADVANCED: cards 5 and 6).
  { id: 'advArmy', scene: 'battle', mode: 'advanced', count: 3, need: 'onTheField', target: 'rtsCards', place: 'above', title: 'Your army', got: true, gate: 'got',
    text: 'Each card is one of your units, as it stands on the field. {click} a card, or the unit itself, to choose it.' },
  { id: 'advCharge', scene: 'battle', mode: 'advanced', count: 4, target: 'rtsCharge', place: 'above', title: 'The charge', wait: 'Order the charge', gate: 'charged',
    text: 'Nothing moves until you give the word.' },
  { id: 'advFight', scene: 'battle', mode: 'advanced', after: true, count: 5, kind: 'fightAdvanced', gate: 'fightTold' },
  { id: 'result', scene: 'battle', target: '#battle-result-overlay .brc__inner', small: true, free: true, isNew: true, title: 'After the battle', wait: 'Continue', gate: 'resultClosed',
    text: 'What it cost, and what your men learned: each battle fought makes them veterans, and veterans fight better.' },

  { id: 'taken', target: '#settlement-modal .occ-card', over: 'settlement-modal', place: 'right', title: '{town} is taken', wait: 'Choose, then confirm', gate: 'settled',
    text: 'Choose what becomes of it. Each row says what it brings and costs: gold now, how long it resists you, the realm’s unrest, and the town itself. The ? on each heading says more.' },
  { id: 'won', target: '#btn-missions', place: 'below', title: 'Your first mission', wait: 'Missions', gate: 'missionsOpen',
    text: '<em>{town}</em> is ours, and with it your first mission is done. Missions are the aims of each year: open them to claim what it gives.',
    textIncomplete: '<em>{town}</em> is ours. Missions are the aims of each year, and your first still asks for <em>{missionTown}</em>: open them to see it.',
    textLost: 'Not this time. Missions are the aims of each year, and your first still waits for <em>{missionTown}</em>: open them to see what is left.' },
  { id: 'mission', over: 'missions-modal', gate: 'claimedOrTold', cards: [
    { target: 'misTasks', place: 'left', title: 'What it asks', got: 'Next',
      text: 'A mission’s tasks, each ticked off as you do it. What they pay comes when you claim the mission.' },
    { target: 'misRewards', place: 'left', title: 'What it gives', got: 'Next',
      text: 'What the whole mission gives when you claim it. Each mission done opens the next.' },
    { target: 'misClaim', place: 'left', title: 'Claim it', wait: 'Claim',
      text: 'Done: claim it. A gold coin on Missions tells you when another is ready.',
      textLost: 'When every task is done, its Claim button lights here. A gold coin on Missions tells you.' },
  ] },
  { id: 'endturn', target: '#btn-endturn', place: 'below', title: 'The season turns', wait: 'End the turn', gate: 'turnEnded',
    text: TUTORIAL_END_TURN + ' Then the campaign is yours: the rest you will meet as it comes.',
    textAgain: 'End the turn when the season’s work is done. Then the campaign is yours: the rest you will meet as it comes.' },
];
const TUTORIAL_BATTLE_LENGTH = 6;

// A moment's line in the fight (battle-sim-moments.js), and Gap's in Lapped's card (the user, 2026-11-14).
const TUTORIAL_MOMENTS = {
  Lapped: 'Their foot reach past the end of your line, or strike it from the side. Send a reserve cohort to lengthen that end, or your horse to guard it.',
  Overlap: 'Your line reaches past theirs. Wrap: that end wheels in on their flank.',
  Breaking: 'A front cohort’s nerve is nearly gone. Send the reserve: it falls back and a fresh cohort takes its place.',
  Gap: 'A cohort has broken or fallen. The nearest reserve can step into its place.',
  'Open flank': 'Your horse has no enemy horse left on its side. Charge: it rides round into the back of their foot.',
};
const TUTORIAL_GAP_IN_LAPPED = 'Its kin, <em>Gap</em>: a cohort has broken or fallen and left a hole in your line. The nearest reserve can step into it.';
const TUTORIAL_FIGHT = {
  intro: { threat: 'Marks come up on your line as the battle turns: <em>red for danger</em>. ', chance: 'Marks come up on your line as the battle turns: <em>gold for a chance</em>. ' },
  answers: { title: 'Its answers', text: 'Your reserve and your horse wait for your word: neither goes in on its own. While a mark is open, time slows.' },
  controls: { title: 'The rest runs itself', text: 'Pause it, speed it up, or pull back if it turns against you. The battle waits while I speak.' },
};

// An Advanced battle's cards after the charge (tutorial.js runFightAdvanced), the battle held while they are up.
// Card 5, the whole field left lit: a unit chosen, then sent at an enemy. Card 6: the orders row, the general's Rally,
// the clock.
const TUTORIAL_FIGHT_ADVANCED = {
  choose: { title: 'Your orders', wait: 'Choose a unit',
    text: 'In this battle your men wait for your word: left alone they stand and are cut down. {click} one of your units on the field, or its card below.' },
  send: { title: 'Send them in', wait: 'Send them at the enemy',
    text: 'Now {order} an enemy unit: the units you chose go at it. {all}.' },
  row: { title: 'How they fight',
    text: 'With units chosen, this row is theirs: their formation, how boldly they fight, and walking or running. <em>Halt</em> stops them, <em>Route</em> gives them a march through several points, <em>Group</em> keeps the chosen together.{keys}' },
  general: { title: 'Your general',
    text: '<em>Rally</em>, once a battle: men of yours who have broken turn back to the fight. The abilities he has learned stand beside it.' },
  rest: { title: 'The rest', text: 'Pause it, speed it up, or retreat if it turns against you. <em>Orders</em>, below, shows where all your men are going. The battle waits while I speak.' },
};

// The first-time cards (docs/features/Implemented/tutorial.md §6): one each, the first time the player meets the thing, in any
// campaign (once ever on this device; Settings › Game › Tutorial). When each comes and what it points at: tutorial.js.
// topic: its How to Play topic, by title ('council': the people's own council's).
const TUTORIAL_FIRST_TIME = {
  event: { title: 'An event', topic: null,
    text: 'Each answer shows what it does before you choose it: gold, unrest, a bloc’s goodwill. Some come back later as follow-ups.' },
  sitting: { title: '{Council} sits', topic: 'council',
    text: 'Its blocs each hold sway and each want something. What you answer here moves their stance toward you.' },
  taken: { title: 'A town taken', topic: 'Cities & Provinces',
    text: 'Choose how to hold it: sack it, occupy it, integrate it, or restore it to its people as your client. All but Restore leave resistance: keep soldiers there to hold it.' },
  diplomacy: { title: 'Word from abroad', topic: 'Diplomacy',
    text: 'The powers deal with you through Diplomacy. Each holds an opinion of you, made of what has passed between you: tribute, pacts and envoys warm it.' },
  siege: { title: 'A siege', topic: 'War',
    text: '{siegeTown} is under siege: works go up turn by turn and its food runs down until it yields, while your army can do nothing else. Or storm the walls when you judge them weak enough.' },
  skill: { title: 'A skill to choose', topic: 'Generals & Troops',
    text: 'A general of yours has risen a level: each level is one pick on his skill tree, the deeper skills needing those before. {click} here to choose.' },
  fleet: { title: 'Warships', topic: 'Armies & Navies',
    text: 'Ships sail with an admiral, as men march with a general. Appoint one at the harbour where they lie: the fleet sails the sea zones and can carry an army.' },
  unrest: { title: 'Unrest', topic: 'Empire & Victory',
    text: 'One figure for the whole realm. Wars, conquests and debt raise it, and it settles a little each turn. Past 40 bad events come more often; past 70 a town may rise.' },
  crisis: { title: 'A crisis builds', topic: 'Empire & Victory',
    text: 'Famine, plague, mutiny and disorder each fill a meter of their own. At 100 the crisis begins; it ends when the meter falls under 40, or by the way out its first card offers.' },
  client: { title: 'A people under you', topic: 'Diplomacy',
    text: 'Clients and vassals pay you tribute, and their armies take your orders. Their page in Diplomacy holds it all. Kept loyal, one climbs the ladder toward joining you; let its loyalty sink and it may break free.' },
};
const TUTORIAL_MORE = 'How to Play ›';
