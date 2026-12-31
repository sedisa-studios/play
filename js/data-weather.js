// data-weather.js — the battle weather's tables (docs/features/Implemented/battle-weather.md). Pure data:
// the weathers and what they do, what each terrain does with them, the climates, the odds by
// climate and season, and how an omen turns the weather. Read by js/weather.js (II.weather).
// Loads after data-game.js.

// ── The weathers (§3, §6e) ─────────────────────────────────────────────────────
// arrows / cav: multipliers on arrow damage and cavalry charges; drain: morale lost per second of
// fighting, both sides. At sea: ram / volley multipliers.
const WEATHERS = {
  clear:     { label: 'Clear' },
  overcast:  { label: 'Overcast' },
  rain:      { label: 'Rain',      arrows: 0.85, cav: 0.90 },
  storm:     { label: 'Storm',     arrows: 0.70, cav: 0.85, drain: 0.5 },
  fog:       { label: 'Fog',       arrows: 0.75 },
  snow:      { label: 'Snow',      arrows: 0.90, cav: 0.85, drain: 0.5 },
  blizzard:  { label: 'Blizzard',  arrows: 0.75, cav: 0.75, drain: 1.0 },
  heat:      { label: 'Heat',      drain: 0.5 },
  sandstorm: { label: 'Sandstorm', arrows: 0.65, cav: 0.90, drain: 0.5 },
};
const SEA_WEATHERS = {
  clear:    { label: 'Clear' },
  calm:     { label: 'Calm',     ram: 1.05, volley: 1.05 },
  overcast: { label: 'Overcast' },
  rain:     { label: 'Rain',     volley: 0.85 },
  storm:    { label: 'Storm',    ram: 0.85, volley: 0.70 },
  fog:      { label: 'Fog',      volley: 0.75 },
};

// ── What each battle terrain does with the weather (§4c) ──────────────────────
// canopy: the share of the weather's arrow penalty that falls (the forest's trees take half);
// noCav: the terrain already cripples the horse, the weather adds nothing to it; noHeat: the
// terrain's own drain is the heat; extra: more per weather (cav / atk multipliers, def flat).
const WEATHER_TERRAIN = {
  med:            { extra: { rain: { cav: 0.85 }, storm: { cav: 0.85 } } },      // mud
  plain:          { extra: { rain: { cav: 0.85 }, storm: { cav: 0.85 } } },
  forest:         { canopy: 0.5, extra: { fog: { def: 4 } } },                     // ambush ground
  hill:           { extra: { rain: { atk: 0.95 }, storm: { atk: 0.95 }, snow: { def: 2 }, blizzard: { def: 2 } } },
  river_crossing: { noCav: true, extra: { rain: { atk: 0.95 }, storm: { atk: 0.90 } } },   // the river swells
  shore:          { noCav: true, extra: { storm: { atk: 0.95 } } },                // surf
  desert:         { noHeat: true },
};
const SEA_WEATHER_TERRAIN = {
  deep:   { storm: { ram: 0.90 } },   // the full swell
  strait: { fog: { ram: 1.10 } },     // the narrows close in
};

