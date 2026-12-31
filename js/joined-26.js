// js/politics-scenes.js
// politics-scenes.js — each people's own council on the Politics screen (politics-ui.js): who stands in it, in the
// blocs' colours, and where they meet. Drawn at 220 × 112 art px, shown at a whole number of screen px each.
// II.politicsScenes.draw(canvas, people, blocs, o): blocs left to right,
// { id, share, color }; o.lit the bloc drawn bright (null: none), o.only a bloc pointed at. Returns the people in it, for pointing.
// In each the people stand or sit on something built for them, and the whole makes one shape; round them the place itself,
// lit by its own fires (the seats of office stand over the middle of its foot, so what matters is above and at the sides):
//   Rome      the Senate on its benches in the Curia: its frieze, Victory on her altar, the fasces, two tripods burning
//   Carthage  the Elders on the steps of Eshmun's temple, at dusk over the harbour: palms, braziers, a ship coming in
//   Arverni   the chiefs on the benches of the great hall: shields and the boar standard under the thatch, torches, trophies
//   Egypt     the court in painted rows on the temple gate, at night: obelisks before it, stars over it
//   Macedon   the phalanx at dawn before the camp: shields, helmets, a wood of pikes with its pennants
//   Parthia   the lords in the galleries of the king's iwan: glazed tiles, brick, lamps hung in the vault, the banners
//   Pontus    the court climbing the palace stairs above the sea: cypresses, braziers, the star and crescent hung out
(function () {
  const W = 220, H = 112;
  const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const BG = '#15110c';
  // c the bloc's colour, d its shade, l its light; s skin, h hair, w cloth, b bronze, o wood, k dark, i iron, r red hair, y fair hair
  const PAL = { s: '#d8a878', h: '#3a2616', w: '#e4d8bc', v: '#b8a884', b: '#c89838', o: '#7a5228', k: '#1c130a', i: '#a8b0b8', r: '#a8582c', y: '#a87828' };
  const SP = {
    senator: ['.hh.', '.ss.', 'wccw', 'wcdw', 'wcdw'],
    elder:   ['.cc.', '.cc.', '.ss.', '.hh.', 'cccc', 'cddc', 'cddc', 'dddd'],
    chief:   ['.ooo.', '.sss.', '.oso.', 'lbbbd', 'lcccd', 'lcccd', 'ccccc', 'cd.dc'],
    chiefR:  ['.rrr.', '.sss.', '.rsr.', 'lbbbd', 'lcccd', 'lcccd', 'ccccc', 'cd.dc'],
    chiefY:  ['.yyy.', '.sss.', '.ysy.', 'lbbbd', 'lcccd', 'lcccd', 'ccccc', 'cd.dc'],
    friend:  ['.kkk..', '.kss..', '.kks..', 'scccs.', 's.lcds', '..lcd.', '.wwww.', '.lccd.', '.s..s.', '.s...s'],
    hoplite: ['....cc....', '...iiii...', '..iiiiii..', '..iskksi..', '...ssss...', '...hhhh...', '...bbbb...', '.bbccccbb.', '.bclccccb.', 'bccccccccb', 'bclcbbclcb', 'bcccbbcccb', 'bccccccccb', '.bclccldb.', '.bbcdddbb.', '...bbbb...', '...s..s...', '...k..k...'],
    lord:    ['..c..', '.ccc.', '.sss.', '.hhh.', 'lcccd', 'lcccd', 'sbbbs', '.lcd.', '.w.w.', '.k.k.'],
    courtier: ['.cc..', '.ss..', '.hs..', '.ccc.', 'lcccb', 'lccd.', 'lccd.', 'lccd.', 'lccd.'],
  };
  SP.piker = (() => { const up = [[1, 5], [8, 0]], rows = []; for (let j = 0; j < 34; j++) rows.push([...Array(10)].map((_, i) => { const p = up.find(u => u[0] === i); return !p || j < p[1] ? '.' : j < p[1] + 4 ? 'i' : 'o'; }).join('')); return rows.concat(SP.hoplite); })();
  function sprite(g, name, x, y, col, flip, dim) {
    const rows = SP[name], w = rows[0].length;
    rows.forEach((r, j) => { for (let i = 0; i < w; i++) {
      const ch = r[flip ? w - 1 - i : i]; if (!ch || ch === '.') continue;
      let c = ch === 'c' ? col : ch === 'd' ? mix(col, '#000000', 0.35) : ch === 'l' ? mix(col, '#ffffff', 0.35) : PAL[ch];
      if (dim) c = mix(c, BG, dim);
      g.fillStyle = c; g.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1);
    } });
  }
  const px = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  /** A picture from rows of letters, each letter a colour of `pal`; '.' nothing. */
  const pic = (g, rows, pal, x, y) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') px(g, pal[r[i]], x + i, y + j, 1, 1); });

  // ── the things the places share ──
  const FIRE = { r: '#8a2a10', o: '#d4561c', y: '#f09a30', w: '#ffe08a' };
  /** A flame, three px wide, its foot at (x, y). */
  const fire = (g, x, y) => pic(g, ['.y.', 'yw.', 'oyo', 'ror'], FIRE, x, y - 4);
  /** A tripod or brazier on its stand: the bowl's left edge at x, its rim at y. */
  function brazier(g, x, y, leg) {
    pic(g, ['bbbbbbb', '.dbbbd.', '..ddd..'], { b: '#b8862e', d: '#7a5420' }, x, y);
    px(g, '#5a3c18', x + 3, y + 3, 1, leg); px(g, '#5a3c18', x + 1, y + 2 + leg, 1, 2); px(g, '#5a3c18', x + 5, y + 2 + leg, 1, 2); px(g, '#5a3c18', x + 1, y + 1 + leg, 5, 1);
    fire(g, x + 1, y); fire(g, x + 3, y - 1);
  }
  /** A torch in its iron ring on a post: the flame's foot at (x, y). */
  const torch = (g, x, y) => { px(g, '#4e3419', x + 1, y, 1, 6); px(g, '#2a2a2a', x, y + 2, 3, 1); fire(g, x, y); };
  /** A round shield, seven px across, its rim, its colour and its boss. */
  const shield = (g, x, y, c, rim) => pic(g, ['.rrrrr.', 'rcccccr', 'rccbccr', 'rcbbbcr', 'rccbccr', 'rcccccr', '.rrrrr.'], { r: rim || '#6a4a20', c, b: '#d8b048' }, x, y);
  /** A palm: its trunk from (x, y) up `h` px, leaning a little, its fronds round the top. */
  function palm(g, x, y, h) {
    for (let j = 0; j < h; j++) px(g, j % 3 ? '#4a3420' : '#5e4428', x + Math.round(Math.sin(j / h * 1.4) * 3), y - j, 2, 1);
    const tx = x + Math.round(Math.sin(1.4) * 3), ty = y - h;
    pic(g, ['..gg...gg..', '.g..gGg..g.', 'g...GGG...g', '...g.G.g...', '..g..g..g..', '.g...g...g.'], { g: '#2e4a24', G: '#3e6030' }, tx - 4, ty - 2);
  }
  /** A cypress, dark and narrow, from its foot (x, y) up `h` px. */
  const cypress = (g, x, y, h) => { for (let j = 0; j < h; j++) { const w = Math.max(1, Math.round(Math.sin(Math.min(1, j / h * 1.15) * Math.PI) * 3)); px(g, j % 4 ? '#1e3020' : '#263a26', x - w + 1, y - j, w * 2, 1); } px(g, '#3a2a18', x, y, 2, 3); };
  /** Bands of sky, top down: [[height, colour], …], across x … x + w. */
  const sky = (g, x, y, w, bands) => bands.reduce((at, [h, c]) => { px(g, c, x, at, w, h); return at + h; }, y);
  /** A few stars, the same every time. */
  const stars = (g, x, y, w, h, n) => { for (let i = 0; i < n; i++) px(g, i % 4 ? '#8a8a9a' : '#d8d4c0', x + (i * 53 + 11) % w, y + (i * 29 + 5) % h, 1, 1); };

  // the Arverni's benches, under the tie beam: [y, half its width]
  const ROWS_GAUL = [[36, 60], [50, 86], [64, 98], [78, 98], [92, 98]];

  // ── where they stand, and what stands behind them. key: what orders them from the left bloc to the right one ──
  const SCENES = {
    rome: {
      sprite: 'senator',
      back(g) {
        // the Curia's wall: its frieze, pilasters at the corners, the fasces between them, wreaths of laurel
        px(g, '#211a12', 0, 0, 220, 112);
        for (let r = 0; r < 8; r++) for (let c = 0; c < 12; c++) { const x = c * 19 - (r % 2) * 9, y = 7 + r * 13;
          px(g, '#251d14', x + 1, y + 1, 18, 12); px(g, (r + c) % 2 ? '#2b2117' : '#282419', x + 6, y + 4, 8, 6); }
        px(g, '#3c3224', 0, 0, 220, 4); px(g, '#4c4030', 0, 4, 220, 1); for (let x = 1; x < 220; x += 3) px(g, '#2a2218', x, 5, 2, 2);
        [3, 33, 183, 213].forEach(x => { px(g, '#30281c', x, 7, 4, 60); px(g, '#3e3426', x, 7, 1, 60); px(g, '#3e3426', x - 1, 7, 6, 2); });
        [[17, 10], [199, 10]].forEach(([x, y]) => { px(g, '#6a4824', x, y, 3, 22); px(g, '#8a6230', x, y, 1, 22); px(g, '#3a2614', x, y + 7, 3, 1); px(g, '#3a2614', x, y + 15, 3, 1); pic(g, ['.ii', 'iii', '.ii'], { i: '#a8b0b8' }, x + 2, y + 1); });
        [[46, 9], [167, 9]].forEach(([x, y]) => pic(g, ['.gGg.', 'g...g', 'G...G', 'g...g', '.g.g.', '..r..'], { g: '#3e6030', G: '#5a7a38', r: '#8a2a24' }, x, y));
        // Victory on her altar, gilded, wings spread, over the benches
        pic(g, ['ww.....ww', '.www.www.', '..wwbww..', '....b....', '...bbb...'], { w: '#d8b048', b: '#b8862e' }, 106, 0);
        [58, 67, 76, 85, 94, 103].forEach((r, i) => { for (let a = 0; a <= 180; a += 0.4) px(g, i % 2 ? '#3a3226' : '#443a2c', 110 + r * Math.cos(a * Math.PI / 180), 110 - r * Math.sin(a * Math.PI / 180), 1, 1); });
        brazier(g, 7, 62, 12); brazier(g, 206, 62, 12);
      },
      seats() { const out = []; [63, 72, 81, 90, 99].forEach(r => { const n = Math.round(Math.PI * r / 7.6); for (let i = 0; i <= n; i++) { const a = 180 - 180 * i / n; out.push({ x: 110 + r * Math.cos(a * Math.PI / 180) - 2, y: 107 - r * Math.sin(a * Math.PI / 180) - 2, key: -a }); } }); return out; },
    },
    carthage: {
      sprite: 'elder',
      back(g) {
        // dusk over the harbour: the sky, the sun going down, the sea with a ship coming in, palms on either side
        sky(g, 0, 0, 220, [[5, '#251b2c'], [6, '#33212f'], [6, '#47292f'], [6, '#5e322c'], [5, '#7a4028']]);
        pic(g, ['..ooo..', '.ooyoo.', 'ooyyyoo'], { o: '#d86a2a', y: '#f0a040' }, 24, 25);
        sky(g, 0, 28, 220, [[2, '#2e4a5c'], [3, '#24404f'], [4, '#1d3443']]);
        for (let x = 20; x < 34; x += 3) px(g, '#c87a3a', x, 29 + (x % 2), 2, 1);
        pic(g, ['....s....', '...sss...', '..sssss..', '.sssssss.', '....m....', 'hhhhhhhhh', '.hhhhhhh.'], { s: '#d8c8a0', m: '#5a3c20', h: '#3a2414' }, 186, 23);
        palm(g, 20, 72, 50); palm(g, 197, 72, 46);
        // the temple at the top of its sixty steps: columns, a flat roof, Tanit's sign over the door
        px(g, '#4a3e2c', 78, 1, 64, 3); px(g, '#8a2a24', 78, 1, 64, 1); for (let x = 79; x < 142; x += 4) px(g, '#5a4c36', x, 4, 2, 1);
        px(g, '#5a4c36', 80, 4, 60, 2); px(g, '#231b12', 86, 6, 48, 13);
        [82, 92, 102, 114, 124, 134].forEach(x => { px(g, '#5a4c36', x, 6, 4, 13); px(g, '#6a5a40', x, 6, 1, 13); });
        px(g, '#b88a34', 109, 8, 2, 2); px(g, '#b88a34', 107, 11, 6, 1); px(g, '#b88a34', 109, 12, 2, 2); px(g, '#b88a34', 108, 14, 4, 2);
        for (let k = 0; k < 7; k++) { const w = 74 + k * 24, y = 19 + k * 13; px(g, k % 2 ? '#342b1e' : '#3c3223', 110 - w / 2, y, w, 13); px(g, '#4e4230', 110 - w / 2, y, w, 1); px(g, '#28201a', 110 - w / 2, y + 12, w, 1); }
        brazier(g, 70, 12, 4); brazier(g, 143, 12, 4);
      },
      seats() { const out = []; for (let k = 0; k < 7; k++) { const w = 68 + k * 24, n = Math.floor(w / 6.6); for (let i = 0; i < n; i++) out.push({ x: 110 - w / 2 + i * w / n + 1, y: 22 + k * 13, key: (i + 0.5) / n }); } return out; },
    },
    gaul: {
      sprite: 'chief',
      back(g) {
        // the great hall cut open at its gable, lit from the hearth in its middle (behind the seats of office): its plank
        // wall in steps of the fire's light, the thatch on its rafters, a bench under every row
        const hall = (x, y) => y >= 8 && Math.abs(x - 110) < Math.min(104, (y - 6) * 2.6);
        const LIGHT = ['#5a3c1c', '#4a3218', '#3c2914', '#30210f', '#261a0c'];
        for (let y = 8; y < 110; y++) for (let x = 6; x < 214; x++) {
          if (!hall(x, y)) continue;
          const d = Math.hypot((x - 110) * 0.7, (y - 112) * 1.2), k = Math.min(4, Math.floor(d / 22));
          px(g, (x - 2) % 9 === 0 ? mix(LIGHT[k], '#000000', 0.3) : LIGHT[k], x, y, 1, 1);
        }
        for (let j = 0; j < 52; j++) { const x = j * 2.1; [-1, 1].forEach(m => { const at = m < 0 ? 110 - x - 3 : 110 + x; px(g, '#6a5530', at, 5 + j * 0.8, 3, 2); px(g, j % 3 ? '#54431f' : '#5e4c26', at, 7 + j * 0.8, 3, 5); px(g, j % 4 ? '#43351a' : '#382b14', at, 12 + j * 0.8, 3, 2); }); }
        for (let k = 0; k < 7; k++) { px(g, '#7a5228', 103 + k, k, 2, 2); px(g, '#7a5228', 115 - k, k, 2, 2); }
        // under the ridge: the smoke going out, the king-post with the boar standard of the Arverni, the tie beam hung with shields
        for (let y = 8; y < 26; y++) px(g, '#5a4a3a', 110 + Math.round(Math.sin(y / 3) * 2), y, 1, 1);
        px(g, '#4e3419', 108, 9, 3, 16);
        pic(g, ['..bbbbbb...', '.bbbbbbbbt.', 'bbkbbbbbbbt', '.bbbbbbbb..', '..b.b..b.b.'], { b: '#c89838', k: '#3a2614', t: '#f0d070' }, 104, 9);
        px(g, '#5a3c1e', 66, 24, 88, 3); px(g, '#7a5228', 66, 24, 88, 1); px(g, '#3a2614', 66, 26, 88, 1);
        [[69, '#7a2a1c'], [81, '#2a4a6a'], [93, '#3a5a2a'], [120, '#7a5a1c'], [132, '#5a2a5a'], [144, '#2a5a5a']].forEach(([x, c]) => { px(g, '#3a2614', x + 3, 27, 1, 1); shield(g, x, 28, c); });
        // the posts at the walls: a torch, the antlers and a carnyx hung on each
        [[5, 48], [211, 48]].forEach(([x, y]) => {
          px(g, '#4e3419', x, y, 5, 62); px(g, '#6a4824', x, y, 1, 62); for (let j = y + 6; j < 106; j += 10) { px(g, '#8a6230', x + 1, j, 3, 1); px(g, '#8a6230', x + 2, j + 2, 1, 3); }
          torch(g, x + 1, y + 6);
          pic(g, ['a.a.a', '.aaa.', '..a..'], { a: '#c8b890' }, x, y + 20);
        });
        pic(g, ['bb.....', '.b.....', '.bbbbbb', '..b...b'], { b: '#b8862e' }, 12, 64); pic(g, ['.....bb', '.....b.', 'bbbbbb.', 'b...b..'], { b: '#b8862e' }, 201, 64);
        // the floor strewn with rushes
        for (let x = 12; x < 208; x++) px(g, x % 5 ? '#4a3a1c' : '#6a5428', x, 108 + (x % 3 ? 0 : 1), 1, 1);
        ROWS_GAUL.forEach(([y, w]) => {
          px(g, '#7a5428', 110 - w, y + 8, w * 2, 1); px(g, '#4e3418', 110 - w, y + 9, w * 2, 2); px(g, '#2e1e0d', 110 - w, y + 11, w * 2, 1);
          for (let x = 110 - w + 6; x < 110 + w - 4; x += 24) px(g, '#2e1e0d', x, y + 11, 2, 3);
          for (let x = 110 - w + 3; x < 110 + w - 2; x += 8) px(g, '#c8a048', x, y + 9, 1, 1);
        });
      },
      seats() { const out = []; ROWS_GAUL.forEach(([y, w], r) => { const n = Math.floor((w - 2) * 2 / 8); for (let i = 0; i < n; i++) out.push({ x: 110 - w + 1 + (i + 0.5) * (w - 1) * 2 / n - 2.5, y, key: (i + 0.5) / n, as: ['chief', 'chiefR', 'chiefY', 'chiefR'][(i * 3 + r * 2) % 4] }); }); return out; },
    },
    egypt: {
      sprite: 'friend',
      back(g) {
        // night over the temple: the sky between the towers, its stars, the moon
        sky(g, 0, 0, 220, [[10, '#141a30'], [10, '#1a2038'], [10, '#252640'], [8, '#2e2a40']]); stars(g, 64, 1, 92, 26, 24);
        pic(g, ['.mm', 'm..', 'm..', '.mm'], { m: '#e0dcc0' }, 150, 4);
        // the temple gate: two sloping towers under a hollow cornice, flag masts, the winged sun over the door.
        // The court stands on their faces in painted rows, as on the gates at Edfu and Philae, walking in to the king
        [[0, 1], [220, -1]].forEach(([o, m]) => {
          const at = (c, x, y, w, h) => px(g, c, m > 0 ? x : 220 - x - w, y, w, h);
          [18, 44].forEach((x, i) => { at('#6a4824', x, 0, 1, 14); at(i ? '#2c5a7c' : '#8a3a24', x + 1, 1, 7, 2); at(i ? '#2c5a7c' : '#8a3a24', x + 1, 3, 4, 1); });
          for (let y = 14; y < 111; y++) { const a = 2 + (110 - y) * 0.07, b = 62 - (110 - y) * 0.04; at('#40341f', a, y, b - a, 1); at('#5c4a2c', a, y, 1, 1); at(y % 4 < 2 ? '#c89838' : '#2c5a7c', a + 1, y, 1, 1); at('#2e2516', b - 1, y, 1, 1); }
          at('#6a5634', 6, 9, 54, 2); at('#54432a', 7, 11, 52, 2); at('#6a5634', 8, 13, 50, 1); for (let x = 8; x < 58; x += 4) at(x % 8 ? '#8a3a24' : '#2c5a7c', x, 11, 2, 2);
          for (let r = 0; r < 7; r++) { const y = 32 + r * 13; at('#6a5634', 2 + (110 - y) * 0.07 + 1, y, 60 - (110 - y) * 0.11 - 2, 1); }
        });
        px(g, '#40341f', 59, 34, 102, 16); px(g, '#6a5634', 57, 29, 106, 2); px(g, '#54432a', 59, 31, 102, 2); px(g, '#6a5634', 60, 33, 100, 1); for (let x = 61; x < 160; x += 4) px(g, (x - 61) % 8 ? '#8a3a24' : '#2c5a7c', x, 31, 2, 2);
        [[26, '#3a7aa0', 38], [22, '#c89838', 40], [15, '#a8482c', 42]].forEach(([w, c, y], k) => { for (let i = 0; i < w; i++) { const yy = y + (i > w - 6 ? 1 : 0), cc = i % 4 === 3 ? mix(c, '#000000', 0.35) : c; px(g, cc, 105 - i, yy, 1, 2); px(g, cc, 114 + i, yy, 1, 2); } });
        px(g, '#c04a28', 107, 37, 6, 8); px(g, '#c04a28', 106, 38, 8, 6); px(g, '#e07040', 108, 38, 2, 2);
        // the two obelisks before the gate, their tops gilded
        [65, 151].forEach(x => { pic(g, ['..g..', '.ggG.', 'gggGG'], { g: '#e0b850', G: '#b8862e' }, x - 1, 6); px(g, '#8a7656', x, 9, 4, 44); px(g, '#a89070', x, 9, 1, 44); px(g, '#6a5a40', x + 3, 9, 1, 44); for (let y = 12; y < 52; y += 4) px(g, '#5a4a34', x + 1, y, 2, 2); });
      },
      seats() { const out = []; [0, 1].forEach(sd => { for (let r = 0; r < 7; r++) { const y = 22 + r * 13, a = 4 + (110 - y) * 0.07, b = 61 - (110 - y) * 0.04, n = 6; for (let i = 0; i < n; i++) { const x = a + (i + 0.5) * (b - a) / n - 3; out.push({ x: sd ? 214 - x : x, y, key: sd ? 2 - i / 10 - r / 1000 : i / 10 + r / 1000, flip: !!sd }); } } }); return out; },
    },
    macedon: {
      sprite: 'hoplite',
      back(g) {
        // dawn behind the camp: the sky, the hills, the tents, then the dark of the ranks and the ground they stand on
        sky(g, 0, 0, 220, [[7, '#1e1a28'], [7, '#2a2030'], [6, '#3e2a30'], [6, '#5a3428'], [5, '#7a4626'], [4, '#9a5a2a']]);
        for (let x = 0; x < 220; x++) { const h = 6 + Math.round(4 * Math.sin(x / 17) + 3 * Math.sin(x / 7 + 1)); px(g, '#2a2018', x, 35 - h, 1, h + 3); }
        [[24, '#6a5434'], [62, '#5e4a2e'], [150, '#6a5434'], [190, '#5e4a2e']].forEach(([x, c]) => pic(g, ['...t...', '..ttt..', '.ttdtt.', 'tttdttt'], { t: c, d: '#2a1e12' }, x, 31));
        px(g, '#1a1610', 11, 38, 198, 66); px(g, '#2e2c1a', 0, 104, 220, 8); px(g, '#3c3a22', 0, 104, 220, 1); for (let i = 0; i < 44; i++) px(g, i % 3 ? '#3c3a22' : '#23210f', (i * 37) % 220, 106 + (i * 13) % 5, 3, 1);
        [5, 214].forEach(x => { px(g, '#7a5228', x, 14, 2, 92); px(g, '#c89838', x - 3, 8, 8, 6); px(g, '#c89838', x - 2, 7, 6, 8); px(g, '#f0d070', x - 1, 9, 4, 4); [[0, -4, 2, 2], [0, 8, 2, 2], [-6, 2, 2, 2], [6, 2, 2, 2], [-4, -2, 1, 1], [5, -2, 1, 1], [-4, 7, 1, 1], [5, 7, 1, 1]].forEach(([a, b, w, h]) => px(g, '#c89838', x + a, 9 + b, w, h)); px(g, '#6a2f7a', x - 3, 20, 8, 12); px(g, '#8a4a9a', x - 3, 20, 8, 1); px(g, '#c89838', x - 1, 24, 4, 3); });
      },
      // the pennants on the taxiarchs' pikes, over the wood of pikes
      front(g) { [3, 8, 13].forEach(i => { const x = 11.5 + i * 11 + 2; pic(g, ['ppppp', 'pppp.', 'ppp..'], { p: i === 8 ? '#c89838' : '#7a3a8a' }, x, 3); }); },
      seats() { const out = []; for (let r = 0; r < 4; r++) for (let i = 0; i < 18; i++) out.push({ x: 11.5 + i * 11, y: r ? 35 + r * 17 : 1, key: i + r / 100, as: r ? null : 'piker', h: r ? 0 : 42 }); return out; },
    },
    parthia: {
      sprite: 'lord',
      back(g) {
        // the king's palace: one great vault open to the court (an iwan), and either side of it five floors of arched galleries
        [[0, 56], [164, 56]].forEach(([x0]) => {
          px(g, '#4a3a26', x0, 13, 56, 98); for (let y = 15; y < 111; y += 3) px(g, '#423322', x0, y, 56, 1);
          for (let x = x0 + 1; x < x0 + 54; x += 7) { px(g, '#5e4a30', x, 10, 5, 3); px(g, '#5e4a30', x + 1, 8, 3, 2); } px(g, '#6a5436', x0, 13, 56, 1);
          for (let r = 0; r < 5; r++) for (let b = 0; b < 4; b++) { const x = x0 + b * 14, y = 17 + r * 19; px(g, '#1d1510', x + 1, y + 2, 12, 14); px(g, '#1d1510', x + 2, y + 1, 10, 1); px(g, '#1d1510', x + 4, y, 6, 1); px(g, '#6a5436', x + 2, y, 2, 1); px(g, '#6a5436', x + 10, y, 2, 1); px(g, '#6a5436', x + 4, y - 1, 6, 1); px(g, '#5e4a30', x, y + 2, 1, 14); px(g, '#7a6240', x, y + 3, 1, 1); px(g, '#6a5436', x, y + 16, 14, 1); px(g, '#2c4a6a', x, y + 17, 14, 1); }
        });
        // the banners of the great houses on the parapets
        [[24, '#8a2a24'], [192, '#2c4a7a']].forEach(([x, c]) => { px(g, '#7a5228', x, 0, 1, 10); pic(g, ['cccc', 'cbcc', 'cccc', 'c..c'], { c, b: '#e0b850' }, x + 1, 1); });
        px(g, '#54422a', 56, 5, 108, 106); px(g, '#6a5436', 56, 5, 108, 1); for (let x = 57; x < 160; x += 8) { px(g, '#665034', x, 2, 6, 3); px(g, '#665034', x + 2, 0, 2, 2); }
        px(g, '#2c5a8a', 56, 6, 108, 2); for (let x = 58; x < 162; x += 4) px(g, '#d8c890', x, 6, 1, 1);
        px(g, '#6a5436', 56, 5, 2, 106); px(g, '#3a2d1c', 162, 5, 2, 106);
        for (let y = 8; y < 111; y++) for (let x = 60; x < 160; x++) {
          const dx = x - 109.5, dy = Math.min(0, y - 58), d = Math.hypot(dx, dy), k = y < 58 ? Math.floor(Math.atan2(-dy, dx) * 180 / Math.PI / 9) : Math.floor((y - 58) / 7);
          if (d < 43) px(g, '#1a1522', x, y, 1, 1); else if (d < 45) px(g, '#b88a44', x, y, 1, 1); else if (d < 49) px(g, k % 2 ? '#8a4a2c' : '#2c5a8a', x, y, 1, 1);
        }
        for (let r = 0; r < 4; r++) for (let i = -4 + r; i <= 4 - r; i++) px(g, '#3e3560', 109 + i * 9, 46 - r * 8, 2, 2);
        // lamps hung in the vault on their chains
        [[92, 34], [109, 28], [127, 34]].forEach(([x, y]) => { for (let j = 16; j < y; j += 2) px(g, '#6a5436', x + 1, j, 1, 1); pic(g, ['bbb', '.b.'], { b: '#c89838' }, x, y); fire(g, x, y); });
        [60, 154].forEach(x => { px(g, '#8a4a2c', x, 14, 6, 6); px(g, '#b88a44', x + 2, 16, 2, 2); });
      },
      seats() { const out = []; [0, 1].forEach(sd => { for (let r = 0; r < 5; r++) for (let i = 0; i < 8; i++) { const u = Math.floor(i / 2) * 14 + (i % 2 ? 8 : 2); out.push({ x: sd ? 215 - u : u, y: 23 + r * 19, key: sd ? 2 - i / 10 - r / 1000 : i / 10 + r / 1000, flip: !!sd }); } }); return out; },
    },
    pontic: {
      sprite: 'courtier',
      back(g) {
        // the sea behind the palace, the evening over it, the cypresses of the gardens on the terraces
        sky(g, 0, 0, 220, [[8, '#1e2034'], [8, '#272638'], [7, '#3a2e3c'], [6, '#5a3a3a'], [4, '#7a4a34']]);
        sky(g, 0, 33, 220, [[2, '#3a5a6a'], [4, '#2a4656'], [6, '#203a48'], [67, '#1a2e3a']]);
        for (let i = 0; i < 18; i++) px(g, '#4a6a78', (i * 41 + 7) % 60 + (i % 2 ? 160 : 0), 36 + (i * 7) % 12, 3, 1);
        cypress(g, 14, 64, 34); cypress(g, 34, 52, 26); cypress(g, 205, 64, 34); cypress(g, 185, 52, 26);
        // the palace, a Greek front on a Persian terrace: the court climbs to it by the double stair, as at Persepolis
        [[0, 1], [220, -1]].forEach(([o, m]) => {
          const at = (c, x, y, w, h) => px(g, c, m > 0 ? x : 220 - x - w, y, w, h);
          for (let f = 3; f >= 0; f--) for (let i = 0; i < 9; i++) { const y = 108 - f * 15 - i * 3; at(f % 2 ? '#3c2f26' : '#4a3a2e', i * 7, y, 7, 112 - y); at('#80684e', i * 7, y, 7, 1); at('#5c4a3a', i * 7, y + 1, 7, 1); at('#2a2019', i * 7 + 6, y + 2, 1, 2); }
        });
        // the terrace between the stairs, its carved rosettes
        px(g, '#4a3a2e', 63, 39, 94, 73); px(g, '#80684e', 60, 37, 100, 2); px(g, '#5c4a3a', 62, 39, 96, 1); for (let x = 67; x < 156; x += 7) { px(g, '#7a5c34', x, 43, 2, 2); px(g, '#5c4a3a', x - 1, 43, 1, 2); px(g, '#5c4a3a', x + 2, 43, 1, 2); px(g, '#5c4a3a', x, 42, 2, 1); px(g, '#5c4a3a', x, 45, 2, 1); } px(g, '#352920', 63, 47, 94, 1);
        for (let j = 0; j < 12; j++) { const w = j * 4.2 + 2; px(g, '#8a3a24', 110 - w, 1 + j, w * 2, 1); if (j > 2) { const v = (j - 2) * 4.2 - 3; px(g, '#5a4838', 110 - v, 1 + j, v * 2, 1); } }
        px(g, '#8a745c', 60, 13, 100, 1); px(g, '#5a4838', 62, 14, 96, 3); for (let x = 65; x < 156; x += 8) px(g, '#2c5a7c', x, 14, 3, 3);
        px(g, '#20170f', 64, 17, 92, 20); [65, 78, 91, 121, 134, 147].forEach(c => { px(g, '#8a745c', c, 17, 8, 2); px(g, '#6a5644', c + 1, 19, 6, 16); px(g, '#8a745c', c + 2, 19, 1, 16); px(g, '#584636', c + 5, 19, 1, 16); px(g, '#8a745c', c, 35, 8, 2); });
        // the kings' banners hung between the columns, the star and crescent on each
        [73, 86, 129, 142].forEach(x => pic(g, ['pppp', 'pyyp', 'pppp', 'pypp', 'pppp', 'p..p'], { p: '#5a2a6a', y: '#e0b850' }, x + 1, 19));
        px(g, '#7a5228', 103, 20, 14, 17); px(g, '#4e3419', 104, 21, 12, 16); px(g, '#7a5228', 109, 21, 2, 16); px(g, '#c89838', 107, 28, 1, 2); px(g, '#c89838', 112, 28, 1, 2);
        // the star and crescent, the kings' own badge
        px(g, '#e0b850', 106, 9, 2, 1); px(g, '#e0b850', 112, 9, 2, 1); px(g, '#e0b850', 106, 10, 8, 1); px(g, '#e0b850', 107, 11, 6, 1); px(g, '#f4dc88', 109, 7, 2, 2);
        brazier(g, 59, 30, 4); brazier(g, 154, 30, 4);
      },
      seats() { const out = []; [0, 1].forEach(sd => { for (let f = 0; f < 4; f++) for (let i = 0; i < 9; i++) { const x = i * 7 + 1; out.push({ x: sd ? 215 - x : x, y: 99 - f * 15 - i * 3, key: sd ? 2 - i / 10 - f / 1000 : i / 10 + f / 1000, flip: !!sd }); } }); return out; },
    },
  };

  // (the last few as painted: it is asked for at each opening, resize and change of the panel, px by px every time, and is mostly the same)
  const _kept = new Map();
  function draw(cv, who, blocs, o) {
    const key = [who, o.lit || '', o.only || '', blocs.map(b => b.id + ',' + b.share + ',' + b.color).join(';')].join('|');
    let k = _kept.get(key);
    if (!k) {
      const c = document.createElement('canvas');
      _kept.set(key, k = { c, people: paint(c, who, blocs, o) });
      if (_kept.size > 8) _kept.delete(_kept.keys().next().value);
    }
    cv.width = W; cv.height = H;
    cv.getContext('2d').drawImage(k.c, 0, 0);
    return k.people;
  }
  function paint(cv, who, blocs, o) {
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), S = SCENES[who], seats = S.seats().sort((a, b) => a.key - b.key), sum = blocs.reduce((s, b) => s + b.share, 0);
    let k = 0, up = 0;
    blocs.forEach(b => { up += b.share / sum * seats.length; for (; k < Math.round(up) && k < seats.length; k++) seats[k].bloc = b; });
    seats.forEach(s => { if (!s.bloc) s.bloc = blocs[blocs.length - 1]; });
    S.back(g);
    seats.slice().sort((a, b) => a.y - b.y).forEach(s => {
      const on = o.only ? o.only === s.bloc.id : o.lit === s.bloc.id;
      sprite(g, s.as || S.sprite, s.x, s.y, s.bloc.color, s.flip, on ? 0 : o.only ? 0.8 : 0.5);
    });
    if (S.front) S.front(g);
    const w = SP[S.sprite][0].length, h = SP[S.sprite].length;
    return seats.map(s => ({ id: s.bloc.id, x: s.x + w / 2, y: s.y + (s.h || h / 2) }));
  }
  II.politicsScenes = { draw, W, H };
})();

