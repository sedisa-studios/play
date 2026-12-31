/**
 * Unit sprites (Canvas2D) — figures + faction terrain backgrounds.
 * Ported from the "Unit Cards v2" design handoff. Consumed by:
 *   - the unit cards (army bar tray, recruit popups, province recruit, merc minis)
 *   - the live battle renderer (battle.js via window.UnitSprites)
 *
 * The figure painters themselves live in unit-sprites-parts.js (loaded first); this
 * file holds palettes, cells, kit resolution, the sprite cache and the battle atlas.
 *
 * Figures are pixel art in whole art pixels (battle-graphics-v2 Phase 2): a 22x28
 * infantry / 28x24 cavalry cell, one art px = artScale(zoom) logical px (1 at the
 * default zoom). That is the same on-screen size the old 24x32 / 36x32 cells drew
 * at, and ANCHOR_INF / ANCHOR_CAV keep the feet where they were.
 */

'use strict';

// Full per-faction palette (realistic colours from the v2 design). Keyed on the
// REAL faction id so borrowing factions (e.g. seleucid → macedon kit) still wear
// their own colours. `skin`/`accent`/`leather`/`cloak` are consumed by the
// figure painters; `tunic`/`armor`/`shield`/`helm` may be overridden per-call.
const FACTION_PAL = {
  rome:      { tunic:'#cc2200', armor:'#aaaaaa', shield:'#cc2200', helm:'#cccccc', accent:'#f0c040', leather:'#6b3a14', cloak:'#7a1a08', skin:'#d8a878', crestColor:'#aa0000' },
  carthage:  { tunic:'#2244cc', armor:'#886600', shield:'#2244cc', helm:'#ffcc44', accent:'#ffcc44', leather:'#3a2818', cloak:'#1a2880', skin:'#c89868', crestColor:'#ffcc44' },
  epirus:    { tunic:'#2a5a90', armor:'#aab0bc', shield:'#2a5a90', helm:'#c8d0dc', accent:'#d0b048', leather:'#3a2a18', cloak:'#1a3a60', skin:'#d8a878', crestColor:'#a8d8ff' },
  gaul:      { tunic:'#44aa22', armor:'#8a6022', shield:'#44aa22', helm:'#cc8800', accent:'#cc8800', leather:'#5a3818', cloak:'#3a6020', skin:'#d8a878', crestColor:'#cc8800' },
  tribe_mandubii:        { tunic:'#b86838', armor:'#8a6022', shield:'#c87848', helm:'#cc8800', accent:'#c87848', leather:'#5a3818', cloak:'#704020', skin:'#d8a878', crestColor:'#c87848' },
  tribe_bituriges_vivisci:{ tunic:'#a85888', armor:'#8a6022', shield:'#d070a8', helm:'#cc8800', accent:'#d070a8', leather:'#5a3818', cloak:'#502040', skin:'#d8a878', crestColor:'#d070a8' },
  tribe_nervii:          { tunic:'#4080c8', armor:'#8a6022', shield:'#5090e0', helm:'#cc8800', accent:'#5090e0', leather:'#5a3818', cloak:'#284878', skin:'#d8a878', crestColor:'#5090e0' },
  tribe_atrebates:       { tunic:'#40a890', armor:'#8a6022', shield:'#50c8b0', helm:'#cc8800', accent:'#50c8b0', leather:'#5a3818', cloak:'#286858', skin:'#d8a878', crestColor:'#50c8b0' },
  egypt:     { tunic:'#ccaa22', armor:'#ccaa22', shield:'#226688', helm:'#ffdd88', accent:'#226688', leather:'#7a5410', cloak:'#226688', skin:'#a87040', crestColor:'#226688' },
  macedon:   { tunic:'#882288', armor:'#aaaacc', shield:'#882288', helm:'#ccaacc', accent:'#aaaacc', leather:'#3a182a', cloak:'#3a0a3a', skin:'#d8a878', crestColor:'#cc66cc' },
  parthia:   { tunic:'#229988', armor:'#886644', shield:'#229988', helm:'#88ddcc', accent:'#88ddcc', leather:'#4a2a18', cloak:'#0a4a44', skin:'#b08858', crestColor:'#88ddcc' },
  pontic:    { tunic:'#1a5a9a', armor:'#aabbcc', shield:'#1a5a9a', helm:'#c8d8e8', accent:'#c8c8ff', leather:'#2a1a28', cloak:'#0a3a6a', skin:'#d8a878', crestColor:'#c8c8ff' },
  bithynia:  { tunic:'#1f8a7a', armor:'#a8b0a0', shield:'#1f8a7a', helm:'#bce0d0', accent:'#e0c060', leather:'#2a3a30', cloak:'#0a4a40', skin:'#c89868', crestColor:'#e0c060' },
  attalid:   { tunic:'#9a3048', armor:'#c0a070', shield:'#9a3048', helm:'#e8d0a0', accent:'#e8c860', leather:'#3a1820', cloak:'#601028', skin:'#d8a878', crestColor:'#e8c860' },
  galatia:   { tunic:'#3a7840', armor:'#9a8a50', shield:'#3a7840', helm:'#c8a860', accent:'#d0b050', leather:'#4a3818', cloak:'#264a26', skin:'#d8a878', crestColor:'#d0b050', hair:'#c89848' },
  cappadocia:{ tunic:'#a86838', armor:'#b0a888', shield:'#a86838', helm:'#d8c8a0', accent:'#e0c060', leather:'#5a3818', cloak:'#6a3a18', skin:'#d0a070', crestColor:'#e0c060' },
  seleucid:  { tunic:'#6a48b0', armor:'#c0c0d0', shield:'#6a48b0', helm:'#d8d0e8', accent:'#e8c860', leather:'#2a1a3a', cloak:'#3a2070', skin:'#d8a878', crestColor:'#a888ff' },
  armenia:   { tunic:'#6a8a2a', armor:'#9a8848', shield:'#6a8a2a', helm:'#b0c060', accent:'#d8c050', leather:'#3a3818', cloak:'#3a4a18', skin:'#c89868', crestColor:'#d8c050' },
  neutral:   { tunic:'#888866', armor:'#666644', shield:'#888866', helm:'#aaaaaa', accent:'#aa8844', leather:'#3a2818', cloak:'#5a4830', skin:'#b09070', crestColor:'#888866' },
  // Culture bases (slice 4) — keyed on the culture kit id. Minors wear these with
  // their own map dye over tunic / shield / cloak / accent / crest (paletteFor).
  celtic:    { tunic:'#3a7a3a', armor:'#6e6e72', shield:'#3a7a3a', helm:'#8a8a90', accent:'#d8b040', leather:'#5a3818', cloak:'#2a4a2a', skin:'#e0b088', crestColor:'#d8b040', hair:'#c87830' },
  iberian:   { tunic:'#a02828', armor:'#d8d0bc', shield:'#a02828', helm:'#8a6a40', accent:'#e0c060', leather:'#4a3018', cloak:'#601818', skin:'#c89868', crestColor:'#a02828', hair:'#2a1808' },
  greek:     { tunic:'#2a5aa0', armor:'#c8a050', shield:'#2a5aa0', helm:'#d8b060', accent:'#f0e0a0', leather:'#5a3a18', cloak:'#1a3a70', skin:'#d8a878', crestColor:'#2a5aa0', hair:'#3a2010' },
  germanic:  { tunic:'#5a6a3a', armor:'#6a5038', shield:'#5a6a3a', helm:'#7a7a7a', accent:'#c8a060', leather:'#4a3020', cloak:'#3a4a28', skin:'#e8c098', crestColor:'#c8a060', hair:'#d0a860' },
  numidian:  { tunic:'#d8c8a0', armor:'#a88a60', shield:'#a06030', helm:'#6a5030', accent:'#e0c060', leather:'#5a3a20', cloak:'#6a4020', skin:'#8a5a34', crestColor:'#e0c060', hair:'#1a0e04' },
  illyrian:  { tunic:'#2a4a8a', armor:'#9a8a60', shield:'#2a4a8a', helm:'#c8a050', accent:'#e0c060', leather:'#4a3018', cloak:'#1a2a5a', skin:'#d8a878', crestColor:'#c03030', hair:'#4a2a10' },
  dacian:    { tunic:'#8a2a2a', armor:'#7a6a50', shield:'#8a2a2a', helm:'#7a5a40', accent:'#d8b040', leather:'#3a2818', cloak:'#5a1a1a', skin:'#d8a878', crestColor:'#d8b040', hair:'#4a3018' },
  eastern:   { tunic:'#a06a30', armor:'#b8a888', shield:'#a06a30', helm:'#e8e0d0', accent:'#3a6aa0', leather:'#5a3820', cloak:'#6a4018', skin:'#b08050', crestColor:'#3a6aa0', hair:'#1a0e04' },
  italic:    { tunic:'#8a3a1a', armor:'#c8a050', shield:'#8a3a1a', helm:'#b0a890', accent:'#e0c060', leather:'#5a3818', cloak:'#5a2410', skin:'#d0a070', crestColor:'#e0c060', hair:'#3a2010' },
  // The new cultures (docs/features/Implemented/new-cultures.md): the steppe's undyed felt hoods over darker scales, the
  // Caucasus' hide helmets and bronze breastplates, the Arabs' long dark hair (helm: the rider's cap in it).
  steppe:    { tunic:'#7a3a26', armor:'#8a7044', shield:'#7a3a26', helm:'#d6c49a', accent:'#d8b040', leather:'#5a3a20', cloak:'#4a2a18', skin:'#d8a878', crestColor:'#d8b040', hair:'#6a4020' },
  caucasian: { tunic:'#3a5a3a', armor:'#b08a48', shield:'#7a5a30', helm:'#7a5a38', accent:'#d0b060', leather:'#4a3020', cloak:'#3a2a1a', skin:'#d0a070', crestColor:'#d0b060', hair:'#2a1808' },
  // the Nile's (docs/features/egyptian-culture.md): undyed linen, a pale collar and headcloth, the glazed ware's blue-green
  egyptian:  { tunic:'#e8e0cc', armor:'#c8b890', shield:'#1a8498', helm:'#f0e6cc', accent:'#2ea8bc', leather:'#5a3a1c', cloak:'#d8ccb0', skin:'#9a6440', legs:'#9a6440', crestColor:'#2ea8bc', hair:'#1a0e04' },   // (legs: a line soldier's bare)
  arab:      { tunic:'#e2d6bc', armor:'#a89070', shield:'#8a5a30', helm:'#24160c', accent:'#b04a2a', leather:'#5a3a20', cloak:'#3a2e24', skin:'#a0703f', crestColor:'#b04a2a', hair:'#24160c' },
};
FACTION_PAL.native_egypt = FACTION_PAL.egyptian;   // (its one people: in linen, not dyed as the peoples who share a kit)

