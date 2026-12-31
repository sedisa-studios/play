// ─────────────────────────────────────────────────
// data-events-subjects.js — the twelve events of your subjects (docs/features/Implemented/subjects-at-war.md, "Round seven"). Pure
// data, records as data-events.js has them; the roll never draws one (weight 0): events-subjects.js picks the subject,
// the city, the power and the man, and fires one only when every answer of it can be taken.
//
//   subject   its kind: events-subjects.js's key for when it comes and whom it is about
//   once      'subject': once for each · 'campaign': once
// Tokens besides the others' (data-events.js): {subject} "the Massylii", "Gadir" · {subject2} · {ruler} and {ruler2} what
// its ruler is called · {home} its chief town · {town} the city the card is about · {nadj} its power's adjective ("Roman")
// · {turns} the time given. The sentences are built around a ruler, envoys or riders, so a people and a city both fit.
//
// The effects only these have (events-subjects.js): ties { s, s2, all } loyalty · tie { id, name, n, turns } loyalty a turn,
// a row on its page (no turns: for good) · hostage { turns } it can't revolt · noTribute { turns } · arms { n } units ·
// march { keep } it goes for the town ('them' or 'you') · cede { loyalty } the town is theirs · shared { turns } half the town's income · coin { win, lose }
// loyalty, even odds · wed the man marries · court { n } the court's soldiers (each people's own bloc) · influence n. The army
// promised in time is a charge (subject_help).
// Loads after data-events-history.js.
// ─────────────────────────────────────────────────

/** The bloc of each council that thinks like soldiers (or old blood): whom `court` moves. */
const EVENT_SUBJECT_COURT = { rome: 'optimates', carthage: 'warParty', gaul: 'warband', egypt: 'cleruchs', macedon: 'companions', parthia: 'suren', pontic: 'persians' };

/** What a subject's ruler is called: by the power, by a city-state, by culture. */
const EVENT_SUBJECT_RULER = { power: { rome: 'consul', carthage: 'suffete', gaul: 'chief', native_egypt: 'pharaoh' }, polis: { punic: 'suffete', greek: 'first citizen' },
  culture: { celtic: 'chief', iberian: 'chief', germanic: 'chief', italic: 'chief' }, other: 'king' };
/** The peoples whose name is a city's or a land's: no "the" before it. */
const EVENT_SUBJECT_PLACES = ['Damascus', 'Palmyra', 'Kartli', 'Tylis'];