;
// js/politics-ui.js
// ── POLITICS UI — the screen ─────────────────────────────────────────────────
// docs/features/Implemented/politics-council.md (its mock-up and rounds: docs/mockups/politics-council/). One screen for every council,
// in its own words (politics.say), the general's page's bones (css/generals.css .gen-grp, .gen-row):
//   the hall   the council's own scene (politics-scenes.js): who stands in it in the blocs' colours, the seats of office
//              in front with who holds them; a wing either side — the promise and the last terms, an empty seat, the
//              favour's buttons — and, choosing, the commanders, what choosing does, the promise and the choice itself
//   the blocs  two pairs of rivals face to face: standing (its 20 and 70 on the bar, next turn's change), what it gives
//              in office and how much of it you have, what its standing brings, its two buttons
// Choosing who governs is this screen (politics-ui-appoint.js: the sitting, the favour, the gathering and its verdict).
// The promises are politics-promises.js; the rules politics*.js; every change goes through actions.*. Few words: each
// figure once, a rule behind its ?. The card is scaled to the window, never scrolled: the chamber over the blocs, beside
// them where the window is short and wide, and on a phone a layout of its own (fit()).
// Also here: the topbar button and its coin; the story's button and rows for the Events panel's Story tab (storyParts).
// ─────────────────────────────────────────────────────────────────────────────

