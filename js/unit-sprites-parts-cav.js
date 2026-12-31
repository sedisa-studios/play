/**
 * Cavalry figure painters — CAV_PARTS + drawCav. Split out of unit-sprites-parts.js
 * (battle-graphics-v2 slice 6); uses its pixel helpers and kit composition.
 *
 * Load order: after unit-sprites-parts.js, before unit-sprites.js.
 */

'use strict';

// ─── CAVALRY ───────────────────────────────────────────────────────────────
const CAV_PARTS = {
  crest_ridge(ctx,p,x,y){
    px(ctx,x,y-11,2,1,p.cloak);
    px(ctx,x-1,y-12,4,1,p.cloak);
  },
  cloak_flowing(ctx,p,x,y){
    for(let i=0;i<6;i++) px(ctx,x-2-i,y-3+i,2,2,p.cloak);
  },
  spear_raised(ctx,p,x,y){
    pxSeg(ctx,x+3,y-4,x+10,y-10,'#cccccc');
  },
  crest_plume(ctx,p,x,y){
    px(ctx,x-1,y-11,3,1,p.tunic);
    px(ctx,x-2,y-12,5,1,p.tunic);
  },
  cloak_flowing_long(ctx,p,x,y){
    for(let i=0;i<7;i++) px(ctx,x-2-i,y-4+i,2,2,p.cloak);
  },
  lance_xyston(ctx,p,x,y){
    pxSeg(ctx,x+3,y-3,x+13,y-8,'#7a5020');
    px(ctx,x+14,y-9,2,1,'#cccccc');
  },
  spear_heavy(ctx,p,x,y){
    pxSeg(ctx,x+3,y-2,x+10,y-9,'#cccccc');
  },
  helm_finial(ctx,p,x,y){
    px(ctx,x,y-11,1,1,p.accent);
  },
  // the horse archer's bow held out before him at the enemy, its tips curled forward (the steppe's recurved bow):
  // drawn to the cheek with the arrow on it when the pose draws, else the string straight
  // (Battle V3, pose.back: turned in the saddle loosing back over the horse's rump — the Parthian shot, specials §14 —
  // the bow drawn behind him, its arrow pointing back)
  bow_horse(ctx,p,x,y,pose){
    const wood='#5a3818', str='#ddc090';
    if(pose && pose.back){
      pxArc(ctx,x-1,y-4,4,Math.PI*0.5,Math.PI*1.5,wood);
      px(ctx,x-2,y-9,1,1,wood); px(ctx,x-2,y+1,1,1,wood);
      px(ctx,x-5,y-4,1,1,p.skin);
      pxSeg(ctx,x-1,y-8,x+1,y-4,str); pxSeg(ctx,x+1,y-4,x-1,y,str);
      px(ctx,x-7,y-4,8,1,'#cccccc'); px(ctx,x-8,y-4,1,1,'#eeeeee');
      return;
    }
    pxArc(ctx,x+3,y-4,4,-Math.PI*0.5,Math.PI*0.5,wood);
    px(ctx,x+4,y-9,1,1,wood); px(ctx,x+4,y+1,1,1,wood);
    px(ctx,x+7,y-4,1,1,p.skin);
    if(pose && pose.draw){
      pxSeg(ctx,x+3,y-8,x+1,y-4,str); pxSeg(ctx,x+1,y-4,x+3,y,str);
      px(ctx,x+1,y-4,8,1,'#cccccc'); px(ctx,x+9,y-4,1,1,'#eeeeee');
    } else pxSeg(ctx,x+3,y-8,x+3,y,str);
  },
  armour_linen(ctx,p,x,y){
    px(ctx,x-1,y-5,5,6,'#c8a870');
    px(ctx,x-1,y-5,5,1,p.tunic);
    px(ctx,x-1,y-2,5,1,p.tunic);
  },
  cap_leather(ctx,p,x,y){
    px(ctx,x-2,y-10,5,2,'#5a3020');
    px(ctx,x-1,y-11,3,1,'#5a3020');
  },
  lance_long(ctx,p,x,y){
    pxSeg(ctx,x+3,y-4,x+11,y-10,'#7a5020');
    pxSeg(ctx,x+12,y-10,x+13,y-11,'#cccccc');
  },
  headband(ctx,p,x,y){
    px(ctx,x-2,y-10,5,1,'#3a2010');
  },
  spear_low(ctx,p,x,y){
    pxSeg(ctx,x+3,y-5,x+10,y-10,'#7a5020');
    px(ctx,x+11,y-11,1,1,'#cccccc');
  },
  helm_plume(ctx,p,x,y){
    px(ctx,x,y-12,1,2,p.helm);
  },
  spear_short(ctx,p,x,y){
    pxSeg(ctx,x+3,y-3,x+10,y-8,'#7a5020');
    px(ctx,x+11,y-9,1,1,'#cccccc');
  },
  cloak_short(ctx,p,x,y){
    for(let i=0;i<5;i++) px(ctx,x-1-i,y-3+i*2,2,2,p.cloak);
  },
  spear_plain(ctx,p,x,y){
    pxSeg(ctx,x+3,y-3,x+10,y-8,'#5a3818');
    px(ctx,x+11,y-9,1,1,'#cccccc');
  },
  // ── culture kits (slice 4) ──
  shield_cav_oval(ctx,p,x,y){
    pxOval(ctx,x+2,y-5,4,7,p.shield);
    px(ctx,x+3,y-2,2,1,p.accent);
  },
  shield_cav_round(ctx,p,x,y){
    pxOval(ctx,x+2,y-4,5,5,p.shield);
    px(ctx,x+4,y-2,1,1,p.accent);
  },
  helm_boeotian(ctx,p,x,y){
    px(ctx,x-3,y-9,7,1,p.helm);
    px(ctx,x-2,y-11,5,2,p.helm);
  },
  javelins_cav(ctx,p,x,y){
    pxSeg(ctx,x+3,y-2,x+7,y-10,'#7a5020');
    px(ctx,x+7,y-11,1,1,'#cccccc');
  },
  slung_javelin(ctx,p,x,y){ _slungJavelin(ctx,p,x-1,y-4,90); },
  hair_curly(ctx,p,x,y){
    px(ctx,x-2,y-10,5,2,_hair(p));
    px(ctx,x-2,y-8,1,2,_hair(p));
  },
  cap_pileus(ctx,p,x,y){
    px(ctx,x-2,y-10,5,2,p.helm);
    px(ctx,x-1,y-12,3,2,p.helm);
    px(ctx,x+1,y-13,2,1,p.helm);
  },
  headcloth(ctx,p,x,y){
    px(ctx,x-2,y-10,5,2,p.helm);
    px(ctx,x-2,y-9,5,1,'#2a1808');
    px(ctx,x-3,y-9,2,4,p.helm);
  },
  // ── great-power kits (slice 5) ──
  armour_scale_cav(ctx,p,x,y){
    px(ctx,x-1,y-5,5,6,p.armor);
    for(let r=0;r<3;r++) for(let c2=0;c2<2;c2++) px(ctx,x+c2*2,y-4+r*2,1,1,lighten(p.armor,0.3));
  },
  barding_scale(ctx,p,x,y){
    // rump, belly and chest/neck — leaves the saddle cloth and rider's leg clear
    px(ctx,x-7,y+1,3,5,p.armor);
    px(ctx,x-4,y+5,6,1,p.armor);
    px(ctx,x+3,y+1,3,5,p.armor);
    px(ctx,x+3,y-2,3,3,p.armor);
    for(const [ox,oy] of [[-6,2],[-5,4],[4,2],[3,4],[5,3],[4,-1]]) px(ctx,x+ox,y+oy,1,1,lighten(p.armor,0.3));
  },
  cap_tiara(ctx,p,x,y){
    px(ctx,x-2,y-10,5,2,p.helm);
    px(ctx,x+1,y-11,2,1,p.helm);
    px(ctx,x-3,y-9,1,3,p.helm);
  },
  tiara_points(ctx,p,x,y){
    px(ctx,x-2,y-10,5,2,p.helm);
    px(ctx,x-2,y-10,5,1,p.accent);
    for(let i=-2;i<=2;i+=2) px(ctx,x+i,y-11,1,1,p.helm);
  },
  // ── the specials' kit (docs/features/Implemented/unique-units.md) ──
  // the grivpanvar's horse armoured whole: rump, belly, chest, neck, the chanfron on its head, the
  // scales in staggered rows
  barding_full(ctx,p,x,y){
    const a=p.armor, hi=lighten(a,0.16), lo=lighten(a,-0.3);
    [[-8,1,4,6],[-7,0,3,1],[-4,5,7,2],[3,0,3,7],[3,-3,3,3],[6,-2,3,1],[7,-1,3,1]].forEach(([ox,oy,w,h])=>{
      px(ctx,x+ox,y+oy,w,h,a);
      for(let j=0;j<h;j++) for(let i=(j%2);i<w;i+=3) px(ctx,x+ox+i,y+oy+j,1,1,hi);
    });
    px(ctx,x-7,y,3,1,lighten(a,0.3)); px(ctx,x+3,y-3,2,1,lighten(a,0.3));
    px(ctx,x-8,y+7,4,1,lo); px(ctx,x-4,y+7,7,1,lo); px(ctx,x+3,y+7,3,1,lo);
    px(ctx,x+7,y-2,1,1,'#1a0a00');
  },
  // a tall pointed helmet with a face mask: the eye slit, a mail curtain at the neck, the finial
  helm_mask(ctx,p,x,y){
    const a=lighten(p.armor,0.2), m=lighten(p.armor,0.4);
    px(ctx,x-2,y-10,5,3,a);
    px(ctx,x-1,y-12,3,2,a); px(ctx,x,y-13,1,1,a);
    px(ctx,x-1,y-12,1,2,m);
    px(ctx,x-1,y-8,3,3,m);
    px(ctx,x+1,y-7,1,1,'#1a1008');
    px(ctx,x-2,y-7,1,3,lighten(p.armor,-0.25));
    px(ctx,x,y-14,1,1,p.accent);
  },
  // the kontos, couched in both hands
  kontos(ctx,p,x,y){
    pxSeg(ctx,x-6,y-1,x+15,y-6,'#6a4418');
    px(ctx,x+16,y-7,2,1,'#d8d8d8');
    px(ctx,x+1,y-3,1,1,p.skin); px(ctx,x+4,y-4,1,1,p.skin);
  },
  // ── the new cultures (docs/features/Implemented/new-cultures.md): the heads over the rider's cap (p.helm) ──
  hood_pointed(ctx,p,x,y){
    const h=p.helm, d=lighten(h,-0.28), l=lighten(h,0.18);
    px(ctx,x-2,y-12,4,2,h);
    px(ctx,x-2,y-13,2,1,h);
    px(ctx,x-2,y-14,1,1,h);
    px(ctx,x-1,y-12,1,1,l);
    px(ctx,x-2,y-8,1,4,h); px(ctx,x-3,y-6,1,2,d);
  },
  helm_hide(ctx,p,x,y){
    const h=p.helm, d=lighten(h,-0.32), l=lighten(h,0.22);
    px(ctx,x-1,y-11,3,1,h);
    px(ctx,x-2,y-8,1,2,h);
    px(ctx,x,y-11,1,1,l); px(ctx,x-1,y-10,1,1,l);
    px(ctx,x-3,y-9,1,4,d); px(ctx,x-3,y-5,1,1,l);
  },
  // (the Arabs' cap is their hair's colour)
  hair_bound(ctx,p,x,y){
    const hr=_hair(p);
    px(ctx,x-3,y-8,2,4,hr);
    px(ctx,x-2,y-9,5,1,CORD);
  },
  gorytos(ctx,p,x,y){
    const c=lighten(p.leather,0.1);
    px(ctx,x-5,y+1,3,4,c); px(ctx,x-5,y+1,3,1,lighten(c,0.2));
    px(ctx,x-4,y+2,1,2,'#d8b040');
    px(ctx,x-6,y,1,2,'#5a3818');
  },
};

