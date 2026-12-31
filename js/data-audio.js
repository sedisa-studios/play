// ─────────────────────────────────────────────────────────────────────────────
// data-audio.js — the sound catalog (docs/features/audio-v2.md). Pure data, read by audio.js.
// Every sound the game asks for by id: a recipe in audio-synth.js, or a file in audio/. Long files —
// the music, the beds, the battle's cheer — stream from disk; short ones are decoded once and kept.
// ─────────────────────────────────────────────────────────────────────────────

// Music by mood: its tracks play in a shuffled order, never the same one twice running.
// loop: the one track, round again. rest: [least, most] seconds of quiet between two tracks — the
// map's own sound alone, so the music comes back rather than never stopping (user, 2026-11-13).
// fadeIn: seconds, where the track's own start should not be
// softened (default 1.1). A track is a path, or { src, gain } where gain brings it to the music's
// level, −15 LUFS: gain = 10^((−15 − its LUFS) / 20).
const AUDIO_MUSIC = {
  // ElevenLabs Music, 2026-11-05: −11.6 LUFS. It opens on a hit at 1 s, under the studio's card.
  title:    { tracks: [{ src: 'audio/music/title.mp3', gain: 0.68 }], loop: true, fadeIn: 0 },
  // ElevenLabs Music, the user's paid plan (2026-12-14), shared by every people. Each track's LUFS beside it.
  campaign: { tracks: [
    { src: 'audio/music/campaign-1.ogg', gain: 0.92 },   // Imperial Sands of Persia, −14.3
    { src: 'audio/music/campaign-2.ogg', gain: 0.91 },   // Eternal Nile, −14.2
    { src: 'audio/music/campaign-3.ogg', gain: 0.85 },   // Imperial Dominion, −13.6
    { src: 'audio/music/campaign-4.ogg', gain: 1.33 },   // Republic of Marble and Brass, −17.5
    { src: 'audio/music/campaign-5.ogg', gain: 1.45 },   // Empire in Balance, −18.2
    { src: 'audio/music/campaign-6.ogg', gain: 1.11 },   // Crown of Ash and Sea, −15.9
    { src: 'audio/music/campaign-7.ogg', gain: 0.97 },   // Throne of the Eastern Plateau, −14.7
    { src: 'audio/music/campaign-8.ogg', gain: 0.90 },   // Legacy of Macedon, −14.1
  ], rest: [30, 90] },
};