// Draw kits are data (UNIT_DRAW_KITS, data-units-combat.js §7b); resolveBattleSpriteId()
// maps every faction onto one of them (via FACTION_DATA.*.battleSprite, or .culture for minors).

const CELL_INF = { w: 22, h: 28 };
const CELL_CAV = { w: 28, h: 24 };
// A beast's cell (unit-sprites-parts-beasts.js): the war elephant, 48 × 40, its feet on row 38.
const CELL_BEAST = { w: 48, h: 40 };
// The belly-bowman's (drawBellyBow): a man's, wider for the gastraphetes held out before him.
const CELL_BELLYBOW = { w: 30, h: 28 };
// The camel's (drawCamel, unit-sprites-parts-beasts.js): taller than a horse's, its rider on the hump; feet on row 32.
const CELL_CAMEL = { w: 30, h: 34 };
// Each draw class's cell, and the cell-space row a battle figure's unit.y maps to (the feet then
// stand where a man's or a horse's do: a man's 23 rows below it, a horse's and a beast's 20).
const CELLS = { heavy: CELL_INF, light: CELL_INF, arc: CELL_INF, cav: CELL_CAV, elephant: CELL_BEAST, bellybow: CELL_BELLYBOW, camel: CELL_CAMEL };
const ANCHORS = { cav: 2, elephant: 18, camel: 12 };
const cellFor = drawKey => CELLS[drawKey] || CELL_INF;
const anchorFor = drawKey => ANCHORS[drawKey] != null ? ANCHORS[drawKey] : 4;
// The classes painted lying as they fall (a horse, a beast); a man is turned over about his feet.
const LIES_FALLEN = { cav: true, elephant: true, camel: true };

// Figure anchor row per unit type (cell-space Y). Infantry feet end on the cell's
// last row (27); cavalry hooves on row 22.
const BASELINE = { heavy: 18, light: 20, cav: 11, arc: 19, elephant: 38, triarius: 18, bellybow: 19, camel: 32 };   // the elephant's and the camel's: the ground row

