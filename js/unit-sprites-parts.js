/**
 * Unit sprite painters (Canvas2D) — the pixel-art figure painters unit-sprites.js
 * rasters and draws. Split out of unit-sprites.js (battle-graphics-v2 Phase 2).
 *
 * Everything here paints in whole art pixels with fillRect only: the pixel helpers,
 * the per-class part maps (HEAVY / LIGHT / CAV / ARC_PARTS) that UNIT_DRAW_KITS
 * (data-units-combat.js §7b) composes by name, and the class painters
 * drawHeavy / drawLight / drawArc (cavalry: unit-sprites-parts-cav.js). Plain globals,
 * read by unit-sprites.js.
 *
 * Load order: after data-units-combat.js, before unit-sprites.js.
 */

'use strict';

// ─── helpers ───
// Painters work in whole art pixels and paint with fillRect only (battle-graphics-v2
// Phase 2): the atlas rasters each art pixel as a whole number of device pixels, so
// nothing anti-aliased ever smears the grid.
function px(ctx, x, y, w, h, color){ ctx.fillStyle = color; ctx.fillRect(x|0, y|0, w|0, h|0); }
/** Filled ellipse inscribed in the whole-pixel box (x, y, w, h), as row spans. */
function pxOval(ctx, x, y, w, h, color){
  ctx.fillStyle = color;
  for(let j=0;j<h;j++){
    const t = (j + 0.5) / h * 2 - 1;
    const inset = Math.round(w / 2 * (1 - Math.sqrt(1 - t * t)));
    ctx.fillRect(x + inset, y + j, w - inset * 2, 1);
  }
}
/** 1-px line from pixel (x0, y0) to pixel (x1, y1) — Bresenham. */
function pxSeg(ctx, x0, y0, x1, y1, color){
  ctx.fillStyle = color;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for(;;){
    ctx.fillRect(x0, y0, 1, 1);
    if(x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if(e2 >= dy){ err += dy; x0 += sx; }
    if(e2 <= dx){ err += dx; y0 += sy; }
  }
}
/** 1-px arc of radius r around (cx, cy) from angle a0 to a1, at whole pixels. */
function pxArc(ctx, cx, cy, r, a0, a1, color){
  ctx.fillStyle = color;
  const steps = Math.ceil(r * (a1 - a0) * 2) + 1;
  let lx = null, ly = null;
  for(let i=0;i<=steps;i++){
    const a = a0 + (a1 - a0) * i / steps;
    const X = Math.round(cx + Math.cos(a) * r), Y = Math.round(cy + Math.sin(a) * r);
    if(X === lx && Y === ly) continue;
    ctx.fillRect(X, Y, 1, 1);
    lx = X; ly = Y;
  }
}
function shadow(ctx, cx, cy, w){ pxOval(ctx, cx - w, cy - 1, w * 2, 3, 'rgba(0,0,0,0.35)'); }
// (each shade worked out once and kept: a battle's sheet asks for some millions, a few thousand of them different)
const _shades = new Map();
function lighten(hex, amt){
  if(!hex || typeof hex !== 'string') return '#888888';
  let m = _shades.get(hex);
  if(!m) _shades.set(hex, m = new Map());
  let c = m.get(amt);
  if(c === undefined) m.set(amt, c = _shade(hex, amt));
  return c;
}
function _shade(hex, amt){
  const c = parseInt(hex.slice(1),16);
  let r=(c>>16)&255,g=(c>>8)&255,b=c&255;
  if(amt>=0){ r+=(255-r)*amt; g+=(255-g)*amt; b+=(255-b)*amt; }
  else { r*=(1+amt); g*=(1+amt); b*=(1+amt); }
  return '#'+[r,g,b].map(v=>Math.max(0,Math.min(255,v|0)).toString(16).padStart(2,'0')).join('');
}

// ─── kit composition ───
// Each class paints its shared body, then the kit's parts in the order
// UNIT_DRAW_KITS (data-units-combat.js §7b) lists them. Part painters take
// (ctx, p, x, y) with `p` the palette and (x, y) the figure's anchor in art px.
function _kitFor(fac){ return UNIT_DRAW_KITS[fac.id] || UNIT_DRAW_KITS.neutral; }
// `layer` 'legs' paints only the leg-role parts (trousers), anything else the rest;
// weapons / shields shift by the pose's wpn / shd offset, or drop when it is bare.
// `skip`: a part left off (the weapon a frame paints in the hand — _meleeArms, the shield kept).
function _paintParts(ctx, parts, list, p, x, y, pose, layer, skip, chest){
  const legs = layer === 'legs';
  for(let i=0;i<list.length;i++){
    const name = list[i], role = _partRole(name);
    if((role === 'legs') !== legs) continue;
    if(chest && (role === 'wpn' || role === 'shd')){ chest(); chest = null; }   // (dressed: his tier's touches, under what he carries)
    if(name === skip) continue;
    if(pose && pose.bare && (role === 'wpn' || (role === 'shd' && !pose.keepShd))) continue;
    const o = pose && (role === 'wpn' || role === 'shd') && pose[role];
    if(o){
      ctx.translate(o[0],o[1]);
      parts[name](ctx,p,x,y,pose);
      ctx.translate(-o[0],-o[1]);
    } else {
      parts[name](ctx,p,x,y,pose);
    }
  }
  if(chest) chest();
}
// Unit sprites v2: the small things on every man, and what his tier shows (unit-sprites-tiers.js), from the side
function _touches(at, fac, cls, ctx, x, y, v, list){ if(window.II && II.spriteTouches) II.spriteTouches.paint(at,'side',fac.id,cls,_tierOf(v),ctx,fac.pal,x,y,{list}); }
function _sideGreaves(fac, cls, v){ return window.II && II.spriteTouches ? II.spriteTouches.greaves(fac.id,cls,_tierOf(v)) : null; }
function _hasPelt(fac, cls, v){ return !!(UnitSprites.v2 && window.II && II.spriteTouches && II.spriteTouches.worn(fac.id,cls,_tierOf(v)).chest.includes('pelt')); }
let _shin = null;   // (his greaves while his legs are painted)
// A figure variant `v` is { tier, look } (slice 6): tier 1–3 from the troop tree, look
// a UNIT_LOOKS id (data-units-combat.js §7b) whose parts replace the kit's list for
// that class. Tier dressing then paints over the composed figure. `v.phalanx`: the
// figure as it stands in the phalanx — its own pike, spear or lance left off, since the
// sarissa there is longer than any cell and battle-render.js draws it per rank (and
// Battle V3's spearman thrusting from a rank behind: his spear drawn levelled there).
const _addedParts = {};   // kit list + look.add (or − its spear), built once per kit × class × look
function _partsFor(fac, cls, v){
  const look = v && v.look && UNIT_LOOKS[v.look];
  let list = _kitFor(fac)[cls];
  if (look && look.parts) list = look.parts;
  else if (look && look.add) {   // (a part it adds, or drops — a slinger's kit javelin — isn't the kit's twice)
    const k = fac.id + '|' + cls + '|' + v.look, off = look.add.concat(look.drop || []);
    list = _addedParts[k] || (_addedParts[k] = look.add.filter(n => /^slung_/.test(n)).concat(list.filter(n => !off.includes(n)), look.add.filter(n => !/^slung_/.test(n))));   // (what is on his back first: his cap over it)
  }
  if (!v || !v.phalanx) return list;
  const k = fac.id + '|' + cls + '|' + (v.look || '') + '|phalanx';
  return _addedParts[k] || (_addedParts[k] = list.filter(n => !/^(pike|spear|hasta|lance)_|^kontos$/.test(n)));
}
function _tierOf(v){ return (v && v.tier) || 1; }

// ─── poses (slice 7) ───
// An animation frame names a pose; the class painters read only these fields:
//   legs   [backDx, frontDx, backLift, frontLift] — lower-leg offsets (+ = forward)
//   up / lean — upper-body offset in rows / columns (lean + = toward the enemy)
//   wpn / shd — [dx, dy] for the kit's weapon / shield parts (see _partRole)
//   bare   — weapons and shields dropped (routers, one death pose)
//   draw   — archers: arrow on a drawn string (otherwise the bow rests)
//   hooves — cavalry: [dx, lift] for near-hind, far-hind, far-fore, near-fore
//   ride   — cavalry: horse body + rider offset in rows
// Frames are chosen draw-side in battle-render.js; FRAMES lists what each class
// rasters into the battle atlas. `stand` is the card / still figure.
const POSES = {
  stand: { draw: true },
  ease:  { legs: [-1, 1, 0, 0], lean: -1, wpn: [-1, 2], shd: [0, 1] },
  rest:  {},
  walk0: { legs: [-1, 1, 0, 0] },
  walk1: { legs: [0, 0, 1, 0], up: -1 },
  walk2: { legs: [1, -1, 0, 0] },
  walk3: { legs: [0, 0, 0, 1], up: -1 },
  atk0:  { wpn: [-2, -4], shd: [-1, 0], lean: -1 },
  atk1:  { legs: [-1, 1, 0, 0], wpn: [5, 1], shd: [2, 0], lean: 2 },
  hit:   { legs: [1, 0, 0, 0], lean: -2, up: 1, wpn: [-2, 2], shd: [-1, 1] },
  run0:  { legs: [-2, 2, 0, 0], lean: 1, bare: true },
  run1:  { legs: [1, -1, 1, 1], lean: 1, up: -1, bare: true },
  gal0:  { hooves: [[-2, 0], [-1, 0], [1, 0], [2, 0]] },
  gal1:  { hooves: [[1, 1], [0, 1], [-1, 1], [0, 1]], ride: -1 },
  gal2:  { hooves: [[-1, 0], [-2, 0], [2, 0], [1, 0]] },
  gal3:  { hooves: [[1, 1], [1, 1], [-1, 1], [-1, 1]], ride: -1 },
  flee0: { hooves: [[-2, 0], [-1, 0], [1, 0], [2, 0]], bare: true },
  flee1: { hooves: [[1, 1], [1, 1], [-1, 1], [-1, 1]], ride: -1, bare: true },
  dead0: {},
  dead1: { bare: true },
};
const FRAMES = {
  heavy: ['stand', 'ease', 'walk0', 'walk1', 'walk2', 'walk3', 'atk0', 'atk1', 'hit', 'run0', 'run1'],
  light: ['stand', 'ease', 'walk0', 'walk1', 'walk2', 'walk3', 'atk0', 'atk1', 'hit', 'run0', 'run1'],
  arc:   ['stand', 'rest', 'ease', 'walk0', 'walk1', 'walk2', 'walk3', 'hit', 'run0', 'run1'],
  cav:   ['stand', 'gal0', 'gal1', 'gal2', 'gal3', 'atk0', 'atk1', 'hit', 'flee0', 'flee1'],
  // the triarius (drawTriarius): the heavy's frames, and kneeling in the last line
  triarius: ['stand', 'ease', 'walk0', 'walk1', 'walk2', 'walk3', 'atk0', 'atk1', 'hit', 'run0', 'run1', 'kneel'],
  // the belly-bowman (drawBellyBow): the archer's frames
  bellybow: ['stand', 'rest', 'ease', 'walk0', 'walk1', 'walk2', 'walk3', 'hit', 'run0', 'run1'],
};
const DEATH_FRAMES = ['dead0', 'dead1'];
// Battle V3's missile men (docs/features/battle-v3.md §21i, the user's pick from docs/mockups/battle-v3/archers/
// art.html): the bow's nock, draw, loose and rest; the sling's whirl (the pouch at four places round the head) and throw;
// the javelin's aim, cast and follow-through; the dagger, the bow slung. Each is the archer's body with its weapon left off
// (bare), its arms and weapon painted over it by _missileArms (drawArc), at the same pixel size. And the shield-bearers'
// cover under fire: the shield raised before the face. Rastered only in V3, each kind's own (unit-sprites.js framesV3).
Object.assign(POSES, {
  b_nock: { bare: true, mA: 'b_nock' }, b_draw: { bare: true, mA: 'b_draw' }, b_loose: { bare: true, lean: 1, mA: 'b_loose' }, b_rest: { bare: true, mA: 'b_rest' },
  s_whirl0: { bare: true, legs: [-1, 1, 0, 0], mA: 's_whirl', ph: 0 }, s_whirl1: { bare: true, legs: [-1, 1, 0, 0], mA: 's_whirl', ph: 1 },
  s_whirl2: { bare: true, legs: [-1, 1, 0, 0], mA: 's_whirl', ph: 2 }, s_whirl3: { bare: true, legs: [-1, 1, 0, 0], mA: 's_whirl', ph: 3 },
  s_throw: { bare: true, legs: [-1, 1, 0, 0], lean: 1, mA: 's_throw' }, s_rest: { bare: true, mA: 's_rest' },
  j_aim: { bare: true, legs: [-2, 2, 0, 0], lean: -1, mA: 'j_aim' }, j_cast: { bare: true, legs: [-1, 1, 0, 0], lean: 2, mA: 'j_cast' },
  j_follow: { bare: true, legs: [1, -1, 0, 0], lean: 2, up: 1, mA: 'j_follow' }, j_rest: { bare: true, mA: 'j_rest' },
  d_ready: { bare: true, mA: 'd_ready' }, d_atk0: { bare: true, lean: -1, mA: 'd_atk0' }, d_atk1: { bare: true, legs: [-1, 1, 0, 0], lean: 2, mA: 'd_atk1' },
  cover: { shd: [1, -7], wpn: [-1, 2], lean: -1 },
  // (the specials' own, docs/features/battle-v3-specials.md §13: a javelin man among the foot — an Agrianian — throwing
  // with his shield kept, the javelin man's arms over the light foot's body; a belly-bowman spanning his bow, leaning on it)
  lj_aim: { bare: true, keepShd: true, legs: [-2, 2, 0, 0], lean: -1, mA: 'j_aim' }, lj_cast: { bare: true, keepShd: true, legs: [-1, 1, 0, 0], lean: 2, mA: 'j_cast' },
  lj_follow: { bare: true, keepShd: true, legs: [1, -1, 0, 0], lean: 2, up: 1, mA: 'j_follow' },
  // (a legionary throwing his pilum, docs/features/Implemented/battle-v3-pila.md: his scutum kept, one pilum, no spare)
  pl_aim: { bare: true, keepShd: true, legs: [-2, 2, 0, 0], lean: -1, mA: 'p_aim' }, pl_cast: { bare: true, keepShd: true, legs: [-1, 1, 0, 0], lean: 2, mA: 'p_cast' },
  pl_follow: { bare: true, keepShd: true, legs: [1, -1, 0, 0], lean: 2, up: 1, mA: 'p_follow' },
  span: { lean: 1, up: 1, span: true },
  // (the horse archers, §14: at a gallop with the bow drawn at the enemy ahead, or turned in the saddle loosing back over
  // the rump; standing between volleys, the bow held out undrawn — the game's 'stand' has it drawn)
  hb_rest: {},
  hb_g0: Object.assign({ draw: true }, POSES.gal0), hb_g1: Object.assign({ draw: true }, POSES.gal1),
  hb_g2: Object.assign({ draw: true }, POSES.gal2), hb_g3: Object.assign({ draw: true }, POSES.gal3),
  hb_b0: Object.assign({ draw: true, back: true }, POSES.gal0), hb_b1: Object.assign({ draw: true, back: true }, POSES.gal1),
  hb_b2: Object.assign({ draw: true, back: true }, POSES.gal2), hb_b3: Object.assign({ draw: true, back: true }, POSES.gal3),
});
const FRAMES_V3 = {
  bow: ['b_nock', 'b_draw', 'b_loose', 'b_rest'],
  sling: ['s_whirl0', 's_whirl1', 's_whirl2', 's_whirl3', 's_throw', 's_rest'],
  javelin: ['j_aim', 'j_cast', 'j_follow', 'j_rest'],
  dagger: ['d_ready', 'd_atk0', 'd_atk1'],
  shield: ['cover'],
  footJavelin: ['lj_aim', 'lj_cast', 'lj_follow'],
  footPilum: ['pl_aim', 'pl_cast', 'pl_follow'],
  bolt: ['span'],
  horseBow: ['hb_rest', 'hb_g0', 'hb_g1', 'hb_g2', 'hb_g3', 'hb_b0', 'hb_b1', 'hb_b2', 'hb_b3'],
};
function _poseOf(v){ const P = (v && v.frame && POSES[v.frame]) || POSES.stand; return P.was && !UnitSprites.v2 ? P.was : P; }

// Part roles, from the part name: weapons and shields move with the pose; trousers
// are painted with the legs (before the upper-body offset) so they follow the stride.
const _ROLES = {};
function _partRole(name){
  let r = _ROLES[name];
  if (r === undefined) {
    r = _ROLES[name] = /^shield_/.test(name) ? 'shd'
      : /^(sword|spear|pike|axe|club|javelin|blade|falx|rhomphaia|lance|bow_|sling)/.test(name) ? 'wpn'
      : /^trousers_/.test(name) ? 'legs' : '';
  }
  return r;
}

/**
 * Two 2-px legs from row `top` to `bottom` (inclusive) with `footH`-row feet one
 * column longer toward the front; the back leg starts at x-2, the front at x+1.
 * pose.legs shifts each lower leg (below the knee) and lifts its foot.
 */
// ─── The men grown (unit sprites v2, docs/features/unit-sprites-v2.md: UnitSprites.v2) ───
// A foot soldier taller the way a body is: everything from the shoulders up raised T rows as one, his body B rows longer
// below it (the tunic's hem, the belt at the waist), his legs the rest (T - B) longer down to the ground where they were.
// His feet stay on their row, so his place, his shadow and the battle's anchors are unchanged. The head a fifth of him:
// the heavy foot from about four heads tall to five, the light foot and the archers from three to nearly five.
const GROW = { heavy: { T: 3, B: 1 }, triarius: { T: 3, B: 1 }, light: { T: 6, B: 3 }, arc: { T: 6, B: 3 }, bellybow: { T: 6, B: 3 } };
let _grow = null;   // (the class painter's, while it paints his legs: _legs reads it)
function _growOf(cls){ return window.UnitSprites && UnitSprites.v2 ? GROW[cls] || null : null; }
// A bare-chested man's trousers when grown (no bare legs under a bare chest).
function _trousersOf(p){ return lighten(p.leather || '#5a3818', 0.12); }

const _NO_LEGS = [0, 0, 0, 0];
function _legs(ctx, x, top, bottom, footH, legColor, footColor, pose){
  if(_grow){ top += _grow.B; bottom += _grow.T; }
  if(pose.gait && UnitSprites.v2){ II.spriteGait.legs(ctx, x, top, bottom, footH, legColor, footColor, pose); return; }   // (walking or running, unit-sprites-gait.js)
  const L = pose.legs || _NO_LEGS;
  const knee = top + ((bottom - top) >> 1);
  for(let i=0;i<2;i++){
    const lx = i ? x+1 : x-2, dx = L[i], lift = L[i+2];
    for(let r=top;r<=bottom-lift;r++){
      const o = r <= knee ? 0 : (r === knee + 1 ? Math.trunc(dx / 2) : dx);
      px(ctx,lx+o,r,2,1,legColor);
    }
    if(footH > 0) px(ctx,lx+dx,bottom-footH+1-lift,3,footH,footColor);
    if(_shin){ px(ctx,lx+dx,bottom-footH-2-lift,2,3,_shin.mid); px(ctx,lx+dx+1,bottom-footH-2-lift,1,3,_shin.lit); }
  }
}
const EYE = '#2a1808';
const GOLD = '#e8c040';
// The Arabs' red cord (hair_bound) and the camel's tassels (drawCamel).
const CORD = '#9a2a1a';
// Hair colour: culture base palettes carry `hair`; hand-tuned palettes may not.
function _hair(p){ return p.hair || '#3a2010'; }

// ─── standards (slice 8) ───
// A unit standard in the bearer's cell space: a pole just behind the figure, a
// crossbar and a cloth in the faction colours, a gold finial — an eagle for Rome.
// `command` is the general's larger, gold-trimmed standard. Drawn over the bearer
// at draw time (battle-render.js), so it follows whoever carries it.
function paintStandard(ctx, fac, unitKey, command){
  const p = fac.pal, isCav = unitKey === 'cav';
  const cx = isCav ? 11 : 6, top = isCav ? -13 : -9, foot = isCav ? 10 : 22;
  const w = command ? 7 : 5, h = command ? 8 : 6, bx = cx - (w >> 1), by = top + 2;
  px(ctx,cx,top,1,foot-top,'#6b4a20');
  px(ctx,bx-1,by-1,w+2,1,'#6b4a20');
  px(ctx,bx,by,w,h,p.shield);
  px(ctx,bx,by+h-1,w,1,lighten(p.shield,-0.3));
  if(command){
    px(ctx,bx,by,w,1,GOLD);
    px(ctx,bx,by,1,h,GOLD);
    px(ctx,bx+w-1,by,1,h,GOLD);
  }
  px(ctx,cx-1,by+(h>>1)-1,3,2,p.accent);
  if(fac.id === 'rome'){
    px(ctx,cx-2,top-1,5,1,GOLD);
    px(ctx,cx,top-2,1,1,GOLD);
  } else {
    px(ctx,cx,top-1,1,1,GOLD);
  }
}

// ─── HEAVY INFANTRY ──────────────────────────────────────────────────────────
const HEAVY_PARTS = {
  sword_gladius(ctx,p,x,y){
    px(ctx,x-4,y+1,1,4,'#cccccc');
    px(ctx,x-5,y,3,1,'#8a6020');
  },
  helm_attic(ctx,p,x,y){
    px(ctx,x-3,y-12,7,2,p.helm);
    px(ctx,x-2,y-13,5,1,p.helm);
    px(ctx,x-1,y-14,3,1,p.helm);
    px(ctx,x-3,y-10,1,3,p.helm);
    px(ctx,x+2,y-10,1,2,p.helm);
  },
  shield_round(ctx,p,x,y){
    pxOval(ctx,x+1,y-4,9,9,lighten(p.shield,-0.2));
    pxOval(ctx,x+2,y-3,7,7,p.shield);
    pxOval(ctx,x+4,y-1,3,3,p.accent);
  },
  spear_short(ctx,p,x,y){
    px(ctx,x-4,y-2,1,6,'#cccccc');
  },
  shield_long(ctx,p,x,y){
    px(ctx,x+4,y-6,3,12,p.shield);
    px(ctx,x+5,y-6,1,12,p.accent);
  },
  sword_long(ctx,p,x,y){
    px(ctx,x-4,y-2,1,7,'#cccccc');
    px(ctx,x-5,y-3,3,1,'#8a6020');
  },
  helm_phrygian(ctx,p,x,y){
    px(ctx,x-3,y-12,7,3,p.helm);
    px(ctx,x-4,y-10,9,1,lighten(p.helm,-0.15));
  },
  crest_plume(ctx,p,x,y){
    px(ctx,x+2,y-14,2,3,p.tunic);
  },
  shield_slung(ctx,p,x,y){
    pxOval(ctx,x-7,y-5,6,6,p.shield);
    px(ctx,x-5,y-3,2,2,p.accent);
  },
  pike_sarissa(ctx,p,x,y){
    pxSeg(ctx,x+2,y-4,x+11,y-16,'#8a6020');
    pxSeg(ctx,x+12,y-17,x+13,y-19,'#cccccc');
  },
  armour_scale(ctx,p,x,y){
    px(ctx,x-4,y-4,8,12,p.armor);
    for(let r=0;r<5;r++) for(let c2=0;c2<4;c2++) px(ctx,x-3+c2*2,y-3+r*2,1,1,lighten(p.armor,0.3));
  },
  helm_spangen(ctx,p,x,y){
    px(ctx,x-3,y-12,6,3,p.helm);
    px(ctx,x-2,y-14,4,2,p.helm);
    px(ctx,x-1,y-15,2,1,p.accent);
  },
  shield_round_small(ctx,p,x,y){
    pxOval(ctx,x+2,y-3,7,7,p.shield);
    px(ctx,x+5,y,1,1,p.accent);
  },
  spear_lance(ctx,p,x,y){
    px(ctx,x-4,y-2,1,7,'#8a6020');
    px(ctx,x-4,y-3,1,1,'#cccccc');
  },
  armour_bronze(ctx,p,x,y){
    px(ctx,x-4,y-4,8,5,p.armor);
    px(ctx,x-4,y-3,8,1,lighten(p.armor,0.2));
    for(let i=-3;i<=3;i+=2) px(ctx,x+i,y+1,1,3,'#b87820');
  },
  shield_bronze(ctx,p,x,y){
    pxOval(ctx,x+1,y-4,9,9,'#8a5e10');
    pxOval(ctx,x+2,y-3,7,7,'#c8922a');
    pxOval(ctx,x+2,y-3,4,4,'rgba(255,220,120,0.30)');
    pxOval(ctx,x+4,y-1,3,3,'#f0d060');
  },
  helm_phrygian_high(ctx,p,x,y){
    px(ctx,x-3,y-13,7,3,p.helm);
    px(ctx,x-4,y-11,9,1,lighten(p.helm,-0.15));
  },
  crest_plume_high(ctx,p,x,y){
    px(ctx,x+2,y-15,2,3,p.tunic);
  },
  pike_sarissa_long(ctx,p,x,y){
    pxSeg(ctx,x+2,y-5,x+11,y-17,'#7a5020');
    pxSeg(ctx,x+12,y-18,x+13,y-20,'#d4d4d4');
  },
  helm_cap(ctx,p,x,y){
    px(ctx,x-3,y-11,7,2,p.helm);
    px(ctx,x-2,y-12,1,1,'#3a2010');
  },
  shield_plank(ctx,p,x,y){
    px(ctx,x+4,y-4,3,9,p.shield);
    pxSeg(ctx,x+5,y-2,x+6,y+3,'#3a2818');
  },
  axe(ctx,p,x,y){
    px(ctx,x-4,y-3,1,8,'#6b4a20');
    px(ctx,x-6,y-3,3,2,'#aaaaaa');
  },
  // ── culture kits (slice 4) ──
  mail_rings(ctx,p,x,y){
    for(let r=0;r<3;r++) for(let c2=0;c2<4;c2++) px(ctx,x-4+c2*2+(r&1),y-3+r,1,1,lighten(p.armor,-0.25));
  },
  helm_montefortino(ctx,p,x,y){
    px(ctx,x-3,y-12,7,3,p.helm);
    px(ctx,x-3,y-10,7,1,lighten(p.helm,-0.25));
    px(ctx,x-1,y-13,3,1,p.helm);
    px(ctx,x,y-14,1,1,lighten(p.helm,0.25));
    px(ctx,x-3,y-9,1,2,p.helm);
    px(ctx,x+2,y-9,1,3,p.helm);
  },
  torc(ctx,p,x,y){
    px(ctx,x-2,y-5,5,1,'#e8c040');
  },
  // ── the specials' kit (docs/features/Implemented/unique-units.md) ──
  // the bronze Montefortino of the 270s BC: the bowl lit from the left, the brim, the top knob, the
  // cheek guards — the triarius's plain, the Legionnaires' with plumes_hastati
  helm_montefortino_bronze(ctx,p,x,y){
    const b='#b07a2a', l='#dcac58', d='#7a5018';
    px(ctx,x-3,y-12,7,3,b);
    px(ctx,x-2,y-12,3,1,l); px(ctx,x-3,y-11,1,1,l);
    px(ctx,x-3,y-10,7,1,d);
    px(ctx,x-1,y-13,3,1,b); px(ctx,x,y-14,1,1,l);
    px(ctx,x-3,y-9,1,2,b); px(ctx,x+2,y-9,1,3,b);
  },
  // the oldest men of the legion: a grey beard
  beard_grey(ctx,p,x,y){
    const g='#cfcac0', d='#9e998f';
    px(ctx,x-2,y-7,5,2,g); px(ctx,x-1,y-5,3,1,g);
    px(ctx,x-2,y-6,1,1,d); px(ctx,x+1,y-7,2,1,d);
  },
  // the hasta, the triarius's thrusting spear, held upright at his side
  hasta_upright(ctx,p,x,y){
    px(ctx,x-4,y-14,1,23,'#7a5020');
    px(ctx,x-4,y-16,1,2,'#cccccc');
  },
  shield_oval_spine(ctx,p,x,y){
    pxOval(ctx,x+3,y-7,5,13,p.shield);
    px(ctx,x+5,y-6,1,11,lighten(p.shield,-0.3));
    pxOval(ctx,x+4,y-2,3,3,p.accent);
  },
  tunic_white(ctx,p,x,y){
    px(ctx,x-4,y+1,8,3,'#e0d8c4');
    px(ctx,x-4,y+3,8,1,p.tunic);
    px(ctx,x-4,y+1,8,1,'#5a3010');
  },
  helm_crest_hair(ctx,p,x,y){
    px(ctx,x-2,y-12,5,1,p.helm);
    px(ctx,x-3,y-11,7,2,p.helm);
    px(ctx,x-1,y-14,3,2,p.crestColor);
    px(ctx,x-4,y-13,3,1,p.crestColor);
    px(ctx,x-5,y-12,2,3,p.crestColor);
  },
  sword_falcata(ctx,p,x,y){
    px(ctx,x-4,y,1,2,'#8a6020');
    px(ctx,x-3,y+1,1,1,'#8a6020');
    pxSeg(ctx,x-4,y-1,x-6,y-4,'#cccccc');
    px(ctx,x-5,y-3,1,1,'#cccccc');
    px(ctx,x-6,y-5,2,1,'#cccccc');
  },
  armour_muscle(ctx,p,x,y){
    px(ctx,x-4,y-4,8,5,p.armor);
    px(ctx,x-4,y-4,8,1,lighten(p.armor,0.25));
    px(ctx,x-3,y-2,2,1,lighten(p.armor,-0.25));
    px(ctx,x+1,y-2,2,1,lighten(p.armor,-0.25));
    for(let i=-4;i<=2;i+=2) px(ctx,x+i,y+1,1,2,'#e8e0c8');
  },
  helm_corinthian(ctx,p,x,y){
    px(ctx,x-3,y-12,7,3,p.helm);
    px(ctx,x-3,y-9,5,3,p.helm);
    px(ctx,x-4,y-8,1,2,p.helm);
    px(ctx,x+1,y-9,2,1,EYE);
    px(ctx,x-3,y-12,7,1,lighten(p.helm,0.25));
  },
  crest_hoplite(ctx,p,x,y){
    px(ctx,x-1,y-13,2,1,'#3a2010');
    px(ctx,x-4,y-15,7,2,p.crestColor);
    px(ctx,x-5,y-14,1,3,p.crestColor);
  },
  shield_aspis(ctx,p,x,y){
    pxOval(ctx,x+1,y-6,10,10,'#a87a30');
    pxOval(ctx,x+2,y-5,8,8,p.shield);
    px(ctx,x+5,y-2,2,2,p.accent);
  },
  spear_hoplite(ctx,p,x,y){
    pxSeg(ctx,x-6,y-1,x+12,y-6,'#7a5020');
    pxSeg(ctx,x+13,y-6,x+14,y-7,'#cccccc');
  },
  cloak_fur(ctx,p,x,y){
    px(ctx,x-5,y-5,10,2,'#7a6040');
    for(let i=-5;i<5;i+=2) px(ctx,x+i,y-3,1,1,'#7a6040');
    px(ctx,x-4,y-5,8,1,lighten('#7a6040',0.2));
  },
  hair_suebian(ctx,p,x,y){
    px(ctx,x-2,y-11,5,2,_hair(p));
    px(ctx,x-3,y-10,1,3,_hair(p));
    px(ctx,x-4,y-12,2,2,_hair(p));
  },
  beard(ctx,p,x,y){
    px(ctx,x-2,y-7,5,2,_hair(p));
    px(ctx,x-1,y-5,3,1,_hair(p));
  },
  shield_board(ctx,p,x,y){
    pxOval(ctx,x+2,y-6,7,12,p.shield);
    pxOval(ctx,x+4,y-1,3,3,'#8a8a8a');
  },
  spear_framea(ctx,p,x,y){
    px(ctx,x-4,y-9,1,15,'#6b4a20');
    px(ctx,x-4,y-11,1,2,'#aaaaaa');
  },
  tunic_long(ctx,p,x,y){
    px(ctx,x-4,y-4,8,5,p.tunic);
    px(ctx,x-4,y-1,8,1,'#5a3010');
    px(ctx,x-4,y+3,8,1,lighten(p.tunic,-0.2));
  },
  hair_braided(ctx,p,x,y){
    px(ctx,x-2,y-11,5,2,_hair(p));
    px(ctx,x-3,y-10,1,4,_hair(p));
    px(ctx,x-3,y-6,1,1,'#e8c040');
  },
  shield_hide_round(ctx,p,x,y){
    pxOval(ctx,x+1,y-5,9,9,'#5a3a20');
    pxOval(ctx,x+2,y-4,7,7,p.shield);
    px(ctx,x+5,y-1,1,1,p.accent);
  },
  helm_illyrian(ctx,p,x,y){
    px(ctx,x-3,y-12,7,3,p.helm);
    px(ctx,x-2,y-13,1,1,p.helm);
    px(ctx,x+1,y-13,1,1,p.helm);
    px(ctx,x-1,y-14,2,2,p.crestColor);
    px(ctx,x-3,y-9,2,4,p.helm);
    px(ctx,x+2,y-9,1,2,p.helm);
  },
  sword_sica(ctx,p,x,y){
    px(ctx,x-4,y,1,1,'#8a6020');
    pxSeg(ctx,x-4,y+1,x-5,y+3,'#cccccc');
    pxSeg(ctx,x-5,y+3,x-3,y+5,'#cccccc');
  },
  cap_pileus(ctx,p,x,y){
    px(ctx,x-3,y-11,6,2,p.helm);
    px(ctx,x-2,y-13,4,2,p.helm);
    px(ctx,x,y-14,2,1,p.helm);
    px(ctx,x+2,y-14,1,1,lighten(p.helm,-0.2));
  },
  falx(ctx,p,x,y){
    pxSeg(ctx,x-3,y+1,x+5,y-9,'#6b4a20');
    pxSeg(ctx,x+5,y-10,x+6,y-12,'#cccccc');
    pxSeg(ctx,x+7,y-12,x+9,y-10,'#cccccc');
    px(ctx,x+9,y-9,1,2,'#cccccc');
  },
  robe_long(ctx,p,x,y){
    px(ctx,x-4,y-4,8,11,p.tunic);
    px(ctx,x-4,y,8,1,p.accent);
    px(ctx,x-4,y+6,8,1,lighten(p.tunic,-0.25));
  },
  headcloth(ctx,p,x,y){
    px(ctx,x-3,y-11,7,3,p.helm);
    px(ctx,x-3,y-10,7,1,'#2a1808');
    px(ctx,x-4,y-9,2,5,p.helm);
  },
  armour_discs(ctx,p,x,y){
    px(ctx,x-4,y-4,8,5,lighten(p.tunic,-0.35));
    px(ctx,x-3,y-3,2,2,p.armor);
    px(ctx,x+1,y-3,2,2,p.armor);
    px(ctx,x-1,y-1,2,2,p.armor);
  },
  plumes_feather(ctx,p,x,y){
    px(ctx,x-3,y-16,1,4,'#f0f0e8');
    px(ctx,x+3,y-16,1,4,'#f0f0e8');
    px(ctx,x-4,y-17,1,1,'#f0f0e8');
    px(ctx,x+4,y-17,1,1,'#f0f0e8');
  },
  // the hastati's three upright feathers (Polybius), in the crest's colour, over the Montefortino's knob
  plumes_hastati(ctx,p,x,y){
    const c=p.crestColor||p.cloak;
    px(ctx,x-2,y-16,1,2,c); px(ctx,x,y-17,1,3,c); px(ctx,x+2,y-16,1,2,c);
  },
  // ── great-power kits (slice 5) ──
  shield_silver(ctx,p,x,y){
    pxOval(ctx,x+1,y-6,10,10,'#8a8a90');
    pxOval(ctx,x+2,y-5,8,8,'#d8dce4');
    pxOval(ctx,x+3,y-4,4,4,'#f4f6fa');
    px(ctx,x+5,y-2,2,2,p.accent);
  },
  horns_goat(ctx,p,x,y){
    px(ctx,x-4,y-13,1,2,'#d8ccb0');
    px(ctx,x-5,y-14,1,1,'#d8ccb0');
    px(ctx,x+3,y-13,1,2,'#d8ccb0');
    px(ctx,x+4,y-14,1,1,'#d8ccb0');
  },
  shield_spara(ctx,p,x,y){
    px(ctx,x+4,y-8,4,15,'#b09058');
    for(let r=0;r<7;r++) px(ctx,x+4,y-7+r*2,4,1,'#7a6030');
    px(ctx,x+7,y-8,1,15,p.shield);
  },
  cap_tiara(ctx,p,x,y){
    px(ctx,x-3,y-12,6,3,p.helm);
    px(ctx,x+1,y-13,2,1,p.helm);
    px(ctx,x-3,y-9,1,4,p.helm);
    px(ctx,x-2,y-6,5,1,p.helm);
  },
  tiara_points(ctx,p,x,y){
    px(ctx,x-3,y-12,7,3,p.helm);
    for(let i=-3;i<=3;i+=2) px(ctx,x+i,y-14,1,2,p.helm);
    px(ctx,x-3,y-11,7,1,p.accent);
    px(ctx,x-3,y-9,1,3,p.helm);
  },
  torso_bare(ctx,p,x,y){
    px(ctx,x-4,y-4,8,5,p.skin);
    px(ctx,x-1,y-3,1,2,lighten(p.skin,-0.15));
  },
  hair_limed(ctx,p,x,y){
    px(ctx,x-2,y-11,5,1,'#e8d8a0');
    px(ctx,x-2,y-12,1,1,'#e8d8a0');
    px(ctx,x,y-13,1,2,'#e8d8a0');
    px(ctx,x+2,y-12,1,1,'#e8d8a0');
    px(ctx,x-3,y-10,1,2,'#e8d8a0');
  },
  moustache(ctx,p,x,y){
    px(ctx,x,y-7,3,1,_hair(p));
  },
  // ── the new cultures (docs/features/Implemented/new-cultures.md): steppe, caucasian, arab ──
  // the steppe's pointed felt hood (the Saka tigraxauda, the Scythians on the Kul-Oba vase): a tall cone, its tip
  // falling back, a flap down the nape onto the shoulder, a lappet over the ear
  hood_pointed(ctx,p,x,y){
    const h=p.helm, d=lighten(h,-0.28), l=lighten(h,0.18);
    px(ctx,x-3,y-11,6,2,h);
    px(ctx,x-3,y-13,5,2,h);
    px(ctx,x-3,y-15,3,2,h);
    px(ctx,x-3,y-16,1,1,h);
    px(ctx,x-1,y-14,1,2,l); px(ctx,x,y-11,2,1,l);
    px(ctx,x-3,y-9,1,5,h); px(ctx,x-4,y-6,1,2,d);
    px(ctx,x-1,y-9,1,4,d);
  },
  // the Caucasus' helmet of a wild beast's hide (Strabo on the Albani): a rounded cap, its fur mottled, the hide's
  // rough edge over the brow, down over the nape, the beast's tail hanging behind
  helm_hide(ctx,p,x,y){
    const h=p.helm, d=lighten(h,-0.32), l=lighten(h,0.22);
    px(ctx,x-2,y-12,4,1,h);
    px(ctx,x-3,y-11,6,1,h);
    px(ctx,x-3,y-10,7,1,d);
    px(ctx,x-3,y-9,1,4,h);
    px(ctx,x-1,y-12,1,1,l); px(ctx,x-2,y-11,1,1,l); px(ctx,x+1,y-11,1,1,l);
    px(ctx,x-4,y-10,1,5,d); px(ctx,x-4,y-5,1,1,l);
  },
  // the Arabs' long hair, bound round the head with a red cord (the Arabs of the Assyrian reliefs; Herodotus'
  // Arabs in Xerxes' host), falling down the back to the shoulders
  hair_bound(ctx,p,x,y){
    const hr=_hair(p);
    px(ctx,x-2,y-11,5,1,hr);
    px(ctx,x-3,y-10,2,1,hr);
    px(ctx,x-3,y-9,2,5,hr);
    px(ctx,x-4,y-7,1,4,hr);
    px(ctx,x-2,y-10,5,1,CORD);
  },
  // the sagaris: a long thin haft, a narrow blade behind, a spike before
  axe_sagaris(ctx,p,x,y){
    px(ctx,x-4,y-6,1,11,'#5a3a18');
    px(ctx,x-6,y-6,2,1,'#b8b8b8');
    px(ctx,x-7,y-7,1,3,'#dcdcdc');
    px(ctx,x-3,y-6,2,1,'#8a8a8a');
  },
  // the Caucasus' great oblong shield (Strabo): rounded ends, a spine, a boss; to the knee
  shield_oblong(ctx,p,x,y){
    const s=p.shield;
    px(ctx,x+3,y-6,5,14,s);
    px(ctx,x+4,y-7,3,1,s); px(ctx,x+4,y+8,3,1,s);
    px(ctx,x+3,y-6,1,14,lighten(s,0.2));
    px(ctx,x+7,y-6,1,14,lighten(s,-0.3));
    px(ctx,x+5,y-6,1,14,lighten(s,-0.3));
    px(ctx,x+4,y,3,2,p.accent);
  },
  // Egypt's own (docs/features/egyptian-culture.md): the black wig and the broad collar, three rows higher than the light body's
  wig(ctx,p,x,y){ LIGHT_PARTS.wig(ctx,p,x,y-3); },
  collar(ctx,p,x,y){ LIGHT_PARTS.collar(ctx,p,x,y-3); },
  // …and the shield down to the feet (Xenophon, Anabasis 1.8.9): cowhide, round at the top, bound in the people's colour
  shield_full(ctx,p,x,y,pose){
    const h='#8a5a30';
    // (a grown man's feet stand lower; its foot stays on the ground as he crouches or falls back)
    const g=(UnitSprites.v2 ? GROW.heavy.T-1 : 0)-(pose ? Math.max(0,pose.up||0)+Math.max(0,pose.shd ? pose.shd[1] : 0) : 0);
    px(ctx,x+3,y-7,4,1,p.accent); px(ctx,x+2,y-6,6,17+g,p.accent);
    px(ctx,x+3,y-6,4,16+g,h); px(ctx,x+6,y-6,1,16+g,lighten(h,-0.28));
    px(ctx,x+3,y-4,2,3,'#d8c094'); px(ctx,x+5,y+2,2,2,'#d8c094'); if(g > -2) px(ctx,x+3,y+6,2,2,'#d8c094');
  },
};

// Tier dressing: T2 adds a cloak over the back shoulder (under the kit's parts, so
// weapons stay in front of it); T3 lengthens it and gilds clasp and belt (over them).
function _cloakHeavy(ctx, p, x, y, tier){
  if(tier < 2) return;
  const len = tier > 2 ? 11 : 9;
  px(ctx,x-5,y-5,3,1,p.cloak);
  px(ctx,x-6,y-4,2,len,p.cloak);
  px(ctx,x-6,y-4,1,len,lighten(p.cloak,-0.25));
}
function _gildHeavy(ctx, p, x, y, tier){
  if(tier < 3 || UnitSprites.v2) return;   // (v2: under his shield, unit-sprites-tiers.js)
  px(ctx,x-4,y-5,2,1,GOLD);
  px(ctx,x-4,y+1,8,1,GOLD);
  px(ctx,x-6,y+6,2,1,GOLD);
}

// (v.left: his picture is to be mirrored, going left — he is painted left-handed, so that he holds his weapon in his right
// hand: his weapon arm beyond him, his shield on the near arm, its face to you — unit-sprites-views-quarter.js LEFT)
function _nearShield(ctx, cls, list, p, x, y, pose){
  const V=window.II && II.spriteViews;
  if(!V || (pose.bare && !pose.keepShd)) return;
  const f=Object.assign({}, V.pose('stand','front',cls), { shd: pose.shd || [0,0] });
  list.forEach(n => { const q=/^shield_/.test(n) && V.part(cls,n); if(q && q.front) q.front(ctx,p,x-3,y,f); });
}
function drawHeavy(ctx, fac, x, y, v){
  // (a melee kit's frames: the body's pose, his weapon left off and painted in his hand — _meleeFrame)
  const mf=_meleeFrame(fac,'heavy',v), p=fac.pal, pose=mf ? mf.pose : _poseOf(v);
  let list=_partsFor(fac,'heavy',v);
  if(UnitSprites.v2 && window.II && II.spriteTouches && II.spriteTouches.worn(fac.id,'heavy',_tierOf(v)).over.includes('crest_fan')) list=list.filter(n=>n!=='plumes_hastati');   // (an elite's crest in the plumes' place)
  const G=_growOf('heavy');
  if(G){ ctx.translate(0,-G.T); _grow=G; }
  _shin=_sideGreaves(fac,'heavy',v);
  _legs(ctx,x,y+3,y+9,2,p.legs||p.leather,lighten(p.leather,-0.3),pose);
  _shin=null;
  _paintParts(ctx,HEAVY_PARTS,list,p,x,y,pose,'legs');
  _grow=null;
  // everything above the legs moves with the pose's up / lean
  const ux=pose.lean||0, uy=pose.up||0;
  ctx.translate(ux,uy);
  const near=!!(v && v.left);
  if(near && mf && mf.arms) _meleeArms(ctx,p,mf,'heavy',x+1,y);
  if(G) px(ctx,x-4,y+4,8,G.B+1,p.tunic);   // (grown: the tunic's longer hem, a row over the legs' top)
  px(ctx,x-4,y+1,8,3,p.tunic);
  px(ctx,x-4,y-4,8,5,p.armor);
  px(ctx,x-4,y-3,8,1,lighten(p.armor,0.15));
  px(ctx,x-4,y+1,8,1,'#5a3010');
  px(ctx,x-1,y-5,3,1,p.skin);
  px(ctx,x-2,y-10,5,5,p.skin);
  px(ctx,x+1,y-8,1,1,EYE);
  _touches('cloth',fac,'heavy',ctx,x,y,v,list); _touches('face',fac,'heavy',ctx,x,y,v,list);
  if(!_hasPelt(fac,'heavy',v)) _cloakHeavy(ctx,p,x,y,_tierOf(v));
  _paintParts(ctx,HEAVY_PARTS,near ? list.filter(n=>!/^shield_/.test(n)) : list,p,x,y,pose,undefined,mf ? mf.skip : undefined,()=>_touches('chest',fac,'heavy',ctx,x,y,v,list));
  _touches('over',fac,'heavy',ctx,x,y,v,list);
  _gildHeavy(ctx,p,x,y,_tierOf(v));
  if(near) _nearShield(ctx,'heavy',list,p,x,y,pose);
  else if(mf && mf.arms) _meleeArms(ctx,p,mf,'heavy',x,y);
  ctx.translate(-ux,-uy);
  if(G) ctx.translate(0,G.T);
}

// The triarius (Rome's special): the heavy in his kit (UNIT_LOOKS.uu_triarius), and in the `kneel`
// frame waiting in the last line — the back knee on the ground, its shin along it; the front thigh
// forward, its foot flat; the body three rows lower; the hasta planted upright beside him.
function drawTriarius(ctx, fac, x, y, v){
  if(!v || (v.frame !== 'kneel' && v.frame !== 'tr_kneel')){ drawHeavy(ctx,fac,x,y,Object.assign({},v,{look:'uu_triarius'})); return; }
  const p=fac.pal, tier=_tierOf(v), leg=p.leather, dk=lighten(p.leather,-0.2), foot=lighten(p.leather,-0.35), u=v.frame === 'tr_kneel' ? 4 : 3;   // (tr_kneel: a breath let out)
  px(ctx,x-3,y+6,3,2,leg);                     // the back thigh
  px(ctx,x-4,y+8,3,2,leg);                     // the knee on the ground
  px(ctx,x-9,y+8,5,2,dk);                      // the shin along the ground
  px(ctx,x-9,y+8,5,1,leg);
  px(ctx,x-11,y+7,2,3,foot);                   // the foot on its toes
  px(ctx,x+1,y+6,5,2,leg);                     // the front thigh, forward
  px(ctx,x+4,y+8,2,2,leg);                     // the shin down
  px(ctx,x+4,y+9,3,1,foot);
  ctx.translate(0,u);
  px(ctx,x-4,y+1,8,3,p.tunic);
  px(ctx,x-4,y-4,8,5,p.armor);
  px(ctx,x-4,y-3,8,1,lighten(p.armor,0.15));
  px(ctx,x-4,y+1,8,1,'#5a3010');
  px(ctx,x-1,y-5,3,1,p.skin);
  px(ctx,x-2,y-10,5,5,p.skin);
  px(ctx,x+1,y-8,1,1,EYE);
  if(tier>=2){ px(ctx,x-5,y-5,3,1,p.cloak); px(ctx,x-6,y-4,2,8,p.cloak); px(ctx,x-6,y-4,1,8,lighten(p.cloak,-0.25)); }
  _paintParts(ctx,HEAVY_PARTS,UNIT_LOOKS.uu_triarius.parts.filter(n=>n!=='hasta_upright'),p,x,y,POSES.stand);
  if(tier>=3){ px(ctx,x-4,y-5,2,1,GOLD); px(ctx,x-4,y+1,8,1,GOLD); }
  ctx.translate(0,-u);
  px(ctx,x-4,y-12,1,21,'#7a5020');             // the hasta, its butt on the ground
  px(ctx,x-4,y-14,1,2,'#cccccc');
}

// ─── LIGHT INFANTRY ──────────────────────────────────────────────────────────
const LIGHT_PARTS = {
  cap_leather(ctx,p,x,y){
    px(ctx,x-2,y-9,5,2,'#7a5018');
    px(ctx,x-3,y-8,1,2,'#7a5018');
    px(ctx,x+3,y-8,1,2,'#7a5018');
  },
  shield_parma(ctx,p,x,y){
    pxOval(ctx,x+2,y-2,5,5,p.shield);
  },
  javelins_pair(ctx,p,x,y){
    px(ctx,x-4,y-7,1,9,'#8a6020');
    px(ctx,x-4,y-8,1,1,'#cccccc');
  },
  // (the pair's other one, across his back)
  slung_javelin(ctx,p,x,y){ _slungJavelin(ctx,p,x,y-2,90); },
  // the Agrianian's Thracian fox-skin cap (alopekis): a tall crown tipped forward, the flap down
  // the cheek, the brush hanging behind with its white tip
  cap_fox(ctx,p,x,y){
    const f='#b06a2a', d='#7a4218', l=lighten(f,0.22);
    px(ctx,x-2,y-9,5,2,f); px(ctx,x-1,y-11,4,2,f); px(ctx,x+1,y-12,3,1,f); px(ctx,x+3,y-12,1,1,d);
    px(ctx,x-1,y-11,3,1,l); px(ctx,x-2,y-9,2,1,l);
    px(ctx,x-3,y-8,1,4,d); px(ctx,x+2,y-7,1,2,d);
    px(ctx,x-4,y-8,1,5,f); px(ctx,x-5,y-4,1,2,f); px(ctx,x-5,y-2,1,1,'#ece2d0');
  },
  // the zeira, the Thracian riding cloak, long and banded, behind the shoulders
  cloak_zeira(ctx,p,x,y){
    const w='#c8b088', b=p.tunic;
    px(ctx,x-5,y-3,2,9,w); px(ctx,x-4,y-4,3,1,w);
    for(let r=0;r<9;r+=3) px(ctx,x-5,y-2+r,2,1,b);
    px(ctx,x-5,y-3,1,9,lighten(w,-0.2));
  },
  headband(ctx,p,x,y){
    px(ctx,x-2,y-8,5,1,'#3a2010');
  },
  shield_buckler(ctx,p,x,y){
    pxOval(ctx,x+3,y,4,4,p.armor);
  },
  blade_curved(ctx,p,x,y){
    pxSeg(ctx,x-4,y,x-6,y-3,'#cccccc');
    pxSeg(ctx,x-6,y-3,x-4,y-6,'#cccccc');
  },
  torso_bare(ctx,p,x,y){
    px(ctx,x-3,y-2,6,5,p.skin);
  },
  woad(ctx,p,x,y){
    for(const sp of [[-2,0],[1,1],[-1,2],[2,3]]) px(ctx,x+sp[0],y+sp[1],1,1,'#3a6080');
  },
  hair_limed(ctx,p,x,y){
    px(ctx,x-2,y-9,5,2,'#cc6622');
    px(ctx,x-2,y-10,1,1,'#cc6622');
    px(ctx,x,y-10,1,1,'#cc6622');
    px(ctx,x+2,y-10,1,1,'#cc6622');
  },
  shield_narrow(ctx,p,x,y){
    px(ctx,x+4,y-3,3,8,p.shield);
  },
  spear_light(ctx,p,x,y){
    px(ctx,x-4,y-8,1,11,'#5a3a18');
    px(ctx,x-4,y-9,1,1,'#cccccc');
  },
  wig(ctx,p,x,y){
    px(ctx,x-2,y-8,5,2,'#1a0e04');
    px(ctx,x-3,y-7,2,4,'#1a0e04');
    px(ctx,x+2,y-7,1,2,'#1a0e04');
  },
  collar(ctx,p,x,y){
    px(ctx,x-2,y-3,5,1,p.helm);
    px(ctx,x-1,y-2,3,1,p.accent);
  },
  blade_bronze(ctx,p,x,y){
    pxSeg(ctx,x-4,y-3,x-5,y+1,p.helm);
  },
  shield_hide(ctx,p,x,y){
    px(ctx,x+4,y-2,3,7,'#7a5018');
  },
  hat_petasos(ctx,p,x,y){
    px(ctx,x-4,y-8,9,1,p.leather);
    px(ctx,x-2,y-10,5,2,p.leather);
  },
  shield_pelta(ctx,p,x,y){
    pxOval(ctx,x+1,y-2,7,7,p.shield);
    pxOval(ctx,x+3,y-3,3,3,lighten(p.shield,-0.5));
  },
  javelin(ctx,p,x,y){
    px(ctx,x-4,y-4,1,6,'#7a5020');
    px(ctx,x-4,y-5,1,1,'#cccccc');
  },
  helm_conical(ctx,p,x,y){
    px(ctx,x-2,y-8,5,2,p.helm);
    px(ctx,x-1,y-10,3,2,p.helm);
    px(ctx,x,y-11,1,1,p.helm);
  },
  armour_mail(ctx,p,x,y){
    px(ctx,x-3,y-2,6,5,'#4a3828');
    px(ctx,x-3,y-2,6,3,'#5a5a5a');
    px(ctx,x-3,y-1,6,1,'#3a3a3a');
    px(ctx,x-2,y-1,1,1,'#8a8a8a');
    px(ctx,x,y-1,1,1,'#8a8a8a');
    px(ctx,x+2,y-1,1,1,'#8a8a8a');
  },
  face_bearded(ctx,p,x,y){
    px(ctx,x-2,y-7,5,4,'#b08060');
    px(ctx,x-2,y-4,5,2,'#2a1808');
    px(ctx,x+1,y-6,1,1,EYE);
  },
  helm_iron(ctx,p,x,y){
    px(ctx,x-2,y-8,5,2,'#4a4a4a');
    px(ctx,x-3,y-7,1,1,'#4a4a4a');
    px(ctx,x+3,y-7,1,1,'#4a4a4a');
  },
  shield_buckler_wood(ctx,p,x,y){
    pxOval(ctx,x+3,y,4,4,'#7a5828');
  },
  javelin_iron(ctx,p,x,y){
    px(ctx,x-5,y-1,1,4,'#5a3818');
    px(ctx,x-6,y-2,2,2,'#8a8a8a');
    px(ctx,x-6,y-1,1,1,'#cccccc');
  },
  cloak_hooded(ctx,p,x,y){
    if (UnitSprites.v2) {                                  // (the hood its own shape, the cloak's folds)
      const d = lighten(p.cloak, -0.28), l = lighten(p.cloak, 0.16);
      px(ctx,x-3,y-9,5,1,l); px(ctx,x-4,y-8,6,5,p.cloak); px(ctx,x-1,y-7,3,4,d);
      px(ctx,x-4,y-3,7,1,l); px(ctx,x-4,y-2,6,6,p.cloak); px(ctx,x-2,y-1,1,5,d); px(ctx,x+1,y-2,1,6,d);
      return;
    }
    px(ctx,x-3,y-9,7,1,p.cloak);
    px(ctx,x-4,y-8,9,12,p.cloak);
  },
  face_hooded(ctx,p,x,y){
    px(ctx,x-1,y-6,3,2,'#9a7858');
    px(ctx,x+1,y-6,1,1,EYE);
  },
  club(ctx,p,x,y){
    px(ctx,x-5,y-2,1,6,'#5a3818');
    px(ctx,x-6,y+2,3,2,'#3a2010');
  },
  // ── culture kits (slice 4) ──
  trousers_check(ctx,p,x,y,pose){
    _legs(ctx,x,y+2,y+6,0,p.cloak,null,pose);
    for(const sp of [[-2,3],[-1,4],[1,4],[2,3]]) px(ctx,x+sp[0],y+sp[1],1,1,p.accent);
  },
  hair_long(ctx,p,x,y){
    px(ctx,x-2,y-8,5,2,_hair(p));
    px(ctx,x-3,y-7,2,5,_hair(p));
  },
  moustache(ctx,p,x,y){
    px(ctx,x,y-4,3,1,_hair(p));
  },
  tunic_white(ctx,p,x,y){
    px(ctx,x-3,y-2,6,5,'#e0d8c4');
    px(ctx,x-3,y+2,6,1,p.tunic);
    px(ctx,x-3,y+1,6,1,'#5a3010');
  },
  cap_sinew(ctx,p,x,y){
    px(ctx,x-2,y-8,5,2,p.helm);
    px(ctx,x-1,y-9,3,1,p.helm);
    px(ctx,x-2,y-7,5,1,lighten(p.helm,-0.25));
    px(ctx,x,y-10,1,1,p.crestColor);
  },
  shield_caetra(ctx,p,x,y){
    pxOval(ctx,x+1,y-3,7,7,lighten(p.shield,-0.35));
    pxOval(ctx,x+2,y-2,5,5,p.shield);
    px(ctx,x+4,y,1,1,'#cccccc');
  },
  sword_falcata(ctx,p,x,y){
    px(ctx,x-4,y-1,1,2,'#8a6020');
    pxSeg(ctx,x-4,y-2,x-5,y-4,'#cccccc');
    px(ctx,x-4,y-5,2,1,'#cccccc');
  },
  cap_pilos(ctx,p,x,y){
    px(ctx,x-2,y-8,5,1,p.helm);
    px(ctx,x-1,y-9,3,1,p.helm);
    px(ctx,x,y-10,1,1,p.helm);
  },
  trousers_plain(ctx,p,x,y,pose){
    _legs(ctx,x,y+2,y+6,0,p.leather,null,pose);
  },
  hair_knot(ctx,p,x,y){
    px(ctx,x-2,y-8,5,2,_hair(p));
    px(ctx,x-3,y-7,1,2,_hair(p));
    px(ctx,x-4,y-9,2,2,_hair(p));
  },
  shield_board(ctx,p,x,y){
    pxOval(ctx,x+2,y-4,5,8,p.shield);
    px(ctx,x+3,y-1,2,2,'#8a8a8a');
  },
  hair_braided(ctx,p,x,y){
    px(ctx,x-2,y-8,5,2,_hair(p));
    px(ctx,x-3,y-7,1,4,_hair(p));
    px(ctx,x-3,y-3,1,1,'#e8c040');
  },
  shield_hide_round(ctx,p,x,y){
    pxOval(ctx,x+1,y-3,6,6,'#5a3a20');
    pxOval(ctx,x+2,y-2,4,4,p.shield);
  },
  cap_illyrian(ctx,p,x,y){
    px(ctx,x-2,y-9,4,1,p.helm);
    px(ctx,x-3,y-8,6,2,p.helm);
  },
  cap_pileus(ctx,p,x,y){
    px(ctx,x-2,y-8,5,2,p.helm);
    px(ctx,x-1,y-10,3,2,p.helm);
    px(ctx,x+1,y-11,2,1,p.helm);
  },
  beard(ctx,p,x,y){
    px(ctx,x-2,y-4,5,2,_hair(p));
  },
  headcloth(ctx,p,x,y){
    px(ctx,x-3,y-8,6,2,p.helm);
    px(ctx,x-3,y-7,6,1,'#2a1808');
    px(ctx,x-3,y-6,2,4,p.helm);
  },
  // ── great-power kits (slice 5) ──
  rhomphaia(ctx,p,x,y){
    px(ctx,x-4,y-3,1,6,'#6b4a20');
    pxSeg(ctx,x-4,y-4,x-5,y-10,'#cccccc');
    px(ctx,x-4,y-11,1,1,'#cccccc');
  },
  cap_tiara(ctx,p,x,y){
    px(ctx,x-2,y-9,5,2,p.helm);
    px(ctx,x+1,y-10,2,1,p.helm);
    px(ctx,x-3,y-8,1,4,p.helm);
    px(ctx,x-2,y-3,5,1,p.helm);
  },
  // ── the new cultures: the heavy's heads, three rows lower on the light body ──
  hood_pointed(ctx,p,x,y){ HEAVY_PARTS.hood_pointed(ctx,p,x,y+3); },
  helm_hide(ctx,p,x,y){ HEAVY_PARTS.helm_hide(ctx,p,x,y+3); },
  hair_bound(ctx,p,x,y){ HEAVY_PARTS.hair_bound(ctx,p,x,y+3); },
};

// Tier dressing for the light-bodied classes (light infantry, archers): same rules as
// _cloakHeavy / _gildHeavy on the narrower body. `beltY` is the class's belt row.
function _cloakLight(ctx, p, x, y, tier){
  if(tier < 2) return;
  const len = tier > 2 ? 7 : 5;
  px(ctx,x-4,y-3,3,1,p.cloak);
  px(ctx,x-5,y-2,2,len,p.cloak);
  px(ctx,x-5,y-2,1,len,lighten(p.cloak,-0.25));
}
function _gildLight(ctx, p, x, y, tier, beltY){
  if(tier < 3 || UnitSprites.v2) return;
  px(ctx,x-3,y-3,2,1,GOLD);
  px(ctx,x-3,beltY,6,1,GOLD);
  px(ctx,x-5,y+4,2,1,GOLD);
}

function drawLight(ctx, fac, x, y, v){
  const mf=_meleeFrame(fac,'light',v), p=fac.pal, pose=mf ? mf.pose : _poseOf(v), list=_partsFor(fac,'light',v);
  const G=_growOf('light'), bare=!!G && list.includes('torso_bare'), gb=G ? G.B : 0;
  if(G){ ctx.translate(0,-G.T); _grow=G; }
  // (grown: boots, and trousers under a bare chest)
  _shin=_sideGreaves(fac,'light',v);
  _legs(ctx,x,y+2,y+7,G ? 2 : 1,bare ? _trousersOf(p) : p.skin,lighten(p.leather,-0.3),pose);
  _shin=null;
  _paintParts(ctx,LIGHT_PARTS,list,p,x,y,pose,'legs');
  _grow=null;
  const ux=pose.lean||0, uy=pose.up||0;
  ctx.translate(ux,uy);
  const near=!!(v && v.left);
  if(near && mf && mf.arms) _meleeArms(ctx,p,mf,'light',x+1,y);
  if(near && pose.mA) _missileArms(ctx,p,_kitFor(fac),x+1,y,pose);
  if(G) px(ctx,x-3,y+3,6,G.B+1,bare ? _trousersOf(p) : p.tunic);   // (grown: the body's longer part, a row over the legs' top)
  px(ctx,x-3,y-2,6,5,p.tunic);
  px(ctx,x-3,y-2,6,1,lighten(p.tunic,0.18));
  px(ctx,x-3,y+1+gb,6,1,'#5a3010');   // (the belt: at the waist, lower when grown)
  px(ctx,x-2,y-7,5,5,p.skin);
  px(ctx,x+1,y-5,1,1,EYE);
  _touches('cloth',fac,'light',ctx,x,y,v,list); _touches('face',fac,'light',ctx,x,y,v,list);
  if(!G || (_tierOf(v) > 2 && !_hasPelt(fac,'light',v))) _cloakLight(ctx,p,x,y,_tierOf(v));
  _paintParts(ctx,LIGHT_PARTS,near ? list.filter(n=>!/^shield_/.test(n)) : list,p,x,y,pose,undefined,mf ? mf.skip : undefined,()=>_touches('chest',fac,'light',ctx,x,y,v,list));
  _touches('over',fac,'light',ctx,x,y,v,list);
  _gildLight(ctx,p,x,y,_tierOf(v),y+1+gb);
  if(near) _nearShield(ctx,'light',list,p,x,y,pose);
  else if(mf && mf.arms) _meleeArms(ctx,p,mf,'light',x,y);
  if(!near && pose.mA) _missileArms(ctx,p,_kitFor(fac),x,y,pose);   // (a javelin man among the foot throwing, his shield kept)
  ctx.translate(-ux,-uy);
  if(G) ctx.translate(0,G.T);
}

// ─── ARCHERS ───────────────────────────────────────────────────────────────
const ARC_PARTS = {
  helm_band(ctx,p,x,y){
    px(ctx,x-2,y-9,5,1,p.helm);
    px(ctx,x-2,y-8,5,1,lighten(p.helm,-0.2));
  },
  headband(ctx,p,x,y){
    px(ctx,x-2,y-8,5,1,'#3a2010');
  },
  hood(ctx,p,x,y){
    px(ctx,x-3,y-9,7,5,p.cloak);
  },
  face_open(ctx,p,x,y){
    px(ctx,x-1,y-7,3,2,'#9a7858');
    px(ctx,x+1,y-7,1,1,EYE);
  },
  face_shadowed(ctx,p,x,y){
    px(ctx,x,y-7,2,2,'#9a7858');
  },
  wig_short(ctx,p,x,y){
    px(ctx,x-2,y-7,5,4,'#7a4818');
    px(ctx,x-2,y-8,5,1,'#3a2010');
    px(ctx,x+1,y-5,1,1,EYE);
  },
  cap_leather(ctx,p,x,y){
    px(ctx,x-2,y-9,5,2,p.leather);
    px(ctx,x-2,y-7,5,1,lighten(p.leather,-0.3));
  },
  helm_conical(ctx,p,x,y){
    px(ctx,x-2,y-9,5,2,p.helm);
    px(ctx,x-1,y-11,3,2,p.helm);
    px(ctx,x,y-12,1,1,p.accent);
  },
  scale_glints(ctx,p,x,y){
    for(let i=0;i<3;i++) px(ctx,x-2+i*2,y-1,1,1,lighten(p.armor,0.3));
  },
  armour_linen(ctx,p,x,y){
    px(ctx,x-3,y-2,6,5,'#c8b888');
    px(ctx,x-3,y-2,6,1,p.tunic);
    px(ctx,x-3,y+2,6,1,p.tunic);
  },
  cap_phrygian(ctx,p,x,y){
    px(ctx,x-2,y-9,5,2,p.tunic);
    px(ctx,x-1,y-10,3,1,p.tunic);
    px(ctx,x-2,y-11,1,1,p.tunic);
  },
  // a slinger (UNIT_LOOKS.slinger, in place of the bow): the off hand out at the target, the sling hand raised behind
  // the head, its cords to the pouch — hanging behind him at rest, whirled over his head as he looses; the stone bag
  sling(ctx,p,x,y,pose){
    const cord='#d8c8a0', pouch='#4a3a2a', whirl=pose && pose.draw;
    px(ctx,x+3,y-1,3,1,p.skin);
    px(ctx,x-4,y-9,1,8,p.skin);
    px(ctx,x-4,y-10,1,1,lighten(p.skin,-0.2));
    if(whirl){ pxSeg(ctx,x-4,y-11,x-1,y-13,cord); px(ctx,x-1,y-15,2,2,pouch); }
    else { pxSeg(ctx,x-5,y-10,x-6,y-8,cord); px(ctx,x-7,y-8,2,2,pouch); }
    px(ctx,x-5,y,2,2,p.leather);
  },
  // a javelinman (UNIT_LOOKS.javelineer, in place of the bow; his other javelin across his back): the throwing arm raised
  // behind the head, its javelin levelled over the shoulder as he casts, held upright before him at rest
  javelin_throw(ctx,p,x,y,pose){
    const shaft='#7a5020', tip='#cccccc', cast=pose && pose.draw;
    if(cast){ px(ctx,x+3,y-1,2,1,p.skin); px(ctx,x-4,y-8,1,7,p.skin); pxSeg(ctx,x-8,y-7,x+2,y-11,shaft); px(ctx,x+3,y-12,1,1,tip); }
    else { pxSeg(ctx,x,y-2,x+4,y,p.skin); px(ctx,x+5,y-10,1,14,shaft); px(ctx,x+5,y-12,1,2,tip); px(ctx,x+5,y,1,1,lighten(p.skin,-0.2)); }
  },
  // culture kits (slice 4): archer heads sit on the light-infantry rows
  slung_javelin: LIGHT_PARTS.slung_javelin,
  hair_long: LIGHT_PARTS.hair_long,
  tunic_white: LIGHT_PARTS.tunic_white,
  cap_sinew: LIGHT_PARTS.cap_sinew,
  cap_pilos: LIGHT_PARTS.cap_pilos,
  hair_knot: LIGHT_PARTS.hair_knot,
  hair_braided: LIGHT_PARTS.hair_braided,
  cap_illyrian: LIGHT_PARTS.cap_illyrian,
  cap_pileus: LIGHT_PARTS.cap_pileus,
  headcloth: LIGHT_PARTS.headcloth,
  cap_tiara: LIGHT_PARTS.cap_tiara,
  hood_pointed: LIGHT_PARTS.hood_pointed,
  helm_hide: LIGHT_PARTS.helm_hide,
  hair_bound: LIGHT_PARTS.hair_bound,
  // the steppe's gorytos: bow and arrows in one case at the left hip, a gold plaque on it
  gorytos(ctx,p,x,y){
    const c=lighten(p.leather,0.1);
    px(ctx,x-6,y-1,3,5,c); px(ctx,x-6,y-1,3,1,lighten(c,0.2));
    px(ctx,x-5,y+1,1,2,'#d8b040');
    px(ctx,x-7,y-2,1,2,'#5a3818');
  },
};

function drawArc(ctx, fac, x, y, v){
  const p=fac.pal;
  const kit=_kitFor(fac), pose=_poseOf(v), list=_partsFor(fac,'arc',v);
  const G=_growOf('arc'), sy=G ? y+3+G.B : y+2;   // (the sash: at the hem, lower when grown)
  if(G){ ctx.translate(0,-G.T); _grow=G; }
  _legs(ctx,x,y+3,y+8,G ? 2 : 1,p.skin,lighten(p.leather,-0.3),pose);
  _paintParts(ctx,ARC_PARTS,list,p,x,y,pose,'legs');
  _grow=null;
  const ux=pose.lean||0, uy=pose.up||0;
  ctx.translate(ux,uy);
  if(G) px(ctx,x-3,y+3,6,G.B+1,p.tunic);
  px(ctx,x-3,y-2,6,5,p.tunic);
  px(ctx,x-3,y-2,6,1,lighten(p.tunic,0.18));
  px(ctx,x-3,sy,6,1,p.accent);
  px(ctx,x-2,y-7,5,5,p.skin);
  px(ctx,x+1,y-5,1,1,EYE);
  _touches('cloth',fac,'arc',ctx,x,y,v,list); _touches('face',fac,'arc',ctx,x,y,v,list);
  if(!G || (_tierOf(v) > 2 && !_hasPelt(fac,'arc',v))) _cloakLight(ctx,p,x,y,_tierOf(v));
  _paintParts(ctx,ARC_PARTS,list,p,x,y,pose,undefined,undefined,()=>_touches('chest',fac,'arc',ctx,x,y,v,list));
  _touches('over',fac,'arc',ctx,x,y,v,list);
  _gildLight(ctx,p,x,y,_tierOf(v),sy);

  if(!pose.bare && !list.includes('sling') && !list.includes('javelin_throw')){
    pxArc(ctx,x+4,y-2,5,-Math.PI*0.55,Math.PI*0.55,kit.bow);
    if(pose.draw){
      // full draw: string back to the nock, arrow on the string
      pxSeg(ctx,x+3,y-7,x+1,y-2,'#ddc090');
      pxSeg(ctx,x+1,y-2,x+3,y+3,'#ddc090');
      px(ctx,x+1,y-2,9,1,'#cccccc');
      px(ctx,x+10,y-2,1,1,'#cccccc');
      px(ctx,x+9,y-3,1,1,'#cccccc');
      px(ctx,x+9,y-1,1,1,'#cccccc');
    } else {
      pxSeg(ctx,x+3,y-7,x+3,y+3,'#ddc090');
    }
    px(ctx,x-4,y-3,1,4,p.leather);
    px(ctx,x-4,y-4,2,1,'#cccccc');
  }
  if(pose.mA) _missileArms(ctx,p,kit,x,y,pose);
  ctx.translate(-ux,-uy);
  if(G) ctx.translate(0,G.T);
}

// Battle V3's missile men's arms and weapons (POSES' mA, §21i), over the archer's body painted bare.
const _MA = { steel: '#d8d8d8', steelD: '#9a9a90', string: '#ddc090', arrow: '#cccccc', fletch: '#e8e0cc', cord: '#d8c8a0', pouch: '#4a3a2a',
  shaft: '#7a5020', shaftL: '#a07040', hilt: '#5a3818' };
function _maQuiver(ctx,p,x,y){
  pxSeg(ctx,x-2,y-2,x+1,y+1,lighten(p.leather,-0.3));                     // (its strap across his chest)
  px(ctx,x-4,y-3,1,4,p.leather); px(ctx,x-5,y-2,1,3,lighten(p.leather,-0.25));
  px(ctx,x-4,y-4,2,1,_MA.arrow); px(ctx,x-5,y-4,1,1,'#c84a3a');
}
function _maBow(ctx,p,kit,x,y){
  pxArc(ctx,x+4,y-2,5,-Math.PI*0.55,Math.PI*0.55,kit.bow);
  px(ctx,x+4,y-8,1,1,kit.bow); px(ctx,x+4,y+4,1,1,kit.bow);              // (recurved tips)
  pxSeg(ctx,x+2,y-3,x+8,y-3,p.skin); px(ctx,x+8,y-3,1,2,lighten(p.skin,-0.2));   // (the bow arm out to the grip)
}
function _maHead(ctx,x,y){ px(ctx,x,y,1,1,_MA.arrow); px(ctx,x-1,y-1,1,1,_MA.arrow); px(ctx,x-1,y+1,1,1,_MA.arrow); }
function _maSlung(ctx,p,kit,x,y){ _maQuiver(ctx,p,x,y); pxSeg(ctx,x-6,y-6,x-1,y+4,kit.bow); pxSeg(ctx,x-5,y-7,x,y+3,_MA.string); }
// A javelin slung across his back, its point over his left shoulder (a pair's other one: the first is in his hand). turn: how
// far round he is from facing you, to his right on the picture (0 toward you, 90 to the right, 180 away); left: he is
// painted to be mirrored. sy: his shoulders' row. Its strap goes across his chest.
function _slungJavelin(ctx, p, x, sy, turn, left){
  const a = turn * Math.PI / 180, c = Math.cos(a) * (left ? -1 : 1), s = Math.sin(a), at = (l, d) => Math.round(x + l * c - d * s - (c < 0 ? 1 : 0) * 0.5);
  const tx = at(5, 5), bx = at(-2.6, 4.2), top = sy - 12, end = sy + 6;
  pxSeg(ctx, tx, top + 2, bx, end, '#8a6020'); px(ctx, tx, top, 1, 1, _MC.stL); px(ctx, tx, top + 1, 1, 1, _MC.st); px(ctx, tx, top + 2, 1, 1, _MC.socket);
}
function _slungStrap(ctx, p, x, sy, left){ pxSeg(ctx, x + (left ? -3 : 2), sy, x + (left ? 2 : -3), sy + 3, lighten(p.leather, -0.25)); }
function _missileArms(ctx,p,kit,x,y,pose){
  const M=_MA;
  switch(pose.mA){
    case 'b_nock':                                                         // the arrow on the string, not yet drawn
      _maQuiver(ctx,p,x,y); _maBow(ctx,p,kit,x,y);
      pxSeg(ctx,x+3,y-7,x+3,y+3,M.string); px(ctx,x+2,y-2,8,1,M.arrow); _maHead(ctx,x+10,y-2); px(ctx,x,y-2,3,1,p.skin);
      break;
    case 'b_draw':                                                         // the string to his cheek, the elbow raised
      _maQuiver(ctx,p,x,y); _maBow(ctx,p,kit,x,y);
      pxSeg(ctx,x+3,y-7,x,y-2,M.string); pxSeg(ctx,x,y-2,x+3,y+3,M.string);
      px(ctx,x-1,y-2,11,1,M.arrow); _maHead(ctx,x+10,y-2); px(ctx,x-1,y-3,1,1,M.fletch);
      px(ctx,x-1,y-2,1,1,p.skin); px(ctx,x-3,y-4,2,1,p.skin); px(ctx,x-2,y-3,1,1,p.skin);
      break;
    case 'b_loose':                                                        // the string snapped forward, humming; the hand flung back
      _maQuiver(ctx,p,x,y); _maBow(ctx,p,kit,x,y);
      pxSeg(ctx,x+3,y-7,x+3,y+3,M.string);
      ctx.globalAlpha=0.45; pxSeg(ctx,x+4,y-6,x+4,y+2,M.string); ctx.globalAlpha=1;
      px(ctx,x-3,y-3,2,1,p.skin); px(ctx,x-4,y-4,1,1,p.skin);
      break;
    case 'b_rest':                                                         // the bow held low before him
      _maQuiver(ctx,p,x,y);
      pxArc(ctx,x+4,y,5,-Math.PI*0.55,Math.PI*0.55,kit.bow); px(ctx,x+4,y-6,1,1,kit.bow); px(ctx,x+4,y+6,1,1,kit.bow);
      pxSeg(ctx,x+3,y-5,x+3,y+5,M.string); px(ctx,x+2,y,6,1,p.skin);
      break;
    case 's_whirl': {                                                      // the sling round over his head, a faint ring
      const cx=x-3, cy=y-13, a=(pose.ph||0)*Math.PI/2, ex=Math.round(cx+Math.cos(a)*5), ey=Math.round(cy+Math.sin(a)*1.6);
      ctx.globalAlpha=0.45;
      for(let i=0;i<12;i++){ const b=i*Math.PI/6; px(ctx,Math.round(cx+Math.cos(b)*5),Math.round(cy+Math.sin(b)*1.6),1,1,M.cord); }
      ctx.globalAlpha=1;
      px(ctx,x-4,y-10,1,8,p.skin); px(ctx,x-4,y-11,1,1,lighten(p.skin,-0.2));
      pxSeg(ctx,x-4,y-11,ex,ey,M.cord); px(ctx,ex-1,ey-1,2,2,M.pouch);
      px(ctx,x+3,y-1,3,1,p.skin); px(ctx,x-5,y,2,2,p.leather);
      break;
    }
    case 's_throw':                                                        // the arm forward and up, the cords trailing
      pxSeg(ctx,x-1,y-3,x+4,y-8,p.skin); pxSeg(ctx,x+4,y-8,x+1,y-12,M.cord); px(ctx,x,y-13,2,1,M.pouch);
      px(ctx,x-3,y-1,1,2,p.skin); px(ctx,x-5,y,2,2,p.leather);
      break;
    case 's_rest':                                                         // the sling hanging from his hand
      px(ctx,x-4,y-2,1,4,p.skin); px(ctx,x-4,y+2,1,3,M.cord); px(ctx,x-5,y+5,2,2,M.pouch);
      px(ctx,x+3,y-1,2,1,p.skin); px(ctx,x-5,y,2,2,p.leather);
      break;
    case 'j_aim':                                                          // levelled back over the shoulder, the off arm pointing
      pxSeg(ctx,x-1,y-3,x-4,y-7,p.skin);
      pxSeg(ctx,x-10,y-4,x+5,y-9,M.shaft); px(ctx,x-3,y-7,1,1,M.shaftL); px(ctx,x+1,y-8,1,1,M.shaftL);
      pxSeg(ctx,x+6,y-9,x+7,y-10,M.steel); px(ctx,x+6,y-9,1,1,M.steelD);
      pxSeg(ctx,x+2,y-3,x+6,y-5,p.skin);
      break;
    case 'j_cast':                                                         // the arm whipped forward over the head, the javelin gone
      pxSeg(ctx,x,y-3,x+4,y-10,p.skin); px(ctx,x+4,y-11,1,1,lighten(p.skin,-0.2));
      px(ctx,x-3,y-1,1,3,p.skin);
      break;
    case 'j_follow':                                                       // leaning on, the arm down across him
      pxSeg(ctx,x+1,y-2,x+5,y,p.skin); px(ctx,x-4,y-3,1,2,p.skin);
      break;
    case 'p_aim':                                                          // the pilum levelled back over the shoulder: a long iron shank, a small point
      pxSeg(ctx,x-1,y-3,x-4,y-7,p.skin);
      pxSeg(ctx,x-10,y-4,x-2,y-7,M.shaft); px(ctx,x-5,y-6,1,1,M.shaftL);
      px(ctx,x-2,y-7,2,1,M.hilt);                                          // (the weight where wood meets iron)
      pxSeg(ctx,x,y-7,x+7,y-10,M.steelD); px(ctx,x+3,y-9,1,1,M.steel);
      px(ctx,x+8,y-10,1,1,M.steel);
      pxSeg(ctx,x+2,y-3,x+6,y-5,p.skin);
      break;
    case 'p_cast':                                                         // the arm whipped forward over the head, the pilum gone
      pxSeg(ctx,x,y-3,x+4,y-10,p.skin); px(ctx,x+4,y-11,1,1,lighten(p.skin,-0.2));
      break;
    case 'p_follow':                                                       // leaning on, the arm down across him
      pxSeg(ctx,x+1,y-2,x+5,y,p.skin);
      break;
    case 'j_rest':                                                         // a javelin upright in the hand before him (the other across his back)
      pxSeg(ctx,x,y-2,x+4,y,p.skin); px(ctx,x+5,y-10,1,14,M.shaft); px(ctx,x+5,y-12,1,2,M.steel); px(ctx,x+5,y,1,1,lighten(p.skin,-0.2));
      break;
    case 'd_ready':                                                        // the bow slung, the dagger low
      _maSlung(ctx,p,kit,x,y); px(ctx,x+2,y,2,1,p.skin); px(ctx,x+4,y,1,1,M.hilt); px(ctx,x+5,y,2,1,M.steel);
      break;
    case 'd_atk0':                                                         // raised
      _maSlung(ctx,p,kit,x,y); pxSeg(ctx,x+1,y-3,x+3,y-6,p.skin); px(ctx,x+3,y-7,1,1,M.hilt); pxSeg(ctx,x+4,y-8,x+5,y-10,M.steel);
      break;
    case 'd_atk1':                                                         // thrust
      _maSlung(ctx,p,kit,x,y); pxSeg(ctx,x+2,y-2,x+5,y-2,p.skin); px(ctx,x+6,y-2,1,1,M.hilt); px(ctx,x+7,y-2,3,1,M.steel); px(ctx,x+7,y-3,2,1,lighten(M.steel,0.1));
      break;
  }
}

// The belly-bowman (Egypt's special): the archer's body in his kit (UNIT_LOOKS.uu_bellybow), the
// gastraphetes held level at the belt, not raised to the eye as a bow is — the crescent rest against
// his belly, a long two-row stock, a short stiff prod at its far end. Drawn (`pose.draw`) its string is
// back to the nut and a bolt lies on the slider; at rest the string runs straight across the prod. His
// cell is wider than a man's (CELLS.bellybow) for the weapon's length.
function drawBellyBow(ctx, fac, x, y, v){
  const p=fac.pal, pose=_poseOf(v), tier=_tierOf(v);
  const G=_growOf('bellybow'), sy=G ? y+3+G.B : y+2;
  if(G){ ctx.translate(0,-G.T); _grow=G; }
  _legs(ctx,x,y+3,y+8,G ? 2 : 1,p.skin,lighten(p.leather,-0.3),pose);
  _grow=null;
  const ux=pose.lean||0, uy=pose.up||0;
  ctx.translate(ux,uy);
  if(G) px(ctx,x-3,y+3,6,G.B+1,p.tunic);
  px(ctx,x-3,y-2,6,5,p.tunic);
  px(ctx,x-3,y-2,6,1,lighten(p.tunic,0.18));
  px(ctx,x-3,sy,6,1,p.accent);
  px(ctx,x-2,y-7,5,5,p.skin);
  px(ctx,x+1,y-5,1,1,EYE);
  _cloakLight(ctx,p,x,y,tier);
  _paintParts(ctx,ARC_PARTS,UNIT_LOOKS.uu_bellybow.parts,p,x,y,pose);
  _gildLight(ctx,p,x,y,tier,sy);
  if(!pose.bare && pose.span && G){
    // (grown: the stock down to the ground before his feet, its horns flat on it, his belly on the rest)
    const wood='#7a5020', dk='#4a2c10', horn='#3a2010', gd=y+8+G.T-uy, X=x+8-ux, k=uy>1 ? 1 : 0;
    px(ctx,x+2,y-1,1,4,dk); px(ctx,x+1,y-1,1,1,dk);
    pxSeg(ctx,x+3,y+1,X,gd-1,wood); pxSeg(ctx,x+4,y+1,X+1,gd-1,lighten(wood,0.2));
    px(ctx,X-3,gd,9,1,horn); px(ctx,X-4,gd-1-k,1,1,horn); px(ctx,X+6,gd-1-k,1,1,horn);
    pxSeg(ctx,X-4,gd-2-k,X-1,gd-4-k*2,'#ddc090'); pxSeg(ctx,X-1,gd-4-k*2,X+6,gd-2-k,'#ddc090');
    pxSeg(ctx,x,y-1,x+4,y+3,p.skin); px(ctx,x+5,y+4,1,1,lighten(p.skin,-0.18));
  } else if(!pose.bare && pose.span){
    // spanning it (Battle V3, specials §13 B1): the stock slanting down to the ground before him, the prod on the
    // ground, his belly on the rest and his weight on it, both hands on the stock; the string slack
    const wood='#7a5020', dk='#4a2c10', horn='#3a2010', yb=y+1;
    px(ctx,x-2,yb-3,1,4,dk); px(ctx,x-1,yb-3,1,1,dk);                            // the rest, against his belly
    pxSeg(ctx,x-1,yb-1,x+8,yb+5,wood); pxSeg(ctx,x-1,yb,x+8,yb+6,lighten(wood,0.2));   // the stock
    pxSeg(ctx,x+7,yb+3,x+11,yb+7,horn); px(ctx,x+6,yb+7,2,1,horn);               // the prod, its tips on the ground
    pxSeg(ctx,x+8,yb+4,x+7,yb+7,'#ddc090');                                      // the string, slack
    px(ctx,x+1,yb,1,1,p.skin); px(ctx,x+4,yb+2,1,1,p.skin);                       // his hands
  } else if(!pose.bare){
    const wood='#7a5020', dk='#4a2c10', horn='#3a2010', yb=y+1;
    px(ctx,x-2,yb-3,1,5,dk); px(ctx,x-1,yb-3,1,1,dk); px(ctx,x-1,yb+1,1,1,dk);   // the rest
    px(ctx,x-1,yb-1,13,2,wood);                                                  // the stock
    px(ctx,x-1,yb-1,13,1,lighten(wood,0.2));
    px(ctx,x+2,yb-2,4,1,dk);                                                     // the claw on the slider
    pxArc(ctx,x+11,yb,3,-Math.PI*0.5,Math.PI*0.5,horn);                          // the prod
    px(ctx,x+11,yb-3,1,1,horn); px(ctx,x+11,yb+3,1,1,horn);
    if(pose.lay){                                                                // (the string at the nut, a bolt in his fingers over the groove)
      pxSeg(ctx,x+11,yb-3,x+6,yb-1,'#ddc090'); pxSeg(ctx,x+11,yb+3,x+6,yb,'#ddc090');
      pxSeg(ctx,x+3,yb-4,x+9,yb-3,'#cccccc'); pxSeg(ctx,x+1,yb-3,x+3,yb-4,p.skin);
    } else if(pose.draw){
      pxSeg(ctx,x+11,yb-3,x+6,yb-1,'#ddc090');
      pxSeg(ctx,x+11,yb+3,x+6,yb,'#ddc090');
      px(ctx,x+6,yb-2,9,1,'#cccccc'); px(ctx,x+15,yb-2,1,1,'#eeeeee');          // the bolt
    } else {
      px(ctx,x+11,yb-2,1,1,'#ddc090'); px(ctx,x+11,yb+1,1,2,'#ddc090');          // the string, slack
    }
    px(ctx,x,yb,1,1,p.skin); px(ctx,x+4,yb+1,1,1,p.skin);                        // his hands
  }
  ctx.translate(-ux,-uy);
  if(G) ctx.translate(0,G.T);
}

// ─── The men's arms: swords, spears, axes (Battle V3's art pass, docs/features/battle-v3-unit-art.md §4) ───
// The user's picks from docs/mockups/battle-v3/unit-art/ (swords.js, spears.js, axes.js, march.js), ported. A man of a
// melee kit is the class's own body in a pose, his weapon part left off and his shield kept (the pose's `mel`: the arm
// painted), his arm and weapon painted over him at the same pixel size. Today's standing, easing and walking frames carry
// the weapon up and forward on guard (B: the unit card's picture), atk0 / atk1 / hit are the wind-up, the blow and
// struck — the cards' and engine v2's too. The pikes stay as they are: V3 draws a pike in the hand (battle-render.js).
// The blades (swords.js): len past the guard; cut (raised and brought down) or the thrust; wide two pixels across (the
// steel and its darker edge); bend the curve along it (+ toward its edge); bronze the people's helmet's colour.
const MEL_BLADES = {
  sword_gladius: { len: 7, cut: false, wide: true },
  sword_long: { len: 9, cut: true, wide: true },
  sword_falcata: { len: 6, cut: true, wide: true, bend: k => (k > 0.5 ? 1 : 0) },
  sword_sica: { len: 6, cut: true, bend: k => (k > 0.7 ? -1 : 0) },
  blade_curved: { len: 5, cut: true, bend: k => (k > 0.6 ? 1 : 0) },
  blade_bronze: { len: 5, cut: true, bronze: true },
};
// The spears (spears.js, round 2): len the whole weapon (about a man's height); back behind the hand; over overarm at
// the shoulder (the hoplite's), else underarm at the hip; head socket to tip, each step's width across (a leaf); wood the
// part's own; butt a bronze butt-spike; iron Pontus's dark iron shank.
const MEL_SPEARS = {
  spear_hoplite: { len: 22, back: 8, over: true, head: [1, 2, 3, 3, 2, 1], wood: '#7a5020', butt: true },
  spear_short: { len: 18, back: 6, head: [1, 2, 3, 2, 1], wood: '#7a5020' },
  spear_light: { len: 18, back: 6, head: [1, 2, 2, 1], wood: '#5a3a18' },
  spear_lance: { len: 20, back: 7, head: [1, 2, 3, 3, 2, 1, 1], wood: '#8a6020' },
  spear_framea: { len: 20, back: 7, head: [1, 1, 2, 2, 1], wood: '#6b4a20' },
  hasta_upright: { len: 22, back: 8, head: [1, 2, 3, 3, 2, 1], wood: '#7a5020', butt: true },
  javelins_pair: { len: 13, back: 4, head: [1, 2, 1], wood: '#8a6020' },
  javelin: { len: 13, back: 4, head: [1, 2, 1], wood: '#7a5020' },
  javelin_iron: { len: 13, back: 4, head: [1, 1, 1, 1, 2, 1], wood: '#5a3818', iron: true },
};
// The axes, clubs and two-handers (axes.js): len, back; two in both hands (the far hand near the butt); head 'bearded',
// 'sagaris', 'club', or a blade `blade` px long (curve its bend, hook the falx's tip).
const MEL_CHOPS = {
  axe: { len: 11, back: 3, head: 'bearded', wood: '#6b4a20' },
  axe_sagaris: { len: 13, back: 3, head: 'sagaris', wood: '#5a3a18' },
  club: { len: 9, back: 2, head: 'club', wood: '#5a3818' },
  falx: { len: 15, back: 6, two: true, blade: 6, curve: () => 0, hook: true, wood: '#6b4a20' },
  rhomphaia: { len: 15, back: 5, two: true, blade: 9, curve: k => (k > 0.75 ? 1 : 0), wood: '#6b4a20' },
};
const MEL_PIKES = { pike_sarissa: true, pike_sarissa_long: true };
const _MC = { bl: '#d8d8d8', blL: '#f0f0e8', blD: '#8a8a82', hilt: '#8a6020', hiltD: '#5a3818',
  st: '#a8a8a0', stL: '#dcdcd4', stD: '#6a6a62', socket: '#3a3a34', iron: '#7a7a76', ironL: '#a8a8a2', ironD: '#4a4a46',
  bronze: '#b07a2a', knob: '#3a2010', sweep: '#f4f0e4' };
// The metal the man about to be painted carries: his tier's (UNIT_TIER_ARMS, data-unit-tiers.js; a special's the best); 0: the plain one.
const _MC0 = Object.assign({}, _MC);
let _tiered = false;
function _armsOfTier(t){ const A = window.UNIT_TIER_ARMS, T = A && A[t]; _tiered = !!T; Object.assign(_MC, T || _MC0); }
// A view's plain steel or hilt (unit-sprites-views*.js) as that metal.
function _armsInk(c){ return !_tiered ? c : c === '#cccccc' ? _MC.bl : c === '#8a6020' ? _MC.hilt : c; }

// Each frame's body (the mock-ups' poses) and the arm it paints (mel). On guard upright, the feet wide (never crouched);
// thrown back to wind up, lunging to strike, ducked behind the shield, thrown back when struck; the ranks behind's
// brandish, beat on the shield and press; the spear's brace; the charge at a run, the fall, the rise (march.js).
Object.assign(POSES, {
  sw_ready: { legs: [-2, 2, 0, 0], lean: 1, mel: 'ready' },
  sw_ready2: { legs: [-2, 2, 0, 0], lean: 2, shd: [1, 0], mel: 'ready2' },
  sw_wind: { legs: [-2, 1, 0, 0], lean: -2, shd: [-1, 0], mel: 'wind' },
  sw_strike: { legs: [-3, 3, 0, 0], lean: 3, up: 1, shd: [1, 0], mel: 'strike' },
  sw_block: { legs: [-2, 2, 0, 0], lean: -1, up: 1, shd: [1, -4], mel: 'block' },
  sw_hit: { legs: [2, 0, 0, 0], lean: -3, shd: [-1, 1], mel: 'hit' },
  sw_brandish0: { legs: [-1, 1, 0, 0], up: -1, mel: 'brandish0' },
  sw_brandish1: { legs: [-1, 1, 0, 1], up: -1, mel: 'brandish1' },
  sw_bang: { legs: [-1, 1, 0, 0], lean: 1, mel: 'bang' },
  sw_press: { legs: [-3, 2, 0, 0], lean: 3, shd: [1, 0], mel: 'press' },
  sp_ready: { legs: [-2, 2, 0, 0], lean: 1, mel: 'ready' },
  sp_ready2: { legs: [-2, 2, 0, 0], lean: 2, shd: [1, 0], mel: 'ready2' },
  sp_draw: { legs: [-2, 1, 0, 0], lean: -2, shd: [-1, 0], mel: 'wind' },
  sp_thrust: { legs: [-3, 3, 0, 0], lean: 3, up: 1, shd: [1, 0], mel: 'strike' },
  sp_block: { legs: [-2, 2, 0, 0], lean: -1, up: 1, shd: [1, -4], mel: 'block' },
  sp_hit: { legs: [2, 0, 0, 0], lean: -3, shd: [-1, 1], mel: 'hit' },
  sp_brace: { legs: [-4, 2, 0, 0], lean: 1, up: 3, shd: [1, 0], mel: 'brace' },
  sp_brandish0: { legs: [-1, 1, 0, 0], up: -1, mel: 'brandish0' },
  sp_brandish1: { legs: [-1, 1, 0, 1], up: -1, mel: 'brandish1' },
  sp_bang: { legs: [-1, 1, 0, 0], lean: 1, mel: 'bang' },
  sp_press: { legs: [-3, 2, 0, 0], lean: 3, shd: [1, 0], mel: 'press' },
  ch_ready: { legs: [-2, 2, 0, 0], lean: 1, mel: 'ready' },
  ch_ready2: { legs: [-2, 2, 0, 0], lean: 2, shd: [1, 0], mel: 'ready2' },
  ch_raise: { legs: [-2, 1, 0, 0], lean: -2, up: -1, shd: [-1, 0], mel: 'wind' },
  ch_chop: { legs: [-3, 3, 0, 0], lean: 3, up: 1, shd: [1, 0], mel: 'strike' },
  ch_block: { legs: [-2, 2, 0, 0], lean: -1, up: 1, shd: [1, -4], mel: 'block' },
  ch_hit: { legs: [2, 0, 0, 0], lean: -3, shd: [-1, 1], mel: 'hit' },
  ch_brandish0: { legs: [-1, 1, 0, 0], up: -1, mel: 'brandish0' },
  ch_brandish1: { legs: [-1, 1, 0, 1], up: -1, mel: 'brandish1' },
  ch_bang: { legs: [-1, 1, 0, 0], lean: 1, mel: 'bang' },
  ch_press: { legs: [-3, 2, 0, 0], lean: 3, shd: [1, 0], mel: 'press' },
  // (the blow's in-betweens: the arm on its way up, and the blow carried through)
  mf_draw: { legs: [-2, 1, 0, 0], lean: -1, mel: 'wind' },
  mf_follow: { legs: [-2, 3, 0, 0], lean: 2, shd: [1, 0], mel: 'strike' },
  mf_run0: { legs: [-3, 3, 0, 0], lean: 2, shd: [1, -1], mel: 'ready' },
  mf_run1: { legs: [2, -2, 1, 1], lean: 2, up: -1, shd: [1, -1], mel: 'ready' },
  mf_fall: { legs: [1, -1, 0, 2], lean: -2, up: 2, shd: [-1, 3], mel: 'hit' },
  mf_rise: { legs: [-3, 2, 3, 0], lean: 2, up: 3, shd: [1, 1], mel: 'ready' },
});
// The light foot's (pose.L): each step half as wide (at least a pixel), a dip a row less, the deepest lean a pixel less —
// on their short legs the heavy's read as squatting (the user on the spears' round 1).
(function () {
  const half = v => (v === 0 ? 0 : Math.sign(v) * Math.max(1, Math.floor(Math.abs(v) / 2)));
  Object.keys(POSES).forEach(k => {
    const P = POSES[k];
    if (!P.mel) return;
    const L = P.legs || [0, 0, 0, 0];
    P.L = Object.assign({}, P, { legs: [half(L[0]), half(L[1]), L[2], L[3]], up: P.up > 0 ? P.up - 1 : P.up || 0,
      lean: Math.abs(P.lean || 0) >= 3 ? Math.sign(P.lean) * 2 : P.lean || 0 });
  });
})();
// What V3 rasters of them, each kind's (unit-sprites.js framesV3): the guard and the block, the ranks behind's four, the
// spear's brace; every foot kind's run, fall and rise; `reach` the bodies the spear's second rank and the Phalanx's
// pikemen are drawn in, their spear or pike drawn by battle-render.js (the phalanx variant).
Object.assign(FRAMES_V3, {
  sword: ['sw_ready', 'sw_ready2', 'sw_block', 'sw_brandish0', 'sw_brandish1', 'sw_bang', 'sw_press'],
  spear: ['sp_ready', 'sp_ready2', 'sp_block', 'sp_brace', 'sp_brandish0', 'sp_brandish1', 'sp_bang', 'sp_press'],
  chop: ['ch_ready', 'ch_ready2', 'ch_block', 'ch_brandish0', 'ch_brandish1', 'ch_bang', 'ch_press'],
  foot: ['mf_run0', 'mf_run1', 'mf_fall', 'mf_rise', 'mf_draw', 'mf_follow'],
  reach: ['sp_ready', 'sp_ready2', 'sp_draw', 'sp_thrust', 'mf_draw', 'mf_follow'],
});

// A man's melee weapon, from his kit or look: { kind: 'sword' | 'spear' | 'chop' | 'pike', part, W, shield }, or null.
const _melKinds = {};
function _meleeOf(fac, cls, v){
  if (cls !== 'heavy' && cls !== 'light') return null;
  const look = (v && v.look) || '', k = fac.id + '|' + cls + '|' + look;
  let M = _melKinds[k];
  if (M === undefined) {
    const list = _partsFor(fac, cls, look ? { look } : null);
    M = null;
    for (let i = 0; i < list.length && !M; i++) {
      const n = list[i];
      M = MEL_BLADES[n] ? { kind: 'sword', part: n, W: MEL_BLADES[n] } : MEL_SPEARS[n] ? { kind: 'spear', part: n, W: MEL_SPEARS[n] }
        : MEL_CHOPS[n] ? { kind: 'chop', part: n, W: MEL_CHOPS[n] } : MEL_PIKES[n] ? { kind: 'pike', part: n, W: null } : null;
    }
    if (M) M.shield = list.some(n => /^shield_/.test(n));
    _melKinds[k] = M;
  }
  return M;
}
// The frame a figure variant draws for a melee kit: { pose (the body, the light foot's own), arms (the arm to paint; null
// the body alone, his weapon drawn by the battle), skip (his weapon part, left off), M }, or null for the class's own.
// Today's frames repainted (_MEL_STD); in the phalanx variant (his spear or pike drawn per rank) only the new bodies.
const _MEL_STD = { stand: 'carry', ease: 'carry', walk0: 'carry', walk1: 'carry', walk2: 'carry', walk3: 'carry', atk0: 'wind', atk1: 'strike', hit: 'hit' };
const _MEL_BODY = { sword: { wind: 'sw_wind', strike: 'sw_strike', hit: 'sw_hit' }, spear: { wind: 'sp_draw', strike: 'sp_thrust', hit: 'sp_hit' },
  chop: { wind: 'ch_raise', strike: 'ch_chop', hit: 'ch_hit' } };
const _melFrames = {};
function _meleeFrame(fac, cls, v){
  const M = _meleeOf(fac, cls, v);
  if (!M) return null;
  const frame = (v && v.frame) || 'stand', ph = !!(v && v.phalanx), key = fac.id + '|' + cls + '|' + ((v && v.look) || '') + '|' + frame + (ph ? '|p' : '');
  let F = _melFrames[key];
  if (F !== undefined) return F;
  const P = POSES[frame], light = cls === 'light';
  F = null;
  if (P && P.mel) F = { pose: light ? P.L : P, arms: ph || M.kind === 'pike' ? null : P.mel };
  else if (P && _MEL_STD[frame] && !ph && M.kind !== 'pike') {
    const a = _MEL_STD[frame], Q = a === 'carry' ? P : POSES[_MEL_BODY[M.kind][a]];
    F = { pose: light && Q.L ? Q.L : Q, arms: a };
  }
  if (F) { F.M = M; F.skip = M.part; }
  return (_melFrames[key] = F);
}

// The painters (the mock-ups', as the user agreed them). An arm from the shoulder through its points, the hand darker.
function _melArm(ctx, p, pts){
  for (let i = 0; i + 1 < pts.length; i++) pxSeg(ctx, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], p.skin);
  const h = pts[pts.length - 1];
  px(ctx, h[0], h[1], 1, 1, lighten(p.skin, -0.18));
}
// The cut's and the chop's sweep: a faint arc where the weapon came down, before him, about the shoulder.
function _melSweep(ctx, cx, cy, r, a0, a1){
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * 0.4; pxArc(ctx, cx, cy, r, a0, a1, _MC.sweep);
  ctx.globalAlpha = a * 0.2; pxArc(ctx, cx, cy, r - 1, a0, a1, _MC.sweep);
  ctx.globalAlpha = a;
}
// A sword in the hand at (hx, hy), its blade along (dx, dy): the pommel behind the hand, the guard across, the blade
// (two pixels across for a broad one: the steel and its edge, darker on the side toward the ground), its point lit.
function _melBlade(ctx, p, B, hx, hy, dx, dy){
  const k = Math.max(Math.abs(dx), Math.abs(dy)) || 1, ux = dx / k, uy = dy / k;
  const steel = B.bronze ? p.helm : _MC.bl, lit = B.bronze ? lighten(p.helm, 0.35) : _MC.blL, dark = B.bronze ? lighten(p.helm, -0.35) : _MC.blD;
  px(ctx, Math.round(hx - ux), Math.round(hy - uy), 1, 1, _MC.hiltD);
  const gx = Math.round(hx + ux), gy = Math.round(hy + uy);
  px(ctx, gx, gy, 1, 1, _MC.hilt);
  if (Math.abs(ux) >= Math.abs(uy)) { px(ctx, gx, gy - 1, 1, 1, _MC.hilt); px(ctx, gx, gy + 1, 1, 1, _MC.hilt); }
  else { px(ctx, gx - 1, gy, 1, 1, _MC.hilt); px(ctx, gx + 1, gy, 1, 1, _MC.hilt); }
  let nx = -uy, ny = ux;
  if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  const N = B.len + 1, flat = Math.abs(ux) >= Math.abs(uy);
  for (let i = 2; i <= N; i++) {
    const f = (i - 1) / B.len, o = B.bend ? B.bend(f) : 0;
    const X = Math.round(hx + ux * i + nx * o), Y = Math.round(hy + uy * i + ny * o);
    if (B.wide && i < N) px(ctx, X + (flat ? 0 : nx < 0 ? -1 : 1), Y + (flat ? 1 : 0), 1, 1, dark);   // (side to side with it: on a slant, across the corner, the two read as a chequerboard)
    px(ctx, X, Y, 1, 1, i === N ? lit : steel);
  }
}
// A spear in the hand at (hx, hy) along (dx, dy), `back` px behind the hand: the shaft one pixel across in its wood, the
// butt-spike, the head a leaf across the shaft's line (its upper edge and point lit, its lower edge dark). `cap`: the
// furthest column its point may reach (the raster's margin): past it the spear slides back through his hand.
function _melSpear(ctx, Sp, hx, hy, dx, dy, back, cap){
  const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, L = Sp.len, H = Sp.head.length;
  if (cap != null && ux > 0.3) { const over = hx + ux * (L - back) - cap; if (over > 0) back += over / ux; }
  let nx = -uy, ny = ux;
  if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  const at = q => [Math.round(hx + ux * q), Math.round(hy + uy * q)];
  for (let q = -back; q <= L - back - H; q += 0.5) { const P = at(q); px(ctx, P[0], P[1], 1, 1, Sp.wood); }
  if (Sp.butt) { const b = at(-back), b2 = at(-back + 1); px(ctx, b2[0], b2[1], 1, 1, lighten(_MC.bronze, -0.25)); px(ctx, b[0], b[1], 1, 1, _MC.bronze); }
  const C = Sp.iron ? [_MC.iron, _MC.ironL, _MC.ironD] : [_MC.st, _MC.stL, _MC.stD];
  for (let k = 0; k < H; k++) {
    const P = at(L - back - H + 1 + k), w = Sp.head[k];
    if (k === 0) { px(ctx, P[0], P[1], 1, 1, _MC.socket); continue; }
    if (w >= 2) px(ctx, Math.round(P[0] + nx), Math.round(P[1] + ny), 1, 1, C[2]);
    if (w >= 3) px(ctx, Math.round(P[0] - nx), Math.round(P[1] - ny), 1, 1, C[1]);
    px(ctx, P[0], P[1], 1, 1, k === H - 1 || w === 2 ? C[1] : C[0]);
  }
}
// An axe, a club, the falx or the rhomphaia in the hand at (hx, hy) along (dx, dy): the haft in its wood, then its head;
// its edge on the side that leads the chop (the haft turned a quarter clockwise on the screen). `cap` as the spear's.
function _melChopW(ctx, p, W, hx, hy, dx, dy, cap){
  const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, ex = -uy, ey = ux;
  let back = W.back;
  if (cap != null && ux > 0.3) { const over = hx + ux * (W.len - back) - cap; if (over > 0) back += over / ux; }
  const T = W.len - back, dot = (q, e, c) => px(ctx, Math.round(hx + ux * q + ex * e), Math.round(hy + uy * q + ey * e), 1, 1, c);
  const shaftEnd = W.blade ? T - W.blade : T, S = _MC;
  for (let q = -back; q <= shaftEnd; q += 0.5) dot(q, 0, W.wood);
  if (W.two) dot(-back + 1, 0, lighten(p.skin, -0.18));                       // (his far hand, near the butt)
  if (W.head === 'bearded') {
    dot(T, -1, S.socket);                                                     // (the poll behind the haft)
    dot(T, 1, S.stD); dot(T - 1, 1, S.stD); dot(T, 2, S.st); dot(T - 1, 2, S.st);
    dot(T + 0.6, 3, S.stL); dot(T - 1, 3, S.stL); dot(T - 2, 3, S.stL); dot(T - 2, 2, S.st);   // (the edge, the beard)
  } else if (W.head === 'sagaris') {
    dot(T, 1, S.st); dot(T, 2, S.stL); dot(T - 1, 2, S.stL);
    dot(T, -1, S.stD); dot(T + 0.6, -2, S.stD);                               // (the spike behind)
  } else if (W.head === 'club') {
    for (let q = T - 2; q <= T; q++) { dot(q, 1, S.knob); dot(q, -1, S.knob); }
    dot(T + 1, 0, S.knob); dot(T - 1, 1, lighten(S.knob, 0.3));
  } else if (W.blade) {
    for (let i = 0; i < W.blade; i++) {
      const k = (i + 1) / W.blade, o = W.curve(k), q = shaftEnd + 1 + i;
      dot(q, o - 1, S.stD);                                                   // (the back of the blade)
      dot(q, o, i === W.blade - 1 ? S.stL : (i & 1) ? S.st : S.stL);          // (the edge, lit)
    }
    dot(shaftEnd + 0.4, 1, S.socket); dot(shaftEnd + 0.4, -1, S.socket);     // (the guard where blade meets haft)
    if (W.hook) { dot(T, 1, S.st); dot(T, 2, S.stL); dot(T - 1, 3, S.stL); dot(T - 2, 3, S.st); dot(T - 2.6, 4, S.stD); }   // (the falx's hook)
  }
}
// The arm and weapon of a frame `a` over the body (x, y: the class's anchor, already moved by the pose's lean / up).
// butt: the spear's second rank, gripped near the butt (drawn by the battle at draw time: no cap); cap: the raster's
// margin, the furthest column a long weapon's end may reach. armOnly: a spear's arm without the spear (the 3D battle
// draws it as a stick from his hand); a spear's frame returns that hand.
function _melPaint(ctx, p, M, cls, a, x, y, butt, cap, armOnly){
  const sy = y + (cls === 'light' ? -1 : -3), S = [x - 1, sy];               // (the near shoulder: the heavy's mail from y-4, the light's tunic from y-2)
  if (M.kind === 'sword') {
    const B = M.W, T = !B.cut, arm = pts => _melArm(ctx, p, pts), bl = (hx, hy, dx, dy) => _melBlade(ctx, p, B, hx, hy, dx, dy);
    switch (a) {
      case 'ready': if (T) { arm([S, [x - 1, y], [x + 3, y - 1]]); bl(x + 3, y - 1, 4, -1); } else { arm([S, [x, y - 1], [x + 2, y - 2]]); bl(x + 2, y - 2, 3, -2); } break;
      case 'ready2': if (T) { arm([S, [x, y], [x + 3, y]]); bl(x + 3, y, 4, -2); } else { arm([S, [x, y], [x + 3, y - 1]]); bl(x + 3, y - 1, 3, -1); } break;
      case 'wind': if (T) { arm([S, [x - 4, y - 1], [x - 5, y + 1]]); bl(x - 5, y + 1, 4, -1); } else { arm([S, [x - 2, sy - 5], [x - 4, sy - 8]]); bl(x - 4, sy - 8, -3, -1); } break;
      case 'strike':
        if (T) { arm([S, [x + 5, sy + 2]]); bl(x + 5, sy + 2, 1, 0); }
        else { _melSweep(ctx, x - 1, sy, B.len + 3, -Math.PI * 0.4, -Math.PI * 0.02); arm([S, [x + 5, sy + 2]]); bl(x + 5, sy + 2, 4, 1); }
        break;
      case 'block': if (T) { arm([S, [x - 2, y], [x - 1, y + 2]]); bl(x - 1, y + 2, 3, -2); } else { arm([S, [x - 2, sy - 1], [x - 2, sy - 3]]); bl(x - 2, sy - 3, 1, -3); } break;
      case 'hit': arm([S, [x - 3, sy - 3], [x - 4, sy - 5]]); bl(x - 4, sy - 5, -1, -3); break;
      case 'brandish0': arm([S, [x - 1, sy - 4], [x, sy - 8]]); bl(x, sy - 8, 1, -4); break;
      case 'brandish1': arm([S, [x - 2, sy - 4], [x - 2, sy - 8]]); bl(x - 2, sy - 8, -1, -4); break;
      case 'bang': arm([S, [x + 1, sy - 1], [x + 3, sy]]); bl(x + 3, sy, 4, -1); break;
      case 'salute': arm([S, [x + 1, sy + 2], [x + 3, sy]]); bl(x + 3, sy, 0, -1); break;       // (the sworn men's: the blade upright before his face)
      case 'press': arm([S, [x - 2, y], [x, y + 1]]); bl(x, y + 1, 4, -2); break;
      default: arm([S, [x, y], [x + 2, y - 1]]); bl(x + 2, y - 1, 2, -3);         // (carry: B, up and forward on guard)
    }
    return;
  }
  if (M.kind === 'spear') {
    const Sp = M.W, O = Sp.over && !butt;
    let hand = null, back = butt ? 2 : Sp.back;
    const hold = (pts, dx, dy) => { const h = hand = pts[pts.length - 1]; if (!armOnly) _melSpear(ctx, Sp, h[0], h[1], dx, dy, back, butt ? null : cap); _melArm(ctx, p, pts); };
    switch (a) {
      case 'ready': O ? hold([S, [x - 2, sy - 1], [x, sy - 2]], 6, 1) : hold([S, [x - 2, y], [x + 1, y + 1]], 6, -1); break;
      case 'ready2': O ? hold([S, [x - 1, sy - 1], [x + 1, sy - 2]], 6, 1) : hold([S, [x - 1, y], [x + 2, y]], 6, -1); break;
      case 'wind': O ? hold([S, [x - 3, sy - 1], [x - 3, sy - 3]], 6, 1) : hold([S, [x - 3, y - 1], [x - 3, y + 1]], 6, -1); break;
      case 'strike': O ? hold([S, [x + 4, sy]], 5, 1) : hold([S, [x + 4, y]], 6, -1); break;
      case 'block': O ? hold([S, [x - 2, sy - 1], [x - 1, sy - 3]], 6, 0) : hold([S, [x - 2, y], [x - 1, y + 2]], 6, -1); break;
      case 'hit': hold([S, [x - 2, sy - 1], [x - 2, sy - 2]], 1, -4); break;
      case 'brace': hold([S, [x - 1, y], [x + 1, y + 2]], 5, -2); break;
      case 'brandish0': hold([S, [x + 1, sy - 2], [x + 3, sy - 3]], 1, -5); break;
      case 'brandish1': hold([S, [x + 1, sy - 3], [x + 3, sy - 6]], 2, -5); break;
      case 'bang': hold([S, [x + 1, sy - 1], [x + 2, sy + 1]], 6, 0); break;
      case 'press': hold([S, [x + 1, y], [x + 3, y]], 1, -6); break;
      case 'spin0': case 'spin1': case 'spin2': case 'spin3': { const d = [[1, -4], [4, -1], [2, 4], [-4, 2]][+a[4]]; back = Sp.len / 2; hold([S, [x + 2, sy - 1], [x + 5, sy - 2]], d[0], d[1]); break; }   // (an Agrianian's, turned through his fingers)
      default: hold([S, [x + 1, y], [x + 3, y - 1]], 1, -5);                       // (carry: B, the points over the heads)
    }
    return hand;
  }
  const W = M.W, two = W.two;
  const hold = (pts, dx, dy) => { const h = pts[pts.length - 1]; _melChopW(ctx, p, W, h[0], h[1], dx, dy, cap); _melArm(ctx, p, pts); };
  switch (a) {
    case 'ready': two ? hold([S, [x, y - 1], [x + 2, y - 1]], 2, -3) : hold([S, [x, y - 1], [x + 2, y - 2]], 2, -3); break;
    case 'ready2': two ? hold([S, [x + 1, y], [x + 3, y - 1]], 3, -2) : hold([S, [x + 1, y - 1], [x + 3, y - 1]], 3, -2); break;
    case 'wind': two ? hold([S, [x - 2, sy - 3], [x - 1, sy - 5]], -2, -3) : hold([S, [x - 2, sy - 5], [x - 3, sy - 8]], -3, -1); break;
    case 'strike': _melSweep(ctx, x - 1, sy, W.len - W.back + 4, -Math.PI * 0.45, -Math.PI * 0.02); hold([S, [x + 5, sy + 2]], 4, 2); break;
    case 'block':
      if (M.shield && !two) hold([S, [x - 2, sy - 1], [x - 2, sy - 3]], 1, -3);
      else hold([S, [x + 1, sy - 1], [x + 3, sy - 2]], 1, -4);               // (no shield: the parry, the haft up before him)
      break;
    case 'hit': hold([S, [x - 3, sy - 3], [x - 4, sy - 5]], -1, -3); break;
    case 'brandish0': hold([S, [x - 1, sy - 4], [x, sy - 8]], 1, -4); break;
    case 'brandish1': hold([S, [x - 2, sy - 4], [x - 2, sy - 8]], -1, -4); break;
    case 'bang': hold([S, [x + 1, sy - 1], [x + 3, sy]], 4, -1); break;
    case 'press': hold([S, [x, y], [x + 2, y - 1]], 1, -4); break;
    default: hold([S, [x, y], [x + 2, y - 1]], 2, -3);                             // (carry: B)
  }
}
// In a class painter, under the pose's lean / up: the frame's arm and weapon over the body.
function _meleeArms(ctx, p, F, cls, x, y){
  _melPaint(ctx, p, F.M, cls, F.arms, x, y, false, x * 2 + 7 - (F.pose.lean || 0));
}
// The spear's second rank, at draw time over his figure (cell space; his frame drawn in the phalanx variant, his spear left
// off): his arm and his own spear, gripped near the butt, reaching past the man before him (battle-render.js _drawSpear).
// False when he has no spear in the hand to draw. armOnly (the 3D battle, its spear a stick from his hand): his arm
// alone, and the hand it ends in returned (cell space), or null.
const _NO_INK = { translate(){}, fillRect(){}, globalAlpha: 1 };        // (left: his arm is beyond him, unseen; only where his hand is)
function paintReach(ctx, fac, cls, v, frame, armOnly, left){
  if(left) ctx = _NO_INK;
  const c = cls === 'triarius' ? 'heavy' : cls, M = _meleeOf(fac, c, cls === 'triarius' ? { look: 'uu_triarius' } : v);
  if (!M || M.kind !== 'spear') return armOnly ? null : false;
  const P = POSES[frame] || POSES.stand, Q = (c === 'light' && P.L) || P, a = P.mel || _MEL_STD[frame] || 'ready';
  const G = _growOf(c), x = CELL_INF.w / 2, y = BASELINE[c] - (G ? G.T : 0), lx = Q.lean || 0, ly = Q.up || 0;   // (grown: his arm risen with him)
  ctx.translate(lx, ly);
  const h = _melPaint(ctx, fac.pal, M, c, a === 'carry' ? 'ready' : a, x, y, true, null, armOnly);
  ctx.translate(-lx, -ly);
  return armOnly ? (h ? [h[0] + lx, h[1] + ly] : null) : true;
}
// The spear, pike or lance a man holds, for the battle's drawn one seen from the front or behind (battle-render.js
// _heldPole): { len, back } in art px (back: behind his hand) — a foot spear's (_MEL), a pike's, a rider's (CAV_ARMS, not
// his javelins); null for none.
const _PIKE_ARM = { len: 24, back: 8 };
function heldArm(fac, cls, v){
  if (cls === 'cav') { const R = _riderOf(fac, v); return R && !R.W.spare ? R.W : null; }
  const c = cls === 'triarius' ? 'heavy' : cls, M = _meleeOf(fac, c, cls === 'triarius' ? { look: 'uu_triarius' } : v);
  return !M ? null : M.kind === 'pike' ? _PIKE_ARM : M.kind === 'spear' ? M.W : null;
}
// The Phalanx's pikeman's hands on his pike (battle-render.js _drawPikeV3, cell space): his near arm from the shoulder to
// the shaft before him (front), his far hand on it near the butt (rear).
function paintPikeHands(ctx, fac, sh, front, rear){
  const p = fac.pal;
  px(ctx, rear[0], rear[1], 1, 1, lighten(p.skin, -0.18));
  _melArm(ctx, p, [sh, [Math.round((sh[0] + front[0]) / 2) - 1, Math.round((sh[1] + front[1]) / 2) + 1], front]);
}
