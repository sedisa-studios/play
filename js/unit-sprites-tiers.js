/* ============================================================================
 * unit-sprites-tiers.js — the small things on the battle's men (II.spriteTouches; docs/features/unit-sprites-v2.md,
 * "Tiers"): the folds of his tunic, a strap, a bracer on every man; and what a unit's tier shows — a veteran's greaves,
 * wolf skin or linen, an elite's medals, torc, feathers and painted shield. Which man wears what: data-unit-tiers.js.
 *
 * Painted by the men's own painters (unit-sprites-parts.js from the side, unit-sprites-views.js from the front and
 * behind) with UnitSprites.v2 on, at four moments: `cloth` over the bare body, `face` on his bare face, `chest` over the kit's armour and under
 * his cloak, shield and weapon, `over` once he is dressed. Whole art pixels in his people's palette, as every part.
 * ==========================================================================*/
(function () {
  'use strict';

  const sh = (c, k) => lighten(c, k);
  const G = '#e8c040', GD = '#a87c1c', BRZ = '#c08a3c', STEEL = '#c4c8cc', FUR = '#7c7064', LINEN = '#d6cbb0', FEATHER = '#e6e0d2', COLLAR = '#2f6f78';

  // Each class's rows from its anchor, and its columns: the head's top, the shoulders, the belt, the hem's last row; the
  // torso's first column and width. (Rows below the waist count the grown body's: unit-sprites-parts.js GROW.)
  const GEO = {
    heavy: { ht: -10, sh: -4, belt: 1, hem: 4, x0: -4, w: 8 },
    light: { ht: -7, sh: -2, belt: 4, hem: 6, x0: -3, w: 6 },
    arc:   { ht: -7, sh: -2, belt: 6, hem: 6, x0: -3, w: 6 },
  };
  GEO.triarius = GEO.cav = GEO.heavy; GEO.bellybow = GEO.arc;   // (a rider: the heavy foot's body in the saddle, unit-sprites-horse.js)

  // Each: { at: 'cloth' | 'chest' | 'over', front, back, side } — (ctx, p, x, y, g, e): g his rows, e { cls, tier, list, f, pose }.
  const both = (at, fn) => ({ at, front: fn, back: fn });
  const TOUCHES = {
    // two folds in the skirt
    folds: { at: 'cloth',
      front(c, p, x, y, g) { const d = sh(p.tunic, -0.2), t = g.belt === g.hem ? 2 : g.belt + 1; px(c, x - 2, y + t, 1, g.hem - t + 1, d); px(c, x + 1, y + t, 1, g.hem - t + 1, d); },
      back(c, p, x, y, g) { const d = sh(p.tunic, -0.2), t = g.belt === g.hem ? 2 : g.belt + 1; px(c, x - 1, y + t, 1, g.hem - t + 1, d); px(c, x + 2, y + t, 1, g.hem - t + 1, d); },
      side(c, p, x, y, g) { const t = g.belt === g.hem ? 2 : g.belt + 1; px(c, x, y + t, 1, g.hem - t + 1, sh(p.tunic, -0.2)); } },
    // short sleeves, and the neck of his tunic open
    sleeves: { at: 'cloth',
      front(c, p, x, y, g, e) { px(c, x, y + g.sh, 1, 1, sh(p.skin, -0.12)); _sleeve(c, p, x, y, g, e); },
      back(c, p, x, y, g, e) { _sleeve(c, p, x, y, g, e); },
      side(c, p, x, y, g) { px(c, x + 1, y + g.sh, 1, 1, sh(p.skin, -0.12)); } },
    // a strap over one shoulder to the other hip
    strap: { at: 'chest',
      front(c, p, x, y, g) { _slant(c, x + 1, y + g.sh, x + g.x0, y + Math.min(g.belt, 4) - 1, sh(p.leather, -0.12)); },
      back(c, p, x, y, g, e) { if (e.cls !== 'arc') _slant(c, x - 2, y + g.sh, x - g.x0 - 1, y + Math.min(g.belt, 4) - 1, sh(p.leather, -0.12)); },   // (a bowman's quiver has its own)
      side(c, p, x, y, g) { _slant(c, x - 2, y + g.sh, x + 1, y + Math.min(g.belt, 4) - 1, sh(p.leather, -0.12)); } },
    // the armour's leather strips below the belt
    pteruges: both('cloth', (c, p, x, y, g) => { for (let i = 0; i < g.w; i += 2) px(c, x + g.x0 + i, y + g.belt + 1, 1, 2, sh(p.leather, 0.28)); }),
    shoulders: { at: 'chest',
      front(c, p, x, y, g) { const m = sh(p.armor, 0.25); px(c, x + g.x0 - 1, y + g.sh, 2, 1, m); px(c, x - g.x0 - 1, y + g.sh, 2, 1, m); px(c, x + g.x0 - 1, y + g.sh + 1, 1, 1, sh(p.armor, -0.2)); px(c, x - g.x0, y + g.sh + 1, 1, 1, sh(p.armor, -0.2)); },
      back(c, p, x, y, g) { TOUCHES.shoulders.front(c, p, x, y, g); },
      side(c, p, x, y, g) { px(c, x - 3, y + g.sh, 3, 1, sh(p.armor, 0.25)); px(c, x - 3, y + g.sh + 1, 3, 1, sh(p.armor, -0.2)); } },
    // medals on their straps
    phalerae: { at: 'chest',
      front(c, p, x, y, g) { px(c, x + g.x0 + 1, y + g.sh + 1, g.w - 2, 1, sh(p.leather, -0.1)); px(c, x - 2, y + g.sh + 1, 1, 1, G); px(c, x, y + g.sh + 1, 1, 1, G); px(c, x - 1, y + g.sh + 3, 1, 1, G); px(c, x + 2, y + g.sh + 1, 1, 1, G); },
      side(c, p, x, y, g) { px(c, x - 1, y + g.sh + 1, 1, 1, G); px(c, x + 1, y + g.sh + 1, 1, 1, G); px(c, x, y + g.sh + 3, 1, 1, G); } },
    // a linen corselet, its shoulder flaps and its edge
    linen: { at: 'chest',
      front(c, p, x, y, g) { _vest(c, p, x, y, g, LINEN, true); }, back(c, p, x, y, g) { _vest(c, p, x, y, g, LINEN, false); }, side(c, p, x, y, g) { _vest(c, p, x, y, g, LINEN, false); } },
    leather_vest: { at: 'chest',
      front(c, p, x, y, g) { _vest(c, p, x, y, g, sh(p.leather, 0.12), true); }, back(c, p, x, y, g) { _vest(c, p, x, y, g, sh(p.leather, 0.12), false); }, side(c, p, x, y, g) { _vest(c, p, x, y, g, sh(p.leather, 0.12), false); } },
    // a shirt of scales
    scales: both('chest', (c, p, x, y, g) => {
      const m = sh(p.armor, 0.05), d = sh(p.armor, -0.28);
      px(c, x + g.x0, y + g.sh, g.w, 5, m);
      for (let r = 0; r < 5; r++) for (let i = r % 2; i < g.w; i += 2) px(c, x + g.x0 + i, y + g.sh + r, 1, 1, d);
    }),
    // checked cloth, on the tunic's skirt and the armour's edge
    checks: both('cloth', (c, p, x, y, g) => { const l = sh(p.tunic, 0.32), d = sh(p.tunic, -0.3), t = Math.min(2, g.belt + 1); for (let r = t; r <= g.hem; r++) for (let i = 0; i < g.w; i++) if ((r + (i >> 1)) % 2 === 0) px(c, x + g.x0 + i, y + r, 1, 1, i % 2 ? l : d); }),
    // the hem's border
    trim: { at: 'cloth',
      front(c, p, x, y, g) { _trim(c, p, x, y, g); }, back(c, p, x, y, g) { _trim(c, p, x, y, g); }, side(c, p, x, y, g) { _trim(c, p, x, y, g); } },
    // a striped sash, its end hanging
    sash: { at: 'chest',
      front(c, p, x, y, g) { const b = Math.min(g.belt, 4); for (let i = 0; i < g.w; i++) px(c, x + g.x0 + i, y + b, 1, 1, i % 2 ? '#e8dcc0' : p.accent); px(c, x - 1, y + b + 1, 2, 2, '#e8dcc0'); px(c, x - 1, y + b + 2, 2, 1, p.accent); },
      back(c, p, x, y, g) { const b = Math.min(g.belt, 4); for (let i = 0; i < g.w; i++) px(c, x + g.x0 + i, y + b, 1, 1, i % 2 ? '#e8dcc0' : p.accent); },
      side(c, p, x, y, g) { const b = Math.min(g.belt, 4); for (let i = 0; i < g.w; i++) px(c, x + g.x0 + i, y + b, 1, 1, i % 2 ? '#e8dcc0' : p.accent); px(c, x + 1, y + b + 1, 1, 2, '#e8dcc0'); } },
    buckle: { at: 'chest',
      front(c, p, x, y, g) { const b = Math.min(g.belt, 4); if (g.belt !== g.hem) px(c, x + g.x0, y + b, g.w, 1, sh(p.leather, -0.2)); px(c, x - 1, y + g.belt, 2, 1, BRZ); },
      side(c, p, x, y, g) { px(c, x + 1, y + g.belt, 1, 1, BRZ); } },
    // the broad collar of Egypt
    wide_collar: { at: 'chest',
      front(c, p, x, y, g) { for (let i = -3; i < 4; i++) px(c, x + i - (g.w > 6 ? 0 : i > 2 ? 1 : 0), y + g.sh, 1, 1, i % 2 ? COLLAR : G); px(c, x - 2, y + g.sh + 1, 5, 1, COLLAR); px(c, x, y + g.sh + 1, 1, 1, G); px(c, x - 1, y + g.sh + 2, 3, 1, G); },
      back(c, p, x, y, g) { px(c, x - 2, y + g.sh, 5, 1, COLLAR); px(c, x - 1, y + g.sh + 1, 3, 1, GD); },
      side(c, p, x, y, g) { px(c, x - 1, y + g.sh, 4, 1, COLLAR); px(c, x, y + g.sh + 1, 3, 1, G); } },
    torc: { at: 'chest',
      front(c, p, x, y, g) { px(c, x - 1, y + g.sh - 1, 1, 1, G); px(c, x + 1, y + g.sh - 1, 1, 1, G); px(c, x, y + g.sh, 1, 1, G); },
      back(c, p, x, y, g) { px(c, x - 1, y + g.sh - 1, 3, 1, GD); },
      side(c, p, x, y, g) { px(c, x, y + g.sh - 1, 2, 1, G); } },
    // a wolf's skin over his shoulders, its edge ragged, the tail down his back
    pelt: { at: 'chest',
      front(c, p, x, y, g) { const a = x + g.x0 - 1, w = g.w + 2; px(c, a, y + g.sh, 3, 2, FUR); px(c, a + w - 3, y + g.sh, 3, 2, FUR); px(c, a, y + g.sh, 3, 1, sh(FUR, 0.2)); px(c, a + w - 3, y + g.sh, 3, 1, sh(FUR, 0.2)); px(c, a, y + g.sh + 2, 1, 2, sh(FUR, -0.2)); px(c, a + w - 1, y + g.sh + 2, 1, 2, sh(FUR, -0.2)); px(c, x - 1, y + g.sh + 1, 3, 1, sh(FUR, -0.15)); } },
    // … and its head over his own, the ears up
    pelt_hood: { at: 'over',
      front(c, p, x, y, g) { px(c, x - 3, y + g.ht - 2, 7, 3, FUR); px(c, x - 3, y + g.ht + 1, 1, 4, sh(FUR, -0.15)); px(c, x + 3, y + g.ht + 1, 1, 4, sh(FUR, -0.15)); px(c, x - 2, y + g.ht - 2, 5, 1, sh(FUR, 0.2)); px(c, x - 3, y + g.ht - 3, 1, 1, FUR); px(c, x + 3, y + g.ht - 3, 1, 1, FUR); px(c, x - 1, y + g.ht, 1, 1, '#2a2018'); px(c, x + 1, y + g.ht, 1, 1, '#2a2018'); },
      back(c, p, x, y, g) { px(c, x - 3, y + g.ht - 1, 7, 4, FUR); px(c, x - 2, y + g.ht - 2, 5, 1, sh(FUR, 0.2)); px(c, x - 2, y + g.ht + 3, 5, 1, sh(FUR, -0.3)); px(c, x - 1, y + g.ht + 4, 3, 1, sh(FUR, -0.4)); [-3, 3].forEach(o => px(c, x + o, y + g.ht - 3, 1, 2, sh(FUR, -0.15))); px(c, x, y + g.ht - 1, 1, 4, sh(FUR, -0.2)); },
      side(c, p, x, y, g) { px(c, x - 3, y + g.ht - 2, 6, 3, FUR); px(c, x - 2, y + g.ht - 2, 4, 1, sh(FUR, 0.2)); px(c, x - 3, y + g.ht + 1, 2, 5, sh(FUR, -0.15)); px(c, x - 1, y + g.ht - 3, 1, 1, FUR); px(c, x + 3, y + g.ht, 1, 1, sh(FUR, -0.3)); px(c, x + 1, y + g.ht, 1, 1, '#2a2018'); } },
    bracers: { at: 'chest', front(c, p, x, y, g, e) { _wrists(c, x, y, g, e, sh(p.leather, 0.05)); }, back(c, p, x, y, g, e) { _wrists(c, x, y, g, e, sh(p.leather, -0.1)); } },
    armrings: { at: 'chest', front(c, p, x, y, g, e) { _rings(c, x, y, g, e, G); }, back(c, p, x, y, g, e) { _rings(c, x, y, g, e, GD); } },
    // his face: a beard, a moustache (a kit that has its own keeps it)
    beard: { at: 'face',
      front(c, p, x, y, g, e) { if (_shaven(e)) { const h = _beard(p, e); px(c, x - 2, y + g.ht + 4, 5, 1, h); px(c, x - 2, y + g.ht + 3, 1, 1, h); px(c, x + 2, y + g.ht + 3, 1, 1, h); } },
      side(c, p, x, y, g, e) { if (_shaven(e)) { const h = _beard(p, e); px(c, x, y + g.ht + 4, 3, 1, h); px(c, x, y + g.ht + 3, 1, 1, h); } } },
    moustache: { at: 'face',
      front(c, p, x, y, g, e) { if (_shaven(e)) { const h = _beard(p, e); px(c, x - 1, y + g.ht + 3, 3, 1, h); px(c, x - 1, y + g.ht + 4, 1, 1, h); px(c, x + 1, y + g.ht + 4, 1, 1, h); } },
      side(c, p, x, y, g, e) { if (_shaven(e)) px(c, x + 1, y + g.ht + 3, 2, 1, _beard(p, e)); } },
    // a gilded band round the helmet's brow, a stud at its middle
    brow: { at: 'over',
      front(c, p, x, y, g) { px(c, x - 3, y + g.ht, 7, 1, G); px(c, x - 3, y + g.ht, 1, 1, GD); px(c, x + 3, y + g.ht, 1, 1, GD); px(c, x, y + g.ht - 1, 1, 1, G); },
      back(c, p, x, y, g) { px(c, x - 3, y + g.ht, 7, 1, GD); },
      side(c, p, x, y, g) { px(c, x - 3, y + g.ht, 6, 1, G); px(c, x - 3, y + g.ht, 2, 1, GD); } },
    // a band tied round his wig, coloured, an elite's of gold with a lotus bud at the brow (a headcloth has its own)
    fillet: { at: 'over',
      front(c, p, x, y, g, e) { const k = e.tier > 2; px(c, x - 3, y + g.ht, 7, 1, k ? G : p.accent); if (k) { px(c, x, y + g.ht - 2, 1, 2, COLLAR); px(c, x, y + g.ht, 1, 1, '#f4ead0'); } },
      back(c, p, x, y, g, e) { px(c, x - 3, y + g.ht, 7, 1, e.tier > 2 ? GD : sh(p.accent, -0.15)); px(c, x, y + g.ht + 1, 1, 3, e.tier > 2 ? G : p.accent); },
      side(c, p, x, y, g, e) { const k = e.tier > 2; px(c, x - 3, y + g.ht, 6, 1, k ? G : p.accent); px(c, x - 4, y + g.ht + 1, 1, 2, k ? GD : sh(p.accent, -0.2)); if (k) px(c, x + 2, y + g.ht - 2, 1, 2, COLLAR); } },
    // the crest set across the helmet, from ear to ear (in place of the line's three feathers)
    crest_fan: { at: 'over',
      front(c, p, x, y, g, e) { if (e && e.f && e.f.q && e.f.q.fan < 3) { _fanTurned(c, p, x, y + g.ht, e.f.q.fan); return; } const k = p.crestColor || p.cloak, t = y + g.ht; px(c, x - 3, t - 6, 7, 2, k); px(c, x - 2, t - 7, 5, 1, sh(k, 0.15)); px(c, x - 4, t - 5, 1, 3, k); px(c, x + 4, t - 5, 1, 3, k); px(c, x - 3, t - 4, 1, 1, k); px(c, x + 3, t - 4, 1, 1, k); for (let i = -3; i < 4; i += 2) px(c, x + i, t - 6, 1, 2, sh(k, -0.22)); },
      back(c, p, x, y, g, e) { TOUCHES.crest_fan.front(c, p, x, y, g, e); },
      side(c, p, x, y, g) { const k = p.crestColor || p.cloak, t = y + g.ht; px(c, x - 1, t - 7, 2, 6, k); px(c, x - 1, t - 7, 2, 1, sh(k, 0.15)); px(c, x - 1, t - 6, 1, 5, sh(k, -0.22)); px(c, x - 1, t - 1, 2, 1, sh(p.helm, -0.3)); } },   // (edge on: narrow and tall)
    // one feather standing in his band or cap (a slinger wears neither)
    feather: { at: 'over',
      front(c, p, x, y, g, e) { if (e && e.list && e.list.includes('sling')) return; px(c, x + 2, y + g.ht - 2, 1, 3, '#d8d0bc'); px(c, x + 2, y + g.ht - 3, 1, 1, p.accent); },
      back(c, p, x, y, g, e) { if (e && e.list && e.list.includes('sling')) return; px(c, x - 2, y + g.ht - 2, 1, 3, '#d8d0bc'); px(c, x - 2, y + g.ht - 3, 1, 1, p.accent); },
      side(c, p, x, y, g, e) { if (e && e.list && e.list.includes('sling')) return; px(c, x - 2, y + g.ht - 2, 1, 3, '#d8d0bc'); px(c, x - 3, y + g.ht - 3, 1, 1, p.accent); } },
    greaves: { at: 'legs' }, emblem: { at: 'shield' },
  };
  TOUCHES.pelt.back = (c, p, x, y, g) => {
    const a = x + g.x0 - 1, w = g.w + 2;
    px(c, a, y + g.sh, w, 4, FUR); px(c, a, y + g.sh, w, 1, sh(FUR, 0.2)); px(c, x - 1, y + g.sh + 1, 2, 5, sh(FUR, -0.25));
    for (let i = 0; i < w; i += 2) px(c, a + i, y + g.sh + 4, 1, 1, sh(FUR, -0.15));
    px(c, x, y + g.sh + 6, 1, 2, sh(FUR, -0.35));
  };
  TOUCHES.pelt.side = (c, p, x, y, g) => { px(c, x + g.x0 - 1, y + g.sh, 4, 3, FUR); px(c, x + g.x0 - 1, y + g.sh, 4, 1, sh(FUR, 0.2)); px(c, x + g.x0 - 1, y + g.sh + 3, 2, 2, sh(FUR, -0.2)); };

  // (the cross-crest of a man turned from us: n px either side of its middle)
  function _fanTurned(c, p, x, t, n) { const k = p.crestColor || p.cloak; px(c, x - n, t - 7, n * 2 + 1, 1, sh(k, 0.15)); px(c, x - n - 1, t - 6, n * 2 + 3, 2, k); px(c, x - n - 1, t - 4, 1, 2, k); px(c, x + n + 1, t - 4, 1, 2, sh(k, -0.22)); px(c, x, t - 4, 1, 3, sh(k, -0.3)); }
  function _slant(c, x0, y0, x1, y1, col) { pxSeg(c, x0, y0, x1, y1, col); }
  const _armsShown = e => !(e.f && (e.f.arm === 'none' || (e.f.bow === 'drawn' && (e.cls === 'arc' || e.cls === 'bellybow'))));
  function _sleeve(c, p, x, y, g, e) { if (_armsShown(e)) { const s = sh(p.tunic, -0.08); px(c, x + g.x0 - 1, y + g.sh, 1, 2, s); px(c, x - g.x0, y + g.sh, 1, 2, s); } }
  const _down = e => e.f && e.f.arm === 'down' && _armsShown(e);
  function _wrists(c, x, y, g, e, col) { if (_down(e)) { px(c, x + g.x0 - 1, y + g.sh + 2, 1, 1, col); px(c, x - g.x0, y + g.sh + 2, 1, 1, col); } }
  function _rings(c, x, y, g, e, col) { if (_down(e)) { px(c, x + g.x0 - 1, y + g.sh + 1, 1, 1, col); px(c, x - g.x0, y + g.sh + 1, 1, 1, col); } }
  function _vest(c, p, x, y, g, col, neck) {
    px(c, x + g.x0, y + g.sh, g.w, 5, col); px(c, x + g.x0, y + g.sh + 4, g.w, 1, sh(col, -0.22));
    if (neck) { px(c, x, y + g.sh, 1, 2, sh(p.tunic, -0.1)); px(c, x + g.x0 + 1, y + g.sh + 1, 1, 1, p.accent); }
  }
  function _trim(c, p, x, y, g) { const a = p.accent; px(c, x + g.x0, y + g.hem - (g.belt === g.hem ? 1 : 0), g.w, 1, a); for (let i = 1; i < g.w; i += 2) px(c, x + g.x0 + i, y + g.hem - (g.belt === g.hem ? 1 : 0), 1, 1, sh(a, -0.3)); }
  const _beard = (p, e) => (e.list.includes('hair_limed') || e.cls === 'heavy' && e.kit === 'gaul' ? '#b0703a' : sh(_hair(p), 0.1));
  const _shaven = e => !e.list.some(n => /beard|moustache|^face_|mask/.test(n));

  // A shield's painting, by its shape: round ones a star about the boss, long ones a device above and below it.
  const LONG = /oval|long|narrow|board|plank|spara|oblong|hide$|full$/;
  /** The unit's own device on its shield, from the front or the side: cx, cy the shield's middle, h its height. */
  function emblem(c, p, name, cx, cy, h) {
    const col = /silver|bronze/.test(name) ? '#8a5e10' : G;
    if (LONG.test(name)) { if (h < 9) { px(c, cx, cy - 2, 1, 1, col); px(c, cx, cy + 2, 1, 1, col); return; } [-1, 1].forEach(s => [-1, 1].forEach(q => { px(c, cx + q, cy + s * 3, 1, 1, col); px(c, cx + q * 2, cy + s * 4 - (h < 13 ? s : 0), 1, 1, sh(col, -0.15)); })); return; }
    if (h < 7) { px(c, cx - 1, cy, 1, 1, col); px(c, cx + 1, cy, 1, 1, col); return; }
    if (h < 9) { [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(o => px(c, cx + o[0], cy + o[1], 1, 1, col)); return; }
    const a = h > 9 ? 1 : 0;   // (a shield of ten has its middle between two px)
    [[-2 - a, -2 - a], [2, -2 - a], [-2 - a, 2], [2, 2]].forEach(o => px(c, cx + o[0], cy + o[1], 1, 1, col));
  }

  const _memo = {};
  const AFOOT = ['folds', 'greaves', 'crest_fan', 'emblem', 'pteruges', 'trim'];   // (what a rider doesn't take from the heavy foot)
  /** What a man of this kit, class and tier wears: his touches' names, by the moment they are painted. */
  function worn(kit, cls, tier) {
    const k = kit + '|' + cls + '|' + tier;
    if (_memo[k]) return _memo[k];
    const c = cls === 'triarius' ? 'heavy' : cls === 'bellybow' ? 'arc' : cls;
    const T = UNIT_TIER_TOUCHES, K = T[kit] || T[UNIT_TIER_FAMILY[kit]] || T.any, rows = K[c] || (c === 'cav' ? (K.heavy || T.any.heavy).map(r => r.filter(n => !AFOOT.includes(n))) : T.any[c]), out = { cloth: [], face: [], chest: [], over: [], legs: [], shield: [] };
    if (rows) for (let t = 0; t < Math.min(3, tier); t++) rows[t].forEach(n => { if (!out[TOUCHES[n].at].includes(n)) out[TOUCHES[n].at].push(n); });
    return (_memo[k] = out);
  }
  /** Paints one moment's touches on a man: view 'front' | 'back' | 'side'. */
  function paint(at, view, kit, cls, tier, ctx, p, x, y, e) {
    if (!UnitSprites.v2 || !GEO[cls]) return;
    const bare = e.list.includes('torso_bare'), g = GEO[cls];
    if (at === 'chest' && tier > 2) {   // (an elite's belt and clasp gilded, under his shield and his arms)
      px(ctx, x + g.x0, y + g.belt, g.w, 1, G);
      if (view === 'front') px(ctx, x + g.x0 + 1, y + g.sh - (cls === 'heavy' || cls === 'triarius' ? 1 : 0), 2, 1, G);
    }
    worn(kit, cls, tier)[at].forEach(n => {
      if (n === 'fillet' && !e.list.includes('wig')) return;
      if (n === 'brow' && !e.list.some(w => /^(helm_|cap_tiara)/.test(w))) return;   // (no helmet to set it on)
      if (bare && /^(folds|sleeves|checks|trim|linen|leather_vest)$/.test(n)) return;
      const fn = TOUCHES[n][view];
      if (fn) fn(ctx, p, x, y, g, Object.assign({ cls, tier, kit }, e));
    });
  }
  /** A veteran's greaves, or null: { lit, mid } for the shins (bronze; the elite's gilded). */
  function greaves(kit, cls, tier) {
    if (!UnitSprites.v2 || !GEO[cls] || !worn(kit, cls, tier).legs.length) return null;
    return tier > 2 ? { lit: G, mid: '#c89a30' } : { lit: '#d0a050', mid: '#a87434' };
  }
  const shieldPainted = (kit, cls, tier) => UnitSprites.v2 && !!GEO[cls] && worn(kit, cls, tier).shield.length > 0;

  II.spriteTouches = Object.assign(II.spriteTouches || {}, { paint, greaves, emblem, shieldPainted, worn, TOUCHES });
})();