// ─── faction terrain backgrounds (card canvases only) ───────────────────────
const TERRAIN = {
  rome:      { sky:['#3a5878','#6a9ab8','#8ab8d0'], gnd:['#5a7030','#4a6028','#384818'] },
  carthage:  { sky:['#1a3060','#2a5090','#4a7ab0'], gnd:['#8a7040','#7a6030','#605020'] },
  gaul:      { sky:['#284018','#3a5822','#4a7030'], gnd:['#2a4018','#384820','#283810'] },
  egypt:     { sky:['#b88030','#d4a840','#e8c860'], gnd:['#a08828','#907820','#806818'] },
  macedon:   { sky:['#2a1840','#4a2870','#6a48a0'], gnd:['#485058','#384048','#283038'] },
  parthia:   { sky:['#1a3040','#2a5060','#3a7080'], gnd:['#a08030','#907020','#806020'] },
  pontic:    { sky:['#142a48','#1e4068','#2e5e90'], gnd:['#3a4858','#2a3848','#1a2838'] },
  epirus:    { sky:['#2a4060','#3a6090','#5a90c0'], gnd:['#4a5848','#3a4838','#2a3828'] },
  bithynia:  { sky:['#1a4040','#2a6060','#3a8878'], gnd:['#3a5848','#2a4838','#1a3828'] },
  attalid:   { sky:['#3a1828','#5a2840','#7a4058'], gnd:['#5a4838','#4a3828','#3a2818'] },
  galatia:   { sky:['#243818','#344820','#445828'], gnd:['#2a4018','#384820','#283810'] },
  cappadocia:{ sky:['#6a4828','#8a6838','#a88850'], gnd:['#9a7838','#8a6828','#7a5820'] },
  seleucid:  { sky:['#2a1a48','#4a2a78','#6a48a8'], gnd:['#4a4858','#3a3848','#2a2838'] },
  armenia:   { sky:['#384828','#4a5e30','#5e7838'], gnd:['#5a6038','#4a5028','#3a4020'] },
  neutral:   { sky:['#283018','#384020','#485030'], gnd:['#485028','#384018','#283010'] },
};