window.politicsUi = window.politicsUi || {};

(function () {
  const esc = s => escapeHtml(String(s == null ? '' : s));
  const ico = (g, cls) => '<span class="roman-ico roman-ico--' + (g || politics.glyph()) + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
  const help = (html, label) => (II.help && II.help.mark) ? II.help.mark(html, label) : '';
  const PC = (k, d) => (window.POLITICS_CONSTANTS && POLITICS_CONSTANTS[k] != null) ? POLITICS_CONSTANTS[k] : d;
  const W = (k, vars) => politics.say(k, vars);
  const P = () => (typeof G !== 'undefined' && G && G.politics) || null;
  const has = () => !!(window.politics && politics.hasCouncil && politics.hasCouncil());
  const table = () => (window.politics && politics.factionTable) ? politics.factionTable() : {};
  const MINUS = '−';
  const sg = n => (n > 0 ? '+' : n < 0 ? MINUS : '±') + Math.abs(n);
  const sg1 = n => (n > 0 ? '+' : n < 0 ? MINUS : '±') + String(Math.round(Math.abs(n) * 10) / 10);
  const turns = n => n + (n === 1 ? ' turn' : ' turns');
  const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);

  // ── commanders and skills ──────────────────────────────────────────────────
  function skillOf(id) {
    const trees = [typeof GENERAL_SKILL_TREE !== 'undefined' ? GENERAL_SKILL_TREE : null, typeof NAVAL_SKILL_TREE !== 'undefined' ? NAVAL_SKILL_TREE : null];
    for (const tr of trees) { const n = tr && tr.find(x => x && x.id === id); if (n) return { id, name: n.name || id, glyph: n.glyph || 'sol' }; }
    return { id, name: id, glyph: 'sol' };
  }
  const playerGens = () => (typeof playerGenerals === 'function') ? playerGenerals() : Object.values((G && G.generals) || {}).filter(g => g && g.id && !g.faction);
  const src = g => (g && II.portraits && II.portraits.src ? II.portraits.src(g) : '');
  /** A commander's short name: a Roman's nomen (Pompeius), anyone else's own (Hanno); more of it when two would share it. */
  const _base = name => { const n = String(name || '').trim().split(/\s+of\s+/i)[0].split(/\s+/); return II.utils.playerKey() === 'rome' ? n[n.length - 1] : n[0]; };
  const short = g => { const name = (g && g.name) || ''; return playerGens().filter(x => _base(x.name) === _base(name)).length > 1 ? String(name).trim().split(/\s+of\s+/i)[0] : _base(name); };
  /** The Story tab's bust (events-story.js). */
  function polBust(g, cls) {
    return '<span class="pol-bust' + (cls ? ' ' + cls : '') + '"' + (g ? ' title="' + esc(g.name) + '"' : '') + '>' + (src(g) ? '<img src="' + src(g) + '" alt="">' : '') + '</span>';
  }

  // ── the council as it stands now ───────────────────────────────────────────
  /** What a money effect comes to now: city income by each share (the income's own chain, the council's ledger swapped for
   *  one key), trade by the pacts' income; whether there are pacts or agents at all. */
  function money() {
    const keep = politics.activeModifiers, tb = table(), city = {};
    const at = m => { politics.activeModifiers = () => ({ cityIncomeMult: m }); if (typeof markIncomeDirty === 'function') markIncomeDirty(); const v = calculateIncomeBreakdown().gross; return v; };
    try {
      const base = at(1);
      [...new Set(Object.keys(tb).map(k => (tb[k].modifiers || {}).cityIncomeMult).filter(Boolean))].forEach(m => { city[m] = at(m) - base; });
    } catch (e) { /* the income is not ready yet: the % alone */ }
    politics.activeModifiers = keep;
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
    const partners = II.diplomacy && II.diplomacy.tradePartners ? II.diplomacy.tradePartners() : [];
    const trade = partners.reduce((s, f) => s + (II.diplomacy.tradeIncome ? II.diplomacy.tradeIncome(f) : 0), 0);
    return { city, trade, pacts: partners.length, agents: II.espionage && II.espionage.list ? II.espionage.list().length : 0 };
  }
  function nextIn() {
    const p = P(), cad = PC('senateCadenceTurns', 5), first = PC('senateFirstTurn', 6), turn = (G && G.turn) || 1;
    let next = turn < first ? first : turn + ((cad - ((turn - first) % cad)) % cad);
    if (next === turn && p.lastSenateTurnHandled === turn) next = turn + cad;
    return Math.max(0, next - turn);
  }
  /** Everything the screen draws, read once a draw. */
  function snap() {
    const p = P(), tbl = table(), style = politics.style(), sup = politics.protegeSupport ? politics.protegeSupport() : {};
    const blocs = Object.keys(tbl).map(id => {
      const f = tbl[id], raw = (p.influence && p.influence[id]) || 0, d = 50 - raw;
      return {
        id, f, label: f.label, glyph: f.glyph || politics.glyph(), stance: f.stance || '', mods: f.modifiers || {}, course: f.course || '', gift: f.gift || null,
        wants: ((f.eligibility && f.eligibility.perkAny) || []).map(skillOf), inf: politics.influenceOf(id), raw,
        drift: Math.abs(d) <= PC('influenceDriftSnap', 0.5) ? d : d * PC('influenceDriftPct', 0.04),
        upkeep: style === 'favour' && p.consuls && p.consuls.factionId === id ? -PC('favourUpkeep', 1) : 0, lobby: sup[id] || null,
        cd: (p.cooldowns && p.cooldowns[id]) || 0, pcd: (p.patronage && p.patronage[id]) || 0, courtCost: politics.courtCost(id),
        courtBlock: politics.patronageBlock(id, 'court'), denBlock: politics.patronageBlock(id, 'denounce'), rival: politics.rivalOf(id),
        favourBlock: style === 'favour' ? politics.favourBlock(id) : null,
      };
    });
    const gens = playerGens().map(g => ({ id: g.id, name: g.name, level: g.level || 1, g, skills: (g.skills || []).map(skillOf) }));
    const c = p.consuls && tbl[p.consuls.factionId] ? p.consuls : null;
    const gone = c && c.gone && !c[c.gone.seat] ? c.gone : null;
    const st = window.politicsArcs && politicsArcs.story ? politicsArcs.story() : null, needs = st && st.next ? st.next.needs || [] : [];
    return {
      turn: G.turn || 1, style, glyph: politics.glyph(), blocs, gens, mode: p.mode,
      office: c ? Object.assign({}, c, { strength: politics.officeStrength() }) : null,
      dead: gone ? { name: gone.name, seat: gone.seat === 'civil' ? 'seat2' : 'seat1', turn: gone.turn, died: gone.died } : null,
      kingAlone: !!p.kingAlone, vacancy: p.interregnumTurnsLeft || 0, vacancyActive: politics.vacancyActive(),
      nextIn: nextIn(), moveIn: politics.favourMoveIn(), suspendedBy: politics.suspendedBy(), history: (p.history || []).slice(0, 3), money: money(),
      story: { title: st ? st.title : '', needs: needs.map(x => ({ id: Object.keys(tbl).find(k => tbl[k].label === String(x.label).replace(/^or /, '')), at: x.at })).filter(x => x.id) },
    };
  }

  // ── the screen's state: choosing (politics-ui-appoint.js), filling a seat ──
  /** { choosing, kind (election | favour | gathering), locked, sel, seats, seat, refuse, verdict, fill } */
  const S = politicsUi._st = politicsUi._st || { choosing: false };
  let D = null;
  const bloc = id => D.blocs.find(b => b.id === id);
  const gen = id => D.gens.find(g => g.id === id) || null;
  const choosing = () => !!S.choosing && !S.verdict;
  const fitOf = (g, b) => (g && b && g.skills.find(s => b.wants.some(w => w.id === s.id))) || null;
  const oneSeat = () => D.style === 'assembly';
  const seatsOf = () => (oneSeat() ? ['seat1'] : ['seat1', 'seat2']);
  // Plainer buttons than the councils' own words ("Estate", "Buy", "Arraign"): what you hand over, or do to them.
  const VERB = { carthage: ['Bribe', 'Accuse'], egypt: ['Give land'], macedon: ['Give land', 'Rebuke'] };
  const SKIP = { rome: 'Name no consuls', carthage: 'Name no Suffetes', parthia: 'Rule alone', egypt: 'Hear no one', pontic: 'Rule alone' };
  const pk = () => II.utils.playerKey();
  const word = k => (k === 'courtBtn' && (VERB[pk()] || [])[0]) || (k === 'denounceBtn' && (VERB[pk()] || [])[1]) || W(k) || '';
  const skipLabel = () => SKIP[pk()] || String(W('skipBtn') || W('aloneBtn') || '').replace(/^Skip · /, '');

  // ── lines, groups, buttons ──
  const MOD = { cityIncomeMult: ['aureus', 'City income'], tradePactGoldMult: ['trade-post', 'Trade pacts'], recruitGoldMult: ['barracks', 'Recruiting cost'], mercCostMult: ['gladius', 'Mercenary cost'],
    spyDetectionMult: ['oculus', 'Spies caught'], battleMoraleBonus: ['vexillum', 'Battle morale'], endTurnReduceUnrestExtra: ['torch', 'Unrest a turn'], warExhaustionPerTurn: ['scutum', 'Weariness a turn'] };
  const LOWER = ['recruitGoldMult', 'mercCostMult', 'spyDetectionMult'];
  const line = (t, v, o) => { o = o || {}; return '<div class="gen-row' + (o.plain ? ' is-fact' : o.warn ? ' is-warn' : o.bad ? ' is-bad' : '') + (o.idle ? ' is-idle' : '') + '">' + (o.ico ? ico(o.ico) : '')
    + '<span>' + esc(t) + (o.note ? '<small class="pc-note">' + esc(o.note) + '</small>' : '') + '</span>' + (v == null ? '' : '<b>' + esc(keep(v)) + '</b>') + '</div>'; };
  /** A figure may wrap, but never between a number and its unit ("5 turns", "40 Au"). */
  const keep = v => String(v).replace(/(\d) (turns?|Au)\b/g, '$1\u00a0$2');
  const group = (name, inner, right, attr) => '<section class="gen-grp"' + (attr || '') + ' data-grp="' + esc(name) + '"><h3><span>' + esc(name) + '</span>' + (right || '') + '</h3>' + inner + '</section>';
  const pill = full => '<em class="pc-pill' + (full ? '' : ' is-half') + '">' + (full ? 'Effects 100%' : 'Effects 50%') + '</em>';
  const bust = g => '<i class="pc-bust"><img src="' + src(g.g || g) + '" alt=""></i>';
  /** A button: its verb, under it what it does or costs. o: { danger, main, off, data (a bloc) }. */
  const btn = (act, label, sub, o) => { o = o || {}; return '<button type="button" class="btn ii-modal__btn pc-btn' + (o.danger ? ' pc-btn--danger' : o.main ? ' pc-btn--main' : '') + '" data-pol="' + act + '"'
    + (o.data ? ' data-fid="' + esc(o.data) + '"' : '') + (o.off ? ' disabled' : '') + '><span>' + esc(label) + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</button>'; };

  /** What a government changes, as lines; money in Au where it acts on something, said so where it acts on nothing. */
  function mods(m, k) {
    const M = D.money || {};
    return Object.keys(m).filter(x => MOD[x]).map(x => {
      let v, good, note = '';
      if (/Mult$/.test(x)) {
        const pc = Math.round((m[x] - 1) * 100 * k); v = sg(pc) + '%'; good = LOWER.includes(x) ? pc <= 0 : pc >= 0;
        const city = x === 'cityIncomeMult' && M.city && M.city[String(m[x])];
        if (city != null && city !== false) { note = v; v = sg(Math.round(city * k)) + ' Au'; }
        if (x === 'tradePactGoldMult') { if (M.pacts) { note = v; v = sg(Math.round(M.trade * (m[x] - 1) * k)) + ' Au'; } else note = 'no pacts'; }
        if (x === 'spyDetectionMult' && !M.agents) note = 'no agents';
      } else if (x === 'endTurnReduceUnrestExtra') { v = sg1(-m[x] * k); good = true; }
      else { v = sg1(m[x] * k); good = x === 'warExhaustionPerTurn' ? m[x] <= 0 : m[x] >= 0; }
      return line(MOD[x][1], v, { ico: MOD[x][0], bad: !good, note, idle: /^no /.test(note) });
    }).join('');
  }

  // ── next turn ──
  function moves(b) {
    const out = [];
    if (Math.abs(b.drift) >= 0.05) out.push(['Drifts to 50', b.drift]);
    if (b.upkeep) out.push(['Favourite wants more', b.upkeep]);
    (b.lobby ? b.lobby.names : []).forEach(n => { const g = D.gens.find(x => x.name === n), own = g && politics.promise && politics.promise.isOwnMan(g.id, b.id);
      out.push([n, PC('protegeGainPerTurn', 2) * (own ? 2 : 1), g]); });
    return out;
  }
  const change = b => Math.round(Math.max(0, Math.min(100, b.raw + moves(b).reduce((s, m) => s + m[1], 0)))) - b.inf;
  /** A course's chance to carry (politics.courseChance), as a percentage. */
  const chanceOf = b => Math.round(politics.courseChance(b.id) * 100);

  // ── the chamber ────────────────────────────────────────────────────────────
  /** The blocs left to right, the benches' order and the columns': war's and its rival, then the other two. */
  function order() {
    const w = D.blocs.find(b => b.stance === 'war') || D.blocs[0], wr = bloc(w.rival) || D.blocs.find(b => b !== w);
    const rest = D.blocs.filter(b => b !== w && b !== wr), t = rest.find(b => b.stance === 'trade') || rest[0];
    return [w, wr, t, rest.find(b => b !== t)].filter(Boolean);
  }
  const COLOR = { war: '#c0583c', peace: '#5a86c0', land: '#6aa860', trade: '#c8a048' };   // --gen-warrior …: what a bloc cares for
  let _people = [];
  const card = () => document.getElementById('pol-card');
  const q = s => card() && card().querySelector(s);
  function scene(only) {
    const cv = q('.pc-scene'), on = governing();
    if (cv && II.politicsScenes) _people = II.politicsScenes.draw(cv, pk(), order().map(b => ({ id: b.id, share: Math.max(2, b.inf), color: COLOR[b.stance] || COLOR.peace })), { lit: on && on.id, only });
  }
  /** The favour's own mark over the men it rests on (Parthia, Egypt, Pontus). */
  function favourMark() {
    const on = governing(), el = q('.pc-favour'), cv = q('.pc-scene');
    if (!el || !cv) return;
    const p = on ? _people.filter(x => x.id === on.id) : [];
    el.hidden = !p.length;
    const k = (cv.clientWidth || 440) / II.politicsScenes.W;
    if (p.length) { el.style.left = p.reduce((a, x) => a + x.x, 0) / p.length * k + 'px'; el.style.top = Math.min(...p.map(x => x.y)) * k - 13 * k + 'px'; }
  }
  const governing = () => (S.choosing ? bloc(S.sel) : D.office ? bloc(D.office.factionId) : null);
  function chamber() {
    const c = D.office, b = governing(), words = seatsOf(), bad = !c && D.vacancyActive;
    const pick = choosing() || S.fill;
    const man = w => (S.choosing ? gen(S.seats[w]) : c ? gen(w === 'seat1' ? c.military : c.civil) : null);
    const niche = w => { const g = man(w), t = pick ? 'button type="button" data-pol="seat" data-seat="' + w + '"' : 'div';
      return '<' + t + ' class="pc-niche' + (pick && S.seat === w ? ' is-active' : '') + (g ? '' : ' is-empty') + '">' + (g ? '<img src="' + src(g.g) + '" alt="">' : ico('sella')) + '</' + t.split(' ')[0] + '>'; };
    const dead = w => !S.choosing && D.dead && D.dead.seat === w;
    const name = w => { const g = man(w), f = fitOf(g, b);
      return '<div><small>' + esc(W(w)) + '</small><b' + (dead(w) ? ' class="is-dead"' : '') + '>' + (g ? esc(g.name) : 'Vacant') + '</b>' + (f ? '<em>' + ico(f.glyph) + esc(f.name) + '</em>' : '')
        + (oneSeat() && b ? '<i class="pc-sworn">' + (S.choosing ? 'for “' : '“') + esc(b.course) + '”</i>' : '') + '</div>'; };
    let none;
    if (D.mode === 'empire') none = '<div class="pc-none">The Empire</div>';
    else if (D.suspendedBy && !c) none = '<div class="pc-none is-bad">' + esc(cap(D.suspendedBy)) + '</div>';
    else none = '<div class="pc-none' + (bad ? ' is-bad' : '') + '">' + esc(bad ? W('vacancyName') : 'No one in office yet')
      + (bad ? '<small>City income ' + MINUS + Math.round(-100 * PC('interregnumIncomePct', -0.05)) + '%' + (D.vacancy ? ' · ' + turns(D.vacancy) + ' left' : '') + '</small>' : '') + '</div>';
    return '<div class="pc-chamber' + (oneSeat() ? ' is-one' : '') + '"><canvas class="pc-scene" aria-hidden="true"></canvas>'
      + (D.style === 'favour' ? '<i class="pc-favour" title="' + esc(W('favourName')) + '" hidden>' + ico(D.glyph) + '</i>' : '')
      + '<div class="pc-niches">' + words.map(niche).join('') + '</div>'
      + (c || S.choosing ? '<div class="pc-names">' + words.map(name).join('') + '</div>' : none) + '</div>';
  }

  // ── the promise ────────────────────────────────────────────────────────────
  /** The promise: what it asks and how far it has come, the time left, what keeping it gives (green), what breaking it
   *  costs (red). In office the governing group's; choosing, the chosen group's, which can be refused. */
  function pact(b, choose) {
    const PR = politics.promise;
    if (!PR || !b) return '';
    const refusedNow = !choose && P().refused && P().refused.fid === b.id;
    if (choose && S.refuse || refusedNow) return group('Promise refused', line('Effects', '50% this term', { ico: b.glyph, warn: true }));
    const d = choose ? PR.draft(b.id) : PR.current();
    if (!d || d.fid !== b.id) return '';
    const a = d.ask, n = choose ? d.n : d.n, streak = a.goal === 'calm' || a.goal === 'noLoss';
    const val = choose ? turns(PC('consulshipLengthTurns', 5))
      : a.goal === 'silver' ? Math.min(Math.floor(G.gold || 0), a.amount || 0) + ' of ' + (a.amount || 0) + ' Au'
      : Math.min(d.got, d.count) + ' of ' + d.count + (streak ? ' turns' : '');
    return group('Promise ' + n + ' of 3', line(cap(a.words), val, { ico: a.glyph, plain: true })
      + (choose ? '' : line('Time left', turns(Math.max(1, d.left)), { ico: 'hora', plain: true }))
      + line('Kept', d.reward.words, { ico: d.reward.glyph }) + line('Broken', d.cost.words, { ico: d.cost.glyph, bad: true }),
      d.n === 3 && d.reward.great ? '<em class="pc-pill">' + esc(d.reward.title) + '</em>' : '');
  }

  // ── the blocs ──────────────────────────────────────────────────────────────
  // What a bloc's standing brings at 20 or under (its harassment, politics.js _harassment): the shape's effect if you let
  // it, and what paying it off costs.
  const LOW_OF = { C: ['torch', 'Unrest', '+4', 50], B: ['torch', 'Unrest', '+10', 60], morale: ['vexillum', 'Morale, 3 turns', MINUS + '3', 80],
    trade: ['trade-post', 'Trade, 3 turns', MINUS + '15%', 80], land: ['barracks', 'Recruits, 3 turns', '+10%', 80], mercenaries: ['gladius', 'Hired, 3 turns', '+15%', 80] };
  function lowOf(b) {
    const V = typeof COUNCIL_VOICES !== 'undefined' && COUNCIL_VOICES[pk()], H = V && V.harass && V.harass[b.id];
    return H ? (H.shape === 'A' ? LOW_OF[H.cost] || LOW_OF.morale : LOW_OF[H.shape] || LOW_OF.C) : LOW_OF.C;
  }
  function giftOf(b) {
    const g = b.gift || {};
    return g.cavalry ? ['eques', 'Cavalry', '+' + g.cavalry] : g.troops ? ['miles', 'Infantry', '+' + g.troops] : g.gold ? ['aureus', 'Silver', '+' + g.gold + ' Au'] : null;
  }
  const goalOf = b => (D.story.needs || []).find(x => x.id === b.id) || null;
  /** Everything else there is to know of a bloc, behind the one ? by its name. */
  function more(b) {
    const deeds = typeof POLITICS_DEEDS !== 'undefined' ? POLITICS_DEEDS : {}, DW = typeof POLITICS_DEED_WORDS !== 'undefined' ? POLITICS_DEED_WORDS : {};
    const ds = Object.keys(deeds).filter(k => deeds[k][b.stance]), mv = moves(b), low = lowOf(b), gift = giftOf(b);
    const rows = l => '<div class="help-rows">' + l.map(x => '<span>' + esc(x[0]) + '</span><span>' + esc(x[1]) + '</span>').join('') + '</div>';
    return help('<b>Next turn</b>' + rows(mv.length ? mv.map(m => [m[0] + (m[2] ? ' lobbies' : ''), sg1(m[1])]) : [['No change', '0']])
      + '<br><b>Influence ' + PC('patronThresholdHigh', 70) + ' or more, ' + PC('patronEventChancePct', 30) + '% a turn</b>' + rows([['New general', '+1']].concat(gift ? [[gift[1], gift[2]]] : []))
      + '<br><b>Influence ' + PC('oppositionThresholdLow', 20) + ' or less, ' + PC('oppositionEventChancePct', 25) + '% a turn</b>' + rows([[low[1], low[2]], ['Or pay', low[3] + ' Au']])
      + (goalOf(b) ? '<br><b>Your story, ' + esc(D.story.title) + '</b>' + rows([[b.label + ' at', String(goalOf(b).at)]]) : '')
      + '<br><b>Effects 100% with a man who has</b>' + rows(b.wants.map(w => [w.name, D.gens.filter(g => g.skills.some(k => k.id === w.id)).map(g => short(g)).join(', ') || '—']))
      + (ds.length ? '<br><b>Moved by what you do abroad</b>' + rows(ds.map(k => [DW[k] || k, sg(deeds[k][b.stance])])) : ''), b.label);
  }
  /** Turns until the favourite serves at half strength, at this pace. */
  function halfIn(b) {
    let raw = b.raw; const lob = b.lobby ? b.lobby.gain : 0;
    for (let t = 1; t <= 40; t++) {
      const d = 50 - raw; raw = Math.abs(d) <= PC('influenceDriftSnap', 0.5) ? 50 : raw + d * PC('influenceDriftPct', 0.04);
      raw = Math.max(0, Math.min(100, raw - PC('favourUpkeep', 1) + lob));
      if (Math.round(raw) < PC('favourHalfBelow', 50)) return t;
    }
    return null;
  }
  /** Why the office runs at half: no man in it with a skill its bloc wants (each skill, and who has it), the favourite
   *  under 50, or its promise refused. */
  function why50(b) {
    const c = D.office, seated = [c.military, c.civil].map(gen).filter(Boolean), out = [];
    if (P().refused && P().refused.fid === b.id) out.push(line('Promise refused', 'halves it', { ico: b.glyph, warn: true }));
    if (D.style === 'favour' && b.inf < PC('favourHalfBelow', 50)) out.push(line('Influence under ' + PC('favourHalfBelow', 50), 'halves it', { ico: b.glyph, warn: true }));
    if (!seated.some(g => fitOf(g, b))) out.push('<div class="pc-why"><div class="pc-sub">For 100%, seat a man with</div>' + b.wants.map(w => { const g = D.gens.find(x => x.skills.some(k => k.id === w.id));
      return line(w.name, g ? short(g) : 'no one', { ico: w.glyph, plain: !!g, idle: !g }); }).join('') + '</div>');
    return out.join('');
  }
  const shut = b => b.cd > 0 || (S.choosing && D.style === 'favour' && !!b.favourBlock);
  const full = () => seatsOf().some(w => fitOf(gen(S.seats[w]), bloc(S.sel)));
  function side(b, mirror) {
    const on = governing(), held = on && on.id === b.id && !S.verdict, ch = change(b), st = typeof STANCES !== 'undefined' ? STANCES[b.stance] : null;
    const men = b.lobby && !choosing() ? b.lobby.names.map(n => D.gens.find(g => g.name === n)).filter(Boolean) : [];
    const head = (t, v, tone) => '<div class="pc-hd is-' + tone + '"><span>' + esc(t) + '</span>' + (v ? '<b>' + esc(v) + '</b>' : '') + '</div>';
    const IF = { favour: ['Favourite', 'If favourite'], assembly: ['In force', 'If voted in'] }[D.style] || ['In office', 'If in office'];
    let over;
    if (held && !S.choosing && D.office) {
      const hi = D.style === 'favour' && D.office.strength >= 1 ? halfIn(b) : null, pc = Math.round(D.office.strength * 100);
      over = head(IF[0], 'effects ' + pc + '%', pc >= 100 ? 'office' : 'warn') + (hi ? line('Falls to 50% in', turns(hi), { ico: 'hora', warn: true }) : '') + (pc < 100 ? why50(b) : '');
    } else if (b.cd > 0) over = head({ favour: 'Barred from favour', assembly: 'Barred from the vote' }[D.style] || 'Barred from office', turns(b.cd), 'bad');
    else if (choosing() && D.style === 'assembly' && !shut(b)) over = head(IF[1], chanceOf(b) + '% to carry', chanceOf(b) >= 50 ? 'good' : 'warn');
    else over = head(IF[1], '', 'idle');
    const low = lowOf(b), gift = giftOf(b), hi = PC('patronThresholdHigh', 70), lo = PC('oppositionThresholdLow', 20);
    const due = b.inf >= hi ? head('Influence ' + hi + ' or more', PC('patronEventChancePct', 30) + '% a turn', 'good') + line('New general', '+1', { ico: 'laurus' }) + (gift ? line(gift[1], gift[2], { ico: gift[0] }) : '')
      : b.inf <= lo ? head('Influence ' + lo + ' or less', PC('oppositionEventChancePct', 25) + '% a turn', 'bad') + line(low[1], low[2], { ico: low[0], bad: true }) : '';
    const chosen = S.choosing && b.id === S.sel, k = !S.choosing && held && D.office ? D.office.strength : chosen ? (full() ? 1 : 0.5) * (S.refuse ? 0.5 : 1) : 1;
    const gives = (b.course ? '<p class="pc-course">' + esc(b.course) + '</p>' : '') + mods(b.mods, k)
      + (b.mods.onNominateAddUnrest && !(held && !S.choosing) ? line('Unrest, once', sg(b.mods.onNominateAddUnrest), { ico: 'torch', bad: true }) : '');
    const courtB = () => b.pcd > 0 ? btn('court', word('courtBtn'), 'in ' + turns(b.pcd), { off: true })
      : btn('court', word('courtBtn') + ' +' + PC('courtGain', 8), b.courtCost + ' Au', { off: !!b.courtBlock, data: b.id });
    let acts;
    if (D.mode === 'empire' || S.verdict) acts = '';
    else if (choosing()) acts = shut(b) ? btn('pick', b.cd > 0 ? 'Barred' : 'Not next', '', { off: true })
      : '<div class="pc-two">' + courtB() + btn('pick', chosen ? 'Chosen' : 'Choose', '', { main: chosen, data: b.id }) + '</div>';
    else if (b.pcd > 0) acts = btn('court', word('courtBtn') + ' or ' + word('denounceBtn').toLowerCase(), 'in ' + turns(b.pcd), { off: true });
    else acts = held ? courtB() : '<div class="pc-two">' + courtB() + btn('den', word('denounceBtn') + ' ' + MINUS + PC('denounceLoss', 10),
      'unrest +' + PC('denounceUnrest', 3) + '<br>' + esc((bloc(b.rival) || {}).label || '') + ' +' + PC('denounceRivalGain', 5), { danger: true, off: !!b.denBlock, data: b.id }) + '</div>';
    return '<div class="pc-side pc--' + (b.stance || 'peace') + (mirror ? ' is-mirror' : '') + (held ? ' is-office' : '') + (choosing() && shut(b) ? ' is-barred' : '') + '"'
      + (choosing() ? ' data-pol="pick" data-fid="' + b.id + '"' : '') + ' data-at="' + b.id + '">'
      + '<div class="pc-top"><div class="pc-num"><strong>' + b.inf + '</strong>' + (ch && !S.choosing ? '<b class="' + (ch > 0 ? 'is-up' : 'is-dn') + '">' + sg(ch) + '</b>' : '') + '</div>'
      + '<div class="pc-who"><b>' + esc(b.label) + '</b><span>' + (st ? ico(st.glyph) + esc(st.label) : '') + more(b) + '</span></div>'
      + '<i class="pc-mark">' + ico(b.glyph) + men.slice(0, 2).map((g, i) => '<span class="pc-lob pc-lob--' + i + '" title="' + esc(g.name) + ' lobbies">' + bust(g) + '</span>').join('') + '</i></div>'
      + '<div class="pc-bar"><i style="--w:' + b.inf + '%"></i><u style="--at:' + lo + '%" data-n="' + lo + '"></u><u style="--at:' + hi + '%" data-n="' + hi + '"></u>'
      + (goalOf(b) ? '<s class="pc-goal" style="--at:' + goalOf(b).at + '%" title="' + esc(D.story.title) + ': ' + goalOf(b).at + '"></s>' : '') + '</div>'
      + '<div class="pc-gives">' + over + gives + '</div>' + (due ? '<div class="pc-due">' + due + '</div>' : '') + '<div class="pc-acts">' + acts + '</div></div>';
  }
  function duels() {
    const o = order(), pairs = [[o[0], o[1]], [o[2], o[3]]].filter(p => p[0]);
    return '<div class="pc-duels">' + pairs.map(p => '<section class="pc-duel"><span class="pc-vs">Rivals</span>' + side(p[0], false) + (p[1] ? side(p[1], true) : '') + '</section>').join('') + '</div>';
  }

  // ── the wings ──────────────────────────────────────────────────────────────
  /** The commanders to seat, the fitting first, each fitting man with the glyph of the skill that fits. */
  function men(b) {
    const list = D.gens.slice().sort((x, y) => !!fitOf(y, b) - !!fitOf(x, b) || y.level - x.level);
    const sat = S.choosing ? S.seats : S.fill && D.office ? { seat1: D.office.military, seat2: D.office.civil } : {};
    if (!list.length) return '<div class="gen-none">No commanders in service</div>';
    return '<div class="pc-men pc-men--pick' + (list.length > 8 ? ' is-many' : '') + '">' + list.map(g => {
      const f = fitOf(g, b), at = Object.keys(sat).find(w => sat[w] === g.id);
      return '<button type="button" class="pc-man' + (f ? ' is-his' : '') + (at ? ' is-in' : '') + '" data-pol="man" data-gen="' + esc(g.id) + '" title="' + esc(g.name + (f ? ': ' + f.name : '')) + '">'
        + bust(g) + (f ? '<i class="pc-fit">' + ico(f.glyph) + '</i>' : '') + '<span>' + esc(short(g)) + '</span></button>';
    }).join('') + '</div>';
  }
  const menHelp = () => help('Click a seat, then a man. A badge: he has a skill this ' + esc(W('blocWord') || 'bloc') + ' wants, and brings effects 100%.', 'Commanders');
  /** The last terms: who governed, and the course refused. */
  function past() {
    const h = D.history;
    if (!h.length) return '';
    return group('Last terms', h.map(x => { const b = bloc(x.factionId); if (!b) return '';
      const ms = (x.consuls || []).map(gen).filter(Boolean);
      return line(b.label, x.refused ? 'refused' : ms.length ? short(ms[0]) : '—', { ico: b.glyph, bad: !!x.refused, plain: !x.refused }); }).join(''));
  }
  const C = () => politicsUi._choose || {};   // the choosing's own parts (politics-ui-appoint.js)
  function left() {
    if (S.fill && D.office) return '<aside class="pc-wing">' + group('Commanders', men(bloc(D.office.factionId)), menHelp()) + '</aside>';
    if (S.choosing && !S.verdict) return C().left(D, h());
    if (S.verdict) return '<aside class="pc-wing"></aside>';
    return '<aside class="pc-wing' + (D.dead || D.style === 'favour' ? ' is-crowded' : '') + '">' + (D.office && !D.dead ? pact(bloc(D.office.factionId)) : '') + past() + '</aside>';
  }
  function right() {
    if (S.choosing) return C().right(D, h());
    const c = D.office, fav = D.style === 'favour', vac = PC('interregnumIncomePct', -0.05);
    let foot = '';
    if (fav && c && !c.arc) foot = btn('choose', W('moveBtn'), D.moveIn > 0 ? 'in ' + turns(D.moveIn) : esc(bloc(c.factionId).label) + ' ' + MINUS + PC('jiltLoss', 15) + ', unrest +' + PC('jiltUnrest', 3), { main: true, off: D.moveIn > 0 })
      + btn('fill', S.fill ? 'Done' : 'New officers', S.fill ? '' : 'no cost', { main: S.fill })
      + btn('alone', skipLabel(), D.moveIn > 0 ? 'in ' + turns(D.moveIn) : 'income ' + MINUS + Math.round(-100 * vac) + '%', { danger: true, off: D.moveIn > 0 });
    else if (fav && !c && D.mode !== 'empire' && !D.suspendedBy && (D.turn >= PC('senateFirstTurn', 6))) foot = btn('choose', W('grantBtn'), D.moveIn > 0 ? 'in ' + turns(D.moveIn) : '', { main: true, off: D.moveIn > 0 });
    const empty = D.dead && c ? group('An empty seat', line(D.dead.name.split(' ')[0] + (D.dead.died ? ' died' : ' left'), 'turn ' + D.dead.turn, { ico: 'sella', plain: true })
        + line('Effects', Math.round(c.strength * 100) + '%', { ico: bloc(c.factionId).glyph, warn: c.strength < 1 }))
      + (fav ? '' : '<div class="pc-stack">' + btn('fill', S.fill ? 'Done' : 'Fill the seat', S.fill ? 'pick a man' : 'free', { main: true }) + '</div>') : '';
    return '<aside class="pc-wing">' + empty + (foot ? group(W('favourName'), '<div class="pc-stack">' + foot + '</div>') : '') + '</aside>';
  }

  // ── draw, fit ──────────────────────────────────────────────────────────────
  /** When the council next matters: the one date on the page. */
  function when() {
    if (S.choosing) return '';
    if (D.mode === 'empire') return '';
    if (D.suspendedBy) return ico('rota') + esc(W('calendarRow')) + ' <b>suspended</b>';
    const fav = D.style === 'favour';
    return ico('rota') + esc(W('calendarRow')) + ' <b>' + (fav ? (D.moveIn > 0 ? 'in ' + turns(D.moveIn) : D.office || D.kingAlone ? 'now' : D.turn >= PC('senateFirstTurn', 6) ? 'now' : 'on turn ' + PC('senateFirstTurn', 6))
      : D.nextIn ? 'in ' + turns(D.nextIn) : 'now') + '</b>';
  }
  const h = () => ({ D, S, esc, ico, help, PC, W, line, group, pill, btn, bust, men, menHelp, mods, pact, bloc, gen, fitOf, full, shut, chanceOf, oneSeat, seatsOf, short, turns, sg, MINUS, skipLabel, word, render: draw });
  const root = () => document.getElementById('politics-modal-root');

  function closeAll() {
    const r = root();
    if (r) r.innerHTML = '';
    if (II.fx && II.fx.hoverHide) II.fx.hoverHide();
    window._polModalLocked = false;
    S.choosing = false; S.verdict = null; S.fill = false;
    if (II.nav) II.nav.unregisterLayer('politics:convenes');
  }
  /** Mount the screen in its overlay (dialogs-move.js drags it by its head), or draw it again in place. */
  function mount(html, locked) {
    const r = root();
    if (!r) return null;
    window._polModalLocked = !!locked;
    const cls = 'ii-modal__card ii-modal__card--dialog gen-card pc-card' + (choosing() ? ' is-choosing' : '');
    let ov = document.getElementById('pol-overlay');
    if (ov && card()) { card().className = cls; card().innerHTML = html; }
    else {
      r.innerHTML = '<div id="pol-overlay" class="ii-modal ii-modal--dialog ii-modal--above ii-modal--open" data-kind="dialog"><div id="pol-card" class="' + cls + '">' + html + '</div></div>';
      ov = document.getElementById('pol-overlay');
      if (II.nav) II.nav.registerLayer('politics:convenes', { priority: II.nav.NAV_PRI.EVENT, group: 'panel',
        isOpen: () => { const rr = root(); return !!(rr && rr.innerHTML.trim().length) && !window._polModalLocked; }, close: closeAll, label: 'Politics' });
    }
    ov.dataset.backdrop = locked ? '' : '1';
    return card();
  }
  /** Draw the screen as things stand. */
  function draw() {
    if (!has() || !P()) { closeAll(); return; }
    politics.ensurePoliticsState();
    D = snap();
    if (S.choosing && !bloc(S.sel)) S.choosing = false;
    const fd = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[pk()]) || {};
    const close = S.locked && S.choosing && !S.verdict ? '' : '<button type="button" class="btn ii-modal__close" data-pol="close" aria-label="Close">✕</button>';
    const el = mount('<div class="ii-modal__head gen-head"><span class="ii-modal__title">' + ico(D.glyph) + 'Politics</span><span class="pc-council"><b>' + esc(cap(W('councilTab') || '')) + '</b></span>'
      + '<span class="pc-when">' + when() + '</span><span class="ii-modal__tools">' + close + '</span></div>'
      + '<div class="pc-body"><div class="pc-hall">' + left() + chamber() + right() + '</div>' + duels() + '</div>', S.locked && S.choosing);
    if (!el) return;
    el.style.setProperty('--fl', fd.light || '');
    fit();
    syncTopbar();
  }
  /** As big as the window's own step (--ui-fit) and smaller where the window is: the chamber over the blocs, or beside them
   *  where the window is short and wide, whichever draws larger; under 3/4 of that, a phone's layout of its own. */
  function fit() {
    const el = card(), box = el && el.parentElement;
    if (!el || !box || !box.clientWidth) return;
    const cs = getComputedStyle(box), w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ht = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const touch = document.body.classList.contains('is-touch-build');
    const want = touch ? 1 : parseFloat(getComputedStyle(el).getPropertyValue('--ui-fit')) || 1;
    el.style.setProperty('--pc-zoom', 1);
    const size = wide => { el.classList.toggle('is-wide', wide); return Math.min(w / el.offsetWidth, ht / el.offsetHeight); };
    el.classList.remove('is-compact');
    const over = size(false), beside = over >= want ? 0 : size(true);
    let z = Math.max(over, beside);
    el.classList.toggle('is-wide', beside > over);
    if (z < 0.75) { el.classList.remove('is-wide'); el.classList.add('is-compact'); z = size(false); }
    el.style.setProperty('--pc-zoom', Math.min(want, z).toFixed(3));
    scene(); favourMark();
  }
  window.addEventListener('resize', () => { if (card() && card().classList.contains('pc-card')) fit(); });

  // a bloc pointed at, on the benches: its column and its people stay, the rest step back
  function mark(ids) {
    const el = card();
    if (!el) return;
    el.classList.toggle('is-marking', !!ids);
    el.querySelectorAll('[data-at]').forEach(b => b.classList.toggle('is-marked', !!ids && ids.includes(b.dataset.at)));
  }
  let _at = null;
  function under(e) {
    const cv = e.target.closest && e.target.closest('.pc-scene');
    if (!cv || !II.politicsScenes) return null;
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * II.politicsScenes.W, y = (e.clientY - r.top) / r.height * II.politicsScenes.H;
    const p = _people.map(v => [Math.hypot(v.x - x, v.y - y), v.id]).sort((a, b) => a[0] - b[0])[0];
    return p && p[0] < 9 ? p[1] : null;
  }

  /** Open the screen; a sitting due opens on its choice (politics-ui-appoint.js). */
  politicsUi.openPoliticsModal = function () {
    if (!has() || !P() || !window.politics) return;
    if (!S.choosing && politics.checkSenateConvenes() && C().begin) { C().begin(); return; }
    draw();
  };
  politicsUi.redraw = draw;
  politicsUi.close = closeAll;

  // ── the topbar button and its coin ──────────────────────────────────────────
  /** Its gold coin when there is something to do: a sitting (act), a seat to fill or the favour free to move (ready). */
  function syncTopbar() {
    const b = document.getElementById('btn-politics');
    if (!b) return;
    if (!has() || !P() || !window.politics) { b.hidden = true; return; }
    b.hidden = false;
    const tip = W('topbar');
    if (tip && b.title !== tip) b.title = tip;
    const g = b.querySelector('.tb-order__g'), mine = 'roman-ico--' + politics.glyph();
    if (g && !g.classList.contains(mine)) g.className = 'tb-order__g roman-ico ' + mine;
    const ev = document.getElementById('btn-events');
    if (ev) { if (II.eventStory && II.eventStory.ready()) ev.dataset.story = '1'; else delete ev.dataset.story; }
    const p = P(), c = p.consuls, sits = politics.checkSenateConvenes();
    const empty = c && !c.arc && c.gone && !c[c.gone.seat];
    const free = politics.style() === 'favour' && (c || p.kingAlone) && !politics.suspendedBy() && politics.favourMoveIn() <= 0;
    II.topbar.wants('btn-politics', sits ? 'act' : empty || free ? 'ready' : '');
    if (politics.promise) politics.promise.nudge();   // a promise met in the turn ends now
  }
  politicsUi.syncTopbar = syncTopbar;

  // ── the sitting waits behind the turn's own screens ────────────────────────
  function screenBusy() {
    if (window._eventsDeferred) return true;
    if ((window._eventQueue || []).length) return true;
    const shown = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };
    if (shown('eventscreen')) return true;
    const d = G && G.diplomacy;
    return !!(d && Array.isArray(d.pending) && d.pending.length && d._evTurn === G.turn && (d._evShown || 0) < 3);
  }
  politicsUi.maybeReopenSenatePopup = function () {
    if (!has() || typeof G === 'undefined' || !G || G.phase !== 'campaign') return;
    if (!politics.checkSenateConvenes() || screenBusy()) return;
    if (S.choosing && card()) return;
    if (window._polSenatePopupQueued) return;
    window._polSenatePopupQueued = true;
    setTimeout(function () {
      window._polSenatePopupQueued = false;
      if ((S.choosing && card()) || screenBusy()) return;
      if (has() && politics.checkSenateConvenes()) politicsUi.openSenateConvenesPopup();
    }, 120);
  };

  // ── the story's button and rows, for the Story tab (events-story.js) ──
  const FX = { cityIncomeMult: ['aureus', true], tradePactGoldMult: ['trade-post', true], recruitGoldMult: ['barracks', true], mercCostMult: ['gladius', true],
    spyDetectionMult: ['oculus', true], battleMoraleBonus: ['vexillum'], endTurnReduceUnrestExtra: ['torch'], warExhaustionPerTurn: ['scutum'], onNominateAddUnrest: ['torch'] };
  function fx(m) {
    return '<span class="fx-rows">' + Object.keys(m || {}).filter(k => FX[k]).map(k => {
      const mult = FX[k][1], v = m[k];
      let t, good;
      if (mult) { const d = Math.round((v - 1) * 100); t = (d >= 0 ? '+' : MINUS) + Math.abs(d) + '%'; good = LOWER.includes(k) ? d <= 0 : d >= 0; }
      else if (k === 'endTurnReduceUnrestExtra') { t = sg1(-v); good = v >= 0; }
      else { t = sg1(v); good = (k === 'onNominateAddUnrest' || k === 'warExhaustionPerTurn') ? v <= 0 : v >= 0; }
      return '<span class="fx-row fx-row--' + (good ? 'good' : 'bad') + '">' + ico(FX[k][0]) + '<span class="fx-row__name">' + (k === 'onNominateAddUnrest' ? 'Unrest, once' : esc((MOD[k] || [])[1] || k)) + '</span><b>' + t + '</b></span>';
    }).join('') + '</span>';
  }
  function storyBtn(d) {
    const b = d.button;
    if (!b) return '';
    const sub = esc(b.disabled ? (b.why || 'not yet') : (b.sub || (b.confirm ? 'no way back' : 'now')));
    return '<div class="pol-verbs"><button type="button" class="pol-do' + (b.confirm ? ' pol-do--danger' : ' pol-do--main') + '" data-pol="sig" data-arc="' + esc(b.act) + '"'
      + (b.confirm ? ' data-confirm="1"' : '') + (b.disabled ? ' disabled' : '') + '><b class="pol-do__t">' + esc(b.label) + '</b><span>' + sub + '</span></button></div>';
  }
  politicsUi.storyParts = d => ({ btn: storyBtn(d), fx: d.mods ? fx(d.mods) : '', help: d.help ? help(esc(d.help), d.title) : '' });

  // ── the verbs ──────────────────────────────────────────────────────────────
  const ACTS = politicsUi._acts = politicsUi._acts || {};
  function again() { if (typeof refresh === 'function') refresh(); draw(); }
  /** A verb that commits the campaign asks twice: true on the second press. */
  function armed(b) {
    if (b.dataset.armed === '1') return true;
    b.dataset.armed = '1';
    b.classList.add('is-armed');
    const t = b.querySelector('span, .pol-do__t') || b;
    t.textContent = t.textContent + ' — confirm';
    return false;
  }
  ACTS.close = () => closeAll();
  ACTS.court = b => { if (actions.courtFaction(b.dataset.fid)) again(); };
  ACTS.den = b => { if (actions.denounceFaction(b.dataset.fid)) again(); };
  ACTS.alone = b => { if (!armed(b)) return; actions.withdrawFavour(); again(); };
  ACTS.fill = () => { S.fill = !S.fill; S.seat = D.dead ? D.dead.seat : 'seat1'; draw(); };
  ACTS.seat = b => { S.seat = b.dataset.seat; draw(); };
  /** A man clicked: seated where the seat is lit — choosing, in the choice; filling, in office at once. */
  ACTS.man = b => {
    const id = b.dataset.gen;
    if (S.choosing) { if (C().seatMan) C().seatMan(id); return; }
    if (!S.fill || !D.office) return;
    const k = S.seat === 'seat2' ? 'civil' : 'military', o = k === 'civil' ? 'military' : 'civil', c = D.office;
    if (D.dead) { if (actions.fillSeat(k, id)) S.fill = false; }
    else if (D.style === 'favour') {
      const seats = { military: c.military, civil: c.civil };
      if (seats[o] === id) seats[o] = seats[k];
      seats[k] = id;
      actions.reseatFavour(seats.military, seats.civil);
      if (!oneSeat()) S.seat = S.seat === 'seat1' ? 'seat2' : 'seat1';
    }
    again();
  };
  ACTS.sig = b => {
    if (b.dataset.confirm === '1' && !armed(b)) return;   // crossing the Rubicon, making a Suffete: no way back
    const id = b.dataset.arc;
    closeAll();
    if (II.eventJournal) II.eventJournal.close();
    if (id === 'rubicon') { if (actions.crossRubicon) actions.crossRubicon(); if (typeof refresh === 'function') refresh(); return; }
    const done = window.politicsArcs && politicsArcs.act(id);
    if (typeof refresh === 'function') refresh();
    if (done && II.eventJournal) II.eventJournal.open('story');
  };
  politicsUi.storyAct = b => ACTS.sig(b);

  function onClick(e) {
    const ov = document.getElementById('pol-overlay');
    if (ov && e.target === ov) { if (ov.dataset.backdrop === '1') closeAll(); return; }
    const hit = choosing() && under(e);
    if (hit) { if (C().pick) C().pick(hit); return; }
    const b = e.target.closest('[data-pol]');
    if (!b || b.disabled) return;
    if (b.classList.contains('pc-side') && e.target.closest('button, .ii-q')) return;   // its own buttons, not the column
    const fn = ACTS[b.dataset.pol];
    if (fn) fn(b, e);
  }
  function onMove(e) {
    if (!card() || !card().classList.contains('pc-card')) return;
    const id = under(e);
    if (id === _at) return;
    _at = id; mark(id ? [id] : null); scene(id);
  }

  // The Story tab's bust (events-story.js); the choosing's (politics-ui-appoint.js) come through h().
  politicsUi._h = { bust: polBust, closeAll, again, h };

  setTimeout(function () {
    const b = document.getElementById('btn-politics');
    if (b) b.addEventListener('click', () => politicsUi.openPoliticsModal());
    const r = root();
    if (r) { r.addEventListener('click', onClick); r.addEventListener('mousemove', onMove); }
    syncTopbar();
  }, 120);
})();