// Tier dressing (see _cloakHeavy): T2 a short cape behind the rider and a lighter
// saddle-cloth edge; T3 gilds the saddle-cloth hem and bridle and adds a plume.
function _cloakCav(ctx, p, x, y, tier){
  if(tier < 2) return;
  px(ctx,x-3,y-5,2,tier > 2 ? 7 : 5,p.cloak);
  px(ctx,x-3,y-5,1,tier > 2 ? 7 : 5,lighten(p.cloak,-0.25));
  px(ctx,x-4,y+1,6,1,lighten(p.cloak,0.25));
}
function _gildCav(ctx, p, x, y, tier){
  if(tier < 3) return;
  px(ctx,x-4,y+4,6,1,GOLD);
  px(ctx,x-1,y-5,2,1,GOLD);
  px(ctx,x+6,y-1,3,1,GOLD);
  px(ctx,x+6,y-7,1,3,p.crestColor);
}

// One horse leg at column x+ox: a fixed upper leg, then the lower leg and hoof
// swung by the pose's [dx, lift] (pxSeg keeps the joint continuous).
const _HOOF = '#1a0a00';
function _horseLeg(ctx, x, y, ox, h, color, hoofW){
  const dx = h ? h[0] : 0, lift = h ? h[1] : 0;
  px(ctx,x+ox,y+6,1,3,color);
  pxSeg(ctx,x+ox,y+8,x+ox+dx,y+10-lift,color);
  px(ctx,x+ox+dx,y+11-lift,hoofW,1,_HOOF);
}

