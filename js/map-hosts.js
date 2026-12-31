// ─────────────────────────────────────────────────────────────────────────────
// map-hosts.js — armies, fleets and generals on the art grid (campaign map v2 Phase 4).
// II.mapHosts.
//
// A host is a few soldiers in its side's battle look beside its standard: the helmet / crest,
// shield, weapon and body read off the side's UNIT_DRAW_KITS heavy kit (its part names), the
// colours off its battle palette (UnitSprites.mergeFaction), the standard by identity then
// culture (HOST_STANDARDS, data-game.js), its cloth in the side's map colour, grown to carry its general's
// device with his ribbons either side (II.standards.mapMark; docs/features/general-emblems.md). One to four
// soldiers by size band (Small force → Great army). Hired troops stand in the front rank in
// their band's own kit (MERC_POOL look), as many as their share of the army (two at most).
// A fleet is one to three galleys in its hull family (NAVAL_CULTURES); marines show as
// helmets along the rail; a blockaded port shows a picket of the navy's small boats
// (picketBoat, drawn by map-towns.js). A general without a host is a mounted officer; an
// admiral without a fleet the same officer on foot, his hand on a gold anchor.
// States: acted — the standard furled / the sails brailed up, the colours dimmed; selected —
// a 2-px yellow outline; hovered — a 1-px pale outline. Badge: a gold chevron for a skill to pick. Each
// army is its own host: several of one side at a place stand abreast (placeAbreast); a fleet flies its
// admiral's standard over the flagship, a waiting general or admiral has his planted at his back. No labels: the army bar tells
// the rest. Colours come from the owner key — each faction's own row.
//
// Placement (on a state change, never per frame): a host stands right beside its town, on
// its ground row (a few rows up or down), west or east toward the region's middle; mostly
// land on its own region, else over the border (touching its town it still reads as there),
// else the nearest free land, else partly over the shore. Fleets near their zone's middle,
// on water. An admiral on the land beside his harbour (map-harbours.js), off the name chips. Nothing overlaps a town, a town's marks (sieges …) or another host. The town's
// name stays under the town. Sprites are cached canvases drawn with II.mapTerrain.blit;
// each is its frame-0 pose. The living map (Phase 6, map-fx-idle.js) ripples the standards and
// pulses the selected ring over them, and draws the fleets itself (they ride the swell).
// Loads before map.js with the other split map files; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, N = W * H;

  const _rgb = new Map();
  function rgb(raw) {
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
  const shade = (c, k) => c.map(v => Math.max(0, Math.min(255, Math.round(v * k))));
  const INK = [38, 24, 14], POLE = [74, 50, 28], GOLD = [240, 196, 72], GOLD_D = [176, 128, 40];
  const METAL = [214, 214, 206], METAL_D = [140, 140, 134], WOOD = [120, 82, 44], CREAM = [244, 234, 208];
  const SEL = [255, 238, 68], HOV = [240, 232, 200];

  // ── grids: a small canvas of colours (null = empty), parts outlined in ink ──
  function grid(w, h) { return { w, h, d: new Array(w * h).fill(null) }; }
  function put(g, x, y, c) { if (x >= 0 && y >= 0 && x < g.w && y < g.h && c) g.d[y * g.w + x] = c; }
  function get(g, x, y) { return (x >= 0 && y >= 0 && x < g.w && y < g.h) ? g.d[y * g.w + x] : null; }
  // rows of chars at (x, y) = top-left; '.' empty, a letter a colour from cols
  function rows(g, R, x, y, cols) {
    R.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const ch = r[i]; if (ch !== '.' && cols[ch]) put(g, x + i, y + j, cols[ch]); } });
  }
  // a part drawn by fn(t) gets its own ink outline, so the one in front stays apart
  function stamp(g, fn) {
    const t = grid(g.w, g.h);
    fn(t);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (get(t, x, y)) continue;
      if (get(t, x - 1, y) || get(t, x + 1, y) || get(t, x, y - 1) || get(t, x, y + 1)) put(g, x, y, INK);
    }
    for (let i = 0; i < t.d.length; i++) if (t.d[i]) g.d[i] = t.d[i];
  }

  // ── the figure a kit makes: its part names → a head, crest, shield, weapon, body ──
  const HEAD_OF = {
    helm_attic: 'attic', helm_phrygian: 'phrygian',
    helm_phrygian_high: 'phrygian', helm_spangen: 'spangen', helm_corinthian: 'corinthian', helm_montefortino: 'montefortino', helm_montefortino_bronze: 'montefortino',
    helm_crest_hair: 'crestHair', hair_suebian: 'suebian', hair_braided: 'braided', hair_limed: 'limed', helm_illyrian: 'illyrian',
    cap_pileus: 'pileus', headcloth: 'headcloth', cap_tiara: 'tiara', tiara_points: 'tiara', helm_cap: 'cap',
    cap_leather: 'cap', cap_sinew: 'cap', helm_band: 'cap', cap_illyrian: 'cap', helm_boeotian: 'cap', helm_iron: 'montefortino', helm_conical: 'spangen',
    helm_finial: 'spangen', cap_pilos: 'spangen', cap_phrygian: 'pileus', helm_plume: 'cap', headband: 'headband', hat_petasos: 'petasos',
    hood: 'hood', cloak_hooded: 'hood', wig: 'braided', wig_short: 'braided', hair_long: 'braided', hair_curly: 'braided', hair_knot: 'suebian',
    hood_pointed: 'hoodPoint', helm_hide: 'hide', hair_bound: 'braided',
  };
  const CREST_OF = { crest_plume: 'plume', crest_plume_high: 'plume', crest_hoplite: 'hoplite', plumes_feather: 'feathers', plumes_hastati: 'feathers', horns_goat: 'horns',
    helm_plume: 'plume', crest_ridge: 'transverse' };
  const SHIELD_OF = {
    shield_round: 'round', shield_long: 'long', shield_slung: 'small',
    shield_round_small: 'small', shield_bronze: 'roundRim', shield_silver: 'roundRim', shield_aspis: 'aspis', shield_oval_spine: 'oval',
    shield_board: 'board', shield_hide_round: 'small', shield_plank: 'board', shield_spara: 'spara',
    shield_parma: 'small', shield_buckler: 'small', shield_buckler_wood: 'small', shield_caetra: 'small', shield_pelta: 'pelta', shield_narrow: 'long',
    shield_hide: 'oval', shield_cav_oval: 'oval', shield_cav_round: 'small', shield_oblong: 'long', shield_full: 'long',
  };
  const WEAPON_OF = {
    sword_gladius: 'sword', spear_short: 'spear', sword_long: 'sword', pike_sarissa: 'pike', pike_sarissa_long: 'pike',
    spear_lance: 'spear', spear_hoplite: 'spear', spear_framea: 'spear', sword_falcata: 'sword', sword_sica: 'sword', falx: 'falx', axe: 'axe',
    javelin: 'spear', javelins_pair: 'spear', javelin_iron: 'spear', javelins_cav: 'spear', spear_light: 'spear', spear_plain: 'spear', spear_heavy: 'spear',
    spear_low: 'spear', spear_raised: 'spear', lance_long: 'spear', lance_xyston: 'spear', blade_curved: 'sword', blade_bronze: 'sword', rhomphaia: 'falx',
    club: 'axe', bow_horse: 'bow', axe_sagaris: 'axe',
  };
  const BODY_OF = { armour_scale: 'armour', armour_bronze: 'armour', armour_muscle: 'armour', mail_rings: 'armour', armour_discs: 'armour',
    torso_bare: 'bare', robe_long: 'robe', tunic_long: 'robe', tunic_white: 'white', cloak_fur: 'fur', armour_mail: 'armour', armour_linen: 'armour', armour_scale_cav: 'armour' };

  // parts: a kit's part list; cls 'arc' carries a bow and no shield
  function lookOf(parts, cls) {
    const L = { head: 'cap', crest: null, shield: null, weapon: 'spear', body: 'tunic', beard: false, torc: false };
    for (const p of parts || []) {
      if (HEAD_OF[p]) L.head = HEAD_OF[p];
      if (CREST_OF[p]) L.crest = CREST_OF[p];
      if (SHIELD_OF[p]) L.shield = SHIELD_OF[p];
      if (WEAPON_OF[p]) L.weapon = WEAPON_OF[p];
      if (BODY_OF[p]) L.body = BODY_OF[p];
      if (p === 'beard' || p === 'moustache') L.beard = true;
      if (p === 'torc') L.torc = true;
    }
    if (cls === 'arc') { L.weapon = 'bow'; L.shield = null; }
    return L;
  }

  // The colours a figure wears, from a battle palette (CSS colours) and the map colour.
  function coloursOf(pal, mapRGB) {
    const t = rgb(pal.tunic), s = rgb(pal.shield), h = rgb(pal.helm), a = rgb(pal.accent);
    return {
      t, T: shade(t, 0.72), s, S: shade(s, 0.68), a, h, H: shade(h, 0.7), c: rgb(pal.crestColor || pal.accent),
      A: rgb(pal.armor), k: rgb(pal.skin), K: shade(rgb(pal.skin), 0.78), b: rgb(pal.hair || '#3a2010'),
      l: shade(t, 0.55), f: [58, 36, 20], m: METAL, M: METAL_D, w: WOOD, y: GOLD, Y: GOLD_D, x: CREAM,
      v: mapRGB, V: shade(mapRGB, 0.7), u: GOLD, p: POLE,
    };
  }
  const dimCols = cols => { const o = {}; for (const k in cols) { const c = cols[k], g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; o[k] = c.map(v => Math.round((v * 0.6 + g * 0.4) * 0.74)); } return o; };

  // Heads, 5 wide (figure cols 1–5), the bottom row the face row; the figure faces right.
  const HEADS = {
    attic:        ['.hhh.', 'hhkk.'],
    phrygian:     ['.hhh.', '.hhhh', '.hkk.'],
    spangen:      ['..h..', '.hhh.', '.hkk.'],
    corinthian:   ['.hhh.', '.hhk.'],
    montefortino: ['..h..', '.hhh.', '.hkk.'],
    crestHair:    ['.hhh.', '.hkk.'],
    suebian:      ['bbb..', 'bbbb.', '.bkk.'],
    braided:      ['.bbb.', 'bbkk.', 'b....'],
    limed:        ['y.y..', '.yyy.', 'yykk.'],
    illyrian:     ['.hhh.', '.hkk.'],
    pileus:       ['..hh.', '.hhh.', '.hkk.'],
    headcloth:    ['.xxx.', 'xxkk.', 'x....'],
    tiara:        ['.h.h.', '.hhh.', '.hkk.'],
    cap:          ['.hhh.', '.hkk.'],
    headband:     ['.bbb.', 'aaaa.', '.bkk.'],
    petasos:      ['.hhh.', 'hhhhh', '.bkk.'],
    hood:         ['.TTT.', 'TTkk.', 'T....'],
    // the steppe's pointed hood, its tip falling back, the flap down the nape; the Caucasus' hide
    // cap, mottled, the beast's tail behind
    hoodPoint:    ['.h...', '.hh..', '.hhh.', 'hhkk.'],
    hide:         ['.hHh.', 'Hhkk.', 'H....'],
  };
  const CRESTS = {   // rows over the head's top row, same 5 cols
    transverse: ['.ccc.'],
    plume:      ['c....', '.c...'],
    hoplite:    ['cccc.', '....c'],
    feathers:   ['c...c'],
    horns:      ['h...h'],
  };
  const HEAD_EXTRA = { crestHair: ['.cc..'], illyrian: ['cc...'] };
  // Shields, drawn in front of the body, top at the shoulder row.
  const SHIELDS = {
    round:    ['.ss.', 'sass', 'ssSS', '.SS.'],
    roundRim: ['.aa.', 'asSa', 'aSSa', '.aa.'],
    aspis:    ['.aaa.', 'asssa', 'asasa', 'aSSSa', '.aaa.'],
    long:     ['.s.', 'sss', 'sas', 'sas', 'sSS', '.S.'],
    oval:     ['.s.', 'sas', 'sas', 'sSS', '.S.'],
    small:    ['.s.', 'sas', '.S.'],
    pelta:    ['s.s', 'sas', '.S.'],
    board:    ['sss', 'sss', 'sSS', 'SSS'],
    spara:    ['sSs', 'SsS', 'sSs', 'SsS'],
  };
  const SHIELD_X = { round: 3, roundRim: 3, aspis: 3, long: 4, oval: 4, small: 4, pelta: 4, board: 4, spara: 4 };

  // One standing soldier, feet on row b, its 7-col box from col x: the weapon in the rear
  // hand at col 1, head cols 1–5, body cols 2–4, legs cols 2 and 4, the shield in front.
  // step (a march, the living map): mid-stride — the body a row up, the legs together under it.
  function figure(g, L, C, x, b, step) {
    const b0 = b;
    if (step) b -= 1;
    stamp(g, t => {
      const wx = x + 1;                                      // the weapon first, behind the body
      if (L.weapon === 'spear') { for (let y = b - 11; y <= b - 2; y++) put(t, wx, y, C.w); put(t, wx, b - 12, C.m); }
      else if (L.weapon === 'pike') { for (let y = b - 15; y <= b - 2; y++) put(t, wx, y, C.w); put(t, wx, b - 16, C.m); put(t, wx, b - 17, C.m); }
      else if (L.weapon === 'falx') { for (let y = b - 9; y <= b - 3; y++) put(t, wx, y, C.w); put(t, wx, b - 10, C.m); put(t, wx + 1, b - 11, C.m); put(t, wx + 2, b - 11, C.M); }
      else if (L.weapon === 'axe') { for (let y = b - 8; y <= b - 3; y++) put(t, wx, y, C.w); put(t, wx - 1, b - 8, C.m); put(t, wx - 1, b - 7, C.M); }
      else if (L.weapon !== 'bow' && L.weapon !== 'sling') { put(t, wx, b - 5, C.m); put(t, wx, b - 6, C.m); put(t, wx, b - 7, C.M); }   // a sword held up
      const torso = L.body === 'armour' ? ['A', 'A'] : L.body === 'bare' ? ['k', 'K'] : L.body === 'white' ? ['x', 'x'] : L.body === 'fur' ? ['b', 'b'] : ['t', 'T'];
      for (let y = b - 5; y <= b - 3; y++) for (let k = 0; k < 3; k++) put(t, x + 2 + k, y, C[k === 2 ? torso[1] : torso[0]]);
      if (L.body === 'armour') { put(t, x + 2, b - 3, C.t); put(t, x + 3, b - 3, C.t); put(t, x + 4, b - 3, C.T); }
      for (let k = 0; k < 3; k++) put(t, x + 2 + k, b - 2, k === 2 ? C.T : C.t);
      if (L.torc) put(t, x + 3, b - 5, C.y);
      if (L.beard) put(t, x + 4, b - 5, C.b);
      if (step && L.body === 'robe') { for (let k = 0; k < 3; k++) put(t, x + 2 + k, b - 1, k === 2 ? C.T : C.t); put(t, x + 3, b0 - 1, C.k); put(t, x + 3, b0, C.f); }
      else if (step) { const leg = L.body === 'bare' ? C.l : C.k; put(t, x + 3, b0 - 2, leg); put(t, x + 3, b0 - 1, leg); put(t, x + 3, b0, C.f); }
      else if (L.body === 'robe') { for (let k = 0; k < 3; k++) put(t, x + 2 + k, b - 1, k === 2 ? C.T : C.t); put(t, x + 2, b, C.f); put(t, x + 4, b, C.f); }
      else { const leg = L.body === 'bare' ? C.l : C.k; put(t, x + 2, b - 1, leg); put(t, x + 4, b - 1, leg); put(t, x + 2, b, C.f); put(t, x + 4, b, C.f); }
      if (L.weapon === 'bow') {                              // a bow held out in front, the string drawn
        [[5, 8], [6, 7], [6, 6], [6, 5], [5, 4]].forEach(([i, j]) => put(t, x + i, b - j, C.w));
        for (let j = 5; j <= 7; j++) put(t, x + 5, b - j, C.x);
        put(t, x + 5, b - 6, C.k);
      } else if (L.weapon === 'sling') {                     // a sling whirled overhead, the stone in its pouch
        put(t, x + 5, b - 6, C.k); put(t, x + 5, b - 7, C.k);
        [[5, 8], [6, 9], [6, 10]].forEach(([i, j]) => put(t, x + i, b - j, C.x));
        put(t, x + 7, b - 11, [150, 146, 138]); put(t, x + 6, b - 11, C.x);
      } else put(t, x + 1, b - 4, C.k);                      // the hand on the spear
      const Hd = HEADS[L.head] || HEADS.cap, top = b - 5 - Hd.length;
      rows(t, Hd, x + 1, top, C);
      const cr = (L.crest && CRESTS[L.crest]) || HEAD_EXTRA[L.head];
      if (cr) rows(t, cr, x + 1, top - cr.length, C);
    });
    if (L.shield) stamp(g, t => rows(t, SHIELDS[L.shield], x + SHIELD_X[L.shield], b - 5, C));
  }

  // ── standards: the emblem over a cloth in the side's map colour ────────────
  // p the pole (its column is the pole's), v / V the cloth, f its fringe, u a sign on the
  // cloth. Furled: the cloth comes off and is wrapped round the pole, tied in gold.
  const STANDARDS = {
    aquila:   { rows: ['y...y', 'yy.yy', '.yYy.', '..y..', 'ppppp', 'vvvvv', 'vVyVv', 'vvvvv', 'f.f.f'], pole: 2 },   // the eagle over a vexillum
    tanit:    { rows: ['..y..', '.y.y.', '..y..', 'yyyyy', '.yYy.', 'yyyyy', '..p..', 'vvvvv', 'vvvvv', 'VVVVV'], pole: 2 },  // the sign of Tanit
    boar:     { rows: ['..Y.Y.', '.yyyyY', 'yyyyyy', '.y..y.', '..p...', '..vvv.', '..vvV.', '..v.V.'], pole: 2 },
    fan:      { rows: ['.xbx.', 'xbybx', '.yyy.', '..y..', '..p..', '.vvv.', '.vVv.', '.vVv.'], pole: 2 },
    sun:      { rows: ['m....', 'pvvvvv', 'pvvuvv', 'pvuuuv', 'pvvuvv', 'pVVVVV'], pole: 0 },                              // the sun on a flag
    draco:    { rows: ['.mm.....', 'mmMvvVvV', '.p.vVvV.', '.p..vV..'], pole: 1 },                                         // the dragon
    star:     { rows: ['..y..', '.yyy.', '..y..', 'y...y', '.yyy.', '..p..', 'vvvvv', 'vvvvv', 'VVVVV'], pole: 2 },       // star and crescent
    anchor:   { rows: ['..y..', 'yyyyy', '..y..', 'y.y.y', '.yyy.', '..p..', 'vvvvv', 'vvvvv', 'VVVVV'], pole: 2 },
    disc:     { rows: ['yy.yy', '.yyy.', 'yyyyy', '..y..', '..p..', 'vvvvv', 'vvvvv', 'VVVVV'], pole: 2 },                 // the winged disc
    bull:     { rows: ['y...y', 'yyyyy', '.yYy.', '..y..', '..p..', '.vvv.', '.vvV.', '.vVV.'], pole: 2 },
    horsetail:{ rows: ['y...y', '.yyy.', '..p..', '.vpv.', '.vpV.', '.vpV.', '.v.V.', '...V.'], pole: 2 },
    snake:    { rows: ['.yy..', 'y..y.', '..y..', '...y.', '.yy..', '..p..', 'vvvv.', 'vvvV.', 'vVVV.'], pole: 2 },
    wolf:     { rows: ['m.m.....', 'mmmvvVvV', 'Mmp.vVvV', '..p..vV.'], pole: 2 },                                        // the wolf-headed draco
    hand:     { rows: ['y.y.y', 'yyyyy', '.yyy.', '..y..', 'ppppp', 'vvvvv', 'vvvvv', 'f.f.f'], pole: 2 },                // the manipulus hand
    horse:    { rows: ['.yy..', 'yyYy.', '..yy.', '..y..', '..p..', 'vvvv.', 'vvvV.', 'vVVV.'], pole: 2 },
    pennant:  { rows: ['.m...', '.pvv.', '.pvvv', '.pvv.', '.pv..'], pole: 1 },
    stag:     { rows: ['.y.y...', '..y.y..', '...yy..', '...yyy.', 'yyyyyyy', 'yyyyy..', 'Y..pY..', '...p...', '.vvvvv.', '.vvvvV.', '.vVVVV.'], pole: 3 },   // the steppe's bronze stag (the Scythians' pole-tops)
  };
  const STANDARD_HEIGHT = 15;   // ground row included

  // mark: the general's own rows for it (II.standards.mapMark: a taller cloth with his device, ribbons from the bar),
  // its colours in C. Furled, his ribbons stay on the bar over the wrapped cloth.
  function standard(g, key, C, x, b, furled, mark) {
    const S = mark || STANDARDS[key] || STANDARDS.pennant;
    const top = b - Math.max(STANDARD_HEIGHT, S.rows.length + 4) + 1, px = x + S.pole;
    stamp(g, t => {
      for (let y = top + 1; y <= b; y++) put(t, px, y, C.p);
      let cloth = 0, first = -1;
      const tie = furled && mark ? S.rows.findIndex(r => r.includes('d')) : -1;   // furled, his ribbons hang short
      S.rows.forEach((r, j) => {
        for (let i = 0; i < r.length; i++) {
          let ch = r[i];
          if (ch === '.') continue;
          if (tie >= 0 && (ch === 'd' || ch === 'D')) {                    // (a side flag's, from its foot: furled with it)
            if (j > tie + 4 || (S.rows[tie - 1] || '')[i] !== 'p') continue;
            if (j === tie + 4) ch = 'D';
          }
          if (furled && (ch === 'v' || ch === 'V' || ch === 'f' || ch === 'u' || ch === 'G' || ch === 'H' || ch === 'E')) { cloth++; if (first < 0) first = j; continue; }
          if (furled && ch === 'p' && i !== S.pole && !mark) continue;   // the crossbar goes with the cloth (his ribbons keep it)
          put(t, x + i, top + j, C[ch]);
        }
      });
      if (furled && cloth) {
        const n = mark ? 7 : Math.max(3, Math.ceil(cloth / 3));
        for (let j = 0; j < n; j++) { put(t, px, top + first + j, j === (n >> 1) ? C.y : C.v); put(t, px + 1, top + first + j, C.V); }
      }
    });
  }

  // ── badges ─────────────────────────────────────────────────────────────────
  const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
    '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
  function countBadge(g, n, x, y) {   // (x, y) = the plate's top-left; returns its width
    const s = String(Math.min(99, n)), w = s.length * 4 + 1;
    stamp(g, t => {
      for (let j = 0; j < 7; j++) for (let i = 0; i < w; i++) put(t, x + i, y + j, [52, 32, 18]);
      [...s].forEach((d, k) => { const D = DIGITS[+d]; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (D[j * 3 + i] === '1') put(t, x + 1 + k * 4 + i, y + 1 + j, [255, 214, 96]); });
    });
    return w;
  }
  function chevronBadge(g, x, y) {
    stamp(g, t => {
      for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) put(t, x + i, y + j, [96, 52, 6]);
      rows(t, ['..y..', '.yYy.', 'yY.Yy'], x + 1, y + 1, { y: [255, 224, 96], Y: [214, 150, 30] });
    });
  }

  // ── finishing: the outline states, crop, RGBA ──────────────────────────────
  // Selected: a 2-px yellow ring round the silhouette (the inner solid, the outer half), as
  // a selected region; hovered: a 1-px pale ring.
  function ring(g, c, a) {
    const add = [];
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (get(g, x, y)) continue;
      if (get(g, x - 1, y) || get(g, x + 1, y) || get(g, x, y - 1) || get(g, x, y + 1)) add.push([x, y]);
    }
    add.forEach(([x, y]) => put(g, x, y, a < 255 ? c.concat(a) : c));
  }
  // → { w, h, ax, ay (the anchor: the feet / the waterline's middle), data (RGBA) }
  function finish(g, ax, ay, st) {
    if (st && st.selected) { ring(g, SEL, 255); ring(g, SEL, 120); }
    else if (st && st.hovered) ring(g, HOV, 255);
    let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1;
    for (let i = 0; i < g.d.length; i++) if (g.d[i]) { const x = i % g.w, y = (i / g.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = get(g, x + x0, y + y0);
      if (!c) continue;
      const o = (y * w + x) * 4;
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = c.length > 3 ? c[3] : 255;
    }
    return { w, h, ax: ax - x0, ay: ay - y0, data };
  }

  // ── a host ─────────────────────────────────────────────────────────────────
  // side: { look, pal, map, standard }; band 1–4; st: { acted, selected, hovered, count,
  // skill, mercs: [{ look, pal, map, cls, horse }], step (marching: 0 / 1, the ranks out of step,
  // the standard bobbing) }. The standard on the left, the soldiers in two ranks to its right
  // (the back rank 3 rows up).
  const RANKS = { 1: [[4, 0]], 2: [[4, -3], [8, 0]], 3: [[4, -3], [10, -3], [7, 0]], 4: [[4, -3], [10, -3], [7, 0], [13, 0]] };
  // Hired troops stand in the front rank, from the right; the side's own behind them with the
  // standard (a War host: one hired, one own).
  const MERC_SLOTS = { 1: [], 2: [1], 3: [2], 4: [3, 2] };
  // a small horseman (hired cavalry), facing right, feet on row b
  const HORSEMAN = [
    '...cc....',
    '...hh....',
    '...hk....',
    '..ttt..nn',
    '..tttknnN',
    'nnnnnnnn.',
    'Nnnnnnnn.',
    '.n.n..n.n',
    '.f.f..f.f',
  ];
  function horseman(g, C, x, b) { stamp(g, t => rows(t, HORSEMAN, x, b - HORSEMAN.length + 1, C)); }
  // a hired camel rider (MERC_POOL figure 'camel'): higher on the hump, the long legs, the head held high on its neck
  const CAMELMAN = [
    '...cc....',
    '...hh...n',
    '...hk..nn',
    '..ttt..n.',
    '..tttkn..',
    '..nnnnn..',
    'nnnnnnn..',
    'Nnnnnnn..',
    '.n.n.n.n.',
    '.n.n.n.n.',
    '.f.f.f.f.',
  ];
  function camelman(g, C, x, b) { stamp(g, t => rows(t, CAMELMAN, x, b - CAMELMAN.length + 1, C)); }

  // st.mark: his general's mark on the standard (II.standards.mapMark): the pole where the people's stands, the men
  // pushed right by as much as the larger cloth reaches further
  const reach = S => Math.max(...S.rows.map(r => r.length)) - 1 - S.pole;
  function host(side, band, st) {
    st = st || {};
    const GW = 64, GH = 48, B = 40, X = 14;
    const g = grid(GW, GH);
    const dim = c => st.acted ? dimCols(c) : c;
    const C = dim(coloursOf(side.pal, side.map));
    const walk = st.step == null ? null : st.step % 2;
    const base = STANDARDS[side.standard] || STANDARDS.pennant, mark = st.mark || null;
    const push = mark ? Math.max(0, reach(mark) - reach(base)) : 0;
    standard(g, side.standard, mark ? dim(Object.assign(coloursOf(side.pal, side.map), mark.col)) : C,
      X - 2 + (mark ? base.pole - mark.pole : 0), B - 1 - (walk || 0), !!st.acted, mark);
    band = Math.max(1, Math.min(4, band));
    const hired = {};
    (st.mercs || []).slice(0, MERC_SLOTS[band].length).forEach((m, i) => { hired[MERC_SLOTS[band][i]] = m; });
    RANKS[band].forEach(([dx, dy], i) => {
      const m = hired[i], step = walk == null ? 0 : (walk + i) % 2, fx = X + dx + push;
      if (!m) { figure(g, side.look, C, fx, B + dy, step); return; }
      const MC = dim(Object.assign(coloursOf(m.pal, m.map), { n: m.horse, N: shade(m.horse, 0.7) }));
      if (m.cls === 'cav') (m.camel ? camelman : horseman)(g, MC, fx, B + dy);
      else figure(g, m.look, MC, fx, B + dy, step);
    });
    let bx = X + push + [0, 11, 14, 16, 19][band];          // the badges, over the group's right shoulder
    if (st.count > 1) bx += countBadge(g, st.count, bx, B - 17) + 1;
    if (st.skill) chevronBadge(g, bx, B - 15);
    return finish(g, X + 8 + (push >> 1), B, st);
  }

  // ── fleets: galleys by hull family, facing right (bow right) ───────────────
  // m mast, y yard, s sail cloth, c the navy's colour, C its shade, w cream, h hull, H hull dark, g gold,
  // l lapis, e bronze ram, t stern ornament, o oars in the water; `extra` a family's own colours over these.
  const GALLEYS = {
    // Rome: the Phase 3 blockade galley — a cream sail with a stripe, a curled stern, shields along the side
    roman: { rows: [
      '.......m.......',
      '...yyyyyyyyy...',
      '...sssssssss...',
      '...ccccccccc...',
      '...sssssssss...',
      '.......m.......',
      't......m......h',
      'tt.............',
      'hhhhhhhhhhhhhhh',
      '.HcHcHcHcHcHcH.',
      '..HHHHHHHHHHH.e',
      '..o.o.o.o.o.o..'], sail: [1, 4], deck: 7, hull: [196, 140, 82], dark: [116, 74, 38], stern: [150, 100, 52] },
    // Carthage: long, low and black with pitch; the stern tail curling forward, a horse's head on
    // the stem; a sail in the navy's colour bordered in cream with the sign of Tanit
    punic: { rows: [
      '........m........',
      '...yyyyyyyyyyy...',
      '...wcccccccccw...',
      '...wccccwccccw...',
      '...wcccwwwcccw...',
      '...wwwwwwwwwww...',
      'tt......m......hh',
      't.t.....m.....hh.',
      'hhhhhhhhhhhhhhhh.',
      '.HwHwHwHwHwHwHHH.',
      '..HHHHHHHHHHHHHee',
      '...o.o.o.o.o.o...'], sail: [1, 5], deck: 7, hull: [70, 58, 52], dark: [36, 30, 28], stern: [70, 58, 52] },
    // Hellenistic: honey timber, an oar-box, a fan-shaped aphlaston, a volute stem; a cream sail
    // bordered in the navy's colour with the sun
    hellenistic: { rows: [
      '........m........',
      '...yyyyyyyyyyy...',
      '...ccccccccccc...',
      '...cwwwwgwwwwc...',
      '...cwwwgggwwwc...',
      '...ccccccccccc...',
      't.t.....m......t.',
      '.tt.....m.....t.t',
      'hhhhhhhhhhhhhhhh.',
      '.cHHHHHHHHHHHHc..',
      '..hhhhhhhhhhhhhee',
      '...o.o.o.o.o.o...'], sail: [1, 5], deck: 7, hull: [214, 166, 96], dark: [146, 104, 54], stern: [214, 166, 96] },
    // Egypt: a high hull in lapis and gold, a tower at the bow, a papyrus stern; a banded sail
    egyptian: { rows: [
      '........m........',
      '...yyyyyyyyyyy...',
      '...ccccccccccc...',
      '...wwwwwwwwwww...',
      '...ccccccccccc...',
      'ttt.....m...g.g..',
      '.t......m...lll..',
      '.t......m...lgl..',
      'hhhhhhhhhhhhhhhh.',
      '.gggggggggggggg..',
      '..lllllllllllllee',
      '...HHHHHHHHHHH...',
      '...o.o.o.o.o.o...'], sail: [1, 4], deck: 7, hull: [196, 150, 86], dark: [96, 70, 40], stern: [120, 170, 90] },
    // the Celts: the Veneti's oak ship, the bow and stern built high, no oars; a sail in the navy's colour with the
    // boar in cream, cream shields along the side
    gallic: { rows: [
      '.........m......',
      '.....yyyyyyyyy..',
      '.....ccccccccc..',
      '.....ccCwwCccc..',
      '.....ccccccccc..',
      '.........m......',
      'tt.......m....hh',
      't........m.....h',
      'hhhhhhhhhhhhhhhh',
      'HwHwHwHwHwHwHwHH',
      'HHHHHHHHHHHHHHHH',
      '.HHHHHHHHHHHHHH.'], sail: [1, 4], deck: 8, hull: [108, 86, 60], dark: [62, 48, 34], stern: [108, 86, 60] },
    // Parthia: the Gulf's sewn ship, double-ended, the stem raked forward, one bank of oars; a banded sail in the
    // navy's colour, wicker shields (w) edged in it
    parthian: { rows: [
      '........m........',
      '...yyyyyyyyyyy...',
      '...ccccccccccc...',
      '...CCCCCCCCCCC...',
      '...ccccccccccc...',
      '...CCCCCCCCCCC...',
      '.t......m.......e',
      't.......m......e.',
      'thhhhhhhhhhhhhhh.',
      '.HwcwHwcwHwcwHH..',
      '..HHHHHHHHHHHH...',
      '...o.o.o.o.o.o...'], sail: [1, 5], deck: 8, hull: [184, 136, 80], dark: [112, 78, 42], stern: [184, 136, 80],
      extra: { w: [204, 178, 118] } },
  };
  const FLEETS = { 1: [[0, 0]], 2: [[-7, -4], [0, 0]], 3: [[-12, -7], [-6, -3], [0, 0]] };

  // family: a GALLEYS key; map: the navy's colour; band 1–3; st: { acted, furled (the sails
  // brailed up, undimmed), selected, hovered, count, marines: [helm rgb, crest rgb] | null }
  // st.mark, st.markC: his admiral's mark (II.standards.mapMark) and its colours: his standard flies over the flagship's
  // masthead (the 3D map's floatStandard), furled with the sails
  function fleet(family, map, band, st) {
    st = st || {};
    const F = GALLEYS[family] || GALLEYS.roman;
    const GW = 64, GH = 64, B = 56, X = 24;
    const g = grid(GW, GH);
    let cols = Object.assign({ m: [70, 46, 26], y: [96, 64, 34], s: CREAM, w: CREAM, c: map, C: shade(map, 0.72), h: F.hull, H: F.dark, g: GOLD, l: [44, 74, 160],
      e: [216, 168, 64], t: F.stern, o: [86, 58, 30] }, F.extra);
    if (st.acted) cols = dimCols(cols);
    const furled = st.acted || st.furled;
    const fh = F.rows.length, fw = F.rows[0].length, mast = F.rows[0].indexOf('m');
    for (const [dx, dy] of FLEETS[Math.max(1, Math.min(3, band))]) {
      const x = X + dx, y = B + dy - fh + 1;
      stamp(g, t => {
        F.rows.forEach((r, j) => {
          const inSail = j >= F.sail[0] && j <= F.sail[1];
          for (let i = 0; i < r.length; i++) {
            const ch = r[i];
            if (ch === '.' || !cols[ch]) continue;
            if (furled && inSail) continue;                 // the sail brailed up to the yard
            put(t, x + i, y + j, cols[ch]);
          }
        });
        if (furled) {                                       // the furled sail along the yard
          const r = F.rows[F.sail[0]], a = r.indexOf('y'), z = r.lastIndexOf('y');
          for (let i = a; i <= z; i++) { put(t, x + i, y + F.sail[0], cols.y); put(t, x + i, y + F.sail[0] + 1, (i & 1) ? cols.s : shade(cols.s, 0.8)); }
          for (let j = F.sail[0] + 2; j < F.deck; j++) put(t, x + mast, y + j, cols.m);
        }
        if (st.marines) {                                   // soldiers on deck: helmets and crests along the rail
          const [hc, cc] = st.marines;
          for (let i = 3; i < fw - 3; i += 2) { if (i === mast) continue; put(t, x + i, y + F.deck, st.acted ? shade(hc, 0.74) : hc); put(t, x + i, y + F.deck - 1, st.acted ? shade(cc, 0.74) : cc); }
        }
      });
    }
    if (st.mark && st.markC) {                              // the flagship: the front galley, drawn last
      const [dx, dy] = FLEETS[Math.max(1, Math.min(3, band))].slice(-1)[0], top = B + dy - fh + 1;
      const MC = Object.assign({}, st.markC, { x: shade(CREAM, 0.99) });   // (cream there is not sail: map-fx-idle.js fleetPart)
      standard(g, null, st.acted ? dimCols(MC) : MC, X + dx + mast - st.mark.pole, top - 1, !!furled, st.mark);
    }
    if (st.count > 1) countBadge(g, st.count, X + fw - 2, B - fh - 2);
    return finish(g, X + (fw >> 1), B, st);
  }

  // ── a general without a host: a mounted officer, facing right ──────────────
  // c crest, h helm, k skin, v cloak in the side's colour, t cuirass, n horse, N horse dark,
  // r reins, f hooves
  const RIDER = [
    '......cc.....',
    '......hh.....',
    '......hk.....',
    '....vvtt...n.',
    '...vvvttkrnnn',
    '...vv.tt.nn.N',
    '.N.nnnnnnnn..',
    'N.nnnnntnnn..',
    'N..nnnnnnn...',
    '...n.n..n.n..',
    '...n.n..n.n..',
    '...f.f..f.f..',
  ];
  // A waiting general's or admiral's own standard (st.mark, st.markC), planted at his back: its cloth ends 2 px short of
  // his leftmost px (lx), its foot on his ground row b.
  function carried(g, st, lx, b) {
    if (!st.mark || !st.markC) return;
    const M = st.mark, right = Math.max(...M.rows.map(r => r.length)) - 1 - M.pole;
    standard(g, null, st.acted ? dimCols(st.markC) : st.markC, lx - 2 - right - M.pole - 1, b, false, M);
  }
  // riding (the living map): mid-stride, as a figure's step — the horse a row up, each pair of legs gathered under it
  const RIDER_STRIDE = RIDER.slice(0, 9).concat(['....nn..nn...', '....nn..nn...', '....ff..ff...']);
  // rearing (an army raised, map-fx-moves.js): step 2 and 3, the fore legs pawing
  const RIDER_REAR = [
    '.....cc...n..',
    '.....hh..nnnn',
    '.....hk.nnn.N',
    '...vvttknnn..',
    '..vvvttnnn.n.',
    '..vv.tnnnnnf.',
    '....nntnnn...',
    '...nntnnnnn..',
    '..nnnnnnn.nf.',
    'NNnnnnnn.....',
    'N.nnnnn......',
    'N..nn.n......',
    '...n..n......',
    '...f..f......',
  ];
  const RIDER_PAW = RIDER_REAR.map((r, i) => (i === 4 ? '..vvvttnnn...' : i === 5 ? '..vv.tnnnnnn.' : i === 6 ? '....nntnnn.f.' : i === 8 ? '..nnnnnnnnnf.' : r));
  function general(pal, map, st) {
    st = st || {};
    const GW = 56, GH = 44, B = 36, X = 26;
    const g = grid(GW, GH), up = st.step === 1 ? 1 : 0, art = st.step > 1 ? (st.step === 2 ? RIDER_REAR : RIDER_PAW) : up ? RIDER_STRIDE : RIDER;
    let cols = { c: rgb(pal.crestColor || pal.accent), h: rgb(pal.helm), k: rgb(pal.skin), v: map, t: rgb(pal.armor),
      n: [134, 90, 52], N: [92, 58, 32], r: [58, 36, 20], f: [40, 26, 16], y: GOLD };
    if (st.acted) cols = dimCols(cols);
    carried(g, st, X, B - up);
    stamp(g, t => rows(t, art, X, B - art.length + 1 - up, cols));
    if (st.count > 1) countBadge(g, st.count, X + 11, B - 15);
    return finish(g, X + 6, B, st);
  }

  // ── an admiral without a fleet: the same officer on foot, his hand on a gold anchor ──
  // c crest, h helm, k skin, v cloak in the side's colour, t cuirass, T its belt, f boots; y / Y the anchor
  const ADMIRAL = [
    '...cc.....y...',
    '...hh....y.y..',
    '...hkk....y...',
    '..vttt.yyyyyYY',
    '.vvtttkk..y...',
    '.vvttt....y...',
    '.vvttt....y...',
    '..vTTT....y...',
    '...k.k.y..y..Y',
    '...k.k.yy.y.YY',
    '...f.f..yyyYY.',
  ];
  // walking (the living map): mid-stride, a row up, his legs together under him
  const ADMIRAL_STRIDE = ADMIRAL.slice(0, 8).concat(['....k..y..y..Y', '....k..yy.y.YY', '....f...yyyYY.']);
  function admiral(pal, map, st) {
    st = st || {};
    const GW = 56, GH = 44, B = 36, X = 26;
    const g = grid(GW, GH), armor = rgb(pal.armor), up = st.step ? 1 : 0;
    const cols = { c: rgb(pal.crestColor || pal.accent), h: rgb(pal.helm), k: rgb(pal.skin), v: map, t: armor, T: shade(armor, 0.7),
      f: [58, 36, 20], y: GOLD, Y: GOLD_D };
    carried(g, st, X + 1, B - up);
    stamp(g, t => rows(t, up ? ADMIRAL_STRIDE : ADMIRAL, X, B - ADMIRAL.length + 1 - up, cols));
    if (st.count > 1) countBadge(g, st.count, X + 12, B - 15);
    return finish(g, X + 4, B, st);
  }

  // ── in the game: a side, by owner key ──────────────────────────────────────
  // A draw kit and its battle palette for an identity, a culture or a hired band's look.
  function dress(fid) {
    const US = window.UnitSprites;
    if (US && US.mergeFaction) { const m = US.mergeFaction(fid); if (UNIT_DRAW_KITS[m.id]) return { kit: m.id, pal: m.pal }; }
    const d = FACTION_DATA[fid] || FACTION_DATA.neutral;
    const kit = (d.battleSprite && UNIT_DRAW_KITS[d.battleSprite]) ? d.battleSprite : UNIT_DRAW_KITS[fid] ? fid : (d.culture && UNIT_DRAW_KITS[d.culture]) ? d.culture : 'neutral';
    return { kit, pal: { tunic: d.dot, shield: d.dot, helm: '#aaaaaa', accent: d.border, crestColor: d.border, armor: '#888888', skin: '#d8a878' } };
  }
  const colourOf = owner => { const f = fac(owner); return rgb(f.dot || f.border); };
  const _sides = new Map();
  function sideOf(owner) {
    const id = owner, key = owner;
    let s = _sides.get(key);
    if (s) return s;
    const { kit, pal } = dress(id), K = UNIT_DRAW_KITS[kit] || UNIT_DRAW_KITS.neutral;
    const culture = (FACTION_DATA[owner] || {}).culture, HS = window.HOST_STANDARDS, NC = window.NAVAL_CULTURES;
    s = {
      look: lookOf(K.heavy), pal, map: colourOf(owner),
      standard: (HS && (HS.factions[id] || HS.cultures[culture] || HS.cultures[kit])) || 'pennant',
      family: NC.factions[id] || (culture && NC.cultures[culture]) || NC.fallback,
      marines: [rgb(pal.helm), rgb(pal.crestColor || pal.accent)],
    };
    _sides.set(key, s);
    return s;
  }
  // A hired band's figure: its look's kit and palette, its main arm (bow / sling / horse).
  const _hired = new Map();
  function hiredOf(bandId) {
    let h = _hired.get(bandId);
    if (h) return h;
    const b = (typeof MERC_POOL !== 'undefined') && MERC_POOL.find(p => p.id === bandId);
    if (!b) return null;
    const n = test => (b.units || []).filter(l => test(l.cls)).reduce((s, l) => s + (l.n || 0), 0);
    const heavy = n(c => c === 'heavy'), inf = heavy + n(c => c === 'light'), cav = n(c => c === 'cav'), arc = n(c => c === 'arc');
    const cls = (arc > inf && arc >= cav) ? 'arc' : (cav > inf ? 'cav' : 'inf');
    const { kit, pal } = dress(b.look || b.spriteFaction), K = UNIT_DRAW_KITS[kit] || UNIT_DRAW_KITS.neutral;
    const look = lookOf(K[cls === 'arc' ? 'arc' : cls === 'cav' ? 'cav' : (heavy * 2 > inf && K.heavy ? 'heavy' : 'light')], cls);
    if (b.sling) look.weapon = 'sling';
    const figures = (b.units || []).map(l => l.figure);   // the band's own figures (UNIT_LOOKS via MERC_POOL)
    if (cls === 'arc' && figures.includes('javelineer')) look.weapon = 'spear';
    if (figures.includes('axeman')) look.weapon = 'axe';
    if (figures.includes('gaesatus')) look.body = 'bare';
    const camel = cls === 'cav' && figures.includes('camel');   // the camel's sand, as drawCamel's
    h = { look, pal, map: rgb(pal.tunic), cls, horse: rgb(camel ? '#b8935a' : (K.horse || '#6a4828')), camel };
    _hired.set(bandId, h);
    return h;
  }
  // The hired bands drawn in a host: their share of the figures follows their share of the
  // units (at least one if any, the front rank at most), one per band, the biggest first.
  function hiredBands(armies, band) {
    if (band < 2) return [];
    let own = 0, mercs = 0;
    const bands = new Map();
    for (const a of armies) {
      if (Array.isArray(a.units) && a.units.length) a.units.forEach(u => {
        if (!u) return;
        if (!u.isMerc) { own++; return; }
        mercs++;
        if (u.band) bands.set(u.band, (bands.get(u.band) || 0) + 1);
      });
      else own += (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
    }
    const kinds = [...bands.keys()].filter(id => bands.get(id) > 0).sort((p, q) => bands.get(q) - bands.get(p));
    if (!mercs || !kinds.length) return [];
    const k = Math.min(MERC_SLOTS[band].length, Math.max(1, Math.round(band * mercs / (mercs + own))));
    const out = [];
    for (let i = 0; i < k; i++) out.push(kinds[i] || kinds[0]);
    return out;
  }

  // ── sprites, cached as canvases ────────────────────────────────────────────
  // m: a marker dressed by dressMarker; st: { selected, hovered } | null. For the living map a
  // sprite keeps its px (data), and a standing host its standard's cloth (cloth: [x, y, shaded],
  // found by painting it again in a stand-in colour; vV: its two colours) and a selected one its
  // ring (ring: [x, y]).
  const _sprites = new Map();
  const STAND_IN = [1, 2, 3];
  const FOOT_ROWS = 14;
  // a general's mark's colours on his side's palette (his standard's cloth in its map colour, the device, the dye)
  const markColours = (side, mark) => (mark ? Object.assign(coloursOf(side.pal, side.map), mark.col) : null);
  // → { cloth, ring } of a painted sprite sp (side, the state it was painted with); pure.
  function liveBits(kind, acted, side, band, state, sp) {
    let cloth = null, ring = null;
    if (kind === 'host' && !acted) {
      const alt = host(Object.assign({}, side, { map: STAND_IN }), band, state), V = shade(side.map, 0.7);
      if (alt.w === sp.w && alt.h === sp.h) {
        cloth = [];
        for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
          const o = (y * sp.w + x) * 4;
          if (sp.data[o + 3] === 255 && (alt.data[o] !== sp.data[o] || alt.data[o + 1] !== sp.data[o + 1] || alt.data[o + 2] !== sp.data[o + 2]))
            cloth.push([x, y, sp.data[o] === V[0] && sp.data[o + 1] === V[1] && sp.data[o + 2] === V[2] ? 1 : 0]);
        }
      }
    }
    if (state.selected) {
      ring = [];
      for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
        const o = (y * sp.w + x) * 4;
        if (sp.data[o + 3] === 255 && sp.data[o] === SEL[0] && sp.data[o + 1] === SEL[1] && sp.data[o + 2] === SEL[2]) ring.push([x, y]);
      }
    }
    return { cloth, ring };
  }
  function spriteOf(m, st) {
    const sel = !!(st && st.selected), hov = !sel && !!(st && st.hovered);
    const key = [m.kind, m.owner, m.band, m.count, m.acted ? 1 : 0, m.skill ? 1 : 0, m.marines ? 1 : 0, m.mercs.join(','), sel ? 1 : 0, hov ? 1 : 0, m.mark ? m.mark.key : ''].join('|');
    let s = _sprites.get(key);
    if (s) return s;
    const side = sideOf(m.owner), state = { acted: m.acted, selected: sel, hovered: hov, count: m.count, skill: m.skill, mark: m.mark || null, markC: markColours(side, m.mark) };
    const sp = m.kind === 'fleet' ? fleet(side.family, side.map, m.band, Object.assign(state, { marines: m.marines ? side.marines : null }))
      : m.kind === 'admiral' ? admiral(side.pal, side.map, state)
      : m.kind === 'general' ? general(side.pal, side.map, state)
      : host(side, m.band, Object.assign(state, { mercs: m.mercs.map(hiredOf).filter(Boolean) }));
    const { cloth, ring } = liveBits(m.kind, m.acted, side, m.band, state, sp);
    const canvas = document.createElement('canvas');
    canvas.width = sp.w; canvas.height = sp.h;
    const img = canvas.getContext('2d').createImageData(sp.w, sp.h);
    img.data.set(sp.data);
    canvas.getContext('2d').putImageData(img, 0, 0);
    // the opaque px, for placement: [x, y] pairs from the top-left
    const opaque = [];
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) if (sp.data[(y * sp.w + x) * 4 + 3] > 128) opaque.push(x, y);
    // and with a general's mark, those its land (or water) is judged by, not by a standard reaching over the shore or the
    // border: a fleet's, a waiting general's or admiral's as they stand without it; a host's, its men's rows (FOOT_ROWS)
    let foot = null, footH = 0;
    if (m.mark) {
      foot = [];
      if (m.kind === 'host') { for (let i = 0; i < opaque.length; i += 2) if (opaque[i + 1] >= sp.ay - FOOT_ROWS) foot.push(opaque[i], opaque[i + 1]); }
      else {
        const bare = Object.assign({}, state, { mark: null, markC: null, selected: false, hovered: false });
        const b = m.kind === 'fleet' ? fleet(side.family, side.map, m.band, bare) : m.kind === 'admiral' ? admiral(side.pal, side.map, bare) : general(side.pal, side.map, bare);
        const dx = sp.ax - b.ax, dy = sp.ay - b.ay;
        for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.data[(y * b.w + x) * 4 + 3] > 128) foot.push(x + dx, y + dy);
      }
      for (let i = 1; i < foot.length; i += 2) footH = Math.max(footH, sp.ay - foot[i] + 1);
    }
    s = { key, canvas, w: sp.w, h: sp.h, ax: sp.ax, ay: sp.ay, opaque, foot, footH, data: sp.data, cloth, ring, vV: [side.map, shade(side.map, 0.7)] };
    if (_sprites.size > 800) _sprites.clear();   // (each general's mark makes his host's sprite its own)
    _sprites.set(key, s);
    return s;
  }

  // A galley at anchor (its sail furled) in a navy's hull family and colours (dialogs.js; the 3D
  // test page's blockade). → { w, h, ax, ay, data } (RGBA), cached per owner.
  const _stationed = new Map();
  function stationedGalley(owner) {
    const key = owner;
    let s = _stationed.get(key);
    if (!s) { const side = sideOf(owner); s = fleet(side.family, side.map, 1, { furled: true }); _stationed.set(key, s); }
    return s;
  }

  // A blockade's picket boat (map-towns.js; map3d-blockade.js where the 3D markers are off): a small galley under oars,
  // a third of the fleet's, its sail the navy's colour over cream, its hull the navy's family; facing east, or west
  // (mirrored). → { w, h, ax, ay, data } (RGBA), cached per owner and way.
  const PICKET = ['...kk....', '..kcck...', '..kssk...', '..kcck...', 'kkkkkkkk.', 'khhhhhhhk', '.kHHHHHk.', '..o.o.o..'];
  const _pickets = new Map();
  function picketBoat(owner, west) {
    const key = owner + (west ? '|w' : '');
    let s = _pickets.get(key);
    if (s) return s;
    const side = sideOf(owner), F = GALLEYS[side.family] || GALLEYS.roman;
    const cols = { k: INK, c: side.map, s: CREAM, h: F.hull, H: F.dark, o: [86, 58, 30] }, w = PICKET[0].length, h = PICKET.length;
    const data = new Uint8ClampedArray(w * h * 4);
    PICKET.forEach((r, j) => [...r].forEach((ch, i) => { const c = cols[ch]; if (!c) return; const o = (j * w + i) * 4; data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255; }));
    s = { w, h, ax: w >> 1, ay: h - 2, data };
    if (west) s = mirrorSprite(s);
    _pickets.set(key, s);
    return s;
  }

  // A marker on the march (the living map, map-fx-moves.js): its look mid-stride (step 0 / 1; null
  // standing), facing west when it goes that way, without badges. → { w, h, ax, ay, data }, cached.
  const _walking = new Map();
  function walkSprite(m, selected, step, west) {
    const key = [m.kind, m.owner, m.band, m.acted ? 1 : 0, m.marines ? 1 : 0, m.mercs.join(','), selected ? 1 : 0, step == null ? '-' : step, west ? 1 : 0, m.mark ? m.mark.key : ''].join('|');
    let s = _walking.get(key);
    if (s) return s;
    const side = sideOf(m.owner), state = { acted: m.acted, selected: !!selected, count: 1, step: step == null ? undefined : step, mark: m.mark || null, markC: markColours(side, m.mark) };
    s = m.kind === 'fleet' ? fleet(side.family, side.map, m.band, Object.assign(state, { marines: m.marines ? side.marines : null }))
      : m.kind === 'general' ? general(side.pal, side.map, state)
      : m.kind === 'admiral' ? admiral(side.pal, side.map, state)
      : host(side, m.band, Object.assign(state, { mercs: m.mercs.map(hiredOf).filter(Boolean) }));
    if (west) s = mirrorSprite(s);
    if (_walking.size > 200) _walking.clear();
    _walking.set(key, s);
    return s;
  }
  function mirrorSprite(sp) {
    const d = new Uint8ClampedArray(sp.data.length);
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) { const a = (y * sp.w + x) * 4, b = (y * sp.w + sp.w - 1 - x) * 4; for (let k = 0; k < 4; k++) d[b + k] = sp.data[a + k]; }
    return { w: sp.w, h: sp.h, ax: sp.w - 1 - sp.ax, ay: sp.ay, data: d };
  }

  // The size band of a land host (map-markers.js _aiArmySizeBand's) and of a fleet.
  const hostBand = troops => troops <= 6 ? 1 : troops <= 14 ? 2 : troops <= 24 ? 3 : 4;
  const fleetBand = ships => ships <= 2 ? 1 : ships <= 4 ? 2 : 3;
  // A side's owner key (an army without a faction is the player's).
  const ownerOfSide = f => f || II.utils.playerKey();

  // Fills in what a marker looks like: kind ('host' | 'fleet' | 'general' | 'admiral'), owner, band,
  // count, acted, skill, marines, mercs (hired band ids), mark (a host's general's, II.standards.mapMark). Read, never written.
  function dressMarker(m) {
    if (m.gens) {
      // an admiral waiting at a harbour of yours stands on foot by his anchor beside it, not on a horse
      const sea = typeof isAdmiral === 'function' && m.gens.every(isAdmiral);
      Object.assign(m, { kind: sea ? 'admiral' : 'general', owner: II.utils.playerKey(), band: 1, count: m.grouped ? m.gens.length : 1, acted: false, skill: false, marines: false, mercs: [] });
      const gs = II.standards && II.standards.mapMark ? sideOf(m.owner) : null;   // his own standard at his back
      m.mark = gs && m.gens[0] ? II.standards.mapMark(m.gens[0], gs.standard, gs.map) : null;
      return m;
    }
    const army = m.army, armies = m.armies || [army];
    const naval = typeof isNavalArmy === 'function' && isNavalArmy(army);
    const player = m.factionKey === 'player';
    const gen = typeof armyGeneral === 'function' ? armyGeneral(army) : null;
    let band;
    if (naval) band = fleetBand(armies.reduce((s, a) => s + ((a.ships || []).length), 0));
    else band = hostBand(armies.reduce((s, a) => s + (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0), 0));
    Object.assign(m, {
      kind: naval ? 'fleet' : 'host', owner: ownerOfSide(army.faction), band,
      // acted: your own hosts' state (a foreign host's flag is left from its own turn)
      count: m.count || 1, acted: player && !!army.acted, skill: !!(player && gen && gen.pendingSkillPick),
      marines: naval && ((Array.isArray(army.units) && army.units.length > 0) || ((army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0) > 0)),
      // hired troops show on your own hosts (a foreign host's make-up is hidden)
      mercs: (!naval && player) ? hiredBands(armies, band) : [],
    });
    // his general's mark on the host's standard, his admiral's over the flagship (yours and the AI's alike)
    const side = gen && II.standards && II.standards.mapMark ? sideOf(m.owner) : null;
    m.mark = side ? II.standards.mapMark(gen, side.standard, side.map) : null;
    return m;
  }

  // ── placement, on the art grid ─────────────────────────────────────────────
  const DYS = [0, -1, 1, -2, 2, -3, 3, -4, 4, -6, 6, -8, 8];
  // _chips: the name chips' and sea names' art boxes, kept off (rules 3, 6); _sw: the water joined to a sea, a bit a px
  let _placed = null, _chips = [], _sw = null, _land = null;
  const sx0 = () => (typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0);
  const sy0 = () => (typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0);

  // Where each army came from this turn (an army that marched in stands on the road it came by), for this session:
  // army id → { from, turn }; and each army's place at the last placing.
  const _lastLoc = new Map(), _cameFrom = new Map();

  // Places every dressed marker (map-placement.md, rule 4): the hosts and fleets town by town in the map's own
  // order — at each, its owner's first, then visitors —, then the waiting generals; sets m.ax, m.ay (the anchor,
  // art px), m.box (its sprite's art box) and m.x, m.y (the anchor in map space).
  // Where nothing it goes by has changed since the last time — the markers and their sprites, the towns, the land's buildings,
  // the turn, the window — each stands where it stood (picking a host had placed them all again).
  let _placeKey = '', _placeAt = [];
  function place(markers) {
    if (II.mapTowns) II.mapTowns.sync();
    if (II.mapLand && II.mapLand.sync) II.mapLand.sync();
    const key = [G.turn, imgDrawW, imgDrawH, II.mapTowns.fxData().rev, II.mapLand && II.mapLand.blocksRev ? II.mapLand.blocksRev() : 0, II.mapHarbours && II.mapHarbours.rev ? II.mapHarbours.rev() : 0,
      !!(II.mapRegions && II.mapRegions.grid && II.mapRegions.grid()), !!(II.map3d && II.map3d.inUse && II.map3d.inUse())].join() + '|'
      + markers.map(m => (m.armies || m.gens || []).map(a => a.id).join('+') + '@' + m.locationId + '/' + ((R(m.locationId) || {}).owner || '') + '/' + (m.army && m.army.homeRegionId || '') + '/' + m.owner + '/' + spriteOf(m, null).key).join('|');
    if (key === _placeKey) {
      markers.forEach((m, i) => { const p = _placeAt[i]; m.box = p.box && p.box.slice(); if (p.box) { m.ax = p.ax; m.ay = p.ay; m.x = p.x; m.y = p.y; } });
      return;
    }
    placeAll(markers);
    _placeKey = key;
    _placeAt = markers.map(m => ({ box: m.box && m.box.slice(), ax: m.ax, ay: m.ay, x: m.x, y: m.y }));
  }
  function placeAll(markers) {
    const g = II.mapRegions && II.mapRegions.grid && II.mapRegions.grid();
    const cls = II.mapTerrain && II.mapTerrain.classes();
    if (II.mapTowns) II.mapTowns.sync();
    const taken = II.mapTowns && II.mapTowns.taken && II.mapTowns.taken();
    if (!_placed) _placed = new Uint8Array(N); else _placed.fill(0);
    const ok = !!(g && cls && taken);
    // the land's buildings (map-land.js) kept off too, as a town's marks are
    _land = II.mapLand && II.mapLand.sync && II.mapLand.sync() ? II.mapLand.blocks : null;
    // (and the name chips, the sea names: rule 6 — none under the 3D map, which draws its own: their boxes cost ~0.2 s
    // as a new campaign's dive came down, 2026-12-04)
    const under3d = !!(II.map3d && II.map3d.inUse && II.map3d.inUse());
    _chips = under3d ? [] : ((II.mapTowns && II.mapTowns.chipBoxes && II.mapTowns.chipBoxes()) || [])
      .concat((II.mapWaterZones && II.mapWaterZones.nameBoxes && II.mapWaterZones.nameBoxes()) || []);
    _sw = II.mapRegions && II.mapRegions.seaWaterBits ? II.mapRegions.seaWaterBits() : null;
    const turn = typeof G !== 'undefined' && G ? G.turn : 0;
    for (const m of markers) for (const a of (m.armies || [])) {
      const was = _lastLoc.get(a.id);
      if (was && was !== a.locationId) _cameFrom.set(a.id, { from: was, turn });
      _lastLoc.set(a.id, a.locationId);
    }
    const order = new Map();
    if (typeof G !== 'undefined' && G && Array.isArray(G.regions)) G.regions.forEach((r, i) => { if (r) order.set(r.id, i); });
    const at0 = m => (order.has(m.locationId) ? order.get(m.locationId) : 1e9);
    const visitor = m => { const r = R(m.locationId); return r && r.owner === m.owner ? 0 : 1; };
    const sorted = markers.slice().sort((p, q) => (p.gens ? 1 : 0) - (q.gens ? 1 : 0) || at0(p) - at0(q) || visitor(p) - visitor(q));
    // a place's hosts of one side: the first stands where a lone host would, the rest abreast of the one before
    const rowOf = new Map();
    for (const m of sorted) {
      const sp = spriteOf(m, null), r = R(m.locationId), row = m.kind === 'host' ? m.locationId + '|' + m.owner : null, prev = row && rowOf.get(row);
      let at = null;
      if (ok && r) at = m.kind === 'fleet' ? placeFleet(m, sp, g, cls, taken)
        : (m.kind === 'admiral' && placeAdmiral(m, sp, g, cls, taken)) || (prev && placeAbreast(m, sp, prev, g, cls, taken)) || placeBeside(m, sp, r, g, cls, taken);
      if (!at && ok && r && m.kind !== 'fleet') at = placeNearestFree(m, sp, r, g, cls, taken);
      if (!at && r && typeof r.fx === 'number') {             // nothing fits: on its node — or beside the one before it there
        at = prev && prev.box ? [prev.box[2] + 3 + sp.ax + 1, prev.ay] : [Math.round((r.fx + sx0()) * W), Math.round((r.fy + sy0()) * H)];
      }
      if (!at) { m.box = null; continue; }
      m.ax = at[0]; m.ay = at[1];
      m.box = [at[0] - sp.ax, at[1] - sp.ay, at[0] - sp.ax + sp.w - 1, at[1] - sp.ay + sp.h - 1];
      m.x = imgOffsetX + at[0] * imgDrawW / W; m.y = imgOffsetY + at[1] * imgDrawH / H;
      // its box and 2 px round it: with the next one's 1-px ring, 3 px between two, so a selected one's 2-px ring never
      // touches its neighbour (rule 7)
      for (let y = Math.max(0, m.box[1] - 2); y <= Math.min(H - 1, m.box[3] + 2); y++)
        for (let x = Math.max(0, m.box[0] - 2); x <= Math.min(W - 1, m.box[2] + 2); x++) _placed[y * W + x] = 1;
      if (row) rowOf.set(row, m);
    }
  }

  // A crowded place (several hosts, a waiting general, its farms and harbour): the nearest spot that overlaps nothing —
  // no town, chip, building or other marker — its men mostly on playable land, its own region's or not; null if none
  // within 96 px (first grid). Before the last resort, its node (on the town itself).
  function placeNearestFree(m, sp, r, g, cls, taken) {
    const k = g.index[m.locationId], nx = Math.round((r.fx + sx0()) * W), ny = Math.round((r.fy + sy0()) * H), R1 = 96 * MAP_ART_SCALE;
    for (const own of [0.5, 0]) for (let rad = 4; rad <= R1; rad += 3) {   // outward ring by ring, its own region's land first
      const n = Math.max(8, Math.round(rad * 2));
      for (let i = 0; i < n; i++) {
        const th = i / n * Math.PI * 2, ax = Math.round(nx + rad * Math.cos(th)), ay = Math.round(ny + rad * Math.sin(th));
        if (ax < 0 || ay < 0 || ax >= W || ay >= H) continue;
        const f = cls[ay * W + ax];
        if (!(f === 1 || f === 3)) continue;
        const p = probe(sp, ax, ay, taken, null, cls, g.map, k);
        if (p && p.play / p.all >= 0.6 && p.inRegion / p.all >= own) return [ax, ay];
      }
    }
    return null;
  }

  // A host beside the one before it of its side at that place, its feet on about the same row: out from the town
  // first (the row grows away from it), then back across; on its place's land as a lone host stands, else null.
  function placeAbreast(m, sp, prev, g, cls, taken) {
    const k = g.index[m.locationId], tb = II.mapTowns.box(m.locationId), pb = prev.box;
    if (!pb) return null;
    const tx = tb ? (tb[0] + tb[2]) / 2 : prev.ax, out = (pb[0] + pb[2]) / 2 >= tx ? 1 : -1;
    for (const share of [0.9, 0.6]) for (const sd of [out, -out]) for (const dy of [0, -1, 1, -2, 2, -3, 3, -4, 4]) for (let gap = 3; gap <= 6; gap++) {
      const ax = sd > 0 ? pb[2] + gap + sp.ax + 1 : pb[0] - gap - (sp.w - sp.ax), ay = prev.ay + dy, j = ay * W + ax;
      if (g.map[j] !== k || !(cls[j] === 1 || cls[j] === 3)) continue;
      const p = probe(sp, ax, ay, taken, null, cls, g.map, k);
      if (p && p.ownLand / p.all >= share) return [ax, ay];
    }
    return null;
  }

  // Is the sprite's box and its 1-px ring free at anchor (ax, ay), and its box off every name chip? `own` [x0, y0,
  // x1, y1]: the town's own footprint, which doesn't count against it. → { land, inRegion, ownLand (region k's
  // playable land: not water, not the wasteland), play (any playable land), all } over its opaque px, or null.
  function probe(sp, ax, ay, taken, own, cls, map, k) {
    const x0 = ax - sp.ax, y0 = ay - sp.ay;
    if (x0 < 1 || y0 < 1 || x0 + sp.w >= W - 1 || y0 + sp.h >= H - 1) return null;
    const x1 = x0 + sp.w - 1, y1 = y0 + sp.h - 1;
    for (const c of _chips) {
      if (!(x0 - 1 <= c[2] && x1 + 1 >= c[0] && y0 - 1 <= c[3] && y1 + 1 >= c[1])) continue;
      const o = sp.opaque;
      for (let i = 0; i < o.length; i += 2) { const X = x0 + o[i], Y = y0 + o[i + 1]; if (X >= c[0] - 1 && X <= c[2] + 1 && Y >= c[1] - 1 && Y <= c[3] + 1) return null; }
    }
    for (let y = y0 - 1; y <= y0 + sp.h; y++) for (let x = x0 - 1; x <= x0 + sp.w; x++) {
      const j = y * W + x;
      if (_placed[j] || (_land && _land(j))) return null;
      if (taken && taken[j] && !(own && x >= own[0] && x <= own[2] && y >= own[1] && y <= own[3])) return null;
    }
    let land = 0, inRegion = 0, ownLand = 0, play = 0, lake = 0;
    const o = sp.foot || sp.opaque;
    for (let i = 0; i < o.length; i += 2) {
      const j = (y0 + o[i + 1]) * W + x0 + o[i], c = cls[j], p = c === 1 || c === 3;
      if (c !== 0) land++;
      else if (_sw && !((_sw[j >> 3] >> (j & 7)) & 1)) lake++;
      if (p) play++;
      if (map[j] === k) { inRegion++; if (p) ownLand++; }
    }
    return { land, inRegion, ownLand, play, lake, all: o.length >> 1 };
  }

  // Each town's roads (ROAD_ROUTES, built or not), as the points from the town outward: id → [{ to, pts, len }].
  let _roads = null;
  function roadsFrom(id) {
    if (!_roads) {
      _roads = new Map();
      if (typeof ROAD_ROUTES !== 'undefined') for (const rt of ROAD_ROUTES) {
        if (rt[6]) continue;                                    // a hidden route: no road drawn to stand on
        const f = rt[5], pts = [];
        for (let i = 0; i < f.length; i += 2) pts.push([f[i], f[i + 1]]);
        let len = 0;
        for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const add = (a, b, p) => { if (!_roads.has(a)) _roads.set(a, []); _roads.get(a).push({ to: b, pts: p, len }); };
        add(rt[0], rt[1], pts); add(rt[1], rt[0], pts.slice().reverse());
      }
    }
    return _roads.get(id) || [];
  }
  // A marker's roads in the order it will most likely take them (rule 5): the one it came in by this turn, then
  // toward a power it is at war with, then the longest.
  function likelyRoads(m, id) {
    const turn = typeof G !== 'undefined' && G ? G.turn : 0;
    const came = (m.armies || []).map(a => _cameFrom.get(a.id)).find(c => c && c.turn === turn);
    const foe = to => {
      const o = R(to) && R(to).owner;
      return !!(o && o !== m.owner && typeof diploWarBetween === 'function' && diploWarBetween(m.owner, o));
    };
    const rank = w => (came && w.to === came.from ? 0 : foe(w.to) ? 1 : 2);
    return roadsFrom(id).slice().sort((a, b) => rank(a) - rank(b) || b.len - a.len);
  }
  // An anchor out on a road (docs/features/Implemented/roads-and-armies.md, the user, 2026-11-18): the road's stretch from where it
  // leaves the town's box to where it leaves the town's own land (own(x, y)), less 10 px (first grid) short of the
  // border; walked from 45 % of it outward, then back in toward the town — about halfway to the border, so the town
  // stays clear and the way the army faces shows. The feet on the road or a few px to either side, where ok(ax, ay).
  function onRoad(pts, tb, ok, own) {
    const out = (x, y) => !tb || x < tb[0] - 1 || x > tb[2] + 1 || y < tb[1] - 1 || y > tb[3] + 1;
    const walk = [];
    let started = false, left = false;
    for (let i = 1; i < pts.length && !left; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], l = Math.hypot(x1 - x0, y1 - y0);
      if (!l) continue;
      const ux = (x1 - x0) / l, uy = (y1 - y0) / l;
      for (let s = 0; s < l; s++) {
        const x = x0 + ux * s, y = y0 + uy * s;
        if (!started && !out(x, y)) continue;
        started = true;
        if (!own(Math.round(x), Math.round(y))) { left = true; break; }
        walk.push([x, y, ux, uy]);
      }
    }
    const n = Math.max(0, walk.length - 10 * MAP_ART_SCALE), from = Math.floor(n * 0.45);
    for (let q = 0; q < n; q++) {
      const [x, y, ux, uy] = walk[q < n - from ? from + q : from - 1 - (q - (n - from))];
      for (const off of [0, -2, 2, -4, 4]) {
        const ax = Math.round(x - uy * off), ay = Math.round(y + ux * off);
        if (ok(ax, ay)) return [ax, ay];
      }
    }
    return null;
  }

  // A host or general (map-placement.md, rules 1 and 5): on its own region's playable land — never the wasteland, the
  // water or a neighbour's land under its feet, nearly all of it on its own —, out on the road it will most likely take
  // (onRoad); else beside its town; else the nearest such land within 48 px (first grid);
  // then the same with more of it allowed off; last, beside the town partly over the shore.
  function placeBeside(m, sp, r, g, cls, taken) {
    const k = g.index[m.locationId], tb = II.mapTowns.box(m.locationId);
    const nx = Math.round((r.fx + sx0()) * W), ny = Math.round((r.fy + sy0()) * H);
    const own = tb || [nx, ny, nx, ny], bot = tb ? tb[3] : ny;
    const box = k && g.box[k];
    const towardEast = box ? (box[0] + box[2]) / 2 >= nx : true;
    const footOk = (ax, ay) => { const j = ay * W + ax; return g.map[j] === k && (cls[j] === 1 || cls[j] === 3); };
    const ground = (share, keep) => (ax, ay) => {
      if (!footOk(ax, ay)) return false;                     // the cheap test first
      const p = probe(sp, ax, ay, taken, keep, cls, g.map, k);
      return !!p && p.ownLand / p.all >= share;
    };
    const beside = ok => {
      for (const sd of towardEast ? [1, -1] : [-1, 1]) for (const dy of DYS) for (let gap = 1; gap <= 4; gap++) {
        const ax = sd < 0 ? own[0] - gap - (sp.w - sp.ax) : own[2] + gap + sp.ax + 1, ay = bot + dy;
        if (ok(ax, ay)) return [ax, ay];
      }
      return null;
    };
    const R0 = 48 * MAP_ART_SCALE;
    const nearest = share => {                               // the nearest free land, toward the region's middle
      let best = 1e9, at = null;
      const mx = box ? (box[0] + box[2]) / 2 - nx : 0, my = box ? (box[1] + box[3]) / 2 - ny : 0, ml = Math.hypot(mx, my) || 1;
      for (let oy = -R0; oy <= R0; oy += 2) for (let ox = -R0; ox <= R0; ox += 2) {
        const d = Math.hypot(ox, oy);
        if (d > R0) continue;
        const ax = Math.round(nx + ox + sp.ax - sp.w / 2), ay = Math.round(ny + oy + sp.ay - sp.h / 2);
        if (!footOk(ax, ay)) continue;
        const p = probe(sp, ax, ay, taken, own, cls, g.map, k);
        if (!p || p.ownLand / p.all < share) continue;
        const cost = Math.abs(d - 16 * MAP_ART_SCALE) - 4 * ((ox * mx + oy * my) / (d * ml || 1));
        if (cost < best) { best = cost; at = [ax, ay]; }
      }
      return at;
    };
    const roads = likelyRoads(m, m.locationId);
    for (const share of [0.9, 0.6]) {
      for (const w of roads) { const at = onRoad(w.pts, tb, ground(share, null), (x, y) => g.map[y * W + x] === k); if (at) return at; }
      const at = beside(ground(share, own)) || nearest(share);
      if (at) return at;
    }
    return beside((ax, ay) => { const p = probe(sp, ax, ay, taken, own, cls, g.map, k), f = cls[ay * W + ax]; return !!p && p.land / p.all >= 0.5 && (f === 1 || f === 3); });
  }

  // An admiral: on land beside his town's harbour (map-harbours.js), nearest its buildings, off the name chips, in the
  // region if it can be; null with no harbour drawn there (then beside the town, as a general).
  function placeAdmiral(m, sp, g, cls, taken) {
    const HB = II.mapHarbours, hb = HB && HB.boxOf(m.locationId);
    if (!hb) return null;
    const k = g.index[m.locationId], [bx0, by0, bx1, by1] = hb.box, [cx, cy] = hb.built;
    const near = (HB.chips() || []).filter(c => c[2] >= bx0 - sp.w - 8 && c[0] <= bx1 + sp.w + 8 && c[3] >= by0 - sp.h - 8 && c[1] <= by1 + sp.h + 8);
    let best = null, bc = 1e9;
    for (let y0 = by0 - sp.h - 6; y0 <= by1 + 6; y0++) for (let x0 = bx0 - sp.w - 6; x0 <= bx1 + 6; x0++) {
      const ax = x0 + sp.ax, ay = y0 + sp.ay;
      const gx = Math.max(bx0 - (x0 + sp.w), 0, x0 - bx1), gy = Math.max(by0 - (y0 + sp.h), 0, y0 - by1);
      const cost = Math.hypot(gx, gy) * 3 + Math.hypot(ax - cx, ay - cy) * 0.5;
      if (cost >= bc) continue;
      if (near.some(c => x0 - 1 <= c[2] && x0 + sp.w >= c[0] && y0 - 1 <= c[3] && y0 + sp.h >= c[1])) continue;
      const p = probe(sp, ax, ay, taken, null, cls, g.map, k);
      if (!p || p.play < p.all) continue;                   // wholly on playable land (rule 1)
      const c = cost + 20 * (1 - p.inRegion / p.all);
      if (c < bc) { bc = c; best = [ax, ay]; }
    }
    return best;
  }

  // A fleet: off the port it sailed from while it lies in that port's sea (in campaign map v3's big zones a fleet out
  // of an Irish port stands off Ireland, not mid-ocean), else near its zone's middle; wholly on water joined to a sea
  // (no lake), nearly all in its own zone (else mostly), clear of the rest (a blockade's galleys, the name chips, the
  // sea names included) — map-placement.md, rules 2 and 6.
  function placeFleet(m, sp, g, cls, taken) {
    const zk = g.seaIds.indexOf(m.locationId);
    for (const share of [0.9, 0.6]) for (const seat of fleetSeats(m)) {
      const [px, py] = seat;
      for (let r = 0; r <= 60 * MAP_ART_SCALE; r += 2) for (let a = 0; a < 16; a++) {
        const th = a / 16 * Math.PI * 2, ax = Math.round(px + r * Math.cos(th)), ay = Math.round(py + r * 0.7 * Math.sin(th) + (sp.footH || sp.h) / 2);
        const p = probe(sp, ax, ay, taken, null, cls, g.sea, zk);
        if (p && p.land === 0 && p.lake === 0 && (zk < 0 || p.inRegion / p.all >= share)) return [ax, ay];
        if (!r) break;
      }
    }
    return null;
  }
  // Where a fleet's search starts (art px), in turn: its home port's harbour (else the town) when that port borders
  // the fleet's zone, then the zone's anchor.
  function fleetSeats(m) {
    const out = [], home = m.army && m.army.homeRegionId ? R(m.army.homeRegionId) : null;
    if (home && !home.isSea && typeof adj === 'function' && adj(home.id).some(id => String(id) === String(m.locationId))) {
      const hb = II.mapHarbours && II.mapHarbours.boxOf ? II.mapHarbours.boxOf(home.id) : null;
      if (hb) out.push(hb.built);
      else if (typeof home.fx === 'number') out.push([Math.round((home.fx + sx0()) * W), Math.round((home.fy + sy0()) * H)]);
    }
    const c = typeof zoneCentroidPx === 'function' && imgDrawW ? zoneCentroidPx(m.locationId) : null;
    if (c) out.push([Math.round((c.x - imgOffsetX) * W / imgDrawW), Math.round((c.y - imgOffsetY) * H / imgDrawH)]);
    return out;
  }

  // ── drawing and picking ────────────────────────────────────────────────────
  // Draws the placed markers back to front; stateOf(m) → { selected, hovered }; alphaOf(m), if
  // given, fades one (nil: not drawn — zoomed out to the realms' names). The living map
  // (II.mapFx.live('idle')): the fleets are left to the overlay (they ride the swell), and what was
  // placed goes to drawn() — [{ m, sp, x0, y0, keep }], keep for the selected host, which the
  // overlay never fades — for the overlay's standards and fleets; a marker on the march
  // (II.mapFx.isMoving) is left out altogether (the overlay walks it there).
  // What the last paint of the map's own canvas blitted, back to front ({ m, sp, x0, y0, st }), for
  // map-hover.js to lay the hover under.
  let _drawn = [], _drawnKey = '', _drawnRev = 0, _blitted = [];
  function draw(ctx, markers, stateOf, alphaOf) {
    const fx = II.mapFx, lv = !!(fx && fx.live && fx.live('idle'));
    const list = markers.filter(m => m.box && !(fx && fx.isMoving && fx.isMoving(m))).sort((a, b) => a.ay - b.ay), drawn = [], blitted = [];
    for (const m of list) {
      const st = stateOf ? stateOf(m) : null;
      const sp = spriteOf(m, st), x0 = m.ax - sp.ax, y0 = m.ay - sp.ay;
      const a = alphaOf ? alphaOf(m) : 1;
      drawn.push({ m, sp, x0, y0, keep: !!(st && st.selected), full: a >= 0.99 });
      if (lv && m.kind === 'fleet') continue;
      if (a <= 0.02) continue;
      blitted.push({ m, sp, x0, y0, st });
      ctx.save();
      ctx.globalAlpha *= a;
      II.mapTerrain.blit(ctx, sp.canvas, x0, y0);
      ctx.restore();
    }
    if (ctx.canvas === window.mapCanvas || ctx.list) _blitted = blitted;   // (or its list: map-list.js)
    const key = lv ? drawn.map(d => d.x0 + ',' + d.y0 + ',' + d.sp.key).join(';') : '';
    if (key !== _drawnKey) {
      _drawnKey = key; _drawn = lv ? drawn : []; _drawnRev++;
      if (II.mapFx && II.mapFx.wake) II.mapFx.wake();
    }
  }

  // Half the touch target in map px: 44 real px on the touch build (its 1800-px layout is
  // scaled to the phone's screen), none on the desktop.
  function minHalf() {
    if (!(window.II && II.touch) || !mapCanvas || !mapW) return 0;
    const phone = Math.min(1, Math.max(screen.width, screen.height) / (window.innerWidth || 1800));
    const layoutPerMap = mapZoom * mapCanvas.getBoundingClientRect().width / mapW;
    return layoutPerMap > 0 ? 22 / (phone * layoutPerMap) : 0;
  }
  // The marker under a map-space point: the one whose box (grown to the touch target)
  // holds it, the nearest centre first.
  function markerAt(markers, mx, my) {
    const half = minHalf(), sx = imgDrawW / W, sy = imgDrawH / H;
    let best = null, bestD = Infinity;
    for (const m of markers || []) {
      if (!m.box) continue;
      let x0 = imgOffsetX + m.box[0] * sx, x1 = imgOffsetX + (m.box[2] + 1) * sx;
      let y0 = imgOffsetY + m.box[1] * sy, y1 = imgOffsetY + (m.box[3] + 1) * sy;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      x0 = Math.min(x0, cx - half); x1 = Math.max(x1, cx + half); y0 = Math.min(y0, cy - half); y1 = Math.max(y1, cy + half);
      if (mx < x0 || mx > x1 || my < y0 || my > y1) continue;
      const d = Math.hypot(mx - cx, my - cy);
      if (d < bestD) { bestD = d; best = m; }
    }
    return best;
  }

  /** A placed marker's box in map space { x0, y0, x1, y1 } (the order card at sea hangs under a fleet's), or null. */
  function mapBox(m) {
    if (!m || !m.box || !imgDrawW) return null;
    const sx = imgDrawW / W, sy = imgDrawH / H;
    return { x0: imgOffsetX + m.box[0] * sx, y0: imgOffsetY + m.box[1] * sy, x1: imgOffsetX + (m.box[2] + 1) * sx, y1: imgOffsetY + (m.box[3] + 1) * sy };
  }

  II.mapHosts = Object.assign(II.mapHosts || {}, {
    DIGITS,                                           // the count badge's pixel digits (the 3D map's badges, map3d-view.js)
    dressMarker,
    place,
    draw,
    markerAt,
    mapBox,
    // a marker's sprite in a state ({ selected, hovered }), and the markers the map's canvas last
    // showed ({ m, sp, x0, y0, st }, back to front) — for map-hover.js
    spriteOf,
    blitted: () => _blitted,
    stationedGalley,
    picketBoat,
    // the living map: the markers as last drawn ({ m, sp, x0, y0 }) and its revision; a marker's
    // look on the march
    drawn: () => _drawn,
    drawnRev: () => _drawnRev,
    walkSprite,
    // a side's look by owner key: { look, pal, map, standard, family, marines } (map-war.js)
    sideOf,
    // pure pieces, for map-war.js's and vignette-art.js's painters and the node mock-ups
    _lookOf: lookOf,
    _figure: figure,
    _coloursOf: coloursOf,
    // a hired band's look by its id ({ look, pal, map, cls, horse, camel }): the 3D map's escort (map3d-markers.js)
    hiredOf,
    _host: host,
    _fleet: fleet,
    _general: general,
    _admiral: admiral,
    _standard: standard,
    _grid: grid,
    _put: put,
    _rows: rows,
    _stamp: stamp,
    _finish: finish,
    _liveBits: liveBits,
    HEADS,
    CRESTS,
    SHIELDS,
    STANDARDS,
    GALLEYS,
    MERC_SLOTS,
  });
})();
