// cutscene-kit.js — Cutscenes v2: the toolkit every scene draws with (the townsfolk, the soldiers, each people's
// square, its words) and the square's own scenes: War declared (by you, or on you), a vassal sworn, a rebellion.
// Ported from docs/mockups/cutscenes-v2/mock-square.js (the mock-up, kept as the record); played by js/cutscene.js,
// which loads this file on first need. Edit here from now on.
(function () {
  'use strict';
  const SW = 560, SH = 315, HZ = 84;                     // the scene (scene px) and its horizon
  // three shots, cut between: the speech (close), the weapon raised (closer), the crowd (wide). Each shot one whole-number
  // zoom, its drift in whole device px: the pixel art stays crisp.
  const TL = { cut1: 3000, raise: 3450, raised: 4650, pushFrom: 3350, pushTo: 4850, fall: 4500, torch: 5000, burn: 5350, burnt: 7600, hoist: 3300, hoisted: 4800, cut2: 6000, waveMs: 1.6, end: 10200, close: 10300, loop: 11500 };
  const SHOT_W = { 1: [160, 250], 2: [150, 92], 3: 480 };       // each shot's window, in scene px: the speech widens from the first to the second
  // Each people's square: its words; what stands behind the platform (centre) and on the town's height (seat), each
  // a town building (bld) or a temple (tp, II.siegeTemples); the square's edge; the platform; the emblem in the square;
  // the floor.
  const VASSAL = {
    title: n => n.T + (n.many ? ' Swear' : ' Swears') + ' Fealty',
    s1: n => 'The envoys of ' + n.t + ' come before ' + n.y + ' to swear fealty.',
    s2: n => n.T + (n.many ? ' kneel and lay down their' : ' kneels and lays down its') + ' standard.',
    s3: n => n.T + (n.many ? ' are now the vassals of ' : ' is now the vassal of ') + n.y + '.',
  };
  const REBEL = {
    title: n => n.T + (n.many ? ' Rise' : ' Rises'),
    s1: n => n.Y + '\'s banner still hangs over the ' + n.hall + ' of ' + n.t + '.',
    s2: n => n.T + (n.many ? ' tear it down and set it alight.' : ' tears it down and sets it alight.'),
    s3: n => n.T + (n.many ? ' are free of ' : ' is free of ') + n.y + '.',
  };
  const ADJ = { rome: 'Roman', carthage: 'Punic', gaul: 'Arvernian', egypt: 'Egyptian', macedon: 'Macedonian', parthia: 'Parthian', pontic: 'Pontic' };
  const ANNEX = {
    title: n => n.T + (n.many ? ' Become ' : ' Becomes ') + n.adj,
    s1: n => n.adj + ' soldiers stand in the square of ' + n.t + '.',
    s2: n => 'The standard of ' + n.y + ' goes up over their ' + n.hall + '.',
    s3: n => n.T + (n.many ? ' are ' : ' is ') + n.adj + ' now.',
  };
  const PLACE = { tribe_palmyrene_clans: 'Palmyra', tribe_damascene_elders: 'Damascus', tribe_orontes_league: 'the Orontes' };   // free peoples named for a place
  const isMany = fid => fid === 'gaul' || (/^tribe_/.test(fid) && !PLACE[fid]);
  const nameIn = (fid, first) => { const x = fid === 'gaul' ? 'the Arverni' : PLACE[fid] || (isMany(fid) ? 'the ' : '') + SET(fid).name; return first ? x[0].toUpperCase() + x.slice(1) : x; };
  const FOES = { rome: 'carthage', carthage: 'rome', gaul: 'rome', egypt: 'macedon', macedon: 'egypt', parthia: 'pontic', pontic: 'parthia' };
  const PEOPLES = {
    rome: { name: 'Rome', hall: 'temple', title: 'War Declared', latin: 'Bellum Indictum',
      speech: '“Carthage has broken faith with Rome. Let the gods be witness: we declare war!”', caption: 'Rome declares war on Carthage, and the Forum roars.',
      centre: { bld: 'shrine', r: 1, dep: 4 }, seat: { bld: 'shrine', r: 0.8 }, seatX: 150, edge: ['shops', 'tavern', 'shops', 'townhouse', 'shops'],
      platform: 'rostra', emblem: 'horseman', floor: 'slabs' },
    carthage: { name: 'Carthage', hall: 'temple', title: 'War Declared', latin: '',
      speech: '“Rome reaches for Sicily. The sea is ours, and we will keep it!”', caption: 'Carthage declares war on Rome, and the city roars.',
      centre: { tp: 'punic', o: { w: 12, dep: 4, wallM: 6, pillars: true } }, seat: { tp: 'punic', o: { w: 10, dep: 3, wallM: 5, pillars: true } }, seatX: 160,
      edge: ['shops', 'towerhouse', 'townhouse', 'shops'], platform: 'punic', emblem: 'stele', floor: 'white' },
    gaul: { name: 'Arverni', hall: 'great hall', title: 'War Declared', latin: '',
      speech: '“The Romans want our fields and our freedom. We will not wait for them to come to us!”', caption: 'The Arverni declare war on Rome, and the warriors beat their shields.',
      centre: { bld: 'longhouse', r: 1, dep: 4 }, seat: { bld: 'bigRound', r: 0.8 }, seatX: 420, edge: ['round', 'granary', 'round', 'pen', 'round'],
      platform: 'timber', emblem: 'boar', floor: 'earth' },
    egypt: { name: 'Egypt', hall: 'temple gate', title: 'War Declared', latin: '',
      speech: '“Macedon covets what the gods gave the house of Ptolemy. Let them come!”', caption: 'Egypt declares war on Macedon, and Alexandria roars.',
      centre: { tp: 'pylon', o: { w: 24, h: 9, dep: 4 } }, seat: { tp: 'pylon', o: { w: 20, h: 7, dep: 3 } }, seatX: 420,
      edge: ['mudhouse', 'shops', 'dovecote', 'townhouse', 'mudhouse'], platform: 'egypt', emblem: 'obelisk', floor: 'sand' },
    macedon: { name: 'Macedon', hall: 'temple', title: 'War Declared', latin: '',
      speech: '“Egypt holds lands that Alexander won. We go to take them back!”', caption: 'Macedon declares war on Egypt, and the army clashes its spears.',
      centre: { tp: 'classical', o: { w: 15, dep: 4, order: 'doric', cols: 6, colM: 6.5, steps: 3, painted: true } },
      seat: { tp: 'classical', o: { w: 13, dep: 3, order: 'doric', cols: 6, colM: 6, steps: 3, painted: true } }, seatX: 150,
      edge: ['shops', 'townhouse', 'house', 'shops'], platform: 'bema', emblem: 'horseman', floor: 'slabs' },
    parthia: { name: 'Parthia', hall: 'palace', title: 'War Declared', latin: '',
      speech: '“Pontus has broken faith with the King of Kings. Beat the drums!”', caption: 'Parthia declares war on Pontus, and the drums answer.',
      centre: { bld: 'iwan', r: 1, dep: 4 }, seat: { tp: 'fireTemple', o: { w: 11, dep: 3 } }, seatX: 430,
      edge: ['shops', 'domehouse', 'mudhouse', 'shops'], platform: 'carpet', emblem: 'firealtar', floor: 'brick' },
    pontic: { name: 'Pontus', hall: 'temple', title: 'War Declared', latin: '',
      speech: '“Parthia stands between us and the East. We will not bow to it!”', caption: 'Pontus declares war on Parthia, and the city roars.',
      centre: { tp: 'classical', o: { w: 15, dep: 4, order: 'ionic', cols: 6, colM: 6.5, steps: 3 } },
      seat: { tp: 'classical', o: { w: 13, dep: 3, order: 'ionic', cols: 6, colM: 6, steps: 3 } }, seatX: 150,
      edge: ['shops', 'townhouse', 'domehouse', 'house'], platform: 'pontic', emblem: 'horseman', floor: 'slabs' },
  };
  // The free peoples (tribes, leagues and city-states) by culture: the set of the great people nearest them (like), with
  // what is theirs over it: their dress (folk), their leader's party (party), their emblem, their platform, their edge.
  const CULTURE = {
    celtic:   { like: 'gaul' },
    germanic: { like: 'gaul', folk: 'germanic', party: 'germanic', emblem: 'idol', edge: ['longhouse', 'pen', 'round', 'granary'] },
    iberian:  { like: 'gaul', folk: 'iberian', party: 'iberian', emblem: 'bull', edge: ['house', 'round', 'granary', 'house'] },
    illyrian: { like: 'gaul', folk: 'illyrian', party: 'illyrian', emblem: 'idol' },
    dacian:   { like: 'gaul', folk: 'dacian', party: 'dacian', emblem: 'draco' },
    numidian: { like: 'carthage', folk: 'numidian', party: 'numidian', emblem: 'horseman' },
    greek:    { like: 'macedon', party: 'polis', platform: 'bemaPlain' },
    eastern:  { like: 'pontic', folk: 'parthia', party: 'eastern' },
    italic:   { like: 'rome', party: 'italic', platform: 'stone' },
    punic:    { like: 'carthage' },
    egyptian: { like: 'egypt' },
  };
  /** A people's square: its own (the seven), else its culture's. */
  function SET(fid) {
    if (PEOPLES[fid]) return PEOPLES[fid];
    const fd = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid]) || {}, c = CULTURE[fd.culture] || CULTURE.celtic;
    return Object.assign({}, PEOPLES[c.like], c, { name: fd.name || fid });
  }
  const folkOf = fid => FOLK[fid] || FOLK[SET(fid).folk] || FOLK[SET(fid).like] || FOLK.gaul;
  // the townsfolk's cloth and looks, by people; man / woman / elder: what each adds to the dress (R: the roll)
  const FOLK = {
    rome: { skin: ['#c8946a', '#b88358', '#d4a07a'], hair: ['#2a1e16', '#3a2a1e', '#4a3424'], grey: '#a8a49c',
      tunic: ['#e4d8bc', '#a8683f', '#9c8e76', '#b05a3a', '#7a6a8a', '#c8a868', '#6a7a5a'], palla: ['#5c8ba4', '#c98d7e', '#d6a445', '#8a5a7a', '#e8dcc0'],
      cloak: ['#7a4a2a', '#5a4a3a', '#8a6a4a'],
      man: (R, F) => ({ cloak: R() < 0.4 ? pick(R, F.cloak) : null }), woman: (R, F) => ({ veil: pick(R, F.palla) }),
      elder: () => ({ kind: 'toga', cloth: '#ece4d0' }) },
    carthage: { skin: ['#b07a52', '#a06a44', '#c08860'], hair: ['#1e1612', '#2a1e16'], grey: '#9a968e',
      tunic: ['#e8e0d0', '#7a3a6a', '#d6a445', '#3a4a7a', '#a8402c', '#c8b890'], palla: ['#7a3a6a', '#3a4a7a', '#d6a445', '#e8e0d0', '#a8402c'],
      cloak: ['#6a2a5a', '#3a3a5a'],
      man: (R, F) => ({ kind: R() < 0.5 ? 'elder' : 'man', hat: R() < 0.5 ? ['cap', pick(R, ['#e8e0d0', '#7a3a6a', '#a8402c'])] : null, beard: R() < 0.6 ? '#1e1612' : null }),
      woman: (R, F) => ({ veil: pick(R, F.palla) }), elder: (R, F) => ({ kind: 'elder', cloth: pick(R, ['#7a3a6a', '#e8e0d0']), beard: '#9a968e', hat: ['cap', '#e8e0d0'] }) },
    gaul: { skin: ['#d8a888', '#c89474', '#e0b090'], hair: ['#b08040', '#c89a50', '#8a5a30', '#d8b868'], grey: '#c0bab0',
      tunic: ['#4a7a3a', '#a8402c', '#c89038', '#6a5a8a', '#7a6a3a', '#3a6a6a'], palla: ['#a8402c', '#4a7a3a', '#c89038', '#7a5a8a'],
      cloak: ['#4a6a3a', '#8a3a2a', '#a8782c', '#5a5a7a'], legs: ['#6a5a40', '#7a4a30', '#4a5a3a', '#5a4a3a'],
      man: (R, F) => ({ cloak: R() < 0.4 ? pick(R, F.cloak) : null, legs: pick(R, F.legs), long: true, torc: R() < 0.2, checks: R() < 0.5 ? shade(pick(R, F.tunic), 1.25) : null }),
      woman: () => ({ long: true }), elder: (R, F) => ({ kind: 'elder', cloth: pick(R, F.cloak), long: true, beard: '#c0bab0' }) },
    egypt: { skin: ['#a8704a', '#986040', '#b88058'], hair: ['#141010', '#1e1612'], grey: '#8a8680',
      tunic: ['#f0ebe0', '#ece4d4', '#e8dcc0', '#d8c8a0'], palla: ['#f0ebe0', '#e8dcc0', '#5c8ba4', '#c8a050'],
      cloak: ['#e8dcc0'],
      man: (R, F) => (R() < 0.7 ? { kind: 'kilt', cloth: pick(R, F.tunic), collar: R() < 0.3 ? ['#3a6aa4', '#d6a445'] : null } : { cloth: pick(R, ['#e8dcc0', '#5c8ba4', '#c98d7e']), cloak: '#d8c8a0' }),
      woman: (R, F) => ({ cloth: pick(R, ['#f0ebe0', '#ece4d4']), collar: R() < 0.5 ? ['#3a6aa4', '#d6a445'] : null, long: true }),
      elder: () => ({ kind: 'elder', cloth: '#f0ebe0', hair: '#8a8680' }) },
    macedon: { skin: ['#c8946a', '#d4a07a', '#b88358'], hair: ['#3a2a1e', '#4a3424', '#6a4a2a'], grey: '#a8a49c',
      tunic: ['#e8e0d0', '#c8a868', '#5c8ba4', '#a8402c', '#7a6a8a', '#8a7a5a'], palla: ['#c98d7e', '#5c8ba4', '#e8dcc0', '#8a5a7a', '#d6a445'],
      cloak: ['#7a3270', '#5a4a3a', '#a8402c'],
      man: (R, F) => ({ cloak: R() < 0.5 ? pick(R, F.cloak) : null, hat: R() < 0.35 ? ['kausia', pick(R, ['#8a6a4a', '#5a4a3a', '#c8b890'])] : null, beard: R() < 0.4 ? '#4a3424' : null }),
      woman: (R, F) => ({ veil: pick(R, F.palla) }), elder: (R, F) => ({ kind: 'elder', cloth: pick(R, ['#e8e0d0', '#c8b890']), beard: '#a8a49c' }) },
    parthia: { skin: ['#b88358', '#c8946a', '#a87650'], hair: ['#1e1612', '#2a1e16'], grey: '#9a968e',
      tunic: ['#a8302a', '#3a4a8a', '#c89038', '#4a6a3a', '#7a3a6a', '#d8c8a0'], palla: ['#3a4a8a', '#a8302a', '#7a3a6a', '#c89038'],
      cloak: ['#5a2a2a', '#2a3a6a'], legs: ['#7a4a30', '#3a3a5a', '#a8302a', '#5a4a3a'],
      man: (R, F) => ({ legs: pick(R, F.legs), beard: '#1e1612', hat: R() < 0.55 ? ['phrygian', pick(R, ['#e8dcc0', '#a8302a', '#3a4a8a'])] : null }),
      woman: (R, F) => ({ veil: pick(R, F.palla) }), elder: (R, F) => ({ kind: 'elder', cloth: pick(R, F.tunic), beard: '#9a968e', hat: ['phrygian', '#e8dcc0'] }) },
    germanic: { skin: ['#e4b89a', '#d8a888'], hair: ['#d8b868', '#c8783c', '#e8d090', '#a86a3a'], grey: '#c8c4bc',
      tunic: ['#7a6a4a', '#5a6a7a', '#8a5a3a', '#4a5a3a', '#a89a7a'], palla: ['#7a6a4a', '#a89a7a', '#5a6a7a', '#8a5a3a'],
      cloak: ['#6a4a2a', '#5a4a3a', '#7a6a5a'], legs: ['#4a3a2a', '#5a4a3a', '#3a3a3a'],
      man: (R, F) => ({ cloak: R() < 0.6 ? pick(R, F.cloak) : null, legs: pick(R, F.legs), long: R() < 0.7, beard: R() < 0.6 ? pick(R, F.hair) : null }),
      woman: () => ({ long: true }), elder: (R, F) => ({ kind: 'elder', cloth: pick(R, F.cloak), long: true, beard: '#c8c4bc' }) },
    iberian: { skin: ['#c08a60', '#b07a52', '#c8946a'], hair: ['#1e1612', '#2a1e16'], grey: '#a8a49c',
      tunic: ['#ece4d4', '#e8dcc0', '#a8402c', '#d8c8a0'], palla: ['#2a2420', '#4a3a5a', '#3a2a2a'],
      cloak: ['#2a2420', '#5a3a2a'],
      man: (R, F) => ({ cloak: R() < 0.5 ? pick(R, F.cloak) : null, beard: R() < 0.5 ? '#1e1612' : null }),
      woman: (R, F) => ({ veil: pick(R, F.palla) }), elder: (R, F) => ({ kind: 'elder', cloth: '#2a2420', beard: '#a8a49c' }) },
    illyrian: { skin: ['#c8946a', '#d4a07a'], hair: ['#2a1e16', '#4a3424', '#6a4a2a'], grey: '#a8a49c',
      tunic: ['#e8dcc0', '#8a5a3a', '#5a6a8a', '#a8402c'], palla: ['#6a3a5a', '#5a6a8a', '#e8dcc0'],
      cloak: ['#6a3a5a', '#4a4a6a'], legs: ['#5a4a3a', '#6a5a40'],
      man: (R, F) => ({ cloak: R() < 0.5 ? pick(R, F.cloak) : null, hat: R() < 0.4 ? ['cap', pick(R, ['#8a5a3a', '#e8dcc0'])] : null, beard: R() < 0.5 ? '#2a1e16' : null }),
      woman: (R, F) => ({ veil: pick(R, F.palla) }), elder: (R, F) => ({ kind: 'elder', cloth: pick(R, F.cloak), beard: '#a8a49c' }) },
    dacian: { skin: ['#d0a080', '#c89474'], hair: ['#3a2a1e', '#5a3a24'], grey: '#b0aca4',
      tunic: ['#8a7a5a', '#a8402c', '#5a6a4a', '#c8b890'], palla: ['#7a3a2a', '#c8b890', '#5a6a4a'],
      cloak: ['#7a3a2a', '#5a5a3a'], legs: ['#4a3a2a', '#6a5a40'],
      man: (R, F) => ({ legs: pick(R, F.legs), beard: R() < 0.8 ? '#3a2a1e' : null, cloak: R() < 0.4 ? pick(R, F.cloak) : null, hat: R() < 0.5 ? ['phrygian', pick(R, ['#c8b890', '#8a7a5a'])] : null }),
      woman: (R, F) => ({ veil: pick(R, F.palla) }), elder: (R, F) => ({ kind: 'elder', cloth: pick(R, F.tunic), beard: '#b0aca4', hat: ['phrygian', '#c8b890'] }) },
    numidian: { skin: ['#8a5a3a', '#7a4e30', '#9a6a44'], hair: ['#141010'], grey: '#8a8680',
      tunic: ['#e8dcc0', '#c8a868', '#a8402c', '#5c8ba4'], palla: ['#e8dcc0', '#a8402c', '#c8a050'],
      cloak: ['#d8c8a0', '#7a5a3a'],
      man: (R, F) => ({ cloak: R() < 0.5 ? pick(R, F.cloak) : null, beard: R() < 0.5 ? '#141010' : null }),
      woman: (R, F) => ({ veil: R() < 0.5 ? pick(R, F.palla) : null }), elder: (R, F) => ({ kind: 'elder', cloth: '#e8dcc0', beard: '#8a8680' }) },
    pontic: { skin: ['#c8946a', '#b88358', '#d4a07a'], hair: ['#2a1e16', '#3a2a1e'], grey: '#a8a49c',
      tunic: ['#e8e0d0', '#5c8ba4', '#c8a868', '#a8402c', '#3a4a7a', '#8a7a5a'], palla: ['#5c8ba4', '#c98d7e', '#d6a445', '#3a4a7a'],
      cloak: ['#3a4a7a', '#7a3270'], legs: ['#5a4a3a', '#3a3a5a', '#7a4a30'],
      man: (R, F) => (R() < 0.5 ? { legs: pick(R, F.legs), beard: '#2a1e16', hat: ['phrygian', pick(R, ['#e8dcc0', '#a8402c', '#3a4a7a'])] }
        : { cloak: R() < 0.5 ? pick(R, F.cloak) : null }),
      woman: (R, F) => ({ veil: pick(R, F.palla) }), elder: (R, F) => ({ kind: 'elder', cloth: pick(R, ['#e8e0d0', '#5c8ba4']), beard: '#a8a49c' }) },
  };
  const INK = '#24180f', FEET = '#5a3c22', FLAME = ['#fff0a0', '#ffc850', '#f08a2a', '#c8501e'];

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const px = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const rng = seed => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
  const pick = (R, a) => a[Math.floor(R() * a.length) % a.length];
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * k))));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); };
  const lerp = (a, b, u) => a + (b - a) * u;
  /** One frame's pause (a timer if no frame comes: a hidden tab), so what was drawn before it reaches the screen. */
  const frame = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 120); });
  const ease = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

  // ── the townsfolk: a 14 × 30 grid, the feet on row 29, facing right; painted, outlined, cached ─────────────────
  const PW = 14, PH = 30;
  const _people = new Map();
  /** spec: { kind: man | woman | toga | elder | child | lictor | chief | druid | kilt, kneel, hat: [kind, colour, colour2], collar: [c, c2], skin, hair, cloth, cloak, legs, border,
   *  checks, torc, beard, long, arms: down | up | both | forward | half, hold: torch | sword | fasces | staff } */
  /** A hat or headdress on the head whose hair-row is top: [kind, colour, second colour]. */
  function hat(set, fill, h, top, hair) {
    const [kind, c, c2] = h, d = c && shade(c, 0.75);
    if (kind === 'cap') { fill(5, 8, top - 1, top, c); set(4, top, d); set(9, top, c); }                                     // a round felt cap
    if (kind === 'kausia') { fill(4, 9, top, top, c); fill(5, 8, top - 1, top - 1, c); set(3, top, d); set(10, top, d); }      // the Macedonian kausia
    if (kind === 'phrygian') { fill(5, 8, top - 1, top + 1, c); fill(6, 8, top - 2, top - 2, c); set(9, top - 2, c); set(9, top - 1, d); fill(4, 5, top + 1, top + 3, c); }
    if (kind === 'tiara') { fill(5, 8, top - 4, top, c); fill(5, 8, top - 1, top - 1, c2 || '#e0b040'); set(6, top - 5, c); set(7, top - 5, c);   // the tall tiara and its band, its flaps
      [top - 3, top - 2].forEach(r => set(8, r, shade(c, 1.15))); fill(4, 5, top + 1, top + 4, c); }
    if (kind === 'nemes') { fill(4, 8, top - 1, top + 1, c); fill(4, 5, top + 2, top + 6, c);                                   // the striped headcloth, its lappet
      for (let r = top - 1; r <= top + 6; r += 2) { set(4, r, c2); set(5, r, c2); } fill(5, 8, top - 1, top - 1, c2); set(9, top, '#e0b040'); }
    if (kind === 'diadem') { fill(5, 8, top + 1, top + 1, c); set(4, top + 2, c); set(4, top + 3, c); }                       // the white band, its ends
    if (kind === 'hood') { fill(4, 8, top - 1, top + 1, c); fill(4, 5, top + 2, top + 7, c); fill(8, 9, top + 3, top + 4, c); }  // a hood, a veil over the mouth
    if (kind === 'helm') { fill(4, 8, top - 1, top + 1, c); fill(4, 4, top + 2, top + 4, d); set(9, top + 1, c); set(5, top + 2, d);   // a crested helmet: its bowl, the neck guard, the brow, the cheek
      fill(3, 8, top - 2, top - 2, c2); fill(4, 7, top - 3, top - 3, c2); set(2, top - 1, c2); }
    if (kind === 'pschent') {                                                     // the double crown, worn on the bare head
      const red = c || '#b8302a', rd = shade(red, 0.72), rl = shade(red, 1.2), wh = c2 || '#f0ece0', ws = shade(wh, 0.82), gold = '#e0b040';
      fill(4, 8, top - 1, top + 1, red); fill(4, 5, top + 2, top + 3, red); fill(4, 4, top - 1, top + 3, rd);   // the red crown's cap, down to the brow in front, to the nape behind
      fill(6, 8, top - 1, top - 1, rl);                                           // its rim, lit
      fill(4, 5, top - 4, top - 2, red); fill(4, 4, top - 4, top - 2, rd); set(5, top - 5, red);   // its tall back
      fill(6, 8, top - 5, top - 2, wh); fill(6, 6, top - 5, top - 2, ws); set(7, top - 6, wh); set(8, top - 6, wh);   // the white crown rising out of it, its rounded top
      set(9, top - 2, gold); set(10, top - 3, gold); set(10, top - 4, gold); set(9, top - 5, gold);   // the coil, curling up in front
      set(9, top, gold); set(9, top + 1, gold); }                                // the cobra at the brow
  }
  /** A headdress alone, drawn where it sits on a person at (x, foot, face): a crown carried before it is worn. */
  const _hats = new Map();
  function headwear(g, h, x, foot, face, up) {
    const key = JSON.stringify(h);
    if (!_hats.has(key)) {
      const G = Array.from({ length: PH }, () => Array(PW).fill(null));
      const set = (c, r, col) => { if (c >= 0 && c < PW && r >= 0 && r < PH && col) G[r][c] = col; };
      const fill = (c0, c1, r0, r1, col) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) set(c, r, col); };
      hat(set, fill, h, 7, null);
      const cv = canvas(PW, PH), g2 = cv.getContext('2d');
      for (let r = 0; r < PH; r++) for (let c = 0; c < PW; c++) {
        const col = G[r][c] || (((r > 0 && G[r - 1][c]) || (r < PH - 1 && G[r + 1][c]) || (c > 0 && G[r][c - 1]) || (c < PW - 1 && G[r][c + 1])) ? INK : null);
        if (col) px(g2, c, r, 1, 1, col);
      }
      _hats.set(key, cv);
    }
    g.save(); g.translate(Math.round(x), Math.round(foot - (up || 0)));
    if (face === -1) g.scale(-1, 1);
    g.drawImage(_hats.get(key), -7, -PH + 1);
    g.restore();
  }
  function person(spec) {
    const key = JSON.stringify(spec);
    if (_people.has(key)) return _people.get(key);
    const G = Array.from({ length: PH }, () => Array(PW).fill(null));
    const set = (c, r, col) => { if (c >= 0 && c < PW && r >= 0 && r < PH && col) G[r][c] = col; };
    const fill = (c0, c1, r0, r1, col) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) set(c, r, col); };
    const k = spec.kind, child = k === 'child', long = k === 'woman' || k === 'toga' || k === 'druid' || k === 'elder';
    const top = child ? 16 : 7, sk = spec.skin, cloth = spec.cloth, dark = shade(cloth, 0.76);
    // a body six wide (cols 4–9; a child four, 5–8), lit on its front (right) edge, shaded on its back; the arms
    // outside it, so a raised fist stands clear of the head
    const lit = shade(cloth, 1.12), x1 = child ? 8 : 9;
    const sh = child ? [8, 19] : [9, 14];                                        // the near shoulder (col, row)
    // the far arm, behind the body
    const farUp = spec.arms === 'both';
    if (farUp) { [[3, sh[1] - 1], [3, sh[1] - 2], [2, sh[1] - 3], [2, sh[1] - 4]].forEach(([c, r], i) => set(c, r, i < 2 ? dark : sk)); set(2, sh[1] - 5, sk); set(1, sh[1] - 5, sk); }
    else if (!child) { [[3, sh[1] + 1], [3, sh[1] + 2], [3, sh[1] + 3]].forEach(([c, r]) => set(c, r, dark)); set(3, sh[1] + 4, shade(sk, 0.85)); }
    // a cloak, behind
    if (spec.cloak && !child) { fill(3, 4, 13, long ? 26 : 23, spec.cloak); fill(4, 8, 13, 13, spec.cloak); fill(3, 3, 14, long ? 26 : 23, shade(spec.cloak, 0.8)); }
    // the body: a tunic to the knee, or a long dress / toga / robe to the feet
    if (child) { fill(5, 8, 19, 25, cloth); fill(5, 5, 19, 25, dark); fill(8, 8, 19, 25, lit); }
    else if (long) { fill(4, 9, 13, 28, cloth); fill(3, 10, 25, 28, cloth); fill(4, 4, 13, 24, dark); fill(3, 3, 25, 28, dark); fill(9, 9, 14, 24, lit);
      for (let i = 0; i < 7; i++) set(9 - i, 14 + i, dark); }                    // the fold across
    else if (k === 'kilt') { fill(4, 9, 13, 17, sk); fill(4, 4, 13, 17, shade(sk, 0.82)); fill(4, 9, 18, 22, cloth); fill(4, 4, 18, 22, dark); fill(9, 9, 18, 22, lit); fill(4, 9, 18, 18, shade(cloth, 0.7)); }
    else { fill(4, 9, 13, 21, cloth); fill(4, 4, 13, 21, dark); fill(9, 9, 13, 20, lit); fill(4, 9, 17, 17, shade(cloth, 0.55)); set(7, 17, '#b8963c');
      fill(4, 9, 21, 21, dark); }                                                 // the belt and its buckle, the hem
    if (spec.collar) { fill(4, 9, 13, 13, spec.collar[0]); fill(5, 8, 14, 14, spec.collar[1]); }      // a broad collar
    if (spec.border) { for (let r = 13; r <= 28; r++) set(9, r, spec.border); set(8, 28, spec.border); set(7, 28, spec.border); }   // the toga's purple edge
    if (spec.checks) for (let r = 13; r <= (long ? 28 : 21); r++) for (let c = 3; c <= 10; c++) if (G[r][c] && (r + c) % 3 === 0 && (r % 2)) G[r][c] = spec.checks;
    // the legs and the feet (the feet a little forward); mid-stride (spec.stride) the back leg slants back and the
    // front one forward
    const st = spec.stride && !spec.kneel;
    if (child) { fill(6, 6, 26, 28, spec.legs || sk); fill(8, 8, 26, 28, spec.legs || sk); set(6, 29, FEET); set(7, 29, FEET); set(8, 29, FEET); set(9, 29, FEET); }
    else if (long && st) { set(3, 29, FEET); set(4, 29, FEET); set(9, 29, FEET); set(10, 29, FEET); set(11, 29, FEET); }
    else if (long) { set(5, 29, FEET); set(6, 29, FEET); set(8, 29, FEET); set(9, 29, FEET); set(10, 29, FEET); }
    else if (st) { const lg = spec.legs || sk, l0 = k === 'kilt' ? 23 : 22; fill(5, 5, l0, 25, shade(lg, 0.85)); fill(4, 4, 26, 28, shade(lg, 0.85)); fill(8, 8, l0, 25, lg); fill(9, 9, 26, 28, lg);
      set(3, 29, FEET); set(4, 29, FEET); set(9, 29, FEET); set(10, 29, FEET); }
    else { const lg = spec.legs || sk, l0 = k === 'kilt' ? 23 : 22; fill(5, 5, l0, 28, shade(lg, 0.85)); fill(8, 8, l0, 28, lg); set(5, 29, FEET); set(6, 29, FEET); set(8, 29, FEET); set(9, 29, FEET); }
    // the head: hair, face, the nose in profile, the eye; a veil, a beard, long hair, a wreath, a torc
    const hr = spec.hair;
    if (child) { fill(5, 8, top, top + 2, sk); fill(5, 8, top, top, hr); set(5, top + 1, hr); set(7, top + 1, INK); set(9, top + 1, sk); fill(6, 7, top + 3, top + 3, sk); }
    else {
      fill(5, 8, top + 1, top + 4, sk); fill(5, 8, top, top, hr); fill(5, 6, top + 1, top + 2, hr); set(5, top + 3, hr); set(7, top + 2, INK);
      set(9, top + 2, sk); set(8, top + 4, shade(sk, 0.85));                       // the nose; the chin's shadow
      if (spec.long) { fill(4, 5, top + 1, top + 6, hr); set(4, top + 7, hr); }
      if (spec.beard) { fill(6, 8, top + 4, top + 4, spec.beard); set(8, top + 3, spec.beard); set(9, top + 3, spec.beard); }
      if (spec.veil) { fill(4, 8, top - 1, top, spec.veil); fill(4, 5, top + 1, top + 6, spec.veil); fill(3, 4, top + 6, 18, spec.veil); set(3, top + 5, spec.veil); }
      if (spec.wreath) { [5, 6, 7, 8].forEach(c => set(c, top, spec.wreath)); set(4, top + 1, spec.wreath); set(9, top, spec.wreath); }
      if (spec.hat) hat(set, fill, spec.hat, top, hr);
      fill(6, 7, top + 5, top + 5, sk);                                            // the neck
      if (spec.torc) { set(5, top + 5, '#e0b040'); set(6, top + 5, '#f0c850'); set(7, top + 5, '#e0b040'); set(8, top + 5, '#e0b040'); }
    }
    // the near arm, over the body: the sleeve, then the bare forearm, the fist
    const sl = cloth, [c0, r0] = sh;
    const arm = { down: [[c0 + 1, r0, sl], [c0 + 1, r0 + 1, sl], [c0 + 1, r0 + 2, sk], [c0 + 1, r0 + 3, sk], [c0 + 1, r0 + 4, sk]],
      up: [[c0 + 1, r0 - 1, sl], [c0 + 1, r0 - 2, sk], [c0 + 1, r0 - 3, sk], [c0 + 2, r0 - 4, sk], [c0 + 2, r0 - 5, sk], [c0 + 3, r0 - 5, sk]],
      both: [[c0 + 1, r0 - 1, sl], [c0 + 1, r0 - 2, sk], [c0 + 2, r0 - 3, sk], [c0 + 2, r0 - 4, sk], [c0 + 2, r0 - 5, sk], [c0 + 3, r0 - 5, sk]],
      half: [[c0 + 1, r0, sl], [c0 + 2, r0 - 1, sk], [c0 + 2, r0 - 2, sk], [c0 + 3, r0 - 2, sk]],
      forward: [[c0 + 1, r0, sl], [c0 + 2, r0 - 1, sl], [c0 + 3, r0 - 2, sk], [c0 + 4, r0 - 2, sk]],
      point: [[c0 + 1, r0 - 1, sl], [c0 + 2, r0 - 2, sl], [c0 + 3, r0 - 3, sk], [c0 + 4, r0 - 4, sk]] }[spec.arms || 'down'];   // (point: up and out, at something high)
    arm.forEach(([c, r, col]) => set(c, r, col));
    const hand = arm[arm.length - 1];
    // what is held
    if (spec.hold === 'torch') { for (let i = 1; i <= 3; i++) set(hand[0], hand[1] - i, '#6a4424'); }
    if (spec.hold === 'spear') { for (let i = -3; i <= 7; i++) set(hand[0], hand[1] - i, '#7a4a28'); set(hand[0], hand[1] - 8, '#c8ccc8'); set(hand[0], hand[1] - 9, '#e8ecea'); }
    if (spec.hold === 'sword') { const [hx, hy] = hand;
      for (let i = 2; i <= 9; i++) { set(hx, hy - i, '#eef2f0'); set(hx + 1, hy - i, '#98a0a0'); }   // the blade
      set(hx, hy - 10, '#ffffff');                                                                  // its point
      for (let c = hx - 1; c <= hx + 2; c++) set(c, hy - 1, '#c8963c');                             // the crossguard
      set(hx - 1, hy - 1, '#8a6424'); set(hx + 2, hy - 1, '#8a6424'); }
    if (spec.hold === 'fasces') { for (let r = 9; r <= 22; r++) { set(11, r, '#7a3a20'); set(12, r, r % 4 ? '#8a4a28' : '#c83a2a'); } fill(12, 13, 6, 8, '#b8bcbc'); set(13, 9, '#8a8e8e'); }
    if (spec.hold === 'staff') { for (let r = hand[1] - 9; r <= 29; r++) set(hand[0], r, r === hand[1] - 9 ? '#8a6a3a' : '#6a4a2a'); set(hand[0], hand[1], sk); }   // held at the chest, through the fist
    // on one knee: everything over the hips lowered five rows, the legs folded under (the front thigh forward, its shin
    // down; the back shin along the ground); a robe falls over them
    let kneelDy = 0;
    if (spec.kneel && !child) {
      kneelDy = 5;
      for (let r = 21; r >= 0; r--) G[r + 5] = G[r].slice();
      for (let r = 0; r < 5; r++) G[r] = Array(PW).fill(null);
      for (let r = 27; r <= 29; r++) G[r] = Array(PW).fill(null);
      const lg = long ? cloth : (spec.legs || sk);
      if (long) { fill(3, 10, 27, 29, cloth); fill(3, 3, 27, 29, dark); }
      else { fill(5, 9, 27, 27, lg); fill(9, 9, 28, 29, shade(lg, 0.9)); fill(3, 6, 29, 29, shade(lg, 0.85)); fill(4, 9, 26, 26, cloth); }
      set(10, 29, FEET); set(2, 29, FEET);
    }
    // the outline: every empty cell beside a painted one, in ink
    const O = G.map(row => row.slice());
    for (let r = 0; r < PH; r++) for (let c = 0; c < PW; c++) {
      if (G[r][c]) continue;
      if ((r > 0 && G[r - 1][c]) || (r < PH - 1 && G[r + 1][c]) || (c > 0 && G[r][c - 1]) || (c < PW - 1 && G[r][c + 1])) O[r][c] = INK;
    }
    const cv = canvas(PW, PH), g = cv.getContext('2d');
    O.forEach((row, r) => row.forEach((col, c) => { if (col) px(g, c, r, 1, 1, col); }));
    const out = { cv, hand: [hand[0], hand[1] + kneelDy - (spec.hold === 'torch' ? 4 : 0)] };
    _people.set(key, out);
    return out;
  }
  function drawPerson(g, p, x, foot, face, up) {
    g.save(); g.translate(Math.round(x), Math.round(foot - (up || 0)));
    if (face === -1) g.scale(-1, 1);
    g.drawImage(p.cv, -7, -PH + 1);
    g.restore();
  }
  /** Where a person's held thing (a torch's flame) is, in scene px. */
  const handAt = (p, x, foot, face, up) => [x + face * (p.hand[0] - 7), foot - (up || 0) - PH + 1 + p.hand[1]];

  // ── the battle's soldiers ─────────────────────────────────────────────────────────────────────────────────────
  const facs = {};
  function soldier(g, fid, cls, x, y, o) {
    o = o || {};
    const US = UnitSprites, fac = facs[fid] || (facs[fid] = US.mergeFaction(fid));
    const e = US.getBattleSprite(fid, cls, { shadows: true, rasterScale: 1, variant: { tier: o.tier || 2, look: o.look, frame: o.frame || 'stand' } });
    if (!e) return;
    const cav = cls === 'cav', cell = US.cellFor(cls);
    g.save(); g.translate(Math.round(x), Math.round(y - (o.up || 0)));
    if (o.face === -1) g.scale(-1, 1);
    g.translate(-cell.w / 2, cls === 'elephant' ? -US.BASELINE.elephant : cav ? -22 : -27);
    g.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, e.dx, e.dy, e.dw, e.dh);
    if (o.std) US.paintStandard(g, fac, cls, o.std === 'command');
    g.restore();
  }

  // ── the town's buildings (II.siegeTown) and temples (II.siegeTemples), drawn at a scale, hazed toward the sky ────
  /** A sprite and its width (m): spec { bld: type, r, dep } (a town building, shallow: its roof a ridge under the
   *  horizon) or { tp: 'punic' | 'pylon' | 'classical' | 'fireTemple', o } (a temple). */
  function piece(look, spec, haze) {
    const ST = II.siegeTown, T = ST.kit, f = haze > 0 ? (col => T.mix(col, haze)) : (col => col);
    if (spec.tp) {
      const st = T.ramp(look.fam, 'stone'), pl = T.ramp(look.fam, 'plaster');
      return { sp: II.siegeTemples[spec.tp](Object.assign({ st, pl, rf: pl, f }, spec.o)), w: spec.o.w };
    }
    const L = SIEGE_LOTS[spec.bld] || [10, 12, 8, 9], r = spec.r == null ? 0.8 : spec.r, w = L[0] + Math.round(r * (L[1] - L[0]));
    return { sp: ST.BLD[spec.bld]({ w, dep: spec.dep || Math.min(L[2], 3), r, x: 0, d: 0 }, look, f), w };
  }
  /** Draw a piece with its foot at (x, foot), scaled s; → its width in scene px. */
  function put(g, it, x, foot, s) {
    const sp = it.sp;
    g.drawImage(sp.cv, Math.round(x + sp.ox * s), Math.round(foot + sp.oy * s), Math.round(sp.cv.width * s), Math.round(sp.cv.height * s));
    return it.w * II.siegeTown.kit.PX * s;
  }
  function building(g, look, type, x, foot, s, haze, r) { return put(g, piece(look, { bld: type, r }, haze), x, foot, s); }
  function skyline(g, fid, look, R) {
    const P = SET(fid), D = SIEGE_DISTRICTS[look.style] || SIEGE_DISTRICTS.med, pool = [];
    ['civic', 'res', 'rich'].forEach(d => (D[d] || []).forEach(([t, w]) => { for (let i = 0; i < Math.ceil(w * 2); i++) pool.push(t); }));
    const usable = pool.filter(t => II.siegeTown.BLD[t] && t !== 'garden' && t !== 'pen' && t !== 'shrine');
    [[0.3, HZ + 14, 0.52], [0.38, HZ + 26, 0.4], [0.48, HZ + 40, 0.28]].forEach(([s, foot, haze], row) => {
      // the town's height on the far row: its temple on a terrace (Rome's Capitol, Carthage's Byrsa, the acropolis), the
      // sanctuary on its mound, the fire temple, the great temple's gate
      if (row === 0) {
        const cx = P.seatX, T = II.siegeTown.kit, st = T.ramp(look.fam, 'stone');
        const mound = [shade(st[2] || '#a8a090', 0.9), shade(st[1] || '#8a8270', 0.85)];
        px(g, cx - 70, foot - 16, 140, 16, T.mix(mound[0], haze)); px(g, cx - 70, foot - 16, 140, 2, T.mix(mound[1], haze));
        const it = piece(look, P.seat, haze), w = it.w * T.PX * (s + 0.06);
        put(g, it, cx - w / 2, foot - 16, s + 0.06);
      }
      for (let x = -30 - row * 17; x < SW + 30;) {
        const t = pick(R, usable);
        x += building(g, look, t, x, foot, s, haze, R()) + 2 + Math.floor(R() * 4);
      }
    });
  }

  // ── the square's set: the floor, its edge, the centre, the emblem, the platform, the braziers ──────────────────
  const FLOOR_Y = 176, PLAT = { x: 280, top: 196, w: 132, h: 20 };
  const FLOORS = {
    slabs: { base: '#c9bb98', joint: '#a89a78', seam: '#ad9f7c', light: '#d4c7a4' },
    white: { base: '#ddd4bc', joint: '#bcb298', seam: '#c4ba9e', light: '#ebe4d0' },
    sand:  { base: '#d6c08c', joint: '#b8a06c', seam: '#c0a874', light: '#e2d0a2' },
  };
  function floor(g, fid) {
    const kind = SET(fid).floor;
    if (kind === 'earth') {
      px(g, 0, FLOOR_Y, SW, SH - FLOOR_Y, '#8c7a58');
      const R = rng(41);
      for (let i = 0; i < 900; i++) { const y = FLOOR_Y + Math.floor(Math.pow(R(), 0.8) * (SH - FLOOR_Y)); px(g, R() * SW, y, 1 + (R() < 0.3), 1, R() < 0.5 ? '#7a6a4a' : '#a08c66'); }
      for (let y = FLOOR_Y + 6; y < SH; y += 9 + Math.floor((y - FLOOR_Y) / 14)) px(g, 0, y, SW, 1, 'rgba(70,52,30,0.28)');
      return;
    }
    if (kind === 'brick') {                                                          // fired brick, laid in courses, deeper rows nearer
      px(g, 0, FLOOR_Y, SW, SH - FLOOR_Y, '#b88a5c');
      let k = 0;
      for (let y = FLOOR_Y; y < SH; k++) {
        const h = 3 + Math.floor(k * 0.5), w = 9 + k;
        px(g, 0, y, SW, 1, '#946a44');
        for (let x = (k % 2) * w / 2; x < SW; x += w) px(g, x, y, 1, h, '#9a7048');
        if (k % 4 === 2) for (let x = 3 + k * 7 % w; x < SW; x += w * 3) px(g, x + 2, y + 1, w - 4, 1, '#c89a6a');
        y += h;
      }
      return;
    }
    const C = FLOORS[kind] || FLOORS.slabs;
    px(g, 0, FLOOR_Y, SW, SH - FLOOR_Y, C.base);
    let k = 0;
    for (let y = FLOOR_Y; y < SH; k++) {                                             // the slabs, deeper rows nearer
      const h = 4 + Math.floor(k * 0.9), w = 18 + k * 3;
      px(g, 0, y, SW, 1, C.joint);
      for (let x = (k % 2) * w / 2; x < SW; x += w) px(g, x, y, 1, h, C.seam);
      if (k % 3 === 1) for (let x = 7 + k * 13 % w; x < SW; x += w * 2) px(g, x + 3, y + 2, w - 8, 1, C.light);
      y += h;
    }
  }
  function edge(g, fid, look) {
    const P = SET(fid), R = rng(17), s = 0.66, c = piece(look, P.centre, 0.04), cw = c.w * II.siegeTown.kit.PX * 0.68;
    // the square's edge either side of the centre, then the centre (the temple, the great hall, the pylon) behind the platform
    for (let x = -20; x < PLAT.x - cw / 2 - 8;) x += building(g, look, P.edge[Math.floor(R() * P.edge.length)], x, FLOOR_Y + 2, s, 0.1, R()) + 1;
    for (let x = PLAT.x + cw / 2 + 10; x < SW + 20;) x += building(g, look, P.edge[Math.floor(R() * P.edge.length)], x, FLOOR_Y + 2, s, 0.1, R()) + 1;
    put(g, c, PLAT.x - cw / 2, FLOOR_Y + 4, 0.68);
    return II.siegeTown.paintedTop(c.sp) * 0.68;                                   // its height over its foot, for what hangs on it
  }
  /** What stands in the square by the people: a bronze horseman, the boar on its pole, a Tanit stele, an obelisk, a fire altar. */
  function emblem(g, fid) {
    const kind = SET(fid).emblem, x = 96, foot = 212;
    if (kind === 'boar') {
      const bx = 92, bf = 214;
      px(g, bx, bf - 66, 2, 66, '#5a3c22'); px(g, bx - 7, bf - 74, 16, 7, '#b8862c'); px(g, bx - 9, bf - 72, 3, 3, '#b8862c');
      px(g, bx + 9, bf - 71, 3, 2, '#e8d8b0'); px(g, bx - 5, bf - 77, 10, 3, '#d8a840'); px(g, bx - 4, bf - 67, 2, 3, '#b8862c'); px(g, bx + 5, bf - 67, 2, 3, '#b8862c');
      px(g, bx - 5, bf - 73, 1, 1, INK);
      return;
    }
    if (kind === 'idol') {                                                          // a god carved in a post, his horns, on a stone
      px(g, x - 9, foot - 5, 18, 5, '#a8a090'); px(g, x - 9, foot - 5, 18, 1, '#c8c0a8');
      px(g, x - 3, foot - 58, 6, 53, '#6a4a2a'); px(g, x - 3, foot - 58, 1, 53, '#8a6a3a'); px(g, x + 2, foot - 58, 1, 53, '#4a3018');
      [-50, -42, -24, -16].forEach(dy => px(g, x - 3, foot + dy, 6, 1, '#4a3018'));
      px(g, x - 2, foot - 37, 1, 1, INK); px(g, x + 1, foot - 37, 1, 1, INK); px(g, x - 1, foot - 33, 3, 1, INK);   // his face
      px(g, x - 8, foot - 62, 5, 2, '#e8dcc0'); px(g, x - 9, foot - 66, 2, 4, '#e8dcc0'); px(g, x + 3, foot - 62, 5, 2, '#e8dcc0'); px(g, x + 7, foot - 66, 2, 4, '#e8dcc0');
      return;
    }
    if (kind === 'bull') {                                                          // a bull carved in granite, on its plinth
      px(g, x - 15, foot - 6, 30, 6, '#a8a090'); px(g, x - 15, foot - 6, 30, 1, '#c8c0a8');
      px(g, x - 12, foot - 20, 22, 10, '#b8b0a0'); px(g, x - 12, foot - 20, 22, 1, '#d0c8b8'); px(g, x - 12, foot - 11, 22, 1, '#8a8478');
      px(g, x + 9, foot - 22, 7, 7, '#b8b0a0'); px(g, x + 15, foot - 19, 2, 4, '#a8a090'); px(g, x + 9, foot - 25, 2, 3, '#d8d0c0'); px(g, x + 14, foot - 25, 2, 3, '#d8d0c0');
      [-10, -5, 3, 7].forEach(dx => px(g, x + dx, foot - 11, 3, 5, '#a8a090'));
      px(g, x + 12, foot - 20, 1, 1, INK); px(g, x - 13, foot - 19, 1, 6, '#a8a090');
      return;
    }
    if (kind === 'draco') {                                                         // the draco: the wolf's head on its pole, its cloth body streaming
      px(g, x - 9, foot - 4, 18, 4, '#a8a090'); px(g, x, foot - 70, 2, 66, '#5a3c22');
      px(g, x - 2, foot - 76, 8, 6, '#c8ccc8'); px(g, x + 5, foot - 75, 4, 2, '#c8ccc8'); px(g, x + 5, foot - 72, 4, 1, '#c8ccc8'); px(g, x + 5, foot - 73, 3, 1, '#a8402c');
      px(g, x - 1, foot - 79, 2, 3, '#c8ccc8'); px(g, x + 2, foot - 74, 1, 1, INK);
      for (let i = 0; i < 18; i++) { const wy = Math.round(Math.sin(i * 0.6) * 1.5); px(g, x - 3 - i, foot - 76 + wy, 1, 5, i % 6 < 3 ? '#a8402c' : '#4a7a3a'); }
      return;
    }
    if (kind === 'stele') {                                                          // a tall stele of Tanit on its base
      px(g, x - 12, foot - 6, 24, 6, '#c8bca0'); px(g, x - 12, foot - 6, 24, 1, '#e0d6bc');
      px(g, x - 7, foot - 48, 14, 42, '#ddd2b8'); px(g, x - 7, foot - 48, 1, 42, '#b8ac90'); px(g, x + 6, foot - 48, 1, 42, '#b8ac90');
      px(g, x - 6, foot - 52, 12, 4, '#ddd2b8'); px(g, x - 4, foot - 54, 8, 2, '#ddd2b8');
      px(g, x - 3, foot - 30, 6, 8, '#b8862c'); px(g, x - 5, foot - 32, 10, 2, '#b8862c'); px(g, x - 2, foot - 37, 4, 4, '#b8862c');   // the sign
      px(g, x - 4, foot - 44, 8, 1, '#a89c80'); px(g, x - 4, foot - 18, 8, 1, '#a89c80'); px(g, x - 4, foot - 14, 8, 1, '#a89c80');
      return;
    }
    if (kind === 'obelisk') {                                                        // an obelisk, its gilded tip
      px(g, x - 10, foot - 6, 20, 6, '#c8b088'); px(g, x - 10, foot - 6, 20, 1, '#e0c8a0');
      for (let y = 0; y < 66; y++) { const w = Math.round(9 - y * 0.05); px(g, x - w / 2, foot - 6 - y, w, 1, y % 9 === 4 ? '#c4a87a' : '#d8c094'); px(g, x - w / 2, foot - 6 - y, 1, 1, '#b89c70'); }
      px(g, x - 3, foot - 75, 6, 3, '#e8c040'); px(g, x - 2, foot - 77, 4, 2, '#f0d050'); px(g, x - 1, foot - 78, 2, 1, '#fff0a0');
      for (let y = foot - 66; y < foot - 14; y += 5) px(g, x - 1, y, 2, 2, '#a88c60');                            // its column of signs
      return;
    }
    if (kind === 'firealtar') {                                                      // the fire altar on its stepped plinth
      px(g, x - 14, foot - 5, 28, 5, '#c8a878'); px(g, x - 11, foot - 10, 22, 5, '#d4b484'); px(g, x - 8, foot - 26, 16, 16, '#dcbc8c');
      px(g, x - 10, foot - 30, 20, 4, '#c8a878'); px(g, x - 8, foot - 26, 1, 16, '#b8986a'); px(g, x - 6, foot - 22, 12, 2, '#b8986a');
      return;
    }
    const st = ['#d8ccac', '#b8ac8c', '#8e8468'];                                    // a general on his horse, in bronze
    px(g, x - 18, foot - 22, 36, 22, st[0]); px(g, x - 20, foot - 25, 40, 3, st[1]); px(g, x - 18, foot - 3, 36, 3, st[2]); px(g, x - 14, foot - 17, 28, 1, st[1]);
    const e = UnitSprites.getBattleSprite(fid, 'cav', { shadows: false, rasterScale: 1, variant: { tier: 3, look: 'general', frame: 'stand' } });
    const cell = UnitSprites.cellFor('cav'), c = canvas(cell.w + 20, 60), cg = c.getContext('2d');
    cg.translate(10, 40); cg.translate(0, -22); cg.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, e.dx, e.dy, e.dw, e.dh);
    cg.setTransform(1, 0, 0, 1, 0, 0); cg.globalCompositeOperation = 'source-atop'; cg.fillStyle = 'rgba(120,96,52,0.86)'; cg.fillRect(0, 0, c.width, c.height);
    cg.fillStyle = 'rgba(70,110,90,0.25)'; cg.fillRect(0, 0, c.width, c.height);   // the bronze, its verdigris
    g.drawImage(c, Math.round(x - 10 - cell.w / 2), Math.round(foot - 25 - 40));
  }
  /** The fire altar's fire (live). */
  const ALTAR = [96, 212 - 31];
  function platform(g, fid) {
    const { x, top, w, h } = PLAT, x0 = x - w / 2, kind = SET(fid).platform;
    const body = (t, f, d, l) => { px(g, x0, top, w, 3, t); px(g, x0, top + 3, w, h - 3, f); px(g, x0, top + h - 1, w, 1, d); if (l) px(g, x0, top + 3, w, 1, l); };
    if (kind === 'timber') {
      body('#a07850', '#7a5634', '#3e2a18');
      for (let i = x0 + 4; i < x0 + w; i += 9) px(g, i, top + 3, 1, h - 3, '#5a3c22');
      ['#a8402c', '#c89038', '#4a7a3a', '#3a5a8a', '#a8402c'].forEach((c, i) => {      // shields hung on its front
        const cx = x0 + 16 + i * 25, cy = top + 10;
        for (let dy = -5; dy <= 5; dy++) { const ww = Math.round(Math.sqrt(30 - dy * dy)); px(g, cx - ww, cy + dy, ww * 2 + 1, 1, c); }
        px(g, cx - 1, cy - 1, 3, 3, '#d8c890'); px(g, cx - 6, cy, 1, 1, INK); px(g, cx + 6, cy, 1, 1, INK);
      });
      return;
    }
    if (kind === 'rostra') {
      body('#e2d6b6', '#cdc0a0', '#8e8468', '#a89c7c');
      for (let i = x0; i < x0 + w; i += 22) px(g, i, top + 3, 1, h - 3, '#b4a888');
      for (let i = 0; i < 5; i++) {                                                  // the rostra: the ships' bronze rams on its face
        const bx = x0 + 14 + i * 26, by = top + 9;
        px(g, bx, by, 9, 4, '#a87a34'); px(g, bx + 9, by + 1, 3, 2, '#a87a34'); px(g, bx + 12, by + 1, 1, 2, '#7a5424');
        px(g, bx, by, 9, 1, '#d0a050'); px(g, bx + 2, by + 4, 6, 1, '#6a4a20'); px(g, bx - 1, by - 2, 2, 7, '#8a6a30');
      }
      return;
    }
    if (kind === 'punic') {                                                          // whitewashed, Tanit's sign along its face, a palmette frieze
      body('#ece4d0', '#ddd4bc', '#9a9078', '#c4ba9e');
      for (let i = 0; i < 5; i++) {
        const sx = x0 + 14 + i * 26, sy = top + 7;
        px(g, sx + 2, sy + 4, 6, 6, '#b8862c'); px(g, sx, sy + 3, 10, 1, '#b8862c'); px(g, sx + 3, sy, 4, 3, '#b8862c');
      }
      for (let i = x0 + 3; i < x0 + w; i += 6) px(g, i, top + 4, 2, 1, '#7a3a6a');
      return;
    }
    if (kind === 'egypt') {                                                          // a dais: its gorge cornice painted in bands, the winged sun over its middle
      body('#e2d0a2', '#d6c08c', '#8a7a5a');
      const bands = ['#3a6aa4', '#c8963c', '#a8402c', '#c8963c'];
      for (let i = x0; i < x0 + w; i += 3) px(g, i, top + 3, 2, 4, bands[Math.floor((i - x0) / 3) % 4]);
      px(g, x0, top + 7, w, 1, '#8a7a5a');
      px(g, x - 3, top + 10, 6, 5, '#d8a830'); px(g, x - 22, top + 11, 19, 2, '#3a6aa4'); px(g, x + 3, top + 11, 19, 2, '#3a6aa4');
      px(g, x - 18, top + 13, 15, 1, '#c8963c'); px(g, x + 3, top + 13, 15, 1, '#c8963c'); px(g, x - 1, top + 11, 2, 2, '#f0d050');
      return;
    }
    if (kind === 'bemaPlain' || kind === 'stone') {                                 // a city's stone platform: plain bronze shields, or bare
      body('#ddd2b6', '#c8bc9c', '#8e8468', '#a89c7c');
      for (let i = x0; i < x0 + w; i += 22) px(g, i, top + 3, 1, h - 3, '#b4a888');
      if (kind === 'bemaPlain') for (let i = 0; i < 5; i++) {
        const cx = x0 + 14 + i * 26, cy = top + 11;
        for (let dy = -6; dy <= 6; dy++) { const ww = Math.round(Math.sqrt(42 - dy * dy)); px(g, cx - ww, cy + dy, ww * 2 + 1, 1, '#c8963c'); }
        for (let dy = -2; dy <= 2; dy++) { const ww = Math.round(Math.sqrt(6 - dy * dy)); px(g, cx - ww, cy + dy, ww * 2 + 1, 1, '#a87a34'); }
      }
      return;
    }
    if (kind === 'bema') {                                                           // stone, the round bronze shields with the star
      body('#ddd2b6', '#c8bc9c', '#8e8468', '#a89c7c');
      for (let i = 0; i < 5; i++) {
        const cx = x0 + 14 + i * 26, cy = top + 11;
        for (let dy = -6; dy <= 6; dy++) { const ww = Math.round(Math.sqrt(42 - dy * dy)); px(g, cx - ww, cy + dy, ww * 2 + 1, 1, '#c8963c'); }
        for (let dy = -4; dy <= 4; dy++) { const ww = Math.round(Math.sqrt(20 - dy * dy)); px(g, cx - ww, cy + dy, ww * 2 + 1, 1, '#a87a34'); }
        px(g, cx - 1, cy - 3, 3, 7, '#f0d050'); px(g, cx - 3, cy - 1, 7, 3, '#f0d050'); px(g, cx - 2, cy - 2, 5, 5, '#e8c040');
        px(g, cx, cy - 5, 1, 2, '#f0d050'); px(g, cx, cy + 4, 1, 2, '#f0d050'); px(g, cx - 5, cy, 2, 1, '#f0d050'); px(g, cx + 4, cy, 2, 1, '#f0d050');
      }
      return;
    }
    if (kind === 'carpet') {                                                         // carpets over its front, red and blue, their borders, the fringe
      body('#c8a878', '#b89868', '#7a5a3a');
      [['#8a2a2a', '#d8a840'], ['#2a3a6a', '#c89038'], ['#8a2a2a', '#d8a840']].forEach(([c, b], i) => {
        const cx0 = x0 + 6 + i * 42, cw = 36;
        px(g, cx0, top, cw, h + 2, c); px(g, cx0, top, cw, 1, b); px(g, cx0, top + 2, 1, h - 2, b); px(g, cx0 + cw - 1, top + 2, 1, h - 2, b);
        px(g, cx0 + 3, top + 4, cw - 6, h - 8, shade(c, 1.25)); px(g, cx0 + cw / 2 - 3, top + 7, 6, 6, b); px(g, cx0 + cw / 2 - 1, top + 9, 2, 2, c);
        for (let fx = cx0; fx < cx0 + cw; fx += 2) px(g, fx, top + h + 2, 1, 2, b);
      });
      return;
    }
    // Pontus: marble, the king's star and crescent in gold along its face
    body('#e6e0d0', '#d6cebc', '#8e8878', '#b4ac98');
    for (let i = 0; i < 5; i++) {
      const cx = x0 + 14 + i * 26, cy = top + 11;
      for (let dy = -4; dy <= 4; dy++) { const ww = Math.round(Math.sqrt(16 - dy * dy)); px(g, cx - ww, cy + 2 + dy, ww * 2 + 1, 1, '#d8a830'); }
      for (let dy = -3; dy <= 3; dy++) { const ww = Math.round(Math.sqrt(10 - dy * dy)); px(g, cx - ww, cy + dy, ww * 2 + 1, 1, '#d6cebc'); }
      px(g, cx - 1, cy - 7, 3, 3, '#f0d050'); px(g, cx, cy - 8, 1, 5, '#f0d050'); px(g, cx - 2, cy - 6, 5, 1, '#f0d050');
    }
  }
  const BRAZIERS = [[PLAT.x - PLAT.w / 2 - 12, 226], [PLAT.x + PLAT.w / 2 + 12, 226]];
  function braziers(g) {
    BRAZIERS.forEach(([x, foot]) => {
      [[-5, 0], [0, 0], [5, 0]].forEach(([dx]) => { for (let i = 0; i < 12; i++) px(g, x + dx * (1 - i / 14), foot - i, 1, 1, '#3a2c22'); });
      px(g, x - 6, foot - 15, 13, 3, '#a87a34'); px(g, x - 5, foot - 12, 11, 1, '#6a4a20'); px(g, x - 6, foot - 15, 13, 1, '#d0a050');
    });
  }
  function flames(g, x, y, t, big) {
    const n = big ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const dx = i - (n - 1) / 2, hh = Math.max(1, Math.round((big ? 6 : 3) * (0.6 + 0.4 * Math.sin(t / 90 + i * 2.1)) - Math.abs(dx)));
      for (let j = 0; j < hh; j++) px(g, x + dx, y - j, 1, 1, FLAME[Math.min(3, Math.floor(j / hh * 3) + (Math.abs(dx) > 1 ? 1 : 0))]);
    }
  }
  function glow(g, x, y, r, a) {
    const gr = g.createRadialGradient(x, y, 1, x, y, r);
    gr.addColorStop(0, 'rgba(255,170,80,' + a + ')'); gr.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // ── the people: the leader's group on the platform, the crowd ─────────────────────────────────────────────────
  // The vassal's party on the ground before the platform: the chest, its leader, its standard-bearer (scene px).
  const DEL = { chest: 296, lead: 312, std: 334, foot: 228 };
  function cast(fid, kind) {
    const F = folkOf(fid), R = rng([...fid].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)), out = [], torches = [];
    const base = kind => ({ kind, skin: pick(R, F.skin), hair: pick(R, F.hair), cloth: pick(R, F.tunic) });
    const carrier = f => f.spec && (f.spec.kind === 'man' || f.spec.kind === 'kilt');
    // the people's soldiers as the battle draws them: its line, light and missile troops at every tier, its special
    const { foot: roster, riders } = unitsOf(fid);
    // the crowd: rows nearer and lower, soldiers and townsfolk mixed; each row half a step off the one in front, so every
    // head shows; the middle before the platform kept clear
    const STEP = 17;
    for (let row = 0; row < 10; row++) {
      const y = 230 + row * 10;
      let last = null;                                                              // a soldier often stands with men of his own unit
      for (let x = 4 + (row % 2) * STEP / 2; x < SW - 2; x += STEP) {
        x += Math.round((R() - 0.5) * 3);
        if (row < 2 && Math.abs(x - PLAT.x) < PLAT.w / 2 + 22) continue;
        if (kind === 'vassal' && row < 3 && x > DEL.chest - 14 && x < DEL.std + 16) continue;   // (the vassal's party stands there)
        const face = x < PLAT.x ? 1 : -1, roll = R(), quiet = R() < 0.18;
        let f;
        if (roll < 0.36) { const u = last && R() < 0.65 ? last : weighted(R, roster); last = u; f = Object.assign({ soldier: true, std: R() < 0.07 ? 'unit' : null }, u); }
        else if (roll < 0.62) f = { spec: Object.assign(base('man'), F.man(R, F)) };
        else if (roll < 0.82) f = { spec: Object.assign(base('woman'), { cloth: pick(R, F.palla) }, F.woman(R, F)) };
        else if (roll < 0.92) f = { spec: Object.assign(base('elder'), { hair: F.grey }, F.elder(R, F)) };
        else f = { spec: base('child') };
        if (!f.soldier) last = null;
        Object.assign(f, { x, y, face, quiet, phase: R() });
        if (kind !== 'annexed' && carrier(f) && torches.length < (kind === 'rebellion' ? 10 : 4) && R() < (kind === 'rebellion' ? 0.4 : 0.16)) { f.spec.hold = 'torch'; f.torch = true; torches.push(f); }
        out.push(f);
        if (carrier(f) && !f.torch && R() < 0.06) out.push({ rider: true, sy: y + 0.1, x, y: y - 17, face, phase: R(), spec: base('child') });
      }
    }
    [62, 100, 138, 424, 462, 500].forEach((x, i) => out.push(Object.assign({ soldier: true, x: x + Math.round((R() - 0.5) * 6), y: 224 - (i % 2) * 2, face: x < PLAT.x ? 1 : -1, phase: R(), sy: 220 }, pick(R, riders))));
    return out;
  }
  /** A people's army as the battle draws it: its foot (line, light and missile troops at tiers I–III, its special on
   *  foot) and its riders (its horse at three tiers, its special if it rides); each { cls, tier, look, w (its weight) }. */
  function unitsOf(fid) {
    const US = UnitSprites, sp = II.armies.specialOf(fid), foot = [], riders = [];
    const unit = (cls, tier, w) => { const c = US.cardFigure(fid, cls, tier); return { cls: c.drawKey, tier: c.variant.tier, look: c.variant.look, w }; };
    [1, 2, 3].forEach(t => { foot.push(unit('inf', t, t === 2 ? 4 : 3), unit('light', t, 2), unit('arc', t, 1.4)); riders.push(unit('cav', t, 1)); });
    const spec = sp ? { cls: US.specialDrawClass(sp), tier: 3, look: sp.look || null, w: 4 } : null;
    if (spec && spec.cls !== 'elephant' && spec.cls !== 'cav') foot.push(spec);
    if (spec && spec.cls === 'cav') riders.push(spec, spec);
    return { foot, riders };
  }
  /** A soldier of the line on one knee, as the game kneels its triarii (unit-sprites-parts.js drawTriarius): his battle
   *  figure above the hips lowered three rows, the legs folded under — the back knee and shin along the ground, the
   *  front thigh forward, its foot flat — in his army's leather. (x, foot): where he stood; face: his way. */
  function kneeling(g, fid, x, foot, face) {
    const US = UnitSprites, p = US.mergeFaction(fid).pal || {}, cell = US.cellFor('heavy');
    const e = US.getBattleSprite(fid, 'heavy', { shadows: false, rasterScale: 1, variant: { tier: 3, frame: 'ease' } });
    if (!e) return;
    g.save();
    g.beginPath(); g.rect(x - 24, foot - 48, 48, 43); g.clip();                    // the body only: everything over the hips, lowered
    g.translate(Math.round(x), Math.round(foot + 3)); if (face === -1) g.scale(-1, 1); g.translate(-cell.w / 2, -27);
    g.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, e.dx, e.dy, e.dw, e.dh);
    g.restore();
    const leg = p.leather || '#6a4a2a', dk = shade(leg, 0.8), ft = shade(leg, 0.65);
    const L = (dx, dy, w, h, c) => px(g, face > 0 ? x + dx : x - dx - w + 1, foot + dy, w, h, c);
    L(-3, -5, 3, 2, leg); L(-4, -3, 3, 2, leg);                                    // the back thigh, the knee on the ground
    L(-9, -2, 5, 2, dk); L(-9, -2, 5, 1, leg); L(-11, -3, 2, 3, ft);               // the shin along the ground, the foot on its toes
    L(1, -5, 5, 2, leg); L(4, -3, 2, 3, leg); L(4, -1, 3, 1, ft);                  // the front thigh forward, the shin down, the foot
    px(g, x - 12, foot, 25, 1, 'rgba(0,0,0,0.22)');                                  // his shadow
  }
  /** Your banner on their temple's front: a long cloth in your colour, a gold roundel on it, the fringe; the cross-bar
   *  it hangs from. (x, top): its middle and top; drop: how far it has fallen (0: hanging), crumple: 0…1 as it lands. */
  function banner(g, you, x, top, drop, crumple) {
    const m = II.mapHosts.sideOf(you).map, C = 'rgb(' + m.join(',') + ')', D = 'rgb(' + m.map(v => Math.round(v * 0.7)).join(',') + ')', L = 'rgb(' + m.map(v => Math.min(255, Math.round(v * 1.2))).join(',') + ')';
    const w = 14, len = Math.round(34 * (1 - crumple * 0.72)), wide = Math.round(w + crumple * 10), y0 = Math.round(top + drop), x0 = Math.round(x - wide / 2);
    if (!drop) { px(g, x - 10, top - 2, 20, 2, '#5a3c22'); px(g, x - 11, top - 3, 2, 3, '#d8a840'); px(g, x + 9, top - 3, 2, 3, '#d8a840'); }   // the cross-bar
    px(g, x0, y0, wide, len, C); px(g, x0, y0, 1, len, L); px(g, x0 + wide - 1, y0, 1, len, D);
    for (let i = 3; i < wide - 2; i += 4) px(g, x0 + i, y0 + 1, 1, len - 2, D);                                 // its folds
    if (crumple < 0.6) { const ry = y0 + Math.round(len * 0.32); px(g, x - 3, ry - 3, 7, 7, '#d8a840'); px(g, x - 2, ry - 2, 5, 5, C); px(g, x - 1, ry - 1, 3, 3, '#f0c850'); }
    for (let i = 0; i < wide; i += 2) px(g, x0 + i, y0 + len, 1, 2, '#d8a840');                               // the fringe
    px(g, x0 - 1, y0, 1, len, INK); px(g, x0 + wide, y0, 1, len, INK);
  }
  /** The taking of their town: your soldiers along their platform, your leader reading the decree, their own leader
   *  aside and silent; your banner hauled up their temple's front on ropes over a cross-bar, unfolding as it rises. */
  function taking(g, S, t, lights) {
    const you = S.other, bx = PLAT.x, top = Math.round(FLOOR_Y + 4 - S.centreH * 0.62), land = PLAT.top - 1, dropMax = land - (top + 34);
    const u = ease((t - TL.hoist) / (TL.hoisted - TL.hoist)), drop = Math.round((1 - u) * (dropMax + 34 * 0.72)), crumple = Math.max(0, 1 - u * 2.2);
    px(g, bx - 10, top - 2, 20, 2, '#5a3c22'); px(g, bx - 11, top - 3, 2, 3, '#d8a840'); px(g, bx + 9, top - 3, 2, 3, '#d8a840');   // the cross-bar
    if (u < 1) [-1, 1].forEach(side => {                                             // the ropes, over the bar and down to the men hauling
      const x0 = bx + side * 10, y0 = top - 2, x1 = bx + side * 30, y1 = PLAT.top - 13;
      for (let k = 0; k <= 20; k++) px(g, Math.round(x0 + (x1 - x0) * k / 20), Math.round(y0 + (y1 - y0) * k / 20), 1, 1, '#7a5a34');
      px(g, x0, y0, 1, Math.max(0, top + drop - y0), '#7a5a34');
    });
    banner(g, you, bx, top, drop, crumple);
    if (t >= TL.hoisted && t < TL.hoisted + 420) lights.push([bx, top + Math.round(34 * 0.32), 'glint']);
    // your soldiers: two hauling at the ropes, two more at the ends; then all of them with their weapons up
    const cheer = t >= TL.cut2, beat = Math.floor(t / 230) % 2;
    [[-30, 1], [30, -1], [-62, 1], [62, -1]].forEach(([dx, face], i) => {
      const haul = i < 2 && u > 0 && u < 1;
      soldier(g, you, i === 3 ? 'heavy' : 'heavy', bx + dx, PLAT.top + 1, { face, tier: 3, std: i === 3 ? 'command' : null,
        frame: cheer ? cheerFrame('heavy', beat) : haul ? (Math.floor(t / 280) % 2 ? 'atk0' : 'ease') : 'stand', up: cheer ? beat : 0 });
    });
    // your leader reads the decree in the middle; their own stands aside at the platform's edge, his arms at his sides
    const yours = leaders(you).find(l => l.lead), theirs = S.lead.find(l => l.lead);
    drawPerson(g, person(Object.assign({}, yours.spec, { arms: t < TL.cut1 ? (Math.floor(t / 420) % 3 === 2 ? 'half' : 'forward') : 'down', hold: null })), bx - 8, PLAT.top + 1, 1, 0);
    drawPerson(g, person(Object.assign({}, theirs.spec, { arms: 'down', hold: null })), bx + 46, PLAT.top + 1, -1, 0);
  }
  /** The rising in their square: their leader with his fist up at your banner, their standard, two men hauling on the
   *  ropes tied to its corners; it tears loose, falls and lands crumpled on the platform. */
  function rising(g, S, t, lights) {
    const L = S.lead.find(l => l.lead), Std = S.lead.find(l => l.soldier), bx = PLAT.x, top = Math.round(FLOOR_Y + 4 - S.centreH * 0.62);
    const fall = Math.max(0, t - TL.fall), land = PLAT.top - 1, dropMax = land - (top + 34);
    const drop = t < TL.fall ? 0 : Math.min(dropMax + 34 * 0.72, 0.00028 * fall * fall), crumple = Math.max(0, Math.min(1, (drop - dropMax) / (34 * 0.72)));
    const burnU = Math.max(0, Math.min(1, (t - TL.burn) / (TL.burnt - TL.burn)));
    if (burnU < 1) banner(g, S.other, bx + (t >= TL.fall && crumple < 1 ? Math.round(Math.sin(fall / 90) * 2) : 0), top, Math.round(drop), crumple);
    if (burnU > 0) {                                                                  // it chars from its middle out, shrinking, then only ash
      const w = Math.round(24 * (1 - burnU * 0.8)), y = land - Math.round(34 * 0.28);
      if (burnU < 1) { g.globalAlpha = Math.min(0.85, burnU * 1.4); px(g, bx - 12, y, 24, Math.round(34 * 0.28) + 2, '#1e1410'); g.globalAlpha = 1; }
      px(g, bx - 9, land, 18, 1, '#5a5048'); px(g, bx - 6, land - 1, 12, 1, '#3a302a');
      const n = burnU < 0.85 ? 5 : 2;
      for (let i = 0; i < n; i++) lights.push([bx - w / 2 + (i + 0.5) * w / n, y + 2, 'fire']);
      for (let i = 0; i < 6; i++) {                                                   // the smoke, in soft puffs rising and thinning
        const age = ((t - TL.burn) / 1000 * 0.6 + i / 6) % 1, sx = bx + Math.round(Math.sin(i * 2.1 + age * 3) * 4 + age * 10), sy = Math.round(y - age * 70), r = 2 + Math.round(age * 6);
        g.globalAlpha = 0.45 * (1 - age) * Math.min(1, burnU * 3); g.fillStyle = '#4a4440';
        g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      }
    }
    // the two men on the ropes, either side, hauling (arms out to the rope, then a heave)
    const F = folkOf(S.fid), heave = t >= TL.cut1 && t < TL.fall ? (Math.floor(t / 300) % 2 ? 'forward' : 'half') : t >= TL.fall ? 'up' : 'forward';
    [[-34, 1, 0], [34, -1, 1]].forEach(([dx, face, i]) => {
      const spec = Object.assign({ kind: 'man', skin: F.skin[i % F.skin.length], hair: F.hair[i % F.hair.length], cloth: F.tunic[(i * 3 + 1) % F.tunic.length] },
        { legs: F.legs ? F.legs[i % F.legs.length] : null, long: S.fid === 'gaul', arms: heave }, i === 1 && t >= TL.torch ? { arms: t >= TL.burn ? 'half' : 'forward', hold: 'torch' } : {}), p = person(spec);
      const tx = i === 1 && t >= TL.torch ? -Math.round(14 * Math.min(1, (t - TL.torch) / 300)) : 0;   // he steps in with the torch
      drawPerson(g, p, bx + dx + tx, PLAT.top + 1, face, 0);
      if (i === 1 && t >= TL.torch) lights.push(handAt(p, bx + dx + tx, PLAT.top + 1, face, 0));
      if (t < TL.fall) {                                                                            // the rope, taut to the banner's corner
        const h = handAt(p, bx + dx, PLAT.top + 1, face, 0), cx = bx - face * 7, cy = top + 34;
        for (let k = 0; k <= 16; k++) px(g, Math.round(h[0] + (cx - h[0]) * k / 16), Math.round(h[1] + (cy - h[1]) * k / 16), 1, 1, '#7a5a34');
      }
    });
    if (Std) soldier(g, S.fid, Std.cls, bx + 56, PLAT.top + 1, { face: -1, std: Std.std, tier: 3, up: t >= TL.fall ? 1 : 0 });
    drawPerson(g, person(Object.assign({}, L.spec, { arms: t < TL.cut1 ? (Math.floor(t / 420) % 3 === 2 ? 'half' : 'up') : 'up', hold: null })), bx - 56, PLAT.top + 1, 1, 0);
  }
  /** The tribute: a chest, gold-bound, its lid thrown back on the heaped gold once he kneels. */
  function tribute(g, x, foot, open) {
    px(g, x - 6, foot - 7, 13, 7, '#6a4424'); px(g, x - 6, foot - 7, 13, 1, '#8a5a30'); px(g, x - 6, foot - 4, 13, 1, '#d8b040'); px(g, x, foot - 5, 1, 2, '#f0d060');
    if (open) { px(g, x - 5, foot - 9, 11, 2, '#e8c040'); px(g, x - 3, foot - 10, 7, 1, '#f4d860'); px(g, x - 7, foot - 13, 2, 7, '#5a3a1e'); px(g, x + 1, foot - 11, 1, 1, '#ffffff'); }
    else { px(g, x - 6, foot - 9, 13, 2, '#7a4e28'); px(g, x - 6, foot - 9, 13, 1, '#9a6a3a'); }
    px(g, x - 7, foot - 1, 15, 1, INK);
  }
  /** A standard laid on the ground: its pole along the earth, the cloth fallen in its people's colour, the finial. */
  function laidStandard(g, fid, x, foot) {
    const m = II.mapHosts.sideOf(fid).map, cloth = 'rgb(' + m.join(',') + ')';
    px(g, x - 14, foot, 24, 1, '#5a3c22'); px(g, x - 14, foot + 1, 24, 1, 'rgba(0,0,0,0.25)');
    px(g, x - 12, foot - 3, 8, 3, cloth); px(g, x - 12, foot - 3, 8, 1, shade('#ffffff', 0.9)); px(g, x - 5, foot - 2, 1, 2, '#d8a840');
    px(g, x - 16, foot - 1, 2, 2, '#d8a840');
  }
  /** Pick from a weighted list. */
  const weighted = (R, list) => { let r = R() * list.reduce((a, u) => a + u.w, 0); for (const u of list) { r -= u.w; if (r < 0) return u; } return list[0]; };
  /** A soldier's cheer by his kind: weapons up (the attack frames), a bow lifted (the archers' ease and rest), a beast still. */
  const cheerFrame = (cls, beat) => (cls === 'elephant' ? 'stand' : cls === 'arc' || cls === 'bellybow' ? (beat ? 'ease' : 'rest') : (beat ? 'atk0' : 'atk1'));
  /** Parthia's war drum: the kettle drum at the drummer's waist, its hide, his sticks coming down on it by turns. */
  function drum(g, L, t) {
    const cx = L.x + L.face * 7, cy = L.y - 9, hit = Math.floor(t / 200) % 2;
    for (let dy = 0; dy <= 6; dy++) { const w = Math.round(6 - dy * 0.5); px(g, cx - w, cy + dy, w * 2 + 1, 1, dy < 2 ? '#c8963c' : '#a87a34'); }
    px(g, cx - 6, cy - 1, 13, 2, '#e8d8b8'); px(g, cx - 6, cy - 1, 13, 1, '#f4e8cc'); px(g, cx - 7, cy, 1, 3, INK); px(g, cx + 7, cy, 1, 3, INK);
    for (let i = -4; i <= 4; i += 4) px(g, cx + i, cy + 2, 1, 4, '#7a5424');
    const sx = cx - L.face * 2, sy = hit ? cy - 3 : cy - 9;                          // the stick, raised or down on the hide
    for (let i = 0; i < 6; i++) px(g, sx + L.face * (hit ? i * 0.4 : i * 0.2), sy - (hit ? 0 : 0) + i * (hit ? 0.2 : 1), 1, 1, '#5a3c22');
  }
  /** Egypt's fan: the ostrich plumes fanned on a long gilded pole, held up behind Pharaoh. hand: the bearer's fist. */
  function fan(g, hand, face) {
    const [hx, hy] = hand, tx = hx + face * 6, ty = hy - 24;
    for (let i = 0; i <= 24; i++) px(g, Math.round(hx + (tx - hx) * i / 24), Math.round(hy + (ty - hy) * i / 24), 1, 1, i % 4 ? '#c8963c' : '#e8c060');
    for (let a = -1.25; a <= 1.25; a += 0.25) {                                       // the plumes
      const ex = tx + Math.sin(a) * 9 * face, ey = ty - Math.cos(a) * 9;
      for (let j = 0; j <= 9; j++) px(g, Math.round(tx + (ex - tx) * j / 9), Math.round(ty + (ey - ty) * j / 9), 1, 1, j > 7 ? '#d8d0c0' : '#f6f2ea');
    }
    px(g, tx - 1, ty - 1, 3, 2, '#d8a830');
  }
  /** The war horn (carnyx), played as it was: upright, its mouthpiece at the player's lips, the bronze tube rising in
   *  his fist far over his head, the boar's head at its top facing his way, its jaw open, its crest up. (x, foot): the
   *  player's feet; face: his way. Drawn before him, so his hand closes over the tube. */
  function carnyx(g, x, foot, face) {
    const B = '#c8963c', BL = '#e8b858', BD = '#8a6424', at = (dx, y, w, h, c) => px(g, face > 0 ? x + dx : x - dx - w + 1, y, w, h, c);
    for (let y = foot - 50; y <= foot - 18; y++) { at(5, y, 1, 1, BL); at(6, y, 1, 1, B); at(4, y, 1, 1, INK); at(7, y, 1, 1, INK); }   // the tube
    at(3, foot - 19, 2, 2, B); at(3, foot - 17, 3, 1, INK);                                             // the mouthpiece, at his lips
    // the boar's head: the skull, the long snout, the jaw open with its tongue, the ear, the crest, the eye
    at(4, foot - 56, 7, 6, B); at(10, foot - 55, 4, 3, B); at(13, foot - 55, 1, 2, BD);
    at(10, foot - 52, 4, 1, '#a8402c'); at(10, foot - 51, 3, 1, B);
    at(5, foot - 59, 2, 3, B); at(7, foot - 58, 4, 2, BL); at(4, foot - 57, 1, 1, BL);
    at(8, foot - 55, 1, 1, INK); at(4, foot - 50, 3, 1, BD);
    at(12, foot - 53, 1, 2, '#f4ecd8'); at(12, foot - 54, 1, 1, '#f4ecd8');                            // its tusk
    at(3, foot - 57, 1, 7, INK); at(4, foot - 60, 3, 1, INK); at(11, foot - 56, 3, 1, INK); at(14, foot - 55, 1, 3, INK);
  }
  /** A sword in the hand at (hx, hy), its point toward angle a (0: ahead, −π/2: straight up), face the way he faces:
   *  the pommel behind the fist, the bronze crossguard, the blade three pixels wide (its lit edge, its middle, its shaded
   *  edge) stepping in to the point, a single pixel, white at the tip. → the point. */
  function sword(g, hand, a, face) {
    const dx = face * Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, [hx, hy] = hand;
    const at = (s, o) => [Math.round(hx + dx * s + nx * o), Math.round(hy + dy * s + ny * o)];
    const dot = (p, c) => px(g, p[0], p[1], 1, 1, c);
    dot(at(-2, 0), '#d8a840');                                                     // the pommel
    for (let o = -3; o <= 3; o++) dot(at(1, o), Math.abs(o) === 3 ? '#8a6424' : '#c8963c');   // the crossguard
    for (let s = 2; s <= 8; s++) {                                                  // the blade: its lit edge, its middle, its shaded edge
      dot(at(s, -2), INK); dot(at(s, 2), INK);
      dot(at(s, -1), '#fafcfa'); dot(at(s, 0), '#dce2e0'); dot(at(s, 1), '#949c9c');
    }
    for (let s = 9; s <= 10; s++) { dot(at(s, -1), INK); dot(at(s, 1), INK); dot(at(s, 0), s === 10 ? '#ffffff' : '#eef2f0'); }   // the point
    dot(at(9, -2), INK); dot(at(9, 2), INK);
    return at(10, 0);
  }

  // The leader's party on the platform, by people: the leader (lead) raises the sword; soldiers are the battle's own.
  function leaders(fid) {
    const T = PLAT.top + 1, X = PLAT.x, std = (x, face) => ({ soldier: true, cls: 'heavy', std: 'command', tier: 3, x, y: T, face });
    const P = {
      rome: [
        { spec: { kind: 'lictor', skin: '#c8946a', hair: '#2a1e16', cloth: '#a8302a', hold: 'fasces' }, x: X - 46, face: 1 },
        { lead: true, spec: { kind: 'toga', skin: '#c8946a', hair: '#a8a49c', cloth: '#ece4d0', border: '#7a3270' }, x: X - 14, face: 1 },
        { spec: { kind: 'lictor', skin: '#b88358', hair: '#3a2a1e', cloth: '#a8302a', hold: 'fasces' }, x: X + 16, face: -1 },
        std(X + 46, -1)],
      gaul: [
        { spec: { kind: 'druid', skin: '#e0b090', hair: '#e8e4dc', cloth: '#ece8dc', beard: '#e8e4dc', wreath: '#5a8a3c', hold: 'staff', arms: 'half' }, x: X - 34, face: 1 },
        { lead: true, spec: { kind: 'chief', skin: '#e0b090', hair: '#d8b868', cloth: '#a8402c', cloak: '#4a6a3a', checks: '#c89038', legs: '#6a5a40', long: true, torc: true }, x: X - 4, face: 1 },
        { carnyx: true, spec: { kind: 'man', skin: '#d8a888', hair: '#b08040', cloth: '#4a7a3a', legs: '#5a4a3a', long: true, arms: 'up' }, x: X + 34, face: -1 }],
      carthage: [   // a priest of Baal, shaven, in white linen; the suffete in purple, his cap; the standard
        { spec: { kind: 'elder', skin: '#b07a52', hair: '#b07a52', cloth: '#f0ebe0', arms: 'half' }, x: X - 40, face: 1 },
        { lead: true, spec: { kind: 'elder', skin: '#b07a52', hair: '#1e1612', cloth: '#7a3a6a', cloak: '#d6a445', beard: '#1e1612', hat: ['cap', '#e8e0d0'] }, x: X - 10, face: 1 },
        std(X + 22, -1), std(X + 48, -1)],
      egypt: [      // the fan-bearer; Pharaoh in the nemes, his broad collar, his kilt; a priest in his leopard skin; the standard
        { fan: true, spec: { kind: 'kilt', skin: '#a8704a', hair: '#141010', cloth: '#f0ebe0', arms: 'up' }, x: X - 40, face: 1 },
        { lead: true, spec: { kind: 'kilt', skin: '#a8704a', hair: '#141010', cloth: '#f6f2e8', collar: ['#3a6aa4', '#d6a445'], hat: ['nemes', '#3a6aa4', '#d6a445'] }, x: X - 12, face: 1 },
        { spec: { kind: 'elder', skin: '#a8704a', hair: '#a8704a', cloth: '#f0ebe0', cloak: '#c8963c', arms: 'half' }, x: X + 20, face: -1 },
        std(X + 46, -1)],
      macedon: [    // a Companion in his kausia; the king, his diadem and purple cloak; the standard; a hypaspist
        { spec: { kind: 'man', skin: '#c8946a', hair: '#4a3424', cloth: '#e8e0d0', cloak: '#a8402c', hat: ['kausia', '#5a4a3a'] }, x: X - 40, face: 1 },
        { lead: true, spec: { kind: 'man', skin: '#d4a07a', hair: '#6a4a2a', cloth: '#e8e0d0', cloak: '#7a3270', hat: ['diadem', '#f4f0e4'] }, x: X - 10, face: 1 },
        std(X + 22, -1), std(X + 48, -1)],
      parthia: [    // a magus, veiled; the King of Kings in his tiara; the war drummer; the standard
        { spec: { kind: 'elder', skin: '#b88358', hair: '#ece8dc', cloth: '#ece8dc', hat: ['hood', '#ece8dc'], hold: 'staff', arms: 'half' }, x: X - 42, face: 1 },
        { lead: true, spec: { kind: 'man', skin: '#b88358', hair: '#1e1612', cloth: '#7a2a5a', cloak: '#a8302a', legs: '#3a2a5a', beard: '#1e1612', hat: ['tiara', '#d8c8a0', '#e0b040'] }, x: X - 12, face: 1 },
        { drum: true, spec: { kind: 'man', skin: '#b88358', hair: '#1e1612', cloth: '#a8302a', legs: '#5a4a3a', beard: '#1e1612', hat: ['phrygian', '#e8dcc0'] }, x: X + 22, face: -1 },
        std(X + 50, -1)],
      pontic: [     // a Persian lord, his cap; the king, his diadem; the standard; a Greek of the cities
        { spec: { kind: 'man', skin: '#c8946a', hair: '#2a1e16', cloth: '#3a4a7a', legs: '#3a3a5a', beard: '#2a1e16', hat: ['phrygian', '#e8dcc0'] }, x: X - 40, face: 1 },
        { lead: true, spec: { kind: 'man', skin: '#c8946a', hair: '#3a2a1e', cloth: '#e8e0d0', cloak: '#3a4a7a', hat: ['diadem', '#f4f0e4'] }, x: X - 10, face: 1 },
        std(X + 22, -1),
        { spec: { kind: 'elder', skin: '#c8946a', hair: '#a8a49c', cloth: '#e8e0d0', beard: '#a8a49c' }, x: X + 48, face: -1 }],
    };
    const Q = {   // the free peoples' leaders, by culture: a chief, a king, a magistrate, with one of theirs and their standard
      germanic: [{ spec: { kind: 'woman', skin: '#e4b89a', hair: '#e8d090', cloth: '#ece8dc', long: true, hold: 'staff', arms: 'half' }, x: X - 34, face: 1 },
        { lead: true, spec: { kind: 'man', skin: '#e4b89a', hair: '#d8b868', cloth: '#5a6a7a', cloak: '#6a4a2a', legs: '#3a3a3a', long: true, beard: '#d8b868' }, x: X - 4, face: 1 }, std(X + 30, -1)],
      iberian: [std(X - 34, 1),
        { lead: true, spec: { kind: 'man', skin: '#c08a60', hair: '#1e1612', cloth: '#ece4d4', cloak: '#2a2420', beard: '#1e1612' }, x: X - 4, face: 1 }, std(X + 30, -1)],
      illyrian: [{ spec: { kind: 'elder', skin: '#c8946a', hair: '#a8a49c', cloth: '#e8dcc0', beard: '#a8a49c' }, x: X - 34, face: 1 },
        { lead: true, spec: { kind: 'man', skin: '#c8946a', hair: '#2a1e16', cloth: '#a8402c', cloak: '#6a3a5a', beard: '#2a1e16', hat: ['cap', '#8a5a3a'] }, x: X - 4, face: 1 }, std(X + 30, -1)],
      dacian: [{ spec: { kind: 'elder', skin: '#d0a080', hair: '#b0aca4', cloth: '#ece8dc', beard: '#b0aca4', hat: ['phrygian', '#ece8dc'] }, x: X - 34, face: 1 },
        { lead: true, spec: { kind: 'man', skin: '#d0a080', hair: '#3a2a1e', cloth: '#8a7a5a', cloak: '#7a3a2a', legs: '#4a3a2a', beard: '#3a2a1e', hat: ['phrygian', '#c8b890'] }, x: X - 4, face: 1 }, std(X + 30, -1)],
      numidian: [{ spec: { kind: 'man', skin: '#8a5a3a', hair: '#141010', cloth: '#e8dcc0', cloak: '#7a5a3a' }, x: X - 34, face: 1 },
        { lead: true, spec: { kind: 'man', skin: '#8a5a3a', hair: '#141010', cloth: '#e8dcc0', cloak: '#7a3270', beard: '#141010', hat: ['diadem', '#f4f0e4'] }, x: X - 4, face: 1 }, std(X + 30, -1)],
      polis: [{ spec: { kind: 'man', skin: '#c8946a', hair: '#3a2a1e', cloth: '#e8e0d0', cloak: '#5c8ba4' }, x: X - 34, face: 1 },
        { lead: true, spec: { kind: 'elder', skin: '#c8946a', hair: '#a8a49c', cloth: '#e8e0d0', cloak: '#3a4a7a', beard: '#a8a49c' }, x: X - 4, face: 1 }, std(X + 30, -1)],
      eastern: [{ spec: { kind: 'man', skin: '#b88358', hair: '#1e1612', cloth: '#3a4a8a', legs: '#5a4a3a', beard: '#1e1612', hat: ['phrygian', '#e8dcc0'] }, x: X - 34, face: 1 },
        { lead: true, spec: { kind: 'man', skin: '#b88358', hair: '#1e1612', cloth: '#7a3a6a', cloak: '#c89038', legs: '#3a2a5a', beard: '#1e1612', hat: ['cap', '#e8dcc0'] }, x: X - 4, face: 1 }, std(X + 30, -1)],
      italic: [{ spec: { kind: 'man', skin: '#c8946a', hair: '#2a1e16', cloth: '#a8683f' }, x: X - 34, face: 1 },
        { lead: true, spec: { kind: 'man', skin: '#c8946a', hair: '#3a2a1e', cloth: '#e4d8bc', cloak: '#a8402c', beard: '#3a2a1e' }, x: X - 4, face: 1 }, std(X + 30, -1)],
    };
    const S = SET(fid);
    return (P[fid] || Q[S.party] || P[S.like] || P.rome).map(l => Object.assign({ y: T }, l));
  }

  // ── a frame at t ──────────────────────────────────────────────────────────────────────────────────────────────
  function build(fid, kind, other) {
    const look = SIEGE_TOWN_LOOKS[II.siegeScene.townOf(fid)], seat = factionCapitalRegion(fid);
    const ground = seat ? II.terrain.themeOf(II.terrain.of(seat).cover) : 'med';
    const opts = { width: SW, height: SH, terrainType: ground === 'med' ? 'plain' : ground, sceneTerrain: ground, season: 'Summer', light: 'dusk',
      seed: 7, horizonY: HZ, fieldTop: HZ + 16, fieldBottom: SH - 10 };
    return { fid, kind: kind || 'war', other: other || null, look, opts, crowd: cast(fid, kind), lead: leaders(fid), bg: null,
      them: other ? leaders(other).find(l => l.lead) : null };
  }
  /** A people's square as a set alone (sky, skyline, floor, its edge and centre; no platform, emblem or braziers), for
   *  the scenes that pass through it (the triumph): { bg, centreH, opts, look }. o.light: the hour. */
  async function backdrop(fid, o) {
    const S = build(fid, 'war');
    if (o && o.light) S.opts.light = o.light;
    II.scene.prebake(S.opts);
    await frame();                           // a frame for the card to paint; the backdrop is drawn below, at once
    const bg = canvas(SW, SH), g = bg.getContext('2d');
    g.imageSmoothingEnabled = false;
    II.scene.drawBackdrop(g, S.opts);
    skyline(g, fid, S.look, rng(5));
    floor(g, fid);
    const centreH = edge(g, fid, S.look);
    return { bg, centreH, opts: S.opts, look: S.look };
  }
  async function bake(S) {
    II.scene.prebake(S.opts);
    await frame();                           // a frame for the card to paint; the backdrop is drawn below, at once
    const bg = canvas(SW, SH), g = bg.getContext('2d');
    g.imageSmoothingEnabled = false;
    II.scene.drawBackdrop(g, S.opts);
    skyline(g, S.fid, S.look, rng(5));
    floor(g, S.fid);
    S.centreH = edge(g, S.fid, S.look);
    emblem(g, S.fid);
    platform(g, S.fid);
    braziers(g);
    S.bg = bg;
    S.cv = canvas(SW, SH);
  }
  function draw(S, t) {
    const g = S.cv.getContext('2d'), fid = S.fid;
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'source-over';
    g.drawImage(S.bg, 0, 0);
    const armUp = t >= TL.raise, lights = [], blades = [];
    // the leader's group
    if (S.kind === 'rebellion') rising(g, S, t, lights);
    if (S.kind === 'annexed') taking(g, S, t, lights);
    S.lead.forEach(L => {
      if (S.kind === 'rebellion' || S.kind === 'annexed') return;
      if (L.soldier) { soldier(g, fid, L.cls, L.x, L.y, { face: L.face, std: L.std, tier: L.tier }); return; }
      const talk = Math.floor(t / 420) % 3 === 2 ? 'half' : 'forward', armed = L.lead && t >= TL.cut1 && S.kind === 'war';
      const u = ease((t - TL.raise) / (TL.raised - TL.raise));
      const arms = L.drum ? (Math.floor(t / 200) % 2 ? 'up' : 'half') : !L.lead ? L.spec.arms : S.kind === 'vassal' ? (t >= TL.raised ? 'forward' : 'down') : !armed ? talk : u < 0.25 ? 'down' : u < 0.55 ? 'forward' : u < 0.8 ? 'half' : 'up';
      const p = person(Object.assign({}, L.spec, L.lead ? { arms, hold: null } : L.drum ? { arms } : {}));
      if (L.carnyx) carnyx(g, L.x, L.y, L.face);
      drawPerson(g, p, L.x, L.y, L.face, 0);
      if (L.drum) drum(g, L, t);
      if (L.fan) fan(g, handAt(p, L.x, L.y, L.face, 0), L.face);
      if (armed) blades.push({ hand: handAt(p, L.x, L.y, L.face, 0), a: lerp(1.75, -Math.PI / 2, u), face: L.face });
    });
    if (S.kind === 'vassal') {
      const o = S.other, kneel = t >= TL.raise, laid = t >= TL.raised, talk = Math.floor(t / 420) % 3 === 2 ? 'half' : 'forward';
      tribute(g, DEL.chest, DEL.foot + 1, kneel);
      if (laid) kneeling(g, o, DEL.std, DEL.foot, -1);                              // he lays the standard down and kneels with his lord
      else soldier(g, o, 'heavy', DEL.std, DEL.foot, { face: -1, std: 'command', tier: 3 });
      if (laid) laidStandard(g, o, DEL.std - 4, DEL.foot + 2);
      drawPerson(g, person(Object.assign({}, S.them.spec, { arms: kneel ? 'forward' : t < TL.cut1 ? talk : 'down', hold: null, kneel })), DEL.lead - (kneel ? 4 : 0), DEL.foot, -1, 0);
    }
    // the crowd, far rows first; each starts cheering as the wave reaches it, from the middle out
    S.crowd.slice().sort((a, b) => (a.sy || a.y) - (b.sy || b.y)).forEach(f => {
      const on = S.kind !== 'annexed' && t >= TL.cut2 + Math.abs(f.x - PLAT.x) * TL.waveMs + f.phase * 120 && !f.quiet;
      const hop = (t / 1000) * 2.1 + f.phase, beat = Math.floor(hop * 2) % 2;
      const up = on ? Math.round(3 * Math.max(0, Math.sin(hop * Math.PI * 2))) : (f.quiet || S.kind === 'annexed' ? 0 : (Math.floor(t / 900 + f.phase * 3) % 5 === 0 ? 1 : 0));
      if (f.soldier) { soldier(g, fid, f.cls, f.x, f.y, { face: f.face, tier: f.tier, look: f.look, frame: on ? cheerFrame(f.cls, beat) : 'stand', up: f.beast ? 0 : up, std: f.std }); return; }
      const arms = f.spec.hold === 'torch' ? 'up' : on ? (beat ? 'up' : (f.spec.kind === 'child' ? 'up' : 'both')) : (f.rider ? 'up' : 'down');
      const p = person(Object.assign({}, f.spec, { arms }));
      drawPerson(g, p, f.x, f.y, f.face, up);
      if (f.torch) lights.push(handAt(p, f.x, f.y, f.face, up));
    });
    blades.forEach(b => { const tip = sword(g, b.hand, b.a, b.face); if (t >= TL.raised && t < TL.raised + 420) lights.push([tip[0], tip[1], 'glint']); });
    // the hour's light over it all, then what gives its own light
    const wl = II.scene.weatherLook('clear', 'none');
    II.scene.drawAtmosphere(g, { width: SW, height: SH, horizonY: HZ, sky: wl.sky, light: 'dusk', ambient: wl.ambient });
    g.globalCompositeOperation = 'lighter';
    const fires = BRAZIERS.concat(SET(fid).emblem === 'firealtar' ? [[ALTAR[0], ALTAR[1] + 16]] : []);
    fires.forEach(([x, foot]) => glow(g, x, foot - 18, 30, 0.34));
    lights.forEach(([x, y, k]) => glow(g, x, y - 2, k === 'fire' ? 18 : k ? 10 : 14, k === 'fire' ? 0.42 : k ? 0.5 : 0.28));
    g.globalCompositeOperation = 'source-over';
    fires.forEach(([x, foot]) => flames(g, x, foot - 16, t + x, true));
    lights.forEach(([x, y, k]) => { if (!k || k === 'fire') { flames(g, x, y, t + x * 7, k === 'fire'); return; }
      const a = 1 - (t - TL.raised) / 420; g.globalAlpha = Math.max(0, a); px(g, x, y - 3, 1, 7, '#fffbe8'); px(g, x - 3, y, 7, 1, '#fffbe8'); px(g, x - 1, y - 1, 3, 3, '#ffffff'); g.globalAlpha = 1; });
    return S.cv;
  }
  /** The camera at t for a canvas cw × ch (device px): the shot, its zoom k (device px per art px) and the window's
   *  top-left in whole device px. */
  const shotAt = t => (t < TL.cut1 ? 1 : t < TL.cut2 ? 2 : 3);
  function camera(S, t, cw, ch) {
    const shot = shotAt(t);
    const floorK = Math.max(cw / SW, ch / SH), L = S.lead.find(l => l.lead);
    // the speech: a slow widening from close in, centred (nearest-neighbour at four to six times: every edge stays sharp);
    // the weapon and the crowd: one whole-number zoom each
    const k = shot === 1 ? Math.max(floorK, lerp(cw / (S.kind === 'rebellion' || S.kind === 'annexed' ? 200 : SHOT_W[1][0]), cw / (S.kind === 'rebellion' || S.kind === 'annexed' ? 280 : SHOT_W[1][1]), ease(t / TL.cut1)))
      : shot === 2 ? Math.max(floorK, lerp(cw / (S.kind === 'vassal' ? 175 : S.kind === 'rebellion' || S.kind === 'annexed' ? 190 : SHOT_W[2][0]), cw / (S.kind === 'vassal' ? 130 : S.kind === 'rebellion' || S.kind === 'annexed' ? 150 : SHOT_W[2][1]), ease((t - TL.pushFrom) / (TL.pushTo - TL.pushFrom))))
      : Math.max(Math.ceil(floorK), Math.round(cw / SHOT_W[shot]));
    const vw = cw / k, vh = ch / k;
    let x, y;
    const bTop = S.centreH ? FLOOR_Y + 4 - S.centreH * 0.62 : PLAT.top - 60;
    if ((S.kind === 'rebellion' || S.kind === 'annexed') && shot === 1) { x = PLAT.x - vw / 2; y = (bTop + PLAT.top) / 2 + 4 - vh / 2; }
    else if ((S.kind === 'rebellion' || S.kind === 'annexed') && shot === 2) {     // in on the banner: down with it as it falls, up with it as it is raised
      const u = ease((t - TL.pushFrom) / (TL.pushTo - TL.pushFrom)), mid = (bTop + PLAT.top) / 2;
      x = PLAT.x - vw / 2; y = lerp(mid, S.kind === 'annexed' ? bTop + 26 : mid + 8, u) - vh / 2; }
    else if (S.kind === 'vassal' && shot === 1) { const cx = (L.x + DEL.lead) / 2 + 6, cy = PLAT.top + 10; x = cx - vw / 2; y = cy - vh / 2; }
    else if (S.kind === 'vassal' && shot === 2) {                                   // in on the two of them: the kneeling man and the one who accepts him
      const u = ease((t - TL.pushFrom) / (TL.pushTo - TL.pushFrom)), mid = (L.x + DEL.lead) / 2 + 6;
      x = lerp(mid, mid + 2, u) - vw / 2; y = lerp(PLAT.top + 12, DEL.foot - 20, u) - vh / 2; }
    else if (shot === 1) { const cx = PLAT.x + (L.x - PLAT.x) * 0.5, cy = PLAT.top - 12; x = cx - vw / 2; y = cy - vh / 2; }
    else if (shot === 2) { const u = ease((t - TL.pushFrom) / (TL.pushTo - TL.pushFrom)), up = handAt(person(Object.assign({}, L.spec, { arms: 'up', hold: null })), L.x, L.y, L.face, 0);
      const cx = lerp(L.x, up[0] - L.face * 2, u), cy = lerp(L.y - 16, up[1] - 2, u); x = cx - vw / 2; y = cy - vh / 2; }
    else { const u = ease((t - TL.cut2) / (TL.end - TL.cut2)); x = PLAT.x - vw / 2; y = lerp(SH - vh - 40, SH - vh, u); }
    x = Math.max(0, Math.min(SW - vw, x)); y = Math.max(0, Math.min(SH - vh, y));
    return { shot, k, x: Math.round(x * k), y: Math.round(y * k) };
  }

  II.cutsceneKit = Object.assign(II.cutsceneKit || {}, { SW, SH, HZ, canvas, px, rng, pick, shade, lerp, ease, frame, person, drawPerson, headwear, handAt,
    soldier, sword, carnyx, drum, fan, flames, glow, piece, put, PEOPLES, FOLK, FOES, leaders, unitsOf, weighted, cheerFrame, INK, SET, folkOf,
    nameIn, isMany, ADJ, backdrop, FLOOR_Y, PLAT, platform, emblem, braziers, BRAZIERS,
    square: { SW, SH, TL, build, bake, draw, camera, VASSAL, REBEL } });
})();
