// ─────────────────────────────────────────────────────────────────────────────
// map-towns.js — the towns on the art grid (campaign map v2 Phase 3). II.mapTowns.
//
// Every town is a pixel sprite drawn as code at its node — a few well-drawn buildings, each
// tier its own kind of place (docs/features/Implemented/bigger-towns.md): a farm, a village, a town round
// its landmark (a building or a monument, never a tower), a city with a tall mark, a capital
// between two. Its builders by the owner's identity, then a minor's culture (TOWN_CULTURES,
// data-game.js — a captured town takes its new owner's style), walls by fort level, the
// owner's flag on the landmark of a faction capital (tier 5) — a town's only flag. Over them,
// the town's state:
//   • a siege — earthworks and the besieger's camp, a siege tower at the wall, an onager
//     lobbing a stone; the wall battered (≥ 25 %), crumbling (≥ 60 %), breached (a gap,
//     rubble, fire, smoke); an unwalled town burns instead; a progress bar under the town
//     (gold once breached). Shown only where the player can see (as AI hosts are);
//   • a blockade of the player's port (docs/features/Implemented/blockade-look.md) — a picket of
//     three of the blockading navy's small boats (II.mapHosts.picketBoat) rowing a slow loop off
//     the harbour's mouth, off the name chips, in the sea the fleet holds (without a harbour, off
//     the town); the fleet itself is drawn only where it is, at sea; and a boom of logs along the
//     harbour's open side;
//   • the player's envoy at a court — a legatus under a vexillum in the player's colours;
//   • the player's agent in place in someone else's city (espionage.js) — a hooded, cloaked
//     figure with a belt in the player's colours.
// Marks go only where their whole footprint is free land (any non-water class) or open water.
// Colours come from FACTION_DATA by owner key — each faction's own row.
//
// One art-grid canvas, rebuilt only when a key of every town's style, tier, fort, flag,
// fog and marks changes (sync), drawn with II.mapTerrain.blit. The name chips sit under
// the towns (labelArt, map-city-labels.js). The pure core (sprite, compose) is what the
// node mock-ups run (docs/mockups/campaign-map-v2/mock-phase1.js … phase3, phase6).
// The living map (Phase 6, II.mapFx.live('idle')): compose hands its moving parts to a list
// (live()) — the capitals' flags, the onagers and their stones, the blockades' pickets and the
// envoys are left out of the bake (their px still taken, so placement is the same) and drawn
// by the overlay (map-fx-idle.js), frame 0 today's still; the rest it only lists.
// Loads before map.js with the other split map files; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, N = W * H;

  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function pal(o) { const r = {}; for (const k in o) r[k] = hex(o[k]); return r; }

  // Per style: wall (lit / mid / shade), roof (lit / mid / dark), stone for walls and towers,
  // accent; home = the common house, lm = the landmark (tier 3+; lm5 a capital's where it differs),
  // mark = a city's and a capital's tall mark (a tower if none), farm = what stands by a farm (a
  // field if none; a herd's animal by an open camp only), wood = fort I is a timber palisade.
  const STYLES = {
    // Rome: red tiled roofs, cream walls, a temple with a tiled pediment
    roman: { home: 'house', lm: 'temple',
      p: pal({ wl: '#fbf1d6', wm: '#e8d8b2', ws: '#bfa984', rl: '#e8784a', rm: '#c8522e', rd: '#923622', sl: '#dcd4c4', sm: '#b0a796', sd: '#7e7666', ac: '#f6f1e4' }) },
    // Carthage (and the Levant): tall flat-roofed white blocks with purple awnings, a stepped sanctuary
    punic: { home: 'block', lm: 'sanctuary',
      p: pal({ wl: '#fdf3d8', wm: '#ecd9ae', ws: '#c4a676', rl: '#fff8e6', rm: '#f2e2bc', rd: '#caad7c', sl: '#e2c998', sm: '#c0a26e', sd: '#8c7044', ac: '#9a3f9c' }) },
    // the Arverni (and the Celts): thatched roundhouses round a long hall
    gallic: { home: 'hut', lm: 'hall', wood: true,
      p: pal({ wl: '#d0ac76', wm: '#ae8858', ws: '#7e5e38', rl: '#f0cc66', rm: '#c9a044', rd: '#8a6a28', sl: '#a87c4e', sm: '#835c34', sd: '#553a1e', ac: '#c2b8a4' }) },
    // Egypt: ochre sandstone, a pylon gate with a blue band, obelisks
    egyptian: { home: 'block', lm: 'pylon', mark: 'obelisk',
      p: pal({ wl: '#f0cc80', wm: '#d8aa5c', ws: '#a87c40', rl: '#f8e0a4', rm: '#e8c47c', rd: '#b88c50', sl: '#ead08e', sm: '#c8a666', sd: '#94743e', ac: '#3a7ac8', x: '#f0c038' }) },
    // Macedon: dark tiled roofs over warm stone, a colonnaded royal palace touched with gold
    macedonian: { home: 'house', lm: 'palace',
      p: pal({ wl: '#f2e4c2', wm: '#dcc8a0', ws: '#ae9670', rl: '#b45e40', rm: '#8a4028', rd: '#5a2414', sl: '#d4c8b0', sm: '#a89c84', sd: '#766a54', ac: '#f8f2e2', x: '#e8c048' }) },
    // Parthia (and Armenia): mud brick, turquoise domes, an iwan portal
    parthian: { home: 'domehouse', lm: 'iwan',
      p: pal({ wl: '#e6c898', wm: '#c8a274', ws: '#977450', rl: '#f0d6a8', rm: '#d8b888', rd: '#a8845c', sl: '#d8b688', sm: '#b49064', sd: '#806040', ac: '#4ab0aa', ad: '#2a7a78' }) },
    // Pontus (and Cappadocia): white walls under steep timber roofs, royal tombs cut in the rock
    pontic: { home: 'steep', lm: 'tombs',
      p: pal({ wl: '#f4efe4', wm: '#d8d0bc', ws: '#a89e88', rl: '#b48a60', rm: '#86623f', rd: '#583a22', sl: '#d6d0c2', sm: '#aca494', sd: '#78705e', ac: '#3a78b8' }) },
    // the Greek cities and the other Hellenistic kingdoms: white houses, an acropolis
    hellenistic: { home: 'thin', lm: 'temple', lm5: 'acropolis', greek: true,
      p: pal({ wl: '#ffffff', wm: '#efebe2', ws: '#c9c1ad', rl: '#f0a86a', rm: '#d4803f', rd: '#a05826', sl: '#efe9da', sm: '#cdc4ae', sd: '#998f78', ac: '#ffffff' }) },
    // Germans: long timber houses under grey thatch
    germanic: { home: 'longhouse', lm: 'hall', wood: true,
      p: pal({ wl: '#9c7a50', wm: '#7a5a38', ws: '#523a22', rl: '#cdbb84', rm: '#a49060', rd: '#6e5e36', sl: '#8e6e48', sm: '#6a4e30', sd: '#42301c', ac: '#b8b0a0' }) },
    // Iberians: square limestone houses under flat red clay roofs, a great house with a pillared porch
    iberian: { home: 'block', lm: 'greathouse',
      p: pal({ wl: '#f0e8d6', wm: '#d4cab2', ws: '#a2967e', rl: '#cc7a50', rm: '#a85a3a', rd: '#6e3624', sl: '#dcd4c2', sm: '#b2a894', sd: '#7c7262', ac: '#ffffff' }) },
    // Numidians and Moors: mapalia (dark hide huts like upturned boats), a pale royal tumulus, standards
    numidian: { home: 'mapalia', lm: 'tumulus', mark: 'standard',
      p: pal({ wl: '#8e6a44', wm: '#6e4e32', ws: '#48321e', rl: '#a07a52', rm: '#7a5838', rd: '#4e3622', sl: '#ece0c0', sm: '#c8b892', sd: '#8e7e5c', ac: '#ffffff' }) },
    // Illyrians (and the Ligures): grey stone houses under thatch, a stone hall — on its rock at a capital
    illyrian: { home: 'house', lm: 'hall', lm5: 'hillhall',
      p: pal({ wl: '#d2ccc0', wm: '#aaa496', ws: '#78726a', rl: '#d4b670', rm: '#ac8e4e', rd: '#6e5a30', sl: '#c8c2b4', sm: '#9c968a', sd: '#6a6458', ac: '#ffffff' }) },
    // Dacians and Thracians: timber houses under steep shingles, a ring sanctuary of posts
    dacian: { home: 'steep', lm: 'ring', wood: true,
      p: pal({ wl: '#c89e6a', wm: '#a07848', ws: '#6a4c2c', rl: '#aa8c66', rm: '#806648', rd: '#4e3e2a', sl: '#ddd6c6', sm: '#aea692', sd: '#76705e', ac: '#f4f0e6' }) },
    // the steppe: felt tents on wagons and on the ground, a horse, a king's barrow, standards; Fort I a palisade
    steppe: { home: 'wagontent', lm: 'kurgan', mark: 'standard', farm: 'horse', wood: true,
      p: pal({ wl: '#ece2cc', wm: '#cfc2a4', ws: '#9c9070', rl: '#f0e6d0', rm: '#d2c5a8', rd: '#968a6c', sl: '#b4a268', sm: '#8c7a48', sd: '#5c4e2e', ac: '#b8402e', x: '#e2ddd0', h: '#e0c898', hs: '#b08c58', hd: '#3a2414', g: '#f0c040' }) },
    // the Caucasus: grey stone houses under flat earth roofs, a citadel on its crag, vines
    caucasian: { home: 'earthroof', lm: 'hillfort', farm: 'vines',
      p: pal({ wl: '#dcd6c8', wm: '#b2aa9a', ws: '#7c7466', rl: '#a68052', rm: '#7e5c38', rd: '#4e3824', sl: '#9a9082', sm: '#766c60', sd: '#4e4840', ac: '#6e9a3e', ad: '#3e6a26' }) },
    // the Nabataeans of 272: black tents, a tomb front cut in red rock, standards, a camel
    arab: { home: 'blacktent', lm: 'highplace', mark: 'standard', farm: 'camel',
      p: pal({ wl: '#5a4838', wm: '#40332a', ws: '#241a14', rl: '#6e5a46', rm: '#4c3e30', rd: '#2a2018', sl: '#e4a676', sm: '#bc784c', sd: '#80502e', ac: '#eadfc6', x: '#f4c89a', h: '#dcb87c', hs: '#a8844c', hd: '#4a3420' }) },
  };
  STYLES.punic.p.awn = true;
  const INK = hex('#26180e'), DOOR = hex('#3a2616'), POLE = hex('#3a2a1c');

  // ── the sprite painters: a small grid of colours, outlined part by part ────
  function grid(w, h) { return { w, h, d: new Array(w * h).fill(null) }; }
  function put(g, x, y, c) { if (x >= 0 && y >= 0 && x < g.w && y < g.h && c) g.d[y * g.w + x] = c; }
  function get(g, x, y) { return (x >= 0 && y >= 0 && x < g.w && y < g.h) ? g.d[y * g.w + x] : null; }
  const side = (p, k, w, lit, mid, dk) => k === 0 ? p[lit] : (k === w - 1 && w > 2 ? p[dk] : p[mid]);
  function cone(g, p, x, row, rows) {   // rows: widths bottom-up, centred on the widest
    const W0 = rows[0];
    rows.forEach((ww, r) => { const xx = x + ((W0 - ww) >> 1); for (let k = 0; k < ww; k++) put(g, xx + k, row - r, k < ww / 2 - 0.5 ? p.rl : (k === ww - 1 ? p.rd : p.rm)); });
  }
  const earth = p => ({ rl: p.sl, rm: p.sm, rd: p.sd });   // a cone in the style's stone and earth

  // ── the buildings (docs/features/Implemented/bigger-towns.md): x = left column, b = bottom row, w = width, f = a variant ──
  const FIELD = [hex('#cdb45e'), hex('#a88c42')];
  const tiles = (g, p, x, y, w, k0) => { for (let k = 0; k < w; k++) put(g, x + k, y, k === w - 1 ? p.rd : ((k + k0) % 3 === 2 ? p.rd : (k < w / 2 ? p.rl : p.rm))); };
  const fill = (g, p, x, y0, y1, w, lit, mid, dk) => { for (let y = y0; y <= y1; y++) for (let k = 0; k < w; k++) put(g, x + k, y, side(p, k, w, lit, mid, dk)); };
  const KINDS = {
    // ── what stands by a farm ──
    field(g, p, x, b, w) { for (let r = 0; r < 4; r++) for (let k = 0; k < w; k++) put(g, x + k, b - r, FIELD[r & 1]); for (let r = 0; r < 2; r++) { put(g, x - 1, b - r, POLE); put(g, x + w, b - r, POLE); } },
    // a vineyard: a row of vines on their posts, the grapes dark among the leaves
    vines(g, p, x, b, w) {
      for (let k = 0; k < w; k++) { put(g, x + k, b - 2, k % 3 === 1 ? p.ad : p.ac); put(g, x + k, b - 3, k % 3 === 2 ? p.ad : p.ac); }
      for (let k = 1; k < w; k += 4) { put(g, x + k, b, POLE); put(g, x + k, b - 1, POLE); }
      for (let k = 3; k < w; k += 4) put(g, x + k, b - 1, p.ad);
    },
    // a dun horse, its head up: the dark mane and tail, the legs apart
    horse(g, p, x, b) {
      for (let k = 1; k <= 5; k++) put(g, x + k, b - 2, p.h);
      for (let k = 1; k <= 4; k++) put(g, x + k, b - 1, p.hs);
      put(g, x + 1, b, p.hs); put(g, x + 4, b, p.hs);
      put(g, x + 6, b - 3, p.h); put(g, x + 6, b - 4, p.h); put(g, x + 7, b - 3, p.hs);
      put(g, x + 5, b - 3, p.hd); put(g, x + 5, b - 4, p.hd);
      put(g, x, b - 2, p.hd); put(g, x, b - 1, p.hd);
    },
    // a camel: the long legs, the hump, the neck low out of the chest and up to the head
    camel(g, p, x, b) {
      put(g, x + 1, b, p.hs); put(g, x + 4, b, p.hs); put(g, x + 1, b - 1, p.hs); put(g, x + 4, b - 1, p.hs);
      for (let k = 0; k <= 5; k++) put(g, x + k, b - 2, p.hs);
      for (let k = 0; k <= 5; k++) put(g, x + k, b - 3, p.h);
      put(g, x + 2, b - 4, p.h); put(g, x + 3, b - 4, p.h);
      put(g, x + 6, b - 2, p.h); put(g, x + 7, b - 3, p.h); put(g, x + 7, b - 4, p.h);
      put(g, x + 7, b - 5, p.h); put(g, x + 8, b - 5, p.hs);
      put(g, x - 1, b - 3, p.hd);
    },
    // the platform a landmark stands on
    podium(g, p, x, b, w, h) { for (let r = 0; r < h; r++) for (let k = 0; k < w; k++) put(g, x + k, b - r, r === h - 1 ? (k === w - 1 ? p.sm : p.sl) : (k === w - 1 ? p.sd : (k === 0 ? p.sl : p.sm))); },

    // ── the houses ──
    // three rows of plaster (a door, a window), a tiled roof — hipped, or its gable to us
    house(g, p, x, b, w, gable) {
      fill(g, p, x, b - 2, b, w, 'wl', 'wm', 'ws');
      put(g, x + 1, b, DOOR); put(g, x + 1, b - 1, DOOR);
      if (w >= 5) put(g, x + w - 2, b - 1, DOOR);
      if (gable) { cone(g, p, x, b - 3, [w, w - 2, w - 4].filter(v => v > 0)); put(g, x + (w >> 1), b - 4, p.ws); }
      else { tiles(g, p, x, b - 3, w, 0); tiles(g, p, x, b - 4, w, 1); for (let k = 1; k < w - 1; k++) put(g, x + k, b - 5, k === w - 2 ? p.rm : p.rl); }
    },
    // a Greek house: a white cube, two windows, a flat roof of pale tiles; every other one a little gable
    thin(g, p, x, b, w, gable) {
      fill(g, p, x, b - 3, b, w, 'wl', 'wm', 'ws');
      put(g, x + 1, b, DOOR); put(g, x + 1, b - 1, DOOR);
      if (w >= 5) { put(g, x + w - 2, b - 2, DOOR); put(g, x + 1, b - 3, p.ws); }
      for (let k = 0; k < w; k++) put(g, x + k, b - 4, k === w - 1 ? p.rd : (k === 0 ? p.rl : p.rm));
      if (gable && w >= 5) cone(g, p, x + 1, b - 5, [w - 2, w - 4].filter(v => v > 0));
    },
    // a roundhouse: a wattle wall, a tall cone of thatch, a smoke hole
    hut(g, p, x, b, w) {
      for (let y = b - 1; y <= b; y++) for (let k = 0; k < w; k++) put(g, x + k, y, (k + y) & 1 ? side(p, k, w, 'wl', 'wm', 'ws') : p.wm);
      put(g, x + (w >> 1), b, DOOR); put(g, x + (w >> 1), b - 1, DOOR);
      cone(g, p, x, b - 2, [w, w, w - 2, w - 2, w - 4, w - 6].filter(v => v > 0));
      put(g, x + (w >> 1), b - 7 + (w < 7 ? 1 : 0), p.rd);
    },
    // a flat-roofed block: tall plaster, a sunlit roof slab, a window (Punic: a purple awning over the door)
    block(g, p, x, b, w, tall) {
      const hb = tall ? 5 : 4;
      fill(g, p, x, b - hb + 1, b, w, 'wl', 'wm', 'ws');
      for (let k = 0; k < w; k++) put(g, x + k, b - hb, k === w - 1 ? p.rd : p.rl);
      put(g, x + 2, b, DOOR); put(g, x + 2, b - 1, DOOR);
      if (w >= 5) put(g, x + w - 2, b - 2, DOOR);
      if (p.awn) for (let k = 1; k <= 3; k++) put(g, x + k, b - 2, (k & 1) ? p.ac : p.wl);
    },
    // a mud-brick block, every other one under a small dome (Parthia, Armenia)
    domehouse(g, p, x, b, w, domed) {
      KINDS.block(g, p, x, b, w, false);
      if (domed) cone(g, p, x + ((w - 5) >> 1), b - 5, [5, 5, 3]);
    },
    // white or timber walls under a steep roof whose eaves stand out (Pontus; the Dacians in timber and shingle)
    steep(g, p, x, b, w) {
      fill(g, p, x, b - 2, b, w, 'wl', 'wm', 'ws');
      put(g, x + 1, b, DOOR); put(g, x + 1, b - 1, DOOR);
      if (w >= 5) put(g, x + w - 2, b - 1, DOOR);
      cone(g, p, x - 1, b - 3, [w + 2, w, w - 2, w - 4].filter(v => v > 0));
    },
    // a longhouse: a long, low timber wall, its posts showing, under a hipped thatch
    longhouse(g, p, x, b, w) {
      for (let y = b - 1; y <= b; y++) for (let k = 0; k < w; k++) put(g, x + k, y, k % 3 === 0 ? p.sm : side(p, k, w, 'wl', 'wm', 'ws'));
      const c = x + (w >> 1); put(g, c, b, DOOR); put(g, c, b - 1, DOOR);
      [w + 2, w, w - 2, w - 4].forEach((ww, r) => { const xx = x + ((w - ww) >> 1); for (let k = 0; k < ww; k++) put(g, xx + k, b - 2 - r, k < ww / 2 - 0.5 ? p.rl : (k === ww - 1 ? p.rd : p.rm)); });
    },
    // mapalia: low hide huts, their rounded roofs ribbed like an upturned boat's keel
    mapalia(g, p, x, b, w) {
      fill(g, p, x, b - 1, b, w, 'wl', 'wm', 'ws');
      const c = x + (w >> 1); put(g, c, b, DOOR); put(g, c, b - 1, DOOR);
      [w, w, w - 2].forEach((ww, r) => { const xx = x + ((w - ww) >> 1); for (let k = 0; k < ww; k++) put(g, xx + k, b - 2 - r, k < ww / 2 - 0.5 ? p.rl : (k === ww - 1 ? p.rd : p.rm)); });
      for (let r = 0; r < 2; r++) for (let k = 2; k < w - 1; k += 3) put(g, x + k, b - 2 - r, p.rd);
    },
    // the nomads' house: a felt tent on its four-wheeled cart, or, every other one, pitched on the ground; a band of
    // red felt round it
    wagontent(g, p, x, b, w, onWagon) {
      if (onWagon) {
        for (const wx of [x + 1, x + w - 3]) { put(g, wx, b, DOOR); put(g, wx + 1, b, DOOR); put(g, wx, b - 1, DOOR); put(g, wx + 1, b - 1, DOOR); }
        for (let k = 0; k < w; k++) put(g, x + k, b - 2, POLE);
        for (let y = b - 5; y <= b - 3; y++) for (let k = 0; k < w; k++) put(g, x + k, y, y === b - 4 ? (k === w - 1 ? p.ws : p.ac) : side(p, k, w, 'wl', 'wm', 'ws'));
        for (let k = 1; k < w - 1; k++) put(g, x + k, b - 6, k === w - 2 ? p.rm : p.rl);
        for (let k = 2; k < w - 2; k++) put(g, x + k, b - 7, p.rl);
      } else {
        for (let y = b - 2; y <= b; y++) for (let k = 0; k < w; k++) put(g, x + k, y, y === b - 2 ? (k === w - 1 ? p.ws : p.ac) : side(p, k, w, 'wl', 'wm', 'ws'));
        const c = x + (w >> 1); put(g, c, b, DOOR); put(g, c - 1, b, DOOR); put(g, c, b - 1, DOOR); put(g, c - 1, b - 1, DOOR);
        for (let k = -1; k <= w; k++) put(g, x + k, b - 3, k <= 0 ? p.rl : (k >= w - 1 ? p.rd : p.rm));
        for (let k = 1; k < w - 1; k++) put(g, x + k, b - 4, k === w - 2 ? p.rm : p.rl);
        for (let k = 2; k < w - 2; k++) put(g, x + k, b - 5, p.rl);
      }
    },
    // a stone house under a flat earth roof, its corbelled middle raised round the smoke hole (the darbazi houses)
    earthroof(g, p, x, b, w) {
      fill(g, p, x, b - 2, b, w, 'wl', 'wm', 'ws');
      put(g, x + 1, b, DOOR); put(g, x + 1, b - 1, DOOR);
      if (w >= 5) put(g, x + w - 2, b - 1, DOOR);
      for (let k = -1; k <= w; k++) put(g, x + k, b - 3, k === w ? p.rd : (k <= 0 ? p.rl : p.rm));
      for (let k = 1; k < w - 1; k++) put(g, x + k, b - 4, k === w - 2 ? p.rm : p.rl);
      for (let k = 2; k < w - 2; k++) put(g, x + k, b - 5, k === (w >> 1) ? p.rd : p.rl);
    },
    // a black goat-hair tent: a long low roof in stripes on its poles, a band of undyed wool, the front open
    blacktent(g, p, x, b, w) {
      const pole = p.hs || POLE;
      for (let y = b - 1; y <= b; y++) for (let k = 0; k < w; k++) put(g, x + k, y, (k === 0 || k === w - 1 || k === (w >> 1)) ? pole : DOOR);
      for (let k = 0; k < w; k++) put(g, x + k, b - 2, k === w - 1 ? p.ws : p.ac);
      for (let k = -1; k <= w; k++) put(g, x + k, b - 3, k === w ? p.rd : ((k & 1) ? p.rm : p.rl));
      for (let k = 0; k < w; k++) put(g, x + k, b - 4, k === w - 1 ? p.rd : ((k & 1) ? p.rl : p.rm));
    },

    // ── the landmarks: a building or a monument, never a tower ──
    // a temple: two steps, columns, the beam, the pediment (Roman tiled, Greek marble)
    temple(g, p, x, b, w, greek) {
      for (let k = 0; k < w; k++) put(g, x + k, b, k === w - 1 ? p.sd : p.sm);
      for (let k = 1; k < w - 1; k++) put(g, x + k, b - 1, k === 1 ? p.sl : p.sm);
      for (let y = b - 5; y <= b - 2; y++) for (let k = 1; k < w - 1; k++) put(g, x + k, y, (k & 1) ? p.ac : (y === b - 5 ? p.ws : DOOR));
      for (let k = 0; k < w; k++) put(g, x + k, b - 6, greek ? (k === w - 1 ? p.wm : p.ac) : (k === w - 1 ? p.ws : p.wl));
      for (let k = 0; k < w; k++) put(g, x + k, b - 7, greek ? p.wm : (k === w - 1 ? p.rd : p.rm));
      for (let r = 1, ww = w - 2, xx = x + 1; ww > 0; r++, ww -= 4, xx += 2)
        for (let k = 0; k < ww; k++) put(g, xx + k, b - 7 - r, greek ? (k < ww / 2 ? p.ac : p.wm) : (k < ww / 2 ? p.rl : p.rm));
    },
    // a Greek acropolis: the temple on its rock, a path up
    acropolis(g, p, x, b, w) {
      cone(g, earth(p), x - 2, b, [w + 4, w + 4, w + 2]);
      put(g, x + 1, b, p.sd); put(g, x + 2, b - 1, p.sd); put(g, x + 3, b - 2, p.sd);
      KINDS.temple(g, p, x, b - 3, w, true);
    },
    // Macedon's palace: a colonnade below, a row of windows above, a gold ridge
    palace(g, p, x, b, w) {
      for (let k = 0; k < w; k++) put(g, x + k, b, k === w - 1 ? p.sd : p.sm);
      for (let y = b - 3; y < b; y++) for (let k = 0; k < w; k++) put(g, x + k, y, (k & 1) ? p.ac : (y === b - 3 ? p.ws : DOOR));
      for (let y = b - 6; y <= b - 4; y++) for (let k = 0; k < w; k++) put(g, x + k, y, k === w - 1 ? p.ws : (y === b - 5 && (k % 3) === 1 ? DOOR : p.wl));
      tiles(g, p, x, b - 7, w, 0);
      for (let k = 1; k < w - 1; k++) put(g, x + k, b - 8, k === (w >> 1) ? p.x : p.rl);
    },
    // a hall: a long thatched roof over a timber or stone front, its door between two posts
    hall(g, p, x, b, w) {
      for (let y = b - 2; y <= b; y++) for (let k = 0; k < w; k++) put(g, x + k, y, (k % 3) === 0 ? p.sm : side(p, k, w, 'wl', 'wm', 'ws'));
      const c = x + (w >> 1);
      for (let y = b - 2; y <= b; y++) { put(g, c, y, DOOR); put(g, c - 1, y, y === b - 2 ? p.sd : DOOR); }
      [w + 2, w + 2, w, w - 2, w - 4, w - 6].forEach((ww, r) => {
        if (ww <= 0) return;
        const xx = x + ((w - ww) >> 1);
        for (let k = 0; k < ww; k++) put(g, xx + k, b - 3 - r, k < ww / 2 - 0.5 ? p.rl : (k === ww - 1 ? p.rd : p.rm));
      });
    },
    // the hall on its rock (a hill-fort's top)
    hillhall(g, p, x, b, w) {
      cone(g, earth(p), x - 2, b, [w + 4, w + 4, w + 2]);
      put(g, x + 1, b, p.sd); put(g, x + 2, b - 1, p.sd);
      KINDS.hall(g, p, x, b - 3, w);
    },
    // a stepped Punic sanctuary: two white tiers, purple awnings, a dark door
    sanctuary(g, p, x, b, w) {
      KINDS.block(g, p, x, b, w, false);
      KINDS.block(g, p, x + 2, b - 5, w - 4, false);
      for (let k = 1; k < w - 1; k++) put(g, x + k, b - 3, (k & 1) ? p.ac : p.wm);
      const c = x + (w >> 1); put(g, c, b, DOOR); put(g, c, b - 1, DOOR); put(g, c - 1, b, DOOR); put(g, c - 1, b - 1, DOOR);
    },
    // an Iberian great house: a porch of square stone pillars, an upper storey with small windows, a flat clay roof
    // whose eave stands a px proud of the walls
    greathouse(g, p, x, b, w) {
      for (let y = b - 2; y <= b; y++) for (let k = 0; k < w; k++) put(g, x + k, y, (k & 1) ? DOOR : (k === w - 1 ? p.ws : (k === 0 ? p.wl : p.wm)));
      for (let k = 0; k < w; k++) put(g, x + k, b - 3, k === w - 1 ? p.ws : p.wm);
      for (let y = b - 6; y <= b - 4; y++) for (let k = 0; k < w; k++) put(g, x + k, y, y === b - 5 && k % 3 === 1 ? DOOR : side(p, k, w, 'wl', 'wm', 'ws'));
      for (let k = -1; k <= w; k++) put(g, x + k, b - 7, k === w ? p.rd : p.rm);
      for (let k = 0; k < w; k++) put(g, x + k, b - 8, k === w - 1 ? p.rm : p.rl);
    },
    // an Egyptian pylon: two battered towers under their cornice, a blue band, the gate between under a gold disc
    pylon(g, p, x, b, w) {
      const tw = (w - 3) >> 1;
      for (let s = 0; s < 2; s++) {
        const x0 = s ? x + w - tw : x;
        for (let r = 0; r < PYLON_H; r++) for (let k = 0; k < tw; k++) {
          const outer = s ? k === tw - 1 : k === 0;
          if (outer && r >= PYLON_H - 4 && r < PYLON_H - 1) continue;              // the face leans in near the top
          put(g, x0 + k, b - r, r === PYLON_H - 1 ? (k === tw - 1 ? p.sm : p.sl) : (r === PYLON_H - 2 ? p.ws : (k === 0 ? p.wl : (k === tw - 1 ? p.ws : p.wm))));
        }
        for (let k = 0; k < tw; k++) put(g, x0 + k, b - 5, p.ac);
      }
      for (let r = 0; r < 7; r++) for (let k = tw; k < w - tw; k++) put(g, x + k, b - r, r === 6 ? p.sl : (r === 5 ? p.x : (r === 4 ? p.wm : DOOR)));
    },
    // a Parthian iwan: a brick hall round one great vault framed in turquoise, a turquoise band and merlons above
    iwan(g, p, x, b, w) {
      fill(g, p, x, b - 8, b, w, 'wl', 'wm', 'ws');
      for (let k = 0; k < w; k++) { put(g, x + k, b - 9, k === w - 1 ? p.ad : p.ac); if (!(k & 1)) put(g, x + k, b - 10, k === w - 1 ? p.ws : p.wl); }
      const c = x + (w >> 1);
      for (let y = b - 4; y <= b; y++) { for (let k = -2; k <= 2; k++) put(g, c + k, y, DOOR); put(g, c - 3, y, p.ac); put(g, c + 3, y, p.ad); }
      for (let k = -1; k <= 1; k++) put(g, c + k, b - 5, DOOR);
      put(g, c - 2, b - 5, p.ac); put(g, c + 2, b - 5, p.ad);
      put(g, c, b - 6, DOOR); put(g, c - 1, b - 6, p.ac); put(g, c + 1, b - 6, p.ad); put(g, c, b - 7, p.ac);
      if (c - 3 - x >= 3) for (const nx of [x + 1, x + w - 2]) for (let y = b - 3; y <= b - 1; y++) put(g, nx, y, DOOR);
    },
    // Pontus: the kings' tomb cut in the cliff (Amaseia): a sheer rock, its crown broken, one deep arched recess and
    // the tomb's pale columned front standing in it
    tombs(g, p, x, b, w) {
      const R = earth(p);
      cone(g, R, x - 1, b, [w + 2, w + 2, w + 2, w + 2, w + 2, w + 2, w + 2, w]);
      put(g, x + 1, b - 8, R.rl); put(g, x + 2, b - 8, R.rl); put(g, x + w - 3, b - 8, R.rm);
      for (let k = 0; k < w; k += 4) put(g, x + k, b - 2, R.rd);
      const c = x + (w >> 1);
      for (let y = b - 6; y <= b; y++) for (let k = -3; k <= 3; k++) if (!(y === b - 6 && Math.abs(k) === 3)) put(g, c + k, y, DOOR);
      for (let k = -2; k <= 2; k++) put(g, c + k, b - 3, p.wl);
      for (let k = -1; k <= 1; k++) put(g, c + k, b - 4, k === 1 ? p.wm : p.wl);
      put(g, c, b - 5, p.wl);
      for (const k of [-2, 0, 2]) { put(g, c + k, b - 2, p.wl); put(g, c + k, b - 1, k === 2 ? p.wm : p.wl); }
      for (let k = -3; k <= 3; k++) put(g, c + k, b, R.rm);
    },
    // a Numidian royal tumulus (the Medracen): low and broad — a drum ringed with engaged columns, a cornice, a
    // stepped cone with a flat crown
    tumulus(g, p, x, b, w) {
      for (let y = b - 1; y <= b; y++) for (let k = 0; k < w; k++) put(g, x + k, y, (k & 1) ? (k === w - 1 ? p.sd : p.sm) : (k === w - 1 ? p.sm : p.sl));
      for (let k = -1; k <= w; k++) put(g, x + k, b - 2, k === w ? p.sd : p.sl);
      [w, w - 2, w - 4, w - 6].forEach((ww, r) => { const xx = x + ((w - ww) >> 1); for (let k = 0; k < ww; k++) put(g, xx + k, b - 3 - r, k === ww - 1 ? p.sd : (k === 0 ? p.sl : (r & 1 ? p.sl : p.sm))); });
    },
    // a Dacian ring sanctuary: the oval floor of andesite, the ring of timber posts round it — the far ones tall,
    // the near ones, seen from above, short — and the stone sun laid flat in the middle
    ring(g, p, x, b, w) {
      const fl = (y, a, z) => { for (let k = a; k <= z; k++) put(g, x + k, y, k === z ? p.sd : (k === a ? p.sl : p.sm)); };
      fl(b - 1, 2, w - 3); fl(b - 2, 0, w - 1); fl(b - 3, 0, w - 1); fl(b - 4, 2, w - 3);
      const c = x + (w >> 1);
      for (let k = -2; k <= 2; k++) put(g, c + k, b - 3, p.ac);
      put(g, c, b - 2, p.ac);
      const post = (k, foot, h, col) => { for (let y = foot - h + 1; y <= foot; y++) put(g, x + k, y, col); };
      for (let k = 2; k <= w - 3; k += 3) post(k, b - 5, 5, p.wm);
      post(0, b - 4, 6, p.wl); post(w - 1, b - 4, 6, p.ws);
      for (let k = 1; k <= w - 2; k += 3) post(k, b, 2, k > w / 2 ? p.ws : p.wl);
    },
    // a king's barrow: a broad earth mound, a stone warrior standing on its crown
    kurgan(g, p, x, b, w) {
      cone(g, earth(p), x - 2, b, [w + 4, w + 4, w + 2, w, w - 2, w - 6].filter(v => v > 0));
      const c = x + (w >> 1), t = b - 6;
      put(g, c, t - 4, p.x);
      for (let y = t - 3; y <= t; y++) { put(g, c - 1, y, p.x); put(g, c, y, y === t - 1 ? p.ws : p.x); }
    },
    // a citadel on its crag (Armaztsikhe above Mtskheta): a crenellated wall round the top, its gate, and behind it
    // the king's hall, set back in darker stone, under an earth roof
    hillfort(g, p, x, b, w) {
      cone(g, { rl: p.sm, rm: p.sd, rd: p.sd }, x - 2, b, [w + 4, w + 4, w + 2, w + 2, w]);
      const t = b - 5;
      for (let y = t - 4; y <= t - 2; y++) for (let k = 2; k < w - 2; k++) put(g, x + k, y, k === w - 3 ? p.ws : p.wm);
      for (let k = 1; k < w - 1; k++) put(g, x + k, t - 5, k === w - 2 ? p.rd : (k === 1 ? p.rl : p.rm));
      for (let k = 3; k < w - 3; k++) put(g, x + k, t - 6, k === w - 4 ? p.rm : p.rl);
      for (let y = t - 1; y <= t; y++) for (let k = 0; k < w; k++) put(g, x + k, y, side(p, k, w, 'wl', 'wl', 'ws'));
      for (let k = 0; k < w; k += 2) put(g, x + k, t - 2, k === w - 1 ? p.ws : p.wl);
      const c = x + (w >> 1);
      for (let y = t - 1; y <= t; y++) { put(g, c, y, DOOR); put(g, c - 1, y, DOOR); }
    },
    // the Nabataeans' tomb in its rock (as at Hegra): a red boulder, the crow-stepped front cut in its face with a
    // doorway and its beam
    highplace(g, p, x, b, w) {
      const R = { rl: p.sm, rm: p.sd, rd: p.sd };
      cone(g, R, x - 1, b, [w + 2, w + 2, w + 2, w + 2, w + 2, w, w - 2]);
      const c = x + (w >> 1), F = p.x;
      for (let y = b - 5; y <= b; y++) for (let k = -2; k <= 2; k++) put(g, c + k, y, k === 2 ? R.rm : F);
      put(g, c - 2, b - 6, F); put(g, c + 2, b - 6, R.rm); put(g, c - 2, b - 5, R.rl); put(g, c + 2, b - 5, R.rm);
      put(g, c - 1, b - 6, F); put(g, c + 1, b - 6, F); put(g, c - 1, b - 7, F); put(g, c + 1, b - 7, F);
      for (let k = -1; k <= 1; k++) put(g, c + k, b - 3, R.rd);
      put(g, c, b, DOOR); put(g, c, b - 1, DOOR); put(g, c - 1, b, DOOR); put(g, c - 1, b - 1, DOOR);
    },

    // ── the tall marks: a city's one, a capital's two ──
    // a square tower: stone, crenels, an arrow slit, a door
    tower(g, p, x, b, w, h) {
      w = w || 5; h = h || 12;
      fill(g, p, x, b - h + 1, b, w, 'sl', 'sm', 'sd');
      for (let k = 0; k < w; k += 2) put(g, x + k, b - h, k === 0 ? p.sl : p.sm);
      const c = x + (w >> 1);
      if (h >= 8) { put(g, c, b - h + 3, DOOR); put(g, c, b - h + 4, DOOR); }
      if (h >= 6) { put(g, c, b, DOOR); put(g, c, b - 1, DOOR); }
    },
    // an obelisk on its base, its gilt tip
    obelisk(g, p, x, b, w, h) {
      for (let k = -1; k <= 3; k++) put(g, x + k, b, k === 3 ? p.sd : p.sm);
      for (let y = b - h + 3; y < b; y++) for (let k = 0; k < 3; k++) put(g, x + k, y, k === 0 ? p.sl : (k === 2 ? p.sd : p.sm));
      put(g, x, b - h + 2, p.x); put(g, x + 1, b - h + 2, p.x); put(g, x + 2, b - h + 2, p.sd); put(g, x + 1, b - h + 1, p.x);
    },
    // a camp's standard: a tall wooden pole on its foot, a cross-bar, a finial, a horse-tail where the people ride
    standard(g, p, x, b, w, h) {
      const wood = p.hs || p.wl, tip = p.g || p.x || p.sl;
      for (let y = b - h + 1; y <= b; y++) put(g, x + 2, y, wood);
      put(g, x + 1, b, wood); put(g, x + 3, b, wood);
      put(g, x + 1, b - h + 2, wood); put(g, x + 3, b - h + 2, wood); put(g, x + 2, b - h + 1, tip);
      if (p.hd) for (let r = 3; r <= 4; r++) { put(g, x + 1, b - h + r, p.hd); put(g, x + 3, b - h + r, p.hd); }
    },
  };
  const PYLON_H = 9;
  // a home's width where it isn't 5 (the long ones)
  const HOME_W = { longhouse: 7, blacktent: 7, mapalia: 6, wagontent: 7 };
  // the landmarks that stand on their own rock or mound (no platform)
  const OWN_GROUND = new Set(['kurgan', 'highplace', 'tumulus', 'tombs', 'hillfort', 'ring']);

  // Walls round the footprint [L, R]: a back line and sides behind the houses; in front a wall of WALL_H rows with
  // crenels, a gate; towers at the corners (fort II), a gatehouse and higher towers (fort III). Timber builders'
  // fort I a palisade of pointed stakes.
  const WALL_H = fort => (fort >= 3 ? 3 : 2);
  function walls(g, p, wood, fort, L, R, top, yb) {
    const back = () => stamp(g, t => {
      for (let x = L; x <= R; x++) { put(t, x, top, x === L ? p.sl : p.sm); put(t, x, top + 1, p.sd); }
      for (let y = top; y < yb; y++) { put(t, L, y, p.sl); put(t, L + 1, y, p.sm); put(t, R, y, p.sd); put(t, R - 1, y, p.sm); }
      for (let x = L; x <= R; x += 2) put(t, x, top - 1, wood ? p.sm : p.sl);
    });
    const front = () => stamp(g, t => {
      const hgt = WALL_H(fort);
      for (let y = yb - hgt + 1; y <= yb; y++) for (let x = L; x <= R; x++)
        put(t, x, y, wood ? ((x & 1) ? p.sm : p.sl) : (y === yb - hgt + 1 ? p.sl : (y === yb ? p.sd : ((x + y) % 4 === 0 ? p.sd : p.sm))));
      for (let x = L; x <= R; x += 2) put(t, x, yb - hgt, wood ? p.sm : p.sl);
      const gx = (L + R) >> 1;
      for (let y = yb - hgt + 1; y <= yb; y++) { put(t, gx, y, DOOR); put(t, gx + 1, y, DOOR); }
    });
    const towers = () => {
      if (fort < 2) return;
      const th = fort >= 3 ? 8 : 6;
      stamp(g, t => KINDS.tower(t, p, L - 1, yb, 3, th));
      stamp(g, t => KINDS.tower(t, p, R - 1, yb, 3, th));
      if (fort >= 3) {
        const gx = (L + R) >> 1;
        stamp(g, t => { KINDS.tower(t, p, gx - 1, yb, 4, th - 2); for (let y = yb - 2; y <= yb; y++) for (let k = 1; k <= 2; k++) put(t, gx - 1 + k, y, DOOR); });
      }
    };
    return { back, front, towers };
  }

  // A town by tier, few buildings, each placed by hand: 1 a house and what stands by its farm; 2 two houses; 3 the
  // landmark, on its platform unless it has its own ground, a house either side in front of its corners; 4 and a
  // tall mark rising behind the right-hand house; 5 one behind each — none where the walls have their own towers
  // (fort II up). [kind, x, bottom row, width, variant] on a ground row IB.
  const IB = 40;
  function layout(st, tier, fort) {
    const H = st.home, hw = HOME_W[H] || 5, L = [];
    if (tier <= 1) { L.push([H, 0, IB, hw + 1, false], [st.farm || 'field', hw + 3, IB, 5]); return { items: L }; }
    if (tier === 2) { L.push([H, 0, IB, hw, true], [H, hw + 2, IB - 1, hw, false]); return { items: L }; }
    const lm = tier >= 5 && st.lm5 ? st.lm5 : st.lm, lw = 9, lx = hw, hR = lx + lw;
    const pr = OWN_GROUND.has(lm) ? 0 : (tier >= 5 ? 2 : 1), lb = IB - 1 - pr;
    const mk = st.mark || 'tower', mh = (tier >= 5 ? 9 : 8) + (mk === 'tower' ? 0 : 2);
    // a tall mark, 3 px wide, its middle over the house's (a standard's pole is its painter's x + 2)
    const mark = hx => L.push([mk, hx + (hw >> 1) - (mk === 'standard' ? 2 : 1), IB - 1, 3, mh]);
    if (fort < 2 && tier >= 4) mark(hR);
    if (fort < 2 && tier >= 5) mark(0);
    if (pr) L.push(['podium', lx - pr, IB - 1, lw + 2 * pr, pr]);
    L.push([lm, lx, lb, lw, st.greek]);
    L.push([H, 0, IB + (tier >= 5 ? 2 : 1), hw, false], [H, hR, IB + (tier >= 4 ? 2 : 1), hw, true]);
    return { items: L, lm };
  }

  // Stamp a part drawn by fn(tmp) with its own 1-px dark outline, so a building in front
  // stays apart from the one behind it.
  function stamp(g, fn) {
    const t = grid(g.w, g.h);
    fn(t);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (get(t, x, y)) continue;
      if (get(t, x - 1, y) || get(t, x + 1, y) || get(t, x, y - 1) || get(t, x, y + 1)) put(g, x, y, INK);
    }
    for (let i = 0; i < t.d.length; i++) if (t.d[i]) g.d[i] = t.d[i];
  }

  // Crop to the drawn px: RGBA + the art px (ax, ay) that sits on the node.
  function finish(g, axWork, ayWork) {
    let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1;
    for (let i = 0; i < g.d.length; i++) if (g.d[i]) { const x = i % g.w, y = (i / g.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = get(g, x + x0, y + y0);
      if (!c) continue;
      const o = (y * w + x) * 4;
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
    }
    return { w, h, ax: axWork - x0, ay: ayWork - y0, data };
  }

  // The capital's flag, frame by frame: [dx, dy, part] from the pole's top (L the lit px, F the cloth, D its shade).
  // Frame 0 is the still; 1–3 the fly end dipping, rippling and lifting (the overlay plays them); 'pole' the pole
  // alone.
  const FLAG_COLS = [[0, 0, 0, 0], [0, 0, 1, 1], [0, 1, 1, 0], [0, 0, 0, -1]];   // each column's drop, a frame
  function flagFrame(wave) {
    if (wave === 'pole') return [];
    const drop = FLAG_COLS[wave || 0], out = [];
    for (let k = 1; k <= 4; k++) for (let r = 0; r < 3; r++) out.push([k, r + drop[k - 1], k === 1 ? 'L' : (r === 2 || k === 4 ? 'D' : 'F')]);
    return out;
  }
  const FLAG_FRAMES = 4;

  // A town sprite: style (a STYLES key), tier 1–5, fort 0–3, flag [r,g,b] (a faction capital's: the town's only flag,
  // on its landmark's crown) or null, wave (the flag's frame, 0 the still, or 'pole'). A flagged sprite carries .bare
  // (the same town without the flag) and every sprite .look (what it was painted from).
  const _sprites = new Map();
  function sprite(style, tier, fort, flag, wave) {
    const key = style + '|' + tier + '|' + fort + '|' + (flag ? flag.join(',') : '') + '|' + (wave || 0);
    let s = _sprites.get(key);
    if (s) return s;
    const st = STYLES[style] || STYLES.roman, p = st.p;
    const GW = 84, GH = 64, OX = 14;
    const g = grid(GW, GH);
    const lay = layout(st, tier, fort);
    const paint = (t, [k, x, b, w, f]) => KINDS[k](t, p, x, b, w, f);
    // a herd's animal stands by an open camp only
    const items = lay.items.filter(it => !(fort && (it[0] === 'horse' || it[0] === 'camel'))).map(it => { const c = it.slice(); c[1] += OX; return c; });
    const probe = grid(GW, GH);
    items.forEach(it => paint(probe, it));
    let x0 = GW, x1 = -1, top = GH;
    for (let i = 0; i < probe.d.length; i++) if (probe.d[i]) { const x = i % GW, y = (i / GW) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); top = Math.min(top, y); }
    const yb = IB + 2 + WALL_H(fort), wl = fort ? walls(g, p, st.wood && fort === 1, fort, x0 - 2, x1 + 2, Math.max(top + 6, IB - 9), yb) : null;
    if (wl) wl.back();
    items.map((it, i) => [it, i]).sort((a, c) => a[0][2] - c[0][2] || a[1] - c[1]).forEach(([it]) => stamp(g, t => paint(t, it)));
    if (wl) { wl.front(); wl.towers(); }
    // a capital's flag, standing on the landmark's crown in the middle
    if (flag) {
      const lmIt = items.find(it => it[0] === lay.lm);
      const lx = lmIt ? lmIt[1] + (lmIt[3] >> 1) : (x0 + x1) >> 1;
      let fy = 0; while (fy < GH && !get(g, lx, fy)) fy++;
      const ft = fy - 5;
      const L = flag.map(v => Math.min(255, v + 70)), D = flag.map(v => Math.round(v * 0.72)), col = { L, F: flag, D };
      stamp(g, t => {
        for (let y = ft; y < fy; y++) put(t, lx, y, POLE);
        flagFrame(wave).forEach(([dx, dy, c]) => put(t, lx + dx, ft + dy, col[c]));
      });
    }
    s = finish(g, (x0 + x1 + 1) >> 1, fort ? yb : IB + 3);
    s.look = { style, tier, fort, flag };
    if (flag && !wave) s.bare = sprite(style, tier, fort, null);
    if (_sprites.size > 512) _sprites.clear();
    _sprites.set(key, s);
    return s;
  }

  // ── the marks: rows of chars, '.' empty, a letter a colour; outlined in ink ─
  const INKC = [38, 24, 14];
  const MK = {
    tent: ['...a...', '..aab..', '.aaabb.', 'aaadbbb'],
    // a siege tower: crenels, hides in the besieger's colours on the top storeys, braced
    // timber, a drawbridge down toward the wall (faces east), wheels
    tower: ['.k.k.k..', '.kkkkk..', '.rRRRo..', '.rRRRott', '.rRRRo..', '.tTTTt..', '.toTot..', '.tToTt..', '.toTot..', '.tToTt..', '.tTTTt..', '.oo.oo..'],
    onager: ['a......', '.a.....', '..a....', '...a.u.', 'wwwwwww', '.o...o.'],
    legatus: ['g...hh.', 'k..hsh.', 'k..www.', 'kwwwrww', 'k..wrw.', 'k..www.', 'k..w.w.', 'k..f.f.'],
    vexillum: ['pvvv', 'pvyv', 'pvvv', 'p.v.', 'p...', 'p...', 'p...', 'p...', 'p...'],
    // one of your agents: a pointed hood, the face on the side it looks to, a cloak widening to its
    // hem, a belt in your colours
    agent: ['...h...', '..hhh..', '..hhs..', '..ccc..', '.cvvvc.', '.ccdcc.', 'cccdccc', '.f...f.'],
  };
  const flip = rows => rows.map(r => [...r].reverse().join(''));
  const SIEGE_BAR = 5;                        // art rows the progress bar adds under a town
  const lighten = c => c.map(v => Math.min(255, v + 70));

  // The px of sea zone zk (seas.sea's index) on region id's shore nearest (x, y): a zone px beside
  // the region's land, else (a narrow range between them) the nearest zone px in its box grown by
  // 12 (on the first grid). null if none.
  function shoreOn(seas, id, zk, x, y) {
    const rk = seas.index[id], b = rk && seas.box[rk], G = 12 * MAP_ART_SCALE;
    if (!b || b[2] < 0) return null;
    let shore = null, sd = Infinity, any = null, ad = Infinity;
    for (let Y = Math.max(1, b[1] - G); Y <= Math.min(H - 2, b[3] + G); Y++) {
      for (let X = Math.max(1, b[0] - G); X <= Math.min(W - 2, b[2] + G); X++) {
        const k = Y * W + X;
        if (seas.sea[k] !== zk) continue;
        const d = (X - x) ** 2 + (Y - y) ** 2;
        if (d < ad) { ad = d; any = [X, Y]; }
        if (d < sd && (seas.map[k - 1] === rk || seas.map[k + 1] === rk || seas.map[k - W] === rk || seas.map[k + W] === rk)) { sd = d; shore = [X, Y]; }
      }
    }
    return shore || any;
  }

  // A blockade's picket (compose: { cx, cy, ux, uy (out to sea), px, py (along the shore), half, depth, e, w (the boat
  // facing east, west) }): its three boats at time tt (s), a lap in 46 s, a px up on the swell now and then →
  // [{ sp, x0, y0 }] (map-fx-idle.js rows them along; at 0 the still)
  const PICKET_LAP = 46, BOOM = [[116, 74, 38], [150, 100, 52], [38, 24, 14]];
  function picketAt(L, tt) {
    const out = [];
    for (let k = 0; k < 3; k++) {
      const th = ((tt / PICKET_LAP + k / 3) % 1) * Math.PI * 2;
      const x = Math.round(L.cx + L.px * Math.cos(th) * L.half + L.ux * Math.sin(th) * L.depth), y = Math.round(L.cy + L.py * Math.cos(th) * L.half + L.uy * Math.sin(th) * L.depth);
      const sp = -L.px * Math.sin(th) * L.half + L.ux * Math.cos(th) * L.depth < 0 ? L.w : L.e, bob = Math.floor(tt / 1.2 + k) % 2;
      out.push({ sp, x0: x - sp.ax, y0: y - sp.ay - bob });
    }
    return out;
  }

  // Composes every town and its marks into out (W×H RGBA, cleared first). towns: [{ x, y
  // (the node's art px), sprite, seen (drawn — fog), siege: { p (0–100), rgb } | null,
  // blockade: { e, w } (the blockading navy's picket boat facing east and west, II.mapHosts.picketBoat) | null,
  // blockadeZones (the seas the fleets hold; the picket in the first), envoy: rgb | null,
  // agent: rgb | null }]; marks only on seen towns. cls: the mask's classes (0 water). taken: a
  // W×H scratch Uint8Array. live (the living map): a list the moving parts go to — { k: 'town' |
  // 'tower' | 'onager' | 'camp' | 'fire' | 'smoke' | 'picket' | 'envoy' | 'agent', id (the town's),
  // … }; the flags, onagers, stones, pickets, envoys and agents are then left out of out (their px
  // still taken). chips: the name chips' boxes [x0, y0, x1, y1] (chipBoxes) a picket keeps off, or
  // none. seas: map-regions' id-maps (II.mapRegions.grid()), to row a picket in its fleet's sea, or
  // none (any water by the town). Pure.
  function compose(towns, cls, out, taken, live, chips, seas) {
    out.fill(0); taken.fill(0);
    const set = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const b = (y * W + x) * 4; out[b] = c[0]; out[b + 1] = c[1]; out[b + 2] = c[2]; out[b + 3] = 255; };
    const clear = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) out[(y * W + x) * 4 + 3] = 0; };
    const land = k => cls[k] !== 0, water = k => cls[k] === 0;
    const blitTown = t => {
      const sp = t.sprite, x0 = t.x - sp.ax, y0 = t.y - sp.ay;
      for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
        const a = (y * sp.w + x) * 4;
        if (sp.data[a + 3]) set(x0 + x, y0 + y, [sp.data[a], sp.data[a + 1], sp.data[a + 2]]);
      }
    };
    // every town's footprint is taken, fog or not; the seen ones are drawn
    for (const t of towns) {
      const sp = t.sprite, x0 = t.x - sp.ax, y0 = t.y - sp.ay;
      for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
        const X = x0 + x, Y = y0 + y;
        if (sp.data[(y * sp.w + x) * 4 + 3] && X >= 0 && Y >= 0 && X < W && Y < H) taken[Y * W + X] = 1;
      }
    }
    for (const t of towns) if (t.seen) blitTown(live && t.sprite.bare ? Object.assign({}, t, { sprite: t.sprite.bare }) : t);
    if (live) for (const t of towns) if (t.seen) live.push({ k: 'town', t });
    // the harbours (map-harbours.js): their px taken; while live, their boats, light, banner and hammer handed over
    const takePx = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) taken[y * W + x] = 1; };
    if (window.II && II.mapHarbours) for (const t of towns) if (t.seen && t.harbour && t.harbourSite) {
      const part = II.mapHarbours.bake(t, set, takePx, !!live);
      if (part && live) live.push(part);
    }

    const box = (rows, x, y) => ({ x0: x - (rows[0].length >> 1), y0: y - rows.length + 1, w: rows[0].length, h: rows.length });
    // does every px of the glyph and its outline ring pass ok(i), and is it free?
    const fits = (rows, x, y, ok) => {
      const b = box(rows, x, y);
      for (let j = -1; j <= b.h; j++) for (let i = -1; i <= b.w; i++) {
        const X = b.x0 + i, Y = b.y0 + j;
        if (X < 0 || Y < 0 || X >= W || Y >= H) return false;
        const k = Y * W + X;
        if (taken[k] || !ok(k)) return false;
      }
      return true;
    };
    // keep: only take its px (the overlay draws it)
    const glyph = (rows, cols, x, y, keep) => {
      const b = box(rows, x, y);
      const on = (i, j) => j >= 0 && i >= 0 && j < b.h && i < b.w && rows[j][i] !== '.';
      for (let j = -1; j <= b.h; j++) for (let i = -1; i <= b.w; i++) {
        const X = b.x0 + i, Y = b.y0 + j;
        if (on(i, j)) { if (!keep) set(X, Y, cols[rows[j][i]]); }
        else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) { if (!keep) set(X, Y, INKC); }
        else continue;
        if (X >= 0 && Y >= 0 && X < W && Y < H) taken[Y * W + X] = 1;
      }
    };
    const place = (rows, cands, ok) => cands.find(([x, y]) => fits(rows, x, y, ok)) || null;

    for (const t of towns) {
      if (!t.seen || !(t.siege || t.blockade || t.envoy || t.agent)) continue;
      const sp = t.sprite, nx = t.x, sx0 = nx - sp.ax, sy0 = t.y - sp.ay, bot = sy0 + sp.h - 1;
      const cx = sx0 + sp.w / 2, cy = sy0 + sp.h / 2 + 1;
      if (t.siege) {
        const fc = t.siege.rgb, fl = lighten(fc), p = t.siege.p;
        // earthworks: a ditch and a mound round the town, on open land only
        const rx = sp.w / 2 + 4, ry = sp.h / 2 + 3, ditch = [46, 30, 16], mound = [196, 164, 104], stake = [26, 16, 8];
        const ringPx = new Set();
        for (let a = 0; a < 720; a++) {
          const th = a / 720 * Math.PI * 2;
          for (const [d, c] of [[0, ditch], [-1, mound]]) {
            const x = Math.round(cx + (rx + d) * Math.cos(th)), y = Math.round(cy + (ry + d) * Math.sin(th)), k = y * W + x;
            if (x < 0 || y < 0 || x >= W || y >= H || ringPx.has(k) || taken[k] || !land(k)) continue;
            ringPx.add(k);
            set(x, y, d === 0 && ((x + y) % 4 === 0) ? stake : c);
          }
        }
        // the siege tower against the wall on the west, else the east, a little lower if the
        // shore is in the way, else below the gate; its outline one px off the town's
        const ys = [0, 1, 2, 3], low = [4, 5, 6, 7, 8], tw = MK.tower[0].length;
        const westX = sx0 - 2 - (tw - 1) + (tw >> 1), eastX = sx0 + sp.w + 1 + (tw >> 1);
        let left = true, towerAt = place(MK.tower, ys.map(d => [westX, bot + d]), land);
        if (!towerAt) { left = false; towerAt = place(flip(MK.tower), ys.map(d => [eastX, bot + d]), land); }
        if (!towerAt) { left = true; towerAt = place(MK.tower, low.map(d => [sx0, bot + d]), land); }
        if (!towerAt) { left = false; towerAt = place(flip(MK.tower), low.map(d => [sx0 + sp.w - 1, bot + d]), land); }
        if (!towerAt) left = true;
        if (towerAt) glyph(left ? MK.tower : flip(MK.tower), { k: [58, 40, 24], r: fl, R: fc, t: [138, 98, 58], T: [104, 72, 40], o: [40, 28, 18] }, towerAt[0], towerAt[1]);
        if (towerAt && live) live.push({ k: 'tower', id: t.id, rows: left ? MK.tower : flip(MK.tower), x: towerAt[0], y: towerAt[1], fc, fl });
        // the onager: the far side from the tower, then below the town, then out beyond it
        const far = [], near = [], under = [];
        for (const dy of [1, 0, 2, 3, 4]) for (let d = 5; d <= 20; d++) {
          far.push([left ? sx0 + sp.w + d : sx0 - d, bot + dy]);
          near.push([left ? sx0 - 12 - d : sx0 + sp.w + 12 + d, bot + dy]);
        }
        for (const dy of [6, 7, 8, 9, 10]) for (const d of [8, 4, 12, 0, 16]) under.push([left ? Math.round(cx) + d : Math.round(cx) - d, bot + dy]);
        let onRows = left ? MK.onager : flip(MK.onager), dir = left ? 1 : -1;
        let onAt = place(onRows, far.concat(under), land);
        if (!onAt) { onRows = flip(onRows); dir = -dir; onAt = place(onRows, near, land); }
        if (onAt) {
          glyph(onRows, { a: [170, 128, 80], u: [104, 72, 40], w: [138, 98, 58], o: [40, 28, 18] }, onAt[0], onAt[1], !!live);
          // the stone in flight, halfway to the walls
          const tx = left ? sx0 + sp.w - 3 : sx0 + 3, mx = Math.round((onAt[0] + tx) / 2), my = sy0 - 3;
          if (live) live.push({ k: 'onager', id: t.id, rows: onRows, x: onAt[0], y: onAt[1], dir, tx, mx, my, t });
          else {
            [[0, 0, [150, 146, 138]], [1, 0, [110, 106, 98]], [0, 1, [110, 106, 98]], [1, 1, [80, 76, 70]]].forEach(([dx, dy, c]) => set(mx + dx, my + dy, c));
            set(mx + 2 * dir, my + 1, [200, 196, 188]); set(mx + 4 * dir, my + 2, [170, 166, 158]);
          }
        }
        // the camp: up to three tents on land beyond the earthworks
        const tents = [];
        for (let a = 0; a < 24 && tents.length < 3; a++) {
          const th = (a / 24) * Math.PI * 2 + (left ? Math.PI : 0);
          const x = Math.round(cx + (rx + 7) * Math.cos(th)), y = Math.round(cy + (ry + 5) * Math.sin(th)) + 2;
          if (tents.some(([u, v]) => Math.abs(u - x) < 9 && Math.abs(v - y) < 6)) continue;
          if (fits(MK.tent, x, y, land)) { glyph(MK.tent, { a: fl, b: fc, d: [40, 26, 16] }, x, y); tents.push([x, y]); }
        }
        if (live && tents.length) live.push({ k: 'camp', id: t.id, tents: tents.slice(), cx, cy });
        // the damage, on the wall facing the tower (or the houses, unwalled)
        const zx = left ? sx0 + 2 : sx0 + sp.w - 5, dark = [36, 22, 12];
        const so = ((bot - 1) * W + zx + 1) * 4;
        const stone = out[so + 3] ? [out[so], out[so + 1], out[so + 2]] : [176, 167, 150];
        const rubble = [stone, stone.map(v => v * 0.7), stone.map(v => v * 0.5)];
        const fire = [[240, 128, 32], [255, 214, 80]];
        if (t.walled) {
          if (p >= 25) { set(zx + 1, bot - 1, dark); set(zx + 2, bot - 2, dark); set(zx, bot, dark); [[zx, bot + 1], [zx + 2, bot + 1]].forEach(([x, y], i) => set(x, y, rubble[i % 3])); }
          if (p >= 60) { for (let y = bot - 3; y <= bot - 2; y++) for (let x = zx; x <= zx + 2; x++) clear(x, y); [[zx - 1, bot + 1], [zx + 1, bot + 1], [zx + 3, bot + 1], [zx + 1, bot + 2]].forEach(([x, y], i) => set(x, y, rubble[i % 3])); }
          if (p >= 100) {
            for (let y = bot - 3; y <= bot; y++) for (let x = zx; x <= zx + 2; x++) set(x, y, dark);
            set(zx + 1, bot - 1, fire[0]); set(zx + 1, bot - 2, fire[1]); set(zx, bot - 1, fire[0]);
            if (live) live.push({ k: 'fire', id: t.id, px: [[zx + 1, bot - 1, 0], [zx + 1, bot - 2, 1], [zx, bot - 1, 0]] });
            [[zx - 2, bot + 1], [zx - 1, bot + 2], [zx + 3, bot + 2], [zx + 4, bot + 1]].forEach(([x, y], i) => set(x, y, rubble[i % 3]));
          }
        } else if (p >= 25) {                               // no walls: the houses burn
          const fx = Math.round(cx) + (left ? -2 : 2);
          set(fx, sy0 + 2, fire[1]); set(fx, sy0 + 3, fire[0]); set(fx + 1, sy0 + 3, fire[0]); set(fx - 1, sy0 + 4, dark);
          if (live) live.push({ k: 'fire', id: t.id, px: [[fx, sy0 + 2, 1], [fx, sy0 + 3, 0], [fx + 1, sy0 + 3, 0]] });
        }
        if (p >= 60) {                                      // smoke, drifting east
          const puff = ['.ab.', 'abbc', 'bbcc', '.cc.'], pc = { a: [236, 232, 224], b: [184, 178, 168], c: [120, 114, 106] };
          const plumes = p >= 100 ? [[2, -2], [3, -6], [5, -9], [-3, 0], [-2, -4]] : [[1, -1], [2, -5]];
          plumes.forEach(([dx, dy]) => puff.forEach((r, j) => [...r].forEach((ch, i) => { if (pc[ch]) set(zx + 1 + dx + i - 2, sy0 + dy + j - 2, pc[ch]); })));
          if (live) live.push({ k: 'smoke', id: t.id, puff, pc, at: plumes.map(([dx, dy]) => [zx + 1 + dx - 2, sy0 + dy - 2]), heavy: p >= 100 });
        }
        // the progress bar under the town
        const bw = Math.max(9, sp.w), bx = Math.round(cx - bw / 2), by = bot + 3;
        const fill = Math.round(bw * p / 100);
        for (let i = -1; i <= bw; i++) { set(bx + i, by - 1, INKC); set(bx + i, by + 1, INKC); }
        set(bx - 1, by, INKC); set(bx + bw, by, INKC);
        for (let i = 0; i < bw; i++) set(bx + i, by, i < fill ? (p >= 100 ? [255, 204, 64] : [226, 72, 48]) : [70, 54, 40]);
      }
      if (t.blockade) {   // a picket of the navy's small boats rowing a loop off the port; a boom across its harbour's mouth
        // in the seas the fleets hold (a region's land can reach seas its town is far from): the nearest of them
        const zks = seas ? t.blockadeZones.map(z => seas.seaIds.indexOf(z)).filter(z => z > 0) : [];
        const sea = zks.length ? k => water(k) && zks.includes(seas.sea[k]) : water;
        const S = MAP_ART_SCALE, pk = t.blockade;
        // the mouth and the way out of it: the harbour's open side, away from its basin (the boom laid along it: two px of
        // log, one of iron); without a harbour, the water of that sea nearest the town
        let mouth = null, ux = 0, uy = 0;
        const site = t.harbour && t.harbourSite;
        if (site && site.open && site.open.length) {
          let bx = 0, by = 0, bn = 0;
          site.A.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === 'w' || r[i] === 'W') { bx += site.x0 + i; by += site.y0 + j; bn++; } });
          const mx = site.open.reduce((q, o) => q + o[0], 0) / site.open.length, my = site.open.reduce((q, o) => q + o[1], 0) / site.open.length;
          if (bn) { mouth = [mx, my]; ux = mx - bx / bn; uy = my - by / bn; }
          const boom = site.open.slice(), l0 = Math.hypot(ux, uy) || 1;
          if (boom.length < 3) site.open.forEach(([x, y]) => [-1, 1].forEach(d => boom.push([Math.round(x - uy / l0 * d), Math.round(y + ux / l0 * d)])));
          boom.forEach(([x, y], i) => { set(x, y, BOOM[i % 3]); takePx(x, y); });
        }
        if (!mouth) {
          for (let r = 2 * S; r <= 30 * S && !mouth; r++) for (let a = 0; a < 32; a++) {
            const x = Math.round(nx + r * Math.cos(a / 32 * Math.PI * 2)), y = Math.round(t.y + r * 0.8 * Math.sin(a / 32 * Math.PI * 2));
            if (x >= 0 && y >= 0 && x < W && y < H && sea(y * W + x) && !taken[y * W + x]) { mouth = [x, y]; break; }
          }
          for (const zk of zks) if (!mouth) mouth = shoreOn(seas, t.id, zk, nx, t.y);
          if (mouth) { ux = mouth[0] - nx; uy = mouth[1] - t.y; }
        }
        // off a harbour, any water by it (its mouth may look onto another sea than the fleet's); else the fleet's sea
        const onSea = site && site.open && site.open.length ? water : sea;
        if (mouth) {
          const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
          // the loop: each boat's box, all round it, on that sea, free, and (first) off the chips — tried straight out,
          // then turned toward the open sea, moved out, and shortened
          const sp = pk.e;
          const near = (chips || []).filter(c => c[2] >= mouth[0] - 90 && c[0] <= mouth[0] + 90 && c[3] >= mouth[1] - 90 && c[1] <= mouth[1] + 90);
          const at = (L, th) => [Math.round(L.cx + L.px * Math.cos(th) * L.half + L.ux * Math.sin(th) * L.depth), Math.round(L.cy + L.py * Math.cos(th) * L.half + L.uy * Math.sin(th) * L.depth)];
          // tier: room (water kept round each boat), chips (kept off), over (other marks may be crossed), spot (only each
          // boat's own px on the water), the loop's shortest half and its depth
          const free = (L, T) => {
            for (let a = 0; a < 32; a++) {
              const [x, y] = at(L, a / 32 * Math.PI * 2);
              if (T.spot) { if (x < 0 || y < 0 || x >= W || y >= H || !onSea(y * W + x)) return false; continue; }
              for (let j = -sp.ay - T.room; j <= sp.h - sp.ay + 1; j++) for (let i = -sp.ax - T.room; i <= sp.w - sp.ax + T.room; i++) {
                const X = x + i, Y = y + j;
                if (X < 0 || Y < 0 || X >= W || Y >= H) return false;
                const k = Y * W + X;
                if (!onSea(k) || (taken[k] && !T.over)) return false;
                if (T.chips && near.some(c => X >= c[0] && X <= c[2] && Y >= c[1] && Y <= c[3])) return false;
              }
            }
            return true;
          };
          const R25 = Math.round(2.5 * S), D15 = Math.round(1.5 * S), H45 = Math.round(4.5 * S);
          const TIERS = [
            { room: R25, chips: near.length > 0, over: false, halfMin: H45, depth: D15 },
            { room: R25, chips: false, over: false, halfMin: H45, depth: D15 },
            { room: 1, chips: false, over: false, halfMin: 3 * S, depth: S },
            { room: 0, chips: false, over: true, halfMin: 2 * S, depth: 1 },
            { spot: true, over: true, halfMin: 2 * S, depth: 1 },   // narrow water: each boat's own spot on it, no more
          ].filter((T, i) => i !== 0 || T.chips);
          let found = null;
          for (const T of TIERS) {
            for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
              const c = Math.cos(turn), s2 = Math.sin(turn), ox = ux * c - uy * s2, oy = ux * s2 + uy * c;
              for (let d = T.over ? 2 * S : H45; d <= 20 * S && !found; d++) for (let half = 8 * S; half >= T.halfMin; half--) {
                const L = { k: 'picket', id: t.id, cx: mouth[0] + ox * d, cy: mouth[1] + oy * d, ux: ox, uy: oy, px: -oy, py: ox, half, depth: T.depth, e: pk.e, w: pk.w };
                if (free(L, T)) { found = L; break; }
              }
              if (found) break;
            }
            if (found) break;
          }
          if (found) {
            // its band taken (the boats' boxes along it), so the other marks keep off; the boats on the overlay while live
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
            for (let a = 0; a < 32; a++) {
              const [x, y] = at(found, a / 32 * Math.PI * 2);
              for (let j = -sp.ay - 1; j <= sp.h - sp.ay; j++) for (let i = -sp.ax; i < sp.w - sp.ax; i++) takePx(x + i, y + j);
              x0 = Math.min(x0, x - sp.ax - 1); y0 = Math.min(y0, y - sp.ay - 2); x1 = Math.max(x1, x - sp.ax + sp.w); y1 = Math.max(y1, y - sp.ay + sp.h);
            }
            found.box = [x0, y0, x1, y1];
            if (live) live.push(found);
            else for (const q of picketAt(found, 0)) for (let y = 0; y < q.sp.h; y++) for (let x = 0; x < q.sp.w; x++) {
              const o = (y * q.sp.w + x) * 4;
              if (q.sp.data[o + 3]) set(q.x0 + x, q.y0 + y, [q.sp.data[o], q.sp.data[o + 1], q.sp.data[o + 2]]);
            }
          }
        }
      }
      if (t.envoy) {
        const man = { g: [240, 200, 80], k: [150, 110, 50], h: [58, 36, 20], s: [232, 184, 144], w: [250, 246, 236], r: [170, 30, 60], f: [58, 36, 20] };
        const spots = [-7, -9, -11].map(d => [sx0 + d, bot]).concat([7, 9, 11].map(d => [sx0 + sp.w + d - 1, bot]));
        const at = place(MK.legatus, spots, land);
        if (at) {
          glyph(MK.legatus, man, at[0], at[1], !!live);
          const vx = at[0] < nx ? at[0] - 5 : at[0] + 5, vex = fits(MK.vexillum, vx, at[1], land), vcols = { p: [90, 60, 32], v: t.envoy, y: [240, 200, 80] };
          if (vex) glyph(MK.vexillum, vcols, vx, at[1], !!live);
          if (live) live.push({ k: 'envoy', id: t.id, man, x: at[0], y: at[1], vx: vex ? vx : null, vcols });
        }
      }
      if (t.agent) {
        // beside the town, the envoy's other side first
        const man = { h: [96, 86, 76], c: [74, 64, 58], d: [52, 44, 40], s: [232, 184, 144], v: t.agent, f: [40, 26, 14] };
        const spots = [7, 9, 11].map(d => [sx0 + sp.w + d - 1, bot]).concat([-7, -9, -11].map(d => [sx0 + d, bot]));
        const at = place(MK.agent, spots, land);
        if (at) {
          const left = at[0] > nx;   // east of the town, it faces west
          glyph(left ? flip(MK.agent) : MK.agent, man, at[0], at[1], !!live);
          if (live) live.push({ k: 'agent', id: t.id, man, x: at[0], y: at[1], left });
        }
      }
    }
    return out;
  }

  // ── in the game ────────────────────────────────────────────────────────────
  const _rgb = new Map();
  function cssRGB(raw) {
    const s = String(raw || '');
    let c = _rgb.get(s);
    if (c) return c;
    let m = s.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/i);
    if (m) c = [+m[1], +m[2], +m[3]];
    else if ((m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i))) {
      const h = m[1].length === 3 ? m[1].replace(/./g, d => d + d) : m[1];
      c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    } else c = [90, 80, 60];
    _rgb.set(s, c);
    return c;
  }
  // A side's owner key (an army without a faction is the player's).
  const ownerOfSide = f => f || II.utils.playerKey();
  const colourOf = owner => { const f = fac(owner); return cssRGB(f.dot || f.border); };

  // The style a region's town is built in (utils.js).
  const styleOf = r => townStyleOf(r.owner, r);

  // A region's town exactly as the map paints it (sync's style, tier, walls and a
  // capital's banner), for pictures elsewhere — the dialogs' city tiles.
  function regionSprite(r) {
    if (!r) return null;
    const tier = Math.max(1, Math.min(5, r.tier || 1)), fort = Math.max(0, Math.min(3, r.fort || 0));
    return sprite(styleOf(r), tier, fort, tier >= 5 ? colourOf(r.owner) : null);
  }

  // The blockading navy's owner, the besieger, our envoys' courts — read, never written.
  function besieger(regionId) {
    const s = typeof normalizeSiegeRecord === 'function' ? normalizeSiegeRecord(G.sieges && G.sieges[regionId]) : null;
    const army = s && G.armies && G.armies[s.armyId];
    return army ? ownerOfSide(army.faction) : null;
  }
  function envoyCourts() {
    const out = new Set(), E = G.diplomacy && G.diplomacy.envoys;
    if (E) for (const k in E) { const e = E[k]; if (e && e.postedTo && e.postedRegionId) out.add(e.postedRegionId); }
    return out;
  }
  // Under the 3D map this layer isn't baked (the 2D map isn't painted, map-view.js): what the 3D map reads of the towns,
  // from the game as it is. A town's name chip's row under it (labelArt's), worked out alone, kept by its look; each seen
  // town's envoy, agent and blockade (fxData's towns' own; map3d-view.js followAbroad, map3d-traffic.js).
  const _labelNow = new Map();
  function labelArtNow(id) {
    const r = R(id);
    if (!r || r.isSea || typeof r.fx !== 'number') return null;
    const style = styleOf(r), tier = Math.max(1, Math.min(5, r.tier || 1)), fort = Math.max(0, Math.min(3, r.fort || 0)), flag = tier >= 5 ? colourOf(r.owner) : null;
    const visible = II.fog && II.fog.isVisible ? II.fog.isVisible : null;
    const siege = !!(_fogExplored(r.id) && G.sieges && G.sieges[r.id] && (!visible || visible(r.id)));
    const key = style + tier + fort + (flag || '') + (siege ? 'S' : ''), e = _labelNow.get(id);
    if (e && e.key === key) return e.at;
    const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0, sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;
    const sp = sprite(style, tier, fort, flag), [tx, ty] = standOf(r.id, Math.round((r.fx + sx) * W), Math.round((r.fy + sy) * H), sp);
    const at = [tx + 0.5, ty + (sp.h - sp.ay) + 1 + (siege ? SIEGE_BAR : 0)];
    _labelNow.set(id, { key, at });
    return at;
  }
  function abroadNow() {
    const out = [], courts = envoyCourts(), agents = agentCities(), you = colourOf(II.utils.playerKey());
    for (const r of G.regions) {
      if (!r || r.isSea || typeof r.fx !== 'number' || !_fogExplored(r.id)) continue;
      const b = regionOwnedByPlayer(r) && II.armies && II.armies.blockade ? II.armies.blockade(r) : null;
      out.push({ id: r.id, seen: true, envoy: courts.has(r.id) ? you : null, agent: agents.has(String(r.id)) ? you : null, blockadeBy: b ? ownerOfSide(b.by) : '' });
    }
    return out;
  }
  // The cities your agents are in place in (not those still on the way).
  function agentCities() {
    const out = new Set(), S = II.espionage;
    if (S && S.list) for (const a of S.list()) { const st = S.status(a); if (st === 'placed' || st === 'forging') out.add(String(a.postedTo)); }
    return out;
  }
  // Every explored town's name chip (map-city-labels.js): the art px it touches, its outline
  // included, no margin — shown at this zoom or not, so a picket's loop doesn't hang on the
  // zoom. The chips are sized in map units, so their art boxes change with the window (the geometry key).
  function chipBoxes() {
    if (typeof _stableCityLabelAnchor !== 'function' || typeof _measureLabelChipForLayout !== 'function' || !imgDrawW) return null;
    const sx = W / imgDrawW, sy = H / imgDrawH, o = cityLabelOutlineOut(), out = [];
    for (const r of G.regions) {
      if (!r || r.isSea || !_fogExplored(r.id)) continue;
      const a = _stableCityLabelAnchor(r.id);
      if (!a) continue;
      const m = _measureLabelChipForLayout(mapCtx, r), hw = m.chipW / 2 + o, hh = m.chipH / 2 + o;
      out.push([Math.floor((a.x - hw - imgOffsetX) * sx), Math.floor((a.y - hh - imgOffsetY) * sy),
        Math.ceil((a.x + hw - imgOffsetX) * sx) - 1, Math.ceil((a.y + hh - imgOffsetY) * sy) - 1]);
    }
    return out;
  }

  let _towns = [], _key = '', _shapeKey = '', _shapeRev = 0, _live = [], _liveRev = 0, _harbourFrame = 0;
  const _labelArt = new Map();
  let _set = null, _taken = null;       // the layer as tiles (II.mapTiles), every town's footprint
  // the living map's changes (map-fx-changes.js): the last bake's towns and parts, and while live
  // the bake before it (its tiles: the unchanged ones the same as now's)
  let _rev = 0, _built = [], _prevSet = null, _prevBuilt = null, _prevLive = null;

  // Where a town stands (map-placement.md, rule 8): on its node, unless its sprite hangs over the water there — then
  // moved up to INLAND px inland (first grid), keeping its foot on its own region's land, to where the least of it
  // stands on water, the nearest such place. Per town and sprite size, once the map's grids are there.
  const INLAND = 3 * MAP_ART_SCALE, _inland = new Map();
  function standOf(id, nx, ny, sp) {
    const key = id + '|' + sp.w + 'x' + sp.h + '|' + sp.ax + ',' + sp.ay, hit = _inland.get(key);
    if (hit) return hit;
    const cls = II.mapTerrain && II.mapTerrain.classes(), g = II.mapRegions && II.mapRegions.grid && II.mapRegions.grid();
    if (!cls || !g) return [nx, ny];
    const k = g.index[id];
    const wet = (x, y) => {
      let n = 0;
      for (let j = 0; j < sp.h; j++) for (let i = 0; i < sp.w; i++) {
        if (!sp.data[(j * sp.w + i) * 4 + 3]) continue;
        const X = x - sp.ax + i, Y = y - sp.ay + j;
        if (X >= 0 && Y >= 0 && X < W && Y < H && cls[Y * W + X] === 0) n++;
      }
      return n;
    };
    let best = [nx, ny], bw = wet(nx, ny), bd = 0;
    if (bw) for (let dy = -INLAND; dy <= INLAND; dy++) for (let dx = -INLAND; dx <= INLAND; dx++) {
      const x = nx + dx, y = ny + dy, j = y * W + x, d = Math.hypot(dx, dy);
      if (!d || d > INLAND || g.map[j] !== k || cls[j] === 0) continue;
      const n = wet(x, y);
      if (n < bw || (n === bw && d < bd)) { bw = n; bd = d; best = [x, y]; }
    }
    _inland.set(key, best);
    return best;
  }

  // Reads the towns' state into a key; rebuilds the layer when it changed. Once a paint's round
  // (map.js): the land, the hosts and the towns' own draw all ask in one paint.
  let _syncRound = -1, _syncOut = null, _held = false;
  function sync() {
    if (_held && _set) return _set;                    // (hold: the layer as it stands)
    const round = II.map && II.map.paintRound ? II.map.paintRound() : -1;
    if (round >= 0 && round === _syncRound) return _syncOut;
    _syncOut = syncNow();
    _syncRound = round;
    return _syncOut;
  }
  // shapes: the towns read, their shapes and their chips' places alone, nothing painted (front-door.js layAhead) → the towns
  function syncNow(shapes) {
    if (typeof G === 'undefined' || !G || !Array.isArray(G.regions)) return null;
    const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0;
    const sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;
    const courts = envoyCourts(), agents = agentCities();
    const visible = (window.II && II.fog && II.fog.isVisible) ? II.fog.isVisible : null;
    const lv = !!(II.mapFx && II.mapFx.live && II.mapFx.live('idle'));
    const towns = [];
    let key = lv ? 'L|' : '', shape = '';
    for (const r of G.regions) {
      if (!r || r.isSea || typeof r.fx !== 'number') continue;
      const style = styleOf(r), tier = Math.max(1, Math.min(5, r.tier || 1)), fort = Math.max(0, Math.min(3, r.fort || 0));
      const flag = tier >= 5 ? colourOf(r.owner) : null;
      const seen = _fogExplored(r.id);
      let siege = null, blockade = null, blockadeBy = '', blockadeZones = [], envoy = null, agent = null;
      if (seen && G.sieges && G.sieges[r.id] && (!visible || visible(r.id))) {
        const by = besieger(r.id), sc = typeof getSiegeContext === 'function' ? getSiegeContext(r.id, null) : null;
        const p = sc ? (sc.breached ? 100 : Math.max(0, Math.min(99, Math.round(sc.breachProgress)))) : 0;
        siege = { p, rgb: colourOf(by || 'neutral'), by };
      }
      if (seen && regionOwnedByPlayer(r) && II.armies && II.armies.blockade && II.mapHosts) {
        const bs = II.armies.blockades(r);
        if (bs.length) { blockadeBy = ownerOfSide(bs[0].by); blockadeZones = bs.map(b => b.zone); blockade = { e: II.mapHosts.picketBoat(blockadeBy), w: II.mapHosts.picketBoat(blockadeBy, true) }; }
      }
      if (seen && courts.has(r.id)) envoy = colourOf(II.utils.playerKey());
      if (seen && agents.has(String(r.id))) agent = colourOf(II.utils.playerKey());
      // in revolt (the living map's plume): one of yours at the Revolt mode's risk of a half or more
      const revolt = lv && seen && regionOwnedByPlayer(r) && typeof regionRevoltRisk === 'function' && regionRevoltRisk(r) >= 0.5;
      // its harbour (map-harbours.js): level, boats, mending
      const harbour = seen && II.mapHarbours ? II.mapHarbours.stateOf(r) : null;
      const sig = style + tier + fort + (flag || '') + (seen ? 's' : '') + (siege ? 'S' + siege.p + siege.rgb : '') + (blockade ? 'B' + blockadeBy + '@' + blockadeZones.join(',') : '') + (envoy ? 'E' + envoy : '') + (agent ? 'A' + agent : '') + (revolt ? 'R' : '') +
        (harbour ? 'H' + harbour.level + harbour.boats + (harbour.mend ? 'm' : '') : '');
      const sp = sprite(style, tier, fort, flag), [tx, ty] = standOf(r.id, Math.round((r.fx + sx) * W), Math.round((r.fy + sy) * H), sp);
      const t = { id: r.id, owner: r.owner, x: tx, y: ty, sprite: sp,
        walled: fort > 0, seen, siege, blockade, blockadeBy, blockadeZones, envoy, agent, revolt, harbour, sig };
      towns.push(t);
      key += r.id + ':' + sig + '@' + tx + ',' + ty + '|';
      shape += style + tier + fort + (siege ? 'S' : '') + '@' + tx + ',' + ty + '|';
    }
    _towns = towns;
    // (before the harbours are sited: they keep off the names, which stand under the towns)
    if (shape !== _shapeKey) {
      _shapeKey = shape; _shapeRev++;
      _labelArt.clear();
      for (const t of towns) _labelArt.set(t.id, [t.x + 0.5, t.y + (t.sprite.h - t.sprite.ay) + 1 + (t.siege ? SIEGE_BAR : 0)]);
      // the markers were placed this paint against the old towns: re-place them next frame
      if (typeof markMarkersDirty === 'function') markMarkersDirty();
      if (typeof drawMap === 'function') drawMap();
    }
    // where each harbour stands (sited once a session; not yet while the map is laid out): about 30 ms of siting a sync,
    // the rest over the next frames. On the way in (the front door) all of them at once, what was not made ahead: the land is
    // laid out round the harbours that stand, so its farms' places hung on how many a machine sited in its first 30 ms
    if (II.mapHarbours) {
      const door = !!(II.frontDoor && II.frontDoor.stage && II.frontDoor.stage() !== 'game');
      const later = II.mapHarbours.siteAll(towns, shapes ? performance.now() : door ? 0 : performance.now() + 30);
      for (const t of towns) if (t.harbour) {
        const s = t.harbourSite;
        t.harbourSite = s || null;
        key += t.id + '@' + (s ? s.x0 + ',' + s.y0 + s.A.face + s.A.lv : s === undefined ? '?' : '-') + '|';
      }
      if (later && !shapes && !_harbourFrame && typeof drawMap === 'function') _harbourFrame = requestAnimationFrame(() => { _harbourFrame = 0; drawMap(); });
    }
    if (shapes) return towns;
    const blockaded = towns.some(t => t.blockade);
    if (blockaded && typeof _regionPathGeomKeyNow === 'function') key += _regionPathGeomKeyNow();
    if (key === _key && _set) return _set;
    const cls = II.mapTerrain && II.mapTerrain.classes();
    if (!cls) return null;
    if (!_taken) _taken = new Uint8Array(N);
    const live = lv ? [] : null;
    if (II.mapFx && II.mapFx.live && II.mapFx.live('changes')) { _prevSet = _set; _prevBuilt = _built; _prevLive = _live; }
    else _prevSet = _prevBuilt = _prevLive = null;
    const px = new Uint8ClampedArray(N * 4);                      // built whole, kept as tiles
    compose(towns, cls, px, _taken, live, blockaded ? chipBoxes() : null, blockaded && II.mapRegions ? II.mapRegions.grid() : null);
    if (II.mapHarbours) II.mapHarbours.drawn(towns);
    _set = II.mapTiles.from(px, W, H, _set);
    _key = key;
    _built = towns; _rev++;
    _live = live || []; _liveRev++;
    if (II.mapFx && II.mapFx.wake) II.mapFx.wake();
    return _set;
  }

  // Draws the towns and their marks (after the fog: nothing is drawn in the shroud).
  function draw(ctx) {
    const l = sync();
    if (l) II.mapTiles.draw(ctx, l, 'towns');
  }

  // Where a town's name chip starts: [art x of the node's centre, art y of the first free
  // row under the town (and its siege bar)]. Changes with shapeRev().
  function labelArt(id) {
    if (!!(II.map3d && II.map3d.active && II.map3d.active())) return labelArtNow(id);
    if (!_labelArt.size) sync();
    return _labelArt.get(id) || null;
  }

  // A town's sprite box in art px [x0, y0, x1, y1] (for markers to keep clear of).
  function box(id) {
    for (const t of _towns) if (t.id === id) return [t.x - t.sprite.ax, t.y - t.sprite.ay, t.x - t.sprite.ax + t.sprite.w - 1, t.y - t.sprite.ay + t.sprite.h - 1];
    return null;
  }

  // A town where it stands: the map's ground and its towns layer, cropped round the town — its hills,
  // rivers and coast, no names, no borders (siege-v2.md §10) — a canvas (2·half art px square; by
  // default the town and 4 px round it, 30 px at least), or null before the map is baked or for a
  // town not on it. The dialogs' and docks' city frames.
  function patch(r, half) {
    // (the town first: on the 3D map none is laid here, and the ground had been baked whole for it, 2 s of a fast PC's as the
    // conquest's card came up after a battle, and then not used: 2026-12-26)
    const t = r && _built.find(b => b && b.id === r.id), ground = t && II.mapTerrain && II.mapTerrain.pixels();
    if (!ground) return null;
    const sp = t.sprite, h = half || Math.max(15, Math.ceil(Math.max(sp.w, sp.h) / 2) + 4), n = 2 * h;
    const cx = Math.round(t.x - sp.ax + sp.w / 2), cy = Math.round(t.y - sp.ay + sp.h / 2);
    const c = document.createElement('canvas');
    c.width = n; c.height = n;
    const ctx = c.getContext('2d'), img = ctx.createImageData(n, n), MT = II.mapTiles;
    const land = II.mapLand && II.mapLand.layers ? II.mapLand.layers() : null;   // the land round it worked (map-land.js)
    const over = (o, set, j) => {
      const d = set && MT.at(set, j), p = MT.O[0], a = d ? d[p + 3] / 255 : 0;
      if (a) for (let k = 0; k < 3; k++) img.data[o + k] = img.data[o + k] * (1 - a) + d[p + k] * a;
    };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const gx = Math.max(0, Math.min(W - 1, cx - h + x)), gy = Math.max(0, Math.min(H - 1, cy - h + y));
      const i = (gy * W + gx) * 4, o = (y * n + x) * 4, j = gy * W + gx;
      for (let k = 0; k < 3; k++) img.data[o + k] = ground[i + k];
      if (land) { over(o, land.ground, j); over(o, land.up, j); }
      over(o, _set, j);
      img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  II.mapTowns = Object.assign(II.mapTowns || {}, {
    sync,
    shapesAhead: () => syncNow(true),
    // the towns kept as they stand while the world under them changes unseen (front-door.js, another start date: no town
    // shows on the faction screen, and all but the ones you can see go when the campaign begins); let go, the next paint
    // makes them of the world as it is
    hold(on) { _held = !!on; _syncRound = -1; },
    draw,
    labelArt,
    abroadNow,
    box,
    regionSprite,
    patch,
    // every explored town's name chip on the art grid, [x0, y0, x1, y1] (its outline included), or null
    chipBoxes,
    shapeRev: () => _shapeRev,
    // every town's footprint and its marks, W×H (read only; after sync) — hosts keep off them
    taken: () => _taken,
    // the living map: the moving parts of the last bake (compose's live list) and its revision
    live: () => _live,
    liveRev: () => _liveRev,
    // …its changes: the last bake (its towns, its px as tiles — II.mapTiles —, parts) and, while live, the one before it
    fxData: () => ({ rev: _rev, data: _set, towns: _built, live: _live,
      prev: _prevSet, prevTowns: _prevBuilt, prevLive: _prevLive }),
    // …the px before let go once the changes are read (the next bake keeps a "before" again)
    dropPrev: () => { _prevSet = null; },
    // pure pieces, for the node mock-ups and the overlay
    _sprite: sprite,
    _compose: compose,
    // a blockade's picket boats at a time (map-fx-idle.js)
    picketAt,
    MK,
    INKC,
    FLAG_FRAMES,
    STYLES,
  });
})();
