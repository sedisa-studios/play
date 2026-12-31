// ── 12. THE FACTIONS' FACE, AND STARTING A CAMPAIGN ───────────────────────────
// What the front door (front-door.js) and the panels show of each faction — its banner art,
// medallion and lore — and the steps a new campaign starts with (startCampaign). Also the
// welcome Notice and the campaign's hotkeys.

/* ── Faction roster tabs ───────────────────────────────────────────────────
   Was 7 × 16 lines of hand-written markup duplicated byte-identically in
   index.html and mobile.html. Now one table + one builder, so an eighth
   faction is a row here instead of two copy-pastes.

   Name colour, selected border and glow are NOT here — they come from the
   --ftab-accent / --ftab-border / --ftab-glow custom properties on each
   #ftab-<id> rule in css/faction-select.css. Order below is display order. */
const FACTION_TABS = [
  { id:'rome',     name:'ROME',     sub:'The Roman Republic' },
  { id:'carthage', name:'CARTHAGE', sub:'Phoenician Empire' },
  { id:'gaul',     name:'ARVERNI',  sub:'Arverni Tribe' },
  { id:'egypt',    name:'EGYPT',    sub:'Ptolemaic Kingdom' },
  { id:'macedon',  name:'MACEDON',  sub:'Hellenistic Kingdom' },
  { id:'parthia',  name:'PARTHIA',  sub:'Eastern Empire' },
  { id:'pontic',   name:'PONTUS',   sub:'Kingdom of Pontus' },
];

