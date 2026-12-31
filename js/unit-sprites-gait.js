/* ============================================================================
 * unit-sprites-gait.js — how the foot walk and run (II.spriteGait; docs/features/unit-sprites-v2.md, "The gaits").
 *
 * A step is worked out, not listed: each foot is set down ahead, goes back along the ground under him and is carried
 * forward again through the air, the knee between bending as it must (`legs`, painted for unit-sprites-parts.js _legs).
 * A walk of eight pictures and a run of six in place of four and two: 'walk0', 'walk0b' … and 'mf_run0', 'mf_run0b',
 * 'mf_run0c' …; the routers' run0 … the same. Seen from the front and behind: `step`, read by unit-sprites-views.js.
 *
 * WALK8, RUN6, ROUT6, GAL8 …: the frames in their order, for whoever counts them (battle-rts-dress.js, battle-render.js).
 * Load order: after unit-sprites-parts.js, before unit-sprites.js.
 * ==========================================================================*/
(function () {
  'use strict';

  // duty: how much of the stride a foot is on the ground; reach: how far ahead and behind; lift: how high it is carried;
  // up: his body's rise, picture by picture
  const GAITS = {
    walk: { n: 8, duty: 0.52, reach: 4, lift: 1.7, up: [0, -1, -1, 0, 0, -1, -1, 0] },
    run:  { n: 6, duty: 0.34, reach: 5.2, lift: 2.4, up: [0, -1, -1, 0, -1, -1] },
  };
  const WALK8 = ['walk0', 'walk0b', 'walk1', 'walk1b', 'walk2', 'walk2b', 'walk3', 'walk3b'];
  const six = (a, b) => [a, a + 'b', a + 'c', b, b + 'b', b + 'c'];
  const RUN6 = six('mf_run0', 'mf_run1'), ROUT6 = six('run0', 'run1');

  const _with = (P, kind, i) => {
    const g = { kind, ph: i / GAITS[kind].n }, up = GAITS[kind].up[i], Q = Object.assign({}, P, { gait: g, up });
    if (P.L) Q.L = Object.assign({}, P.L, { gait: g, up });
    return Q;
  };
  // (UnitSprites.v2 off: the poses before, _poseOf reads them by the same names — kept as `was`)
  WALK8.forEach((f, i) => { const P = POSES[f.slice(0, 5)]; POSES[f] = _with(P.was || P, 'walk', i); POSES[f].was = P.was || P; if (f.length > 5) _MEL_STD[f] = 'carry'; });
  [[RUN6, 'mf_run0', 'mf_run1'], [ROUT6, 'run0', 'run1']].forEach(([L, a, b]) => {
    const A = POSES[a], B = POSES[b];
    L.forEach((f, i) => { const P = i < 3 ? A : B; POSES[f] = _with(P, 'run', i); POSES[f].was = P; });
  });
  const more = L => L.filter(f => /[bc]$/.test(f));
  ['heavy', 'light', 'arc', 'triarius', 'bellybow'].forEach(c => { FRAMES[c] = FRAMES[c].concat(more(WALK8), more(ROUT6)); });
  FRAMES_V3.foot = FRAMES_V3.foot.concat(more(RUN6));

  // Where a foot is at `u` of its stride: [ahead of him, off the ground, carried (0–1) or null on the ground].
  function _foot(G, u) {
    u = (u % 1 + 1) % 1;
    if (u < G.duty) return [G.reach * (1 - 2 * u / G.duty), 0, null];
    const s = (u - G.duty) / (1 - G.duty), e = s * s * (3 - 2 * s);
    return [G.reach * (2 * e - 1), G.lift * Math.sin(Math.PI * Math.pow(s, 0.8)), s];
  }
  function _bar(ctx, x0, y0, x1, y1, w, c) { for (let k = 0; k < w; k++) pxSeg(ctx, x0 + k, y0, x1 + k, y1, c); if (Math.abs(x1 - x0) > Math.abs(y1 - y0)) pxSeg(ctx, x0, y0 + 1, x1, y1 + 1, c); }

  let _at = null;   // (the leg's rows, kept for the trousers painted over it)
  /** His two legs in stride, from the hip's row `top` to the ground's `bottom`; footH 0: his trousers over them. */
  function legs(ctx, x, top, bottom, footH, col, foot, pose) {
    const G = GAITS[pose.gait.kind], ph = pose.gait.ph, over = !footH;
    if (!over) _at = { top: top + Math.min(0, pose.up || 0), bottom, footH };
    const A = _at, lean = pose.lean > 1 ? 1 : 0, L = (A.bottom - A.footH - A.top) / 2 + 0.3;
    for (let i = 0; i < 2; i++) {                                    // the far leg, in shade, then the near one
      const f = _foot(G, ph + (i ? 0 : 0.5)), hx = x - (i ? 1 : 0) + lean, hy = A.top;
      const ax = x - 1 + Math.round(f[0]) + (i ? 0 : 1), ay = A.bottom - A.footH - Math.round(f[1]);
      const dx = ax - hx, dy = ay - hy, d = Math.hypot(dx, dy) || 1, h = d < 2 * L ? Math.min(3, Math.sqrt(L * L - d * d / 4)) : 0;
      const kx = Math.round(hx + dx / 2 + dy / d * h), ky = Math.round(hy + dy / 2 - dx / d * h), c = i ? col : lighten(col, -0.24);
      _bar(ctx, hx, hy, kx, ky, 2, c);
      if (over) { px(ctx, kx, ky, 2, 2, c); continue; }
      _bar(ctx, kx, ky, ax, ay, 2, c);
      const S = pose.shins || _shin;
      if (S) { _bar(ctx, Math.round((kx + ax) / 2), Math.round((ky + ay) / 2), ax, ay, 2, S.mid); pxSeg(ctx, Math.round((kx + ax) / 2) + 1, Math.round((ky + ay) / 2), ax + 1, ay, S.lit); }
      const fc = i ? foot : lighten(foot, -0.2);
      // (a foot leaving the ground hangs by its toes behind him; else flat, a px longer ahead)
      if (f[2] != null && f[2] < 0.45 && f[1] > 0.7) { px(ctx, ax - 1, ay + 1, 2, footH, fc); px(ctx, ax, ay + 1, 2, 1, fc); }
      else px(ctx, ax, ay + 1, 3, footH, fc);
    }
  }

  // From the front or behind, picture by picture: [his right foot's lift on the viewer's left, his left's, his body's
  // rise, its sway]. A foot carried forward is raised; the one set down ahead stands a row lower than the other.
  const STEPS = {
    walk: [[0, 1, 0, -1], [0, 2, -1, -1], [0, 2, -1, 0], [0, 1, 0, 0], [1, 0, 0, 1], [2, 0, -1, 1], [2, 0, -1, 0], [1, 0, 0, 0]],
    run: [[0, 1, 0, -1], [0, 3, -1, 0], [0, 2, -1, 0], [1, 0, 0, 1], [3, 0, -1, 0], [2, 0, -1, 0]],
  };
  const step = (kind, i) => STEPS[kind][i];

  II.spriteGait = Object.assign(II.spriteGait || {}, { legs, step, WALK8, RUN6, ROUT6, GAITS });
})();
