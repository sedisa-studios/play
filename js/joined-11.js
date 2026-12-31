// js/weather.js
// ── Weather — the sky a battle is fought under ───────────────────────────────
// docs/features/Implemented/battle-weather.md. The weather is rolled for a place and a turn (a town, or a sea
// zone) against its climate's odds for the season — a hash of the campaign's seed, the place and the
// turn, so a reload never re-rolls it and the AI can read it before it attacks; where the map lies
// white on the tile, rain falls as snow. The roll comes from weather fronts (docs/features/campaign-weather.md):
// a smooth field over the map, drifting turn by turn, so neighbours share their weather, each place
// keeping its odds. An omen turns it (combine), and the battle's turned weather is kept for the rest
// of the turn (keep), so the map, the auto-resolve and the AI see what the battle left. mods() is the battle's modifier
// row: the terrain's (TERRAIN_TABLE) with the weather's on top, as the terrain does with it.
// Reads data-weather.js, data-game.js §14 and II.mapTerrain (the map's snow) at call time. II.weather.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const MAP_W = MAP_ART_W, MAP_H = MAP_ART_H;
  const isSea = place => typeof place === 'string' && /^sea_/.test(place);

  // The campaign's weather seed: made once, kept in the save (an additive field, no save bump).
  function seed() {
    if (typeof G === 'undefined' || !G) return 1;
    if (!Number.isFinite(G.weatherSeed)) G.weatherSeed = Math.floor(Math.random() * 0x7fffffff);
    return G.weatherSeed;
  }
  // A string to [0, 1): FNV-1a, then a mixer so near strings land far apart.
  function hash01(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  /** A place's climate: a town (region object) → 'mediterranean' | 'highland' | 'northern' | 'arid';
   *  a sea zone id → 'internum' | 'pontus' | 'oceanus'. */
  function climateOf(place) {
    const C = window.WEATHER_CLIMATES || {};
    if (isSea(place)) {
      const seas = C.seas || {};
      for (const k in seas) if (seas[k].indexOf(place) >= 0) return k;
      return 'internum';
    }
    const r = place || {};
    return (C.towns && C.towns[r.id]) || (C.provinces && C.provinces[r.province]) || 'mediterranean';
  }

  /** The map's snow lying on a town this season (0..1): the map's own formula at the town. */
  function snowAt(region, seasonName) {
    if (!region || region.fx == null || !(window.II && II.mapTerrain && II.mapTerrain.snowAt)) return 0;
    const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0, sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;
    return II.mapTerrain.snowAt((region.fx + sx) * MAP_W, (region.fy + sy) * MAP_H, seasonName || (typeof season === 'function' ? season() : ''));
  }

  /** How white the ranges round a town stand this season (0..1): the map's own range snow
   *  (II.mapTerrain.rangeSnowAt), for the far hills behind its field (§7c). 0 before the map is baked. */
  function farSnowAt(region, seasonName) {
    if (!region || region.fx == null || !(window.II && II.mapTerrain && II.mapTerrain.rangeSnowAt)) return 0;
    const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0, sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;
    return II.mapTerrain.rangeSnowAt((region.fx + sx) * MAP_W, (region.fy + sy) * MAP_H, seasonName || (typeof season === 'function' ? season() : ''));
  }

  // The ground under a weather an omen has turned (§7d): the air — its haze, its dew — the new
  // weather's, the ground the wetter, snowier, sandier of the two, so an omen that clears the sky
  // lifts the haze and leaves the field as wet as it was. { look (WEATHER_LOOKS' shape), key }:
  // the new weather's own when it is at least as wet, else rolled + '>' + turned.
  const AIR = ['haze', 'hazeRgb', 'dew'];
  function groundLook(rolled, turned) {
    const L = window.WEATHER_LOOKS || {}, a = L[rolled] || {}, b = L[turned] || {};
    if (rolled === turned) return { look: a, key: rolled };
    const out = {};
    let theirs = true;
    Object.keys(Object.assign({}, a, b)).forEach(k => {
      if (AIR.indexOf(k) >= 0) { if (b[k] != null) out[k] = b[k]; return; }
      out[k] = Math.max(a[k] || 0, b[k] || 0);
      if ((a[k] || 0) > (b[k] || 0)) theirs = false;
    });
    return theirs ? { look: b, key: turned } : { look: out, key: rolled + '>' + turned };
  }

  // ── Weather fronts (campaign-weather.md §1; the user, 2026-12-15: no patchwork) ──
  // Each turn a smooth field over the map, read where a town (or a sea zone's middle) lies: two
  // layers of value noise a front's size across, each on its own wind, and a finer one that frays
  // their edges. A turn is a season, so the field moves on by more than a front's width each turn and
  // each season's weather is new (a slow drift had kept the same rain over a land for a year); the map
  // shows the clouds sweeping on with the wind into their new places. Its value is
  // taken through its own spread (its cumulative share, sampled once), so a place's roll is still
  // even over [0, 1) and keeps its odds; the weathers are laid out from the driest to the wettest,
  // so a front's heart is its worst and its fringe the mildest.
  const FRONT_L = 600;                                  // a front's size, map px (a few regions)
  const LAND_ORDER = ['heat', 'clear', 'fog', 'overcast', 'rain', 'snow', 'sandstorm', 'storm', 'blizzard'];
  const SEA_ORDER = ['calm', 'clear', 'fog', 'overcast', 'rain', 'storm'];
  function h2(x, y, s) {
    let h = (Math.imul((x + 1048576) | 0, 374761393) + Math.imul((y + 1048576) | 0, 668265263) + Math.imul(s | 0, 1274126177)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1103515245) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vn(x, y, s) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = h2(ix, iy, s) + (h2(ix + 1, iy, s) - h2(ix, iy, s)) * ux, b = h2(ix, iy + 1, s) + (h2(ix + 1, iy + 1, s) - h2(ix, iy + 1, s)) * ux;
    return a + (b - a) * uy;
  }
  function frontRaw(x, y, turn, sd) {
    const u = x / FRONT_L, v = y / FRONT_L, k = sd % 9973;
    return vn(u + turn * 1.73 + k * 0.37, v + turn * 0.61, sd) * 0.55
      + vn(u * 1.3 - turn * 1.37 + 51.3, v * 1.3 + turn * 1.91, sd + 7) * 0.33
      + vn(u * 3.7 + turn * 2.3, v * 3.7 - turn * 1.1, sd + 13) * 0.12;
  }
  let _spread = null;
  function spreadOf(v) {
    if (!_spread) { const a = []; for (let i = 0; i < 8192; i++) a.push(frontRaw(h2(i, 1, 501) * 40 * FRONT_L, h2(i, 2, 502) * 40 * FRONT_L, Math.floor(h2(i, 3, 503) * 400), 1 + Math.floor(h2(i, 4, 504) * 1e6))); _spread = Float64Array.from(a).sort(); }
    let lo = 0, hi = _spread.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (_spread[m] < v) lo = m + 1; else hi = m; }
    return Math.min(0.99999, (lo + 0.5) / (_spread.length + 1));
  }
  /** Where a place lies (map px): a town's own spot, a sea zone's middle. */
  function spotOf(place) {
    const r = typeof place === 'string' ? (typeof R === 'function' ? R(place) : null) : place;
    return r && r.fx != null ? [r.fx * MAP_W, r.fy * MAP_H] : null;
  }
  /** The front's roll at a place this turn, [0, 1). */
  // (this turn's kept by the place: the AI asks for the same towns hundreds of times a turn)
  let _rolls = new Map(), _rollsOf = '';
  function frontAt(place, turn) {
    const p = spotOf(place), sd = seed();
    if (!p) return hash01(sd + '|' + (typeof place === 'string' ? place : (place && place.id) || '') + '|' + turn);
    const of = turn + '|' + sd, id = typeof place === 'string' ? place : place.id;
    if (of !== _rollsOf) { _rollsOf = of; _rolls = new Map(); }
    let k = _rolls.get(id);
    if (!k || k[0] !== p[0] || k[1] !== p[1]) _rolls.set(id, k = [p[0], p[1], spreadOf(frontRaw(p[0], p[1], turn, sd))]);
    return k[2];
  }
  function pick(odds, r, order) {
    let left = r * 100;
    const keys = (order || []).filter(k => odds[k]).concat(Object.keys(odds).filter(k => !(order || []).includes(k)));
    for (const k of keys) { left -= odds[k]; if (left < 0) return k; }
    return keys.length ? keys[keys.length - 1] : 'clear';
  }

  /** The weather rolled at a place (a town's region object, or a sea zone id) this turn. */
  function at(place) {
    const sea = isSea(place), now = typeof season === 'function' ? season() : 'Summer';
    const table = sea ? window.SEA_WEATHER_ODDS : window.WEATHER_ODDS;
    const odds = table && table[climateOf(place)] && table[climateOf(place)][now];
    if (!odds) return 'clear';
    const id = sea ? place : (place && place.id) || '', turn = (typeof G !== 'undefined' && G && G.turn) || 0;
    const kept = typeof G !== 'undefined' && G && G.weatherKept;
    if (kept && kept.turn === turn && kept.at && kept.at[id]) return kept.at[id];
    let w = pick(odds, frontAt(place, turn), sea ? SEA_ORDER : LAND_ORDER);
    if (!sea && snowAt(place, now) >= (window.WEATHER_SNOW_COLD || 0.5)) w = w === 'rain' ? 'snow' : w === 'storm' ? 'blizzard' : w;
    return w;
  }

  /** The rolled weather turned by an omen's: a land omen's sky (BATTLE_OMEN_SKIES) or a sea omen's
   *  seaState; opts.sea, opts.arid (a storm omen there is a sandstorm). Unknown: unchanged. */
  function combine(w, omen, opts) {
    const o = opts || {}, T = o.sea ? window.SEA_WEATHER_OMENS : window.WEATHER_OMENS;
    const rule = T && T[omen === 'storm' && o.arid && !o.sea ? 'stormArid' : omen];
    if (!rule) return w;
    return rule[w] || rule['*'] || w;
  }

  /**
   * The battle's land modifier row: TERRAIN_TABLE's for the terrain with the weather's on top —
   * { cavMult (both), cavTerrain, cavWeather (Parthia's floor sits between them), arrowAccuracy,
   * defDefBonus, moraleDrain (the terrain's, per frame), weatherDrain (per frame), attackerAttackMult }.
   */
  function mods(w, terrainKey) {
    const TT = window.TERRAIN_TABLE || {}, T = TT[terrainKey] || TT.plain || {};
    const E = (window.WEATHERS || {})[w] || {}, R = (window.WEATHER_TERRAIN || {})[terrainKey] || {};
    let arrows = E.arrows || 1, cav = E.cav || 1, drain = E.drain || 0, def = 0, atk = 1;
    if (R.canopy != null && arrows < 1) arrows = 1 - (1 - arrows) * R.canopy;
    if (R.noCav) cav = 1;
    if (R.noHeat && w === 'heat') drain = 0;
    const X = R.extra && R.extra[w];
    if (X) { cav *= X.cav || 1; atk *= X.atk || 1; def += X.def || 0; }
    const cavT = T.cavMult != null ? T.cavMult : 1;
    return {
      cavMult: cavT * cav, cavTerrain: cavT, cavWeather: cav,
      arrowAccuracy: (T.arrowAccuracy != null ? T.arrowAccuracy : 1) * arrows,
      defDefBonus: (T.defDefBonus || 0) + def,
      moraleDrain: T.moraleDrain || 0,
      weatherDrain: drain / (window.BATTLE_SIM_HZ || 50),
      attackerAttackMult: (T.attackerAttackMult != null ? T.attackerAttackMult : 1) * atk,
    };
  }

  /** The field a town is fought for this turn, for the auto-resolve and the AI (§11): mods()'s row
   *  for its terrain as the battle has it (II.terrain.forBattle: a river crossed from fromId, a pass,
   *  a strait; at its walls, its own) under its weather now, + { terrain, weather }. opts.walls, and
   *  opts.weather to fix the weather (the battle sandbox). */
  function field(target, fromId, opts) {
    if (!target) return null;
    const o = opts || {};
    const T = window.II && II.terrain && II.terrain.forBattle ? II.terrain.forBattle(target, fromId, { walls: !!o.walls }) : null;
    const key = (T && T.terrain) || 'plain', w = o.weather || at(target);
    return Object.assign(mods(w, key), { terrain: key, weather: w });
  }

  /** A sea battle's multipliers: the sea terrain's ram and volley with the weather's on top. */
  function seaMods(w, seaTerrain) {
    const E = (window.SEA_WEATHERS || {})[w] || {}, X = ((window.SEA_WEATHER_TERRAIN || {})[seaTerrain] || {})[w] || {};
    return { ramMult: (E.ram || 1) * (X.ram || 1), volleyMult: (E.volley || 1) * (X.volley || 1) };
  }

  /** Keep a battle's weather for the rest of the turn (campaign-weather.md §4): what an omen made of the
   *  sky stays there, so the map, the auto-resolve and the AI read it too; a new turn rolls afresh. Saved
   *  with the game (G.weatherKept, an additive field). place: a town's region object or a sea zone id. */
  function keep(place, w) {
    if (typeof G === 'undefined' || !G || !place || !w) return;
    const id = isSea(place) ? place : place.id, turn = G.turn || 0;
    if (!id) return;
    if (!G.weatherKept || G.weatherKept.turn !== turn) G.weatherKept = { turn, at: {} };
    G.weatherKept.at[id] = w;
  }

  /** The weather's name. */
  function label(w, sea) {
    const T = sea ? window.SEA_WEATHERS : window.WEATHERS;
    return (T && T[w] && T[w].label) || 'Clear';
  }

  II.weather = Object.assign(II.weather || {}, { at, keep, frontAt, climateOf, snowAt, farSnowAt, combine, groundLook, mods, field, seaMods, label });
})();