const FACTION_LORE = {
  rome: {
    title:    'The Roman Republic',
    color:    '#ff9977',
    era:      '509 – 272 BCE',
    playstyleColor: '#c8a060',
    history:  'Founded on seven hills above the Tiber, Rome has just emerged from the long struggle for Italy. The Samnite wars are over, Pyrrhus has sailed away, and Tarentum has surrendered. The Republic is now the leading power in central and southern Italy, but the northern Adriatic frontier is unsettled and the Mediterranean still belongs to older powers. Carthage, Syracuse, Macedon, and the Hellenistic kingdoms command the wider world.',
    text: "Rome has won the wars for Italy, but victory still needs settlement. Bind the allied cities, secure the new Greek south, force the Senone frontier into line, and only then decide when to challenge the powers beyond: Carthage in the west, Syracuse in Sicily, and the Hellenistic kingdoms across the water.",
    combatIdentity: "Faction Bonus: your legions hold the line long after lesser armies would break. They don't fight with fury. They fight with certainty. Where others rout, Rome bleeds. And keeps going.",
  },
  carthage: {
    title:    'The Carthaginian Empire',
    color:    '#88aaff',
    era:      '814 – 272 BCE',
    playstyleColor: '#88aacc',
    history:  "Phoenician traders who sailed beyond the Pillars of Hercules built Carthage into the greatest commercial power of the western Mediterranean. In 272 BCE its harbours, silver routes, African hinterland, Sardinian bases, and western Sicilian footholds still matter enormously. Rome is rising, but Carthage is no fallen rival yet.",
    text: "Carthage commands the richest treasury in the western Mediterranean. Your income outpaces Rome from turn one, but Sicily is no simple possession: Syracuse holds the east while your Punic foothold watches the west. Invest in mercenaries, markets, and sea power.",
	combatIdentity: "Faction Bonus: Gold buys more than walls and ships. Your mercenary bands hit harder than conscripts and hold no grudges. Beware: loyalty purchased can always be outbid by a richer patron.",

  },
  gaul: {
    title:    'The Arverni',
    color:    '#77ee66',
    era:      '272 – 52 BCE',
    playstyleColor: '#66cc44',
    history:  "By 272 BCE the Arverni are the strongest tribe of central Gaul, with Gergovia as their hill-fort capital and Lugudunon as their river hub. Mandubii, Bituriges, Veneti, and Volcae hold neighbouring oppida; Belgic Nervii and Atrebates guard the north; Massilia keeps its Greek coast. No one rules all Gaul — yet.",
    text: "The Arverni begin with strength but little unity beyond their own plateau. Hold Gergovia and Lugudunon, decide whether to subdue the Mandubii at Alesia or win them as allies, and pull the Belgic peoples and southern Volcae into your orbit before Rome turns north.",
	combatIdentity: "Faction Bonus: Your warriors crash into the enemy line like a wave, dealing more damage and taking more in return. The Arverni win through momentum. Let the charge die, and you lose everything.",

  },
  egypt: {
    title:    'The Ptolemaic Kingdom',
    color:    '#ffdd66',
    era:      '305 – 30 BCE',
    playstyleColor: '#ddaa44',
    history:  "When Alexander the Great died in 323 BCE, his generals divided the world. Ptolemy took Egypt — the prize above all prizes. The Nile delta was the breadbasket of the ancient world, Alexandria its intellectual capital, and the Ptolemaic navy its trade enforcer from the Aegean to the Red Sea. For 275 years the dynasty held through war, intrigue, and palace murder, ending only when Cleopatra and Antony faced Augustus at Actium in 31 BCE.",
    text: "The wealthiest faction in the ancient world. Egypt holds three provinces generating income that dwarfs your rivals. Your conservative doctrine rewards patience — build markets, upgrade forts, let others exhaust themselves. When you strike, strike decisively.",
	combatIdentity: "Faction Bonus: Egypt does not break easily when defending its own soil. Your soldiers hold with quiet tenacity, bleeding the attacker dry while the Nile fills your treasury for the next campaign.",

  },
  macedon: {
    title:    'The Macedonian Kingdom',
    color:    '#ee88ee',
    era:      '808 – 168 BCE',
    playstyleColor: '#cc66cc',
    history:  "Philip II forged the professional army that conquered Greece. His son Alexander took it east and never stopped — but in 272 BCE the Antigonid dynasty under Gonatas holds a tighter, harder kingdom: Pella, Thessalonica, and the Corinth garrison. Greece remains a chessboard of independent poleis, Thrace is contested, and Epirus mourns Pyrrhus. The phalanx still wins battles — holding the Balkans together is the harder task.",
    text: "In 272 BCE you hold Macedonia and the keys to Greece — not Greece itself. The Corinth garrison, the phalanx, and Companion cavalry are your tools. Subdue Athens and Sparta, break Epirus after Pyrrhus, and seize Thrace before Rome or the Galatians outflank you.",
    combatIdentity: "Faction Bonus: infantry pins the enemy, cavalry destroys it. When your Companions ride alongside a solid phalanx, their charge is decisive. Alexander taught the world this lesson. Once.",
  },
  parthia: {
    title:    'The Parthian Empire',
    color:    '#66eedd',
    era:      '247 BCE – 224 CE',
    playstyleColor: '#44ccbb',
    history:  "Rising from the eastern steppes, the Arsacid dynasty expelled the Seleucids from Persia and built an empire stretching from the Euphrates to Bactria. Where Rome fought in lines, Parthia fought in movement — cataphract lancers in armour that stopped iron, horse archers who turned flight into a tactic. At Carrhae in 53 BCE, Parthian cavalry destroyed seven Roman legions under Crassus. It remains one of Rome's most catastrophic defeats, and Parthia's greatest hour.",
    text: "Three provinces and an overwhelming cavalry advantage. Your heavy horsemen shatter infantry lines before they can engage. Rome will eventually march east. You control the terrain, the timing, and the distance. Use all three.",
    combatIdentity: "Faction Bonus: your armoured horsemen are lethal on any ground. Plains, hills, dust — terrain changes nothing for the Cataphract. At Carrhae, seven Roman legions learned this lesson. They did not get a second.",
  },
  pontic: {
    title:    'The Kingdom of Pontus',
    color:    '#55bbee',
    era:      '281 – 63 BCE',
    playstyleColor: '#3399bb',
    history:  "Mithridates the Founder came to these hills with six horsemen and made himself a king. In 272 BCE he holds the valleys behind the southern shore of the Black Sea, with Amisus as his port. Sinope, the great city of that shore, is free. Across the water lie the grain of the Bosporan kings and the gold of Colchis. His heirs would win all of it, and under Mithridates VI become Rome’s most dangerous enemy in the East. For now it is one town and an ambition.",
    text: "One town, a small army and the whole Black Sea to win. Take Sinope for its harbour, then choose: north over the water to the grain of the Crimea, or west to the straits. Keep an eye on the Galatians at Ancyra.",
    combatIdentity: "Faction Bonus: Pontus fights Greek and Persian at once — bronze-shielded infantry holds the line while the lords’ horsemen sweep the flanks. Build the kingdom its first kings could only dream of.",
  },

  // ── Eastern & Anatolian powers (2026-08) ───────────────────────────────────
  // Lore for the AI great powers that previously showed an empty Factions tab.
  // Each is written to the 272 BCE start date and references the cities, province
  // traits and neighbours the player actually sees on the map.
  epirus: {
    title:    'The Kingdom of Epirus',
    color:    '#58a8e8',
    era:      '330 – 272 BCE',
    playstyleColor: '#7ab8d8',
    history:  "The Molossian kings of the Aeacid house welded the tribes of the north-western mountains into a single kingdom and claimed descent from Achilles. Under Pyrrhus, Epirus reached further than any western Greek power before it — Italy, Sicily, Macedon, the Peloponnese — and won victories so expensive they gave his name to the word. In 272 BCE Pyrrhus lies dead in the streets of Argos, killed during a street fight he had no need to start, and his son Alexander II inherits a famous army, an exhausted treasury, and a court full of men who remember being a great power.",
    text: "Epirus is a great power that has just stopped being one. The army that beat Roman consuls still exists; the king who made it work does not. Hold the western passes, rebuild from Dodona and the coast, and commit to a single direction — Illyria, Macedon, or back across to Italy — before Macedon concludes that Epirus is finished.",
    combatIdentity: "Faction Bonus: Pyrrhic Legacy — your soldiers were drilled by the finest tactician of the age and they know it. Epirus can beat almost anything the west puts in front of it. The question is always what is left of the kingdom afterwards.",
  },
  bithynia: {
    title:    'The Kingdom of Bithynia',
    color:    '#44ddcc',
    era:      '297 – 272 BCE',
    playstyleColor: '#66c8bc',
    history:  "The Bithynian dynasts kept their hill country when Persia could not take it and Alexander did not try, and in 297 BCE Zipoetes simply declared himself king of what he already held. His son Nicomedes I inherited a small realm wedged between far larger neighbours and, in 278 BCE, solved the problem in the boldest way available: he ferried a Gallic horde across the straits and pointed it at his rivals. By 272 BCE the plan has both worked and got away from him — Bithynia is secure, and the Galatians are loose in Anatolia for good.",
    text: "Bithynia is small, rich and surrounded — survivable only while the larger kingdoms are busy with one another. Bank the straits income, keep both cities garrisoned, and let Pontus, the Seleucids and Macedon wear each other down. Expansion is possible, but every province you take is another border to hold with a very small army.",
    combatIdentity: "Faction Bonus: Bosporus Gate — the crossing pays for itself every single turn. Bithynia does not need to win the great wars of Asia. It needs to still be there when they end.",
  },
  attalid: {
    title:    'The Kingdom of Pergamon',
    color:    '#a84058',
    era:      '282 – 272 BCE',
    playstyleColor: '#c07888',
    history:  "Philetaerus was left to guard Lysimachus's war chest — nine thousand talents of silver — in the mountain fortress of Pergamon. When Lysimachus fell at Corupedium, the treasurer kept both the citadel and the money, offered a carefully worded loyalty to Seleucus, and quietly became a prince. In 272 BCE Pergamon is a single city with the revenue of a kingdom: no great army, no broad territory, but walls on a steep rock and enough silver to hire whatever it lacks.",
    text: "Pergamon has one city and cannot afford to lose it. Your advantage is liquid rather than territorial, so spend it: buy troops instead of slowly raising them, fortify the citadel early, and move on the Aegean coast only when the Seleucids are committed elsewhere. Gold is a weapon here — but there is no second city to fall back on.",
    combatIdentity: "Faction Bonus: Pergamene Splendour — a treasury that runs well ahead of your borders. Whatever Pergamon lacks in men it can usually purchase, and its citadel makes an attacker pay for every attempt on it.",
  },
  galatia: {
    title:    'The Galatian Tetrarchies',
    color:    '#3a7840',
    era:      '278 – 272 BCE',
    playstyleColor: '#7aa070',
    history:  "Three Celtic peoples — the Tolistobogii, Tectosages and Trocmii — crossed out of Thrace into Asia in 278 BCE at a Bithynian king's invitation, and then declined to leave. For several years they went where they pleased, burning temples and taxing cities that had never paid tribute to anyone but a king, until Antiochus I met them with elephants and checked them. By 272 BCE they have settled the high plateau around Ancyra under their tetrarchs — feared as raiders, and hired as mercenaries by the very kings who fear them.",
    text: "Galatia lives by movement and by other people's money. Your infantry wins the first clash and loses the long one, so strike outward at the wealthy Anatolian cities rather than sitting on the plateau waiting. Pergamon, Cappadocia and Bithynia are all richer than you and none can spare a full army — take what you can hold, and sell your swords for the rest.",
    combatIdentity: "Faction Bonus: Celtic Fury — your warbands break lines that ought not to break. The charge is everything: win the opening clash and the battle usually follows it, but a charge that stalls leaves Galatians badly exposed.",
  },
  cappadocia: {
    title:    'The Kingdom of Cappadocia',
    color:    '#c89858',
    era:      '331 – 272 BCE',
    playstyleColor: '#d0b078',
    history:  "Cappadocia was the satrapy that never quite submitted. The Ariarathid house held the high country under Persian kings, refused Macedonian governors, lost a king to Perdiccas and had the throne back within a generation. In 272 BCE it is a kingdom of pasture, horses and stone strongholds rather than cities — the place where the roads from Syria, Armenia and the Black Sea all cross, and where the nobility is far more loyal to its own valleys than to any Successor court.",
    text: "Cappadocia is a highland kingdom with one strong seat and a great deal of open country around it. Defend Mazaca, use cavalry to punish anything crossing the plateau, and treat the passes as your real border rather than the line drawn on the map. The Seleucids to the south are the only neighbour who can end you outright: stay useful to them, or stay behind your walls.",
    combatIdentity: "Faction Bonus: Plateau Crown — horse country and hard stone. Cappadocian cavalry is at home on ground where a phalanx is not, and its strongholds are built to outlast a siege rather than win a battle.",
  },
  seleucid: {
    title:    'The Seleucid Empire',
    color:    '#a888ff',
    era:      '312 – 272 BCE',
    playstyleColor: '#b8a0e8',
    history:  "Seleucus took Babylon in 312 BCE and spent the rest of his life turning Alexander's eastern conquests into an actual state — founding cities, trading the Indian frontier for five hundred war elephants, and outliving every rival until Ptolemy Ceraunus had him murdered. His son Antiochus I now rules from the Aegean to the Iranian plateau, the largest realm in the world, and is at this moment fighting Ptolemaic Egypt for the Syrian coast. The empire's difficulty has never been enemies. It is distance: every satrapy is a week's march from the next crisis.",
    text: "You begin with more of everything and cannot use most of it at once. The Seleucid weakness is reach: nine cities across four provinces, every border live at the same time. Choose one front — Egypt in the south, Anatolia in the west, or the eastern satrapies — and finish it before opening another. An empire this size is rarely conquered. It comes apart.",
    combatIdentity: "Faction Bonus: Successor Host — Macedonian drill, eastern horse and royal cities in one machine. No single army on the map matches a Seleucid field force. The danger is that you can seldom bring all of it to the same place.",
  },
  armenia: {
    title:    'The Kingdom of Armenia',
    color:    '#b8d868',
    era:      '570 – 272 BCE',
    playstyleColor: '#c0d090',
    history:  "The Orontid house has ruled the Armenian highlands since it succeeded Urartu, outlasting Assyrian, Median, Persian and Macedonian overlords by the straightforward method of being difficult to reach. In 272 BCE Armenia is a Seleucid vassal in name — its satraps mint their own coin, keep their own nobles, and send tribute when it seems wise to do so. The mountains do most of the governing the crown cannot.",
    text: "Armenia's real strength is that invading it costs more than it returns. Build cavalry, hold the fortified seats, and let the mountains bleed anyone who comes up the valleys. Seleucid overlordship is nominal and can be shrugged off when the empire is distracted — but choose that moment carefully, because a Seleucid army that arrives with intent is larger than anything you can field.",
    combatIdentity: "Faction Bonus: Highland Crown — nobles who fight from horseback on ground of their own choosing. Armenia is not an empire and does not need to be. It is difficult to dislodge and expensive to ignore.",
  },
};