// ─── The riders' arms (Battle V3's art pass, docs/features/battle-v3-unit-art.md §4; the user's pick, horse.js) ───
// The rider's arm on his spear in every frame, the spear drawn as the foot's (a thin shaft in its wood, an iron leaf head):
// carried up and forward standing and at the gallop, drawn back overarm (atk0), stabbed down at the man on foot (atk1),
// tilted up when struck (hit) — the cards' and engine v2's too — and V3's own: the lance levelled and couched for the
// charge's last stretch (cv_gc0–3, the gallop's legs), rearing at braced spears with the forelegs tucked (cv_rear), the
// spear raised high on a standing horse (cv_up: the general's guard at his call, a cheer), the general's call (cv_call:
// the rear, his sword raised high). len, back (behind his hand), head (socket to tip, across), wood; two: the kontos in
// both hands; butt the xyston's butt-spike; spare one that has another across his back. A horse archer's bow stays the kit's.
const CAV_ARMS = {
  spear_raised: { len: 20, back: 6, head: [1, 2, 3, 2, 1], wood: '#7a5020' },
  spear_low: { len: 20, back: 6, head: [1, 2, 2, 1], wood: '#7a5020' },
  spear_heavy: { len: 20, back: 6, head: [1, 2, 3, 3, 1], wood: '#6b4a20' },
  spear_short: { len: 18, back: 5, head: [1, 2, 2, 1], wood: '#7a5020' },
  spear_plain: { len: 18, back: 5, head: [1, 2, 1], wood: '#5a3818' },
  lance_xyston: { len: 24, back: 8, head: [1, 2, 2, 1], wood: '#7a5020', butt: true },
  lance_long: { len: 24, back: 8, head: [1, 2, 3, 3, 2, 1], wood: '#7a5020' },
  javelins_cav: { len: 15, back: 4, head: [1, 2, 1], wood: '#7a5020', spare: true },
  kontos: { len: 28, back: 12, head: [1, 2, 3, 3, 2, 1, 1], wood: '#6a4418', two: true },
};
Object.assign(POSES, {
  cv_gc0: Object.assign({ rA: 'charge' }, POSES.gal0), cv_gc1: Object.assign({ rA: 'charge' }, POSES.gal1),
  cv_gc2: Object.assign({ rA: 'charge' }, POSES.gal2), cv_gc3: Object.assign({ rA: 'charge' }, POSES.gal3),
  cv_rear: { hooves: [[0, 0], [0, 0], [-2, 3], [-1, 4]], rA: 'rear' },
  cv_up: { rA: 'rear' },
  cv_call: { hooves: [[0, 0], [0, 0], [-2, 3], [-1, 4]], rA: 'rally' },
});
Object.assign(FRAMES_V3, { horse: ['cv_gc0', 'cv_gc1', 'cv_gc2', 'cv_gc3', 'cv_rear', 'cv_up'], general: ['cv_call'] });
const _RIDER_STD = { stand: 'carry', gal0: 'carry', gal1: 'carry', gal2: 'carry', gal3: 'carry', atk0: 'draw', atk1: 'stab', hit: 'struck' };
// A rider's spear: { part, W } from his kit or look, or null (a bow, or nothing in the table).
const _riders = {};
function _riderOf(fac, v){
  const look = (v && v.look) || '', k = fac.id + '|' + look;
  let R = _riders[k];
  if (R === undefined) {
    const list = _partsFor(fac, 'cav', look ? { look } : null), part = list.find(n => CAV_ARMS[n]);
    R = _riders[k] = part ? { part, W: CAV_ARMS[part] } : null;
  }
  return R;
}
// (cap: the furthest column its point may reach, top the highest row — the raster's margin: past either the spear slides
// back through his hand, as the foot's)
function _riderSpear(ctx, W, hx, hy, dx, dy, back, cap, top){
  const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, L = W.len, H = W.head.length;
  if (cap != null && ux > 0.3) { const over = hx + ux * (L - back) - cap; if (over > 0) back += over / ux; }
  if (top != null && uy < -0.3) { const over = top - (hy + uy * (L - back)); if (over > 0) back += over / -uy; }
  let nx = -uy, ny = ux;
  if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  const at = q => [Math.round(hx + ux * q), Math.round(hy + uy * q)];
  for (let q = -back; q <= L - back - H; q += 0.5) { const P = at(q); px(ctx, P[0], P[1], 1, 1, W.wood); }
  if (W.butt) { const b = at(-back); px(ctx, b[0], b[1], 1, 1, _MC.bronze); }
  for (let k = 0; k < H; k++) {
    const P = at(L - back - H + 1 + k), w = W.head[k];
    if (k === 0) { px(ctx, P[0], P[1], 1, 1, _MC.socket); continue; }
    if (w >= 2) px(ctx, Math.round(P[0] + nx), Math.round(P[1] + ny), 1, 1, _MC.stD);
    if (w >= 3) px(ctx, Math.round(P[0] - nx), Math.round(P[1] - ny), 1, 1, _MC.stL);
    px(ctx, P[0], P[1], 1, 1, k === H - 1 || w === 2 ? _MC.stL : _MC.st);
  }
  return at;
}
// The rider's arm and spear, `what` the arms (x, y: the cav anchor, moved by the ride; cap: the raster's margin).
function _riderArms(ctx, p, R, what, x, y, cap, top){
  const S = [x + 1, y - 4];
  if (what === 'rally') {                                                    // (his sword up and forward, before his standard)
    const lo = top != null ? Math.max(0, top - (y - 21)) : 0;               // (held that much lower if its point would pass the margin)
    _melArm(ctx, p, [S, [x + 3, y - 8 + lo], [x + 4, y - 11 + lo]]);
    const hx = x + 4, hy = y - 11 + lo;
    px(ctx, hx - 1, hy + 1, 1, 1, _MC.hiltD); px(ctx, hx - 1, hy - 1, 3, 1, _MC.hilt);
    for (let i = 2; i <= 10; i++) { const o = Math.floor(i / 4); px(ctx, hx + o, hy - i, 1, 1, i === 10 ? _MC.stL : _MC.st); px(ctx, hx + 1 + o, hy - i, 1, 1, _MC.stD); }
    return;
  }
  const W = R.W, two = W.two, g = _grownHorse();                             // (g: the horsemen grown, his head larger: the shaft clear of his face)
  const hold = (pts, dx, dy) => {
    const h = pts[pts.length - 1], at = _riderSpear(ctx, W, h[0], h[1], dx, dy, W.back, cap, top);
    if (two) { const f = at(-W.back + 4); px(ctx, f[0], f[1], 1, 1, lighten(p.skin, -0.18)); }
    _melArm(ctx, p, pts);
  };
  switch (what) {
    case 'charge': hold([S, [x + 1, y - 1], [x + 3, y - 2]], 8, 1); break;
    case 'draw': two ? hold([S, [x - 1, y - 2], [x, y - 2]], 8, 1) : g ? hold([S, [x - 2, y - 3], [x - 3, y - 5]], 6, 1) : hold([S, [x - 1, y - 6], [x - 1, y - 8]], 6, 2); break;
    case 'stab': two ? hold([S, [x + 4, y - 2], [x + 5, y - 2]], 8, 2) : hold([S, [x + 4, y - 4]], 5, 3); break;
    case 'struck': g ? hold([S, [x + 2, y - 4], [x + 4, y - 5]], 1, -4) : hold([S, [x, y - 5], [x + 1, y - 6]], 1, -4); break;
    case 'rear': g ? hold([S, [x + 2, y - 5], [x + 4, y - 7]], 1, -4) : hold([S, [x + 2, y - 4], [x + 3, y - 5]], 1, -4); break;
    default: two ? hold([S, [x + 2, y - 2], [x + 3, y - 2]], 3, -2) : hold([S, [x + 2, y - 2], [x + 3, y - 2]], 2, -3);   // (carry)
  }
}

