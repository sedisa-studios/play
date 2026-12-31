/**
 * The beasts' figure painters (docs/features/Implemented/unique-units.md) — the war elephant. Uses the
 * pixel helpers and poses of unit-sprites-parts.js; unit-sprites.js gives it its cell (CELLS) and
 * paints it like any class.
 *
 * (x, G): the body's middle and the ground row its feet stand on. Lit from the top left like every
 * figure: the back and the near side's left edges catch it, the belly and the far legs are shaded.
 * The cavalry's frames move it (POSES): `hooves` steps its four legs (near-hind, far-hind, far-fore,
 * near-fore), `ride` lifts its body; a fallen beast lies on its side (drawElephantFallen).
 *
 * Load order: after unit-sprites-parts-cav.js, before unit-sprites.js.
 */

'use strict';

// ─── THE WAR ELEPHANT (a North African forest elephant: no tower, a mahout on its neck) ─────────
const ELEPHANT = {
  line: '#2e2925', dark: '#463f39', shade: '#5d544c', base: '#776d63', lit: '#8f8478', hi: '#a59988',
  ear: '#6a6057', earLit: '#8b7f71', nail: '#d8cebb', tusk: '#efe6cf', tuskSh: '#c4b99f',
};
function _eleSpans(ctx, x, G, rows, colour) { rows.forEach(([r, a, b]) => px(ctx, x + a, G + r, b - a + 1, 1, colour(r))); }
// One leg, a pillar `w` wide from row `top`: its lower half stepped by the pose's [dx, lift].
function _eleLeg(ctx, x, G, top, w, col, h) {
  const dx = h ? h[0] : 0, lift = h ? h[1] : 0, knee = -6;
  const E = ELEPHANT;
  px(ctx, x, G + top, w, knee - top, col);
  px(ctx, x + dx, G + knee, w, -knee - lift, col);
  px(ctx, x, G + top, 1, knee - top, lighten(col, 0.1));
  px(ctx, x + dx, G + knee, 1, -knee - lift, lighten(col, 0.1));
  px(ctx, x + w - 1, G + top, 1, knee - top, lighten(col, -0.15));
  px(ctx, x + dx + w - 1, G + knee, 1, -knee - lift, lighten(col, -0.15));
  px(ctx, x + dx, G - 1 - lift, w, 1, lighten(col, -0.2));
  px(ctx, x + dx + w - 2, G - 1 - lift, 1, 1, E.nail); px(ctx, x + dx + w - 4, G - 1 - lift, 1, 1, E.nail);
}
// The beasts grown (unit sprites v2: unit-sprites-beasts.js)?
function _grownBeasts() { return !!(window.II && II.spriteBeasts && UnitSprites.v2); }
function drawElephant(ctx, fac, x, G, v) {
  if (_grownBeasts()) { II.spriteBeasts.side(ctx, fac, x, G, v); return; }
  const p = fac.pal, E = ELEPHANT, tier = _tierOf(v), pose = _poseOf(v);
  const H = pose.hooves || [], ride = pose.ride || 0;
  _eleLeg(ctx, x - 8, G, -11, 4, E.dark, H[1]);        // the far legs
  _eleLeg(ctx, x + 6, G, -11, 4, E.dark, H[2]);
  ctx.translate(0, ride);
  px(ctx, x - 16, G - 21, 1, 9, E.dark);               // the tail and its tuft
  px(ctx, x - 17, G - 13, 2, 2, E.line);
  // the body: the back high at the shoulder, falling a little to a round rump
  _eleSpans(ctx, x, G, [[-25, -5, 5], [-24, -9, 8], [-23, -12, 9], [-22, -13, 10], [-21, -14, 10], [-20, -15, 10], [-19, -15, 10],
    [-18, -15, 10], [-17, -15, 10], [-16, -15, 10], [-15, -15, 10], [-14, -14, 10], [-13, -14, 10], [-12, -13, 9], [-11, -12, 8], [-10, -9, 5]],
    r => r <= -24 ? E.lit : r >= -11 ? E.shade : E.base);
  px(ctx, x - 15, G - 20, 1, 6, E.shade); px(ctx, x - 14, G - 14, 1, 2, E.shade); px(ctx, x - 13, G - 22, 1, 1, E.lit);
  [[-3, -25], [0, -25], [-7, -24], [4, -24]].forEach(([a, r]) => px(ctx, x + a, G + r, 1, 1, E.hi));
  [[-10, -18], [-6, -15], [-2, -19], [2, -16]].forEach(([a, r]) => px(ctx, x + a, G + r, 2, 1, E.shade));
  ctx.translate(0, -ride);
  _eleLeg(ctx, x - 11, G, -12, 5, E.base, H[0]);       // the near legs
  _eleLeg(ctx, x + 3, G, -12, 5, E.base, H[3]);
  ctx.translate(0, ride);
  // the head and the trunk
  _eleSpans(ctx, x, G, [[-27, 10, 13], [-26, 9, 14], [-25, 8, 15], [-24, 8, 15], [-23, 8, 15], [-22, 8, 15], [-21, 8, 15], [-20, 8, 15],
    [-19, 8, 15], [-18, 8, 15], [-17, 8, 15], [-16, 9, 15], [-15, 10, 15], [-14, 11, 15], [-13, 12, 15]],
    r => r <= -25 ? E.lit : E.base);
  px(ctx, x + 15, G - 24, 1, 11, E.shade);
  px(ctx, x + 11, G - 27, 2, 1, E.hi);
  for (let r = -12; r <= -3; r++) {
    const a = r <= -9 ? 13 : 14;
    px(ctx, x + a, G + r, 15 - a + 1, 1, E.base);
    px(ctx, x + 15, G + r, 1, 1, E.shade);
    if (r % 2 === 0) px(ctx, x + a, G + r, 15 - a, 1, E.shade);
  }
  px(ctx, x + 15, G - 2, 2, 1, E.base); px(ctx, x + 17, G - 3, 1, 1, E.shade);
  px(ctx, x + 13, G - 13, 2, 1, E.dark);                // the mouth
  px(ctx, x + 12, G - 13, 1, 1, E.tusk);                // the near tusk, curving up at its point
  px(ctx, x + 14, G - 12, 3, 1, E.tusk); px(ctx, x + 14, G - 11, 2, 1, E.tuskSh);
  px(ctx, x + 17, G - 13, 1, 1, E.tusk);
  px(ctx, x + 12, G - 21, 1, 1, '#1a1008');             // the eye under its brow
  px(ctx, x + 11, G - 22, 2, 1, E.shade);
  px(ctx, x + 6, G - 26, 2, 4, p.skin);                 // the mahout's leg, behind the ear
  // the ear: a broad flap over the neck, its front edge lit
  _eleSpans(ctx, x, G, [[-25, 6, 9], [-24, 4, 10], [-23, 4, 10], [-22, 4, 10], [-21, 4, 10], [-20, 4, 10], [-19, 4, 10], [-18, 4, 10],
    [-17, 4, 10], [-16, 4, 10], [-15, 5, 10], [-14, 5, 9], [-13, 6, 8], [-12, 7, 7]], () => E.ear);
  px(ctx, x + 10, G - 24, 1, 10, E.earLit); px(ctx, x + 6, G - 25, 4, 1, E.earLit);
  px(ctx, x + 4, G - 24, 1, 9, E.shade); px(ctx, x + 5, G - 15, 1, 2, E.dark);
  px(ctx, x + 7, G - 20, 2, 1, E.shade); px(ctx, x + 6, G - 17, 2, 1, E.shade);
  // the cloth on its back in the people's colours: its hem fringed at II, gilt at III
  px(ctx, x - 5, G - 26, 9, 1, lighten(p.cloak, 0.2));
  px(ctx, x - 8, G - 25, 12, 6, p.cloak);
  px(ctx, x - 8, G - 25, 12, 1, lighten(p.cloak, 0.2));
  px(ctx, x - 8, G - 19, 12, 1, tier >= 3 ? GOLD : p.accent);
  if (tier >= 2) for (let i = -8; i < 4; i += 2) px(ctx, x + i, G - 18, 1, 1, tier >= 3 ? GOLD : p.accent);
  px(ctx, x - 2, G - 18, 1, 7, '#5a3a18');              // the girth under its belly
  // the mahout on its neck, his goad raised (dropped when the beast is maddened: `bare`)
  px(ctx, x + 5, G - 31, 4, 5, p.tunic);
  px(ctx, x + 5, G - 31, 4, 1, lighten(p.tunic, 0.18));
  px(ctx, x + 5, G - 27, 4, 1, '#5a3010');
  px(ctx, x + 5, G - 35, 4, 4, p.skin);
  px(ctx, x + 5, G - 35, 4, 1, '#3a2010');
  px(ctx, x + 7, G - 33, 1, 1, EYE);
  if (!pose.bare) {
    pxSeg(ctx, x + 8, G - 29, x + 11, G - 32, '#6b4a20');
    px(ctx, x + 11, G - 33, 1, 1, '#cccccc');
  }
  ctx.translate(0, -ride);
}