let chosenFaction = null;

/** Difficulty picked on the faction stage (front-door.js), locked into G.difficulty by startCampaign. */
let chosenDifficulty = 'normal';

/* The AI's half of each level, in words — it is a dozen separate dials, not one number (the
   player's two dials are read live from DIFFICULTY_CONSTANTS, data-game.js §23, by the sheet). */
const _DIFFICULTY_AI_NOTE = {
  easy:   'the AI is poorer, calmer, fields fewer armies and answers you slower in battle',
  normal: 'the AI runs at its designed strength',
  hard:   'the AI is richer, bolder, builds cheaper, fields more armies and answers you faster in battle',
};

/** Keep `chosenFaction` in sync after loadGame. */
function syncChosenFactionFromSave(fid) {
  chosenFaction = fid || 'rome';
}
window.syncChosenFactionFromSave = syncChosenFactionFromSave;

/** Factions the player may start a campaign as: every faction on the faction stage
 *  (opened 2026-10-23, after the faction identity and flavour work). */
const PLAYABLE_START_FACTIONS = FACTION_TABS.map(f => f.id);

function isPlayableStartFaction(factionId) {
  return PLAYABLE_START_FACTIONS.indexOf(factionId) >= 0;
}

// The chosen faction is the player's owner key (utils.js playerKey): its regions,
// armies and subjects are keyed by it. It leaves the AI's books (G.aiGold, G.aiRel,
// diplomacy and AI-strategy records); every other power, AI Rome included, keeps its
// seat. Shared with the campaign sandbox. docs/features/Implemented/faction-identity.md
function seatPlayerFaction(pf) {
  G.playerCampaignFaction = pf;
  if (G.aiGold) delete G.aiGold[pf];
  if (G.aiRel) delete G.aiRel[pf];
  if (G.aiPacts) delete G.aiPacts[pf];
  if (G.diplomacy && G.diplomacy.factions) delete G.diplomacy.factions[pf];
  if (G.aiStrategy && G.aiStrategy.factions) delete G.aiStrategy.factions[pf];
}