// ── Public II.* surface ─────────────────────────────────────────────────────
II.politicsUi = window.politicsUi;

;
// js/politics-ui-appoint.js
// ── POLITICS UI — choosing who governs ───────────────────────────────────────
// docs/features/Implemented/politics-council.md. The council's decision is the Politics screen itself (politics-ui.js), in
// choosing: the blocs' columns pick one (or its people on the benches), the seats in front take your commanders
// (a seat, then a man), the left wing says what choosing does — the vote's two endings at a gathering — and the right
// wing holds its promise (politics-promises.js), which can be refused, and the choice. By style:
//   election — the Senate's sitting: a bloc and its two holders (Rome, Carthage);
//   favour   — grant the favour, or move it (Parthia, Egypt, Pontus, the Barcid kingdom);
//   assembly — the gathering: one bloc's course put to the vote with its speaker, then the verdict (the Arverni, Macedon).
// A sitting due must be answered (no close); moving the favour may be left. Changes go through actions.* only.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const ACTS = politicsUi._acts = politicsUi._acts || {};
  const S = politicsUi._st;
  const X = () => politicsUi._h.h();
  const PC = (k, d) => (window.POLITICS_CONSTANTS && POLITICS_CONSTANTS[k] != null) ? POLITICS_CONSTANTS[k] : d;
  const tbl = () => politics.factionTable();
  const cd = fid => ((G.politics.cooldowns || {})[fid]) || 0;
  const one = () => politics.style() === 'assembly';

  /** The first that can be chosen: the gathering's likeliest to carry; the favour's first it may go to. */
  function firstPick() {
    const ids = Object.keys(tbl()), st = politics.style();
    if (st === 'assembly') return ids.filter(k => !cd(k)).sort((a, b) => politics.courseChance(b) - politics.courseChance(a))[0] || ids[0];
    if (st === 'favour') return ids.find(k => !politics.favourBlock(k)) || ids[0];
    return ids.find(k => !cd(k)) || ids[0];
  }
  /** The seats filled with the men that fit the bloc best, then by level. */
  function seatAll() {
    const pool = ((tbl()[S.sel] || {}).eligibility || {}).perkAny || [];
    const fit = g => (g.skills || []).some(s => pool.includes(s));
    const r = (typeof playerGenerals === 'function' ? playerGenerals() : []).slice().sort((x, y) => fit(y) - fit(x) || (y.level || 1) - (x.level || 1));
    S.seats = one() ? { seat1: (r[0] || {}).id || null } : { seat1: (r[0] || {}).id || null, seat2: (r[1] || {}).id || null };
    S.seat = 'seat1';
    S.refuse = false;
  }
  /** Into choosing: o.locked, it must be answered (a sitting due, the first grant). */
  function begin(o) {
    o = o || {};
    if (!window.politics || !politics.hasCouncil() || !G.politics) return;
    politics.ensurePoliticsState();
    Object.assign(S, { choosing: true, verdict: null, fill: false, refuse: false, locked: o.locked != null ? !!o.locked : politics.checkSenateConvenes(), sel: firstPick() });
    seatAll();
    politicsUi.redraw();
  }
  const leave = () => { S.choosing = false; S.verdict = null; S.locked = false; if (typeof refresh === 'function') refresh(); politicsUi.redraw(); };

  /** What choosing this group does: the vote's two endings, or its gain, the others' loss and its rival barred. */
  function ifChosen(x, b) {
    const ign = PC('influenceOnIgnore', -5), spike = b.mods.onNominateAddUnrest || 0, vac = Math.round(-100 * PC('interregnumIncomePct', -0.05));
    const two = (t, a, z, g) => '<div class="gen-row pc-vote">' + x.ico(g) + '<span>' + x.esc(t) + '</span>' + [a, z].map(v => '<b class="' + (v == null ? 'is-nil' : /^\+/.test(v) === (t !== 'Unrest') ? 'is-up' : 'is-dn') + '">'
      + (v == null ? '—' : x.esc(v)) + '</b>').join('') + '</div>';
    if (x.oneSeat()) return x.group('The vote', '<div class="gen-row pc-vote pc-vote--hd"><span></span><b>Carried</b><b>Refused</b></div>'
      + two(b.label, x.sg(PC('influenceOnNominate', 15)), x.sg(-PC('refuseLoss', 10) + ign), b.glyph) + two('The others', x.sg(ign), x.sg(ign), 'libra')
      + two('Unrest', spike ? x.sg(spike) : null, x.sg(PC('refuseUnrest', 3) + PC('interregnumUnrest', 1)), 'torch') + two('City income', null, x.MINUS + vac + '%', 'aureus'),
      '<em class="pc-pill' + (x.chanceOf(b) >= 50 ? '' : ' is-half') + '">' + x.chanceOf(b) + '% to carry</em>');
    const r = x.bloc(b.rival), cur = x.D.office && x.D.style === 'favour' ? x.bloc(x.D.office.factionId) : null;
    return x.group('If chosen', (cur ? x.line(cur.label, x.MINUS + PC('jiltLoss', 15), { ico: cur.glyph, bad: true }) : '')
      + (spike || cur ? x.line('Unrest', x.sg(spike + (cur ? PC('jiltUnrest', 3) : 0)), { ico: 'torch', bad: true }) : '')
      + x.line(b.label, x.sg(PC('influenceOnNominate', 15)), { ico: b.glyph }) + x.line('The others', x.sg(ign), { ico: 'libra', bad: true })
      + (x.D.style === 'favour' || !r ? '' : x.line(r.label + ' barred', x.turns(PC('cooldownTurns', 5)), { ico: r.glyph, bad: true })), x.pill(x.full() && !S.refuse));
  }
  function left(D, x) {
    const b = x.bloc(S.sel), fav = D.style === 'favour', vac = Math.round(-100 * PC('interregnumIncomePct', -0.05));
    const skip = fav && D.kingAlone ? '' : x.btn('skip', x.skipLabel(), 'income ' + x.MINUS + vac + '%' + (fav ? '' : ', ' + x.turns(PC('interregnumIncomeTurns', 5))), { danger: true });
    return '<aside class="pc-wing">' + x.group('Commanders', x.men(b), x.menHelp()) + ifChosen(x, b) + (skip ? '<div class="pc-foot">' + skip + '</div>' : '') + '</aside>';
  }
  function right(D, x) {
    if (S.verdict) return '<aside class="pc-wing">' + verdict(x) + '</aside>';
    const b = x.bloc(S.sel), d = politics.promise ? politics.promise.draft(b.id) : null;
    const go = x.oneSeat() ? x.W('putBtn') : D.style === 'favour' ? (D.office ? x.W('moveBtn') : x.W('grantBtn')) : x.W('nominateBtn');
    const pc = Math.round((x.full() ? 100 : 50) * (S.refuse ? 0.5 : 1));
    return '<aside class="pc-wing pc-wing--go">' + x.pact(b, true) + '<div class="pc-foot">'
      + (d ? x.btn('refuse', S.refuse ? 'Take the promise' : 'Refuse the promise', S.refuse ? '' : 'effects 50% this term') : '')
      + x.btn('go', go, x.esc(b.label) + ', effects ' + pc + '%', { main: true }) + '</div></aside>';
  }
  /** The vote's verdict: carried or refused, and what that did. */
  function verdict(x) {
    const v = S.verdict, b = x.bloc(S.sel), ign = PC('influenceOnIgnore', -5), spike = b.mods.onNominateAddUnrest || 0, r = x.bloc(b.rival);
    const rows = v.carried
      ? x.line(b.label, x.sg(PC('influenceOnNominate', 15)), { ico: b.glyph }) + x.line('The others', x.sg(ign), { ico: 'libra', bad: true }) + (spike ? x.line('Unrest', x.sg(spike), { ico: 'torch', bad: true }) : '')
        + (r ? x.line(r.label + ' barred', x.turns(PC('cooldownTurns', 5)), { ico: r.glyph, bad: true }) : '')
      : x.line(b.label, x.sg(-PC('refuseLoss', 10) + ign), { ico: b.glyph, bad: true }) + x.line('The others', x.sg(ign), { ico: 'libra', bad: true })
        + x.line('Unrest', x.sg(PC('refuseUnrest', 3) + PC('interregnumUnrest', 1)), { ico: 'torch', bad: true })
        + x.line('City income', x.MINUS + Math.round(-100 * PC('interregnumIncomePct', -0.05)) + '%, ' + x.turns(PC('interregnumIncomeTurns', 5)), { ico: 'aureus', bad: true });
    return '<section class="gen-grp pc-verdict' + (v.carried ? '' : ' is-fail') + '"><h3><span>' + (v.carried ? 'Carried' : 'Refused')
      + '</span><em class="pc-pill' + (v.carried ? '' : ' is-half') + '">it had ' + v.chance + '%</em></h3>' + rows + '</section>'
      + '<div class="pc-foot">' + x.btn('done', 'Done', '', { main: true }) + '</div>';
  }

  /** A bloc chosen: its column or its people on the benches. */
  function pick(fid) {
    const x = X(), b = x.bloc && x.bloc(fid);
    if (!b || x.shut(b) || fid === S.sel || S.verdict) return;
    S.sel = fid;
    seatAll();
    politicsUi.redraw();
  }
  /** A man seated in the lit seat (from the other, if he sat there), and on to the next seat. */
  function seatMan(id) {
    const other = Object.keys(S.seats).find(w => S.seats[w] === id);
    if (other) S.seats[other] = S.seats[S.seat];
    S.seats[S.seat] = id;
    if (!one()) S.seat = S.seat === 'seat1' ? 'seat2' : 'seat1';
    politicsUi.redraw();
  }
  politicsUi._choose = { begin, left, right, pick, seatMan };

  ACTS.pick = b => pick(b.dataset.fid);
  ACTS.choose = () => begin({ locked: false });
  ACTS.refuse = () => { S.refuse = !S.refuse; politicsUi.redraw(); };
  ACTS.go = () => {
    const st = politics.style(), s1 = S.seats.seat1 || null, s2 = S.seats.seat2 || null, o = { refuse: !!S.refuse };
    if (st === 'assembly') {
      const res = actions.putCourse(S.sel, s1, o);
      if (res) { S.verdict = { carried: res.carried, chance: Math.round(res.chance * 100) }; politicsUi.redraw(); }
      return;
    }
    const ok = st === 'favour' ? actions.grantFavour(S.sel, s1, s2, o) : actions.nominateConsuls(S.sel, s1, s2, o);
    if (ok) leave();
  };
  ACTS.skip = () => { actions.skipNomination(); leave(); };
  ACTS.done = () => leave();

  // ── the ways in (alert-rail.js, sidebar.js, politics.js, the campaign sandbox) ──
  let _sittingHeard = 0;   // the turn whose sitting has sounded: it comes back after every other pop-up
  politicsUi.openSenateConvenesPopup = function () {
    if (!window.politics || !politics.hasCouncil() || !G.politics) return;
    if (_sittingHeard !== G.turn) { _sittingHeard = G.turn; II.audio.play('councilSits'); }
    begin({ locked: politics.checkSenateConvenes() });
  };
  /** `first`: the first grant, to be answered. `officers`: the screen, naming new officers. */
  politicsUi.openFavourPopup = function (first, officers) {
    if (!window.politics || !politics.hasCouncil() || !G.politics) return;
    if (officers) { S.choosing = false; S.fill = true; S.seat = 'seat1'; politicsUi.redraw(); return; }
    begin({ locked: !!first });
  };
  politicsUi.openGatheringPopup = () => politicsUi.openSenateConvenesPopup();
})();