// A fallen elephant, as it lies: on its side along the ground, its back toward us, the legs out
// from the belly, the trunk flat ahead; its mahout thrown clear.
function drawElephantFallen(ctx, fac, x, G, v) {
  if (_grownBeasts()) { II.spriteBeasts.fallen(ctx, fac, x, G, v); return; }
  const p = fac.pal, E = ELEPHANT, folded = !!(v && v.frame === 'dead1');
  const leg = (ox, dx) => { pxSeg(ctx, x + ox, G - 4, x + ox + dx, G - 1, E.shade); pxSeg(ctx, x + ox + 1, G - 4, x + ox + dx + 1, G - 1, E.shade); };
  if (!folded) { leg(-10, -3); leg(-5, -2); leg(4, 2); leg(8, 3); }
  _eleSpans(ctx, x, G, [[-12, -9, 6], [-11, -13, 9], [-10, -15, 11], [-9, -16, 12], [-8, -16, 12], [-7, -16, 12], [-6, -15, 11], [-5, -13, 9]],
    r => r <= -11 ? E.lit : r >= -6 ? E.shade : E.base);
  px(ctx, x + 11, G - 9, 4, 4, E.base); px(ctx, x + 14, G - 6, 4, 2, E.base); px(ctx, x + 17, G - 5, 3, 1, E.shade);
  px(ctx, x + 6, G - 11, 5, 5, E.ear); px(ctx, x + 10, G - 11, 1, 5, E.earLit);
  px(ctx, x + 13, G - 8, 3, 1, E.tusk);
  px(ctx, x - 6, G - 12, 9, 2, p.cloak); px(ctx, x - 6, G - 10, 9, 1, p.accent);
  px(ctx, x - 22, G - 3, 5, 2, p.tunic); px(ctx, x - 24, G - 3, 2, 2, p.skin);   // the mahout, thrown clear
}