// A new campaign as `fid` at `difficulty`: the player seated, the world set going. The front door
// (front-door.js) runs this under its dissolve, then falls into the capital; the welcome and the
// Senate's sitting wait for it (setEventsDeferred). opts.tutorial: Tutorial mode (II.starts.seed).
function startCampaign(fid, difficulty, opts) {
  if (!isPlayableStartFaction(fid)) return false;
  chosenFaction = fid;
  chosenDifficulty = difficulty || 'normal';
  if (II.chronicle) II.chronicle.clear();
  seatPlayerFaction(fid);
  // Difficulty is locked at campaign start. Bake the chosen level onto
  // AI_BALANCE before the AI first runs (Normal is a no-op).
  G.difficulty = chosenDifficulty;
  if (typeof applyDifficulty === 'function') applyDifficulty(G.difficulty);
  // The battle mode (battle-mode.js: Simple or Advanced), picked beside it; the menu can change it later.
  if (II.battleMode) actions.setBattleMode(opts && opts.battleMode);

  // Fog of war — a fresh campaign starts with only the homeland charted
  // (player-owned regions + 1 adj ring).
  if (II.fog && typeof II.fog.seedCampaignStart === 'function') II.fog.seedCampaignStart();

  // Seed per-region romanization (capital = 100, native = 100, foreign = 0).
  // Runs after seatPlayerFaction so the player faction is known.
  if (typeof initRomanizationDefaults === 'function') initRomanizationDefaults();

  // Seed the diplomacy state machine + AI strategy for a fresh campaign.
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  if (typeof ensureAiStrategyState === 'function') ensureAiStrategyState();
  // A NEW campaign starts every faction UNMET (contact:false / neutral) but those known of old. v0 saves
  // keep contact:true via the ensureDiplomacyState migration (loadGame never calls this).
  if (typeof diploInitNewCampaign === 'function') diploInitNewCampaign();
  // punic-opening: Rome's story (its state only; what it plays on is the start below).
  if (typeof openingSeedCampaign === 'function') openingSeedCampaign();

  // Map overlay is UI state (not saved) — every fresh campaign opens Political.
  if (II.mapModes) II.mapModes.reset();
  initBuildings(); // map province towns → starting buildings
  // Every power's start: clients, hosts, ships, treasury, the wars already fought (campaign-starts.js).
  II.starts.seed(opts);
  resizeMap();
  refresh();
  return true;
}