const EVENT_SUBJECT_RECORDS = [

  // 1 — enemies at a client's city, and an army of yours near enough.
  { id: 'subject_men', subject: 'men', weight: 0, tone: 'bad', neighbour: 'moment', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'They Ask for Men', short: 'They ask for men',
      body: 'Riders from {subject} reached {capital} this morning. The enemy is over the border and burning farms near {town}. The walls hold, the fields do not, and their {ruler} asks if your word is worth a march.',
      choices: [
        { label: 'Send an army within {turns} turns', tone: 'good', charge: 'subject_help', preview: '"Tell them to look for our standards on the road."' },
        { label: 'Send arms instead', tone: 'good', cost: 120, arms: { n: 3 }, ties: { s: 5 }, preview: '"Spears travel faster than men."' },
        { label: 'They must hold alone', tone: 'bad', ties: { s: -8 }, preview: '"They will remember who was busy."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'The Rider Will Not Sit', body: 'The rider from {subject} was offered a bench at the gate and would not take it. The enemy is burning farms near {town}, he said, and the men defending it are not sitting either. He wants to know what the word friend means in Latin.' },
    } },

  // 2 — a first-rank client, its ruler's son.
  { id: 'subject_son', subject: 'son', once: 'subject', weight: 0, tone: '', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'A Son for Your Court', short: 'A son for your court',
      body: 'The {ruler} of {subject} sends his youngest son to {capital}, with a horse and two servants. He calls it friendship. Everyone at the table knows the other word for it.',
      choices: [
        { label: 'Take him in', tone: 'good', ties: { s: 10 }, hostage: { turns: 15 }, preview: '"Give him a good room. One with a view of the road."' },
        { label: 'Send him home with gifts', tone: 'good', cost: 60, ties: { s: 6 }, preview: '"Tell his father we trust him. Make sure the gifts say so too."' },
        { label: 'Send him back', tone: 'bad', ties: { s: -5 }, preview: '"We have children enough."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'A Guest on the Palatine', body: 'The {ruler} of {subject} has sent his youngest son to Rome, to learn Latin and good manners. He is twelve. He greeted the consul in three languages and asked where he would be sleeping, and for how many years.' },
    } },

  // 3 — two clients side by side, or a province apart.
  { id: 'subject_pasture', subject: 'pasture', weight: 0, tone: '', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'Two Subjects, One Pasture', short: 'Two subjects, one pasture',
      body: 'Riders of {subject} and riders of {subject2} have fought over the same grazing, and four men are dead. Both rulers have sent to you, and both are sure of your answer.',
      choices: [
        { label: 'Find for {subject}', ties: { s: 8, s2: -8 }, preview: '"Somebody had to be right."' },
        { label: 'Find for {subject2}', ties: { s: -8, s2: 8 }, preview: '"The other one will say we were paid."' },
        { label: 'Fine them both', gold: 60, ties: { s: -4, s2: -4 }, preview: '"At last they agree on something: us."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Roman Arbitration', body: 'Four men are dead over a pasture between {subject} and {subject2}. Both sides ask for a Roman judge, and both have already written to a senator they know. The land is worth less than the letters.' },
    } },

  // 4 — a rival's silver.
  { id: 'subject_silver', subject: 'silver', weight: 0, tone: 'bad', neighbour: 'moment', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: '{nadj} Silver', short: '{nadj} silver',
      body: '{nadj} envoys have been seen at {home}. They brought wine, silver and one question for the {ruler} of {subject}: what has {people} done for you lately?',
      choices: [
        { label: 'Outbid them', tone: 'good', cost: 100, ties: { s: 10 }, preview: '"Everyone has a price. It is better to be the one who knows it."' },
        { label: 'Have the envoys sent home', ties: { s: -4 }, opinion: { n: -6 }, preview: '"Their guests, our door."' },
        { label: 'Trust {subject}', influence: 5, tie: { id: 'silver', name: '{nadj} silver', n: -1, turns: 8 }, preview: '"Let the world see that we are not counting."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: '{nadj} Silver at {home}', body: 'A trader came back from {home} with a story worth more than his cargo. {nadj} envoys are dining with the {ruler} of {subject}, and the silver on the table is new. They ask him what Rome has sent him lately, apart from advice.' },
    } },

  // 5 — summer or autumn, a client that pays.
  { id: 'subject_rains', subject: 'rains', weight: 0, tone: 'bad', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'The Rains Did Not Come', short: 'The rains did not come',
      body: 'The herds of {subject} are thin and the wells at {home} are low. Their envoy does not ask for anything. He only says what the tribute was last year, and what it would be now.',
      choices: [
        { label: 'Send grain', tone: 'good', cost: 80, ties: { s: 12 }, preview: '"Put our mark on every sack."' },
        { label: 'Forgive the tribute for 5 turns', tone: 'good', ties: { s: 6 }, noTribute: { turns: 5 }, preview: '"You cannot shear a dead sheep."' },
        { label: 'The tribute stands', tone: 'bad', ties: { s: -8 }, preview: '"It is dry here too. He will have noticed the fountains."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'A Dry Year for a Friend', body: 'The envoy of {subject} set a handful of earth from {home} on the Senate floor, and it blew away when someone opened the door. He sat down again without a speech. The tribute is due at the end of the season.' },
    } },

  // 6 — a city in its reach that it is strong enough for.
  { id: 'subject_town', subject: 'town', weight: 0, tone: '', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'A Town They Want', short: 'A town they want',
      body: 'The people of {subject} have looked at {town} for three generations. Now they have a patron, and an army, and their {ruler} asks your leave.',
      choices: [
        { label: 'Go, and keep it', tone: 'good', march: { keep: 'them' }, ties: { s: 8 }, preview: '"A bigger friend is still a friend. For now."' },
        { label: 'Go, but the town is mine', march: { keep: 'you' }, ties: { s: -5 }, preview: '"They may have the glory."' },
        { label: 'Leave {town} alone', tone: 'bad', ties: { s: -6 }, preview: '"He had the horses saddled already."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'A Just War, Says the {Ruler}', body: 'The {ruler} of {subject} has heard that Rome only fights just wars, so he has brought one. {town} wronged his grandfather. He has the witnesses, the dates and an army, and he would like the Senate\'s blessing before the harvest.' },
    } },

  // 7 — a general of yours, a client's daughter.
  { id: 'subject_wedding', subject: 'wedding', once: 'campaign', man: 'moment', weight: 0, tone: 'good', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'A Wedding', short: 'A wedding',
      body: 'The {ruler} of {subject} has a daughter, and it has not escaped him that {general} has no wife.',
      choices: [
        { label: 'Bless the match', tone: 'good', ties: { s: 12 }, tie: { id: 'wedding', name: 'Marriage', n: 1 }, wed: true, court: { n: -3 }, preview: '"Half the officers will dance. The other half will count her cousins."' },
        { label: 'Let {general} choose', coin: { win: 12, lose: -4 }, preview: '"He has faced cavalry. He has not faced this."' },
        { label: 'A kind refusal', ties: { s: -4 }, preview: '"He is married to the army. Say it nicely."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Optimates', title: 'Not a Roman Match', body: 'The {ruler} of {subject} offers {general} his daughter. She is clever, and rich, and she is not Roman, which some families have pointed out twice. {general} has pointed out nothing. He has asked when she arrives.' },
    } },

  // 8 — a battle won with its army at your side.
  { id: 'subject_flank', subject: 'flank', weight: 0, tone: 'good', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'They Held the Flank', short: 'They held the flank',
      body: 'The line bent at {town}, and it was the men of {subject} who straightened it. Your captains know it. So do theirs.',
      choices: [
        { label: 'Share the spoils', tone: 'good', cost: 70, ties: { s: 10 }, preview: '"Let them choose first. Once."' },
        { label: 'Praise their {ruler} before the army', tone: 'good', ties: { s: 6 }, court: { n: -2 }, preview: '"Our own men cheered too. A little late."' },
        { label: 'Say nothing of it', tone: 'bad', ties: { s: -6 }, preview: '"They noticed. They rode home very quietly."' },
      ] },
    versions: {
      rome: { eyebrow: 'The legions', title: 'The Allies on the Wing', body: 'The centurions do not like to say it, so they say it quietly: at {town} the line bent, and the men of {subject} on the wing straightened it. The dispatch to the Senate is written. There is still room for one more sentence.' },
    } },

  // 9 — a city of yours that was theirs.
  { id: 'subject_old_town', subject: 'oldTown', weight: 0, tone: '', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'Their Old Town', short: 'Their old town',
      body: '{town} was theirs before it was yours. The old men of {subject} still call it by another name, and this year their {ruler} has asked for it back, politely, in front of everyone.',
      choices: [
        { label: 'Give it back', tone: 'good', cede: { loyalty: 25 }, preview: '"Leave the gates open and the stores full."' },
        { label: 'Let them keep its market', ties: { s: 5 }, shared: { turns: 10 }, preview: '"Half the stalls, and no soldiers."' },
        { label: '{town} is mine', tone: 'bad', ties: { s: -10 }, preview: '"He said he only wanted to hear it said."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'An Old Map', body: 'The {ruler} of {subject} brought a map to the Senate. It is old and badly drawn, and {town} is on it under another name, in the middle of his country. He does not say that Rome stole it. He asks when Rome means to finish borrowing it.' },
    } },

  // 10 — 10 to 15 turns after "Install a loyalist".
  { id: 'subject_chosen', subject: 'chosen', weight: 0, tone: 'bad', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'The Man You Chose', short: 'The man you chose',
      body: 'You put your own man on the seat at {home}. He has learned to enjoy it. The stores are empty, the horses are sold, and it is your name that the people of {subject} curse.',
      choices: [
        { label: 'Replace him', tone: 'good', cost: 60, ties: { s: 8 }, preview: '"The next one will know how the last one ended."' },
        { label: 'Let their elders choose', ties: { s: 14 }, tie: { id: 'elders', name: 'Their own choice', n: -1, turns: 10 }, preview: '"They chose a man who has never learned our language."' },
        { label: 'He stays', tone: 'bad', ties: { s: -10 }, preview: '"He is a thief. He is our thief."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'A Friend of the Roman People', body: 'The Senate gave {subject} a ruler who called himself a friend of the Roman people. The people of {home} now list what the friend has taken, and it is a long list, and it begins with the temple silver. They are very polite about who sent him.' },
    } },

  // 11 — an army that came home short.
  { id: 'subject_buried', subject: 'buried', weight: 0, tone: 'bad', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'They Buried Too Many', short: 'They buried too many',
      body: 'The army of {subject} came home to {home}, and it took much less time to count than when it left. There is no one to bring in the barley. They have not said a word against you, and that is what worries your envoy.',
      choices: [
        { label: 'Send men for the harvest', tone: 'good', troops: { n: -1, at: 'largest' }, ties: { s: 12 }, preview: '"They were farmers before we gave them spears."' },
        { label: 'Send silver to the widows', tone: 'good', cost: 80, ties: { s: 9 }, preview: '"By name. Ask for the names."' },
        { label: 'War is war', tone: 'bad', ties: { s: -7 }, preview: '"They nodded. They all nodded."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'The Allied Dead', body: 'Rome counts her dead and carves them in stone. Nobody had counted those of {subject} until their {ruler} sent the number. He added no comment. The barley at {home} is standing in the fields with nobody to cut it.' },
    } },

  // 12 — two subjects at 60 or more, a power to see it.
  { id: 'subject_table', subject: 'table', weight: 0, tone: 'good', neighbour: 'moment', art: { level: 3 },
    base: { eyebrow: 'Your subjects', title: 'A Full Table', short: 'A full table',
      body: 'The rulers of {subject} and {subject2} both ate at your table this winter, and neither of them counted the guards at the door. The envoys of {neighbour} counted the guests.',
      choices: [
        { label: 'Let {neighbour} see it', tone: 'good', influence: 8, preview: '"Seat them by the window. With a good view."' },
        { label: 'Bind them closer', tone: 'good', cost: 50, ties: { all: 5 }, preview: '"A cup for each, and no two the same."' },
      ] },
    versions: {
      rome: { eyebrow: 'The Senate', title: 'Friends at the Games', body: 'The rulers of {subject} and {subject2} dined with the consuls while the crowd roared at the races below, and argued about the horses. The envoys of {neighbour} had the small table. They spent the evening looking sideways.' },
    } },
];