;
// js/realm-ui.js
// ── THE REALM — the panel (was Strategy) ──────────────────────────────────────
// Campaign UI rework, the nav-panels slice (docs/features/Implemented/campaign-ui-rework.md, "Slice — nav
// panels"). Strategy, renamed the Realm, keeps only what nowhere else shows:
//   Overview — the treasury's ledger, where you stand among the powers, every bonus in force by what
//              it changes (the topbar has the treasury and the provinces; Diplomacy the wars);
//   Army     — the troop tree as the dock's own cards with each next tier's two gates, the warships by
//              harbour, your soldiers' veterancy and this turn's levies, the formations, the commanders
//              (the army list and the dock hold the armies themselves).
// Read-only but for its links: a power opens Diplomacy, a commander his profile. Rules behind a ?
// (II.help). The shell is #factions-modal; modals.js opens it (openFactionsModal / setFactionsModalTab)
// and calls render(). The card fits any window (II.panelFit). Replaces strategy-hub.js. II.realm.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const esc = s => escapeHtml(String(s));
  const ico = (g, cls) => '<span class="roman-ico roman-ico--' + g + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
  const help = (html, label) => (II.help && II.help.mark) ? II.help.mark(html, label) : '';
  const key = (t, aside, h) => '<div class="rlm-k"><span>' + t + (h || '') + '</span>' + (aside || '') + '</div>';
  const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(Math.round(n));
  const pk = () => II.utils.playerKey();
  const colours = fid => { const fd = FACTION_DATA[fid] || {}; return 'style="--fc:' + (fd.border || '#8b6914') + ';--fl:' + (fd.light || '#f0d060') + '"'; };
  const name = fid => esc(String((FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid).replace(/^(Kingdom|Empire) of /i, ''));
  function medal(fid, cls) {
    if (II.diplomacyUi && II.diplomacyUi.medal) return II.diplomacyUi.medal(fid, cls);
    return '';
  }

  // ── Overview ────────────────────────────────────────────────────────────────

  /** Who you are, and who rules: the faction's banner, its title, the council's line. */
  function _head() {
    const fid = pk();
    const lore = (typeof FACTION_LORE !== 'undefined') ? FACTION_LORE[fid] : null;
    const art = II.heraldry ? II.heraldry.banner(fid) : null;
    const line = (window.politics && politics.hasCouncil && politics.hasCouncil()) ? politics.realmLine() : '';
    return '<header class="rlm-head"' + (art ? ' style="--art:url(\'' + art + '\')"' : '') + ' ' + colours(fid) + '>'
      + medal(fid, 'dip-medal--lg') + '<div><b>' + esc(lore ? lore.title : II.flavour.playerName()) + '</b>'
      + (line ? '<span>' + esc(line) + '</span>' : '') + '</div></header>';
  }

  const LEDGER_GLYPH = [[/^Base/, 'urbs'], [/^Roads/, 'road'], [/^Buildings|synerg/i, 'basilica'], [/tiers/, 'forum'], [/stipend/, 'nummi'],
    [/^Winter/, 'torch'], [/^Pacification/, 'pilum'], [/^Trait/, 'sol'], [/exhaustion/i, 'scutum'], [/^Generals/, 'cohors'],
    [/^Mission unlocks/, 'laurus'], [/^Missions/, 'laurus'], [/^Politics/, 'capitolium'], [/^Difficulty/, 'rota']];
  const glyphOf = label => (LEDGER_GLYPH.find(([re]) => re.test(label)) || [null, 'capitolium'])[1];
  const row = (g, label, v, cls) => '<div class="rlm-row">' + ico(g) + '<span>' + esc(label) + '</span><b class="' + (cls || (v < 0 ? 'rlm-neg' : 'rlm-pos')) + '">' + signed(v) + '</b></div>';

  /** The treasury a turn: what comes in, by source; what the forces cost; the net. */
  function _treasury() {
    const bd = (typeof calculateIncomeBreakdown === 'function') ? calculateIncomeBreakdown() : null;
    if (!bd) return '';
    const navalOf = a => (typeof isNavalArmy === 'function') && isNavalArmy(a);
    const mine = Object.values(G.armies || {}).filter(a => a && (!a.faction || a.faction === pk()));
    const um = (II.missions && II.missions.upkeepMult) ? II.missions.upkeepMult() : 1;   // the missions' upkeep reward
    const cost = list => Math.round(um * list.reduce((s, a) => s + ((typeof computeArmyUpkeepGold === 'function') ? Math.round(computeArmyUpkeepGold(a)) : 0), 0));
    const land = mine.filter(a => !navalOf(a)), sea = mine.filter(navalOf);
    let html = key('Treasury', '<em>a turn</em>');
    html += (bd.rows || []).filter(r => r && r.label !== 'Army upkeep').map(r => row(glyphOf(r.label), r.label, r.value)).join('');
    html += '<div class="rlm-rule"></div>';
    if (land.length) html += row('cohors', II.flavour.t('armies') + ' ×' + land.length, -cost(land));
    if (sea.length) html += row('navis', 'Fleets ×' + sea.length, -cost(sea));
    const docked = G.regions.reduce((n, r) => n + (r && r.owner === pk() && Array.isArray(r.ships) ? r.ships.length : 0), 0);
    if (docked && typeof computeDockedUpkeepGold === 'function') html += row('navis', 'Docked ×' + docked, -Math.round(um * computeDockedUpkeepGold(pk())));
    html += '<div class="rlm-row rlm-row--tot"><span>Net</span><b class="' + (bd.total < 0 ? 'rlm-neg' : 'rlm-pos') + '">' + signed(bd.total) + ' Au</b></div>';
    return html;
  }

  const ORD = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');

  /** Your strength against the powers you can measure (Diplomacy's intel: Presence or better). */
  function _powers() {
    if (typeof _aiTotalFactionPower !== 'function' || typeof DIPLO_FACTION_IDS === 'undefined') return '';
    const owners = new Set((G.regions || []).map(r => r && r.owner));
    const rows = [{ fid: pk(), v: _aiTotalFactionPower(pk()), me: true }];
    const unread = [];   // met, but their strength can't be read yet
    let unknown = 0;
    DIPLO_FACTION_IDS.forEach(fid => {
      if (fid === pk() || !owners.has(fid)) return;
      const f = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[fid];
      if (!f || !f.contact) { unknown++; return; }
      const lvl = (typeof diploIntelLevel === 'function') ? diploIntelLevel(fid) : 3;
      if (lvl < 2) { unread.push({ fid }); return; }
      rows.push({ fid, v: _aiTotalFactionPower(fid) });
    });
    rows.sort((a, b) => b.v - a.v);
    const max = Math.max(1, ...rows.map(r => r.v));
    const rank = rows.findIndex(r => r.me) + 1;
    const unk = unknown ? '<div class="rlm-rank is-unknown"><span class="rlm-rank__q">?</span><span>' + unknown + ' not yet met</span></div>' : '';
    const btn = (r, inner) => '<button type="button" class="rlm-rank' + (r.me ? ' is-me' : '') + (r.v == null ? ' is-unread' : '') + '"'
      + (r.me ? ' disabled' : ' data-act="diplomacy" data-fid="' + r.fid + '"') + ' ' + colours(r.fid) + '>' + medal(r.fid) + '<span>' + name(r.fid) + '</span>' + inner + '</button>';
    return key('Among the powers', '<em>' + ORD(rank) + ' of ' + rows.length + (unread.length ? ' measured' : '') + '</em>',
        help('Strength is garrisons and armies together. A power you have met shows its strength once you can read it in Diplomacy: Presence or better — a border, a war, a pact or a spy.', 'Strength'))
      + rows.map(r => btn(r, '<span class="rlm-rank__bar"><i style="--fill:' + Math.round(100 * r.v / max) + '%"></i></span><b>' + Math.round(r.v).toLocaleString() + '</b>')).join('')
      + unread.map(r => btn(r, '<span class="rlm-rank__bar"></span><b>?</b>')).join('') + unk;
  }

  /** Every bonus in force, by WHAT IT CHANGES (the source is the chip's own name). */
  function _inForce() {
    const eco = [], mil = [], stb = [], neg = [];
    const chip = (g, label, value, bad) => '<span class="rlm-chip' + (bad ? ' is-bad' : '') + '">' + ico(g) + '<i>' + esc(label) + '</i><b>' + esc(value) + '</b></span>';
    const sg = n => (n > 0 ? '+' : '−') + Math.abs(n);
    if (typeof FACTION_COMBAT_BONUSES !== 'undefined') {
      (FACTION_COMBAT_BONUSES[pk()] || []).forEach(b => mil.push(chip('vexillum', b.name, b.short || '—')));
    }
    if (window.politics && typeof politics.activeModifiers === 'function') {
      const m = politics.activeModifiers() || {}, W = politics.modWords;
      const L = { cityIncomeMult: [W.cityIncomeMult, eco], tradePactGoldMult: [W.tradePactGoldMult, eco], recruitGoldMult: [W.recruitGoldMult, mil],
        mercCostMult: [W.mercCostMult, mil], spyDetectionMult: [W.spyDetectionMult, stb] };
      const lowerBetter = { recruitGoldMult: 1, mercCostMult: 1, spyDetectionMult: 1 };
      for (const k in L) {
        const v = m[k];
        if (typeof v !== 'number' || v === 1) continue;
        const p = Math.round((v - 1) * 100);
        L[k][1].push(chip('capitolium', L[k][0], (p > 0 ? '+' : '−') + Math.abs(p) + '%', lowerBetter[k] ? p > 0 : p < 0));
      }
      if (typeof m.battleMoraleBonus === 'number' && m.battleMoraleBonus !== 0) mil.push(chip('capitolium', W.battleMoraleBonus, sg(m.battleMoraleBonus), m.battleMoraleBonus < 0));
      if (typeof m.endTurnReduceUnrestExtra === 'number' && m.endTurnReduceUnrestExtra !== 0) stb.push(chip('capitolium', W.endTurnReduceUnrestExtra, sg(-m.endTurnReduceUnrestExtra), m.endTurnReduceUnrestExtra < 0));
      if (typeof m.warExhaustionPerTurn === 'number' && m.warExhaustionPerTurn > 0) neg.push(chip('scutum', W.warExhaustionPerTurn, '+' + m.warExhaustionPerTurn + ' a turn', true));
    }
    // City synergies, rolled up by kind so the band stays the same size however large the realm grows.
    if (typeof cityBuildingSynergies === 'function' && typeof playerRegions === 'function') {
      const roll = {};
      playerRegions().forEach(r => (cityBuildingSynergies(r) || []).forEach(s => {
        const e = roll[s.key] || (roll[s.key] = { label: s.label, n: 0, gold: 0, rom: 0 });
        e.n++; e.gold += (s.incomeBonus || 0); e.rom += (s.romanizationMult || 0);
      }));
      Object.keys(roll).forEach(k => {
        const e = roll[k], label = e.label + ' ×' + e.n;
        if (e.gold) eco.push(chip('urbs', label, '+' + e.gold + ' Au'));
        else if (e.rom) stb.push(chip('urbs', label, '+' + Math.round(e.rom * 100) + '% ' + II.flavour.t('assimilation.noun').toLowerCase()));
      });
    }
    if (typeof playerRegions === 'function' && typeof romanizationIncomeBonus === 'function') {
      let rz = 0;
      playerRegions().forEach(r => { rz += romanizationIncomeBonus(r) || 0; });
      if (rz > 0) eco.push(chip('capitolium', II.flavour.t('assimilation.noun'), '+' + rz + ' Au'));
    }
    // Two mission systems reach the same economic sites and stack: capstone unlocks and node buffs.
    if (typeof missionUnlockEcon === 'function') {
      const u = missionUnlockEcon() || {};
      const um = (v, label, list, lower) => { if (typeof v === 'number' && v !== 1) { const p = Math.round((v - 1) * 100); list.push(chip('laurus', label, sg(p) + '%', lower ? p > 0 : p < 0)); } };
      um(u.incomeMult, 'Unlock · city income', eco); um(u.tradePactMult, 'Unlock · trade pacts', eco);
      um(u.recruitMult, 'Unlock · recruiting', mil, true); um(u.mercMult, 'Unlock · mercenaries', mil, true);
    }
    // Only buff keys the game reads (mission-unlock-flags.md).
    if (typeof getMissionBuffValue === 'function') {
      const mb = (k, label, list, lower) => { const v = getMissionBuffValue(k) || 0; if (v) { const p = Math.round(v * 100); list.push(chip('laurus', label, sg(p) + '%', lower ? p > 0 : p < 0)); } };
      mb('global_income', 'Missions · income', eco); mb('building_cost_pct', 'Missions · building', eco, true);
      mb('recruit_cost_pct', 'Missions · recruiting', mil, true); mb('merc_cost_pct', 'Missions · mercenaries', mil, true);
      mb('infantry_attack', 'Missions · infantry attack', mil); mb('infantry_defense_owned', 'Missions · defence at home', mil);
      mb('romanization_rate_pct', 'Missions · ' + II.flavour.t('assimilation.noun').toLowerCase(), stb); mb('unrest_decay_pct', 'Missions · unrest fading', stb);
      mb('upkeep_pct', 'Missions · upkeep', mil, true);
      const mg = Math.round((getMissionBuffValue('morale_global') || 0) * 100), mo = Math.round((getMissionBuffValue('morale_owned') || 0) * 100);
      if (mg) mil.push(chip('laurus', 'Missions · morale', sg(mg)));
      if (mo) mil.push(chip('laurus', 'Missions · morale at home', sg(mo)));
      const tpf = getMissionBuffValue('trade_pact_income_flat') || 0;
      if (tpf) eco.push(chip('laurus', 'Missions · per trade pact', sg(tpf) + ' Au'));
    }
    const up = (typeof sumPlayerArmyUpkeepGold === 'function') ? sumPlayerArmyUpkeepGold() : 0;
    if (up > 0) neg.push(chip('cohors', 'Army upkeep', '−' + up + ' Au', true));
    const col = (g, title, list) => '<div class="rlm-bcol"><div class="rlm-bcol__k">' + ico(g) + title + '</div>'
      + (list.length ? list.join('') : '<span class="rlm-none">none</span>') + '</div>';
    return key('In force') + '<div class="rlm-band">' + col('aureus', 'Income', eco) + col('gladii', 'War', mil)
      + col('capitolium', 'Order', stb) + col('torch', 'Strains', neg) + '</div>';
  }

  function renderOverview() {
    const el = document.getElementById('factions-tabcontent-overview');
    if (!el || typeof G === 'undefined' || !G || !G.regions) return;
    el.innerHTML = _head() + '<div class="rlm-cols"><section>' + _treasury() + '</section><section>' + _powers() + '</section></div>'
      + '<section class="rlm-inforce">' + _inForce() + '</section>';
  }

  // ── Army ─────────────────────────────────────────────────────────────────────

  const CLS_GLYPH = { heavy: 'cohors', light: 'velites', cav: 'equites', arc: 'sagittarii' };

  /** Veterancy is tier-as-rank: T1 recruit, T2 veteran, T3 elite — counted over every land unit. */
  function _vet() {
    const V = (typeof VETERANCY !== 'undefined') ? VETERANCY : { xpToTier2: 90, xpToTier3: 340 };
    const out = { t1: 0, t2: 0, t3: 0, near: 0 };
    Object.values(G.armies || {}).forEach(a => {
      if (!a || (a.faction && a.faction !== pk()) || ((typeof isNavalArmy === 'function') && isNavalArmy(a))) return;
      (a.units || []).forEach(u => {
        const t = Math.max(1, Math.min(3, Number(u.tier) || 1)), xp = Number(u.xp) || 0;
        out['t' + t]++;
        if ((t === 1 && xp >= (V.xpToTier2 || 90) * 0.75) || (t === 2 && xp >= (V.xpToTier3 || 340) * 0.85)) out.near++;
      });
    });
    out.total = out.t1 + out.t2 + out.t3;
    return out;
  }

  /** How many player cities hold a harbour at each level (index = level). */
  function _harbours() {
    const out = [0, 0, 0, 0];
    if (typeof playerRegions !== 'function' || typeof buildingLevel !== 'function') return out;
    playerRegions().forEach(r => { const l = Math.max(0, Math.min(3, buildingLevel(r, 'harbor') || 0)); for (let i = 1; i <= l; i++) out[i]++; });
    return out;
  }

  // The people's special at the foot of its column, under a rule: a unit of its own beside the line
  // (docs/features/Implemented/unique-units.md §4b). Its gate as a state, ✓ once a city of yours can raise
  // it; dimmed until then. Its history and what it does behind the ?.
  function _special(fid, cls) {
    const S = II.armies.specialRealmState ? II.armies.specialRealmState(fid) : null;
    if (!S || S.sp.cls !== cls) return '';
    const sp = S.sp;
    return '<div class="rlm-tier-rule"></div><div class="rlm-tier rlm-tier--' + (S.ok ? 'ok' : 'locked') + ' rlm-tier--special">'
      + '<span class="rlm-tier__card" data-card-special="' + sp.id + '"></span>'
      + '<div><b>' + esc(sp.name) + help(II.armies.specialTip(sp), sp.name) + '</b>'
      + (S.ok ? '<span class="rlm-pos">' + esc(S.words) + ' · ✓</span>' : '<span class="rlm-gate"><span>' + esc(S.words) + '</span></span>') + '</div></div>';
  }

  function _tree(fid) {
    if (typeof getTroopTreeProgressLines !== 'function' || typeof getTroopTree !== 'function') return { html: '', tiers: 0 };
    const tree = getTroopTree(fid);
    let tiers = 0;
    const cols = getTroopTreeProgressLines(fid).map(line => {
      tiers += line.tier;
      const met = line.metrics || { level: 1, battles: 0 };
      const nodes = (tree && tree[line.classId]) || [];
      const rows = nodes.map((n, i) => {
        const t = i + 1, st = t <= line.tier ? 'ok' : t === line.tier + 1 ? 'next' : 'locked';
        const u = n.unlock || { level: 1, battles: 0 };
        const sub = st === 'next'
          ? '<span class="rlm-gate"><span class="' + (met.battles >= u.battles ? 'rlm-pos' : '') + '">' + ico('gladii') + met.battles + '/' + u.battles + '</span>'
            + '<span class="' + (met.level >= u.level ? 'rlm-pos' : '') + '">' + ico('sol') + 'Lv ' + met.level + '/' + u.level + '</span></span>'
          : '<span>' + (n.hp ? n.hp + ' hp' : '') + (st === 'ok' ? ' · ✓' : '') + '</span>';
        return '<div class="rlm-tier rlm-tier--' + st + '"><span class="rlm-tier__card" data-card="' + line.classId + ':' + t + '"></span>'
          + '<div><b>' + esc(n.name) + '</b>' + sub + '</div></div>';
      }).join('');
      return '<section class="rlm-tcol"><div class="rlm-tcol__k">' + ico(CLS_GLYPH[line.classId] || 'cohors') + esc(line.label) + '</div>' + rows
        + _special(fid, line.classId) + '</section>';
    }).join('');
    // Warships follow harbour level, not battles.
    const hb = _harbours();
    const best = hb[3] ? 3 : hb[2] ? 2 : hb[1] ? 1 : 0;
    const NAMES = { 1: II.navies.className(fid, 1), 2: II.navies.className(fid, 2), 3: II.navies.className(fid, 3) };
    const harbour = (II.flavour.building && II.flavour.building('harbor').name) || 'Harbour';
    const ships = [1, 2, 3].map(t => {
      const st = hb[t] > 0 ? 'ok' : t === best + 1 ? 'next' : 'locked';
      return '<div class="rlm-tier rlm-tier--' + st + ' rlm-tier--ship"><div><b>' + esc(NAMES[t]) + '</b><span>' + ico('harbor') + esc(harbour) + ' ' + ['', 'I', 'II', 'III'][t]
        + (hb[t] ? ' · ' + hb[t] + (hb[t] === 1 ? ' port' : ' ports') : '') + '</span></div></div>';
    }).join('');
    return {
      html: cols + '<section class="rlm-tcol rlm-tcol--sea"><div class="rlm-tcol__k">' + ico('navis') + 'Warships'
        + help('Warships follow harbour level, not battles: a level-' + Math.min(3, best + 1) + ' ' + esc(harbour.toLowerCase()) + ' builds the next.', 'Warships') + '</div>' + ships + '</section>',
      tiers: tiers + best,
    };
  }

  function _formations() {
    if (typeof FORMATION_MODS === 'undefined' || typeof FORMATION_INFO === 'undefined') return '';
    const forms = II.flavour.formations();
    const pc = (v, invert) => {
      if (v == null || v === 1) return ['', '—'];
      const d = Math.round((v - 1) * 100);
      return [(invert ? d < 0 : d > 0) ? 'rlm-pos' : 'rlm-neg', (d > 0 ? '+' : '') + d + '%'];
    };
    const notes = forms.map(f => FORMATION_INFO[f] && FORMATION_INFO[f].note).filter(Boolean).join(' ');
    return key('Formations', '', notes ? help(notes, 'Formations') : '') + '<div class="rlm-forms">' + forms.map(f => {
      const m = FORMATION_MODS[f] || {}, info = FORMATION_INFO[f] || { label: f };
      return '<div class="rlm-form"><b>' + esc(info.label) + '</b>' + [['Deal', pc(m.dealMult)], ['Take', pc(m.takeMult, true)],
        ['Cavalry', pc(m.cavBonus)], ['Arrows', pc(m.arrowResist, true)]].map(([k, [c, v]]) => '<div class="rlm-row"><span>' + k + '</span><b class="' + c + '">' + v + '</b></div>').join('') + '</div>';
    }).join('') + '</div>';
  }

  function _commanders() {
    const gens = (typeof playerGenerals === 'function') ? playerGenerals() : [];
    if (!gens.length) return key('Commanders', '<em>0</em>') + '<div class="rlm-none">None yet</div>';
    gens.sort((a, b) => (!!b.pendingSkillPick - !!a.pendingSkillPick) || ((b.level || 1) - (a.level || 1)));
    return key('Commanders', '<em>' + gens.length + '</em>') + '<div class="rlm-gens">' + gens.map(g => {
      const army = g.armyId && G.armies ? G.armies[g.armyId] : null;
      const at = army ? R(army.locationId) : (g.homeRegionId ? R(g.homeRegionId) : null);
      const sea = (typeof isAdmiral === 'function') && isAdmiral(g);
      const where = (army ? (sea ? 'commands a fleet' : 'leads an army') : (sea ? 'awaits a fleet' : 'awaits troops')) + (at ? ' · ' + at.name : '');
      const src = (II.portraits && II.portraits.src) ? II.portraits.src(g) : '';
      return '<button type="button" class="rlm-gen' + (g.pendingSkillPick ? ' is-alert' : '') + '" data-act="general" data-id="' + esc(g.id) + '">'
        + '<span class="rlm-bust">' + (src ? '<img src="' + src + '" alt="">' : '') + '</span>'
        + '<span><b>' + esc(g.name || 'Commander') + '</b><span>Lv ' + (g.level || 1) + ' · ' + esc(where) + '</span>'
        + '<em>' + (g.pendingSkillPick ? 'a skill to choose ›' : ((g.skills || []).length + ' skills')) + '</em></span></button>';
    }).join('') + '</div>';
  }

  function renderArmy() {
    const el = document.getElementById('factions-tabcontent-army');
    if (!el || typeof G === 'undefined' || !G || !G.regions) return;
    const fid = pk();
    const prog = (G.troopProgress && G.troopProgress[fid]) || {};
    const best = ((typeof playerGenerals === 'function') ? playerGenerals() : []).reduce((m, g) => Math.max(m, g.level || 1), 1);
    const v = _vet(), tree = _tree(fid);
    const pct = n => v.total ? (100 * n / v.total).toFixed(1) + '%' : '0%';
    // This turn's quotas: the levies each army may raise, the ships each shipyard may lay down.
    const land = Object.values(G.armies || {}).filter(a => a && (!a.faction || a.faction === pk()) && !((typeof isNavalArmy === 'function') && isNavalArmy(a)));
    const levyPer = (typeof ARMY_RECRUIT_BRANCHES_PER_TURN !== 'undefined') ? ARMY_RECRUIT_BRANCHES_PER_TURN : 3;
    const levyLeft = land.length * levyPer - land.reduce((s, a) => s + ((a.recruitLevyClasses || []).length), 0);
    let shipsCap = 0;
    if (typeof playerRegions === 'function' && typeof buildingLevel === 'function') {
      playerRegions().forEach(r => { if ((buildingLevel(r, 'harbor') || 0) > 0) shipsCap += (typeof harborBuildCap === 'function') ? harborBuildCap(r) : 1; });
    }
    const shipsLeft = shipsCap - Object.values(G.townShipBuilds || {}).reduce((s, n) => s + (Number(n) || 0), 0);
    el.innerHTML = '<div class="rlm-record">'
      + '<span>' + ico('gladii') + '<b>' + Math.max(0, Number(prog.battleWins) || 0) + '</b> battles won</span>'
      + '<span>' + ico('sol') + 'best general <b>Lv ' + best + '</b></span>'
      + '<span>' + ico('laurus') + '<b>' + tree.tiers + ' / 15</b> tiers'
      + help('Troop tiers are earned, not bought: every battle won counts toward all four at once, with your best general\'s level. Warships follow harbour level.', 'Tiers') + '</span>'
      + '<span class="rlm-record__vet">' + ico('vexillum') + 'soldiers <span class="rlm-vet"><i class="v3" style="--w:' + pct(v.t3) + '"></i><i class="v2" style="--w:' + pct(v.t2) + '"></i><i class="v1" style="--w:' + pct(v.t1) + '"></i></span>'
      + '<b>' + v.t3 + '</b> elite · <b>' + v.t2 + '</b> veteran · <b>' + v.t1 + '</b> recruit</span></div>'
      + '<div class="rlm-tree">' + tree.html + '</div>'
      + '<div class="rlm-foot"><section>' + key('This turn')
      + '<div class="rlm-row">' + ico('cohors') + '<span>Levies left</span><b>' + Math.max(0, levyLeft) + '</b></div>'
      + '<div class="rlm-row">' + ico('navis') + '<span>Ships left</span><b>' + (shipsCap ? Math.max(0, shipsLeft) : '—') + '</b></div>'
      + '<div class="rlm-row">' + ico('vexillum') + '<span>Close to promotion</span><b class="' + (v.near ? 'rlm-pos' : '') + '">' + v.near + '</b></div></section>'
      + '<section>' + _formations() + '</section><section>' + _commanders() + '</section></div>';
    // The cards are the dock's own (army-bar.js), painted for this faction; their count strip is hidden.
    if (II.ui && II.ui.armyBar && II.ui.armyBar.unitCard) {
      el.querySelectorAll('[data-card]').forEach(ph => {
        const p = ph.getAttribute('data-card').split(':');
        try { ph.appendChild(II.ui.armyBar.unitCard(p[0], +p[1], 1, fid)); } catch (e) { /* a missing sprite leaves the frame empty */ }
      });
      el.querySelectorAll('[data-card-special]').forEach(ph => {
        const sp = II.armies.specialById(ph.getAttribute('data-card-special'));
        try { if (sp) ph.appendChild(II.ui.armyBar.unitCard(sp.cls, 1, 1, fid, { special: sp.id })); } catch (e) { /* as above */ }
      });
    }
  }

  // ── the panel ──────────────────────────────────────────────────────────────

  const card = () => document.querySelector('#factions-modal .ii-modal__card');
  const boxes = () => ['#factions-tabcontent-overview', '#factions-tabcontent-army'].map(s => document.querySelector(s));

  /** Draw both tabs — the unseen one holds the card at the taller one's height (components.css
   *  .ii-modal__pane) — then fit the card to the window (modals.js setFactionsModalTab calls this). */
  function render() {
    renderOverview();
    renderArmy();
    if (II.panelFit) II.panelFit.fit(card(), boxes());
  }

  (function wire() {
    const m = document.getElementById('factions-modal');
    if (!m) return;
    m.addEventListener('click', e => {
      const t = e.target.closest('[data-realm-tab]');
      if (t) { setFactionsModalTab(t.getAttribute('data-realm-tab')); return; }
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      if (b.dataset.act === 'diplomacy' && II.diplomacyUi) II.diplomacyUi.open(b.dataset.fid);
      if (b.dataset.act === 'general' && typeof openGeneralProfile === 'function') openGeneralProfile(b.dataset.id);
    });
  })();

  II.realm = Object.assign(II.realm || {}, { render, renderOverview, renderArmy, watchFit: () => II.panelFit && II.panelFit.watch(card(), boxes), unwatchFit: () => II.panelFit && II.panelFit.unwatch(card()) });
})();

