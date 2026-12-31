// ── Battle V3 — the field battle commanded unit by unit (docs/features/battle-v3.md) ──────────────
// Pure data. Distances are world px (1 world px = 1 art px at zoom 1), whatever the window; speeds in
// world px a second, turns in degrees a second, times in seconds. Every number is a starting value:
// Stage 1 settles the field and the blocks by eye, Stage 2 the pace of moving, Stage 3 the fight.

const BATTLE_RTS = {
  hz: 20,                                   // the simulation's fixed step; the drawing interpolates (§5n)
  // The field (§5a): w between the two sides' edges, h along the lines — the least a battle has. Each battle's grows along
  // the lines with the armies, `step` px at a time, to at most `most` times (§22b: battle-rts.js _field) — a 2D battle's
  // (the phone's) `most2d` times: its ground is painted whole, ahead of the battle, a px a world px. In 3D the ground open past
  // either army's outermost block, along the lines, is at least `open` of the whole field's length — room to flank and to
  // manoeuvre (the user, 2026-12-04): a battle deployed with less is laid out again with more room past it (battle-rts.js
  // flankRoom, battle-rts-view.js run).
  world: { w: 3600, h: 1800, step: 150, most: 3, most2d: 2, open: 0.2 },
  deploy: {
    zone: 1400,                             // each side deploys within this of its own edge (§5e)
    front: 1200,                            // each side's front line stands this far in from its own edge
    unitGap: 6,                             // between neighbouring blocks in a line
    rowGap: 40,                             // between the archers' rows, and the horse's
    lineShare: 0.7,                         // the foot's lines are at most this share of the field's depth long …
    maxLines: 3,                            // … in at most this many lines (a bigger army: longer ones, to fullShare)
    fullShare: 0.9,
    lineGap: 90,                            // between one foot line and the next (room to pass through)
    archerGap: 60,                          // between the last foot line and the archers
    wingGap: 24,                            // between the foot's end and its horse
    wingAbreast: 4,                         // a wing's horse at most this many abreast, the rest in rows behind (§22b)
    beastLead: 50, beastGap: 40,            // a people's beasts before the foot's front, and between their units
    margin: 20,                             // kept clear of the field's long edges
  },
  // The march onto the field out of the camp (docs/features/Implemented/battle-v3-march.md, battle-rts-march.js): each block starts
  // `walk` s of its side's slowest pace behind its place, in its files over `narrow` (at least `minFiles`), and walks
  // there (on rolling ground most arrive within a second of that); the lines form once every block is at its place, or
  // `late` s past the walk (a column slowed by a slope walks on in), and the march is over `form` s later. The tramp
  // (the `march` bed) is as loud as the columns walk (their pace's share, all together), eased over `tramp[0]` s, and
  // fades out over `tramp[2]` s once it is down to `tramp[1]`. The 3D camera rides `ride` s (`rideStill` over a people drawn up on the line, no
  // march) with your general (none: at the head of your columns) — `rideAt`: its tilt, distance, how far ahead of him it
  // looks (px), how far it is turned off the way (rad) —, then rises over `rise` s to its opening place behind your line.
  // The camp's haze clears off the field over `veil` s; the camp's last frame (a field battle's, a people drawn up's) is
  // crossed into the field's first over `cover` s.
  march: { walk: 5.5, narrow: 4, minFiles: 2, late: 1.5, form: 1.6, tramp: [0.3, 0.45, 0.5], ride: 3, rideStill: 1, rise: 2.6,
    rideAt: [0.2, 520, 160, 0.55], veil: 0.45, cover: 0.9 },
  maxT: 600,                                // a headless run stops here
  arrive: 4,                                // a goal is reached within this
  contactGap: 6,                            // enemy blocks closer than this touch
  wheelAt: 60,                              // a block wheels through a turn up to this (degrees); a bigger one it re-forms
  // A turn bigger than wheelAt: the block takes up its new facing at once and its men turn where they stand (an
  // about-face, from aboutAt degrees: the rear rank becomes the front) or walk to their new places (a quarter turn);
  // it stands `about` or `quarter` s meanwhile (horse × `horse`). Never a box swung round (the user, 2026-11-23:
  // "the turning looks very unrealistic with units having to do a full turn").
  reform: { aboutAt: 150, about: 0.5, quarter: 1.2, horse: 0.6, most: 3 },
  // The men as bodies (battle-rts-men.js, §15). A man's body: `rad` px (foot, horse, a beast), `mass` (who
  // gives way to whom between enemies: a horse drives a man back); men within `cell` px are looked at.
  // He pulls to his place at `pull` of the gap a second, over his unit's pace up to a run as far as `catchUp`
  // × the gap; `vary`: his own pace; `accel` × his unit's acceleration. A rider turns at `turn.cav` radians a
  // second (an arc), a man on foot steps any way; standing, a rider turns at half that, a beast pivots on the spot at
  // `pivot.beast` (slow to turn only at a run, specials E2). Friends overlapping push apart at `friend` of it a step (men
  // of two blocks standing in one another, or both on the move, at `blend` of that; a man of a block standing steps
  // aside of one on the move through it, `give` of their overlap a step);
  // an enemy man within `reach` px past touching is a man he fights, stepping in to stand `strike` px off.
  // A unit stands re-forming after a big turn till its men are within `settle` px of their places (mean),
  // slows when they lag past `lagSlow`.
  // A rider in the fight whose place lies within `back.near` px and more than `back.turn` radians off his heading (or within
  // `back.step` px any way) reins back or sidesteps to it at up to `back.pace`, his horse facing on, stopping `back.brake`
  // times as hard as in the open (the riders
  // giving back after a charge, §20 H4: a horse driven into a block stops in it — braking as in the open, the riders ran
  // 18 px past their places whatever the plough's depth). Turning to fight his man, a rider turns at most `back.face`
  // radians off his block's facing.
  men: {
    cell: 26, rad: { foot: 6.5, cav: 9, beast: 15 }, mass: { foot: 1, cav: 2.5, beast: 6 },
    pull: 2.5, catchUp: 2, vary: 0.08, accel: 1.6, turn: { cav: 2.6, beast: 1.2 }, pivot: { beast: 2.4 }, friend: 0.35, blend: 0.5, give: 0.6,
    settle: 9, lagSlow: 22, back: { near: 45, step: 6, pace: 40, turn: 1.2, brake: 3, face: 1.3 },
  },
  // Engagements (battle-rts-engage.js, §17): two enemy blocks are engaged when the men on their faces come within a
  // stride and `touch` px, and stay so till a stride and `release` px apart. The block that attacked squares up to the
  // face it engaged, turning `square` radians a second, and is placed with its front rank a stride, `pair` px, from the
  // men on that face — more than a man's drawn width, so the two fronts read as two lines, closing as they lean in to
  // strike (at 15 px the two front ranks were drawn in one another: the user's "intertwined"). A man on an engaged face
  // fights the man opposite him within `tol` of their spacing along the front and `slack` px past a stride across it.
  // Its front running past the end of the face it fights, its files beyond swing
  // round the corner one after another, `stagger` s apart (the overhang, §17a 5). A block fighting at its front with an
  // enemy before another part of its front further off, by up to `steps` of its ranks, steps those files forward to it:
  // its front in two straight parts (long lines, §17a 6).
  // (idle: s an engagement whose men strike no one still holds its blocks — battle-rts-engage.js step)
  // (open: foot goes round only an end of the enemy that is open, each end by itself (§24b): no other enemy block standing
  // within `near` px before its men there (as far off as `steps` ranks reach him: they step up to him), none coming on at them within `coming` px — those men keep their line to meet
  // him. Once gone round, only one `near` calls them back. The user, 2026-12-19: units wrapped "even though the adjacent
  // infantry units haven't even made contact yet")
  // (flank: foot at an enemy's side or back (§24c): its men with no room at one corner go round by the other, and touching
  // another enemy with its front too it still goes round the end away from him, as horse does)
  engage: { touch: 3, release: 10, pair: 22, square: 1.6, tol: 0.75, slack: 12, stagger: 0.35, steps: 2, idle: 4, open: { near: 40, coming: 200 }, flank: true },
  // The ranks behind an engaged front that fight (§17a 7), by what the men fight with (their kit, UNIT_DRAW_KITS): a
  // spear's second rank over the front man's shoulder, a pike's too out of the Phalanx; swords and axes wait and step
  // up. A formation's own `reach` (forms) overrules it: the Phalanx's levelled pikes from ranks 2–3, none in a Shield
  // Wall, a Testudo, Loose. Each man fighting from behind strikes `w` of a blow, at the foe of the man before him (and
  // is never the one struck: that man is). A formation with `pikes` holds the enemy a pike's length off: the stride
  // before its front `long` px longer (its pikes' points just reach him as they thrust).
  reach: { spear: 1, pike: 1, blade: 0, w: 0.5, long: 8 },
  // A block sent at an enemy makes for him — his middle — and fights where it touches (battle-rts-move.js _aim; the
  // movement principles, docs/features/battle-movement-principles.md). It comes squared to the side of him it is
  // coming at, an end or a flank, told from the two boxes; off his corner, where either would do, the one it stands
  // more before, kept till it stands more before the other by this share (a block coming in at a corner swung
  // between the end and the side: the user, 2026-11-23, "horizontally, vertically, horizontally, vertically").
  aimKeep: 1.3,
  // The room before a block on the move (battle-rts-move.js `_room`; the movement principles 1 and 4): it goes
  // straight, and every `every` s measures the free breadth round its way over its own depth and `ahead` px more,
  // between the enemy blocks either side — its files from that breadth (never fewer than a line's `minFiles`: then
  // it is no gap, and it meets them). An enemy it passes is kept `clear` px further off than the stride at which two
  // blocks engage. A waypoint with more to come (Shift) is passed within twice `pass` px.
  room: { every: 0.25, ahead: 60, clear: 4, pass: 14 },
  // The way round deep water (battle-rts-path.js; a 3D battle's river and sea — never round a unit): the water's boxes
  // grown by the mover's reach and `clear` px; nodes `corner` px off their corners; a corner turning more than
  // `chamfer` degrees cut into two turns `cut` px either side. Planned when the goal is new — sent at an enemy, when
  // its mark has moved `moved` px —, again in `retry` s when it proved wrong; a point passed within `pass` px.
  path: { clear: 2, corner: 10, chamfer: 45, cut: 22, moved: 40, retry: 1, pass: 14 },
  // Steering (battle-rts-move.js `_steer`; the movement principles 3): a block goes straight at its goal, marched
  // (it turns to walk there, and turns again to the way it will stand) or stepped (it goes there facing as it will
  // stand) — whichever is the sooner by its own pace and turns. Going sideways or back it keeps `side` of its pace;
  // the one it has chosen it keeps till the other is sooner by `keep`.
  steer: { side: 0.5, keep: 1.2 },
  // Drawing a line: what a drag must be to count as one (screen px), the gap between blocks along it, and
  // how far a block may widen or narrow to fill it (its files: never fewer than `minFiles`, never so many
  // it stands under `minRanks` deep — three: no one- or two-rank lines, the user, 2026-11-29).
  line: { minDrag: 28, gap: 6, minFiles: 2, minRanks: 3 },
  // What you see (Stage 1, §4d, §5a–5b). The field is drawn in view px: x as the world's, y × ky (the
  // field seen lower or higher; the battle sandbox's Lab sets it). The ground runs `far` past the field's
  // far edge to the horizon, the sky over that; `near` below its near edge.
  view: {
    ky: 1,
    // (turned: your army at the bottom, the enemy's at the top, the lines across the screen — the user, 2026-12-04;
    // false: side on, the armies left and right — battle-rts-camera.js vm)
    turn: true,
    retreatArmMs: 3000,                     // a campaign's Retreat is pressed twice: how long the first press waits for the second
    // (near: the land past the field's near edge, deep enough that the camera can bring that edge — and the
    // men on it — up above the dock at any zoom: the user, 2026-11-23, "I can't see units under there")
    far: 60, near: 400, ridge: 60, sky: 220,
    zMin: 0.2, zMax: 2,
    markerZ: 0.42,                          // under this zoom the units are drawn as markers, not men
    wheel: 1.15,                            // one wheel notch's zoom
    keyPan: 900,                            // view px a second at zoom 1 (keys, the screen's edge)
    edge: 16,                               // the screen's edge band that pans (a mouse)
    settleMs: 220,                          // this long after the last zoom, it settles on a crisp step
    snap: 0.18,                             // … if one lies this close (a share of the zoom)
    tile: 1024,                             // the ground's tiles (px)
  },
  // The field in 3D, for PC (docs/features/battle-v3-3d.md, stage 3D-0: battle-rts-3d*.js). Drawing only: a world px
  // is a man's art px, the ground's x and y the field's. The camera: its view's height in degrees, its tilt over the
  // level and its distance from what it looks at (px), how fast the keys move (distance's share a second) and turn
  // (rad a second), the wheel; its places (presets, cycled with C: tilt, distance, and for the opening one behind your line
  // — the user's framing, 2026-11-25 — how far ahead of your army's middle it looks). Each block's footprint in its
  // people's colour once the camera is `far` px up (U4). The bushes and rocks go see-through (U5) within `camera` px of it, over a block of yours (its half-width
  // and `block`), or between it and one you've chosen: to `to`, over `secs`. Grass tufts: so many on a 3,600 x 1,800 field.
  view3d: {
    fov: 40, pitch: [0.03, 1.45], dist: [30, 6000], keyMove: 1, keyMin: 180, keyTurn: 1.2, wheel: 0.0012,
    presets: { behind: [0.42, 1080, -100], low: [0.2, 430], high: [0.75, 1350] },
    far: 1100,
    seeThrough: { camera: 280, block: 60, to: 0.33, secs: 0.3 },
    tufts: 44000,
    fade: 0.6,                              // a block going out of sight or into it dissolves over this long (3D-1)
    // Touch on the phone in 3D (docs/features/battle-v3-3d.md §10): each two-finger touch locks to zoom, turn or tilt.
    // two fingers (II.rts.touch3d.twoFinger): moved together, up or down, by tiltLock, `tiltOver` times as much as apart and as
    // sideways: a tilt; else apart by pinchLock (a pinch) or round by rotateLock degrees (a twist), whichever is more by rotateVsZoom
    touch: { drag: 8, hold: 380, double: 320, pinchLock: 14, rotateLock: 3, tiltLock: 22, tiltOver: 1.2, rotateVsZoom: 0.75,
      twist: 1, tilt: 0.0035 },                // (twist: the field turns with the fingers, 1:1)
    // 3D-3a, the horizon (docs/features/battle-v3-3d.md §9a). The haze is distance: none within `clear` px of the eye,
    // then 1 − e^(−d / `haze`) (all of it by `full` of that), in `steps` dithered steps toward the sky's horizon colour.
    // The sky in `bands` bands from its horizon colour (the theme's top stop paled by `pale` toward `paleTo`) to its top
    // stop over `span` radians up; the sun a disc of `sun` radians with a ring of glow out to `glow` of it; `clouds`
    // of the theme's sky drifting `drift` px a second, `cloudAt` px off, between `cloudUp` radians up, each art px `cloudPx`
    // world px.
    sky: { bands: 96, span: 0.55, pale: 0.62, paleTo: '#e9eef0', sun: 0.022, glow: 3.2, clouds: 9, cloudAt: 90000, cloudUp: [0.05, 0.2], cloudPx: 120, drift: 60 },
    haze: { clear: 2500, haze: 24000, steps: 96, full: 0.92 }, hazeUp: 9000,   // (the land gone by ~5 km: the user, 2026-11-28 — too far out read as empty)
    // The land past the field (and past the rules' grid, `out` px beyond its edge), for the eye only: rings of squares
    // `rings` [cell, out to] px from the field's middle, each ring's edges with a skirt `skirt` px down (no crack shows);
    // its relief by land (`relief`: [rolling px, its scale px], from `ramp` px past the grid to full by twice that; ridges
    // `ridge` [height px, scale px] for hills and scrub, beyond `ridgeFrom` px); its woods (`wood`: [share of the land, raised
    // px] by land) raised as masses, their noise at `woodScale` px; `villages` [least, most] far villages `villageAt`
    // [near, far] px from the field's middle, each of `houses` [least, most], its fields about it (`fields`: within [px of
    // it, its edge ragged by px], strips [long, wide] px, that share of them sown and the rest grass, on flat ground only —
    // the user, 2026-11-25: fields everywhere and up the hills "looks very bad"); `lone` [how many, out to px] lone trees past the rules' grid (none on sand). The
    // camera keeps `eyeRoom` px over the far land's highest about it (its squares are coarse).
    land: { rings: [[1200, 42000], [4800, 110000]], skirt: 600, ramp: 1500, eyeRoom: 30,
      villages: [2, 3], villageAt: [8000, 42000], houses: [6, 12], lone: [240, 30000], fields: [1700, 700, 720, 200, 0.55],
      // (the trees by the field's cover, 3D-3b: each kind's share of the woods' trees; the woods' spacing px)
      trees: { grass: { oak: 6, olive: 1 }, forest: { oak: 1 }, scrub: { olive: 2, cypress: 1 }, sand: {} }, spacing: { grass: 34, forest: 28, scrub: 40 },
      relief: { grass: [140, 9000], forest: [110, 9000], scrub: [240, 8000], sand: [90, 3000] },
      ridge: [900, 38000], ridgeFrom: 22000, woodScale: 5200,
      wood: { grass: [0.3, 260], forest: [0.62, 300], scrub: [0.22, 160], sand: [0, 0] } },
    // The field's set pieces (3D-3b, battle-rts-3d-pieces.js): `n` [least, most] a field from its cover's menu; a track
    // on `track.chance` of fields by cover, `w` px to each side; the brook `w` px to each side; crop fields [long, wide]
    // px, `cropsMost` at most; a forest's clearing [long, wide] px.
    pieces: { n: [3, 5], track: { chance: { grass: 0.38, forest: 0.38, scrub: 0.25, sand: 0.25 }, w: 26, span: 9 }, brook: { w: 11 }, crops: [520, 320], cropsMost: 2, clearing: [300, 200],
      // the near land (the band `out` [near, far] px past the field's edges): `hedges` [least, most] hedgerows of
      // `hedgeLen` [least, most] px along the field; a farmstead with a crop field on grass and scrub; `rocks` [least,
      // most] rock fields; a standing stone on `stone` of fields
      near: { out: [250, 1600], hedges: [2, 4], hedgeLen: [400, 700], rocks: [1, 2], stone: 0.25 } },
    // The terrain pieces redone (land battle graphics, slice B, 2026-12-21; `on` false: as before, to compare): the
    // oasis sunk `hollow` px into the land for the eye, its floor flat out to `floor` × its pool's radius, the hollow
    // gone by `reach` ×, `palms` [least, most] about it, reeds at its water's edge, a well and mud-brick walls; the bare
    // ground's edge ragged; a dune's light `dune` of a slope's; rocks, ruins, logs, stumps and the standing stone built.
    gfx: { on: true, oasis: { hollow: 12, floor: 1.3, reach: 2.8, palms: [8, 20], reeds: 30 }, dune: 0.5,
      // (docs/features/Implemented/battle-obstacles.md: the grass painted a meadow — stands of tall straw grass,
      // short green, trodden paths, flowers in drifts, wind in it —, and how dark the clouds' shadows drifting over it are)
      // (which grass grows where: the land's, data-battle-rts-lands.js)
      meadow: true, clouds: 0.17 },
    // The country round the field (docs/features/land-battle-country.md; battle-rts-country.js, -3d-country.js,
    // -2d-country.js), for the eye only: its buildings `band` [near, far] px past the field's edges (2D: `band2d`, in the
    // land below your edge and past the enemy's), its fields `plots` (2D `plots2d`) — each [long, wide] `plot` px (2D ×
    // `scale2d`) —, a village of `village` [least, most] houses, a town of `town` once the field is `townAt` px long or
    // more, `farms` [least, most] farmsteads each of `fields` [least, most] fields; a house's size by its kind (`sizes`:
    // [[long], [deep], [to the eaves]] px — a man ~29 px tall). Far off, on as many sides as its land has (data-battle-rts-lands.js) by the seed,
    // mountains rising `from` px past the field's edge over `rise` px to [least, most] px high (a desert's mesas `mesa`).
    // How each people builds and farms (by the campaign map's town style, TOWN_CULTURES): its fields' layout (grid,
    // hedged, strips, gardens, pasture), what rings its yard and its fields (stone, mud, fence, hedge, none), its trees
    // (olive, fruit, vines, palm, oak), its shrine, its walls' and roofs' make.
    country: { band: [500, 2600], scale3d: 2.2, plots: [800, 4400], band2d: [40, 340], plots2d: [24, 392], scale2d: 0.55,
      // (the open country between them, × its land's shares — data-battle-rts-lands.js wild —: `fields` clusters of fields
      // nobody lives on, `lines` of trees along old hedges, `clumps` of them, `lone` ones — at most `most` trees —, `flocks`)
      wild: { fields: 8, lines: 30, clumps: 80, lone: 90, most: 2000, flocks: 5 },
      village: [9, 14], town: [18, 26], townAt: 5000, farms: [2, 4], fields: [3, 6], plot: [[300, 560], [190, 360]],
      sizes: { house: [[46, 62], [34, 42], [27, 33]], thin: [[34, 42], [32, 40], [30, 36]], block: [[40, 54], [36, 46], [32, 40]],
        hut: [[42, 54], [42, 54], [14, 18]], longhouse: [[92, 124], [34, 40], [15, 18]], domehouse: [[40, 50], [38, 46], [28, 32]],
        steep: [[40, 50], [34, 40], [22, 27]], mapalia: [[56, 70], [24, 30], [8, 10]], wagontent: [[32, 40], [32, 40], [11, 13]],
        earthroof: [[40, 52], [36, 44], [24, 28]], blacktent: [[60, 78], [30, 38], [6, 8]], shed: [[54, 72], [28, 34], [18, 22]] },
      mountains: { from: 14000, rise: 15000, h: [3800, 9000], mesa: [800, 1700] },
      styles: {
        roman:       { fields: 'grid',    yard: 'stone', edge: 'stone', trees: 'olive', shrine: 'tomb',     walls: 'plaster', roof: 'tile' },
        hellenistic: { fields: 'grid',    yard: 'stone', edge: 'stone', trees: 'olive', shrine: 'herm',     walls: 'plaster', roof: 'tile' },
        macedonian:  { fields: 'grid',    yard: 'stone', edge: 'stone', trees: 'olive', shrine: 'herm',     walls: 'plaster', roof: 'tile' },
        pontic:      { fields: 'grid',    yard: 'stone', edge: 'hedge', trees: 'fruit', shrine: 'herm',     walls: 'plaster', roof: 'shingle' },
        punic:       { fields: 'grid',    yard: 'mud',   edge: 'stone', trees: 'olive', shrine: 'stele',    walls: 'plaster', roof: 'flat' },
        iberian:     { fields: 'grid',    yard: 'stone', edge: 'stone', trees: 'olive', shrine: 'stone',    walls: 'plaster', roof: 'flat' },
        illyrian:    { fields: 'grid',    yard: 'stone', edge: 'stone', trees: 'vines', shrine: 'cairn',    walls: 'stone',   roof: 'thatch' },
        caucasian:   { fields: 'grid',    yard: 'stone', edge: 'stone', trees: 'vines', shrine: 'cairn',    walls: 'stone',   roof: 'earth' },
        egyptian:    { fields: 'strips',  yard: 'mud',   edge: 'none',  trees: 'palm',  shrine: 'shrine',   walls: 'mud',     roof: 'flat' },
        parthian:    { fields: 'gardens', yard: 'mud',   edge: 'mud',   trees: 'fruit', shrine: 'altar',    walls: 'mud',     roof: 'flat' },
        arab:        { fields: 'gardens', yard: 'none',  edge: 'none',  trees: 'palm',  shrine: 'cairn',    walls: 'felt',    roof: 'felt' },
        numidian:    { fields: 'strips',  yard: 'hedge', edge: 'none',  trees: 'olive', shrine: 'tumulus',  walls: 'felt',    roof: 'felt' },
        gallic:      { fields: 'hedged',  yard: 'fence', edge: 'hedge', trees: 'fruit', shrine: 'stone',    walls: 'wattle',  roof: 'thatch' },
        germanic:    { fields: 'hedged',  yard: 'fence', edge: 'fence', trees: 'fruit', shrine: 'post',     walls: 'planks',  roof: 'thatch' },
        dacian:      { fields: 'hedged',  yard: 'fence', edge: 'fence', trees: 'vines', shrine: 'post',     walls: 'planks',  roof: 'shingle' },
        steppe:      { fields: 'pasture', yard: 'fence', edge: 'none',  trees: 'none',  shrine: 'kurgan',   walls: 'felt',    roof: 'felt' },
      } },
    // The brook's water (battle-rts-3d-water.js; the user, 2026-11-28: "the water should sit inside that depression…
    // animated"): a surface in the channel, `terrain.brook.water` px below its banks' top, sampled every `step` px along
    // the course; its pattern carried `flow` px/s along it, in `fps` steps a second; the ground's mesh cut `fine` times finer
    // about the channel (the rules' exact heights). Frozen, the ice is the ground's own (painted by the ground).
    water: { fine: 4, step: 24, flow: 40, fps: 10 },
    // The weather in 3D (3D-3c-i, battle-v3-3d.md §9f; battle-rts-3d-sky.js, -ground.js, -weather.js). `skies`: each
    // weather's sky over the time of day's — its top colour mixed in by `k` (its horizon the 2D's WEATHER_LOOKS.hazeRgb),
    // the light's multiplier, the haze's [clear, reach] px in place of `haze`'s, whether the sun shows, its clouds'
    // kind (II.scene.cloudConfig's sky; none: no clouds, they'd be lost in it). The falling weather: `n` drops, flakes or
    // grains by weather in a box `box` [across, up, across] px about the eye, wrapping as it moves, falling at the 2D's
    // speeds and slants (weather-fx.js LOOKS); drops splash on the ground within `splash` px of the eye; `banks`: fog's
    // (a blizzard's, a sandstorm's) low banks — how many, each [wide, tall] px, lying [near, far] px off, drifting
    // `drift` px/s. `lightning`: a storm's strikes every [least, most] s, the bolt shown `frames` frames, the land lit
    // `flash` times. `snowRate`: falling snow whitens the field by this much cover a minute (a blizzard twice).
    weather: {
      skies: {
        overcast:  { top: '#8a929c', k: 0.85, mul: [0.9, 0.9, 0.92], haze: [2200, 16000], sun: false, clouds: 'overcast' },
        rain:      { top: '#6e7882', k: 0.9, mul: [0.84, 0.86, 0.9], haze: [1800, 12000], sun: false, clouds: 'overcast' },
        storm:     { top: '#3e4654', k: 0.95, mul: [0.7, 0.72, 0.8], haze: [1200, 8000], sun: false, clouds: 'storm' },
        fog:       { top: '#c4c8c6', k: 1, mul: [0.9, 0.9, 0.9], haze: [400, 2400], sun: false, clouds: null },
        snow:      { top: '#aeb6c0', k: 0.9, mul: [0.92, 0.93, 0.96], haze: [1600, 11000], sun: false, clouds: 'overcast' },
        blizzard:  { top: '#c0c6cc', k: 1, mul: [0.9, 0.91, 0.94], haze: [600, 3400], sun: false, clouds: null },
        heat:      { top: '#9ab4d4', k: 0.55, mul: [1.04, 1.02, 0.96], haze: [2500, 20000], sun: true, clouds: 'none' },
        sandstorm: { top: '#b89258', k: 1, mul: [1.0, 0.92, 0.8], haze: [500, 3000], sun: false, clouds: null },
      },
      // (a drop's streak: this much of the 2D look's length — a drop, not a line — the user, 2026-11-28; from high up the
      // thick weathers' haze thins to `hzMin` of itself, never to the clear sky's)
      drop: 0.3, hzMin: 0.8,
      box: [1800, 1100, 1800], n: { rain: 6000, storm: 9000, snow: 4000, blizzard: 7000, sandstorm: 4200 }, splash: 600,
      banks: { n: 12, size: [2600, 240], at: [500, 3000], drift: 14 },
      lightning: { every: [5, 11], frames: 3, flash: 1.6 },
      snowRate: 0.08,
    },
    // The battle's life in 3D (3D-3c-ii, battle-rts-3d-fx.js): the 2D effects' pool stood in the world; a charge's shake
    // moves the eye's target by `shake` of its distance a px of the 2D's shake; an ability's emblem `emblemUp` px over the
    // unit's rear, bobbing `bob` px; the cheer's sparks and the banner as the 2D look lays them.
    fx: { shake: 0.004, emblemUp: 22, bob: 1.5 },
    // The land battle's look (docs/features/battle-v3-3d.md §9l; battle-rts-3d-sky.js, -aa.js; the 2D field's light,
    // battle-rts-2d-weather.js). Each hour: its sky's `top` overhead, `mid` and `hor` at the horizon (the haze's colour too),
    // in `bands` whole bands with dithered edges over `span` radians; the sun's light on the land, `key` (flat ground and
    // all that stands), `shade` the tint a slope turned from it takes, `relief` how much a slope turned to it or from it
    // tells. `lands`: by the field's cover (sand, scrub) and a winter, each colour pulled toward its own by `k`, the key
    // light and the relief multiplied. Under a weather's sky (`weather.skies`), `dull` the relief and shade it leaves. The haze: as `haze`
    // above, its own. The clouds: `n` [least, most] flat pixel clouds round the field `at` px off, between `up` radians up,
    // each [wide, tall] art px; an art px `px` screen px (whole), stratus under grey skies.
    look: {
      bands: 96, span: 0.5,
      haze: { clear: 2000, haze: 21000, steps: 96, full: 0.94 },
      hours: {
        day:    { top: '#3a6cb8', mid: '#7aa4d2', hor: '#cbdce4', key: [1.05, 1.03, 0.97], shade: [0.84, 0.9, 1.06], relief: 1.5 },
        bright: { top: '#2c62c0', mid: '#6e9cd6', hor: '#d0e0e8', key: [1.09, 1.07, 1.01], shade: [0.86, 0.92, 1.06], relief: 1.4 },
        golden: { top: '#4a70b0', mid: '#c2ccd0', hor: '#f4d29a', key: [1.12, 0.98, 0.8], shade: [0.76, 0.82, 1.02], relief: 1.8 },
        dawn:   { top: '#44528a', mid: '#a49ab8', hor: '#f0d0b4', key: [0.94, 0.88, 0.88], shade: [0.78, 0.84, 1.04], relief: 1.7 },
        dusk:   { top: '#2a2a52', mid: '#8a5e7c', hor: '#eea46c', key: [0.98, 0.8, 0.72], shade: [0.68, 0.7, 0.96], relief: 1.8 },
        eerie:  { top: '#48605e', mid: '#88a096', hor: '#c8d6c6', key: [0.88, 0.94, 0.9], shade: [0.86, 0.96, 0.96], relief: 1.2 },
      },
      lands: {
        sand:   { top: ['#5a7ab0', 0.3], mid: ['#b4bcc0', 0.4], hor: ['#e8d8b4', 0.55], key: [1.04, 1.01, 0.95], relief: 0.85 },
        scrub:  { mid: ['#a8b8c4', 0.2], hor: ['#e4dcc4', 0.3], key: [1.02, 1, 0.97] },
        winter: { top: ['#7a8ca8', 0.4], mid: ['#b4c0cc', 0.4], hor: ['#e2e8ec', 0.5], key: [0.97, 0.99, 1.04] },
      },
      dull: { overcast: [0.8, 0.5], rain: [0.7, 0.4], storm: [0.8, 0.4], fog: [0.4, 0.2], snow: [0.7, 0.4], blizzard: [0.4, 0.2], heat: [1, 1], sandstorm: [0.5, 0.3] },
      clouds: { n: [7, 11], at: 90000, up: [0.035, 0.15], size: [[56, 130], [9, 20]], px: 2, drift: 60 },
    },
  },
  // Each people's built road (the campaign's region.road; the annexation cutscene lays the same stones, cutscene-annex.js):
  // paved in its own stone with joints between kerbs, or gravelled between timber kerbs — by the great power's key, a
  // minor's by its culture. A battle on a region with a road always has the road across its field, drawn so.
  roads: {
    byKey: {
      rome:     { paved: true, stone: ['#868890', '#7a7c84', '#92949a', '#80828a'], joint: '#4e5058', kerb: '#b4b0a6' },   // basalt
      carthage: { paved: true, stone: ['#c4a272', '#b89666', '#cfae7e', '#bc9a6a'], joint: '#7e5e3a', kerb: '#dcc496' },   // sandstone
      egypt:    { paved: true, stone: ['#dccfae', '#d0c3a2', '#e6dabc', '#d6c9a8'], joint: '#a0906a', kerb: '#eee4ca' },   // limestone
      macedon:  { paved: true, stone: ['#b4ac9c', '#a8a090', '#c0b8a8', '#aea696'], joint: '#726a5a', kerb: '#d6cebe' },
      pontic:   { paved: true, stone: ['#aaa494', '#9e9888', '#b6b0a0', '#a49e8e'], joint: '#6a6454', kerb: '#ccc6b4' },
      gaul:     { paved: false, stone: ['#b0a080', '#a09070', '#c0b090', '#988866'], joint: '#6a5034', kerb: '#6a5034' },   // gravel in timber
      parthia:  { paved: false, stone: ['#ccb890', '#bca880', '#d8c49c', '#b4a078'], joint: '#a89068', kerb: '#a89068' },   // the royal road
    },
    byCulture: { italic: 'rome', punic: 'carthage', numidian: 'carthage', greek: 'macedon', celtic: 'gaul', germanic: 'gaul', iberian: 'gaul', illyrian: 'gaul', dacian: 'gaul', eastern: 'parthia', egyptian: 'egypt' },
  },
  // The ground in the rules (docs/features/battle-v3-3d.md §5, stage 3D-1: battle-rts-terrain.js): a 3D battle's only —
  // a 2D battle (the phone's) has none and fights as before (the user, 2026-11-25). Starting values, for the balance pass.
  //   field: the field `field` times as big each way, the armies deploying in its middle as on the 2D one (each side's
  //     front and zone moved in by the room added, its lines' share of the depth divided); the heights on a grid of
  //     `cell` px from `out` px past its edges. 13 px a metre.
  //   outer: past the field's edges the land goes on — no ring of mountains (the user, 2026-11-25: "it makes it look like
  //     an arena"): rolling ground (`roll` of the ±5 m, reached `ramp` px out) and a few broad hills, `hills` [least, most],
  //     each radius `r` and height `h` [least, most] px, on a side picked by the seed, `past` [least, most] px out beyond
  //     the point where it would reach into the field more than `reach` of its radius; the land lost in the haze from `haze`
  //     of the way out to the grid's end.
  //   kinds: each battle's ground by its terrain (anything else: a meadow): rolling ground (`roll`: how much of the
  //     ±5 m), domes [x, y, radius, height] (px, on the 3,600 × 1,800 field the armies deploy on, the side holding the
  //     ground on its right: mirrored for the other), woods [x, y, radius] (`room`: those in the room added), lone trees.
  //     Each placed again a little by the battle's seed.
  //   height (T1): the slope between two blocks fighting, against `grade` (a rise of grade px a px: full), makes the higher's
  //     blows worth up to `melee` more and the lower's as much less; a charge down the slope it runs lands up to `charge`
  //     harder, up one as much softer; a missile reaches up to `reach` further from `span` px higher (less from below);
  //     marching up a slope of `grade` is `up` slower, down it `down` faster.
  //   wood (T2): foot at `foot`, horse and beasts at `horse` of their pace; no charge lands into a wood or out of one;
  //     no `forms` in one; missiles into one strike at `arrows`.
  //   sight (T3), looked at every `every` s: an enemy block is seen within `spot` px of one of yours, while it fights and for
  //     `reveal` s after it fought or shot, and — out of a wood — when one of yours sees it over the ground (a man's eye
  //     `eye` px up at both ends, the ground looked at every `step` px between). What a side can't see its missile men
  //     don't shoot at.
  terrain: {
    field: 2, cell: 32, out: 4800, metre: 13,
    outer: { roll: 0.8, ramp: 1500, hills: [2, 4], r: [800, 1600], h: [120, 380], past: [0, 1400], reach: 0.4, haze: 0.35 },
    kinds: {
      meadow: { roll: 0, domes: [], woods: [], room: [], lone: 0 },
      plain: { roll: 1, domes: [], woods: [[2420, 1560, 190]], room: [[-700, -300, 300], [4300, 2300, 340]], lone: 46 },
      hill: { roll: 1, rough: 0.34, domes: [[2350, 900, 1150, 270], [950, 420, 520, 110], [-900, 2100, 900, 160]],
        woods: [[3050, 480, 320], [520, 1500, 260]], room: [[4400, -400, 420], [-1100, 600, 380]], lone: 22 },
      forest: { roll: 0.7, domes: [], woods: [[2050, 360, 340], [2950, 1260, 430], [850, 1460, 370], [480, 260, 270], [1620, 1660, 250]],
        room: [[3600, -500, 480], [-800, 2200, 460], [4500, 2300, 400]], lone: 30 },
      // (a river crossing, 3D-3d: the river itself below, `river`; its banks rolling, a wood or two off the water)
      river: { roll: 0.6, domes: [], woods: [[700, 300, 260], [3000, 1560, 300]], room: [[-600, 2200, 360], [4300, -300, 340]], lone: 26, river: true },
      // (a desert, 3D-3d R5: its dunes below, `dunes` — the rules' heights; a shore, R4: the sea along the landing
      // side's edge, `shore`, the land behind the beach gently rolling, a wood inland on the holder's side)
      desert: { roll: 0.25, domes: [], woods: [], room: [], lone: 0, dunes: true },
      shore: { roll: 0.5, domes: [], woods: [[3050, 420, 280]], room: [[4300, 2200, 360]], lone: 18, shore: true },
    },
    // The desert's dunes (3D-3d R5, docs/features/battle-v3-3d.md §9i): long ridges across the wind — the wind within
    // `wind` rad of the line between the armies, either way by the seed —, one every `period` [least, most] px, `h`
    // [least, most] px high, a gentle windward side and a steep lee over the last `lee` of each, their line wavering
    // `warp` px, and flat pans between where the land's noise falls under `pans`. In the rules' grid: the slope rules read
    // them as hills (pace, blows, a charge, sight), and the mesh draws them. No slowing on sand (the 2D has none).
    dunes: { wind: 0.35, period: [620, 820], h: [40, 100], lee: 0.36, warp: 180, pans: 0.36 },
    // The shore (3D-3d R4): the sea along the landing side's edge — the side not holding the ground. Its waterline
    // `inland` px behind that side's front line (its first line stands on the sand, the lines behind it in the shallows),
    // slanting `slant` px a px either way by the seed and wavering `wobble` [px, over px]; a beach rising `rise` px a px
    // for `beach` px, the land's own heights blended in by `blend` px from the water; the sea's floor falling to `wadePx`
    // px under the water over `wadeW` px — the shallows a block may wade, to `wade` of the rules' depth at their limit —
    // and `drop` px a px beyond, to `floor` px: deep water, a wall no block enters (a beaten landing's routers reaching it
    // have gone aboard). The water's level `level` px on the rules' heights. The field ends `strip` px past the shallows on
    // that side: no room is added behind the landing (the user, 2026-11-29: the sea the back of the playable area, not half
    // of it), so the field is the land, the beach, the shallows and that strip of the deep.
    // (The user, 2026-11-29: no part of the playable area in the water — the sea is behind it. So the waterline lies
    // `inland` px behind the landing's front, room for its whole army on the sand; the sand `beach` px broad; no block goes
    // past `wall` px out from the waterline (less than nothing: it stops short of the water); and the field ends `strip` px
    // out to sea, where the ships lie.)
    // (Third look: every block before the boats — `wall` up the sand ahead of their bows, 90 px short of the water; more
    // sand behind the front; and a landing army deeper than that is moved up the beach as one: battle-rts-terrain.js begin.)
    shore: { inland: 700, slant: 0.04, wobble: [50, 1500], beach: 790, rise: 0.025, blend: 1350, wall: -90, wadeW: 520, wade: 0.5, wadePx: 9, drop: 0.12, floor: 50, level: -6, strip: 210 },
    // The river (3D-3d, docs/features/battle-v3-3d.md §9i; the user: three crossings): across the field between the two
    // deployment grounds, winding `wind` of the field's width either way about its middle, `pts` points over `span`
    // field-heights (lost in the haze each way), half-width `hw` [least, most] px (rain swells it `swell` × WEATHER_LOOKS
    // .water), its bed `bed` px deep, its banks `bank` px wide, its water `water` px below the banks' top, frozen ice
    // `ice` px below them. Its crossings: the track's bridge at the field's middle (± `bridgeAt` px along the river), a wide
    // one, `bridgeHw` px to each side of the track (a block crosses it as one; the brook's is the track's breadth), the
    // track fanning out to the deck's breadth over its last `fan` px, and a ford `fordAt` [least, most] px either side of
    // it, each `fordLen` px long, where the bed rises to `ford` of the depth (+ `fordWet` × the rain's water) and the banks
    // slope down `fordRamp` px more gently; the track runs straight and square through the bridge, its joins to the route
    // rounded `bend` px, the deck level with a flat platform `embankFlat` px long at each end and the land banked up to
    // it over `embank` px beyond (`embankSide` beside); everywhere
    // else the water and its banks are a wall no block enters at all (`deepAt`: the depth a ford never passes).
    river: { wind: 0.045, pts: 40, span: 18, hw: [30, 52], swell: 0.22, bed: 48, bank: 18, water: 10, ice: 8,
      bridgeAt: 240, bridgeHw: 90, fan: 260, bend: 140, embank: 160, embankSide: 48, embankFlat: 60,
      fordAt: [520, 900], fordLen: 360, ford: 0.28, fordWet: 0.2, fordRamp: 50, deepAt: 0.45,
      // (slice B, 2026-12-21 — the user: the river ran straight up a hill —: its valley. The land falls to the water: flat
      // at the river's level `flat` px past its banks, rising to the land's own by `out` px from its middle; its level the
      // rolling ground under its course smoothed over `smooth` px each way, so it lies level or steps down gently; the
      // brook's the same past the field's edge only (`brook` [flat, out] px; in the field it runs as it always did).
      // Past the rules' grid each channel shallows out to the land between `fade` [from, to] px short of the grid's end,
      // where the far land carries its water on. `on` false: as before)
      valley: { on: true, flat: 140, out: 1400, smooth: 1800, brook: [60, 700], fade: [1500, 300] } },
    // In the water (R2): foot at (1 − `foot` × depth) of its pace, horse and beasts at (1 − `horse` × depth); a block
    // standing in it strikes at `blows`; no charge lands from it or into it; none of `forms` in it.
    water: { foot: 0.5, horse: 0.6, blows: 0.85, forms: ['phalanx', 'testudo', 'shieldwall'] },
    // An oasis's pool on sand (the user, 2026-12-21: it slows men as other water does): on `chance` of fields, radius `r` px,
    // `reach` × that kept clear about it (its grove), `depth` in its middle, nothing at its rim; the flattest of `tries` spots
    pool: { chance: 0.85, r: 90, reach: 2.8, depth: 0.8, tries: 12 },
    jitter: 160,
    // What lies on the field and shapes where an army goes (docs/features/Implemented/battle-obstacles.md, battle-rts-obstacles.js).
    // Rough ground crossed at `foot` and `horse` of the pace, none of `forms` in it; each piece's half length and half
    // breadth [least, most] px; laid about the field's middle: `across` px off it toward either army, `corridor` and
    // `strip` along the lines, `gap` px left between two pieces (a block of 30 goes through the least), a piece out by
    // each wing on `wing.chance` of fields. What of them lies on a field is its land's (data-battle-rts-lands.js); `fields`: by
    // the field's kind, `across` from its middle (a river's: from its water) and how many pieces go out on the wings.
    obstacles: { on: true, foot: 0.55, horse: 0.35, forms: ['phalanx', 'testudo', 'shieldwall'],
      kinds: {
        crag: { solid: true, hl: [85, 125], hw: [52, 72] }, ruin: { solid: true, hl: [80, 95], hw: [46, 54] },
        windfall: { hl: [120, 165], hw: [34, 44] }, stones: { hl: [95, 135], hw: [55, 80] }, hedge: { hl: [150, 210], hw: [14, 17] }, wall: { hl: [140, 200], hw: [10, 12] },
        vines: { hl: [130, 180], hw: [48, 66] }, ditch: { hl: [170, 230], hw: [17, 21] }, thorn: { hl: [90, 130], hw: [42, 62] }, wagons: { hl: [100, 130], hw: [36, 44] }, wreck: { hl: [96, 112], hw: [36, 42] },
      },
      fields: { plain: { wings: 1 }, hill: { wings: 2 }, forest: { wings: 2 }, river: { across: [240, 480], wings: 1 }, desert: { wings: 2 }, shore: { wings: 1, wreck: 0.7 } },
      across: [0, 190], corridor: [230, 380], strip: [240, 560], gap: [280, 380], wing: { chance: 0.8, along: [900, 1300], across: [200, 560] },
      // (one by the ground's holder's front on `chance` of fields: an end of its line may rest on it)
      end: { chance: 0.6, off: [-20, 120], along: [560, 1000] } },
    // copses (3D-3b): small woods of the field's own, `n` by its cover, radius `r` [least, most] px, off the strip the
    // armies meet on (`clear` px either side of the field's middle) or `past` [least, most] px beyond the field's edge
    copses: { n: { grass: 3, forest: 4, scrub: 2 }, r: [110, 170], clear: 900, past: [250, 900],
      // (the near land: `near.n` bigger woods by cover, radius `r`, `past` px beyond the field's edges)
      near: { n: { grass: 3, forest: 6, scrub: 3 }, r: [200, 380], past: [300, 1600] } },
    // the brook (3D-3b): on `chance` of fields with a cover that isn't arid, `pts` points over `span` field-heights (its
    // course from far past one edge to far past the other, lost in the haze), half-width `hw` [least, most] px about which
    // it wavers, its bed `bed` px deep, its banks `bank` px wide; its water `water` px below the banks' top; frozen, its
    // ice `ice` px below them is the ground (the men walk over it); in a campaign's winter it is frozen where that
    // much snow lies on the field (`iceSnow`: the share the field's snowy ground starts at, battle.js)
    brook: { chance: 0.45, pts: 40, span: 18, hw: [20, 30], bed: 24, bank: 14, water: 8, ice: 8, iceSnow: 0.3 },
    // the track (3D-3b): on `chance` of fields by cover, found over the land's heights on a grid of `cell` px (a step
    // `slopeK` times dearer per unit of rise; a brook crossing `ford` dearer), kept to `pts` points with `far` each way run
    // on `span` field-lengths into the haze; `hw` px to each side
    // on `span` field-lengths into the haze; `hw` px to each side; a bridge where it crosses the brook, its deck `bridge` px
    // past the banks
    track: { chance: { grass: 0.38, forest: 0.38, scrub: 0.25, sand: 0.25 }, cell: 160, slopeK: 14, ford: 1200, pts: 56, far: 5, span: 9, hw: 26, bridge: 12 },
    height: { grade: 0.25, melee: 0.2, charge: 0.3, span: 260, reach: 0.25, up: 0.3, down: 0.1 },
    wood: { foot: 0.75, horse: 0.5, arrows: 0.6, forms: ['phalanx', 'testudo', 'shieldwall'] },
    sight: { every: 0.25, spot: 420, reveal: 10, eye: 26, step: 80 },
  },
  // Each class's block and pace: `files` across its front for ten men (ranks follow from its men; more men
  // drawn, more files), the gaps between files and ranks (engine v2's spacing, BATTLE_FORMATION_SPACING:
  // the lines the user approved), walk and run, turn, and how fast it gets up to speed.
  cls: {
    heavy: { files: 4, fileGap: 17, rankGap: 15, walk: 40, run: 80,  turn: 60, accel: 60 },
    light: { files: 5, fileGap: 20, rankGap: 18, walk: 45, run: 90,  turn: 75, accel: 70 },
    cav:   { files: 5, fileGap: 20, rankGap: 21, walk: 60, run: 200, turn: 90, accel: 120 },
    arc:   { files: 5, fileGap: 18, rankGap: 21, walk: 42, run: 84,  turn: 75, accel: 70 },
    // a people's beasts (the war elephants, docs/features/battle-v3-specials.md E1–E2): its beasts abreast, a body's
    // breadth between them, one rank; drawn one for one (not scaled as men are); a horse's pace (× its special's
    // `speed`, 0.55), slow to start and to turn
    beast: { files: 3, fileGap: 38, rankGap: 24, walk: 60, run: 200, turn: 40, accel: 55 },
  },

  // ── Stage 3: the fight (§5f–5i). Engine v2's numbers where it has them (BATTLE_SIM_V2, data-units-combat.js
  // §13g), each blow its formula (COMBAT_CONSTANTS), the army's morale MORALE's (§13f). ──────────────────────
  // Every `every` steps a combat tick: each contact's blows, the nerve, the army's morale. `pace`: the share of a
  // blow struck a combat tick of `v2Tick` s (engine v2 struck 0.12: whole battles of 20 v 20 were over in ~35 s
  // here; 0.019 gives the 2–3 minutes of §9's decision 3, measured: scripts/rts-bench.js); the nerve's terms and
  // the army's morale clock run at it too, so the whole fight stretches alike. `roll`: a contact's blows × 1 ± roll / 2.
  combat: {
    // (0.019 with blocks as boxes; 0.014 with the men as bodies, whose fronts crowd and whose charges carry home —
    // scripts/rts-bench.js, §15; 0.0105 with lines that bend, nearly every front man fighting, §16)
    every: 8, pace: 0.0105, v2Tick: 0.44, roll: 0.4,
    face: { flank: 1.25, rear: 1.5 },        // blows struck on a flank / from behind
    moreFaces: 0.1,                          // a block struck on more faces than one takes × (1 + this a face more)
    dealt: { shaken: 0.9, wavering: 0.8 },   // what a shaken / wavering block's blows are worth
    // A charge: each man coming on at `speed` of his run pace or faster who meets his first foe strikes once,
    // (attack + charge)'s blow (battle-rts-men.js), his block not wavering; foot run their last `closeAt` px in. Its impact
    // kills at most `kills` of the block's men at full strength, in one charge (nerve.chargeWindow s): a charge is shock,
    // not slaughter — it breaks a block by its nerve, the killing comes after (the user, 2026-12-01: one charge from behind
    // killed 5–6 of 10 riders; a horse block stands one rank deep, so "its first rank" was all of it). The beasts and the
    // kontos (the specials') keep their own.
    charge: { speed: 0.6, closeAt: 90, kills: 0.2 },
    // Heavy foot on heavy foot (§24): the struck man's defence counts `defence` of itself (every other blow: half,
    // COMBAT_CONSTANTS.defenceVsAttackWeight) and the blow is worth × `blow`. Their defence, as high as their attack, left
    // a point or two a blow: two fresh Roman blocks fought 11 minutes (the user, 2026-12-19: "far too long to resolve").
    // Fighting heavy foot it loses `lossK` nerve a man in place of nerve.lossK: it breaks with two thirds of its men down, not
    // four fifths (at 1.7, half: whole battles came out under the user's 3 minutes). Against anything else — horse, light
    // foot, arrows — heavy foot is as it was.
    heavy: { defence: 0.25, blow: 1.3, lossK: 1.5 },
  },
  // A block's nerve, 0–100 (v2's cohesion, per combat tick at the pace): a man lost costs lossK × 100 / its
  // men at the start; struck on more faces than one, each tick a face more; a charge (a horse's, or anyone's
  // into a flank or the rear), once in chargeWindow s; a neighbour within neighbourReach routing, once. It mends
  // out of the fight. Shaken under `shaken`, wavering under `wavering`, it routs at 0 — at waverBreak while
  // its army wavers. A block struck only on a flank or from behind turns to its attacker after faceDelay s.
  // Struck on a flank / from behind it loses flankPerSec / rearPerSec a second of the fight, not at the pace
  // (V3's own: at v2's 3 and 6 a tick, × the pace, a flank cost 0.13 a second and paid nothing — two blocks
  // on an enemy's front broke it as fast as one on its front and one on its flank; Total War's flank is its
  // morale's).
  nerve: {
    lossK: 1.3, flankPerSec: 0.6, rearPerSec: 1.2, moreFacesPerTick: 2, charged: 10, chargeWindow: 8,
    neighbourBroke: 8, neighbourReach: 60, recoverPerTick: 0.5, waverBreak: 15,
    shaken: 60, wavering: 35, faceDelay: 3, turnAgain: 8,      // (turned to meet one, it holds that facing turnAgain s)
  },
  // The army's morale (battle-rts-morale.js): MORALE's (§13f), but for these. Its shocks fade by `shockHalfLife` real
  // seconds — on the morale clock (combat.pace) MORALE's 2.5 lasted ~4 minutes, so every block routed stayed on its army
  // to the end, and a beaten army ran with ~40 % of its men still in formation (the user, 2026-12-06: "battles end too
  // quick"). It wavers — sheds blocks, its blocks break at nerve.waverBreak — under `wavering` (MORALE's 45).
  // The field held (docs/features/Implemented/battle-v3-ai-initiative.md B2): once the lines have met, no blow struck anywhere for
  // `held.after` s and one side `held.ratio` times the stronger (battle-rts-morale.js strength), the weaker gives up the
  // field — said `held.warn` s before (an alert). A safety net for a standoff no rule ends (the AI's own: ai.press.quit).
  army: { shockHalfLife: 20, wavering: 30, held: { after: 60, warn: 15, ratio: 1.5, most: 240 } },
  // The horse (§20). Its charge is its weapon: each rider whose speed carries him home strikes once, attack and charge,
  // at `impact` of engine v2's blow (not the melee's pace: a charge is one blow, and paced like the melee it killed under
  // 1 % of a block), × its speed's share (half at the charge's least speed, combat.charge.speed, all at a full run).
  // Then its blows in the melee carry its charge bonus, fading to nothing over `fade` s (Total War's). The nerve it costs
  // the block struck (`shock`), by the face struck, once in nerve.chargeWindow. Into foot not braced it ploughs in
  // (`plough`): `ranks` of the struck block's ranks deep (`held` when that block is fighting another already: its own
  // fight is the other side; the Wedge's point `wedge` more), never past its last rank, slowing as it goes; held `hold`
  // s, then the riders give back to a stride over `back` s (the user, 2026-11-23: "two ranks deep, the riders giving
  // back"). Spears and pikes standing in formation, struck on their front, not wavering, are braced (`brace`): the
  // impact × `take` (a Phalanx's front × `pikes`), the riders struck back by its front rank and the ranks behind that
  // reach, each `back` × his blow at the impact's weight, and their bonus lost; the shock × `shock`; no plough.
  // Charge again (§5h's cycle, ride 'again'): charged home it fights `stay` s, rides out `back` px past where it struck,
  // `wheel` degrees aside of the way it came (at most `outMax` s: crowded, it stops where it is), turns, `rearm` s, and
  // charges again — its run-up its re-arming. Off for the rest (`cycle`): charged home, the horse stays in the fight, as
  // Total War's — v2's cycle looked like a few seconds' fight and a walk back (the user, 2026-11-23).
  // In a crowded field (§20h–20i): the riders who face no one ride round the enemy (the overhang ring, §17f, as foot) —
  // `rings` deep at most, the rest held back behind; they strike with the charge, as it lands, and those who reach their
  // places within `hook` s of it knock down the men there (the corner's hook). Charge again first calls them back: it rides out once they are near their places, or
  // after `regroup` s.
  horse: {
    // (rally: out of the fight and not under fire, a horse's nerve comes back `per` a second, up to `to` — regrouped, not
    // fresh; a horse shaken under 40 came back no more — a block's own mending ~0.01 a second —, the user, 2026-12-13:
    // docs/features/Implemented/battle-v3-ai-initiative.md)
    rally: { per: 0.5, to: 60 },
    cycle: false, stay: 3, back: 200, wheel: 35, outMax: 4, rearm: 0.3, regroup: 1.2,
    impact: 0.25, fade: 10, hook: 0.6, rings: 2,
    // (fill: every rider with no man across from him takes a fighting place round the enemy, nearest first, and a Wedge
    // holds its V and fights from inside it — §20k; false: only the riders past the face's ends ride round, as before)
    fill: true, fillBlows: 0.7,   // (each rider's melee blows × this with fill: as many riders striking as before, the block's strength kept)
    swirl: [0.6, 1.4, 2.2],      // (horse on horse with fill: the places round each enemy rider, these angles (rad) either way of the line to ours)
    shock: { front: 10, flank: 20, rear: 30 },
    // (clear: how far before the riders' front rank the struck men's places are pushed while it ploughs in — a horse's
    // head and a man's body)
    // (open: a block that opens before horse — its evade trait, the Agrianians, docs/features/battle-v3-specials.md §13 A1 —
    // lets the riders in that share of a rank, no one thrown, the charge's shock × the trait's take)
    plough: { ranks: 2, held: 1, wedge: 1, open: 0.5, hold: 0.4, back: 1, clear: 16 },
    brace: { take: 0.2, pikes: 0.05, back: 1.5, shock: 0.3 },
  },
  // The kontos-bearers (the Grivpanvar, docs/features/battle-v3-specials.md §13 G1–G3, the user's 1a): their plough
  // `ranks` more than any horse's, as the Wedge's point is, and into a line of three to its back rank — it stops `last` of
  // a rank short of the block's far side, where any horse stops a whole rank short; iron bodies (`mass`: a horse's 2.5, a
  // beast's 6) that hold the dent `hold` s before reining back over `back` s; their pace × `pace` (V3's own: the special's
  // `speed` would slow engine v2's Grivpanvar too).
  kontos: { ranks: 1, last: 0.5, mass: 4, hold: 1, back: 1.2, pace: 0.85 },
  // Riders who shoot (docs/features/battle-v3-specials.md §14, the user's 1b 2b 3a 4a). Archers whose look rides
  // (`drawAs: 'cav'`: the horse archers) take the horse's body, block, turn and getting up to speed, at `pace` of its
  // pace (a tenth under: horse run them down); horse with a missile (the javelin riders) are horse. A mounted shooter
  // looses on any order, moving or not, all round him (he turns in the saddle — back over the rump as he rides away: the
  // Parthian shot), `move` as many finding their mark while he rides; skirmishing, he goes by the time an enemy needs to
  // reach him (its run × `react` s, at least the archers' `near`) and never stands for horse. A Parthian army's horse
  // archers (`refill.peoples`: the side's people) get a volley back every `refill.every` s while no enemy stands within
  // `refill.clear` px of them (Surena's camels at Carrhae).
  mounted: { pace: 0.9, move: 0.75, react: 1.3, refill: { peoples: ['parthia'], every: 4, clear: 600 } },
  // Missiles (§21, docs/features/battle-v3.md): each kind's — a bow's, a sling's, a javelin's (a block's kind from its men's look and kit:
  // UNIT_LOOKS.*.missile, UNIT_DRAW_KITS.*.arcMissile). `range`: the gap, face to face, it reaches; a volley every
  // `reload` s from a quiver of `quiver`; each man's missile finds its mark hit[0] close and hit[1] at the range's end,
  // and lands after its flight (`flight` px a second), its men loosing over `stagger` s once each has drawn (`prep` s: the
  // picture's nock and draw, the sling's whirl, the javelin's aim — the hits land as the picture's do); it strikes the man's
  // attack × `blow` (engine v2's launchArrow) × `weight` — its own weight, not the melee's pace (§21 A1) — the armour
  // of the man struck counting `armour` of itself, his shield's share (`shields`) × `shield` stopped when it strikes
  // his block's front (§21 A4). `over`: it arcs over our own men, `lofted` as many finding their mark; else it needs a
  // clear line (§21 A3). Its picture: `arc`, the arc's height a share of the distance (`cap` px at most).
  // Under fire (§21 A6): a block missiles land on, out of the fight, loses `perSec` nerve a second × its formation's
  // cover, for `window` s after a volley lands — never below `floor` by it (arrows alone shake a block, never break it).
  missiles: {
    // (a bow's and a sling's volley every 4 s, §24: at 2 s a quiver was shot empty in 50 s, before the lines had fought)
    blow: 0.38, stagger: 0.6, lofted: 0.8,
    bow:     { range: 420, reload: 4, quiver: 25, hit: [0.85, 0.55], flight: 420, prep: 0.45, weight: 0.12, armour: 0.5,  shield: 1,   over: true,  arc: 0.22, cap: 110 },
    sling:   { range: 380, reload: 4, quiver: 35, hit: [0.85, 0.55], flight: 620, prep: 0.7,  weight: 0.1,  armour: 0.33, shield: 1,   over: false, arc: 0.035, cap: 9 },
    javelin: { range: 170, reload: 2, quiver: 6,  hit: [0.9, 0.6],   flight: 330, prep: 0.55, weight: 0.24, armour: 0.2,  shield: 0.5, over: false, arc: 0.13, cap: 30 },
    // (Rome's pila, docs/features/Implemented/battle-v3-pila.md: its own heavy foot (`peoples`), one volley a battle, thrown just before
    // contact — drawn and heard as a javelin; on landing the block struck loses `shock` nerve (not the unshaken) and fights
    // `pin.secs` s at `pin.defence` of its defence, the bent pila hanging in its shields)
    pila:    { range: 120, reload: 2, quiver: 1,  hit: [0.9, 0.7],   flight: 360, prep: 0.5,  weight: 0.5,  armour: 0.2,  shield: 0.25, over: false, arc: 0.1, cap: 24,
      shock: 8, pin: { secs: 10, defence: 0.7 }, peoples: ['rome'] },
    // (a people's bolt, the Belly-Bows', docs/features/battle-v3-specials.md §13 B1–B5: one every 4 s from a quiver of 12,
    // flat and fast, each 2.5 arrows' weight; `pierce`: past every shield and a formation's shield cover — only Loose's
    // spacing counts —, the armoured trait at `armoured` of its turning; `aim`: horse in barding and beasts first; over our
    // own men lofted as an arrow is (the user, 2026-11-24, 2b), `loft` its arc then)
    bolt:    { range: 420, reload: 4, quiver: 12, hit: [0.85, 0.55], flight: 700, prep: 0.5,  weight: 0.3,  armour: 0.5,  shield: 0,   over: true,  arc: 0.02, cap: 6,
      pierce: true, armoured: 0.5, aim: true, loft: { arc: 0.22, cap: 110 } },
    // (a people's javelin men among the foot — the javelins trait, the Agrianians, §13 A2: the javelin's kind, `pair` throws a
    // battle, each × the trait's weight; then they fight as foot)
    pair: 2,
    underFire: { perSec: 0.5, window: 2.5, floor: 60 },   // (window: a volley's reload and a little, so a block shot at steadily is under fire throughout)
    throw: { shock: 4 },   // (a throw — a people's javelins as each block comes in range, battle-rts-behave.js: the block struck shaken by `shock`)
  },
  // What a man's shield stops of the missiles striking his block's front (§21 A4), by the shield in his kit — never all.
  shields: {
    shield_oval_spine: 0.5, shield_long: 0.5, shield_round: 0.5, shield_aspis: 0.5, shield_board: 0.5, shield_plank: 0.5,
    shield_bronze: 0.5, shield_silver: 0.5, shield_spara: 0.5, shield_oblong: 0.5, shield_full: 0.5,
    shield_slung: 0.35, shield_narrow: 0.35, shield_hide_round: 0.35,
    shield_parma: 0.25, shield_caetra: 0.25, shield_pelta: 0.25, shield_buckler: 0.25, shield_buckler_wood: 0.25,
    shield_round_small: 0.25, shield_hide: 0.25, shield_cav_oval: 0.25, shield_cav_round: 0.25,
  },
  // The war elephants (docs/features/battle-v3-specials.md §5, decided with the user 2026-11-23). Their charge goes
  // through a line (E3): each beast that comes home at speed drives a lane into the block struck, `lane` px past its
  // front at a full run (× 0.3–1 by its speed), on through its last rank and out behind it if that is less; the men in
  // its lane stand aside of it (`aside` px either side of its line) while it is there, and it stands in the block,
  // struck by the men round it (`inside`: × the blows of the men who reach it, × its own trampling round it), till it
  // breaks or comes out. Braced spears and pikes don't stop it (E4): only a spear wall (the Triarii) does, as horse are
  // stopped. A block in Loose, or of hunters (the Agrianians), opens and lets it through: the impact × `open`. Horse
  // won't charge a beast home (E7): it pulls up as at braced spears, its blow × the terror's `horse`; within a beast's
  // terror horse lose `horseTerror` × its nerve. Its terror breaks only a block it fights, at `terrorFight` of its
  // nerve; the rest in reach it shakes, no lower than nerve.shaken (the user, 2026-12-13: a line held its ground and
  // its blocks beside the one struck broke from terror alone, never fighting). Wounds madden it (E6): its `rage`, 0–100, fills by `wound` for a
  // beast's worth of wounds taken in the press, `volley` a volley of arrows that lands on it (`bolt` a volley of bolts — one
  // every 4 s, so as much as the Belly-Bows' every-other bolt and volley of arrows did together, specials §13 B5),
  // `throw` a throw of javelins (a javelin men's volley, or a people's one throw) — × `hunter` a hunter's blows and
  // throws: what it can't answer maddens it most —, and drains `calm` a second out of the fight and out from under fire
  // (missiles.underFire.window); full, it runs amok — routs, back the way it came, through its own side: each block of
  // its own it runs into struck once (`strike` × its blow a beast), shaken (`shock`), its men standing aside of it; and
  // off the field. (Missiles by the volley, not their wounds: a volley is what a beast feels, whatever its weight.
  // Fitted to the archers' bows, §21: two blocks, a volley each every 4 s, madden a unit in ~35 s.)
  beast: {
    lane: 90, open: 0.3, aside: 24, inside: { men: 1.5, trample: 2 }, horseTerror: 2, terrorFight: 0.5,
    rage: { wound: 100, volley: 6, bolt: 9, throw: 12, hunter: 2, calm: 1, strike: 0.6, shock: 12 },
  },
  // A routing block runs for its own edge; within `edge` px of it, it has left the field.
  rout: { edge: 14 },
  // The men's art (docs/features/battle-v3-unit-art.md §4; drawn only, battle-rts-dress.js — the losses stay the fight's
  // numbers). A front pair's blow: the wind-up, the blow and the drawing back (s; a chop's raise and back longer), stepping
  // back `stepBack` px and lunging in `stepIn`; the man struck blocks `block` of them (driven back `blocked` px), else he is
  // thrown back `thrown` px; the striker's next blow `every` s later, `again` of the time at once. The ranks behind's acts
  // by each people's temper (the weights; `secs` each act's [least, most]; the second rank presses `press2` times as often);
  // warlike: these draw kits, and a man with `warlikePart` (Bithynia's rhomphaia levies). The gait by the ground covered:
  // a whole stride (both feet) is stride[0] px and stride[1] more for each px a second he goes — faster is a longer step, not
  // only quicker legs: some 2 strides a second at a walk, 2.5 at a run, 2.8 at a gallop —; running past `runAt` of the way
  // from the walk to the run, a horse walking up to `trot` × its walk. A rider's
  // stab (draw, stab, after; `step` px in; `every`), his lance levelled within `level` px of his mark. The fall frame's
  // moment (s), the rise's; spearmen brace as an enemy horse comes on within `brace` px of their front.
  art: {
    blow: { wind: 0.24, strike: 0.18, back: 0.24, every: [0.6, 1.4], again: 0.35, block: 0.72, stepBack: 1.5, stepIn: 3, blocked: 1, thrown: 3 },
    chop: { wind: 0.3, back: 0.26 },
    thrust: { every: [0.7, 1.4] },
    temper: { steady: { guard: 0.5, press: 0.36, brandish: 0.09, bang: 0.05 }, warlike: { guard: 0.3, press: 0.16, brandish: 0.28, bang: 0.26 } },
    secs: { guard: [0.9, 2.1], press: [1.0, 2.2], brandish: [0.7, 1.2], bang: [0.8, 1.4] },
    press2: 2,
    warlike: ['gaul', 'galatia', 'celtic', 'germanic', 'iberian', 'illyrian', 'dacian', 'steppe'], warlikePart: 'rhomphaia',
    gait: { foot: [6, 0.325], horse: [15, 0.285], runAt: 0.5, trot: 1.3 },
    ride: { draw: 0.26, stab: 0.2, after: 0.1, step: 2, every: [0.8, 1.5], level: 60 },
    fall: 0.15, rise: 0.5, brace: 160,
  },
  // The enemy (Stage 5, docs/features/battle-v3-ai.md; battle-rts-ai.js, battle-rts-ai-plan.js). It looks every `look` s
  // (both seats on the same step), a situation held its reaction time (`react` by its character, × its level's) before it
  // answers. Its plan (battle-rts-ai-plan.js): each of `plans` scores its base, its people's lean (`cultures`, by the
  // people's culture), its character's (`persona`), the match-up and a whim up to `whim`; each plan keeps its `reserve`
  // share of the foot back.
  // Its foot comes on as one line to `standOff` px short of yours, Bold running its last `runIn` px, Cautious waiting
  // while its missile men are the better (till yours come within `waitNear` px, it has stood under fire `underFire` s, or
  // `waitMax` s have passed); then each block takes the nearest it can reach within `engageAt` px (one already taken counts
  // `crowd` px further) — once the lines have met, the nearest anywhere, one not behind it first (no stand-off, §21m) —
  // never horse that isn't fighting.
  // Its reserve stands `reserveGap` px behind its line's two ends, half at each; a block of it meets a block of your foot
  // beyond that end as the lines close (`threat.overlap` px from its end; the lines within `threat.near` px or met), goes in
  // at an enemy within `reserveNear` px, or once the lines have met `reserveAfter` s (by its character) round your end.
  // What threatens it is answered once, by one block on a duty that stands while its reason does (§13): your horse coming
  // at a flank or rear within `threat.horse` px, past its front beyond an end of its line (coming round), `threat.behind` px
  // behind its line, or fighting its men, and your horse
  // archers within `threat.ha` px — by its horse (one for each of yours), else a block of its foot turned to face it. An
  // order to a block sent at a target stands `hold` s.
  // Its horse waits on its wing till that share of its foot fights (`lock` by character), then strikes the back of a block
  // of yours its foot is fighting, from `room.behind` px behind it, only with room to ride out again (no horse of yours
  // free within `room.horse` px of it, nor riding toward it from `room.reach` px — a gallop of the time it stays in —, no foot of yours within `room.foot` px of that point, not within `room.edge` px of
  // the field's edge; never a block of pikes, nor spears turned to face it — called off, that block left `room.wait` s and
  // the horse resting as long; its answer to your horse called off the same way when spears or pikes of yours stand
  // within `room.pass` px of its way) — archers when they are within `room.archers` px; out of a fight it is losing under `outNerve`,
  // `room.out` px back toward its own side, resting `room.recover` s and taking no new fight under `outNerve`.
  // Its skirmishers stand `screen` px before its line, coming on with it till yours are in range; its bows shoot from no
  // further than `behind` px behind its foot's front, holding fire before the clash once a quiver is down to `keep`.
  // Its horse archers harass (`harass`: beside your line's end, `out` px beyond it and `fwd` px before your front, `edge` px
  // off the field's long edges; off toward their own side when your horse not fighting comes near (`flee` px); a people
  // that refills them pulls them back out of `clear` px under `refillAt` of a quiver, till `refilled`).
  // Its beasts, before everything (its skirmishers too), charge your heavy foot in their lane as yours comes within
  // `beasts` px — a short straight run: sent from further, the block they went for, routing round them on its way, came on
  // aslant and they met it at a walk while squaring up to it, uncharged (§13) —, its foot following them `follow` s rather
  // than rushing past them.
  // On a 3D battle's ground (`ground`, docs/features/battle-v3-3d.md §8; none in 2D) it sees only what its side sees and
  // remembers where it last saw a block of yours till one of its blocks comes within the sight's spotting distance of that
  // place or `forget` s pass. Holding the ground, with a hill: its line takes the crest (`crest`: the highest line within
  // `back` px behind its deployment's front to `reach` px before it, looked at every `step` px, from which its men see at
  // least `see` of the slope before them out to `look` px, and that slope falling at least `rise` px), holds it, charges a
  // block of yours within `charge` px, and comes down after `wait` s with no fight, its line losing the missile duel or your
  // army wavering. Before a hill you hold (`climb`: your foot standing — under `still` of its walk — `rise` px or more above
  // the ground `off` px before them) its foot takes none of them till it is winning (its army `ahead` points ahead, or that
  // block shaken), they come down or move, or it has waited `wait` s at the foot — its line stopping `off` px short while
  // they are half your front row. Woods (`wood`): its horse never at a block in one, nor waiting in one, and round one on
  // its way (a point `pad` px past the wood's edge); a block of yours in one counts `light` px nearer for its light foot and
  // `heavy` px further for its heavy foot; a light block your horse rides at, seeing it from `see` px, steps into a wood
  // whose edge is within `duck` px (in before the horse lands: no charge lands there). An ambush (`ambush`): one block of
  // foot in a wood its deployment reaches, beside an end of its line (the wood's middle within `end` px of the end, no more
  // than `back` px behind its front); out when a block of yours comes within `spring` px, one of its own near fights, or
  // it is found. Ahead or behind (`press`, docs/features/Implemented/battle-v3-ai-initiative.md A2 / B1): its standing strength over
  // yours (battle-rts-morale.js strength), its army's morale no lower: `ahead` or more, it presses — its horse's bar
  // `floor` lower, one horse kept back for every `keep` of yours free (not each), its reserve in —; `quit` or less once
  // the lines have met, or its foot all gone while yours stand, it leaves the field.
  ai: { look: 0.5, standOff: 160, engageAt: 320, crowd: 150, behind: 20, runIn: 250,
    press: { ahead: 1.3, floor: -0.5, keep: 2, quit: 0.33 },
    // (its line's front, battle-rts-ai-front.js: it turns to face your main body — its blocks within `link` px of one another —
    // when that stands `turnAt` degrees off the way it faces and `aside` of its breadth off its middle, no nearer than `near`
    // px, `again` s after it last did; less than that, it comes on aslant when you stand `side` of its breadth off; its way
    // changed on the march when you go `far` px further; come up with nothing in reach `there` s, each block at the nearest;
    // a block on its own — or `few` of a big army's foot — is no body while the rest are unseen: `on1` of its line at it, no more)
    front: { on: true, every: 1, turnAt: 15, aside: 0.35, side: 0.25, near: 450, again: 6, link: 500, few: 0.07, on1: 2, late: 600, far: 200, there: 3, margin: 60 },
    // (its brain, battle-rts-ai-mind.js: it reads the battle every `every` s, courage's going a running mean over `memory` s;
    // it looks `ahead` s forward; a side is winning when the other breaks in under `even` of its time; a blow tells in `blow` s,
    // an answer comes in time within `tell` s of it; `turn` s to turn about; foot answers horse within `beside` px)
    mind: { every: 1, memory: 4, ahead: 90, even: 0.75, blow: 10, tell: 4, turn: 1.5, beside: 200, next: 40, stand: 60, clear: 12, worth: 0.15,
      // (act: its free blocks go where it sees a chance; marks: your blocks weighed a reading, the likeliest first; close: one about to
      // meet its mark is left to it, px; soon: the lines about to meet, px; pass: a point on the way reached, px; few, post: px a block of foot at a post it holds goes from it; idle: a block fights in name only when under `few` of its men have been in the fight `idle` s; out: s it has to get out of there, `back` px straight back first; dare: what a blow counts for foot that your horse may catch; again: s till it may be drawn out once more (or a side it missed tried again); chase: px foot go after missile men; late: s past twice its time, given up;
      // quiet: s without a shot, missile men count for `spent`; your horse that comes to another's help within `help` s counted with it,
      // its own `odds` times the stronger before it takes them on (even, when time is against it); way: the ground in squares of `cell` px, at least `pad` px (or `size` of its half-diagonal and `gap`) kept off
      // your blocks, a blow's starting point `off` px more, `room` px round the armies)
      // (the weighing, §18: what each thing it could do wins, may cost and how sure it is. doubt: s round the moment a guard would be there in which it may
      // go either way; lose: how much of a block caught and the worse of it is lost; through: what a share in strength is worth once caught; waiting counts for `worth`, and up to
      // `time` more or less as time is with it or against it (`far2` points of morale between the armies: all of it); then: what a chance is worth that another move must open
      // first; beat: what a beaten block of horse is worth by itself; follows: how likely you follow a horse that shows itself; man: how heavily its general counts being sure and losing)
      doubt: 1, lose: 0.5, through: 0.5, time: 0.1, far2: 50, then: 0.8, beat: 0.3, follows: 0.4, man: { steady: { sure: 1, lose: 1 }, bold: { sure: 0.5, lose: 0.5 }, careful: { sure: 1.5, lose: 1.5 }, cunning: { sure: 1, lose: 1, sly: true } },
      // (what a cunning man makes of you, battle-rts-ai-read.js: follow, bite — what he would guess of anyone, that you ride after a horse that shows itself, go at a block set out; paid — that it pays him;
      // curious — more, till he has tried it; memory — s his eye on whether you come runs over; halt — that sure you come, he stops and lets you; bait: a light block `out` px before his line,
      // `off` px or more from yours, with `least` blocks in the line; seen coming within `see` px, `stay` s there at most, more than `few` coming it goes back; `again` s; win … worth: weighed)
      read: { follow: 0.4, bite: 0.35, paid: 0.6, curious: 0.15, memory: 6, halt: 0.75, bait: { out: 230, off: 350, least: 4, see: 520, stay: 18, few: 2, again: 20, win: 0.5, lose: 0.1, shot: 0.1, worth: 0.1 } },
      // (general: what your general is worth, a heavy block 1. stands: the army's own decisions: fight — what a fight of its own choosing wins; ground — what leaving a hill gives away; post, bows, plan — what
      // standing on one, with the better arrows, with a plan to skirmish is worth; fire — under theirs, the less; fade, rise, tire — how that wears off with the time (crest.wait, climb.wait, waitMax,
      // reserveAfter); slope — its strength uphill; lone — a block on its own; fresh, save, push — the reserve sent in, where its men break, when winning; free — yours not yet fighting, that it is kept for, one — for one of its blocks; clear — s till it is clear that you do not come; come — a cunning man: you coming by yourself)
      // (dull: s without a fight after the lines have met, and it begins one itself)
      dull: 25, general: 1.5, stands: { fight: 0.6, ground: 0.15, post: 0.3, bows: 0.1, plan: 0.35, fire: 0.4, fade: 0.4, rise: 0.47, tire: 0.25, slope: 0.8, lone: 0.35, fresh: 0.35, save: 0.3, push: 0.25, free: 0.3, one: 0.12, clear: 40, come: 0.25 },
      act: true, marks: 8, close: 120, soon: 600, pass: 70, out: 8, again: 12, few: 0.15, idle: 2, dare: 0.6, back: 130, chase: 350, post: 600, late: 8, quiet: 20, spent: 0.2, help: 6, odds: 1.25, watch: 8,
      // (drawing a guard off: `show` px out from the blow it threatens, at least `far` s sooner there than your horse, `shun` px kept from it on the way, off again when
      // it comes within `flee` px, `stay` s there at most, `shy` s before it tries again; save: what taking the weight off a block
      // about to break adds; behind: px behind it; lookAfter: holding its ground and seeing none of you so many s, a horse rides out to look, again `lookAgain` s after it came home;
      // hideWood: px, a wood wide enough to hide in; hideGap: places nearer than that to each other are one; hideSee: px off, looked at; hides: at most so many; huntAt: found, its line goes there at that share of your strength; scoutFar: px from its own, what only the scout sees; formHold: s a formation stands at least, formSafe: s its danger is gone before it changes back, formNear: px, your men nearer than that and it
      // doesn't close up against arrows; weaker: an end of yours under that share of the other is the weak one (your horse there counts `horseEnd`); its line set over at `most`
      // that share of its half to reach past it, corrected from `nudge` px; looms: your horse so many s from a back is guarded against, by a block `before` px before it, till it is `gone` px off; sos: s left to a block of its before another goes into its gap; horse `close2` s off a blow is off again if it has `quick` s before yours comes)
      show: 160, far: 1, shun: 340, flee: 420, stay: 14, shy: 8, save: 0.5, behind: 14, lookAfter: 20, lookAgain: 45, hideWood: 90, hideGap: 380, hideSee: 300, hides: 9, huntAt: 0.95, scoutFar: 800, formHold: 8, formSafe: 5, formNear: 320, weaker: 0.7, most: 0.6, horseEnd: 1.5, nudge: 70,
      sos: 6, looms: 9, before: 70, gone: 1400, close2: 3.5, quick: 1.5, way: { cell: 60, pad: 55, size: 0.85, gap: 12, off: 40, room: 500, spears: 110, solid: 45 },
      // (how many moves it thinks ahead, on what stands above, which is Normal's: its own and your answer to it. Easy: its own only, seldom,
      // `simple`; Hard: what comes after too — the fight `ahead2` s before it is there, what it `leaves` bare by going weighed against it —, and its men's `stances`: those that only have
      // to hold on their guard, those at a back all out, each `stance` s at least. react: × its character's time to answer: quicker than that it jumps at everything, and won less)
      heads: {
        easy: { every: 3, simple: true, worth: 0.2, marks: 4, lookAfter: 40 },
        hard: { ahead2: 14, leaves: 1, looms: 14, stances: true, stance: 8, react: 1 },
      } },
    waitNear: 300, waitMax: 40, underFire: 10, reserveGap: 90, reserveNear: 140, screen: 160, keep: 0.6,
    beasts: 350, follow: 8, whim: 0.3, hold: 2, outNerve: 40, reserveAfter: { bold: 10, steady: 30, cautious: 60 },
    threat: { overlap: 450, near: 450, horse: 500, behind: 60, ha: 500, guard: 900 },
    room: { behind: 110, horse: 450, reach: 700, foot: 160, edge: 60, archers: 250, out: 300, recover: 10, wait: 6, pass: 40, wide: 60, round: 600 },
    react: { bold: 1, steady: 1.5, cautious: 2 },
    lock: { bold: 0.25, steady: 0.4, cautious: 0.6 },
    levels: { easy: { react: 2, look: 1 }, normal: { react: 1, look: 0.5 }, hard: { react: 0.5, look: 0.5 } },
    harass: { out: 220, fwd: 80, edge: 220, flee: 360, warn: 900, gap: 50, behind: 60, refillAt: 0.2, refilled: 0.8, clear: 680 },
    ground: {
      forget: 60,
      crest: { rise: 104, back: 800, reach: 600, step: 40, look: 900, see: 0.8, charge: 150, wait: 120 },
      climb: { rise: 65, still: 0.3, off: 400, ahead: 10, wait: 60 },
      wood: { pad: 60, light: 150, heavy: 300, duck: 200, see: 1200 },
      ambush: { end: 600, back: 300, spring: 500 },
      // (holding against your horse, its line moved at most `most` px along so an end stands `gap` px beside an obstacle, one
      // lying from `near` [least, most] px before its front, `open` of the field's length left past its other end: docs/features/Implemented/battle-obstacles.md)
      rest: { near: [-20, 260], gap: 16, most: 420, open: 0.12 },
      // (a river, 3D-3d R3: the holder's line `back` of its missiles' range behind its bank, at least `least` px off the
      // water; the crosser makes for the far bank `past` px beyond the water first, then on)
      bank: { back: 0.8, least: 160, past: 200 },
    },
    // (each plan's reserve: the share of its foot kept back a line's breadth behind its first line)
    plans: {
      hold:     { base: 1,   reserve: 0.3 },
      anvil:    { base: 0.6, reserve: 0.2 },
      envelop:  { base: 0.6, reserve: 0.15 },
      skirmish: { base: 0.5, reserve: 0.3 },
      charge:   { base: 0.6, reserve: 0.05 },
      refuse:   { base: 0.4, reserve: 0.2 },
    },
    // (a culture's lean; a people's own entry, by its key, first)
    cultures: {
      italic:   { hold: 1, envelop: 0.3 },
      greek:    { hold: 0.3, anvil: 1 },
      punic:    { hold: 0.3, envelop: 1 },
      celtic:   { charge: 1 }, germanic: { charge: 1 }, illyrian: { charge: 1 }, dacian: { charge: 1 },
      iberian:  { envelop: 0.3, skirmish: 0.5, charge: 0.5 },
      numidian: { skirmish: 1 }, steppe: { skirmish: 1 }, arab: { skirmish: 1 },
      eastern:  { anvil: 0.5, skirmish: 1 },
      caucasian: { hold: 1, charge: 0.3 }, egyptian: { hold: 1 },
      armenia:  { hold: 0.3, anvil: 0.5, skirmish: 1 },
    },
    persona: {
      bold:     { envelop: 0.3, skirmish: -0.5, charge: 0.6, refuse: -0.5 },
      steady:   { hold: 0.2, anvil: 0.2, envelop: 0.2 },
      cautious: { hold: 0.3, skirmish: 0.4, charge: -0.6, refuse: 0.4 },
    },
    // One way of choosing for every free block (battle-rts-ai-score.js; docs/features/battle-v3-ai-behaviour.md): each
    // block of yours it may go for scores Σ `w` × the field's answers (near, back, pinned, help, weak, crowd, danger, front,
    // aside, stick) + its `kind`; the best at or above `floor` is taken (none: always the best), at or above `wait` while its
    // job still waits; a horse's `keep` higher still while it is the one kept back for a horse of yours free (§13). `reach`:
    // px at which `near` is 0. `round`: a horse rides round to the back of a block its foot pins. `every`: s its choice
    // stands before it weighs again. (Its beasts and horse archers not yet.) Each people weighs
    // it its own way: `lean`, below.
    score: {
      horse:   { reach: 900, every: 1, floor: 1, wait: 2.8, keep: 1.5, round: true,
        w: { near: 1, back: 1.2, pinned: 1, help: 0.5, weak: 0.6, crowd: 0.8, danger: 1.5, stick: 0.4 },
        kind: { heavy: 0, light: 0.3, arc: 0.8, cav: 0.3 } },
      line:    { reach: 600, every: 1,
        w: { near: 2, back: 0.4, pinned: 0.3, help: 0.6, weak: 0.4, crowd: 1, danger: 0.6, front: 0.8, aside: 0.6, stick: 0.5 },
        kind: { light: 0.1, pike: -0.2, arc: 0.3, cav: 0.2, beast: -0.3, gen: 0.2 } },
      reserve: { reach: 800, wait: 1.3, every: 1,
        w: { near: 1.5, back: 0.8, pinned: 1, help: 0.6, weak: 0.4, crowd: 1, danger: 0.6, front: 0.2, stick: 0.4 },
        kind: { light: 0.1, pike: -0.2, arc: 0.3, cav: 0.2, beast: -0.3, gen: 0.2 } },
      // (its bows, among what they reach where they stand: a flank to shoot, a block its foot fights, the shaken, a beast)
      bows:    { reach: 700, every: 3,
        w: { near: 1, back: 1, pinned: 0.6, help: 0.4, weak: 0.4, front: 0.8, stick: 1 },
        kind: { light: 0.2, pike: 0.2, arc: 0.4, cav: 0.3, ha: -0.3, beast: 0.6, gen: 0.2 } },
    },
    // A people's lean on that score, read every look of the fight (its key first, then its culture, as `cultures` for the
    // plan): for each role, `w` multiplies the score's weights, `kind` adds to what a block of yours is to it, `floor`,
    // `wait` and `keep` add to its bars. No people gets its own score — the same questions, weighed its way. Then its
    // general's character (`temper`) on top, the same way.
    lean: {
      // (the line kept and fed: its foot fill where the line fights, its reserve steady; its horse not first)
      italic:   { line: { w: { crowd: 1.3, front: 1.2, help: 1.4 } }, reserve: { w: { pinned: 1.3, help: 1.4 } }, horse: { floor: 0.2 } },
      // (the hammer on the anvil: its horse after the back of a block its pikes hold; its line holds its mark)
      greek:    { horse: { w: { back: 1.4, pinned: 1.3 }, floor: -0.2 }, line: { w: { stick: 1.6, aside: 1.5 } } },
      // (the envelopment: its horse off its wing at the first good chance, its reserve round a flank)
      punic:    { horse: { w: { back: 1.3 }, wait: -0.5 }, reserve: { w: { back: 1.5 }, wait: -0.2 } },
      // (the charge: at the nearest and the shaken, piling in, its reserve eager, its horse heedless)
      celtic:   { line: { w: { near: 1.2, weak: 1.6, crowd: 0.6, front: 0.8 } }, reserve: { wait: -0.4 }, horse: { w: { danger: 0.7 }, floor: -0.2 } },
      germanic: { line: { w: { near: 1.2, weak: 1.6, crowd: 0.6, front: 0.8 } }, reserve: { wait: -0.4 }, horse: { w: { danger: 0.7 }, floor: -0.2 } },
      illyrian: { line: { w: { near: 1.2, weak: 1.4, crowd: 0.7 } }, reserve: { wait: -0.3 }, horse: { w: { danger: 0.8 } } },
      dacian:   { line: { w: { near: 1.2, weak: 1.4, crowd: 0.7 } }, reserve: { wait: -0.3 }, horse: { w: { danger: 0.8 } } },
      // (a bit of everything: the flank and the shaken)
      iberian:  { horse: { w: { back: 1.2, weak: 1.3 } }, reserve: { w: { back: 1.2 } }, line: { w: { weak: 1.2 } } },
      // (the riders: wary of the cost, after missile men and the shaken, never into fresh heavy foot)
      numidian: { horse: { w: { danger: 1.4, weak: 1.5 }, kind: { arc: 0.4, heavy: -0.3 }, floor: 0.2 } },
      steppe:   { horse: { w: { danger: 1.4, weak: 1.5 }, kind: { arc: 0.4, heavy: -0.3 }, floor: 0.2 } },
      arab:     { horse: { w: { danger: 1.3, weak: 1.4 }, kind: { arc: 0.3, heavy: -0.2 }, floor: 0.2 } },
      // (the cataphract and the bow: its horse waits for the worn and the open back, its reserve late)
      eastern:  { horse: { w: { danger: 1.4, weak: 1.5, back: 1.2 }, kind: { heavy: -0.3 }, floor: 0.3 }, reserve: { wait: 0.3 } },
      caucasian: { line: { w: { front: 1.2, crowd: 1.2 } }, reserve: { wait: 0.2 } },
      egyptian: { line: { w: { front: 1.2, crowd: 1.2 } }, reserve: { wait: 0.2 } },
      armenia:  { horse: { w: { danger: 1.2, back: 1.2, weak: 1.2 }, floor: 0.1 }, reserve: { wait: 0.2 } },
    },
    temper: {
      bold:     { horse: { w: { danger: 0.8 }, floor: -0.3, wait: -0.4 }, reserve: { wait: -0.3 }, line: { w: { weak: 1.2 } } },
      steady:   {},
      cautious: { horse: { w: { danger: 1.3 }, floor: 0.3, keep: 0.5 }, reserve: { wait: 0.4 } },
    },
  },

  // ── Stage 4: what each unit does (§5e, §5g–5j) ────────────────────────────────────────────────────────────
  // Formations, each unit its own (engine v2's were the army's). `cls`: who may take it; a signature also needs
  // its people's list (II.flavour.formations: Line and Wedge for everyone, the third its culture's). Its block:
  // `files` × its line's files, its gaps × `gap`; its pace × `pace`; `allRound`: shields on every side, no flank
  // or rear; `give`: px a second it gives ground while it fights at its front (the enemy follows: the Crescent's
  // centre, the Feigned Retreat's riders); `noCharge`: it never runs in; `holds`: it holds its line — its files never go round an enemy's end (§17a 5); `reach`, `pikes`: its ranks behind (`reach` above). Its numbers are engine v2's FORMATION_MODS
  // (data-units-combat.js §13e), read by id; Loose (the archers', not in v2) its own: `arrows` taken, `take` in
  // melee. The Crescent's cavBonus goes to its side's horse charging an enemy it is fighting (the trap closing).
  forms: {
    standard:   { cls: ['heavy', 'light', 'cav', 'arc'], mark: 'miles' },
    wedge:      { cls: ['cav'], files: 0.6, mark: 'ictus' },
    loose:      { cls: ['arc', 'light'], gap: 1.4, arrows: 0.7, take: 1.15, reach: 0, mark: 'velites' },
    testudo:    { cls: ['heavy'], gap: 0.85, pace: 0.5, allRound: true, noCharge: true, holds: true, reach: 0, mark: 'testudo' },
    // (the Phalanx close knit and deep: five-sixths the files of a Line, its men ×0.7 apart — 5 files, 4 ranks of 16
    // men drawn, 60 % of a Line's front: a narrower line that needs its flanks covered or more blocks, the user's
    // strategy choice, 2026-11-23, from the mock-up docs/mockups/battle-v3/weapons/ and the measures in §17h)
    phalanx:    { cls: ['heavy'], files: 0.84, gap: 0.7, pace: 0.8, holds: true, reach: 2, pikes: true, mark: 'conti' },
    shieldwall: { cls: ['heavy', 'light'], gap: 0.9, pace: 0.8, holds: true, reach: 0, mark: 'scutum' },
    crescent:   { cls: ['heavy', 'light'], give: 4, mark: 'cornua' },
    feint:      { cls: ['cav', 'arc'], give: 30, mark: 'umbra' },
  },
  // Mentality, each unit its own: engine v2's (battle-hud.js _MENTALITY_MULTS; MORALE.mentality's nerve), and
  // what it does unbidden: an aggressive block standing goes for an enemy within `chase` px; a defensive one
  // never leaves its place to follow one.
  ments: {
    defensive:  { deal: 0.9, take: 0.75, nerveLoss: 0.9, mend: 1.5, chase: 0, mark: 'arx' },
    balanced:   { deal: 1, take: 1, nerveLoss: 1, mend: 1, chase: 0, mark: 'libra' },
    aggressive: { deal: 1.2, take: 1.15, nerveLoss: 1, mend: 1, chase: 160, mark: 'furor' },
  },
  // Shooting (bows, and a people's javelin men): at will (in range, an enemy not fighting ours first, routers last: §21
  // A7), held (only at the mark ordered), skirmishing (§21 A8: at will, and an enemy block of foot or horse coming within
  // `near` px — `nearShare` of its range at most; not one fighting our men, nor one with our own foot standing between —
  // it falls straight back till it is `to` of its range from it, through our
  // own foot and past them if they stand in the way (missile men pass through their own foot: battle-rts-move.js); turning
  // as men, no re-form; from horse it can't outrun, with no foot of ours to get behind before the horse, it stands).
  // Slings and javelins skirmish from the start.
  fire: { will: { mark: 'sagittarii' }, hold: { mark: 'columna' }, skirmish: { mark: 'velites', near: 170, nearShare: 0.55, to: 0.75, wait: 1 } },
  // The horse once charged home: stays in (Total War's), charges again (§5h's cycle, `horse` above), or hunts —
  // standing, it rides on its own at routers within `routers` px, else at archers within `archers`.
  ride: { stay: { mark: 'gladii' }, again: { mark: 'equites' }, hunt: { mark: 'insidiae', routers: 600, archers: 450 } },
  // The general (§5j): a guard of his people's best horse (else its best foot), a unit's men, `back` px behind
  // the middle of his foot. His reach (`reach` px) is where Rally and his abilities work; by itself it gives his
  // blocks nothing (no nerve: the user, 2026-11-24). Rally (his charges: MORALE.rally's points to the army): every
  // standing block of his takes `rallyNerve` nerve, and the routing blocks within his reach turn back, at `rallied`
  // nerve; a block that routs again is shattered and never comes back. Wounded — his guard half gone or broken — his
  // reach, Rally and abilities are gone, and his army takes `wound.shock`. The AI's: `ai` (below).
  // His abilities (docs/features/battle-v3-stratagems.md §1): each brought by a skill (GENERAL_SKILL_TREE's `ability`;
  // its name, mark and time in GENERAL_ABILITIES), used once a battle, one at a time (Rally excepted), on his standing
  // blocks in his reach — Fury their blows (melee and charges) × `blows`; Hold fast the harm they take from blows and
  // charges × `take`; Manoeuvre their pace and turns × `pace`, no pause re-forming nor delay turning to a flank, and a
  // block standing free turns to meet an enemy coming at its flank or rear within `see` px before it lands; Last Stand:
  // they can't break (nerve no lower than `floor`, the army's wavering breaking none of them). Each its colour on the
  // field and the tiles (`col`, and `lit`: the light the men under it are outlined in) and its emblem behind the units it
  // is on (rows of pixels: k outline, c its colour, w light).
  // A general's other skills (docs/features/battle-v3-campaign-link.md §14), Simple's sizes (battle.js), the cards' seconds
  // real seconds of the fight: Iron Discipline's runners strike back `routing.blows` of their blows for `routing.secs`;
  // Battle-Hardened's blows × (1 + the fight's seconds / `grow.per`), at most `grow.most`; Flanking Expert's foot
  // outnumber the enemy's by more than `outnumber` men; Living Legend's army mends `legend` a second of the fight,
  // winning or losing (+0.5 every 2 s). (The rest come through mods from the game: battle-rts.js _mods.)
  // On each block's own nerve, which is what breaks a V3 army (the balance pass, 2026-12-13: on the army's morale alone
  // these did nothing): Inspiring Presence's blocks start `inspire` above full, the enemy's Shock Assault's `assault`
  // below it; Living Legend's blocks mend `legend` a second fighting too; Disciplinarian's blocks out of the fight mend
  // `rested` a second (any block's own mending is ~0.01 a second); Veteran Resolve's army never wavers.
  // His blows' skills add, never multiply (the balance pass: Fierce × Dread × Battle-Hardened × Mountain Lord × a hill won
  // 2.9 men for one): Fierce's and Dread's, Battle-Hardened's growth, Mountain Lord's, Flanking Expert's together at most
  // `stack` above his men's own blows. Grand Cavalry's horse shake the block they charge `shock` times as hard.
  skills: { routing: { secs: 5, blows: 0.4 }, grow: { per: 300, most: 1.25 }, outnumber: 2, legend: 0.25,
    inspire: 25, assault: 15, rested: 1, stack: 0.6, shock: 2 },
  general: {
    back: 70, reach: 260, rallied: 45, rallyNerve: 10, mark: 'aquila',
    rallyCol: '#fff0b0', rallyLit: '#fff4c0',
    abilities: {
      fury: { blows: 1.4, col: '#e0583a', lit: '#ffa07a',
        emblem: ['....k....', '...kwk...', '...kwk...', '...kwk...', '...kwk...', '.kkkwkkk.', '.kccccck.', '.kkkckkk.', '...kck...', '...kkk...'] },
      hold: { take: 0.6, col: '#5a8ee0', lit: '#a8d0ff',
        emblem: ['.kkkkkkk.', 'kccccccck', 'kccwwwcck', 'kcwcccwck', 'kcwcccwck', 'kccwwwcck', '.kccccck.', '..kccck..', '...kck...', '....k....'] },
      manoeuvre: { pace: 1.3, see: 500, col: '#6cc060', lit: '#c0f4a8',
        emblem: ['kk...kk..', 'kck..kck.', '.kck..kck', '..kck..kc', '.kck..kck', 'kck..kck.', 'kk...kk..'] },
      stand: { floor: 1, col: '#f0c040', lit: '#fff0a0',
        emblem: ['kk.......', 'kkkkkkk..', 'kkccccck.', 'kkccwcck.', 'kkccccck.', 'kkkkkkk..', 'kk.......', 'kk.......', 'kk.......', 'kkk......'] },
    },
    // His banner over its bearer, by his people's map standard (HOST_STANDARDS): the hand-drawn ones (rows of pixels: p the
    // pole, y / Y gold, v / V the cloth, f its fringe; `pole` its column; `col` colours of its own, else the people's
    // cloth); the rest are the map's standard three times over (battle-rts-general-look.js), the user's to draw by hand.
    banners: {
      // (Carthage's sign of Tanit over a cloth with a gold disc: the mock-up's, docs/mockups/battle-v3/stratagems/field.js)
      tanit: { pole: 7, col: { v: '#2b4bc8', V: '#1a2f8a' },
        rows: ['......yyy......', '.....yYYYy.....', '.....yYYYy.....', '......yyy......', 'y.....yYy.....y', 'yy...yYYYy...yy',
          '.yyyyyyyyyyyyy.', '......yYy......', '.....yYYYy.....', '....yYYYYYy....', '...yYYYYYYYy...', '..yYYYYYYYYYy..',
          '.yyyyyyyyyyyyy.', '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV', 'vvvvvvvvvvvvvvV', 'vvvvvvyyyvvvvvV',
          'vvvvvyYYYyvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (Rome: the eagle, wings raised, over a vexillum with a gold wreath)
      aquila: { pole: 7,
        rows: ['Y.............Y', 'yY.....yy....Yy', '.yY...yYYy..Yy.', '.yyY..yYYYY.yy.', '..yyYyyYYy.yyy.',
          '...yyyYYYyyyy..', '....yyYYYYyy...', '......yYYy.....', '.....yy..yy....', '..yyyyyyyyyyy..',
          '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvyvvvyvvvvV',
          'vvvvyvvvvvyvvvV', 'vvvvvyvvvyvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (the Gauls, Galatia, the Celts: the bronze boar, its bristles up)
      boar: { pole: 7,
        rows: ['..Y.Y.Y.Y......', '.yyyyyyyyy.....', 'yyyyyyyyyyyy...', 'yyyyyyyyyyYyy..', 'yyyyyyyyyyyyyy.',
          'Yyyyyyyyyyyyyyy', '.yyyyyyyyyyyY.Y', '..yy......yy...', '..y.......y....', '.......p.......',
          '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..', '..vvvyYYYyvvV..', '..vvvvyyyvvvV..',
          '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (Egypt: the feather fan)
      fan: { pole: 7,
        rows: ['.....xbxbx.....', '...xbxbxbxbx...', '..bxbxbxbxbxb..', '.xbxbxbxbxbxbx.', '.bxbxbxbxbxbxb.',
          '..xbxbxbxbxbx..', '...xbxbxbxbx...', '.....yyyyy.....', '......yYy......', '.......p.......',
          '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..', '..vvvyYYYyvvV..', '..vvvvyyyvvvV..',
          '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (Macedon, Epirus, the Attalids, Bithynia, the Greeks: the star of Vergina on the cloth, a spearhead over it)
      sun: { pole: 7,
        rows: ['.......y.......', '......yYy......', '......yYy......', '.......y.......', '......yyy......',
          '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV', 'vvvyvvvyvvvyvvV', 'vvvvyvvyvvyvvvV',
          'vvvvvyyyyyvvvvV', 'vvyyyyYYYyyyyvV', 'vvvvvyyyyyvvvvV', 'vvvvyvvyvvyvvvV', 'vvvyvvvyvvvyvvV',
          'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (Parthia: the dragon: a silver head, its cloth tail streaming)
      draco: { pole: 12, bar: -1,
        rows: ['............mm....', '...........mmmmm..', '....vvVVvvmmmMmmm.', '.vvVVvvVVvMmmmmmmm', 'vvVVvvVVvvmmm.r.m.',
          '..vvVVvvVV.mmmm...', '.....vvVV...p.....'] },
      // (Pontus: star and crescent)
      star: { pole: 7,
        rows: ['.......y.......', '....y..y..y....', '.....yyYyy.....', '...yyyYYYyyy...', '.....yyYyy.....',
          '....y..y..y....', '.......y.......', '..y.........y..', '..yy.......yy..', '...yyy...yyy...',
          '....yyyyyyy....', '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV', 'vvvvvvvvvvvvvvV',
          'vvvvvvyyyvvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvvvvvvvvvvV',
          'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (the Seleucids: the anchor)
      anchor: { pole: 7,
        rows: ['......yyy......', '......y.y......', '......yyy......', '....yyyyyyy....', '.......y.......',
          '.......y.......', '.......y.......', '.y.....y.....y.', '.yy....y....yy.', '..yy...y...yy..',
          '...yyyyYyyyy...', '.....yyyyy.....', '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV',
          'vvvvvvvvvvvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvvyyyvvvvvV',
          'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (Cappadocia, Armenia, the East, the Caucasus, the Arabs: the winged disc)
      disc: { pole: 7,
        rows: ['......yyy......', '.....yYYYy.....', 'yyyy.yYYYy.yyyy', '.yyyyyYYYyyyyy.', '..yyyyyyyyyyy..',
          '...yy.yyy.yy...', '......y.y......', '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV',
          'vvvvvvvvvvvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvvyyyvvvvvV',
          'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (the Germans: the bull's head)
      bull: { pole: 7,
        rows: ['y.............y', 'yy...........yy', '.yy.........yy.', '..yyyyyyyyyyy..', '...yyYyyyYyy...',
          '...yyyyyyyyy...', '....yyyyyyy....', '....yyYyYyy....', '.....yyyyy.....', '.......p.......',
          '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..', '..vvvyYYYyvvV..', '..vvvvyyyvvvV..',
          '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (the Numidians: the crescent and its horse-tails)
      horsetail: { pole: 7,
        rows: ['..y.........y..', '..yy.......yy..', '...yyyyyyyyy...', '.....yyYyy.....', '.......y.......',
          '.......p.......', '..ppppppppppp..', '..x.M.x.M.x.M..', '..x.M.x.M.x.M..', '..x.M.x.M.x.M..',
          '..x.M.x.M.x.M..', '..x.M.x.M.x.M..', '..x...x.M...M..', '..x...x.M...M..', '......x.M......'] },
      // (the Illyrians: the serpent rising)
      snake: { pole: 7,
        rows: ['........yyy....', '.......yYyyy...', '.......yy..r...', '........yy.....', '.........yy....',
          '........yy.....', '......yyy......', '....yyy........', '...yy..........', '...yy....yy....',
          '....yyyyyy.....', '.......p.......', '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..',
          '..vvvyYYYyvvV..', '..vvvvyyyvvvV..', '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (the Dacians: the Dacian draco: a wolf's head, its cloth tail streaming)
      wolf: { pole: 12, bar: -1,
        rows: ['...........m.m....', '...........mmmm...', '....vvVVvvmmmMmm..', '.vvVVvvVVvMmmmmmmm', 'vvVVvvVVvvmmm.r.mm',
          '..vvVVvvVV.mmmmmm.', '.....vvVV...p.....'] },
      // (the Italians: the open hand (the manipulus))
      hand: { pole: 7,
        rows: ['......y.y......', '....y.y.y.y....', '....y.y.y.y....', '....yyyyyyy....', '.yy.yyyyyyy....',
          '..yyyyyyyyy....', '...yyyyyyyy....', '....yyyyyy.....', '.....yyyy......', '......yy.......',
          '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV', 'vvvvvvvvvvvvvvV', 'vvvvvvyyyvvvvvV',
          'vvvvvyYYYyvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (the Iberians: the horse)
      horse: { pole: 7,
        rows: ['...........yy..', '..........yyYy.', '.........yyyyyy', '........yyy..yy', '.yyyyyyyyy.....',
          'yyyyyyyyyy.....', 'y.yyyyyyyy.....', '..yy....yy.....', '..y.y...y.y....', '..y.y...y.y....',
          '.......p.......', '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..', '..vvvyYYYyvvV..',
          '..vvvvyyyvvvV..', '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (the steppe: the bronze stag)
      stag: { pole: 7,
        rows: ['.y.y.y.........', '..yyy.y.y......', '...yyyyy.......', '......yyy......', '.......yyyy....',
          '......yyyYyy...', '.yyyyyyyyyyy...', 'yyyyyyyyyyy....', '.yyyyyyyyy.....', '..yy.yy.yy.....',
          '.......p.......', '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..', '..vvvyYYYyvvV..',
          '..vvvvyyyvvvV..', '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (any other: a pennant)
      pennant: { pole: 7, bar: -1,
        rows: ['.......y.......', '......yYy......', '.......y.......', '.......p.......', '.......pvvvvvvV',
          '.......pvvvvvV.', '.......pvvvvV..', '.......pvvvV...', '.......pvvV....', '.......pvV.....', '.......pV......'] },
      // (Rome: the eagle, wings raised, over a vexillum with a gold wreath)
      aquila: { pole: 7,
        rows: ['Y.............Y', 'yY.....yy....Yy', '.yY...yYYy..Yy.', '.yyY..yYYYY.yy.', '..yyYyyYYy.yyy.',
          '...yyyYYYyyyy..', '....yyYYYYyy...', '......yYYy.....', '.....yy..yy....', '..yyyyyyyyyyy..',
          '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvyvvvyvvvvV',
          'vvvvyvvvvvyvvvV', 'vvvvvyvvvyvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (the Gauls, Galatia, the Celts: the bronze boar, its bristles up)
      boar: { pole: 7,
        rows: ['..Y.Y.Y.Y......', '.yyyyyyyyy.....', 'yyyyyyyyyyyy...', 'yyyyyyyyyyYyy..', 'yyyyyyyyyyyyyy.',
          'Yyyyyyyyyyyyyyy', '.yyyyyyyyyyyY.Y', '..yy......yy...', '..y.......y....', '.......p.......',
          '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..', '..vvvyYYYyvvV..', '..vvvvyyyvvvV..',
          '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (Egypt: the feather fan)
      fan: { pole: 7,
        rows: ['.....xbxbx.....', '...xbxbxbxbx...', '..bxbxbxbxbxb..', '.xbxbxbxbxbxbx.', '.bxbxbxbxbxbxb.',
          '..xbxbxbxbxbx..', '...xbxbxbxbx...', '.....yyyyy.....', '......yYy......', '.......p.......',
          '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..', '..vvvyYYYyvvV..', '..vvvvyyyvvvV..',
          '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (Macedon, Epirus, the Attalids, Bithynia, the Greeks: the star of Vergina on the cloth, a spearhead over it)
      sun: { pole: 7,
        rows: ['.......y.......', '......yYy......', '......yYy......', '.......y.......', '......yyy......',
          '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV', 'vvvyvvvyvvvyvvV', 'vvvvyvvyvvyvvvV',
          'vvvvvyyyyyvvvvV', 'vvyyyyYYYyyyyvV', 'vvvvvyyyyyvvvvV', 'vvvvyvvyvvyvvvV', 'vvvyvvvyvvvyvvV',
          'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (Parthia: the dragon: a silver head, its cloth tail streaming)
      draco: { pole: 12, bar: -1,
        rows: ['............mm....', '...........mmmmm..', '....vvVVvvmmmMmmm.', '.vvVVvvVVvMmmmmmmm', 'vvVVvvVVvvmmm.r.m.',
          '..vvVVvvVV.mmmm...', '.....vvVV...p.....'] },
      // (Pontus: star and crescent)
      star: { pole: 7,
        rows: ['.......y.......', '....y..y..y....', '.....yyYyy.....', '...yyyYYYyyy...', '.....yyYyy.....',
          '....y..y..y....', '.......y.......', '..y.........y..', '..yy.......yy..', '...yyy...yyy...',
          '....yyyyyyy....', '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV', 'vvvvvvvvvvvvvvV',
          'vvvvvvyyyvvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvvvvvvvvvvV',
          'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (the Seleucids: the anchor)
      anchor: { pole: 7,
        rows: ['......yyy......', '......y.y......', '......yyy......', '....yyyyyyy....', '.......y.......',
          '.......y.......', '.......y.......', '.y.....y.....y.', '.yy....y....yy.', '..yy...y...yy..',
          '...yyyyYyyyy...', '.....yyyyy.....', '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV',
          'vvvvvvvvvvvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvvyyyvvvvvV',
          'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (Cappadocia, Armenia, the East, the Caucasus, the Arabs: the winged disc)
      disc: { pole: 7,
        rows: ['......yyy......', '.....yYYYy.....', 'yyyy.yYYYy.yyyy', '.yyyyyYYYyyyyy.', '..yyyyyyyyyyy..',
          '...yy.yyy.yy...', '......y.y......', '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV',
          'vvvvvvvvvvvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvvyyyvvvvvV',
          'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (the Germans: the bull's head)
      bull: { pole: 7,
        rows: ['y.............y', 'yy...........yy', '.yy.........yy.', '..yyyyyyyyyyy..', '...yyYyyyYyy...',
          '...yyyyyyyyy...', '....yyyyyyy....', '....yyYyYyy....', '.....yyyyy.....', '.......p.......',
          '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..', '..vvvyYYYyvvV..', '..vvvvyyyvvvV..',
          '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (the Numidians: the crescent and its horse-tails)
      horsetail: { pole: 7,
        rows: ['..y.........y..', '..yy.......yy..', '...yyyyyyyyy...', '.....yyYyy.....', '.......y.......',
          '.......p.......', '..ppppppppppp..', '..x.M.x.M.x.M..', '..x.M.x.M.x.M..', '..x.M.x.M.x.M..',
          '..x.M.x.M.x.M..', '..x.M.x.M.x.M..', '..x...x.M...M..', '..x...x.M...M..', '......x.M......'] },
      // (the Illyrians: the serpent rising)
      snake: { pole: 7,
        rows: ['........yyy....', '.......yYyyy...', '.......yy..r...', '........yy.....', '.........yy....',
          '........yy.....', '......yyy......', '....yyy........', '...yy..........', '...yy....yy....',
          '....yyyyyy.....', '.......p.......', '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..',
          '..vvvyYYYyvvV..', '..vvvvyyyvvvV..', '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (the Dacians: the Dacian draco: a wolf's head, its cloth tail streaming)
      wolf: { pole: 12, bar: -1,
        rows: ['...........m.m....', '...........mmmm...', '....vvVVvvmmmMmm..', '.vvVVvvVVvMmmmmmmm', 'vvVVvvVVvvmmm.r.mm',
          '..vvVVvvVV.mmmmmm.', '.....vvVV...p.....'] },
      // (the Italians: the open hand (the manipulus))
      hand: { pole: 7,
        rows: ['......y.y......', '....y.y.y.y....', '....y.y.y.y....', '....yyyyyyy....', '.yy.yyyyyyy....',
          '..yyyyyyyyy....', '...yyyyyyyy....', '....yyyyyy.....', '.....yyyy......', '......yy.......',
          '.......p.......', 'ppppppppppppppp', 'vvvvvvvvvvvvvvV', 'vvvvvvvvvvvvvvV', 'vvvvvvyyyvvvvvV',
          'vvvvvyYYYyvvvvV', 'vvvvvyYYYyvvvvV', 'vvvvvvyyyvvvvvV', 'vvvvvvvvvvvvvvV', 'VVVVVVVVVVVVVVV', 'f.f.f.f.f.f.f.f'] },
      // (the Iberians: the horse)
      horse: { pole: 7,
        rows: ['...........yy..', '..........yyYy.', '.........yyyyyy', '........yyy..yy', '.yyyyyyyyy.....',
          'yyyyyyyyyy.....', 'y.yyyyyyyy.....', '..yy....yy.....', '..y.y...y.y....', '..y.y...y.y....',
          '.......p.......', '..ppppppppppp..', '..vvvvvvvvvvV..', '..vvvvyyyvvvV..', '..vvvyYYYyvvV..',
          '..vvvvyyyvvvV..', '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (the steppe: the bronze stag)
      stag: { pole: 7,
        rows: ['.....y...y.....', '.....y.y.y.y...', '......yy.yy....', '.......yyy.....', '........yy.....',
          '........yyYy...', '........yyyyy..', '.yyyyyyyyy.....', 'yyyyyyyyyy.....', '.yyyyyyyyy.....',
          '.y.y....y.y....', '.y.y....y.y....', '.......p.......', '..ppppppppppp..', '..vvvvvvvvvvV..',
          '..vvvvyyyvvvV..', '..vvvyYYYyvvV..', '..vvvvyyyvvvV..', '..vvvvvvvvvvV..', '..VVVVVVVVVVV..', '..f.f.f.f.f.f..'] },
      // (any other: a pennant)
      pennant: { pole: 7, bar: -1,
        rows: ['.......y.......', '......yYy......', '.......y.......', '.......p.......', '.......pvvvvvvV',
          '.......pvvvvvV.', '.......pvvvvV..', '.......pvvvV...', '.......pvvV....', '.......pvV.....', '.......pV......'] },
    },
    wound: { shock: 10, guardLost: 0.5 },
    // (the AI's general, battle-v3-ai.md §5e, §17: stays behind its foot's middle and rallies a rout in his reach, looking
    // every `every` s; his abilities each look, on their triggers — Last Stand for a block of his fighting under `stand`
    // nerve, Hold fast for horse at the run within `horse` px of a block of his and coming at it (its way within
    // acos(`toward`) of it), Manoeuvre for blocks of his sent `sideways` px or more at least `aside` radians off forward)
    ai: { every: 2, stand: 20, horse: 350, toward: 0.7, sideways: 120, aside: 0.785 },
  },
};
window.BATTLE_RTS = BATTLE_RTS;