// The horsemen grown (unit sprites v2: unit-sprites-horse.js)?
function _grownHorse(){ return !!(window.II && II.spriteHorse && UnitSprites.v2); }

function drawCav(ctx, fac, x, y, v){
  if (_grownHorse()) { II.spriteHorse.side(ctx, fac, x, y, v); return; }
  const p=fac.pal;
  const kit=_kitFor(fac), pose=_poseOf(v), look=v && v.look && UNIT_LOOKS[v.look];
  // (his arm and spear painted in his hand, the kit's spear left off; the general's call his sword, his weapon put by)
  const R=_riderOf(fac,v), list=_partsFor(fac,'cav',v);
  const rA=pose.bare ? null : pose.rA === 'rally' ? 'rally' : R ? (pose.rA || _RIDER_STD[(v && v.frame) || 'stand']) : null;
  const skip=!rA ? undefined : R ? R.part : list.find(n => _partRole(n) === 'wpn');
  const coat=(look && look.horse) || kit.horse, mane=lighten(coat,-0.4), hoof=_HOOF;
  const nearLeg=lighten(coat,-0.15), farLeg=lighten(coat,-0.35);
  const H = pose.hooves || [], ride = pose.ride || 0;

  // horse: far legs, tail, barrel, near legs, neck + head — the body rides on `ride`
  _horseLeg(ctx,x,y,-4,H[1],farLeg,1);
  _horseLeg(ctx,x,y,1,H[2],farLeg,1);
  ctx.translate(0,ride);
  px(ctx,x-8,y,1,1,mane);
  px(ctx,x-9,y+1,1,5,mane);
  px(ctx,x-6,y,12,1,coat);
  px(ctx,x-7,y+1,13,1,coat);
  px(ctx,x-8,y+2,14,3,coat);
  px(ctx,x-7,y+5,12,1,coat);
  px(ctx,x-6,y+6,10,1,coat);
  px(ctx,x-5,y,9,1,lighten(coat,0.15));
  ctx.translate(0,-ride);
  _horseLeg(ctx,x,y,-6,H[0],nearLeg,2);
  _horseLeg(ctx,x,y,3,H[3],nearLeg,2);
  ctx.translate(0,ride);
  px(ctx,x+3,y-2,3,2,coat);
  px(ctx,x+4,y-3,4,1,coat);
  px(ctx,x+5,y-2,4,1,coat);
  px(ctx,x+6,y-1,4,1,coat);
  px(ctx,x+8,y,2,1,coat);
  px(ctx,x+6,y-4,1,1,coat);
  px(ctx,x+3,y-3,1,2,mane);
  px(ctx,x+2,y-1,1,2,mane);
  px(ctx,x+6,y-2,1,1,hoof);

  // rider: saddle cloth, body, leg, head, helmet
  px(ctx,x-4,y+1,6,3,p.cloak);
  px(ctx,x-4,y+4,6,1,p.accent);
  px(ctx,x-1,y-5,5,6,p.tunic);
  px(ctx,x-1,y-2,5,1,p.accent);
  px(ctx,x+1,y,2,4,p.leather);
  px(ctx,x+1,y+4,2,1,lighten(p.leather,-0.3));
  px(ctx,x-1,y-8,3,3,p.skin);
  px(ctx,x-2,y-10,5,2,p.helm);
  px(ctx,x-2,y-8,5,1,lighten(p.helm,-0.15));
  px(ctx,x+1,y-7,1,1,EYE);
  _cloakCav(ctx,p,x,y,_tierOf(v));
  // Cavalry parts mix rider kit and horse barding, so only the weapon / shield
  // offsets apply (the infantry up / lean would shear the barding off the horse).
  _paintParts(ctx,CAV_PARTS,list,p,x,y,pose,undefined,skip);
  _gildCav(ctx,p,x,y,_tierOf(v));
  if(rA) _riderArms(ctx,p,R,rA,x,y,x*2+7,-8-ride);
  ctx.translate(0,-ride);
}