// ── §12.3 WELCOME POPUP ───────────────────────────────────────────────────

// A Notice on the dialog shell (II.dialog, dialogs.css), over the turn's own pop-ups
// (.ii-modal--top): the faction's medallion beside the faction's line, in its colour, then a
// letter from its own people on the day you take power, who wrote it, the goal and the
// faction's own button (data-flavour.js `welcome`); it rises in and sinks away (.ii-modal--rise).
function showWelcomePopup() {
  const faction  = II.utils.playerKey();
  const lore     = FACTION_LORE[faction] || {};
  const welcome  = II.flavour.of(faction).welcome;

  const $ = id => document.getElementById(id);
  const modal    = $('welcome-modal');
  if (!modal || !II.dialog) return;
  if (II.tutorial && II.tutorial.reset) II.tutorial.reset();   // a new campaign, not Tutorial mode: no tour (tutorial.js)

  $('welcome-to').textContent = welcome.to;
  $('welcome-faction-title').textContent = welcome.title;
  $('welcome-letter').textContent = welcome.letter;
  $('welcome-from').textContent = welcome.from;
  $('welcome-letter').hidden = !welcome.letter;
  $('welcome-from').hidden = !welcome.from;
  $('welcome-goal').textContent = 'Rule ' + WIN_REGIONS + ' of ' + Object.keys(PROVINCE_GROUPS).length + ' provinces';
  $('welcome-close-btn').textContent = welcome.go;
  const emblemEl = $('welcome-emblem');
  if (emblemEl) { emblemEl.innerHTML = II.heraldry.medal(faction); emblemEl.hidden = !emblemEl.innerHTML; }
  II.dialog.accent(modal.querySelector('.ii-modal__card'), lore.color || null);

  if (II.audio && II.audio.music) II.audio.music.playCampaign();

  // OVERLAY, not EVENT: a turn-one sitting (EVENT) opens under it, and Esc must close
  // what is on top first.
  II.dialog.open(modal, { label: 'Welcome', priority: II.nav ? II.nav.NAV_PRI.OVERLAY : undefined });
}