// Beds: long sounds under a scene, on the ambience bus unless bus says otherwise. src may name
// {part} (passed by the caller); {faction} (the player's key) and a fallback for a missing file
// still work, though no bed uses them today. gain is the bed's level; fadeIn / fadeOut in seconds; randomStart enters the loop
// anywhere; loop: false plays it once; restart begins it again when asked for while it plays.
//
// A battle: march (the columns on the road) → preBattle (the lines formed, waiting for the order)
// → march (the advance, the 2D battle's) → battle (from the moment the lines meet). The camp (the
// augury) has no sound of its own (the user, 2026-12-10: not needed).
//
// A cutscene's own files (AUDIO_SCENES) play whole, each from its moment, on the effects' bus at gain 1 — the level the
// user heard them at on the mock-up page (docs/mockups/cutscene-sounds/), where each was levelled against the rest —
// and stop with the card (cutscene.js).
const AUDIO_SCENE_BED = { gain: 1, bus: 'sfx', loop: false, restart: true, fadeIn: 0, fadeOut: 0.8 };
const AUDIO_BEDS = {
  // the columns on the road (battle-march.js), the 2D battle's advance and a siege's columns: the
  // user's ElevenLabs walk (marchWalk, below — the same men marching, the same battle)
  march:       { src: 'audio/beds/march-walk.ogg', gain: 0.5, fadeIn: 0.8, fadeOut: 1.2, xfade: 0.15 },
  campaign:    { src: 'audio/imperium-invictum-ambience-loop.ogg',   gain: 1.0, fadeIn: 1.1, fadeOut: 1.1, randomStart: true },
  preBattle:   { src: 'audio/ii-startbattleambience.ogg',            gain: 1.0, fadeIn: 1.1, fadeOut: 1.5 },
  battle:      { src: 'audio/imperium-invictum-battle-ambience.ogg', gain: 1.0, fadeIn: 0,   fadeOut: 2.0 },
  // the open sea under a sea battle, from the fleets waiting to its end (battle-naval.js): the user's two ElevenLabs
  // loops, {part} 1 or 2, one picked each battle (the user, 2026-12-14); −18 LUFS, played at about the lines' waiting
  // sound (gain 1.15 → −17; the sea battle's old Pixabay bed, raised, buried the rams: taken out, 2026-12-14)
  seaWaves:    { src: 'audio/beds/sea-waves-{part}.ogg',             gain: 1.15, fadeIn: 1.1, fadeOut: 2.0 },
  // men fighting on the decks while ships are grappled (AUDIO_SEA_BOARD): the user's ElevenLabs loop, −15 LUFS, played
  // near the land's fight (−10.8): −14 for one fight, −13.3 at most
  seaDeckFight: { src: 'audio/beds/sea-deck-fight.ogg',              gain: 1.25, fadeIn: 0.8, fadeOut: 2.0 },
  // the campaign map over the sea (AUDIO_MAP_SEA): the same two waves loops, one a campaign, near the land's own bed
  // (−28 LUFS), well under it: gain 0.1 → −38 (at 0.4 and 0.2 the user found them too present)
  mapSea:      { src: 'audio/beds/sea-waves-{part}.ogg',             gain: 0.1, fadeIn: 1.5, fadeOut: 1.5, randomStart: true },
  storm:       { src: 'audio/ii-rainandthunderambience.ogg',         gain: 0.9, fadeIn: 1.1, fadeOut: 2.0 },
  cheer:       { src: 'audio/imperium-invictum-armycheer.ogg',       gain: 0.9, fadeIn: 0,   fadeOut: 0.8, bus: 'sfx', loop: false, restart: true },
  // Made in code (synth, audio-synth.js): rendered once to a seamless loop of `bake` seconds (its seam
  // `loop`) at loudness `loud`, then streamed as the files are. The game's beds as played run −10 (the
  // battle) to −15 (rain and thunder) and −14 (the lines waiting); the wind sits under those (§10.10).
  wind:        { synth: 'wind', bake: 14, loop: 2, loud: -24, gain: 1, fadeIn: 2.0, fadeOut: 2.0 },
  // Houses burning in a storm, while any is alight (siege-battle.js). The user's pick, Pixabay's "Fire
  // Crackling Sound" (soundreality), its fades cut off and raised 12 dB to about −22, its crackle's
  // rare peaks limited at −1 dBFS.
  fire:        { src: 'audio/beds/fire.mp3', gain: 1, fadeIn: 1.5, fadeOut: 2.0 },
  // horses at the gallop near the camera in the 3D battle (AUDIO_FIELD_HORSE): the user's recording, four of its
  // 5.352 s repeats cut on the beat, mono, −14 LUFS; xfade: its own short crossfade, so the hooves never double; −18
  // as played (gain)
  gallop:      { src: 'audio/beds/gallop.ogg', gain: 0.6, fadeIn: 0, fadeOut: 1.0, xfade: 0.3 },
  // the foot marching and running in the 3D battle (AUDIO_FIELD_MARCH): the user's two ElevenLabs loops, each cut
  // where its steps line up again (walk 9.42 s, run 9.62 s), left and right evened, walk −20 / run −23 LUFS (its
  // peaks allow no more: its gain makes up the 3 dB); kept in the background (gain)
  marchWalk:   { src: 'audio/beds/march-walk.ogg', gain: 0.4, fadeIn: 0, fadeOut: 1.0, xfade: 0.15 },
  marchRun:    { src: 'audio/beds/march-run.ogg', gain: 0.57, fadeIn: 0, fadeOut: 1.0, xfade: 0.15 },
  // the cutscenes' own (AUDIO_SCENES): the user's ElevenLabs takes, 2026-12-14, cut and levelled on the mock-up page
  csWarDrums:       { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/war-drums.mp3' },
  csSword:          { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/war-sword-drawn.mp3' },
  csVassalMusic:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/vassal-music.mp3' },
  csVassalStandard: { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/vassal-standard.mp3' },
  csVassalCrowd:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/vassal-crowd.mp3' },
  csRisingMusic:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/rising-music.mp3' },
  csRisingRopes:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/rising-ropes.mp3' },
  csRisingBanner:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/rising-banner.mp3' },
  csRisingFire:     { ...AUDIO_SCENE_BED, src: 'audio/beds/fire.mp3' },   // the storms' fire, under the banner burning
  csRisingCrowd:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/rising-crowd.mp3' },
  csPeaceMusic:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/peace-music.mp3' },
  csPeaceGlow:      { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/peace-glow.mp3' },
  csPeaceKey:       { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/peace-key.mp3' },
  csAnnexMusic:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/annex-music.mp3' },
  csAnnexCountry:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/annex-country.mp3' },
  csAnnexStone:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/annex-stone.mp3' },
  csAnnexRoad:      { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/annex-road.mp3' },
  csSiegeMusic:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/siege-music.mp3' },
  csSiegeWorks:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/siege-works.mp3' },
  csSiegeWalla:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/siege-walla.mp3' },
  csDefeatMusic:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/defeat-music.mp3' },
  csDefeatFire:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/defeat-fire.mp3' },
  csDefeatPeople:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/defeat-people.mp3' },
  csDefeatStandard: { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/defeat-standard.mp3' },
  csFallMusic:      { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/fall-music.mp3' },
  csFallGate:       { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/fall-gate.mp3' },
  csFallRegalia:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/fall-regalia.mp3' },
  csWonMusic:       { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/won-music.mp3' },
  csWonCrowd:       { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/won-crowd.mp3' },
  csWonChariot:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/won-chariot.mp3' },
  csWonChains:      { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/won-chains.mp3' },
  csWonTrumpets:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/won-trumpets.mp3' },
  csCarthageMusic:  { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/carthage-music.mp3' },
  csCarthageHarbour: { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/carthage-harbour.mp3' },
  csCarthageOars:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/carthage-oars.mp3' },
  csCarthageBeacon: { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/carthage-beacon.mp3' },
  csCarthageHorns:  { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/carthage-horns.mp3' },
  csCarthageCheers: { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/carthage-cheers.mp3' },
  csGaulMusic:      { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/gaul-music.mp3' },
  csGaulGrove:      { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/gaul-grove.mp3' },
  csGaulCarnyx:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/gaul-carnyx.mp3' },
  csEgyptMusic:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/egypt-music.mp3' },
  csEgyptHall:      { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/egypt-hall.mp3' },
  csEgyptSistrums:  { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/egypt-sistrums.mp3' },
  csEgyptAcclaim:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/egypt-acclaim.mp3' },
  csEgyptNile:      { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/egypt-nile.mp3' },
  csMacedonMusic:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/macedon-music.mp3' },
  csMacedonWind:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/macedon-wind.mp3' },
  csMacedonHorse:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/macedon-horse.mp3' },
  csMacedonPikes:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/macedon-pikes.mp3' },
  csParthiaMusic:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/parthia-music.mp3' },
  csParthiaCourt:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/parthia-court.mp3' },
  csParthiaStandards: { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/parthia-standards.mp3' },
  csParthiaHorns:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/parthia-horns.mp3' },
  csParthiaLamps:   { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/parthia-lamps.mp3' },
  csParthiaBow:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/parthia-bow.mp3' },
  csPontusMusic:    { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/pontus-music.mp3' },
  csPontusWind:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/pontus-wind.mp3' },
  csPontusPyre:     { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/pontus-pyre.mp3' },
  csPontusOffering: { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/pontus-offering.mp3' },
  csPontusSettles:  { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/pontus-settles.mp3' },
  csPontusBeacons:  { ...AUDIO_SCENE_BED, src: 'audio/cutscenes/pontus-beacons.mp3' },
};

// The weather a battle is fought in on land, a field or a storm → the bed under it (II.audio.weather).
// Rain and storm take the sea's rain and thunder (only rain and thunder in it: user, 2026-11-14), with
// no wind on top; the sea plays its own (battle-naval.js).
const AUDIO_WEATHER = { blizzard: 'wind', sandstorm: 'wind', rain: 'storm', storm: 'storm' };

// Whose sound a people takes when it has none of its own (the council's summons, audio-synth.js
// SUMMONS): its culture's people's.
const AUDIO_KIN = {
  italic: 'rome', punic: 'carthage', celtic: 'gaul', greek: 'macedon', eastern: 'parthia',
  iberian: 'gaul', numidian: 'carthage', germanic: 'gaul', illyrian: 'macedon', dacian: 'gaul',
};

// The charge's horn by culture (FACTION_DATA's culture): these the Arverni's; any other the Roman.
const AUDIO_CHARGE = {
  celtic: 'orderChargeTribal', germanic: 'orderChargeTribal', iberian: 'orderChargeTribal', dacian: 'orderChargeTribal',
  illyrian: 'orderChargeTribal', numidian: 'orderChargeTribal', steppe: 'orderChargeTribal', caucasian: 'orderChargeTribal',
  egyptian: 'orderChargeTribal',
};

// Your orders answered (docs/features/Implemented/battle-voices.md): one of the four General Voices, by your people — its culture,
// Egypt its own case — each line in a few versions (slots: how many), files at about −17 LUFS. A line plays out (an
// order given meanwhile says nothing); the same order given again and again is answered `repeats` times, then not,
// until another order or `rest` ms without it; a route's waypoints are silent (user, 2026-12-06). When the line has
// played, the unit answers (`reply`, an AUDIO_CUES list) `replyDelay` ms after it; no new line until they have.
const AUDIO_ORDER_LINES = {
  src: 'audio/voices/orders/v{voice}/{slot}-{n}.mp3',
  gain: 1,
  reply: 'unitReply',
  replyDelay: 120,
  repeats: 2,
  rest: 8000,
  voiceByCulture: {
    italic: 1,
    celtic: 2, germanic: 2, iberian: 2, dacian: 2, steppe: 2,
    greek: 3, eastern: 3, illyrian: 3, caucasian: 3,
    punic: 4, numidian: 4, arab: 4, egyptian: 4,
  },
  voiceByFaction: { egypt: 4 },
  slots: {
    move: 5, attack: 5, halt: 5, charge: 3, run: 3, walk: 3, line: 3, wedge: 3, loose: 3,
    defensive: 3, balanced: 3, aggressive: 3, fireAtWill: 3, holdFire: 3, skirmish: 3, again: 3, stay: 3, hunt: 3,
    testudo: 3, phalanx: 3, crescent: 3, shieldwall: 3, feint: 3,
    rally: 3, fury: 3, holdFast: 3, manoeuvre: 3, lastStand: 3,
  },
};
// The men in the fight (docs/features/Implemented/battle-voices.md §3b): one soldier's grunt or death cry at a time, from a unit
// fighting near the camera — never stacked into a crowd (the user, 2026-12-06). count: files of each kind; gain: at the
// closest; max: at once; painEvery: seconds between two grunts, [least, most]; deathChance: of a unit near the camera
// losing men, how often one cries out; deathGap: the least ms between two. near / far: the 3D camera's distance (world
// px) where a shout is at full level / silent; zoomNear / zoomFar: the 2D view's zoom, the same; between them the level
// falls as the square of the way, so the battle's own view (about 1,100–1,600 off) hears them faintly (user, 2026-12-06).
const AUDIO_FIELD_VOICES = {
  src: 'audio/voices/field/{kind}-{n}.mp3',
  count: { pain: 60, death: 25, retreat: 12 },
  gain: 0.55, max: 3,
  painEvery: [0.45, 1.2], deathChance: 0.35, deathGap: 1400,
  near: 420, far: 2000, zoomNear: 1, zoomFar: 0.25,
  // the roars (AUDIO_CUES armyRoar, chargeCry): the army roars with the charge horn, roarDelay ms after Order the
  // charge (0: at the click, the user, 2026-12-06); a charge landing cries out from its unit, placed and faded as a
  // shout, never two within chargeGap ms
  roarDelay: 0, chargeGap: 1500,
  // a unit breaking (the 'rout' event, a beast's apart): one of its men shouts "Retreat!", "Fall back!" or "Run!" (the
  // retreat shouts: the four soldier voices, 3 lines each, ElevenLabs, −17 LUFS) over a panic crowd (AUDIO_CUES
  // routPanic) — placed and faded as a shout, by routNear / routFar (heard a little further than a grunt), heard over the
  // grunts; never two within routGap ms, so units breaking together give one (the user, 2026-12-10)
  routNear: 500, routFar: 2600, routGap: 2500,
};
// The battle's own sound in the 3D battle (and the phone's): the battle bed (AUDIO_BEDS), from the first unit to fight.
// Its level by the camera's zoom, as the zoom moves (on a log scale): full at near (3D distance, world px; the 2D
// view's zoomNear), floor at far and beyond (zoomFar; the 3D flat map view too). It rises over rise s from the first
// clash (never pops in), eases (ease: s) to a new level and fades away once no one has fought for idle s (the user,
// 2026-12-08: "that works perfectly").
const AUDIO_FIELD_BED = { id: 'battle', near: 250, far: 3500, zoomNear: 1, zoomFar: 0.25, floor: 0.15, rise: 3, ease: 0.5, idle: 4 };
// A volley heard from where it is shot, before the lines meet as after (the user, 2026-12-08: "many arrows going, but
// not one big blob"): each missile's sounds (by its kind; `thrown`, a people's javelins thrown as a block comes in): a
// bow drawn or two (load: loads within the first `loadIn` s), then one `fly` a `per` men (min…max) spread over the
// men's loosing (the missile's prep, then the volley's stagger), each its own moment, a little higher or lower (rate,
// or the kind's own) and louder or softer (level), a touch left or right of the unit (spread); then `hits` of them
// heard landing (hit) where they fall, each after its flight. Placed and faded as a shout, by near / far (3D) or
// zoomNear / zoomFar (2D); at most perSec volleys heard a second.
const AUDIO_FIELD_VOLLEY = {
  sounds: {
    bow:     { load: 'bowLoad', fly: 'arrowSwish', hit: 'arrowImpact' },
    bolt:    { fly: 'arrowSwish', hit: 'arrowImpact', rate: [0.8, 0.9] },
    javelin: { fly: 'throwWhoosh', hit: 'arrowImpact' },
    thrown:  { fly: 'throwWhoosh', hit: 'arrowImpact' },
    sling:   { fly: 'throwWhoosh', rate: [1.25, 1.45] },    // (a stone's whizz: the javelin's, higher; no landing)
  },
  loads: [1, 2], loadIn: 0.3, per: 30, min: 2, max: 5, hits: 0.6,
  rate: [0.9, 1.12], level: [0.55, 1], spread: 0.15, perSec: 3,
  near: 400, far: 3200, zoomNear: 1, zoomFar: 0.2,
};
// The horse on the move (AUDIO_BEDS.gallop), as the foot (AUDIO_FIELD_MARCH, below), but silent at a walk (walk: none —
// the user, 2026-12-09: the walking recording tried didn't fit): the gallop rising from runFrom × a unit's walking pace
// to full at runTo ×, the nearest unit setting its level and the others adding `others` of theirs, eased. A horse charge landing (an attack's): the thump of it (AUDIO_CUES horseThump,
// never two within thumpGap s) and a neigh neighDelay s after it, so the hit is heard (never two within neighGap s),
// instead of the foot's cry. A unit of horse
// standing near the camera snorts now and then (every [least, most] s, one of them). The user, 2026-12-09.
const AUDIO_FIELD_HORSE = { walk: null, run: 'gallop', move: 12, runFrom: 1.4, runTo: 2.4, ease: 0.6, others: 0.25,
  thumpGap: 0.25, neighGap: 2.5, neighDelay: 0.25, snortEvery: [6, 14], near: 350, far: 3000, zoomNear: 1, zoomFar: 0.2 };
// The foot on the move (AUDIO_BEDS marchWalk, marchRun), kept in the background (the user, 2026-12-09: the fields are
// small, so marching came in hard): each unit on foot moving (faster than move px/s; not fighting, not fleeing) counts by
// how near the camera and how much of it is left, to the walk below runFrom × its walking pace and to the run from
// runTo ×, between them shared. Each loop as loud as the nearest unit doing it, the others adding `others` of theirs
// (so the battle's own view is not already full: zoomed in is louder), capped at 1 and eased (ease s), so a pace
// changing crosses over gently. Full at near (3D distance), nothing from far on (the 2D view: zoomNear … zoomFar).
const AUDIO_FIELD_MARCH = { walk: 'marchWalk', run: 'marchRun', move: 12, runFrom: 1.15, runTo: 1.6, ease: 0.8, others: 0.25,
  near: 300, far: 2400, zoomNear: 1, zoomFar: 0.3 };
// War elephants: one trumpets as it sets off on its charge (an attack, now faster than runAt of its run; again once it
// has slowed under calmAt of it), and now and then while they're on the field (every [least, most] s), never two
// within gap s; placed and faded as a shout, heard further. (Not as the charge lands: the user, 2026-12-09.)
const AUDIO_FIELD_ELEPHANT = { every: [12, 30], gap: 3, runAt: 0.7, calmAt: 0.3, near: 500, far: 3500, zoomNear: 1, zoomFar: 0.2 };
// The 3D battle's ways (battle-rts-command.js) → the line that answers them: its formation, mentality, shooting, horse.
const AUDIO_ORDER_OF = {
  form: { standard: 'line', wedge: 'wedge', loose: 'loose', testudo: 'testudo', phalanx: 'phalanx', crescent: 'crescent', shieldwall: 'shieldwall', feint: 'feint' },
  ment: { defensive: 'defensive', balanced: 'balanced', aggressive: 'aggressive' },
  fire: { will: 'fireAtWill', hold: 'holdFire', skirmish: 'skirmish' },
  ride: { again: 'again', stay: 'stay', hunt: 'hunt' },
  // the General's calls that went through (the battle's 'call' event, battle-rts-voices.js): Rally and his abilities
  call: { rally: 'rally', fury: 'fury', hold: 'holdFast', manoeuvre: 'manoeuvre', stand: 'lastStand' },
};

// One-shots. synth: a recipe in audio-synth.js; src: a short file, or a list of takes (one picked each time, never the
// same twice running). gain for files; gap: the least ms
// between two plays (rapid tapping otherwise stacks voices until the audio thread chokes). A cue with
// neither is a moment wired before its sound is chosen (audio-v2.md §10): silent until it gets one.
// bake: the recipe is rendered once into a buffer of that many seconds and played from it; loud: the
// loudness it is brought to, ≈ LUFS (§10.9) — the old event sound was −27.7 and the old end of turn
// −29.8, the victory −16; faction: rendered in the player's people's own version. rank: one sound to a
// moment (audio.js _claimMoment) — 1 a jingle, 2 a big sound, which takes the moment from a jingle;
// duck: the level the music falls to while it plays.
const AUDIO_JINGLES = {
  good: { synth: 'jingle', args: { mood: 'good' }, bake: 3, loud: -26, gap: 400, rank: 1 },
  news: { synth: 'jingle', args: { mood: 'news' }, bake: 3, loud: -26, gap: 400, rank: 1 },
  bad:  { synth: 'jingle', args: { mood: 'bad' },  bake: 3, loud: -26, gap: 400, rank: 1 },
};
const AUDIO_CUES = {
  // Pop-ups, played when they show (random-events.js showEventPopup → _evSound): the old three notes,
  // higher for good news, lower for bad (user, 2026-11-14).
  eventGood: AUDIO_JINGLES.good, eventBad: AUDIO_JINGLES.bad, eventChoice: AUDIO_JINGLES.news, crisis: AUDIO_JINGLES.bad,
  council: AUDIO_JINGLES.news, notice: AUDIO_JINGLES.news, diploProposal: AUDIO_JINGLES.news,
  // Diplomacy: the cinematics (diplo-fx.js) — war's low horns, peace's harp; a client breaking free
  // is war, one won is peace. A treaty signed — your proposal taken, or theirs answered yes — good news;
  // your proposal refused, bad (actions.js, diplomacy-cards.js).
  diploWar:       { synth: 'war',   bake: 3, loud: -17, rank: 2, duck: 0.3 },
  diploRebellion: { synth: 'war',   bake: 3, loud: -17, rank: 2, duck: 0.3 },
  diploPeace:     { synth: 'peace', bake: 4.7, loud: -18, rank: 2, duck: 0.3 },
  diploVassal:    { synth: 'peace', bake: 4.7, loud: -18, rank: 2, duck: 0.3 },
  diploAccepted: AUDIO_JINGLES.good, diploRefused: AUDIO_JINGLES.bad,
  // The council (politics.js, politics-ui-appoint.js): the sitting, each people's own summons; the
  // council won over or lost (a patron, a course), good news or bad.
  councilSits:    { synth: 'council', faction: true, bake: 4, loud: -23 },
  councilWon: AUDIO_JINGLES.good, councilLost: AUDIO_JINGLES.bad,
  councilCourt:   { synth: 'spy', bake: 1.2, loud: -25.7 },
  // The campaign: a mission done, a spy caught; a town of yours lost on the map, as the dust rises over
  // it (map-fx-changes.js), or one you gave to its people or a subject — a town taken is its battle's result card.
  turnStart: {},
  missionComplete: AUDIO_JINGLES.good,
  spyCaught: AUDIO_JINGLES.bad,
  townLost:       { synth: 'defeat', bake: 5, loud: -19.1, rank: 2 },
  townGiven: AUDIO_JINGLES.good,
  campaignWon:    { synth: 'victory', bake: 4.5, loud: -16.4, rank: 2, duck: 0.3 },
  campaignLost:   { synth: 'defeat', bake: 5, loud: -19.1, rank: 2, duck: 0.3 },
  // Battle: the attack's call at Order the charge (both engines) / the storm (the buttons' data-audio), every
  // result card (battle-hud.js), the enemy's rally (battle.js). The call is the user's own cut of a horn, at
  // about −16.5 LUFS: the Roman horn for the peoples of cities and states, the Arverni's for the tribal peoples
  // (user, 2026-12-05) — by the culture of the side you command (AUDIO_CHARGE, II.audio.chargeCue).
  orderCharge:       { src: 'audio/sfx/charge-rome.mp3', gain: 1 },
  orderChargeTribal: { src: 'audio/sfx/charge-arverni.mp3', gain: 1 },
  // the 3D battle's roars (battle-rts-voices.js, AUDIO_FIELD_VOICES): your army answering the charge horn; a unit's cry
  // as its charge lands, placed where it is (II.audio.playAt). The user's ElevenLabs crowd sounds, about −17 LUFS; a
  // list of takes, one picked each time, never the same twice running (more to come for variety, the user, 2026-12-06).
  armyRoar:          { src: ['audio/sfx/army-roar-1.mp3', 'audio/sfx/army-roar-2.mp3', 'audio/sfx/army-roar-3.mp3', 'audio/sfx/army-roar-4.mp3'], gain: 0.85 },
  chargeCry:         { src: ['audio/sfx/charge-cry-1.mp3', 'audio/sfx/charge-cry-2.mp3', 'audio/sfx/charge-cry-3.mp3'], gain: 0.75 },
  // the unit answering its General (AUDIO_ORDER_LINES reply): a group's short "Hah!" (1, 2) and "Huh!" (3, 4), two
  // recordings of each, as made; the user's ElevenLabs crowd sounds, about −19 LUFS, under the General's line
  unitReply:         { src: ['audio/voices/replies/reply-1.mp3', 'audio/voices/replies/reply-2.mp3', 'audio/voices/replies/reply-3.mp3',
                             'audio/voices/replies/reply-4.mp3'], gain: 1 },
  // the volley (AUDIO_FIELD_VOLLEY): a bow drawn as the archers nock, an arrow's swish as each looses — the user's two
  // Pixabay finds, trimmed, levelled by their loudest moment (swish −17, bow −22 LUFS), mono
  bowLoad:           { src: 'audio/sfx/bow-load.mp3', gain: 0.9 },
  arrowSwish:        { src: 'audio/sfx/arrow-swish.mp3', gain: 0.9 },
  // a javelin's whoosh (and, higher, a sling's stone) and a missile landing in a body: the user's picks (an ElevenLabs
  // take; Pixabay dennish18 146419), trimmed, levelled by their loudest moment (whoosh −16, impact −20 LUFS), mono
  throwWhoosh:       { src: 'audio/sfx/throw-whoosh.mp3', gain: 0.9 },
  arrowImpact:       { src: 'audio/sfx/arrow-impact.mp3', gain: 0.8 },
  // a war elephant trumpets (AUDIO_FIELD_ELEPHANT): two recordings, −16 LUFS
  elephant:          { src: ['audio/sfx/elephant-1.mp3', 'audio/sfx/elephant-2.mp3'], gain: 1 },
  // a horse charge landing and horse standing (AUDIO_FIELD_HORSE): the user's Pixabay finds — the hit: a heavy thump
  // (freesound_community 39349, its three thumps cut apart, the sub-bass under 70 Hz cut) with the ground impact over
  // it (352053, a touch lower or higher in each), so it carries over the gallop (the thump alone was all bass, the
  // user, 2026-12-09: "not really hearing the thump"), −16.5 momentary max; two neighs (dragon-studio 515279, 390297;
  // −16 LUFS); a snort (dragon-studio 364469; −20 LUFS); mono
  horseThump:        { src: ['audio/sfx/horse-hit-1.mp3', 'audio/sfx/horse-hit-2.mp3', 'audio/sfx/horse-hit-3.mp3'], gain: 1.4 },
  horseNeigh:        { src: ['audio/sfx/horse-neigh-1.mp3', 'audio/sfx/horse-neigh-2.mp3'], gain: 0.8 },
  horseSnort:        { src: 'audio/sfx/horse-snort.mp3', gain: 0.7 },
  // a unit breaking (AUDIO_FIELD_VOICES rout…): a panicked crowd under its man's "Retreat!" — two ElevenLabs crowd
  // effects, −20 LUFS (3 dB under the shout), mono
  routPanic:         { src: ['audio/sfx/rout-panic-1.mp3', 'audio/sfx/rout-panic-2.mp3'], gain: 0.55 },
  battleWon:      { synth: 'victory', bake: 4.5, loud: -16.4, rank: 2, duck: 0.4 },
  battleLost:     { synth: 'defeat', bake: 5, loud: -19.1, rank: 2, duck: 0.4 },
  enemyRally: {},

  // The first synthesised sounds, made over (§10.11), each at its old one's loudness (the click and the
  // wheel's tick by their peak).
  click:       { synth: 'click', bake: 0.4, peak: -23.1, gap: 35 },
  mapSelect:   { synth: 'mapSelect', bake: 1.2, loud: -36.7, gap: 55 },
  transition:  { synth: 'transition', bake: 3, loud: -22.8 },
  // Gold spent: a unit raised, a band or a squadron hired (armies.js, armies-naval-hired.js). The user's
  // pick, Pixabay's "Coin Drop" (Universfield), cut to the drop; −21.9, so gain 0.62 → −26 (§10.10).
  coins:       { src: 'audio/sfx/coins.mp3', gain: 0.62 },
  // The topbar's panels opened and closed (AUDIO_PANEL): a scroll unrolled, the user's ElevenLabs take, −27 at its
  // loudest, under the pop-ups' jingles, and the same played backwards, rolled up, −28 (2026-12-14). A dispatch keeps
  // its jingle alone.
  scroll:      { src: 'audio/sfx/journal-scroll.mp3', gain: 1, gap: 200 },
  scrollClose: { src: 'audio/sfx/journal-scroll-close.mp3', gain: 1, gap: 200 },
  // A building begun, a road laid: the mason's hammer and chisel (§10.10).
  build:       { synth: 'mason', bake: 1.6, loud: -26 },
  road:        { synth: 'mason', bake: 1.6, loud: -26 },
  spy:         { synth: 'spy', bake: 1.2, loud: -25.7 },
  attack:      { synth: 'attack', bake: 1.5, loud: -26 },
  endTurn:     { synth: 'endTurn', bake: 3, loud: -27 },
  wheelTick:   { synth: 'wheelTick', bake: 0.3, peak: -30.9, gap: 28 },
  wheelLand:   { synth: 'wheelLand', bake: 2.4, loud: -39.7 },
  armyDeploy:  { src: 'audio/ii-armydeploysfx.mp3', gain: 0.85 },
  // The sea battle's parts (AUDIO_SEA): the user's ElevenLabs takes, two of each, levelled by their loudest moment —
  // hulls crashing −16, a low boom −17.5 (all bass: the crash carries it on a phone), timbers groaning to a crack −20,
  // water rushing in −17 LUFS; stereo (folded to mono they lost 5–7 dB)
  seaCrash:    { src: ['audio/sfx/sea-crash-1.mp3', 'audio/sfx/sea-crash-2.mp3'], gain: 1.25 },
  seaBoom:     { src: ['audio/sfx/sea-boom-1.mp3', 'audio/sfx/sea-boom-2.mp3'], gain: 1.25 },
  seaGroan:    { src: ['audio/sfx/sea-groan-1.mp3', 'audio/sfx/sea-groan-2.mp3'], gain: 0.8 },
  seaWater:    { src: ['audio/sfx/sea-water-1.mp3', 'audio/sfx/sea-water-2.mp3'], gain: 0.9 },
  // boarding: a grappling hook biting (the user's Pixabay pick, freesound_community 14680, −17); swords on metal and
  // on a shield over the deck fight (the user's Pixabay finds, daviddumaisaudio 185435, 185433, −18), momentary max
  seaGrapple:  { src: 'audio/sfx/sea-grapple.mp3', gain: 0.9 },
  swordClash:  { src: ['audio/sfx/sword-metal.mp3', 'audio/sfx/sword-shield.mp3'], gain: 0.8 },
  // The siege's parts (AUDIO_SIEGE), levelled by their loudest moment, stereo: the user's ElevenLabs takes — the ram's
  // blow (two, −16), the gate bursting (two, −15), a wall coming down (−15), a catapult loosing (two, −18), a ballista
  // loosing (−19) — and their Pixabay picks for a stone striking, each its own take, never layered (the user,
  // 2026-12-14): two boulder thuds (dragon-studio 487673, 515257) and a stone's three hits (freesound_community 43864,
  // cut apart), all −17
  siegeRam:      { src: ['audio/sfx/siege-ram-1.mp3', 'audio/sfx/siege-ram-2.mp3'], gain: 1.1 },
  siegeGate:     { src: ['audio/sfx/siege-gate-1.mp3', 'audio/sfx/siege-gate-2.mp3'], gain: 1.2 },
  siegeCollapse: { src: 'audio/sfx/siege-collapse.mp3', gain: 1.2 },
  siegeCatapult: { src: ['audio/sfx/siege-catapult-1.mp3', 'audio/sfx/siege-catapult-2.mp3'], gain: 1 },
  siegeImpact:   { src: ['audio/sfx/siege-impact-1.mp3', 'audio/sfx/siege-impact-2.mp3', 'audio/sfx/siege-impact-3.mp3',
                         'audio/sfx/siege-impact-4.mp3', 'audio/sfx/siege-impact-5.mp3'], gain: 1.1 },
  siegeBallista: { src: 'audio/sfx/siege-ballista.mp3', gain: 1 },
  // axes at a barricade: the user's ElevenLabs takes ("Siege · Barricade blows", three, two blows each), cut into six
  // blows, their cracks limited so they sit within 2 dB (−19…−21 at their loudest; almost nothing under 200 Hz)
  siegeBarBlow:  { src: ['audio/sfx/siege-barricade-1.mp3', 'audio/sfx/siege-barricade-2.mp3', 'audio/sfx/siege-barricade-3.mp3',
                         'audio/sfx/siege-barricade-4.mp3', 'audio/sfx/siege-barricade-5.mp3', 'audio/sfx/siege-barricade-6.mp3'], gain: 1.1 },
};

// The sea battle's moments (battle-naval.js, II.audio.sea): each plays its parts together, live — a take of each
// picked anew and each a little higher or lower (rate), so the parts layer differently every time (the user,
// 2026-12-14: "have the actions during the battle be the layer"). level: 0–1 on the cue's gain; at: seconds after the
// moment. The signal is your people's charge horn (the Order the Fleet button's data-audio); the volley is the
// field's arrows.
const AUDIO_SEA = {
  meet:   [{ cue: 'seaCrash' }, { cue: 'seaBoom' }],                 // the lines meet: the battle's one big blow
  ram:    [{ cue: 'seaCrash', level: 0.9 }],                         // each ram after it
  sink:   [{ cue: 'seaWater' }, { cue: 'seaGroan', level: 0.85 }],   // a ship goes under, its timbers breaking
  volley: [{ cue: 'arrowSwish', level: 0.85 }, { cue: 'arrowSwish', level: 0.65, at: 0.14 }],
  grapple: [{ cue: 'seaGrapple' }, { cue: 'chargeCry', level: 0.9, at: 0.15 }],   // hooks bite, the marines yell and go over
  rate: [0.92, 1.08],
};

// The topbar's panels (Events, Missions, Politics, Diplomacy, Realm, the Map menu, the Log: the nav registry's
// group 'panel', nav-input.js) sound as they open and as they close, by any way — their button, ✕, Esc, another
// panel taking their place (that one's opening alone). Their buttons play nothing of their own (data-audio="none").
const AUDIO_PANEL = { open: 'scroll', close: 'scrollClose' };

// The campaign map's sound follows the view (§K, the user's choice of 2026-11-13): the land's bed and the waves weighed
// by the share of the screen over the sea (II.map.seaShare, looked at every `look` ms), equal power, eased over `ease`
// s, set every `every` ms while the campaign's bed plays.
const AUDIO_MAP_SEA = { bed: 'mapSea', land: 'campaign', every: 100, look: 500, ease: 1.2 };

// A siege's moments (II.audio.siege): the sim's events (siege-sim.js event(), read in siege-battle-hud.js) and the
// battery's stones and bolts (siege-battle-view.js: thrown, and a stone landing, as drawn). Parts as AUDIO_SEA's; rate on a part is a
// fixed shift under the random one. The storm's fight is the land's own bed ('battle', siege-battle.js: the user,
// 2026-12-14).
const AUDIO_SIEGE = {
  blow:     [{ cue: 'siegeRam' }],                                                    // each blow of the ram
  gate:     [{ cue: 'siegeGate' }, { cue: 'armyRoar', level: 0.85, at: 0.35 }, { cue: 'routPanic', level: 0.7, at: 0.7 }],   // the gate bursts: the storm roars in, the garrison cries out
  mine:     [{ cue: 'siegeCollapse' }, { cue: 'armyRoar', level: 0.75, at: 1.2 }],   // the mine fired, the wall down
  bridge:   [{ cue: 'siegeRam', level: 0.8, rate: 0.85 }],                           // a tower's bridge drops onto the wall
  wreck:    [{ cue: 'seaCrash', level: 0.85 }],                                        // the ram or a tower smashed
  taken:    [{ cue: 'armyRoar', level: 0.8 }],                                         // a wall taken
  launch:   [{ cue: 'siegeCatapult', level: 0.8 }],                                    // a catapult looses
  barBlow:  [{ cue: 'siegeBarBlow' }, { cue: 'siegeBarBlow', level: 0.65, at: 0.55 }],   // a blow at a barricade, a second axe after it: the thuds going while they hack at it
  barDown:  [{ cue: 'siegeGate', level: 0.7, rate: 1.15 }, { cue: 'chargeCry', level: 0.8, at: 0.35 }],   // a barricade down or taken from behind: a smaller gate, the storm through
  stoneHit: [{ cue: 'siegeImpact' }],                                                  // its stone strikes
  bolt:     [{ cue: 'siegeBallista', level: 0.75 }],                                   // a ballista looses (the battery's, the walls'; one in `boltGap` ms at most)
  boltGap: 700,
  rate: [0.92, 1.08],
};

// The boarding fights (II.audio.seaBoard, each frame of a sea battle): the deck fight while any ships are locked
// together — level for one fight, perFight more for each other (to 1), eased over `ease` s, stopped `idle` s after the
// last — and a sword clash over it every `every` s (shorter the more fights: ÷ √fights), its level and side at random.
const AUDIO_SEA_BOARD = {
  bed: 'seaDeckFight', level: 0.9, perFight: 0.05, ease: 0.6, idle: 2.5,
  swords: { cue: 'swordClash', every: [0.5, 1.5], level: [0.6, 1], pan: 0.5 },
};

// Each cutscene's sounds (cutscene-scenes.js → cutscene.js), as the user approved them on the mock-up page, 2026-12-14:
// at, ms into the scene (shots at 0, 3000, 6000; the card closes at 10300); a bed (AUDIO_BEDS: the scene's own files,
// and the battle's army cheer) or a cue; horn: the charge's horn of the people in that part (II.audio.chargeCue); terms:
// a peace's outcomes it sounds in. The scene's music is its own: the game's is hushed under it. won: by the people
// whose victory plays; one without its own sounds yet plays silent, the game's music low.
const AUDIO_SCENES = {
  war: [{ at: 0, bed: 'csWarDrums' }, { at: 3550, bed: 'csSword' }, { at: 4650, horn: 'by' },
    { at: 6000, cue: 'armyRoar' }, { at: 6300, bed: 'cheer' }],
  vassal: [{ at: 0, bed: 'csVassalMusic' }, { at: 3450, cue: 'coins' }, { at: 4630, bed: 'csVassalStandard' }, { at: 6000, bed: 'csVassalCrowd' }],
  rebellion: [{ at: 0, bed: 'csRisingMusic' }, { at: 3000, bed: 'csRisingRopes' }, { at: 4830, bed: 'csRisingBanner' },
    { at: 5350, bed: 'csRisingFire' }, { at: 6000, bed: 'csRisingCrowd' }],
  peace: [{ at: 0, bed: 'csPeaceMusic' }, { at: 3700, bed: 'csPeaceGlow', terms: ['white'] },
    { at: 3800, cue: 'coins', terms: ['won-gold', 'lost-gold'] }, { at: 4580, bed: 'csPeaceKey', terms: ['won-town', 'lost-town'] },
    { at: 6000, cue: 'armyRoar' }, { at: 6300, bed: 'cheer' }],
  annex: [{ at: 0, bed: 'csAnnexMusic' }, { at: 0, bed: 'csAnnexCountry' }, { at: 3500, bed: 'csAnnexStone' }, { at: 6000, bed: 'csAnnexRoad' }],
  siege: [{ at: 0, bed: 'csSiegeMusic' }, { at: 0, bed: 'csSiegeWorks' }, { at: 0, bed: 'csSiegeWalla' }, { at: 3400, cue: 'horseSnort' }],
  lost: [{ at: 0, bed: 'csDefeatMusic' }, { at: 0, bed: 'csDefeatFire' }, { at: 0, bed: 'csDefeatPeople' }, { at: 4680, bed: 'csDefeatStandard' }],
  yield: [{ at: 0, bed: 'csFallMusic' }, { at: 100, bed: 'csFallGate' }, { at: 3700, bed: 'csFallRegalia' }, { at: 6980, bed: 'csSword' },
    { at: 8050, cue: 'armyRoar' }, { at: 8350, bed: 'cheer' }],
  won: {
    rome: [{ at: 0, bed: 'csWonMusic' }, { at: 0, bed: 'csWonCrowd' }, { at: 0, bed: 'csWonChariot' }, { at: 3000, bed: 'csWonChains' },
      { at: 6000, bed: 'csWonTrumpets' }],
    carthage: [{ at: 0, bed: 'csCarthageMusic' }, { at: 0, bed: 'csCarthageHarbour' }, { at: 0, bed: 'csCarthageOars' },
      { at: 3350, bed: 'csCarthageBeacon' }, { at: 3600, bed: 'csCarthageHorns' }, { at: 6000, bed: 'csCarthageCheers' }],
    gaul: [{ at: 0, bed: 'csGaulMusic' }, { at: 0, bed: 'csGaulGrove' }, { at: 3300, bed: 'csGaulCarnyx' },
      { at: 4500, cue: 'armyRoar' }, { at: 4800, bed: 'cheer' }],
    egypt: [{ at: 0, bed: 'csEgyptMusic' }, { at: 0, bed: 'csEgyptHall' }, { at: 1000, bed: 'csEgyptSistrums' },
      { at: 4150, bed: 'csEgyptAcclaim' }, { at: 6000, bed: 'csEgyptNile' }, { at: 6000, cue: 'armyRoar' }, { at: 6300, bed: 'cheer' }],
    macedon: [{ at: 0, bed: 'csMacedonMusic' }, { at: 0, bed: 'csMacedonWind' }, { at: 0, bed: 'csMacedonHorse' }, { at: 880, bed: 'csSword' },
      { at: 3250, bed: 'csMacedonPikes' }, { at: 3250, cue: 'armyRoar' }, { at: 3550, bed: 'cheer' }, { at: 4800, stop: 'cheer' }],   // (the cheer gone as the music's climax hits, 6.0 s)
    parthia: [{ at: 0, bed: 'csParthiaMusic' }, { at: 0, bed: 'csParthiaCourt' }, { at: 2460, bed: 'csParthiaStandards' },
      { at: 6000, bed: 'csParthiaHorns' }, { at: 6195, bed: 'csParthiaLamps' }, { at: 6700, bed: 'csParthiaBow' }],
    pontic: [{ at: 0, bed: 'csPontusMusic' }, { at: 0, bed: 'csPontusWind' }, { at: 0, bed: 'csPontusPyre' },
      { at: 3660, bed: 'csPontusOffering' }, { at: 4370, bed: 'csPontusSettles' }, { at: 6360, bed: 'csPontusBeacons' }],
  },
};