;
// js/army-bar-card.js
// ─────────────────────────────────────────────────────────────────────────────
// army-bar-card.js — the general's head and card in the army dock (campaign docks v2,
// docs/features/Implemented/campaign-docks-v2.md). II.ui.armyCard.
//
// The head (#cab-head, over his card where a city has its tabs): his name, his rank (and while he
// waits for troops, where), his banner — the mark on his standard (standards.js), a button that opens
// its choices on the line over the cards. The card (#cab-general): his portrait and level (the
// badge lights gold while a skill waits), his seven places for skills (one a level after the first: a
// learned skill in its path's colour, one that brings a battle ability ringed in gold, the waiting pick
// the sun, the rest to earn), his XP to the next level, his age and his record; at its foot his orders
// (army-bar.js) and his state. A fleet with no admiral: "<people> Fleet", No admiral, where to appoint
// one behind a ?. army-bar.js decides what is shown; this file only draws.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  const esc = s => escapeHtml(String(s == null ? '' : s));
  const ico = (g, cls) => '<span class="roman-ico roman-ico--' + g + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
  const roman = n => ROMAN[Math.max(0, Math.min(ROMAN.length - 1, n - 1))];
  const theirs = g => !!(g && g.faction && !II.utils.isPlayerKey(g.faction));

  /** His standard's mark as a button: pressed, its choices stand on the line (army-bar.js). An AI
   *  general's shows with no button. */
  function markEl(gen, pressed) {
    if (!gen || !II.standards) return null;
    const st = II.standards.of(gen), name = (window.GENERAL_STANDARD_DEVICE_NAMES || {})[st.device] || st.device;
    const dye = (window.GENERAL_STANDARD_DYES || []).find(d => d.id === st.dye);
    const el = document.createElement(theirs(gen) ? 'span' : 'button');
    el.className = 'dk-mark';
    el.title = 'His banner: ' + name + (dye ? ', ' + dye.name + ' ribbons' : '');
    if (!theirs(gen)) { el.type = 'button'; el.setAttribute('data-mark', ''); el.setAttribute('aria-pressed', String(!!pressed)); }
    el.appendChild(II.standards.picture(gen, 2));
    return el;
  }

  // His seven places, his XP, his age and record.
  function skillsHtml(gen, fleet) {
    if (!gen) {
      let slots = '';
      for (let i = 0; i < GENERAL_MAX_LEVEL - 1; i++) slots += '<span class="dk-slot is-locked" title="' + (fleet ? 'An admiral learns skills' : 'A general learns skills') + '"></span>';
      const tip = fleet ? 'An admiral commands the fleet in battle and learns skills as it fights. Appoint one in a city of yours with a harbour: Appoint, beside its name.'
        : 'A general leads the army in battle and learns skills as it fights. Appoint one in a city of yours: Appoint, beside its name.';
      return '<div class="dk-skills"><div class="dk-track">' + slots + '</div>'
        + '<div class="dk-facts">' + (fleet ? 'Appointed at a harbour of yours' : 'Appointed in a city of yours') + II.help.mark(tip, fleet ? 'Admiral' : 'General') + '</div></div>';
    }
    const tree = skillTreeForGen(gen), owned = (gen.skills || []).map(id => tree.find(n => n.id === id)).filter(Boolean);
    const picks = theirs(gen) ? 0 : (+gen.pendingSkillPick || 0), A = window.GENERAL_ABILITIES || {};
    let slots = '';
    for (let i = 0; i < GENERAL_MAX_LEVEL - 1; i++) {
      const n = owned[i];
      if (n) {
        const ab = n.ability && A[n.ability];
        slots += '<span class="gen-dockskill gen-path--' + n.path + ' dk-slot' + (ab ? ' is-ability' : '') + '" tabindex="0" title="' + esc(n.name + (ab ? ' — brings ' + ab.name + ' in battle' : '')) + '">' + ico(n.glyph) + '</span>';
      } else if (i < owned.length + picks) {
        slots += '<button type="button" class="dk-slot is-pick" title="A skill to choose: his profile" data-gen-open="' + esc(gen.id) + '">' + ico('sol') + '</button>';
      } else slots += '<span class="dk-slot is-locked" title="Level ' + roman(i + 2) + '"></span>';
    }
    const lv = gen.level || 1, max = lv >= GENERAL_MAX_LEVEL;
    const fill = max ? 100 : Math.max(0, Math.min(100, Math.round(100 * (gen.xp || 0) / generalXpToNext(lv))));
    const xp = theirs(gen) ? '' : '<div class="dk-xp"><span>' + roman(lv) + '</span><span class="dk-xp__bar" data-fill="' + fill + '"><i></i></span><span>' + (max ? '' : roman(lv + 1)) + '</span></div>';
    const b = gen.battles || 0, since = b - (gen.recordFrom || 0);
    const rec = gen.wins != null && since > 0 ? 'Won ' + gen.wins + ' of ' + since : b + (b === 1 ? ' battle' : ' battles');
    const age = typeof generalAge === 'function' ? generalAge(gen) : null;
    return '<div class="dk-skills"><div class="dk-track">' + slots + '</div>' + xp
      + '<div class="dk-facts">' + (age != null ? ico('hora') + 'Age ' + age + '<span class="dk-facts__dot">·</span>' : '') + ico('laurus') + esc(rec) + '</div></div>';
  }

  function portraitHtml(gen, fleet) {
    const src = gen && typeof generalPortraitImageSrc === 'function' ? generalPortraitImageSrc(gen) : null;
    const pick = gen && !theirs(gen) && (+gen.pendingSkillPick || 0) > 0;
    return '<div id="cab-portrait-wrap" class="' + (gen ? 'is-link' : '') + (pick ? ' has-pick' : '') + '"' + (gen ? ' title="His profile"' : '') + '>'
      + '<div id="cab-portrait">' + (src ? '<img class="cab-portrait-img" alt="" decoding="async" src="' + esc(src) + '">' : '')
      + (gen ? '<span id="cab-initials">' + esc(typeof initialsFromGeneralName === 'function' ? initialsFromGeneralName(gen.name) : '?') + '</span>' : ico(fleet ? 'navis' : 'vexillum'))
      + '</div>' + (gen ? '<span id="cab-badge">' + roman(gen.level || 1) + '</span>' : '') + '</div>';
  }

  /** Draw his head and his card. o: { fleet, line (the rank line's own words, else his rank), state:
   *  { word, key, tip } (the pill at the foot), mark: the banner's choices are open, cmds: true to keep
   *  a place for the orders (#cab-cmds, army-bar.js fills it) }. */
  function render(gen, o) {
    o = o || {};
    const head = document.getElementById('cab-head'), card = document.getElementById('cab-general');
    if (!head || !card) return;
    const people = II.flavour.adj('Cap');
    const name = gen ? gen.name : people + (o.fleet ? ' Fleet' : ' Army');
    const rank = gen ? (typeof generalRank === 'function' ? generalRank(gen) : '') : (o.fleet ? 'No admiral' : 'No general');
    head.innerHTML = '<div class="dk-name"><span id="cab-name" class="dk-name__t">' + esc(name) + '</span></div>'
      + '<div class="dk-line"><span id="cab-title" class="dk-line__t">' + esc(o.line || rank) + '</span></div>';
    const mark = markEl(gen, o.mark);
    if (mark) head.appendChild(mark);
    head.classList.toggle('has-mark', !!mark);
    card.innerHTML = '<div class="dk-body">' + portraitHtml(gen, o.fleet) + skillsHtml(gen, o.fleet) + '</div>'
      + '<div class="dk-foot"><div id="cab-cmds" class="cab-cmds dk-cmds"></div>'
      + (o.state ? '<span class="dk-pill dk-pill--' + o.state.key + '"' + (o.state.tip ? ' title="' + esc(o.state.tip) + '"' : '') + '>' + esc(o.state.word) + '</span>' : '') + '</div>';
    card.querySelectorAll('[data-fill]').forEach(e => e.style.setProperty('--fill', e.getAttribute('data-fill') + '%'));
    const wrap = document.getElementById('cab-portrait-wrap');
    if (wrap && gen) wrap.onclick = function () { if (typeof openGeneralProfile === 'function') openGeneralProfile(gen.id); };
  }

  /** The banner's choices on the line: his people's eight devices, a rule, the dyes; one another general
   *  of yours carries with his other half is greyed. Its tiles are painted in place (paintBanner). */
  function bannerHtml(gen) {
    const fid = gen.faction || II.utils.playerKey(), ch = II.generals.standardChoices(fid, gen.id), cur = II.standards.of(gen);
    return '<span class="cd-rail__well dk-std">' + ico('vexillum', 'cd-rail__g') + '<span class="cd-rail__name">Banner'
      + II.help.mark('His mark on his standard, on the map and in battle. No two of your generals carry the same pair: one another carries is greyed.', 'Banner') + '</span>'
      + '<span class="dk-std__devs">' + ch.devices.map(d => '<button type="button" class="dk-std__dev" data-std-dev="' + esc(d.id) + '" aria-pressed="' + (d.id === cur.device) + '"'
        + (d.taken ? ' disabled' : '') + ' title="' + esc(d.name + (d.taken ? ' — another of your generals carries it' : '')) + '"></button>').join('') + '</span>'
      + '<span class="dk-std__rule" aria-hidden="true"></span>'
      + '<span class="dk-std__dyes">' + ch.dyes.map(d => '<button type="button" class="dk-std__dye" data-std-dye="' + esc(d.id) + '" data-c="' + esc(d.c) + '" aria-pressed="' + (d.id === cur.dye) + '"'
        + (d.taken ? ' disabled' : '') + ' title="' + esc(d.name + (d.taken ? ' — another of your generals carries it' : '')) + '"></button>').join('') + '</span></span>';
  }
  function paintBanner(root, gen) {
    const fid = gen.faction || II.utils.playerKey();
    root.querySelectorAll('[data-std-dev]').forEach(b => b.appendChild(II.standards.tile(fid, b.getAttribute('data-std-dev'), 2)));
    root.querySelectorAll('[data-std-dye]').forEach(b => b.style.setProperty('--c', b.getAttribute('data-c')));
  }

  /** The generals aboard a fleet, on the line over its cards (army-bar.js): each his face (his profile), his name and
   *  level; the one who leads a landing says so, another with men may be given it (armies-aboard.js). '' with none. */
  function aboardHtml(fleet) {
    const ps = II.aboard.parties(fleet).filter(p => p.gen), lead = II.aboard.leader(fleet);
    if (!ps.length) return '';
    return '<span class="cd-rail__well dk-aboard">' + ps.map(p => {
      const g = p.gen, src = typeof generalPortraitImageSrc === 'function' ? generalPortraitImageSrc(g) : null;
      const cut = g.name.lastIndexOf(' ') + 1;
      const end = !p.units.length ? '<span class="dk-aboard__none">No men</span>'
        : g === lead ? '<span class="dk-aboard__lead" title="Leads ashore">' + ico('vexillum') + '<span class="dk-aboard__long">Leads ashore</span></span>'
          : '<button type="button" class="cab-btn" data-lead-ashore="' + esc(g.id) + '" title="Let him lead ashore"><span class="dk-aboard__long">Let him lead</span><span class="dk-aboard__short">Lead</span></button>';
      return '<span class="dk-aboard__man' + (g === lead ? ' is-lead' : '') + '">'
        + '<button type="button" class="dk-aboard__face" data-gen-open="' + esc(g.id) + '" title="' + esc(g.name + ': his profile') + '">' + (src ? '<img alt="" src="' + esc(src) + '">' : ico('vexillum')) + '</button>'
        + '<span class="dk-aboard__name" title="' + esc(g.name) + '"><span class="dk-aboard__first">' + esc(g.name.slice(0, cut)) + '</span>' + esc(g.name.slice(cut)) + '</span>'
        + '<span class="dk-aboard__lv">' + roman(g.level || 1) + '</span>' + end + '</span>';
    }).join('') + '</span>';
  }

  /** The army list's mark for a general: his banner at k 1, over his portrait's corner. */
  const listMark = gen => (gen && II.standards ? II.standards.picture(gen, 1) : null);

  II.ui = II.ui || {};
  II.ui.armyCard = Object.assign(II.ui.armyCard || {}, { render, bannerHtml, paintBanner, aboardHtml, listMark });
})();

;