function closeWelcomePopup() {
  if (II.dialog) II.dialog.close('welcome-modal');
}

// ── THE KEYS' WAYS ROUND: Tab from city to city, N from army to army ─────────

let _tabAt = null;   // the city Tab last went to: where it goes on from once another thing is chosen
/** The next city that can build (or the one before) from the one open, in the city list's order — with none, the next of
 *  all your cities: its dock opens, the map on it. */
function goToNextCity(delta = 1) {
  const order = II.province.cityOrder(), n = order.length;
  if (!n) return;
  const can = II.alerts.citiesToBuild(), among = can.length ? can : order;
  let i = order.findIndex(r => r.id === (G.selected || _tabAt));
  if (i < 0) i = delta > 0 ? -1 : n;
  do { i = (i + delta + n) % n; } while (!among.includes(order[i]));
  _tabAt = order[i].id;
  II.alerts.openCity(order[i]);
  II.topbar.hint(order[i].name + (can.length ? ' · ' + can.length + (can.length > 1 ? ' cities' : ' city') + ' can build' : ' · no city can build now'));
}

function cyclePlayerArmies(delta) {
  const armies = Object.values(G.armies).filter(a => a.faction === II.utils.playerKey());
  if (!armies.length) return;
  const idx = armies.findIndex(a => a.id === G.selectedArmy);
  const next = armies[(idx + delta + armies.length) % armies.length];
  G.selectedArmy = next.id;
  G.selected = next.locationId;
  if (typeof showArmyBar === 'function') showArmyBar(next.id);
  updateSidebar();
  drawMap();
}