// ─── THE CAMEL (a hired band's mount: the Arab Camel Riders, UNIT_LOOKS.camel) ─────────────────────
// Taller than a horse: long thin legs with a knee, a deep body under one hump, the neck going forward and down out of
// the chest, then up to a long head with its drooping lip, a leather halter and a red tassel; a tuft on the tail, a pad
// on the chest, red tassels on the saddle cloth (docs/features/Implemented/new-cultures.md). Its rider sits on the hump in the
// cavalry rider's dress and kit (CAV_PARTS), so he rides higher than a horseman — the camel has its own cell (CELLS.camel).
const CAMEL = { line: '#4a3420', dark: '#7a5a32', shade: '#9a7644', base: '#b8935a', lit: '#cfae74', hi: '#e0c48c', pad: '#5a4028' };
// One leg at column x+ox, from the belly (G-11) to the ground: the upper leg fixed, the lower half (from the knee)
// stepped by the pose's [dx, lift], a pad for a foot.
function _camelLeg(ctx, x, G, ox, h, col, w) {
  const dx = h ? h[0] : 0, lift = h ? h[1] : 0;
  px(ctx, x + ox, G - 11, w, 5, col);
  px(ctx, x + ox, G - 6, w + 1, 1, lighten(col, -0.15));                  // the knee
  pxSeg(ctx, x + ox, G - 5, x + ox + dx, G - 2 - lift, col);
  if (w > 1) pxSeg(ctx, x + ox + 1, G - 5, x + ox + dx + 1, G - 2 - lift, col);
  px(ctx, x + ox + dx - 1, G - 1 - lift, w + 2, 1, CAMEL.pad);
}
function drawCamel(ctx, fac, x, G, v) {
  if (_grownBeasts()) { II.spriteBeasts.camelSide(ctx, fac, x, G, v); return; }
  const p = fac.pal, C = CAMEL, tier = _tierOf(v), pose = _poseOf(v);
  const H = pose.hooves || [], ride = pose.ride || 0;
  _camelLeg(ctx, x, G, -4, H[1], C.dark, 1);                 // the far legs
  _camelLeg(ctx, x, G, 2, H[2], C.dark, 1);
  ctx.translate(0, ride);
  px(ctx, x - 8, G - 15, 1, 3, C.shade); px(ctx, x - 9, G - 12, 2, 2, C.line);     // the tail, its tuft
  px(ctx, x - 6, G - 16, 10, 1, C.base); px(ctx, x - 7, G - 15, 13, 3, C.base);    // the body
  px(ctx, x - 6, G - 12, 11, 1, C.shade); px(ctx, x - 5, G - 11, 9, 1, C.shade);
  px(ctx, x - 6, G - 16, 4, 1, C.lit); px(ctx, x - 7, G - 15, 1, 3, C.lit);
  px(ctx, x + 3, G - 11, 2, 1, C.dark);                                             // the chest pad
  px(ctx, x - 2, G - 19, 3, 1, C.lit); px(ctx, x - 3, G - 18, 5, 1, C.base);       // the hump
  px(ctx, x - 4, G - 17, 7, 1, C.base); px(ctx, x + 1, G - 18, 1, 1, C.hi);
  px(ctx, x + 6, G - 14, 2, 3, C.base); px(ctx, x + 8, G - 13, 1, 3, C.base);       // the neck: out of the chest low,
  px(ctx, x + 6, G - 12, 3, 1, C.shade);                                            // forward and down,
  px(ctx, x + 9, G - 17, 2, 6, C.base); px(ctx, x + 9, G - 17, 1, 5, C.lit);       // then up
  px(ctx, x + 10, G - 20, 2, 3, C.base); px(ctx, x + 10, G - 20, 1, 3, C.lit);
  px(ctx, x + 10, G - 22, 4, 2, C.base); px(ctx, x + 10, G - 22, 3, 1, C.lit);     // the head
  px(ctx, x + 14, G - 21, 1, 1, C.shade); px(ctx, x + 13, G - 20, 2, 1, C.shade);  // the muzzle, the drooping lip
  px(ctx, x + 10, G - 23, 1, 1, C.dark); px(ctx, x + 12, G - 22, 1, 1, '#1a1008'); // the ear, the eye
  px(ctx, x + 11, G - 21, 1, 2, C.pad); px(ctx, x + 12, G - 20, 1, 1, C.pad);      // the halter
  px(ctx, x + 11, G - 19, 1, 1, CORD);                                              // its tassel
  ctx.translate(0, -ride);
  _camelLeg(ctx, x, G, -6, H[0], C.shade, 2);                // the near legs
  _camelLeg(ctx, x, G, 4, H[3], C.shade, 2);
  ctx.translate(0, ride);
  // the rider on the hump, as a horseman sits (drawCav): the saddle cloth and its tassels, body, leg, head, helmet, his kit
  const rx = x - 1, ry = G - 19;
  px(ctx, rx - 4, ry + 1, 6, 3, p.cloak); px(ctx, rx - 4, ry + 4, 6, 1, tier >= 3 ? GOLD : p.accent);
  px(ctx, rx - 4, ry + 5, 1, 1, CORD); px(ctx, rx - 1, ry + 5, 1, 1, CORD); px(ctx, rx + 1, ry + 5, 1, 1, CORD);
  px(ctx, rx - 1, ry - 5, 5, 6, p.tunic); px(ctx, rx - 1, ry - 2, 5, 1, p.accent);
  px(ctx, rx + 1, ry, 2, 4, p.leather);
  px(ctx, rx - 1, ry - 8, 3, 3, p.skin);
  px(ctx, rx - 2, ry - 10, 5, 2, p.helm); px(ctx, rx - 2, ry - 8, 5, 1, lighten(p.helm, -0.15));
  px(ctx, rx + 1, ry - 7, 1, 1, EYE);
  _cloakCav(ctx, p, rx, ry, tier);
  _paintParts(ctx, CAV_PARTS, _partsFor(fac, 'cav', v), p, rx, ry, pose);
  if (tier >= 3) px(ctx, rx - 1, ry - 5, 2, 1, GOLD);
  ctx.translate(0, -ride);
}
// A fallen camel: on its side along the ground, the hump up, the legs out from the belly, the neck flat ahead; its
// rider thrown clear.
function drawCamelFallen(ctx, fac, x, G, v) {
  if (_grownBeasts()) { II.spriteBeasts.camelFallen(ctx, fac, x, G, v); return; }
  const p = fac.pal, C = CAMEL, folded = !!(v && v.frame === 'dead1');
  if (!folded) { pxSeg(ctx, x - 6, G - 3, x - 9, G - 1, C.shade); pxSeg(ctx, x - 3, G - 3, x - 5, G - 1, C.dark); pxSeg(ctx, x + 3, G - 3, x + 5, G - 1, C.dark); pxSeg(ctx, x + 5, G - 3, x + 8, G - 1, C.shade); }
  px(ctx, x - 8, G - 6, 14, 3, C.base); px(ctx, x - 7, G - 7, 12, 1, C.lit); px(ctx, x - 7, G - 3, 12, 1, C.shade);
  px(ctx, x - 4, G - 9, 5, 2, C.base); px(ctx, x - 3, G - 9, 2, 1, C.hi);
  px(ctx, x + 6, G - 5, 6, 2, C.base); px(ctx, x + 11, G - 6, 3, 2, C.base); px(ctx, x + 13, G - 5, 1, 1, '#1a1008');
  px(ctx, x - 4, G - 8, 6, 2, p.cloak);
  px(ctx, x - 18, G - 3, 5, 2, p.tunic); px(ctx, x - 20, G - 3, 2, 2, p.skin);
}

// A beast rasters the cavalry's frames: it walks and charges on their hooves and ride.
FRAMES.elephant = FRAMES.cav;
FRAMES.camel = FRAMES.cav;

window.drawElephant = drawElephant;
window.drawElephantFallen = drawElephantFallen;
window.drawCamel = drawCamel;
window.drawCamelFallen = drawCamelFallen;
