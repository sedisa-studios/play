// ── BATTLE SANDBOX — the custom battle screen ───────────────────────────────
// One screen, one rule (docs/features/Implemented/custom-battle-v2.md): the sides hold who fights and with what,
// the centre holds where and when. The panels are docked at the bottom, the chosen field, town or sea
// painted over the rest of the window as the live preview. A side: medallion, whose seat (the AI's with
// its difficulty), general, the army as the dock's own cards (army-bar.js), and in a siege the works or
// the walls. The centre: the battle's kind (Field · Siege · Sea) as tabs on top of it, painted tiles,
// dropdowns, Start battle at its foot. ‹ Title and Presets + Lab are small pills in the corners.
// The measuring tools fold under Lab, and what a control does sits behind a ? (help-marks.js).
// Everything renders from SBX.cfg (battle-sandbox.js) and writes back to it: choices carry data-bind
// (a path into the config) + data-value, steppers data-bind + data-step, the rest data-act. Loaded only
// by battle-sandbox.html, after battle-sandbox.js.

(function () {
  if (!window._sandboxMode) return;
  const S = II.battleSandbox;
  const SBX = S.SBX;

  const GREAT = ['rome','carthage','gaul','egypt','macedon','epirus','parthia','pontic','bithynia','attalid','galatia','cappadocia','seleucid','armenia'];
  // One minor per culture draw kit (battle-graphics-v2 slice 4) — defenders on land only; minors
  // fight with the neutral troop tree, as in the campaign.
  const MINORS = ['tribe_senones','tribe_edetani','polis_sparta','tribe_cherusci','tribe_massylii','tribe_delmati','tribe_dacian_orastie','tribe_palmyrene_clans','tribe_picentes',
    'tribe_scythae','tribe_kartli','tribe_nabataei','native_egypt'];
  const TERRAINS = ['plain', 'forest', 'hill', 'river_crossing', 'desert', 'shore'];
  const CLASSES = ['heavy', 'light', 'cav', 'arc'];
  const CLASS_WORD = { heavy: 'Infantry', light: 'Light', cav: 'Cavalry', arc: 'Archers' };
  const KINDS = [['field', 'Field', 'gladii'], ['siege', 'Siege', 'turris'], ['sea', 'Sea', 'navis']];
  // A dropdown's choices: [value, label, glyph, the label in its list when it says more]
  const SEASONS = [['Spring', 'Spring'], ['Summer', 'Summer'], ['Autumn', 'Autumn'], ['Winter', 'Winter']];
  const COVERS = [['auto', 'Auto', null, 'Auto — the terrain’s own'], ['grass', 'Grass'], ['forest', 'Forest'], ['scrub', 'Scrub'], ['sand', 'Sand']];
  const weatherChips = table => Object.keys(table || {}).map(k => [k, table[k].label]);   // data-weather.js
  // the sea battle's wind, as you (the attackers) have it (naval-v2.md §20); as it falls: rolled, its force the weather's
  const WINDS = [['random', 'As it falls'], ['calm', 'Calm'], ['with', 'Behind you'], ['against', 'In your face'], ['across', 'Across']];
  const HOURS = [['random', 'Any', null, 'Any — the omen’s, or the day'], ['dawn', 'Dawn'], ['day', 'Day'], ['bright', 'Noon'], ['golden', 'Afternoon'], ['dusk', 'Dusk'], ['eerie', 'Eerie']];
  const WALLS = [[1, 'I · Palisade', 'fort'], [2, 'II · Stone', 'fort'], [3, 'III · Citadel', 'turris']];
  const STATES = [['intact', 'Intact'], ['besieging', 'Battered'], ['crumbling', 'Crumbling'], ['breached', 'Breach open']];
  // A storm's (siege-v2.md §12–13): the land round the town, its water; the works by front (SIEGE_WORKS);
  // how far the battery has battered the walls for each state.
  const SIEGE_LAND = [['plain', 'Plain'], ['hills', 'Hills'], ['forest', 'Forest'], ['scrub', 'Scrub'], ['desert', 'Desert']];
  const WATER = [['none', 'Inland'], ['coast', 'Coast'], ['river', 'River']];
  const worksOf = kind => ((window.SIEGE_WORKS && SIEGE_WORKS[kind]) || []).map(x => [x.id, x.id === 'fire' ? 'Fire' : x.id === 'tower' ? 'Tower' : x.name, x.glyph]);
  const BATTERED = { intact: 0, besieging: 35, crumbling: 70, breached: 100 };
  const TOWN_WORD = { greek: 'Greek', roman: 'Roman', punic: 'Punic', gallic: 'Gallic', egypt: 'Egyptian', seleucid: 'Seleucid', parthian: 'Parthian' };
  const SHIPS = [['assault', 'Assault'], ['missile', 'Missile']];
  const LEVELS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];
  const CHARACTERS = [['', 'His people\u2019s'], ['steady', 'Steady'], ['bold', 'Bold'], ['cautious', 'Careful'], ['cunning', 'Cunning']];
  const MODES = [['simple', 'Simple'], ['advanced', 'Advanced']];   // the campaign's two (battle-mode.js)
  const RTS_MEN = [[10, '10'], [16, '16'], [30, '30']];
  const RTS_VIEW = [['2d', '2D'], ['3d', '3D']];
  const UNIT_ART = [['today', 'Today'], ['new', 'New']];
  // an Advanced battle's plain as it is now — obstacles, meadow, fuller land — or as it was (docs/features/Implemented/battle-obstacles.md)
  const LANDS = [['auto', 'Auto', null, 'Auto — by the defender’s people'], ['temperate', 'Northern'], ['highland', 'Highland'], ['mediterranean', 'Mediterranean'], ['steppe', 'Steppe'], ['riverland', 'River plain', null, 'River plain — Egypt, Babylon']];
  const TERRAIN_NEW = [['new', 'New'], ['before', 'As before']];
  const WAYS = [['mixed', 'As the game'], ['four', 'Four'], ['eight', 'Eight'], ['sixteen', 'Sixteen'], ['thirtytwo', 'Thirty-two']];
  // whose country lies round an Advanced battle's field (battle-rts-country.js): the defender's people, none, or a town style's
  const COUNTRIES = [['auto', 'Auto', null, 'Auto — the defender’s people'], ['off', 'Off', null, 'Off — the field as it was'], ['roman', 'Roman'], ['hellenistic', 'Greek'], ['macedonian', 'Macedonian'], ['pontic', 'Pontic'],
    ['punic', 'Punic'], ['iberian', 'Iberian'], ['illyrian', 'Illyrian'], ['caucasian', 'Caucasian'], ['egyptian', 'Egyptian'], ['parthian', 'Parthian'], ['arab', 'Nabataean'], ['numidian', 'Numidian'],
    ['gallic', 'Gallic'], ['germanic', 'Germanic'], ['dacian', 'Dacian'], ['steppe', 'Steppe']];
  // An Advanced battle's order buttons, the game's Settings › Display › Battle buttons (main-menu.js; battle-rts-ui.js reads the key)
  const RTS_MARKS = [[0, 'Icons and words'], [1, 'Icons only']], RTS_MARKS_KEY = 'ii_battle_marks';
  const _rtsMarks = () => { try { return localStorage.getItem(RTS_MARKS_KEY) === '1' ? 1 : 0; } catch (e) { return 0; } };
  const UNITS_MAX = 20, MARINES_MAX = 200, FLEET_MAX = () => window.BATTLE_SEA.fleetMax;   // (ships: of a whole fleet)
  const TILE_W = 200, TILE_H = 100;
  const CARD_ZOOMS = [1, 0.85, 0.72, 0.6];   // a big army's cards shrink before its panel takes the preview …
  const BAND_MAX = 0.75;                     // … the panels' most of the room below the top bar
  const SHELF_ZOOMS = [0.82, 0.7, 0.6];      // the shelf's cards, smaller only where it won't fit the window
  const CATAPULTS_LINE = -46;                // the deepest of a storm's works (siege-scene.js, in metres before the near's scale)

  const TIP = {
    seed: 'Empty: a new field and a new roll each battle. A number: the same battle again.',
    // (battle-mode.js's words: this page leaves that file out, it would set a campaign's battle up)
    battleMode: '<b>Simple</b> — you choose the formation and order the charge; the armies fight it out.<br>'
      + '<b>Advanced</b> — you place and command every unit yourself, on the ground the battle is fought over.',
    rtsMen: 'The men drawn for a full unit.',
    ways: 'How many ways a man can be drawn facing. The game on a PC has sixteen for men on foot and thirty-two for horses, camels and elephants. In 3D only.',
    unitArt: 'The men as they are today, or new (unit sprites v2): the foot taller, the light foot no longer a child\'s size, and fighting from the front and behind.',
    fieldLook: 'The plain with its crags, ruins and fallen trees, its meadow and the fuller land round it — or as it was before them.',
    land: 'What grows and lies on a field of grass: northern oaks and hedges, highland rocks, Mediterranean vines and olives, the bare steppe, or the great rivers’ palms and ditches. Forest, scrub and sand are lands of their own (Ground).',
    country: 'The country round the field — its village, farms and fields — as a people builds it. Auto: the defender’s people. Off: the field as it was (in 3D, F7 switches it in the battle).',
    rtsView: 'The field drawn flat from above, or in 3D with a free camera (a browser without WebGL 2 gets 2D). '
      + 'In 3D: left chooses, right orders, middle-drag turns and tilts, WASD moves, Q/E turn, C the camera\'s next place, F follows the fight.',
    navView: '<b>3D</b> — the sea and its ships in the round, turned and tilted as you like.<br><b>2D</b> — the same battle from above, in pixel art.',
    rtsMarks: 'The order buttons with their words, or their icons alone — the game\'s Settings › Display › Battle buttons.',
    measure: 'Runs this setup many times. Realtime is the battle you fight when you attack, played at a time-warp; '
      + 'auto-resolve is the formula for every battle the AI starts — the AI attacking your cities too. The realtime runs are for Simple battles.',
    walls: '<b>Intact</b> — the walls whole.<br>'
      + '<b>Battered</b> — merlons knocked off, scorch where the stones struck. Fewer arrows from them.<br>'
      + '<b>Crumbling</b> — cracks, a stretch of parapet fallen. Far fewer arrows.<br>'
      + '<b>Breach open</b> — a gap through the wall, its rubble a causeway into it.',
    land: 'The land round the town is its region\'s: its ground, and the sea or a river beside it. The town is the defender\'s people\'s.',
    works: 'What the siege built before the storm: at the gate axes, a ram or fire; at each stretch of wall ladders, a siege tower, '
      + 'a ramp or a mine; the battery\'s catapults (they batter the walls) and ballistae (they sweep them). '
      + 'With the walls breached the gate is broken with them: nothing to build there.',
  };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const ico = g => '<span class="roman-ico roman-ico--' + g + '" aria-hidden="true"></span>';
  const q = (html, label) => II.help.mark(html, label);
  const FD = fid => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid]) || {};
  const playable = fid => FACTION_TABS.find(t => t.id === fid);
  const shortName = fid => {
    const t = playable(fid);
    return t ? t.name.charAt(0) + t.name.slice(1).toLowerCase() : String(FD(fid).name || fid).replace(/^(The |Kingdom of |Empire of )/i, '');
  };
  const possessive = name => name + (/s$/i.test(name) ? '’' : '’s');
  const crest = fid => II.heraldry.medal(fid)
    ? '<span class="cb-crest">' + II.heraldry.medal(fid) + '</span>'
    : '<span class="cb-crest cb-crest--seal">' + ico('vexillum') + '</span>';
  const facVars = fid => '--fl:' + (FD(fid).light || '') + ';--fb:' + (FD(fid).border || '');
  const troopName = (fid, cls, tier) => {
    const tree = getTroopTree(fid) || {};
    return ((tree[cls] || [])[tier - 1] || {}).name || CLASS_WORD[cls];
  };
  // A people's special (data-units-special.js): its own cards and shelf line; `special` its key in
  // the composition.
  const specialOf = fid => II.armies.specialOf(fid);
  const unitName = (fid, cls, tier) => {
    if (cls !== 'special') return troopName(fid, cls, tier);
    const sp = specialOf(fid);
    return sp ? II.armies.specialTierName(sp, tier) : '';
  };
  const terLabel = t => t === 'shore' ? 'Shore' : ((typeof TERRAIN_TABLE !== 'undefined' && TERRAIN_TABLE[t] && TERRAIN_TABLE[t].label) || t);
  const seaTerrains = () => (typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.seaTerrain) || {};
  const POOL = (typeof MERC_POOL !== 'undefined' && Array.isArray(MERC_POOL)) ? MERC_POOL : [];
  // What can be hired: each band's line as a unit of its own, keyed 'band:class' (no band has two lines
  // of one class). The setup holds them as it holds a people's own, by tier: cfg[side].hired[key].t1…t3.
  const HIRABLE = POOL.flatMap(b => (b.units || []).filter(l => l.n > 0).map(line => ({ key: b.id + ':' + line.cls, band: b, line })));
  const hirable = key => HIRABLE.find(x => x.key === key);
  const hiredOf = sk => SBX.cfg[sk].hired || (SBX.cfg[sk].hired = {});
  const tiersSum = c => [1, 2, 3].reduce((a, t) => a + ((c && c['t' + t]) || 0), 0);
  // the tier one more joins: the one already fielded, else I
  const hireTier = c => [1, 2, 3].find(t => ((c && c['t' + t]) || 0) > 0) || 1;
  // a hired unit's edge over its base (armies.js mercUnitStats), in words
  const edgeWords = line => Object.keys(line.edge || {}).map(k => k + ' ' + (line.edge[k] > 0 ? '+' : '') + line.edge[k]).join(', ');
  // A unit's numbers (unit-stat-panel.js's six, by the battle's own resolvers). u: as ui.pop has it —
  // { kind: 'unit', cls ('special' for a people's), tier } | { kind: 'hired', key, tier } | { kind: 'ship', type, tier }.
  const STATS_LAND = [['Attack', 'attack'], ['Defence', 'defence'], ['Health', 'hp'], ['Armour', 'armour'], ['Morale', 'morale'], ['Charge', 'charge']];
  const STATS_SEA = [['Ram', 'ram'], ['Volley', 'volley'], ['Hull', 'hull'], ['Armour', 'hullArmour'], ['Morale', 'morale'], ['Marines', 'marines']];
  const statShown = (st, f) => (f === 'charge' && !(st[f] > 0) ? '—' : (st[f] || 0));
  function unitInfo(sk, u) {
    if (u.kind === 'ship') {
      const nv = SBX.cfg.nav[navKey(sk)], st = II.navies.stats(u.type, u.tier, nv.faction);
      return { name: st.name, st, rows: STATS_SEA, type: u.type, traits: II.navies.traits(nv.faction) };
    }
    const fid = SBX.cfg[sk].faction;
    if (u.kind === 'hired') {
      const x = hirable(u.key);
      return { name: x.line.name, cls: x.line.cls, rows: STATS_LAND, edge: x.line.edge || {},
        st: II.armies.unitStats({ cls: x.line.cls, tier: u.tier, isMerc: true, spriteFaction: x.band.spriteFaction, band: x.band.id }, fid) };
    }
    if (u.cls === 'special') {
      const sp = specialOf(fid);
      return { name: II.armies.specialTierName(sp, u.tier), cls: sp.cls, sp, rows: STATS_LAND, st: II.armies.unitStats({ cls: sp.cls, tier: u.tier, special: sp.id }, fid) };
    }
    return { name: troopName(fid, u.cls, u.tier), cls: u.cls, rows: STATS_LAND, st: getUnitStats(fid, u.cls, u.tier) };
  }
  // What it would meet: the other side's most numerous unit of its class, the higher tier on a tie; their
  // plain one at its tier where they field none. A guide, class against class. n: how many.
  function foeOf(sk, u, me) {
    const other = sk === 'attacker' ? 'defender' : 'attacker';
    if (u.kind === 'ship') {
      // (of its type: their most numerous size, the bigger on a tie)
      const f = SBX.cfg.nav[navKey(other)], t = [3, 2, 1].reduce((p, q) => ((f[u.type]['t' + q] || 0) > (f[u.type]['t' + p] || 0) ? q : p)), n = f[u.type]['t' + t] || 0;
      return Object.assign(unitInfo(other, { kind: 'ship', type: u.type, tier: n ? t : u.tier }), { fid: f.faction, n });
    }
    const cfg = SBX.cfg[other], fid = cfg.faction, cls = me.cls, sp = specialOf(fid), list = [];
    const add = (n, t, unit) => { if (n > 0) list.push({ n, t, unit }); };
    [1, 2, 3].forEach(t => {
      add((cfg.composition[cls] || {})['t' + t], t, { kind: 'unit', cls, tier: t });
      if (sp && sp.cls === cls) add((cfg.composition.special || {})['t' + t], t, { kind: 'unit', cls: 'special', tier: t });
      HIRABLE.filter(x => x.line.cls === cls).forEach(x => add((hiredOf(other)[x.key] || {})['t' + t], t, { kind: 'hired', key: x.key, tier: t }));
    });
    list.sort((a, b) => b.n - a.n || b.t - a.t);
    return Object.assign(unitInfo(other, list.length ? list[0].unit : { kind: 'unit', cls, tier: u.tier }), { fid, n: list.length ? list[0].n : 0 });
  }
  // The card's numbers beside what it would meet's, the better in green.
  function statsVs(sk, u, me) {
    const foe = foeOf(sk, u, me);
    return '<div class="cb-vs"><div class="cb-vs__head"><span>against</span> ' + esc(possessive(shortName(foe.fid))) + ' ' + esc(foe.name)
      + ' <em>' + (foe.n ? '×' + foe.n : 'none fielded') + '</em></div>' + me.rows.map(([label, f]) => {
        const a = Number(me.st[f]) || 0, b = Number(foe.st[f]) || 0;
        return '<div class="cb-vs__row"><span class="cb-vs__k">' + label + '</span><b' + (a > b ? ' class="is-up"' : a < b ? ' class="is-down"' : '') + '>' + statShown(me.st, f) + '</b>'
          + '<span class="cb-vs__bar"><i data-share="' + (a + b > 0 ? Math.round(a / (a + b) * 100) : 0) + '"></i></span><span class="cb-vs__them">' + statShown(foe.st, f) + '</span></div>';
      }).join('') + '</div>';
  }
  const traitsOf = sp => {
    const T = typeof SPECIAL_TRAIT_INFO !== 'undefined' ? SPECIAL_TRAIT_INFO : {};
    return '<div class="cb-traits">' + Object.keys(sp.traits || {}).filter(k => T[k]).map(k =>
      '<span class="cb-trait">' + ico(T[k].glyph) + esc(T[k].name) + q(esc(T[k].tip), T[k].name) + '</span>').join('') + '</div>';
  };
  // A people's ships' traits (II.navies.traits), as a special's are shown.
  const shipTraits = list => (list.length ? '<div class="cb-traits">' + list.map(t =>
    '<span class="cb-trait">' + ico(t.glyph) + esc(t.name) + q(esc(t.tip), t.name) + '</span>').join('') + '</div>' : '');
  // A card on + Add stands for: u, from its dataset.
  const cardUnit = card => {
    const d = card.dataset;
    return d.type ? { kind: 'ship', type: d.type, tier: +d.tier } : d.key ? { kind: 'hired', key: d.key, tier: +d.tier } : { kind: 'unit', cls: d.cls, tier: +d.tier };
  };
  // + Add's line under its cards: a unit's name and numbers, on hover, focus or the tap that adds it.
  function shelfStats(sk, u) {
    if (!u) return '';
    const me = unitInfo(sk, u), edge = me.edge || {};
    return '<b>' + esc(me.name) + '</b>' + me.rows.map(([label, f]) =>
      '<span>' + label + ' <i' + (edge[f] > 0 ? ' class="is-up"' : edge[f] < 0 ? ' class="is-down"' : '') + '>' + statShown(me.st, f) + '</i></span>').join('');
  }
  const shelfLine = sk => '<div class="cb-shelf__stats">' + shelfStats(sk, ui.shelf && ui.shelf.info) + '</div>';
  const navKey = sk => sk === 'attacker' ? 'atk' : 'def';
  const isSea = () => SBX.cfg.kind === 'sea';
  // the sea battle's 3D view: not on the phone yet, nor without WebGL 2
  const seaIn3d = () => !!II.seaBattle && II.seaBattle.supported();
  function getPath(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), SBX.cfg); }
  function setPath(path, value) {
    const parts = path.split('.');
    let cur = SBX.cfg;
    for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]] = cur[parts[i]] || {};
    cur[parts[parts.length - 1]] = value;
    S.saveCfg();
  }

  // What is open: a card's controls (pop), a side's shelf (+ Add), a side's faction list, the lab,
  // a dropdown's list (menu: its key).
  const ui = { pop: null, shelf: null, picker: null, lab: false, menu: null };
  let root, frame, top, body, bg, lab, tools, menu, veil;
  let _veilUp = true;   // the page opened on the loading screen (battle-sandbox.html)
  const frameZoom = () => parseFloat(getComputedStyle(frame).zoom) || 1;

  // ── controls ────────────────────────────────────────────────────────────────
  const num = v => typeof v === 'number' ? ' data-num="1"' : '';
  const toggles = (cls, bind, list, value) => '<div class="' + cls + '" role="group">' + list.map(([v, label, g]) =>
    '<button type="button" data-bind="' + bind + '" data-value="' + v + '"' + num(v) + ' aria-pressed="' + (String(v) === String(value)) + '">'
    + (g ? ico(g) : '') + esc(label) + '</button>').join('') + '</div>';
  const seg = (bind, list, value) => toggles('cb-seg', bind, list, value);
  const step = (bind, v, max, by) => {
    by = by || 1;
    return '<span class="cb-step">'
      + '<button type="button" data-bind="' + bind + '" data-step="' + -by + '" data-max="' + max + '" aria-label="Fewer"' + (v <= 0 ? ' disabled' : '') + '>−</button>'
      + '<span>' + v + '</span>'
      + '<button type="button" data-bind="' + bind + '" data-step="' + by + '" data-max="' + max + '" aria-label="More"' + (v >= max ? ' disabled' : '') + '>+</button></span>';
  };
  const eyebrow = (label, mark) => '<div class="cb-eyebrow">' + label + (mark || '') + '</div>';

  // A dropdown's label, its place in the config, its choices and default (menu key: name or name:arg).
  function listOf(key) {
    const [name, arg] = key.split(':');
    switch (name) {
      case 'cover': return { label: 'Ground', bind: 'cover', list: COVERS, dflt: 'auto' };
      case 'season': return { label: 'Season', bind: 'season', list: SEASONS, dflt: 'Summer' };
      case 'weather': return { label: 'Weather', bind: 'weather', list: weatherChips(window.WEATHERS), dflt: 'clear' };
      case 'navWeather': return { label: 'Weather', bind: 'navWeather', list: weatherChips(window.SEA_WEATHERS), dflt: 'clear' };
      case 'navWind': return { label: 'Wind', bind: 'navWind', list: WINDS, dflt: 'random' };
      case 'timeOfDay': return { label: 'Hour', bind: 'timeOfDay', list: HOURS, dflt: 'random' };
      case 'land': return { label: 'Land', bind: 'land', list: LANDS, dflt: 'auto' };
      case 'country': return { label: 'Country', bind: 'country', list: COUNTRIES, dflt: 'auto' };
      case 'navTimeOfDay': return { label: 'Hour', bind: 'navTimeOfDay', list: HOURS, dflt: 'random' };
      case 'water': return { label: 'Water', bind: 'siegeLand.water', list: WATER, dflt: 'none' };
      case 'fort': return { label: 'Level', bind: 'fort', list: WALLS, dflt: 2 };
      case 'siege': return { label: 'State', bind: 'siege', list: STATES, dflt: 'intact' };
      case 'gate': return { label: 'Gate', bind: 'works.gate', list: worksOf('gate'), dflt: 'ram' };
      case 'left': return { label: 'Left', bind: 'works.left', list: worksOf('wall'), dflt: 'ladders' };
      case 'right': return { label: 'Right', bind: 'works.right', list: worksOf('wall'), dflt: 'ladders' };
      case 'character': return { label: 'Character', bind: 'character', list: CHARACTERS, dflt: '' };
      case 'difficulty': return { label: 'Difficulty', bind: 'difficulty', list: LEVELS, dflt: 'normal' };
    }
    return null;
  }
  const chosen = L => { const v = getPath(L.bind); return v == null ? L.dflt : v; };
  // The one control for a value: its label over it; it opens its list (#cb-menu, menuHtml).
  const txt = s => '<span class="cb-opt__txt">' + esc(s) + '</span>';
  const optBtn = (key, label, value, off) => '<button type="button" class="cb-opt" data-act="menu" data-menu="' + key + '" aria-expanded="' + (ui.menu === key) + '"'
    + (off ? ' disabled' : '') + '>' + (label ? '<span class="cb-opt__k">' + label + '</span>' : '') + '<span class="cb-opt__v">' + value + (off ? '' : '<span class="cb-caret">▾</span>') + '</span></button>';
  // (off: its word instead of a choice, as a broken gate's)
  function opt(key, off) {
    const L = listOf(key), v = chosen(L), cur = L.list.find(x => String(x[0]) === String(v)) || L.list[0];
    return optBtn(key, L.label, off ? txt(off) : (cur[2] ? ico(cur[2]) : '') + txt(cur[1]), !!off);
  }
  const optStep = (label, bind, v, max, by) => '<div class="cb-opt cb-opt--step"><span class="cb-opt__k">' + label + '</span>' + step(bind, v, max, by) + '</div>';
  // An omen: its pixel sign in its severity's colour.
  const sevOf = o => o.severity === 'good' ? 'good' : o.severity === 'bad' ? 'bad' : 'weird';
  const omenIco = o => '<span class="omen-ico ' + esc(o.iconClass || '') + ' cb-sev--' + sevOf(o) + '" aria-hidden="true"></span>';
  const omenTable = key => key === 'navOmen' ? (typeof NAVAL_OMENS !== 'undefined' ? NAVAL_OMENS : {}) : (typeof OMENS !== 'undefined' ? OMENS : {});
  // (the general's skill: a path's first, or one of the four that bring an ability in Battle V3 — with the skills before
  // it, battle-sandbox.js buildFakeGeneral)
  const skillsT1 = () => (typeof GENERAL_SKILL_TREE !== 'undefined') ? GENERAL_SKILL_TREE.filter(s => s.tier === 1 || s.ability) : [];
  function omenOpt(key) {
    const v = SBX.cfg[key] || 'none', o = omenTable(key)[v];
    return optBtn(key, 'Omen', o ? omenIco(o) + txt(o.label || v) : ico(key === 'navOmen' ? 'navis' : 'oculus') + txt(v === 'random' ? 'Any' : 'None'));
  }

  // ── the top bar ─────────────────────────────────────────────────────────────
  function renderTop() {
    const home = document.body.classList.contains('is-touch-build') ? 'mobile.html' : 'index.html';
    // ?title=1: straight to the front door, no studio card or opening (index.html's head)
    top.innerHTML = '<div class="cb-pill cb-panel"><a class="cb-back" href="' + home + '?title=1">‹ Title</a></div>'
      + '<div class="cb-pill cb-panel"><button type="button" class="cb-lab" data-act="menu" data-menu="presets" aria-expanded="' + (ui.menu === 'presets') + '">' + ico('charta') + 'Presets<span class="cb-caret">▾</span></button>'
      + '<button type="button" class="cb-lab" data-act="lab" aria-expanded="' + ui.lab + '">' + ico('libra') + 'Lab<span class="cb-caret">▾</span></button></div>';
  }

  // ── a side ──────────────────────────────────────────────────────────────────
  // Whose seat: you, or the AI's, which a tap takes over.
  function seat(sk, fid) {
    if (sk === S.you()) return '<span class="cb-seat is-you">You</span>';
    if (isSea()) return '<button type="button" class="cb-seat" data-bind="youAre" data-value="' + sk + '" aria-pressed="false" title="Command this side">AI</button>';
    const style = II.battleFormation && II.battleFormation.style ? II.battleFormation.style(fid).id : '';
    return '<button type="button" class="cb-seat" data-bind="youAre" data-value="' + sk + '" aria-pressed="false" title="Command this side">AI</button>'
      + q((sk === 'attacker' ? 'The attacker' : 'The defender') + ' fights with the AI’s tactics and its people’s own formation, as in the campaign.'
        + (style ? ' Its line: <b>' + esc(style) + '</b>.' : '') + ' Tap <b>AI</b> to command this side.', 'AI command');
  }
  function sideHead(sk, fid, role, count, men) {
    const open = ' aria-expanded="' + (ui.picker === sk) + '"';
    return '<section class="cb-side cb-panel" data-side="' + sk + '" style="' + facVars(fid) + '">'
      + '<div class="cb-side__head"><button type="button" class="cb-who" data-act="picker"' + open + ' aria-label="Choose a people">' + crest(fid) + '</button>'
      + '<div class="cb-side__id"><div class="cb-side__role">' + role + seat(sk, fid) + '</div>'
      + '<button type="button" class="cb-side__name" data-act="picker"' + open + '><span>' + esc(shortName(fid)) + '</span><span class="cb-caret">▾</span></button></div>'
      + '<div class="cb-side__end">' + (sk === S.you() ? '' : opt('difficulty'))   // (the AI's strength, as a campaign at that level has it: difficulty.js)
      + '<div class="cb-side__count"' + (men ? ' title="' + men + ' men"' : '') + '>' + count + '</div></div></div>';
  }
  // The side's own lists lie over the field above it: its people to choose from.
  function picker(sk, fid) {
    if (ui.picker !== sk) return '';
    const list = ((isSea() || sk === 'attacker') ? GREAT : GREAT.concat(MINORS)).filter(f => sk !== S.you() || II.edition.plays(f));
    return '<div class="cb-picker" role="listbox">' + list.map(f =>
      '<button type="button" class="cb-picker__f" role="option" data-act="faction" data-value="' + f + '" aria-selected="' + (f === fid) + '" style="' + facVars(f) + '">'
      + crest(f) + '<span>' + esc(shortName(f)) + '</span></button>').join('') + '</div>';
  }

  function generalRow(sk) {
    const g = S.general(sk), lv = g.level;
    const skill = skillsT1().find(s => s.id === SBX.cfg[sk].general.skillId);
    return '<div class="cb-gen' + (lv ? '' : ' is-none') + '">'
      + '<span class="cb-gen__bust">' + (lv ? '<img alt="" src="' + II.portraits.src(g) + '">' : '') + '</span>'
      + '<div class="cb-gen__txt"><div class="cb-gen__k">' + (lv ? esc(generalCommandTitle(lv, g.faction)) : 'General') + '</div>'
      + '<div class="cb-gen__v">' + (lv ? esc(g.name) : 'None') + '</div></div>'
      + optStep('Level', sk + '.general.level', lv, GENERAL_MAX_LEVEL)
      + (lv ? optBtn('skill:' + sk, 'Skill', (skill ? ico(skill.glyph) : '') + txt(skill ? skill.name : 'None')) : '')
      + '</div>'
      + (sk !== S.you() && SBX.cfg.battleMode === 'advanced' && SBX.cfg.kind === 'field' ? '<div class="cb-opts">' + opt('character') + '</div>' : '');   // (an Advanced battle's enemy: how he judges)
  }

  // A storm's own: the attacker's works, the fronts in the order they stand on the wall …
  function worksBlock() {
    const W = SBX.cfg.works || {};
    return '<div class="cb-foot">' + eyebrow('Works', q(TIP.works, 'Works')) + '<div class="cb-groups"><div class="cb-opts cb-opts--3up">'
      + opt('left') + opt('gate', SBX.cfg.siege === 'breached' ? 'Broken' : null) + opt('right') + '</div><div class="cb-opts cb-opts--2up">'
      + optStep('Catapults', 'works.catapults', W.catapults || 0, 4)
      + optStep('Ballistae', 'works.ballistae', W.ballistae || 0, 4) + '</div></div></div>';
  }
  // … and the defender's walls, with the garrison's barricades (the main street first, then the left, the right).
  function wallsBlock() {
    const W = SBX.cfg.works || {}, town = II.siegeScene ? II.siegeScene.townOf(SBX.cfg.defender.faction) : '';
    const tip = TIP.walls + (town ? '<br>Built as a <b>' + esc(TOWN_WORD[town] || town) + '</b> town, the defender\'s people\'s.' : '');
    return '<div class="cb-foot">' + eyebrow('Walls', q(tip, 'Walls')) + '<div class="cb-groups"><div class="cb-opts cb-opts--2up">'
      + opt('fort') + opt('siege') + '</div><div class="cb-opts cb-opts--1up">'
      + optStep('Barricades', 'works.barricades', W.barricades || 0, 3) + '</div></div></div>';
  }

  function armySide(sk) {
    const cfg = SBX.cfg[sk], fid = cfg.faction, atk = sk === 'attacker';
    const sp = specialOf(fid), spc = (sp && cfg.composition.special) || {};
    const spN = [1, 2, 3].reduce((a, t) => a + (spc['t' + t] || 0), 0);
    const n = CLASSES.reduce((s, cls) => s + [1, 2, 3].reduce((a, t) => a + (cfg.composition[cls]['t' + t] || 0), 0), 0)
      + Object.values(hiredOf(sk)).reduce((s, c) => s + tiersSum(c), 0);
    const men = n * S.figScale() + (sp ? spN * sp.figures : 0);
    let h = sideHead(sk, fid, atk ? 'Attacker' : 'Defender', '<b>' + (n + spN) + '</b>units', men) + generalRow(sk);
    h += '<div class="cb-cards">';
    CLASSES.forEach(cls => [1, 2, 3].forEach(t => {
      const c = cfg.composition[cls]['t' + t] || 0;
      if (c > 0) h += '<span data-card="' + cls + ':' + t + ':' + c + ':' + fid + '"></span>';
    }));
    [1, 2, 3].forEach(t => { if (spc['t' + t] > 0) h += '<span data-card="special:' + t + ':' + spc['t' + t] + ':' + fid + '"></span>'; });
    // the hired after them, by class, in iron (mercenaries-v2.md)
    CLASSES.forEach(cls => HIRABLE.filter(x => x.line.cls === cls).forEach(x => [1, 2, 3].forEach(t => {
      const c = (hiredOf(sk)[x.key] || {})['t' + t] || 0;
      if (c > 0) h += '<span data-hired="' + x.key + '" data-t="' + t + '" data-n="' + c + '"></span>';
    })));
    h += addButton(sk) + '</div>';
    if (SBX.cfg.kind === 'siege') h += atk ? worksBlock() : wallsBlock();
    if (ui.shelf && ui.shelf.side === sk) h += armyShelf(sk, fid);
    return h + pop(sk) + picker(sk, fid) + '</section>';
  }
  const addButton = sk => '<button type="button" class="cb-add" data-act="shelf" aria-expanded="' + !!(ui.shelf && ui.shelf.side === sk) + '"><b>+</b>Add</button>';

  // + Add, over the field above the panel: the people's lines as columns, each tier a row, what is
  // already fielded numbered — and the mercenaries by class, a card to each kind (its tier is in the
  // controls of its card on the panel).
  function armyShelf(sk, fid) {
    const tab = ui.shelf.tab, cfg = SBX.cfg[sk], hired = hiredOf(sk);
    let h = '<div class="cb-shelf' + (tab === 'mercs' ? ' cb-shelf--wide' : '') + '"><div class="cb-shelf__tabs" role="tablist">'
      + '<button type="button" role="tab" data-act="shelf-tab" data-value="lines" aria-selected="' + (tab === 'lines') + '">' + esc(possessive(shortName(fid))) + ' lines</button>'
      + '<button type="button" role="tab" data-act="shelf-tab" data-value="mercs" aria-selected="' + (tab === 'mercs') + '">Mercenaries</button>'
      + '</div>';
    if (tab === 'mercs') {
      h += '<div class="cb-shelf__groups">' + CLASSES.map(cls => {
        const list = HIRABLE.filter(x => x.line.cls === cls);
        return !list.length ? '' : '<span class="cb-shelf__line">' + CLASS_WORD[cls] + '</span><div class="cb-shelf__row">'
          + list.map(x => '<span data-hired="' + x.key + '" data-add="1" data-t="' + hireTier(hired[x.key]) + '" data-n="' + (tiersSum(hired[x.key]) || '+') + '"></span>').join('') + '</div>';
      }).join('') + '</div>';
    } else {
      const sp = specialOf(fid), lines = CLASSES.concat(sp ? ['special'] : []);
      h += '<div class="cb-shelf__grid cb-shelf__grid--' + lines.length + '">'
        + lines.map(cls => '<span class="cb-shelf__line">' + (cls === 'special' ? esc(sp.name) : CLASS_WORD[cls]) + '</span>').join('')
        + [1, 2, 3].map(t => lines.map(cls => '<span data-card="' + cls + ':' + t + ':' + (((cfg.composition[cls] || {})['t' + t]) || '+') + ':' + fid + '" data-add="1"></span>').join('')).join('')
        + '</div>';
    }
    return h + shelfLine(sk) + '</div>';
  }

  const fleetN = f => tiersSum(f.assault) + tiersSum(f.missile);
  function fleetSide(sk) {
    const k = navKey(sk), f = SBX.cfg.nav[k], fid = f.faction, n = fleetN(f);
    let h = sideHead(sk, fid, sk === 'attacker' ? 'Attacker' : 'Defender', '<b>' + n + '</b>ships');
    h += '<div class="cb-cards">';
    SHIPS.forEach(([type]) => [1, 2, 3].forEach(t => { if (f[type]['t' + t] > 0) h += '<span data-ship="' + type + ':' + t + ':' + fid + ':' + f[type]['t' + t] + '"></span>'; }));
    h += addButton(sk) + '</div>';
    h += '<div class="cb-foot"><div class="cb-opts">' + optStep('Aboard', 'nav.' + k + '.marines', f.marines || 0, MARINES_MAX, 10) + '</div></div>';
    if (ui.shelf && ui.shelf.side === sk) {
      h += '<div class="cb-shelf"><div class="cb-shelf__grid cb-shelf__grid--2">' + SHIPS.map(([, label]) => '<span class="cb-shelf__line">' + label + '</span>').join('')
        + [1, 2, 3].map(t => SHIPS.map(([type]) => '<span data-ship="' + type + ':' + t + ':' + fid + ':' + (f[type]['t' + t] || '+') + '" data-add="1"></span>').join('')).join('') + '</div>' + shelfLine(sk) + '</div>';
    }
    return h + pop(sk) + picker(sk, fid) + '</section>';
  }

  const sizeRow = p => '<div class="cb-pop__row">' + (p.kind === 'ship' ? 'Size' : 'Tier') + '<div class="cb-seg" role="group">' + [1, 2, 3].map(t =>
    '<button type="button" data-act="tier" data-value="' + t + '" aria-pressed="' + (t === p.tier) + '">' + ['I', 'II', 'III'][t - 1] + '</button>').join('') + '</div></div>';
  // A card's controls, opened on it: placed over the card once drawn (placePop).
  function pop(sk) {
    const p = ui.pop;
    if (!p || p.side !== sk) return '';
    const me = unitInfo(sk, p), edge = p.kind === 'hired' ? edgeWords(hirable(p.key).line) : '';
    let h = '<div class="cb-pop"><div class="cb-pop__name">' + esc(me.name) + '</div>' + (edge ? '<div class="cb-pop__edge">' + esc(edge) + '</div>' : '')
      + statsVs(sk, p, me) + (me.sp ? traitsOf(me.sp) : me.traits ? shipTraits(me.traits) : '');
    if (p.kind === 'ship') {
      const bind = 'nav.' + navKey(sk) + '.' + p.type + '.t' + p.tier, n = getPath(bind) || 0;
      h += sizeRow(p) + '<div class="cb-pop__row">Ships' + step(bind, n, n + FLEET_MAX() - fleetN(SBX.cfg.nav[navKey(sk)])) + '</div>';
    } else {
      const bind = sk + (p.kind === 'hired' ? '.hired.' + p.key : '.composition.' + p.cls) + '.t' + p.tier;
      h += sizeRow(p)
        + '<div class="cb-pop__row">Units' + step(bind, getPath(bind) || 0, UNITS_MAX) + '</div>';
    }
    return h + '<button type="button" class="cb-pop__rm" data-act="remove">Remove</button></div>';
  }

  // ── where and when ──────────────────────────────────────────────────────────
  // The painted tiles (extra: what fills a free cell), then the dropdowns, on every tab.
  const tiles = (bind, list, value, extra) => '<div class="cb-terrains" role="group">' + list.map(([v, label, tile]) =>
    '<button type="button" class="cb-ter" data-bind="' + bind + '" data-value="' + v + '" aria-pressed="' + (String(v) === String(value)) + '">'
    + '<canvas data-tile="' + tile + '" width="' + TILE_W + '" height="' + TILE_H + '"></canvas><span>' + esc(label) + '</span></button>').join('') + (extra || '') + '</div>';
  const grid = (...items) => '<div class="cb-opts cb-opts--grid cb-opts--' + items.length + '">' + items.join('') + '</div>';
  function fieldPanel() {
    const cfg = SBX.cfg;
    let h = '<section class="cb-field cb-panel">';
    if (isSea()) {
      const ST = seaTerrains(), keys = Object.keys(ST);
      h += '<div class="cb-fieldhead">' + eyebrow('The sea', q(keys.map(k => '<b>' + esc(ST[k].label) + '</b> — ' + esc(ST[k].desc)).join('<br>'), 'The sea'))
        + (seaIn3d() ? '<div class="cb-fieldhead__mode">' + seg('navView', RTS_VIEW, cfg.navView === '2d' ? '2d' : '3d') + q(TIP.navView, 'View') + '</div>' : '') + '</div>'
        + tiles('nav.terrain', keys.map(k => [k, ST[k].label, 'sea:' + k]), cfg.nav.terrain)
        + grid(opt('navWeather'), opt('navWind'), opt('navTimeOfDay'), omenOpt('navOmen'));
    } else if (cfg.kind === 'siege') {
      const L = cfg.siegeLand || {};
      h += eyebrow('Land', q(TIP.land, 'Land'))
        + tiles('siegeLand.kind', SIEGE_LAND.map(([k, label]) => [k, label, 'land:' + k]), L.kind || 'plain', opt('water'))
        + grid(opt('season'), opt('weather'), opt('timeOfDay'), omenOpt('omen'));
    } else {
      h += '<div class="cb-fieldhead">' + eyebrow('Battlefield') + '<div class="cb-fieldhead__mode">' + seg('battleMode', MODES, cfg.battleMode) + q(TIP.battleMode, 'Simple or Advanced') + '</div></div>'
        + tiles('terrain', TERRAINS.map(t => [t, terLabel(t), 'field:' + t]), cfg.terrain)
        + grid(opt('cover'), opt('season'), opt('weather'), opt('timeOfDay'), omenOpt('omen'));
    }
    return '<div class="cb-centre">' + toggles('cb-kinds', 'kind', KINDS, cfg.kind) + h
      + '<button type="button" class="cb-start" data-act="start">Start battle ›</button></section></div>';
  }

  // ── the open list ───────────────────────────────────────────────────────────
  // A dropdown's choices; an omen (Any, None, then the signs by their severity), a general's skill,
  // the saved presets and the place to name a new one.
  function menuHtml(key) {
    const item = (bind, v, inner, on) => '<button type="button" class="cb-menu__item" data-bind="' + bind + '" data-value="' + esc(v) + '"' + num(v) + ' aria-pressed="' + !!on + '">' + inner + '</button>';
    if (key === 'omen' || key === 'navOmen') {
      const table = omenTable(key), v = SBX.cfg[key] || 'none';
      let h = '<div class="cb-menu__top">' + item(key, 'random', ico(key === 'navOmen' ? 'navis' : 'oculus') + 'Any — the wheel', v === 'random')
        + item(key, 'none', 'None — no augury', v === 'none') + '</div><div class="cb-menu__cols">';
      [['good', 'Favourable'], ['bad', 'Ill'], ['weird', 'Strange']].forEach(([sev, label]) => {
        const ids = Object.keys(table).filter(id => sevOf(table[id]) === sev);
        if (ids.length) h += '<div class="cb-menu__col"><div class="cb-eyebrow">' + label + '</div>'
          + ids.map(id => item(key, id, omenIco(table[id]) + esc(table[id].label || id), id === v)).join('') + '</div>';
      });
      return h + '</div>';
    }
    if (key.indexOf('skill:') === 0) {
      const sk = key.slice(6), bind = sk + '.general.skillId', v = SBX.cfg[sk].general.skillId || '';
      return item(bind, '', 'None', !v) + skillsT1().map(s => item(bind, s.id, ico(s.glyph)
        + '<span class="cb-menu__txt"><b>' + esc(s.name) + '</b><small>' + esc(s.desc) + '</small></span>', s.id === v)).join('');
    }
    if (key === 'presets') {
      return S.loadPresets().map((p, i) => '<div class="cb-menu__row">'
        + '<button type="button" class="cb-menu__item" data-act="preset-load" data-i="' + i + '">' + esc(p.name || ('Preset ' + (i + 1))) + '</button>'
        + '<button type="button" class="cb-menu__del" data-act="preset-del" data-i="' + i + '" aria-label="Delete ' + esc(p.name || '') + '">×</button></div>').join('')
        + '<div class="cb-menu__save"><input class="cb-in" type="text" id="sbx-preset-name" placeholder="Name this setup"><button type="button" class="cb-btn" data-act="preset-save">Save</button></div>';
    }
    const L = listOf(key), v = chosen(L);
    return L.list.map(x => item(L.bind, x[0], (x[2] ? ico(x[2]) : '') + esc(x[3] || x[1]), String(x[0]) === String(v))).join('');
  }
  function syncMenu() {
    const anchor = ui.menu && root.querySelector('[data-menu="' + ui.menu + '"]');
    root.querySelectorAll('[data-act="menu"]').forEach(b => b.setAttribute('aria-expanded', String(!!anchor && b === anchor)));
    if (!anchor || !anchor.offsetParent) { ui.menu = null; menu.hidden = true; menu.innerHTML = ''; return; }
    menu.className = 'cb-menu cb-menu--' + ui.menu.split(':')[0];
    menu.innerHTML = menuHtml(ui.menu);
    menu.hidden = false;
    menu.style.left = menu.style.top = '0px';
    // under its chip (over it when there is no room below), kept inside the frame; the frame is
    // zoomed by --ui-fit, and the menu's place is in its units
    const z = frameZoom();
    const fr = frame.getBoundingClientRect(), ar = anchor.getBoundingClientRect(), mr = menu.getBoundingClientRect();
    const W = fr.width / z, H = fr.height / z, w = mr.width / z, h = mr.height / z;
    const below = (ar.bottom - fr.top) / z + 4, above = (ar.top - fr.top) / z - 4 - h;
    menu.style.left = Math.round(Math.max(8, Math.min((ar.left - fr.left) / z, W - w - 8))) + 'px';
    menu.style.top = Math.round(below + h <= H - 8 ? below : Math.max(8, above)) + 'px';
  }

  // ── drawing ─────────────────────────────────────────────────────────────────
  // The side you command is a people the edition plays (the demo's: Rome, edition.js); the other may be any.
  function seatPlayable() {
    const you = S.you(), side = isSea() ? SBX.cfg.nav[navKey(you)] : SBX.cfg[you];
    if (side && !II.edition.plays(side.faction)) { side.faction = 'rome'; S.saveCfg(); }
  }
  function renderBody() {
    seatPlayable();
    body.innerHTML = (isSea() ? fleetSide('attacker') : armySide('attacker')) + fieldPanel()
      + (isSea() ? fleetSide('defender') : armySide('defender'));
    paintCards();
    fitCards();
    placePop();
    placeOver();
    paintTiles();
    syncMenu();
  }

  // The placeholders become the dock's own cards.
  function paintCards() {
    const AB = II.ui.armyBar;
    body.querySelectorAll('[data-card]').forEach(ph => {
      const [cls, t, n, fid] = ph.dataset.card.split(':');
      const sp = cls === 'special' ? specialOf(fid) : null;
      if (cls === 'special' && !sp) { ph.remove(); return; }
      const card = sp ? AB.unitCard(sp.cls, +t, n === '+' ? '+' : +n, fid, { special: sp.id }) : AB.unitCard(cls, +t, n === '+' ? '+' : +n, fid);
      card.title = ph.dataset.add ? '' : unitName(fid, cls, +t);
      Object.assign(card.dataset, { act: ph.dataset.add ? 'add' : 'unit', cls, tier: t });
      if (ph.dataset.add && n !== '+') card.classList.add('is-on');
      const p = ui.pop;
      if (!ph.dataset.add && p && p.kind === 'unit' && p.cls === cls && p.tier === +t && p.side === sideOf(ph)) card.classList.add('is-open');
      ph.replaceWith(asButton(card));
    });
    body.querySelectorAll('[data-hired]').forEach(ph => {
      const x = hirable(ph.dataset.hired), add = ph.dataset.add, t = +ph.dataset.t, n = ph.dataset.n;
      if (!x) { ph.remove(); return; }
      const card = AB.unitCard(x.line.cls, t, n === '+' ? '+' : +n, x.band.spriteFaction, { look: mercBandLook(x.band.id), hired: true, band: x.band.id });
      card.title = add ? '' : x.line.name;
      Object.assign(card.dataset, { act: add ? 'hire' : 'hired', key: x.key, tier: t });
      if (add && n !== '+') card.classList.add('is-on');
      const p = ui.pop;
      if (!add && p && p.kind === 'hired' && p.key === x.key && p.tier === t && p.side === sideOf(ph)) card.classList.add('is-open');
      ph.replaceWith(asButton(card));
    });
    // a fleet's ships by their type: the dock's card, numbered by its ships rather than its hull
    body.querySelectorAll('[data-ship]').forEach(ph => {
      const [type, t, fid, n] = ph.dataset.ship.split(':');
      const card = AB.shipCard({ type, tier: +t }, fid), count = card.querySelector('.cab-card-strength');
      if (count) count.textContent = n;
      Object.assign(card.dataset, { act: ph.dataset.add ? 'add-ship' : 'ship', type, tier: t });
      if (ph.dataset.add && n !== '+') card.classList.add('is-on');
      const p = ui.pop;
      if (!ph.dataset.add && p && p.kind === 'ship' && p.type === type && p.tier === +t && p.side === sideOf(ph)) card.classList.add('is-open');
      asButton(card);
      if (ph.dataset.add) { ph.replaceWith(card); return; }
      const wrap = document.createElement('div');
      wrap.className = 'cb-ship';
      wrap.append(card, Object.assign(document.createElement('span'), { className: 'cb-ship__k', textContent: SHIPS.find(x => x[0] === type)[1] }));
      ph.replaceWith(wrap);
    });
  }
  const sideOf = el => { const s = el.closest('[data-side]'); return s ? s.dataset.side : null; };
  function asButton(card) {
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    return card;
  }

  // Big armies: the cards shrink, a step at a time, until the panels leave the preview its room; where
  // no step does (the panel's other rows are what is tall), the biggest cards that fit the window at all.
  function fitCards() {
    const room = body.getBoundingClientRect().height;
    const fits = (z, max) => {
      body.style.setProperty('--cb-card-zoom', z);
      return Array.from(body.children).every(p => p.getBoundingClientRect().height <= max);
    };
    if (!CARD_ZOOMS.some(z => fits(z, room * BAND_MAX))) CARD_ZOOMS.some(z => fits(z, room));
    // (the centre panel is never shorter than the sides)
    const side = body.querySelector('.cb-side');
    body.style.setProperty('--cb-side-h', Math.ceil(side.getBoundingClientRect().height / frameZoom()) + 'px');
  }

  // Over the card (under it is the window's edge), rising above the panel as far as it must, under
  // the corner pills.
  function placePop() {
    const p = body.querySelector('.cb-pop');
    if (!p) return;
    const side = p.parentElement, card = side.querySelector('.cb-cards .is-open');
    if (!card) { ui.pop = null; p.remove(); return; }
    const z = frameZoom(), sr = side.getBoundingClientRect(), cr = card.getBoundingClientRect(), pr = p.getBoundingClientRect();
    p.style.left = Math.round(Math.max(0, Math.min((cr.left - sr.left) / z, (sr.width - pr.width) / z - 8))) + 'px';
    p.style.top = Math.round(Math.max(top.getBoundingClientRect().bottom + 6 - sr.top, cr.top - sr.top - pr.height - 6) / z) + 'px';
    p.querySelectorAll('[data-share]').forEach(i => i.style.setProperty('--share', i.dataset.share + '%'));
  }
  // A side's shelf and people stand on its top edge, over the field; in a short window they come down
  // only as far as they must to stay under the top bar.
  function placeOver() {
    const limit = top.getBoundingClientRect().bottom + 6, room = frame.getBoundingClientRect().bottom - 8 - limit;
    body.querySelectorAll('.cb-shelf, .cb-picker').forEach(el => {
      el.style.marginBottom = '';
      SHELF_ZOOMS.some(z => { el.style.setProperty('--cb-shelf-zoom', z); return el.getBoundingClientRect().height <= room; });
      const over = limit - el.getBoundingClientRect().top;
      if (over > 0) el.style.marginBottom = -Math.ceil(over / frameZoom()) + 'px';
    });
  }

  // The ground's look for a terrain: the cover picked (campaign-terrain.md §6), else the terrain's own.
  const groundOf = ter => {
    const cover = SBX.cfg.cover && SBX.cfg.cover !== 'auto' ? SBX.cfg.cover : null;
    return { terrainType: ter, sceneTerrain: cover ? II.terrain.themeOf(cover) : ter, cover };
  };
  // The land round a town (SIEGE_LANDS) as the field's painter takes it.
  const landGround = k => {
    const L = window.SIEGE_LANDS[k] || window.SIEGE_LANDS.plain;
    return { terrainType: L.terrain === 'med' ? 'plain' : L.terrain, sceneTerrain: II.terrain.themeOf(L.cover), cover: L.cover };
  };

  // The tiles: each 'field:terrain', 'land:kind' or 'sea:water' in the chosen season and ground,
  // painted once and kept.
  const _tiles = new Map();
  const tileKey = spec => spec + (spec.indexOf('sea:') === 0 ? '' : '|' + (SBX.cfg.season || 'Summer') + (spec.indexOf('field:') === 0 ? '|' + (SBX.cfg.cover || 'auto') : ''));
  function tile(spec) {
    const key = tileKey(spec);
    if (!_tiles.has(key)) {
      const [kind, id] = spec.split(':');
      const c = document.createElement('canvas');
      c.width = TILE_W; c.height = TILE_H;
      const ctx = c.getContext('2d');
      try {
        if (kind === 'sea') {
          NAVAL_SCENE.draw(ctx, { W: TILE_W, H: TILE_H, terrain: (seaTerrains()[id] || {}).render || 'open', px: 2, seed: 7, light: 'day' });
        } else {
          II.scene.drawBackdrop(ctx, Object.assign(kind === 'land' ? landGround(id) : groundOf(id), { width: TILE_W, height: TILE_H, season: SBX.cfg.season || 'Summer',
            light: 'day', seed: 3, navalInvasion: id === 'shore', horizonY: 30, fieldTop: 35 }));
        }
      } catch (e) { console.error('[custom battle] tile', spec, e); }
      _tiles.set(key, c);
    }
    return _tiles.get(key);
  }
  function paintTiles() {
    const todo = Array.from(body.querySelectorAll('canvas[data-tile]'));
    const next = () => {
      while (todo.length) {
        const cv = todo.shift();
        if (!cv.isConnected) continue;
        const fresh = !_tiles.has(tileKey(cv.dataset.tile));
        cv.getContext('2d').drawImage(tile(cv.dataset.tile), 0, 0);
        if (fresh) { setTimeout(next, 0); return; }   // one new painting a turn keeps the page live
      }
    };
    next();
  }

  // Over the panels: the chosen battlefield in its season, hour and weather (the sea for a sea battle),
  // the screen's live preview.
  let _bgKey = '', _bgT = 0;
  let _camKey = '', _cam = null;   // the storm's scene, baked: built again only when it changes
  // How far the storm's scene is raised so the works in front of the wall stand clear of the panels
  // (down to its deepest, the catapults' line); no further than its foot reaching the sides' top, or the
  // fill below it would show; in a short window the wall's top stays under the corner pills.
  const bandTop = () => Math.min.apply(null, Array.from(body.children).map(p => p.getBoundingClientRect().top));
  function stormLift(cam, h) {
    const ky = h / Math.max(1, window.innerHeight);
    const panels = bandTop() * ky, bar = top.getBoundingClientRect().bottom * ky;
    const foot = cam.at(0, cam.near * CATAPULTS_LINE).Y, wallTop = cam.at(0, 0, cam.S.WHm).Y;
    const sides = body.querySelector('.cb-side').getBoundingClientRect().top * ky;
    return Math.round(Math.max(0, Math.min(foot + 10 - panels, h - sides, wallTop - bar - 8)));
  }
  // Below a raised scene's foot: the bare ground under its works, mirrored, over and over.
  function fillBelow(ctx, end, bare, w, h) {
    const n = Math.min(end, Math.max(24, Math.round(end - bare)));
    if (n <= 0) return;
    ctx.imageSmoothingEnabled = false;
    for (let y = end, flip = true; y < h; y += n, flip = !flip) {
      ctx.save();
      if (flip) { ctx.translate(0, y + end); ctx.scale(1, -1); } else ctx.translate(0, y - end + n);
      ctx.drawImage(bg, 0, end - n, w, n, 0, end - n, w, n);
      ctx.restore();
    }
  }
  function paintBg() {
    const cfg = SBX.cfg, sea = isSea();
    const k = Math.min(1, 1920 / Math.max(1, window.innerWidth), 1080 / Math.max(1, window.innerHeight));
    const w = Math.round(window.innerWidth * k), h = Math.round(window.innerHeight * k);
    const hour = sea ? cfg.navTimeOfDay : cfg.timeOfDay;
    const light = hour && hour !== 'random' ? hour : 'day';
    const storm = cfg.kind === 'siege' && !!II.siegeScene;
    const shoreRight = !sea && cfg.terrain === 'shore' && S.you() === 'defender';
    const stormKey = storm ? JSON.stringify([w, h, cfg.siegeLand, cfg.works, cfg.fort, cfg.siege, cfg.defender.faction, cfg.season, cfg.weather, light]) : '';
    const key = [w, h, cfg.kind, sea ? cfg.nav.terrain : cfg.terrain, cfg.cover, cfg.season, light, shoreRight, sea ? cfg.navWeather : cfg.weather].join('|')
      + (storm ? '|' + stormKey + '|' + Math.round(bandTop()) : '');
    if (key === _bgKey || !w || !h) return;
    _bgKey = key;
    clearTimeout(_bgT);
    _bgT = setTimeout(() => {
      bg.width = w; bg.height = h;
      const ctx = bg.getContext('2d');
      const grade = horizonY => {
        const wl = II.scene.weatherLook(cfg.weather || 'clear', 'none');
        II.scene.drawAtmosphere(ctx, { width: w, height: h, horizonY, sky: wl.sky, light, ambient: wl.ambient });
      };
      try {
        if (sea) {
          NAVAL_SCENE.draw(ctx, { W: w, H: h, terrain: (seaTerrains()[cfg.nav.terrain] || {}).render || 'open', px: 3, seed: 7, light, mood: cfg.navWeather || 'clear',
            shoals: NAVAL_SCENE.shoalsFor(cfg.nav.terrain, h, 3) });
          NAVAL_SCENE.drawLight(ctx, { W: w, H: h, light });
        } else if (storm) {
          // the storm's scene (siege-scene.js) from the screen's choices, in the hour's light and the weather's grade
          const L = cfg.siegeLand || {}, def = cfg.defender.faction;
          if (stormKey !== _camKey || !_cam) {
            _camKey = stormKey;
            _cam = II.siegeScene.build({ width: w, height: h, town: II.siegeScene.townOf(def), flag: def, lvl: cfg.fort, seed: 7,
              land: { kind: L.kind || 'plain', coast: L.water === 'coast', river: L.water === 'river' },
              atmo: { season: cfg.season, weather: cfg.weather || 'clear', light }, works: S.stormWorks(),
              breach: BATTERED[cfg.siege] || 0, breached: cfg.siege === 'breached', stage: 'before' }, 'one');
          }
          const lift = stormLift(_cam, h), fore = _cam.fore;
          _cam.fore = null;   // (its foreground strip belongs at the scene's foot, which the fill carries on from)
          II.siegeScene.draw(ctx, _cam, lift);
          _cam.fore = fore;
          if (lift) fillBelow(ctx, h - lift, _cam.at(0, _cam.near * CATAPULTS_LINE).Y - lift + 8, w, h);
          grade(Math.max(2, _cam.horizonY - lift));
        } else {
          II.scene.drawBackdrop(ctx, Object.assign(groundOf(cfg.terrain), { width: w, height: h, season: cfg.season,
            light, seed: 7, navalInvasion: cfg.terrain === 'shore', shoreRight }));
          grade(Math.floor(h * 0.29));
        }
      } catch (e) { console.error('[custom battle] backdrop', e); }
      if (_veilUp) { _veilUp = false; veil.classList.add('is-off'); }   // the field is painted: the loading screen fades
    }, storm ? 140 : 30);   // (a storm's scene takes a moment to build: steppers settle first)
  }

  // ‹ Title: the loading screen back over the page, then the front door (it opens on the same one) —
  // once the fade is wholly done and on screen (a slow compositor shows its last steps a few frames
  // late), so the cut is between two identical frames.
  const SETTLE_MS = 120;
  function leave(url) {
    const go = () => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { window.location.href = url; }, SETTLE_MS)));
    _veilUp = false;
    if (!veil.classList.contains('is-off')) { go(); return; }   // still up from the page's opening
    veil.addEventListener('transitionend', e => { if (e.target === veil && e.propertyName === 'opacity') go(); });
    veil.classList.remove('is-off');
  }

  // ── the lab ─────────────────────────────────────────────────────────────────
  function renderLab() {
    tools.innerHTML = '<div class="cb-labrow" data-land><span class="cb-eyebrow">Seed' + q(TIP.seed, 'Seed') + '</span>'
      + '<input class="cb-in" type="text" id="sbx-seed" placeholder="empty = random" inputmode="numeric" value="' + esc(SBX.cfg.seed || '') + '"></div>'
      + '<div class="cb-labrow" data-land data-field data-advanced><span class="cb-eyebrow">Men a unit' + q(TIP.rtsMen, 'Men a unit') + '</span>'
      + '<span data-rtsmen></span></div>'
      + '<div class="cb-labrow" data-land data-field data-advanced><span class="cb-eyebrow">View' + q(TIP.rtsView, 'View') + '</span>'
      + '<span data-rtsview></span></div>'
      + '<div class="cb-labrow" data-land data-field data-advanced><span class="cb-eyebrow">Men' + q(TIP.unitArt, 'Men') + '</span>'
      + '<span data-unitart></span></div>'
      + '<div class="cb-labrow" data-land data-field data-advanced><span class="cb-eyebrow">Directions' + q(TIP.ways, 'Directions') + '</span>'
      + '<span data-ways></span></div>'
      + '<div class="cb-labrow" data-land data-field data-advanced><span class="cb-eyebrow">Fields' + q(TIP.fieldLook, 'Plain') + '</span>'
      + '<span data-fieldlook></span></div>'
      + '<div class="cb-labrow" data-land data-field data-advanced><span class="cb-eyebrow">Land' + q(TIP.land, 'Land') + '</span>'
      + '<span data-landof></span></div>'
      + '<div class="cb-labrow" data-land data-field data-advanced><span class="cb-eyebrow">Country' + q(TIP.country, 'Country') + '</span>'
      + '<span data-country></span></div>'
      + '<div class="cb-labrow" data-land data-field data-advanced><span class="cb-eyebrow">Buttons' + q(TIP.rtsMarks, 'Buttons') + '</span>'
      + '<span data-rtsmarks></span></div>'
      + '<div class="cb-labrow" data-land><span class="cb-eyebrow">Measure' + q(TIP.measure, 'Measure') + '</span></div>'
      + '<div class="cb-runs" data-land>'
      + '<button type="button" class="cb-btn" id="sbx-batch-rt" data-field data-simple>Realtime ×10</button>'
      + '<button type="button" class="cb-btn" id="sbx-batch-10">Auto-resolve ×10</button>'
      + '<button type="button" class="cb-btn" id="sbx-batch-parity" data-field data-simple>Realtime vs auto · 10 + 10</button></div>';
    const on = (id, fn) => { document.getElementById(id).onclick = fn; };
    on('sbx-batch-rt', () => S.runRealtimeBatch(10));
    on('sbx-batch-10', () => S.runHeadlessBatch(10));
    on('sbx-batch-parity', () => S.runCompare(10));
  }
  function syncLab() {
    lab.hidden = !ui.lab;
    const b = top.querySelector('[data-act="lab"]');
    if (b) b.setAttribute('aria-expanded', String(ui.lab));
    tools.querySelectorAll('[data-land]').forEach(r => { r.hidden = isSea(); });
    tools.querySelectorAll('[data-field]').forEach(r => { r.hidden = isSea() || SBX.cfg.kind === 'siege'; });   // (a storm: its own battle)
    tools.querySelector('[data-rtsmen]').innerHTML = seg('rtsMen', RTS_MEN, Number(SBX.cfg.rtsMen) || 10);
    tools.querySelector('[data-rtsview]').innerHTML = seg('rtsView', RTS_VIEW, SBX.cfg.rtsView === '3d' ? '3d' : '2d');
    tools.querySelector('[data-unitart]').innerHTML = seg('unitArt', UNIT_ART, SBX.cfg.unitArt === 'today' ? 'today' : 'new');
    tools.querySelector('[data-ways]').innerHTML = seg('ways', WAYS, SBX.cfg.ways || 'mixed');
    tools.querySelector('[data-fieldlook]').innerHTML = seg('fieldLook', TERRAIN_NEW, SBX.cfg.fieldLook === 'before' ? 'before' : 'new');
    { const L = listOf('land'), v = chosen(L), cur = L.list.find(x => x[0] === v) || L.list[0]; tools.querySelector('[data-landof]').innerHTML = optBtn('land', '', txt(cur[1])); }
    { const L = listOf('country'), v = chosen(L), cur = L.list.find(x => x[0] === v) || L.list[0]; tools.querySelector('[data-country]').innerHTML = optBtn('country', '', txt(cur[1])); }   // (its label the row's)
    tools.querySelector('[data-rtsmarks]').innerHTML = seg('rtsMarks', RTS_MARKS, _rtsMarks());
    const adv = SBX.cfg.battleMode === 'advanced';
    tools.querySelectorAll('[data-advanced]').forEach(r => { r.hidden = r.hidden || !adv; });
    tools.querySelectorAll('[data-simple]').forEach(r => { r.hidden = r.hidden || adv; });
    const seed = document.getElementById('sbx-seed');
    if (seed && document.activeElement !== seed) seed.value = SBX.cfg.seed || '';
  }
  function openLab() { ui.lab = true; syncLab(); }

  function renderAll() {
    if (window.UnitSprites) UnitSprites.v2 = SBX.cfg.unitArt !== 'today';   // (the men's art the cards here are drawn in)
    renderTop();
    renderBody();
    syncLab();
    paintBg();
  }

  // ── what a control does ─────────────────────────────────────────────────────
  // A choice: one value from a group.
  function choose(btn) {
    const path = btn.dataset.bind, v = btn.dataset.num ? Number(btn.dataset.value) : btn.dataset.value;
    btn.parentElement.querySelectorAll('[data-value]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    setPath(path, v);
    if (path === 'rtsMarks') { try { localStorage.setItem(RTS_MARKS_KEY, String(v)); } catch (e) {} return; }
    if (path === 'rtsMen' || path === 'rtsView' || path === 'navView' || path === 'fieldLook') return;
    // (the men's art: the cards on this screen redrawn in it; the battle's sheet is made in it)
    if (path === 'unitArt') { if (window.UnitSprites) UnitSprites.v2 = v !== 'today'; renderAll(); return; }
    if (path === 'country' || path === 'land') { syncLab(); return; }
    if (path === 'battleMode') syncLab();
    if (path === 'kind') { ui.pop = ui.shelf = ui.picker = null; syncLab(); }
    renderBody();
    paintBg();
  }
  function stepBy(btn) {
    const path = btn.dataset.bind, max = Number(btn.dataset.max);
    setPath(path, Math.max(0, Math.min(max, (Number(getPath(path)) || 0) + Number(btn.dataset.step))));
    renderBody();
    paintBg();
  }
  function setFaction(sk, fid) {
    if (isSea()) { SBX.cfg.nav[navKey(sk)].faction = fid; S.saveCfg(); return; }
    SBX.cfg[sk].faction = fid;
    S.saveCfg();
  }
  function act(el, was) {
    const a = el.dataset.act, sk = sideOf(el), v = el.dataset.value;
    const comp = sk && !isSea() ? SBX.cfg[sk].composition : null, fleet = sk && isSea() ? SBX.cfg.nav[navKey(sk)] : null;
    switch (a) {
      case 'start':
        ui.pop = ui.picker = ui.menu = ui.shelf = null; ui.lab = false;
        syncLab(); renderBody();
        _cam = null;   // (the battle bakes its own)
        if (isSea()) S.startNaval(); else S.startLand();
        return;
      case 'lab': ui.lab = !was.lab; syncLab(); return;
      case 'menu': ui.menu = was.menu === el.dataset.menu ? null : el.dataset.menu; break;
      case 'preset-load': ui.menu = null; S.presetLoad(+el.dataset.i); return;
      case 'preset-del': S.presetDelete(+el.dataset.i); return;
      case 'preset-save': S.presetSave(); return;
      case 'picker': ui.picker = was.picker === sk ? null : sk; break;
      case 'faction': setFaction(sk, v); ui.picker = null; paintBg(); break;
      case 'shelf': ui.shelf = (ui.shelf && ui.shelf.side === sk) ? null : { side: sk, tab: 'lines' }; break;
      case 'shelf-tab': ui.shelf.tab = v; ui.shelf.info = null; break;
      case 'unit': {
        const p = { side: sk, kind: 'unit', cls: el.dataset.cls, tier: +el.dataset.tier };
        ui.pop = (was.pop && was.pop.kind === 'unit' && was.pop.side === sk && was.pop.cls === p.cls && was.pop.tier === p.tier) ? null : p;
        break;
      }
      case 'hired': {
        const p = { side: sk, kind: 'hired', key: el.dataset.key, tier: +el.dataset.tier };
        ui.pop = (was.pop && was.pop.kind === 'hired' && was.pop.side === sk && was.pop.key === p.key && was.pop.tier === p.tier) ? null : p;
        break;
      }
      case 'ship': {
        const p = { side: sk, kind: 'ship', type: el.dataset.type, tier: +el.dataset.tier };
        ui.pop = (was.pop && was.pop.kind === 'ship' && was.pop.type === p.type && was.pop.tier === p.tier && was.pop.side === sk) ? null : p;
        break;
      }
      case 'add': {
        const c = comp[el.dataset.cls] || (comp[el.dataset.cls] = {}), k = 't' + el.dataset.tier;
        c[k] = Math.min(UNITS_MAX, (c[k] || 0) + 1);
        ui.shelf.info = cardUnit(el);
        S.saveCfg();
        break;
      }
      case 'hire': {
        const h = hiredOf(sk), key = el.dataset.key, c = h[key] || (h[key] = {}), k = 't' + hireTier(c);
        c[k] = Math.min(UNITS_MAX, (c[k] || 0) + 1);
        ui.shelf.info = { kind: 'hired', key, tier: hireTier(c) };
        S.saveCfg();
        break;
      }
      case 'add-ship': if (fleetN(fleet) < FLEET_MAX()) { const c = fleet[el.dataset.type], k = 't' + el.dataset.tier; c[k] = (c[k] || 0) + 1; } ui.shelf.info = cardUnit(el); S.saveCfg(); break;
      case 'tier': {
        // the units move to the new tier, joining any already there
        const p = was.pop, c = p.kind === 'ship' ? fleet[p.type] : p.kind === 'hired' ? hiredOf(sk)[p.key] : comp[p.cls], to = Number(v), n = c['t' + p.tier] || 0;
        if (to !== p.tier) { c['t' + to] = Math.min(p.kind === 'ship' ? FLEET_MAX() : UNITS_MAX, (c['t' + to] || 0) + n); c['t' + p.tier] = 0; S.saveCfg(); }
        ui.pop = Object.assign({}, p, { tier: to });
        break;
      }
      case 'remove': {
        const p = was.pop;
        if (p.kind === 'unit') comp[p.cls]['t' + p.tier] = 0;
        else if (p.kind === 'hired') hiredOf(sk)[p.key]['t' + p.tier] = 0;
        else fleet[p.type]['t' + p.tier] = 0;
        S.saveCfg();
        break;
      }
    }
    renderBody();
  }

  // ── wiring ──────────────────────────────────────────────────────────────────
  function wire() {
    root.addEventListener('click', e => {
      const t = e.target;
      const back = t.closest('.cb-back');
      if (back) { e.preventDefault(); leave(back.href); return; }
      const was = { pop: ui.pop, picker: ui.picker, lab: ui.lab, menu: ui.menu };
      // a click away closes what is open (a card's controls, a shelf, a faction list, a list, the lab)
      let away = false;
      if (ui.pop && !t.closest('.cb-pop')) { ui.pop = null; away = true; }
      if (ui.shelf && !t.closest('.cb-shelf') && !t.closest('.cb-add')) { ui.shelf = null; away = true; }
      if (ui.picker && !t.closest('.cb-picker')) { ui.picker = null; away = true; }
      if (ui.menu && !t.closest('#cb-menu')) { ui.menu = null; away = true; }
      if (ui.lab && !t.closest('#cb-lab') && !t.closest('#cb-menu') && !t.closest('[data-act="lab"]')) { ui.lab = false; syncLab(); }
      const stepper = t.closest('button[data-step]');
      if (stepper && !stepper.disabled) { stepBy(stepper); return; }
      const toggle = t.closest('button[data-bind][data-value]');
      if (toggle) {
        if (toggle.closest('#cb-menu')) ui.menu = null;   // a list closes on its choice
        choose(toggle);
        syncMenu();   // (a choice in the lab doesn't redraw the screen, and the list with it)
        return;
      }
      const el = t.closest('[data-act]');
      if (el && root.contains(el)) { act(el, was); return; }
      if (away && t.tagName !== 'INPUT') renderBody();
    });
    document.addEventListener('keydown', e => {
      if (root.hidden) return;
      if (e.key === 'Escape' && (ui.pop || ui.shelf || ui.picker || ui.lab || ui.menu)) {
        ui.pop = ui.shelf = ui.picker = ui.menu = null; ui.lab = false;
        syncLab(); renderBody();
        return;
      }
      if (e.key === 'Enter' && e.target.id === 'sbx-preset-name') { S.presetSave(); return; }
      // the cards are divs: Enter and Space press them
      const el = e.target;
      if ((e.key === 'Enter' || e.key === ' ') && el.getAttribute && el.getAttribute('role') === 'button' && el.tagName !== 'BUTTON') {
        e.preventDefault();
        el.click();
      }
    });
    root.addEventListener('input', e => {
      if (e.target.id === 'sbx-seed') { SBX.cfg.seed = e.target.value.trim(); S.saveCfg(); }
    });
    // + Add's line, as the pointer or the focus reaches a card
    const showStats = e => {
      const card = e.target.closest && e.target.closest('.cb-shelf .cab-card'), line = card && root.querySelector('.cb-shelf__stats');
      if (line && ui.shelf) { ui.shelf.info = cardUnit(card); line.innerHTML = shelfStats(ui.shelf.side, ui.shelf.info); }
    };
    root.addEventListener('mouseover', showStats);
    root.addEventListener('focusin', showStats);
    let _resizeT = 0;
    window.addEventListener('resize', () => {
      clearTimeout(_resizeT);
      _resizeT = setTimeout(() => { fitCards(); placePop(); placeOver(); syncMenu(); paintBg(); }, 150);
    });
  }

  S.ui = { renderAll, renderPresets: syncMenu, openLab };

  // ── boot ────────────────────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    root = document.getElementById('sandbox-config-root');
    frame = root.querySelector('.cb-frame');
    menu = document.getElementById('cb-menu');
    top = document.getElementById('cb-top');
    body = document.getElementById('cb-body');
    bg = document.getElementById('cb-bg');
    lab = document.getElementById('cb-lab');
    tools = document.getElementById('cb-lab-tools');
    veil = document.getElementById('loading-screen');
    if (II.firstBattle) { II.firstBattle.boot(veil, leave); return; }   // (?first=1: no setup, straight into a battle)
    renderLab();
    renderAll();
    wire();
  });
})();