// ── KEYBOARD SHORTCUTS ────────────────────────────────────────────────────────
// Tab / Shift+Tab   = Next / previous city that can build (none: of all your cities)
// G                 = Centre map on selection
// N / Shift+N       = Next / prev player army (wraps)
// W A S D           = Pan the map  |  Q / E = turn the view (the 3D map; nothing in 2D)
// L                 = Toggle Chronicle log
// O                 = Toggle Strategy modal
// Enter             = End turn (the user, 2026-12-02: Enter, not E)  |  H / ? = the Main Menu's Shortcuts
// Esc               → II.nav.closeTopmost() in nav-input.js
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (G.phase === 'battle') return;

  if (e.key === 'h' || e.key === 'H' || e.key === '?') {
    // The Main Menu's Shortcuts (main-menu.js): H opens them, H again closes them.
    if (II.mainMenu) II.mainMenu.toggleKeys();
    return;
  }
  // The menu pauses the game: no key reaches the map under it (Esc and M are their own).
  if (II.mainMenu && II.mainMenu.isOpen()) return;
  if (e.key === 'Escape') { return; } // handled by II.nav in nav-input.js
  if (e.key === 'Tab') {
    e.preventDefault();
    // (only with the map in front: not under a panel, a dialog, an event's card or the replay)
    const covered = II.nav.layerStack().some(id => !/^(city|cab|map|debug):/.test(id)) || document.getElementById('btn-endturn').disabled || II.aiReplay.active();
    if (!covered) goToNextCity(e.shiftKey ? -1 : 1);
    return;
  }
  if (e.key === 'Enter') {
    // not a held key's repeats, not Enter working a focused control (a button, a link, an event's choice), not
    // before the campaign is up (the front door's Enter skips its moments)
    if (e.repeat || (e.target.closest && e.target.closest('button, a, select, summary, [role="button"], [tabindex]'))) return;
    if (II.frontDoor && II.frontDoor.stage && II.frontDoor.stage() !== 'game') return;
    const btn = document.getElementById('btn-endturn');
    if (btn && !btn.disabled) btn.click();
    return;
  }
  if (e.key === 'g' || e.key === 'G') {
    const a = G.armies[G.selectedArmy], r = R(G.selected || (a && a.locationId));   // (a chosen army may leave no region selected)
    if (r) {
      II.map.centreOn(r);
      drawMap();
    }
    return;
  }
  if (e.key === 'n' || e.key === 'N') { cyclePlayerArmies(e.shiftKey ? -1 : 1); return; }
  if (e.key >= '1' && e.key <= '4') {
    const n = parseInt(e.key);
    if (II.nav && II.nav.layerStack().includes('strategy:modal')) {
      const stratTabs = ['overview', 'army'];
      if (typeof setFactionsModalTab === 'function') setFactionsModalTab(stratTabs[n - 1]);
      return;
    }
    return;
  }
  if (e.key === 'w' || e.key === 'a' || e.key === 's' || e.key === 'd' ||
      e.key === 'W' || e.key === 'A' || e.key === 'S' || e.key === 'D') {
    e.preventDefault();
    II.map.holdPanKey(e.key.toLowerCase());
    return;
  }
  // the 3D map's camera turns (map3d-view.js); the 2D map has no turn, and ignores them
  if (e.key === 'q' || e.key === 'e' || e.key === 'Q' || e.key === 'E') {
    II.map.holdPanKey(e.key.toLowerCase());
    return;
  }
  if (e.key === 'l' || e.key === 'L') {
    const btn = document.getElementById('btn-ui-chronicle');
    if (btn) btn.click();
    return;
  }
  if (e.key === 'o' || e.key === 'O') {
    const stratOpen = II.nav && II.nav.layerStack().includes('strategy:modal');
    if (stratOpen && typeof closeFactionsModal === 'function') {
      closeFactionsModal();
    } else if (typeof openFactionsModal === 'function') {
      openFactionsModal();
    }
    return;
  }
});
// A pan key let go anywhere — or the window left — stops the pan, whatever has opened since it was pressed.
// (The battle sandbox has no campaign map.)
const _releasePanKey = k => { if (II.map && II.map.releasePanKey) II.map.releasePanKey(k); };
document.addEventListener('keyup', e => _releasePanKey(String(e.key || '').toLowerCase()));
window.addEventListener('blur', () => _releasePanKey());