;
// js/terrain.js
// ── Terrain — the ground a battle is fought on ───────────────────────────────
// docs/features/Implemented/campaign-terrain.md. A town's own terrain and the ground's cover (REGION_TERRAIN,
// data-game.js §14, baked from the map's own data), changed by the move the attack comes by: a strait
// is a landing, a mountain pass a hill, a river on the march a river crossing — but not at a walled
// town, whose assault is fought at its walls. II.terrain.
// Reads data-game.js §14, data-world.js MOUNTAIN_PASSES and II.mapTerrain (the frozen rivers) at call
// time only.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const pair = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  let _straits = null, _passes = null, _rivers = null;
  function tables() {
    if (_straits) return;
    _straits = new Set((window.STRAIT_LINKS || []).map(([a, b]) => pair(a, b)));
    _passes = new Set((typeof MOUNTAIN_PASSES !== 'undefined' ? MOUNTAIN_PASSES : []).map(([a, b]) => pair(a, b)));
    _rivers = new Map((window.RIVER_CROSSINGS || []).map(r => [r[0] + '>' + r[1], r]));
  }

  // The scene theme a cover is painted in (BATTLE_SCENE_THEMES).
  const THEME = { grass: 'med', forest: 'forest', scrub: 'desert', sand: 'desert' };
  // A cover for a terrain with none of its own (the sandbox's picks).
  const COVER = { forest: 'forest', desert: 'sand' };

  /** A town's own ground: { key, cover }. */
  function of(region) {
    const t = region && window.REGION_TERRAIN && REGION_TERRAIN[region.id];
    return t ? { key: t[0], cover: t[1] } : { key: 'med', cover: 'grass' };
  }

  /**
   * The ground of an attack on `def` from `fromId` (a town or a sea zone id; none: the town's own).
   * opts.walls: an assault on walls, fought at them. Returns { terrain, cover, river, frozen, landing }:
   * river the period name of the river forced, frozen whether the map shows it frozen this season,
   * landing whether the attackers come off boats.
   */
  function forBattle(def, fromId, opts) {
    tables();
    const own = of(def), out = { terrain: own.key, cover: own.cover, river: null, frozen: false, landing: false };
    if (!fromId || !def || (opts && opts.walls)) return out;
    const k = pair(String(fromId), String(def.id));
    // from a sea zone (a fleet's men landing: live-defence.js) or across a strait, a landing on its shore
    if (_straits.has(k) || (typeof isSeaZone === 'function' && isSeaZone(fromId))) { out.terrain = 'shore'; out.landing = true; return out; }
    if (_passes.has(k)) { out.terrain = 'hill'; return out; }
    const r = _rivers.get(fromId + '>' + def.id);
    if (r) {
      out.terrain = 'river_crossing';
      out.river = r[2];
      const now = typeof season === 'function' ? season() : '';
      out.frozen = !!(II.mapTerrain && II.mapTerrain.iceAt && II.mapTerrain.iceAt(r[3], r[4], now));
    }
    return out;
  }

  /** The cover a battle's ground takes when a terrain is picked without one (the battle sandbox). */
  function coverFor(terrainKey) { return COVER[terrainKey] || 'grass'; }

  /** The scene theme for a cover: 'med' | 'forest' | 'desert'. */
  function themeOf(cover) { return THEME[cover] || 'med'; }

  /** The arid climate: the provinces the map paints desert (siege attrition, battle-weather.md §4a). */
  function isArid(region) {
    return !!(region && window.TERRAIN_DESERT_PROVINCES && TERRAIN_DESERT_PROVINCES.has(region.province));
  }

  II.terrain = Object.assign(II.terrain || {}, { of, forBattle, coverFor, themeOf, isArid });
})();

;