// A fallen horse, as it lies (the dead pose — never the standing horse turned on its end): on its
// side along the ground, a rounded mass (the rump and the shoulder), the lit flank up and the belly
// shaded, the saddle-cloth on its flank, the neck and head out flat ahead, the tail behind, the legs
// stretched out from the belly ('dead0') or folded under it ('dead1'); its rider thrown clear,
// sprawled on the ground beyond it with grass between them.
function drawCavFallen(ctx, fac, x, y, v){
  if (_grownHorse()) { II.spriteHorse.fallen(ctx, fac, x, y, v); return; }
  const p=fac.pal;
  const kit=_kitFor(fac), look=v && v.look && UNIT_LOOKS[v.look];
  const coat=(look && look.horse) || kit.horse, mane=lighten(coat,-0.4);
  const lit=lighten(coat,0.18), belly=lighten(coat,-0.22), farLeg=lighten(coat,-0.38);
  const folded = !!(v && v.frame === 'dead1');
  // the rider, thrown clear beyond the horse: on his back, an arm flung out, his helmet off
  const rx = folded ? x : x-9, dir = folded ? 1 : -1;     // his head toward dir
  const hx = folded ? rx+7 : rx-2;
  px(ctx,rx,y+1,6,2,p.tunic);
  px(ctx,rx,y+1,6,1,lighten(p.tunic,0.12));
  px(ctx,rx+2,y+2,2,1,p.accent);
  px(ctx,hx,y+1,2,2,p.skin);
  px(ctx,hx+dir*3,y+2,2,1,p.helm);
  px(ctx,rx+(folded ? 2 : 3),y,1,1,p.skin);
  px(ctx,folded ? rx-3 : rx+6,y+2,3,1,p.leather);
  // the far legs, then the tail
  const leg = (ox, dx, col) => { pxSeg(ctx,x+ox,y+9,x+ox+dx,y+11,col); px(ctx,x+ox+dx,y+11,folded ? 1 : 2,1,_HOOF); };
  if (folded) { leg(-4,-1,farLeg); leg(4,1,farLeg); } else { leg(-4,-3,farLeg); leg(5,4,farLeg); }
  px(ctx,x-11,y+7,2,1,mane);
  px(ctx,x-13,y+8,3,2,mane);
  // the barrel on its side: the rump (left) and the shoulder (right) rounded
  px(ctx,x-6,y+4,9,1,lit);
  px(ctx,x-8,y+5,13,1,lit);
  px(ctx,x-9,y+6,15,2,coat);
  px(ctx,x-10,y+7,1,1,coat);
  px(ctx,x-9,y+8,14,1,belly);
  px(ctx,x-7,y+9,10,1,belly);
  px(ctx,x-4,y+5,6,2,p.cloak);
  px(ctx,x-4,y+7,6,1,p.accent);
  // the neck down to the head flat on the ground, the mane along it, an ear, the eye shut
  px(ctx,x+5,y+5,2,3,coat);
  px(ctx,x+7,y+6,2,3,coat);
  px(ctx,x+9,y+7,3,2,coat);
  px(ctx,x+12,y+8,2,2,lighten(coat,0.08));
  px(ctx,x+5,y+4,2,1,mane);
  px(ctx,x+7,y+5,2,1,mane);
  px(ctx,x+9,y+6,1,1,mane);
  px(ctx,x+10,y+7,1,1,_HOOF);
  // the near legs, stretched out or folded
  if (folded) { leg(-7,-1,belly); leg(2,1,belly); } else { leg(-7,-4,belly); leg(2,3,belly); }
}
