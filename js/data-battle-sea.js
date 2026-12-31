// ============================================================================
//  data-battle-sea.js — the numbers of the sea battle where every ship is a unit (battle-sea-sim.js, docs/features/naval-v3.md):
//  what differs from NAVAL_SIM (data-units-combat.js), which it lies over. Units of the sea: a keel is 140; angles in degrees.
// ============================================================================
const BATTLE_SEA = {
  // the sea, as large as the fleets (as the land's field is, battle-v3.md §22b): along the lines, `open` with no line at all and `line` times the
  // longer line besides, at most `most`; `deep` more between the two borders behind the fleets. apart: how far apart the lines form, with one
  // ship in them, a ship more, at most. edge: how near its border an order can send a ship
  field: { open: 1500, line: 1.25, most: 5400, deep: 1350 }, apart: { one: 900, ship: 22, most: 1250 }, gap: 116, edge: 90,
  speed: { assault: 36, missile: 33, tierLoss: 0.05 }, sprint: 1.7, sprintFrom: 430,   // units a second; ramming speed, and how far out an attack takes it up
  turn: { base: 58, perTier: 5 }, idle: 0.4,            // degrees a second on the oars; how much slower one lying still swings round to what comes
  gain: 16, lose: 26, astern: 0.6,                      // way gathered and lost, units a second a second; astern, the share of its speed
  pace: 0.42, maxT: 330, resolveT: 14,                  // every blow does this share of its harm; the longest battle; how long the beaten are watched
  next: 700,                                            // how far a ship looks for its next fight
  // the helmsman: how far ahead he looks (s), how often he thinks again (ticks), how near keels may pass, how near he likes
  look: { t: 4, step: 0.5, every: 4, clear: 38, room: 50 },
  // a ram home: its harm over NAVAL_SIM's blow, the flooding, how long the bow is held, how long before the next
  stab: { dmg: 2, leak: 1.6, hold: 3.6, clear: 5 },
  // bow to bow: its harm against a ram's into a side, how long both lie stunned, how long they draw off, the shove
  clash: { dmg: 1.5, stop: 1.4, back: 2.6, shove: 16 },
  rake: { hull: 0.35, oars: 0.42, every: 18 },          // a scrape: the hull it costs, the oars on that side, how often a pair can (s)
  shear: { mine: 0.12, theirs: 1.7, hull: 0.5, off: 27 },   // oars run through on purpose: what it costs each, how near the keels pass
  hook: { near: 54, time: 0.45, haul: 2.4, apart: 32 }, // the hooks: how near, how long to bite, how long the haul, how far apart the keels end
  cross: { rate: 3.2, keep: 0.25, full: 1.2 },          // men a second over a friend's deck; the share that stays aboard; how full a deck gets
  // single ships: the peoples' speeds and helms drawn part way together; a boarding people's blows; the odds at which it goes over the
  // bow of a ship that rams it; the blows at a crew boarded from two sides
  fit: { even: 0.5, board: 1.18, stuck: 0.9, both: 1.7 },
  // the other side against the player's: how long it takes over each thought, and its blows (on top of the difficulty's own, data-game.js)
  levels: { easy: { wait: 1.8, deal: 0.85 }, normal: { wait: 1, deal: 1 }, hard: { wait: 0.6, deal: 1 } },
  // auto-resolved, with nothing drawn: ticks this many times as long, the helmsman thinking again after this many
  auto: { tick: 2, every: 6 },
  fleetMax: 24,                                         // the most ships a side (the custom battle's setup)
  // seen in 2D (battle-sea-2d.js): art px to a px of the battle's world (3.25 to a unit of the sea: the ships' art has 66 to a keel of
  // 455); how high a splash or an arrow goes against that; the degrees between two headings; the camera (as BATTLE_RTS.view: zoom in
  // CSS px to an art px), and how many art px of sea it may show past the border
  view2d: {
    art: 0.145, lift: 1.3, step: 5,
    cam: { zMin: 0.3, zMax: 4, markerZ: 0.8, snap: 0.18, settleMs: 220, wheel: 1.15, keyPan: 520, edge: 0 },
    past: { x: 110, top: 70, bottom: 260, land: 270, shoal: 64 },   // (land: at the top where there is a coast; shoal: how far in its shallows run)
    // the fleets coming in: the nearest zoom, and how much wider than your fleet the view is; placing: the furthest and nearest zoom, and
    // how much of the land it shows, and the screen px the Order button takes over the dock
    opening: { zoom: 2, round: 1.7, plan: [0.7, 1.4], land: 150, button: 90 },
    drift: { swell: 3, crest: 9 },                      // how fast the water's pattern goes with the wind, art px a second
  },
};
window.BATTLE_SEA = BATTLE_SEA;