// ── Climates (§4a): by province, a town where its province splits; Mediterranean else ──
const WEATHER_CLIMATES = {
  provinces: {
    rome: 'mediterranean', magna_graecia: 'mediterranean', sicilia: 'mediterranean', sardinia: 'mediterranean',
    crete: 'mediterranean', greece: 'mediterranean', epirus: 'mediterranean', asia: 'mediterranean',
    bithynia: 'mediterranean', pontus: 'mediterranean', colchis: 'mediterranean', hispania: 'mediterranean',
    lusitania: 'mediterranean', narbonensis: 'mediterranean', liguria: 'mediterranean',
    macedonia: 'highland', thrace: 'highland', illyria: 'highland', cisalpina: 'highland', pannonia: 'highland',
    galatia: 'highland', cappadocia: 'highland', armenia: 'highland', bosporus: 'highland', dacia: 'highland',
    britannia: 'northern', brigantia: 'northern', caledonia: 'northern', belgica: 'northern', germania: 'northern',
    cheruscia: 'northern', marcomannia: 'northern', gaul: 'northern',
    hibernia: 'northern', cimbrica: 'northern', scandia: 'northern', suionia: 'northern', suebia: 'northern', vistula: 'northern',
    bastarnia: 'highland', scythia: 'highland', maeotis: 'highland', sarmatia: 'highland', iberia_c: 'highland', albania: 'highland',
    cyprus: 'mediterranean',
    egypt: 'arid', judaea: 'arid', syria: 'arid', mesopotamia: 'arid', parthia: 'arid', carthage: 'arid',
    numidia: 'arid', mauretania: 'arid', cyrenaica: 'arid',
  },
  towns: { massilia: 'mediterranean', burdigala: 'mediterranean', gergovia: 'highland', lugdunum: 'highland' },
  seas: {
    pontus: ['sea_black', 'sea_propontis', 'sea_azov'],
    oceanus: ['sea_atlantic', 'sea_western', 'sea_biscay', 'sea_channel', 'sea_irish', 'sea_north',
      'sea_jutland', 'sea_southern', 'sea_bight', 'sea_skagerrak', 'sea_kattegat', 'sea_baltic_w', 'sea_baltic_e'],
  },   // every other zone: internum
};

// ── The odds, % by climate and season (§4b, §4d) ──────────────────────────────
const WEATHER_ODDS = {
  mediterranean: {
    Spring: { clear: 45, overcast: 20, rain: 20, storm: 5, fog: 10 },
    Summer: { clear: 55, overcast: 5, rain: 5, storm: 5, heat: 30 },
    Autumn: { clear: 40, overcast: 20, rain: 25, storm: 10, fog: 5 },
    Winter: { clear: 30, overcast: 25, rain: 30, storm: 10, snow: 5 },
  },
  highland: {
    Spring: { clear: 40, overcast: 20, rain: 25, storm: 5, fog: 10 },
    Summer: { clear: 55, overcast: 10, rain: 5, storm: 15, heat: 15 },
    Autumn: { clear: 35, overcast: 20, rain: 20, storm: 5, fog: 15, snow: 5 },
    Winter: { clear: 25, overcast: 20, fog: 10, snow: 35, blizzard: 10 },
  },
  northern: {
    Spring: { clear: 30, overcast: 25, rain: 30, storm: 5, fog: 10 },
    Summer: { clear: 45, overcast: 20, rain: 20, storm: 10, heat: 5 },
    Autumn: { clear: 20, overcast: 25, rain: 30, storm: 10, fog: 15 },
    Winter: { clear: 15, overcast: 20, rain: 10, fog: 10, snow: 35, blizzard: 10 },
  },
  arid: {
    Spring: { clear: 55, overcast: 10, heat: 20, sandstorm: 15 },
    Summer: { clear: 40, heat: 50, sandstorm: 10 },
    Autumn: { clear: 60, overcast: 10, heat: 20, sandstorm: 10 },
    Winter: { clear: 60, overcast: 20, rain: 15, fog: 5 },
  },
};
const SEA_WEATHER_ODDS = {
  internum: {
    Spring: { clear: 45, calm: 15, overcast: 15, rain: 10, storm: 5, fog: 10 },
    Summer: { clear: 50, calm: 35, overcast: 5, rain: 5, storm: 5 },
    Autumn: { clear: 35, calm: 10, overcast: 20, rain: 20, storm: 15 },
    Winter: { clear: 20, calm: 5, overcast: 25, rain: 25, storm: 25 },
  },
  pontus: {
    Spring: { clear: 35, calm: 10, overcast: 20, rain: 10, storm: 5, fog: 20 },
    Summer: { clear: 50, calm: 25, overcast: 10, rain: 10, storm: 5 },
    Autumn: { clear: 30, overcast: 25, rain: 20, storm: 15, fog: 10 },
    Winter: { clear: 15, overcast: 25, rain: 20, storm: 30, fog: 10 },
  },
  oceanus: {
    Spring: { clear: 25, calm: 5, overcast: 25, rain: 25, storm: 5, fog: 15 },
    Summer: { clear: 35, calm: 10, overcast: 25, rain: 15, storm: 5, fog: 10 },
    Autumn: { clear: 15, overcast: 25, rain: 25, storm: 25, fog: 10 },
    Winter: { clear: 10, overcast: 25, rain: 25, storm: 30, fog: 10 },
  },
};
// Where the map's snow lies this thick on the tile, the cold turns rain to snow (§7c).
const WEATHER_SNOW_COLD = 0.5;