// ── BATTLE MODE KEYBOARD SHORTCUTS ─────────────────────────────────────
// D = defensive, B = balanced, A = aggressive mentality
// 1 / 2 / 4 = line / testudo / wedge formation (the dock's three)
// R = retreat (twice to confirm), Space = toggle speed
document.addEventListener('keydown', e => {
  if (G.phase !== 'battle') return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  // (a storm has its own keys, siege-battle.js; the field's hidden buttons are not its)
  const area = document.getElementById('battlearea');
  if (area && area.classList.contains('battle-storm')) return;
  if (area && area.classList.contains('is-rts')) return;   // (an Advanced battle's: battle-rts-keys.js)
  const clickBtn = (id) => { const b = document.getElementById(id); if (b && !b.disabled) b.click(); };
  switch (e.key.toLowerCase()) {
    case 'd': clickBtn('bcmd-defensive'); break;
    case 'b': clickBtn('bcmd-balanced'); break;
    case 'a': clickBtn('bcmd-aggressive'); break;
    case '1': clickBtn('bcmd-standard'); break;
    case '2': clickBtn('bcmd-signature'); break;
    case '4': clickBtn('bcmd-wedge'); break;
    case 'r': clickBtn('bcmd-retreat'); break;
    case ' ': e.preventDefault(); clickBtn('bcmd-speed'); break;
  }
});


// ── THE DIVE'S WORDS ───────────────────────────────────────────────────────

// Each faction's line, written in the sky as the camera falls into its capital (front-door.js)
const CURTAIN_QUOTES = {
  rome:    '"Senatus Populusque Romanus"',
  carthage:'"By sea and silver, Carthage endures."',
  gaul:    '"The Arverni will be masters of all Gaul." — oral tradition',
  egypt:   '"I will not be triumphed over." — Cleopatra',
  macedon: '"Heaven cannot brook two suns." — Alexander the Great',
  parthia: '"The Parthian shot is never spent." — Old Proverb',
  pontic:  '"I have been a most faithful friend and a most dangerous enemy." — Mithridates VI',
};

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
/* Heraldry: every faction's medallion and every great power's banner, code-drawn pixel art baked by
   scripts/heraldry-art/bake.js (docs/features/Implemented/faction-heraldry.md). The bake fails unless every faction but
   'neutral' has a medallion and every power (not `independent`) a banner, so those are the rules here. The
   medallion is 32 art px, shown at 32 or 64 only (.ii-heraldry); the banner a 640 × 48 strip shown at 2× from the
   right, its left third under the head's dark. */
II.heraldry = Object.assign(II.heraldry || {}, {
  /** The faction's medallion as an <img>, or '' for one without. */
  medal(fid, cls) {
    if (!fid || fid === 'neutral' || !FACTION_DATA[fid]) return '';
    return '<img class="ii-heraldry' + (cls ? ' ' + cls : '') + '" src="img/heraldry/' + fid + '.png" alt="">';
  },
  /** The power's banner as an absolute URL, for a --art custom property (read in a stylesheet, a relative URL
   *  resolves against css/, not the page); null for a minor people. */
  banner(fid) {
    const fd = FACTION_DATA[fid];
    return fd && !fd.independent ? new URL('img/heraldry/banners/' + fid + '.png', document.baseURI).href : null;
  },
});

II.intro = Object.assign(II.intro || {}, {
  startCampaign:      startCampaign,
  seatPlayerFaction:  seatPlayerFaction,
  closeWelcomePopup:  closeWelcomePopup,
});