function _darkenHex(hex, amt){
  if(!hex || hex[0] !== '#') return '#1a1000';
  const c = parseInt(hex.slice(1), 16);
  let r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  r = Math.round(r * (1 - amt)); g = Math.round(g * (1 - amt)); b = Math.round(b * (1 - amt));
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

// Figure painters (pixel helpers, part maps, drawHeavy/Light/Cav/Arc) live in
// unit-sprites-parts.js, loaded just before this file.

/** Region owner key → draw kit: FACTION_DATA battleSprite (great powers), else the minor's culture kit. */
function resolveBattleSpriteId(ownerKey) {
  const d = typeof fac !== 'undefined' ? fac(ownerKey) : null;
  if (d && d.battleSprite && UNIT_DRAW_KITS[d.battleSprite]) return d.battleSprite;
  if (ownerKey && UNIT_DRAW_KITS[ownerKey]) return ownerKey;
  if (d && d.culture && UNIT_DRAW_KITS[d.culture]) return d.culture;
  if (typeof isIndependentOwner === 'function' && ownerKey && isIndependentOwner(ownerKey)) return 'neutral';
  return 'neutral';
}
window.resolveBattleSpriteId = resolveBattleSpriteId;

const DRAW_FNS = { heavy: drawHeavy, light: drawLight, cav: drawCav, arc: drawArc, elephant: drawElephant, triarius: drawTriarius, bellybow: drawBellyBow, camel: drawCamel };

// battle-graphics-v2 B5: factions without a hand-tuned palette (the independent
// minors) wear their kit's base palette (a culture base, slice 4) dyed in their own
// map colours, so the Delmatae read as the Delmatae, not as every Illyrian tribe.
const _derivedPal = {};
function paletteFor(fid, kitId) {
  if (FACTION_PAL[fid]) return FACTION_PAL[fid];
  const d = (typeof FACTION_DATA !== 'undefined') ? FACTION_DATA[fid] : null;
  if (!d || !d.dot || !d.border) return FACTION_PAL[kitId] || FACTION_PAL.neutral;
  if (!_derivedPal[fid]) {
    _derivedPal[fid] = Object.assign({}, FACTION_PAL.neutral, FACTION_PAL[kitId], {
      tunic: d.dot, shield: d.dot, cloak: _darkenHex(d.dot, 0.35),
      accent: d.border, crestColor: d.border,
    });
  }
  return _derivedPal[fid];
}

// ── BATTLE SPRITE CACHE ──────────────────────────────────────────────────────
// docs/features/Implemented/battle-sprite-cache.md. A battle repaints every visible figure
// through the vector painters above every frame — order 10^4 canvas path ops per
// frame at ~650 figures. A figure's art depends only on its appearance and its
// animation frame (slice 7: a pose from FRAMES), so one bitmap per appearance ×
// frame captures every frame of that unit.
//
// Each entry is rastered once into a padded offscreen canvas IN CELL SPACE, so a
// caller can keep its existing transform chain and simply swap the paint call for
// drawImage() — facing, death rotation, formation overlays and the depth haze all keep
// working in the same coordinates, untouched.
const _SPRITE_ART_REVISION = 5;   // bump when painter art changes → invalidates cache
const _SPRITE_PAD = 8;            // cell-space padding: weapons/crests/shadows overhang
const _SPRITE_CACHE_MAX = 128;
const _spriteCache = new Map();   // insertion-ordered → cheap LRU-ish eviction
let _spriteStats = { hits: 0, misses: 0, evictions: 0 };

function _spriteCanvas(w, h) {
  if (typeof OffscreenCanvas === 'function') {
    try { return new OffscreenCanvas(w, h); } catch (e) { /* fall through */ }
  }
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return cv;
}

/** Deterministic signature of every palette field the painters can read. */
function _paletteSignature(pal) {
  if (!pal) return '-';
  const keys = Object.keys(pal).sort();
  let out = '';
  for (let i = 0; i < keys.length; i++) out += keys[i] + ':' + pal[keys[i]] + ';';
  return out;
}

/** A fallen figure's cell-space content: a man the upright figure, without the shadow he stood on
 *  (he is turned onto his side about his feet when drawn — FOOT_INF); a horse and rider as they lie
 *  (drawCavFallen), with their own shadow, never turned; a beast on its side (drawElephantFallen). */
function _paintFallen(ctx, fac, unitKey, shadows, variant) {
  fac = _tierFac(fac, unitKey, variant);
  if (unitKey === 'cav') {
    if (shadows) pxOval(ctx, CELL_CAV.w / 2 - 17, CELL_CAV.h - 5, 34, 4, 'rgba(0,0,0,0.3)');
    if (shadows !== 'only') drawCavFallen(ctx, fac, CELL_CAV.w / 2, BASELINE.cav, variant);
    return;
  }
  if (unitKey === 'elephant') {
    if (shadows) pxOval(ctx, CELL_BEAST.w / 2 - 20, CELL_BEAST.h - 6, 40, 5, 'rgba(0,0,0,0.3)');
    if (shadows !== 'only') drawElephantFallen(ctx, fac, CELL_BEAST.w / 2, BASELINE.elephant, variant);
    return;
  }
  if (unitKey === 'camel') {
    if (shadows) pxOval(ctx, CELL_CAMEL.w / 2 - 13, BASELINE.camel - 4, 26, 4, 'rgba(0,0,0,0.3)');
    if (shadows !== 'only') drawCamelFallen(ctx, fac, CELL_CAMEL.w / 2, BASELINE.camel, variant);
    return;
  }
  if (shadows !== 'only') DRAW_FNS[unitKey](ctx, fac, cellFor(unitKey).w / 2, BASELINE[unitKey], variant);
}

/**
 * Paint one appearance into a padded cell-space bitmap.
 * `fallen` reproduces drawCasualty's cell-space content (its own shadow + the same
 * figure); the rotation/sink/alpha stay at draw time where they belong.
 */
// A people's colours with the metal of a tier (UNIT_TIER_METAL): the line's men and riders, never the specials.
const _tierFacs = new WeakMap();
function _tierFac(fac, unitKey, v) {
  const M = window.UNIT_TIER_METAL, t = (v && v.tier) || 1, special = unitKey === 'elephant' || unitKey === 'triarius' || unitKey === 'bellybow' || (v && /^uu_(?!parthian)/.test(v.look || ''));
  _armsOfTier(!UnitSprites.v2 ? 0 : special ? 3 : t);                             // (his weapon's metal: unit-sprites-parts.js _MC)
  if (!M || !M[t] || !UnitSprites.v2 || special) return fac;
  let F = _tierFacs.get(fac);
  if (!F || F.of !== fac.pal) _tierFacs.set(fac, F = { of: fac.pal });
  if (!F[t]) {
    const pal = Object.assign({}, fac.pal, M[t]);
    if (t === 3 && M.steel.kits.includes(fac.id)) pal.armor = M.steel.armor;
    if (M.hat.includes(fac.id)) pal.helm = fac.pal.helm;
    F[t] = Object.assign({}, fac, { pal });
  }
  return F[t];
}
// Where a class's picture lies in cell space: its cell, let out by the pad all round — and above, for what a grown man raises
// (unit sprites v2: risen T rows; the fallen too, rastered upright), or to the sides, for a beast's trunk.
function _frameOf(unitKey) {
  const cell = cellFor(unitKey), G = window.UnitSprites && UnitSprites.v2 && GROW[unitKey], top = _SPRITE_PAD + (G ? G.top || G.T : 0), pad = _SPRITE_PAD + (G && G.side || 0);
  return { cell, pad, dx: -pad, dy: -top, dw: cell.w + pad * 2, dh: cell.h + _SPRITE_PAD + top };
}
function _rasterizeSprite(fac, unitKey, shadows, scale, fallen, variant) {
  const fn = DRAW_FNS[unitKey];
  if (!fn) return null;
  const F = _frameOf(unitKey), cell = F.cell, pad = F.pad, top = -F.dy;
  const w = Math.max(1, Math.ceil(F.dw * scale)), h = Math.max(1, Math.ceil(F.dh * scale));
  const cv = _spriteCanvas(w, h);
  const c = cv.getContext('2d');
  if (!c) return null;
  // Map cell space → bitmap space, offset by the padding.
  c.setTransform(scale, 0, 0, scale, pad * scale, top * scale);
  if (fallen) {
    _paintFallen(c, fac, unitKey, shadows, variant);
  } else {
    // Reuse the real painter so the cached art is
    // the same art by construction, not a re-implementation that can drift.
    window.UnitSprites.drawImproved(c, fac, unitKey, { shadows: !!shadows, variant });
  }
  return {
    image: cv,
    cell: cell,
    pad,
    scale: scale,
    width: w,
    height: h,
    // Source rect in `image` (the whole bitmap here; a slot in an atlas sheet).
    sx: 0, sy: 0, sw: w, sh: h,
    // Cell-space rect to hand drawImage: the bitmap covers (-pad,-pad)..(w+pad,h+pad).
    dx: -pad,
    dy: -top,
    dw: cell.w + pad * 2,
    dh: cell.h + _SPRITE_PAD + top,
  };
}

// Quantise so trivial float drift can't spawn near-duplicate entries.
function _quantScale(rasterScale) {
  return Math.max(0.05, Math.round((rasterScale != null ? rasterScale : 1) * 100) / 100);
}
// Figure variant: { tier, look, phalanx, frame } — see _partsFor / POSES in
// unit-sprites-parts.js. '' for a plain tier-1 standing figure (cards), so those
// keys read as before.
function _variantKey(v) {
  if (!v) return '';
  return (v.tier > 1 ? 't' + v.tier : '') + (v.look ? '+' + v.look : '') + (v.phalanx ? '~phalanx' : '') +
    (v.frame && v.frame !== 'stand' ? '@' + v.frame : '') + (v.view ? '^' + v.view : '') + (v.left ? '~left' : '');
}
function _spriteKey(fac, unitKey, shadows, scale, fallen, variant) {
  return fac.id + '|' + _paletteSignature(fac.pal) + '|' + unitKey + '|' +
    (shadows ? 's1' : 's0') + '|' + scale + '|' + (fallen ? 'f' : 'l') + '|r' + _SPRITE_ART_REVISION +
    '|' + _variantKey(variant) + (window.UnitSprites && UnitSprites.v2 ? '|v2' : '');   // (unit sprites v2: its own pictures)
}

// ── PER-BATTLE SPRITE ATLAS ──────────────────────────────────────────────────
// battle-graphics-v2 Phase 1. A live battle rasterises every appearance it needs
// into one sheet up front instead of filling the shared LRU as figures appear;
// unit cards keep the LRU. Each entry is the LRU's bitmap, copied 1:1 at an integer
// offset with a transparent gutter around it, so a 9-arg drawImage from the sheet
// samples exactly what the standalone bitmap did. Every entry also gets a white
// silhouette of the same size (entry.white) for the depth haze, cut from a shadowless
// raster so the ground shadow doesn't light up with the figure.
const _ATLAS_GUTTER = 2;      // device px; bilinear sampling never reaches a neighbour
const _ATLAS_MAX_W = 2048, _ATLAS_TALL = 3600;   // (past this height twice as wide: some phones hold no picture over 4,096 px high)

// Pictures drawn ahead of their battle (rasterAhead, a few a frame while the rite plays): key → his pixels (_artOf), taken by the
// next sheet made, which draws what is missing and lets the rest go.
// (Each man is painted once, on one canvas in plain memory kept for all of them, and read back as pixels: his ground shadow,
// the same for his whole class, is put under him there, his white silhouette cut from him, and the sheet written whole.
// Before, every picture was painted twice, each on a canvas of its own, and copied canvas to canvas: 1.4 s where this takes
// half — docs/features/Implemented/unit-diagonals.md, "The wait".)
const _SOFT = { willReadFrequently: true };
const _aheadArts = new Map(), _easels = new Map(), _shadowPx = new Map();
// One picture's pixels, whole cell and margins: paint(ctx) on the easel of that size.
function _pixels(w, h, paint) {
  const k = w + 'x' + h;
  let c = _easels.get(k);
  if (!c) _easels.set(k, c = _spriteCanvas(w, h).getContext('2d', _SOFT));
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
  c.clearRect(0, 0, w, h);
  paint(c);
  return new Uint32Array(c.getImageData(0, 0, w, h).data.buffer);
}
function _artOf(r) {
  const US = window.UnitSprites, scale = _quantScale(r.rasterScale), fac = US.mergeFaction(r.fid), F = _frameOf(r.unitKey), w = Math.max(1, Math.ceil(F.dw * scale)), h = Math.max(1, Math.ceil(F.dh * scale));
  if (!DRAW_FNS[r.unitKey]) return null;
  const paint = shadows => c => { c.setTransform(scale, 0, 0, scale, -F.dx * scale, -F.dy * scale); if (r.fallen) _paintFallen(c, fac, r.unitKey, shadows, r.variant); else US.drawImproved(c, fac, r.unitKey, { shadows, variant: r.variant }); };
  const sk = r.unitKey + (r.fallen ? '|f|' : '|l|') + scale + (US.v2 ? '|v2' : '');
  let under = _shadowPx.get(sk);
  if (!under) _shadowPx.set(sk, under = _pixels(w, h, paint('only')));
  const man = _pixels(w, h, paint(false));
  // Cut to what is drawn, in whole art px: a man fills a third of his cell, and the sheet holds some two thousand (a phone's
  // largest picture is 4,096 or 8,192 px high).
  const k = Number.isInteger(scale) ? scale : 0;
  let x0 = 0, y0 = 0, x1 = w, y1 = h;
  if (k) {
    const at = i => (man[i] | under[i]) >>> 24, row = y => { for (let i = y * w, e = i + w; i < e; i++) if (at(i)) return true; return false; };
    while (y0 < h - 1 && !row(y0)) y0++;
    while (y1 > y0 + 1 && !row(y1 - 1)) y1--;
    x0 = w; x1 = 0;
    for (let y = y0; y < y1; y++) { const o = y * w; for (let x = 0; x < x0; x++) if (at(o + x)) { x0 = x; break; } for (let x = w - 1; x >= x1; x--) if (at(o + x)) { x1 = x + 1; break; } }
    if (x0 >= x1) { x0 = 0; x1 = w; }
    x0 -= x0 % k; y0 -= y0 % k; x1 = Math.min(w, x1 + (k - x1 % k) % k); y1 = Math.min(h, y1 + (k - y1 % k) % k);
  }
  const W = x1 - x0, H = y1 - y0, art = new Uint32Array(W * H), white = new Uint8Array(W * H);
  for (let y = 0, o = 0; y < H; y++) for (let x = 0, i = (y0 + y) * w + x0; x < W; x++, i++, o++) {
    const m = man[i], a = m >>> 24, u = under[i];
    white[o] = a;
    art[o] = a === 255 || !(u >>> 24) ? m : !a ? u : _over(m, u);
  }
  return { px: art, white, width: W, height: H, scale, cell: F.cell, pad: F.pad, dx: F.dx + x0 / scale, dy: F.dy + y0 / scale, dw: W / scale, dh: H / scale };
}
// One pixel over another, both as a canvas gives them (not premultiplied).
function _over(m, u) {
  const a = (m >>> 24) / 255, b = (u >>> 24) / 255 * (1 - a), t = a + b, c = s => Math.round(((m >>> s & 255) * a + (u >>> s & 255) * b) / t);
  return (Math.round(t * 255) << 24 | c(16) << 16 | c(8) << 8 | c(0)) >>> 0;
}
const _keyOfRequest = r => _spriteKey(window.UnitSprites.mergeFaction(r.fid), r.unitKey, true, _quantScale(r.rasterScale), !!r.fallen, r.variant);

// light: the pictures in the battle's light — 'map', a light map in the silhouettes, or 'paint', painted in (battle-light.js).
function _buildBattleAtlas(requests, light) {
  const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const US = window.UnitSprites;
  const arts = new Map();       // key → { art, of }: his pixels, and whose
  for (let i = 0; i < requests.length; i++) {
    const key = _keyOfRequest(requests[i]);
    if (arts.has(key)) continue;
    const made = _aheadArts.get(key) || _artOf(requests[i]);
    if (made) arts.set(key, { art: made, of: requests[i] });
  }
  _aheadArts.clear();

  // Shelf-pack art + silhouette side by side, tallest rows first.
  const G = _ATLAS_GUTTER;
  const slots = Array.from(arts, ([key, a]) => ({ key, art: a.art, of: a.of }))
    .sort((a, b) => b.art.height - a.art.height);
  let x = 0, y = 0, rowH = 0, sheetW = 0;
  const maxW = slots.reduce((a, s) => a + (G + s.art.width) * 2 * (s.art.height + G), 0) > _ATLAS_MAX_W * _ATLAS_TALL ? _ATLAS_MAX_W * 2 : _ATLAS_MAX_W;
  slots.forEach(slot => {
    const w = slot.art.width, h = slot.art.height;
    const slotW = G + w + G + w;
    if (x > 0 && x + slotW + G > maxW) { y += rowH; x = 0; rowH = 0; }
    slot.sx = x + G; slot.wx = slot.sx + w + G; slot.sy = y + G;
    x += slotW;
    rowH = Math.max(rowH, h + G);
    sheetW = Math.max(sheetW, x + G);
  });
  const sheetH = y + rowH + G;

  const entries = new Map();
  let sheet = null;
  if (slots.length) {
    const I = new ImageData(sheetW, sheetH), D = new Uint32Array(I.data.buffer);
    const lit = light && window.II && II.battleLight && II.battleLight.on;
    for (const { key, art, of, sx, sy, wx } of slots) {
      for (let y = 0, o = 0; y < art.height; y++) {
        const at = (sy + y) * sheetW;
        for (let x = 0; x < art.width; x++, o++) { const c = art.px[o]; if (c) { D[at + sx + x] = c; const a = art.white[o]; if (a) D[at + wx + x] = (a << 24 | 0xffffff) >>> 0; } }
      }
      entries.set(key, { cell: art.cell, pad: art.pad, scale: art.scale, width: art.width, height: art.height, dx: art.dx, dy: art.dy, dw: art.dw, dh: art.dh, sx, sy, sw: art.width, sh: art.height, image: null, white: { sx: wx, sy } });
      if (lit) II.battleLight.bake(I, [{ sx, sy, wx, w: art.width, h: art.height, pal: US.mergeFaction(of.fid).pal, view: (of.variant && of.variant.view) || null, fallen: !!of.fallen, hide: of.unitKey === 'elephant' || of.unitKey === 'camel' }], light);
    }
    sheet = _spriteCanvas(sheetW, sheetH);
    sheet.getContext('2d').putImageData(I, 0, 0);
    entries.forEach(e => { e.image = sheet; });
    // Finished, the sheet is drawn from ~900 times a frame: from an ImageBitmap each draw costs about
    // a fifth less than from a canvas.
    if (typeof sheet.transferToImageBitmap === 'function') {
      const bmp = sheet.transferToImageBitmap();
      entries.forEach(e => { e.image = bmp; });
      sheet = bmp;
    }
  }
  const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

  return {
    image: sheet,
    stats: {
      entries: entries.size, width: sheet ? sheetW : 0, height: sheet ? sheetH : 0,
      approxBytes: sheet ? sheetW * sheetH * 4 : 0, buildMs: Math.round((t1 - t0) * 10) / 10,
    },
    /** The sheet's entry for one appearance (battle shadows on), or null if absent. */
    get(fid, unitKey, rasterScale, fallen, variant) {
      if (!entries.size) return null;
      const key = _spriteKey(US.mergeFaction(fid), unitKey, true, _quantScale(rasterScale), !!fallen, variant);
      return entries.get(key) || null;
    },
  };
}

window.UnitSprites = {
  CELL_INF,
  CELL_CAV,
  CELL_BEAST,
  TERRAIN,
  FACTION_PAL,
  paletteFor,
  /** The draw kit (UNIT_DRAW_KITS entry) a merged faction wears. */
  kitFor: _kitFor,
  /** Cell-space Y mapped to battle.js unit.y; chosen so feet sit on the ground. */
  ANCHOR_INF: 4,
  ANCHOR_CAV: 2,
  /** A draw class's cell ({ w, h }) and anchor row; and whether it is painted lying when it falls. */
  cellFor,
  anchorFor,
  liesFallen: drawKey => !!LIES_FALLEN[drawKey],
  /** Unit sprites v2 (docs/features/unit-sprites-v2.md): the foot grown, and their fight from the front and behind.
   *  Off: the men before it (the battle sandbox's Lab, Men). Set before a battle's sheet is made. */
  v2: true,
  /** How many ways a 3D battle's men are drawn from: 32, 16, 8 or 4 (unit-sprites-views-quarter.js; the battle sandbox's Lab,
   *  Directions); 8 at most on the phone build, and the 2D field keeps four. The ridden — horse, camel, elephant — show their
   *  turning most, and have more (waysRidden). Set before a battle's sheet is made. */
  ways: 16,
  waysRidden: 32,
  /** The rows a man of a draw class rises when grown (v2; unit-sprites-parts.js GROW): what is placed by his rows (a
   *  pike or spear drawn per man, the testudo's roof) rises with him. 0 for today's men and for riders. */
  lift(drawKey) { const G = this.v2 && GROW[drawKey]; return G ? G.T : 0; },
  /** The draw class a special's body paints with (SPECIAL_UNITS body): a beast's own, else its class's. */
  specialDrawClass(sp) { return sp && DRAW_FNS[sp.body] ? sp.body : (sp ? this.drawClass(sp.cls, sp.look) : null); },
  /** Cell-space Y of a foot soldier's feet (every foot class's): the point he falls over about. */
  FOOT_INF: 27,
  /** Logical px per art px at a battle sprite zoom (1 at the default zoom of 2). */
  artScale(zoom) { return (zoom != null ? zoom : 2) / 2; },
  /** Cell-space Y of each class's body origin, for overlays drawn in cell space (shield faces). */
  BASELINE,
  /** Animation frames each sprite class rasters (slice 7), and the fallen poses. */
  FRAMES,
  DEATH_FRAMES,
  /** The frames a Battle V3 appearance rasters (docs/features/battle-v3.md §21i): its class's, and a missile
   *  man's own kind's (a bowman the bow's, a slinger the sling's, a javelin man the javelin's: his look's missile, else
   *  his kit's) and the dagger's; a shield-bearer's cover. Engine v2 keeps FRAMES. */
  framesV3(unitKey, fid, look) {
    const base = FRAMES[unitKey] || [];
    if (unitKey === 'arc') {
      const L = look && UNIT_LOOKS[look], kit = _kitFor(this.mergeFaction(fid));
      const m = (L && L.missile) || (!(L && L.parts) && kit && kit.arcMissile) || '';
      return base.concat(FRAMES_V3[m === 'stone' ? 'sling' : m === 'javelin' ? 'javelin' : 'bow'], FRAMES_V3.dagger);
    }
    // (the men's art pass, docs/features/battle-v3-unit-art.md §4: a foot appearance's kind's frames, by the weapon in
    // its kit or look — a sword, a spear, an axe; a rider's charge, rear and weapons up; the general's call)
    if (unitKey === 'cav') {
      // (and a rider with a bow — the horse archers, specials §14 — his bow drawn at a gallop, forward and back)
      const fac = this.mergeFaction(fid), bow = _partsFor(fac, 'cav', { look }).includes('bow_horse');
      const out = (_riderOf(fac, { look }) ? base.concat(FRAMES_V3.horse) : base).concat(bow ? FRAMES_V3.horseBow : [], this.v2 && FRAMES_V3.gaits || []);
      return look === 'general' ? out.concat(FRAMES_V3.general) : out;
    }
    // (the specials' own, docs/features/battle-v3-specials.md §13: a belly-bowman spanning; light foot who carry javelins
    // to throw — their look's missile, the Agrianians — throwing, their shields kept)
    if ((unitKey === 'elephant' || unitKey === 'camel') && this.v2 && II.spriteBeasts) return base.concat(II.spriteBeasts.frames(unitKey));
    const own = this.v2 && II.spriteSpecials ? II.spriteSpecials.frames(unitKey, look) : [];
    if (unitKey === 'bellybow') return base.concat(FRAMES_V3.bolt, own);
    const kind = this.meleeKind(fid, unitKey, look), mel = kind && FRAMES_V3[kind] ? FRAMES_V3[kind].concat(FRAMES_V3.foot) : [];
    // (and a people's heavy foot who carry pila — Rome's, docs/features/Implemented/battle-v3-pila.md — throwing, the scutum kept)
    const L = look && UNIT_LOOKS[look], PL = window.BATTLE_RTS && BATTLE_RTS.missiles.pila;
    const thrower = unitKey === 'light' && L && L.missile === 'javelin' ? FRAMES_V3.footJavelin
      : unitKey === 'heavy' && !look && PL && PL.peoples.indexOf(fid) >= 0 ? FRAMES_V3.footPilum : [];
    return unitKey === 'heavy' || unitKey === 'light' ? base.concat(FRAMES_V3.shield, mel, thrower, own) : base.concat(mel, own);
  },
  /** The extra frames V3's phalanx variant rasters (the spear's second rank and the Phalanx's pikemen drawn in the
   *  spear's bodies, their spear or pike drawn per man by battle-render.js). */
  framesV3Phalanx(unitKey, fid, look) {
    const kind = this.meleeKind(fid, unitKey, look);
    return kind === 'spear' || kind === 'pike' ? FRAMES_V3.reach : [];
  },
  /** A foot appearance's melee weapon kind ('sword' | 'spear' | 'chop' | 'pike'), or null. */
  meleeKind(fid, unitKey, look) {
    if (unitKey !== 'heavy' && unitKey !== 'light' && unitKey !== 'triarius') return null;
    const M = _meleeOf(this.mergeFaction(fid), unitKey === 'triarius' ? 'heavy' : unitKey, { look: unitKey === 'triarius' ? 'uu_triarius' : look });
    return M ? M.kind : null;
  },
  /** That weapon's part (UNIT_DRAW_KITS' name), or null. */
  meleePart(fid, unitKey, look) {
    if (unitKey !== 'heavy' && unitKey !== 'light' && unitKey !== 'triarius') return null;
    const M = _meleeOf(this.mergeFaction(fid), unitKey === 'triarius' ? 'heavy' : unitKey, { look: unitKey === 'triarius' ? 'uu_triarius' : look });
    return M ? M.part : null;
  },
  /** Whether a rider of this appearance carries a spear his arm is painted on (not a horse archer's bow). */
  riderArmed(fid, look) { return !!_riderOf(this.mergeFaction(fid), { look }); },
  /** A body's shift in a frame (its pose's lean and up, art px; the light foot's own). */
  bodyShift(unitKey, frame) {
    const P = POSES[frame] || POSES.stand, Q = (unitKey === 'light' && P.L) || P;
    return { lean: Q.lean || 0, up: Q.up || 0 };
  },
  /** The spear's second rank's arm and spear, over his figure in cell space (battle-render.js _drawSpear). */
  paintReach,
  /** The Phalanx's pikeman's hands on his pike, in cell space (battle-render.js _drawPikeV3). */
  paintPikeHands,
  /** The spear, pike or lance a man holds ({ len, back }, art px) for the battle's drawn one from the front or behind. */
  heldArm,
  /** Unit / command standard over a bearer, in its cell space (slice 8). */
  paintStandard,
  /**
   * The sprite class a battle figure is drawn as: its unit type ('inf' → 'heavy'),
   * unless its signature look draws it with another class's painter (horse archers).
   */
  drawClass(unitType, look) {
    const l = look && UNIT_LOOKS[look];
    return (l && l.drawAs) || (unitType === 'inf' ? 'heavy' : unitType);
  },
  /** Signature look (UNIT_LOOKS id) of a faction's unit class, from FACTION_UNITS, or null. */
  unitLook(statsFid, cls) {
    const u = factionUnits(statsFid)[cls === 'inf' ? 'heavy' : cls];
    return (u && u.look) || null;
  },
  /**
   * How a unit card draws a faction's unit class at a tier — the same appearance the
   * battle gives it: { drawKey, cell, variant }. Size the canvas from `cell` and pass
   * `variant` to drawImproved. `statsFid` keys the look (the troop-tree faction).
   */
  cardFigure(statsFid, cls, tier) {
    const look = this.unitLook(statsFid, cls);
    const drawKey = this.drawClass(cls, look);
    return {
      drawKey,
      cell: cellFor(drawKey),
      variant: { tier: Math.max(1, Math.min(3, Number(tier) || 1)), look },
    };
  },
  /**
   * Resolve a faction (its owner key — the FACTION_PAL key) → { id: drawKit, pal }.
   * `palOverride` wins for the keys it supplies.
   */
  mergeFaction(fid, palOverride) {
    const id = resolveBattleSpriteId(fid);
    const base = paletteFor(fid, id);
    const pal = palOverride ? Object.assign({}, base, palOverride) : Object.assign({}, base);
    return { id, pal };
  },

  /**
   * Cached battle sprite for one appearance. See docs/features/Implemented/battle-sprite-cache.md.
   *
   * The returned entry carries the CELL-SPACE rect to feed drawImage, so a caller
   * keeps its existing transform chain verbatim and only swaps the paint call:
   *
   *   ctx.translate(x, y);
   *   ctx.scale(dir * scale, scale);
   *   ctx.translate(-cell.w / 2, -anchorY);
   *   ctx.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, e.dx, e.dy, e.dw, e.dh);   // ← was drawImproved()
   *
   * Live battles draw from a per-battle atlas (buildBattleAtlas) and only fall back
   * here for an appearance the atlas lacks; unit cards use this cache.
   *
   * @param {string} fid       faction identity (see mergeFaction)
   * @param {string} unitKey   'heavy' | 'light' | 'cav' | 'arc'
   * @param {object} opts      { paletteOverride, shadows, rasterScale, fallen, variant }
   *   rasterScale should be the battle's final draw scale (including devicePixelRatio)
   *   so drawImage is 1:1 and the bitmap is never upscaled (a changed scale keys a
   *   new entry). variant is { tier, look } (tier dressing / signature unit).
   */
  getBattleSprite(fid, unitKey, opts) {
    const o = opts || {};
    const shadows = o.shadows !== false;
    const scale = _quantScale(o.rasterScale);
    const fallen = !!o.fallen;
    const fac = this.mergeFaction(fid, o.paletteOverride);
    const key = _spriteKey(fac, unitKey, shadows, scale, fallen, o.variant);
    let entry = _spriteCache.get(key);
    if (entry) {
      _spriteStats.hits++;
      // Refresh recency (Map keeps insertion order → re-set moves it to the end).
      _spriteCache.delete(key); _spriteCache.set(key, entry);
      return entry;
    }
    entry = _rasterizeSprite(fac, unitKey, shadows, scale, fallen, o.variant);
    if (!entry) return null;
    _spriteStats.misses++;
    _spriteCache.set(key, entry);
    while (_spriteCache.size > _SPRITE_CACHE_MAX) {
      const oldest = _spriteCache.keys().next().value;
      _spriteCache.delete(oldest);
      _spriteStats.evictions++;
    }
    return entry;
  },
  /**
   * One sheet holding every requested appearance — [{ fid, unitKey, rasterScale,
   * fallen, variant }], battle shadows on — plus a white silhouette per entry. Returns
   * { image, stats, get(fid, unitKey, rasterScale, fallen, variant) }; entries have the same
   * shape as getBattleSprite's, with `white: { sx, sy }` added.
   */
  /** One picture of a battle to come, kept for its sheet: true if it was drawn now. */
  rasterAhead(r) {
    const key = _keyOfRequest(r);
    if (_aheadArts.has(key)) return false;
    const a = _artOf(r);
    if (a) _aheadArts.set(key, a);
    return !!a;
  },
  /** (…and let go: a battle that came to nothing.) */
  dropAhead() { _aheadArts.clear(); },
  buildBattleAtlas(requests, light) {
    return _buildBattleAtlas(requests || [], light);
  },

  /** Drop every cached bitmap (art change / debugging / memory pressure). */
  clearBattleSpriteCache() {
    _spriteCache.clear();
    _spriteStats = { hits: 0, misses: 0, evictions: 0 };
  },
  /** Diagnostics: hit/miss/eviction counts, live entry count, approx. bytes. */
  getBattleSpriteCacheStats() {
    let bytes = 0;
    _spriteCache.forEach(e => { bytes += (e.width * e.height * 4); });
    return {
      size: _spriteCache.size, max: _SPRITE_CACHE_MAX,
      hits: _spriteStats.hits, misses: _spriteStats.misses,
      evictions: _spriteStats.evictions, approxBytes: bytes,
    };
  },
  drawImproved(ctx, fac, unitKey, settings) {
    const fn = DRAW_FNS[unitKey];
    if (!fn) return;
    // (Battle V3: a man seen from the front or behind — unit-sprites-views.js; the side painter when none)
    fac = _tierFac(fac, unitKey, settings && settings.variant);
    const v = settings && settings.variant, views = v && v.view && window.II && II.spriteViews;
    const cell = cellFor(unitKey);
    const x = cell.w / 2;
    const y = BASELINE[unitKey];

    ctx.save();
    if (settings && settings.shadows) {
      if (unitKey === 'cav') pxOval(ctx, x - 9, 21, 18, 3, 'rgba(0,0,0,0.4)');
      else if (unitKey === 'elephant') this.v2 ? pxOval(ctx, x - 25, 35, 44, 5, 'rgba(0,0,0,0.4)') : pxOval(ctx, x - 18, 36, 36, 4, 'rgba(0,0,0,0.4)');
      else if (unitKey === 'camel') pxOval(ctx, x - 9, y - 2, 18, 3, 'rgba(0,0,0,0.4)');
      else shadow(ctx, x, 27, 5);
    }
    if (settings && settings.shadows === 'only') { ctx.restore(); return; }     // (the sheet's, one for his class: _artOf)
    if (!(views && views.draw(ctx, fac, unitKey, x, y, v))) fn(ctx, fac, x, y, v);
    ctx.restore();
  },
  /**
   * Fallen figure on the battlefield (replaces death dots). Screen-space x/y;
   * fallProgress 0 = upright, 1 = fully down.
   */
  drawCasualty(ctx, fac, unitKey, settings) {
    const fn = DRAW_FNS[unitKey];
    if (!fn) return;
    settings = settings || {};
    const typeKey = unitKey === 'inf' ? 'heavy' : unitKey;
    const lies = !!LIES_FALLEN[typeKey];
    const cell = cellFor(typeKey);
    const anchorY = anchorFor(typeKey);
    const scale = this.artScale(settings.zoom);
    const facing = settings.facing === 'left' ? -1 : 1;
    const fallT = Math.max(0, Math.min(1, settings.fallProgress != null ? settings.fallProgress : 1));
    const rot = lies ? 0 : facing * (Math.PI / 2) * fallT;   // a horse or a beast is painted lying (_paintFallen)
    // a man falls over about his feet; a horse or a beast lies where it stood
    const pivot = lies ? anchorY : this.FOOT_INF;

    ctx.save();
    ctx.globalAlpha = settings.alpha != null ? settings.alpha : 0.9;
    ctx.translate(settings.x, settings.y + (pivot - anchorY) * scale);
    ctx.rotate(rot);
    ctx.scale(facing * scale, scale);
    ctx.translate(-cell.w / 2, -pivot);
    _paintFallen(ctx, fac, typeKey, settings.shadows !== false, settings.variant);
    ctx.restore();
  },
};

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.unitSprites = window.UnitSprites;
