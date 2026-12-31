// ── CAMPAIGN STARTS ──────────────────────────────────────────────────────────
// docs/features/Implemented/faction-starts.md. What each great power holds on turn 1 besides its towns and their
// garrisons. It is the same whoever plays it (II.starts.seed, campaign-starts.js), so the player's faction starts as its
// AI does. Rome's opening (opening.js) is a story told over this world; the Punic host and fleet it runs into are
// Carthage's, here.
// A free people can have one too: Sinope's ships.
// Powers that know each other of old are HISTORICAL_TIES (data-world.js §4b).
//
//   clients:  minor peoples already under it, at the ladder's first stage
//   host:     one army in the field, with a general: { id?, at, heavy, light, cav, arc, holds? }. An AI's host is scaled
//             by difficulty. holds: it keeps its post until its power is at war with a great power. special: so many of
//             its people's special units. general, age, level: a man of the time at its head
//   fleet:    ships at sea, with an admiral (an AI's): { id?, at (a sea zone), assault, missile }, scaled as a host
//   dock:     ships in port: { at, assault, missile }
//   (host, fleet and dock: one, or a list of them)
//   (five ships for every power that starts with any: every ship is a unit of its own in battle, naval-v3.md)
//   treasury: Au on top of the common start (the player's 600, the power's G.aiGold)
const CAMPAIGN_STARTS = {
  rome:       { dock: { at: 'roma_cap', assault: 3, missile: 2 } },
  // Western Sicily's garrison, and the fleet that holds the Strait; Gadir, the Phoenician city beyond the Pillars.
  carthage:   { clients: ['polis_gadir'],
                host:  { id: 'army_punic_sicily', at: 'panormus', heavy: 6, light: 2, cav: 2, arc: 1, holds: true },
                fleet: { id: 'army_punic_fleet', at: 'sea_sicily', assault: 3, missile: 2 } },
  egypt:      { dock: { at: 'alexandria', assault: 3, missile: 2 } },
  // Cyrene: Magas married Antiochus's daughter Apama (c. 275), and sided with Syria (Egypt's story, politics-magas.js).
  seleucid:   { clients: ['kingdom_cyrene'] },
  // The Founder's hill kingdom behind Amisus (docs/features/start-dates-pontus.md); no ships until it has a harbour.
  pontic:     { host: { at: 'amisus', heavy: 2, light: 1, cav: 2 } },
  polis_sinope: { dock: { at: 'sinope', assault: 3, missile: 2 } },
  // Antigonus's host at Corinth.
  macedon:    { host: { at: 'corinthus', heavy: 3, cav: 1 }, dock: { at: 'corinthus', assault: 3, missile: 2 } },
  // Strabo: the Arverni once ruled as far as Narbo and the Pyrenees.
  gaul:       { clients: ['tribe_volcae'], host: { at: 'gergovia', heavy: 3, cav: 1 } },
  // The Parni came off the steppe on horseback.
  parthia:    { host: { at: 'nisa', heavy: 1, cav: 2, arc: 2 } },
  bithynia:   { host: { at: 'nicomedia', heavy: 3, light: 1, arc: 1 } },
  armenia:    { host: { at: 'artaxata', heavy: 2, cav: 3 } },
  // Philetaerus kept Lysimachus's treasure at Pergamon; the dynasty was bought with it.
  attalid:    { host: { at: 'pergamon', heavy: 2, arc: 1 }, treasury: 400 },
  galatia:    { host: { at: 'ancyra', heavy: 4, light: 2 } },
  // Pyrrhus's veterans, home from Argos; the Taulantii, whose king Glaukias raised him.
  epirus:     { clients: ['tribe_taulantii'], host: { at: 'nicopolis', heavy: 4, light: 1, cav: 1 } },
  cappadocia: { host: { at: 'mazaca', heavy: 2, cav: 3 } },
};

// Wars already being fought in 272 BCE: [a, b, its name], a its opener. With the player in it, the other side opened it.
const CAMPAIGN_START_WARS = [
  ['egypt', 'seleucid', 'The First Syrian War'],
];

// The ports with a Harbor at the start, whoever holds them, so warships can be had from turn one (province.js
// initBuildings). The great naval cities start at level 2, for tier-2 hulls.
const START_HARBOURS = {
  carthago: 2, alexandria: 2, syracusae: 2,
  roma_cap: 1, carthago_nova: 1, massilia: 1, tarentum: 1, panormus: 1, caralis: 1,
  byzantium: 1, athenae: 1, corinthus: 1, thessalonika: 1, tingis: 1,
  utica: 1, leptis: 1, cyrene: 1, knossos: 1, ephesus: 1, sinope: 1,
};

// What else stands in a town at the start, whoever holds it, over the capitals' own Barracks and Market (province.js
// initBuildings): town → { building: level }. None in 272.
const START_BUILDINGS = {};

// Towns whose holder on turn 1 is not of their people and rules them from outside: town → how far assimilated it opens
// (0–100). It resists as its people would (TOWN_PEOPLES, or whom it rises to). None in 272: Egypt's three towns of Egyptians
// count as its own (docs/features/egyptian-culture.md).
const START_FOREIGN = {};

// The dates a campaign can open at (start-dates.js). 272's world is these tables; another date's record says what differs
// (218: data-starts-218.js). era: how the faction screen shows it (front-door.js): its name, in two lines, a painting of the
// time (img/events/<file>.webp and how far in from its left the piece shown begins) and what its ? tells.
const START_DATES = {
  272: {
    year: CALENDAR_START_BCE,
    era: { lines: ['The First', 'Punic War'], art: ['punic_war', 345],
      about: 'Rome has broken Pyrrhus and holds Italy to its southern tip. Across the strait lies Sicily, half of it Carthage’s. The two cities still call each other friends, but a quarrel over Messana will soon end that. In Greece Pyrrhus has just been killed at Argos, and in the east Ptolemy and Antiochus fight over Syria.' },
  },
};

window.CAMPAIGN_STARTS = CAMPAIGN_STARTS;
window.CAMPAIGN_START_WARS = CAMPAIGN_START_WARS;
window.START_HARBOURS = START_HARBOURS;
window.START_FOREIGN = START_FOREIGN;
window.START_BUILDINGS = START_BUILDINGS;
window.START_DATES = START_DATES;