// ── The weather on the ground (§7b): what the field's bake does with it (battle-scene-ground.js) ──
// wet: the ground darker and deeper, glints on it, the track muddy, sand wet in patches (0..1);
// puddles: × the season's puddles, the new ones partly on the track; water: the river higher and
// browner (0..1); haze, hazeRgb: the far field, the ridge and the far trees fade further, toward
// that colour (0..1); dew: the grass greyed (fog); snow: fresh snow lying (the map's, if more,
// stands: battle.js); parch: the grass paler, more of it worn dry (heat); drift: sand laid over the
// rocks and blown across dry fields (sandstorm); dust, mud: × the dust and mud the fighting kicks up.
const WEATHER_LOOKS = {
  clear:     {},
  overcast:  { haze: 0.1, hazeRgb: [176, 182, 186] },
  rain:      { wet: 0.8, puddles: 3.5, water: 0.5, haze: 0.2, hazeRgb: [140, 148, 156], mud: 1.6 },
  storm:     { wet: 1, puddles: 4.5, water: 1, haze: 0.45, hazeRgb: [104, 112, 124], mud: 2 },
  fog:       { dew: 1, haze: 0.75, hazeRgb: [208, 212, 210] },
  snow:      { snow: 0.6, haze: 0.3, hazeRgb: [212, 218, 224] },
  blizzard:  { snow: 0.9, haze: 0.7, hazeRgb: [226, 230, 234] },
  heat:      { parch: 1, dust: 1.5 },
  sandstorm: { drift: 1, haze: 0.85, hazeRgb: [196, 158, 106], dust: 2 },
};

// ── How an omen turns the weather (§5): the omen's weather → { rolled: combined } ('*': any) ──
// The land omens' weather is BATTLE_OMEN_SKIES (data-game.js); the sea omens' their seaState.
// arid: a storm omen in an arid town is a sandstorm instead.
const WEATHER_OMENS = {
  storm:    { clear: 'storm', overcast: 'storm', rain: 'storm', fog: 'storm', heat: 'storm', snow: 'blizzard' },
  stormArid: { clear: 'sandstorm', overcast: 'sandstorm', heat: 'sandstorm', rain: 'storm', fog: 'storm' },
  lightning: { '*': 'clear' },
  overcast: { clear: 'overcast', heat: 'overcast' },
  golden:   { rain: 'clear', storm: 'clear', fog: 'clear', overcast: 'clear', snow: 'clear', blizzard: 'clear', sandstorm: 'clear' },
};
const SEA_WEATHER_OMENS = {
  calm:     { clear: 'calm', overcast: 'calm', rain: 'calm', storm: 'calm' },
  golden:   { rain: 'clear', storm: 'clear', fog: 'clear', overcast: 'clear' },
  overcast: { clear: 'overcast', calm: 'overcast' },
  storm:    { '*': 'storm' },
  fog:      { '*': 'fog' },
};

window.WEATHERS = WEATHERS;
window.SEA_WEATHERS = SEA_WEATHERS;
window.WEATHER_TERRAIN = WEATHER_TERRAIN;
window.SEA_WEATHER_TERRAIN = SEA_WEATHER_TERRAIN;
window.WEATHER_CLIMATES = WEATHER_CLIMATES;
window.WEATHER_ODDS = WEATHER_ODDS;
window.SEA_WEATHER_ODDS = SEA_WEATHER_ODDS;
window.WEATHER_SNOW_COLD = WEATHER_SNOW_COLD;
window.WEATHER_LOOKS = WEATHER_LOOKS;
window.WEATHER_OMENS = WEATHER_OMENS;
window.SEA_WEATHER_OMENS = SEA_WEATHER_OMENS;
