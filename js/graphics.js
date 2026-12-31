// ── The player's graphics choices ────────────────────────────────────────────
// Settings › Graphics (main-menu.js; docs/features/Implemented/graphics-settings.md): what the campaign map shows
// of its life and its trees, and how many frames a second the maps and battles draw at most. Kept on
// the device (localStorage ii_graphics), everything on at first. The page's other rows keep their own
// keys: the map in 3D (map3d-view.js), its anti-aliasing (map3d-aa.js), the map's animation
// (map-fx.js), which stops all that moves whatever is chosen here.
// What tells the player something is no choice here and always shows: the armies, the fleets and their
// marches, the sieges and blockades, the smoke of a town near revolt, the war's marks.
// Loads after utils.js; map-fx.js and the map3d files read it as they draw.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const KEY = 'ii_graphics';
  const FIRST = { trees: 'all', animals: true, trade: true, people: true, clouds: true, fps: 0 };
  // the 2D map's living layers (map-fx.js features) each choice stands for
  const LAYERS = { animals: ['wildlife'], trade: ['caravans', 'sea'] };
  const _v = Object.assign({}, FIRST);
  try {
    const was = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    Object.keys(FIRST).forEach(k => { if (typeof was[k] === typeof FIRST[k]) _v[k] = was[k]; });
  } catch (e) { /* storage off, or not ours: everything on */ }

  function set(k, v) {
    if (!(k in FIRST) || _v[k] === v) return;
    _v[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(_v)); } catch (e) { /* not kept */ }
    if (LAYERS[k] && II.mapFx) LAYERS[k].forEach(f => II.mapFx.setFeature(f, v));
    if (k === 'trees' && window.M3 && M3.life && M3.life.retree) M3.life.retree();
  }

  /** A loop's frame limit: → a function that says, each animation frame, whether this one is drawn. */
  function limiter() {
    let next = 0;
    return now => {
      if (!_v.fps) return true;
      const step = 1000 / _v.fps;
      if (now < next - 2) return false;                // (2 ms: a screen a hair faster than the limit still draws each)
      next = now < next || now - next > step ? now + step : next + step;
      return true;
    };
  }

  II.graphics = Object.assign(II.graphics || {}, {
    get: k => _v[k],
    set,
    limiter,
    /** The 2D map's layers the player has turned off (map-fx.js, as it loads). */
    layersOff: () => Object.keys(LAYERS).filter(k => !_v[k]).reduce((a, k) => a.concat(LAYERS[k]), []),
  });
})();
