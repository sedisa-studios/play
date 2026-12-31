/* ============================================================================
 * map3d-title.js — the front door on the 3D campaign map, PC only (docs/features/Implemented/campaign-map-3d-port.md, slice 7;
 * the user: the title and faction screens "3D as well for PC").
 *
 * The front door (front-door.js) moves the map with II.frontDoor.camera, in the 2D map's views ({ z, px, py }: its
 * zoom and pan). While the 3D map is up, this file answers for that camera: the same views, put to the 3D camera
 * (map3d-view.js doorView / setDoorView: the view's middle as the camera's target, its zoom as the distance that shows
 * it at that size), the 2D map's own view kept in step underneath (its zoom rules the names' and the chips' choices).
 *   - a glide: one smooth path from view to view (van Wijk & Nuij, as the 2D camera's), the camera moved each frame;
 *   - the drift: the title's slow flight along its path, the view moved each frame (no pictures to slide);
 *   - a dissolve: the 3D frame taken onto a canvas over the map, the world changed under it, the picture faded off;
 *   - the faction stage's hand: a drag moves the view, the wheel steps the 2D zoom ladder and glides there;
 *   - the 2D camera's pictures (paint, prepare, release) have nothing to do here; refreshWorld shows a changed world.
 * The pure view sums (viewAt, wideView, titleZ, tableBox, mapBox) stay the 2D camera's. With the 3D map not up (not
 * asked for, no WebGL 2, failed), every call goes to the 2D camera as before.
 * Loads after front-door-camera.js, before front-door.js (index.html only).
 * ==========================================================================*/
(function () {
  'use strict';
  const C = II.frontDoor && II.frontDoor.camera, V = II.map3d;
  if (!C || !V || !V.supported()) return;   // (not asked yet is fine: the setting can turn the 3D map on at the door)
  const D = Object.assign({}, C);                           // the 2D camera's own
  const on = () => V.up();
  const HAND_Z = [MAP_MIN_ZOOM, 2.6];                       // the faction stage's hand: the whole world … short of the towns

  // what is placed by the view (the faction stage's pins), placed again just after the 3D frame that shows a new view
  // (II.map.toScreen reads the frame drawn: placed at once, a pin trails the camera by a frame)
  const after = [];
  let _moved = false;
  const afterView = () => { _moved = true; };
  V.onFrame(() => { if (_moved && on()) { _moved = false; after.forEach(fn => fn()); } });
  function view() { return on() ? V.doorView() : D.view(); }
  function setView(v) { D.setView(v); if (on()) V.setDoorView(v); }

  // ── a glide: van Wijk & Nuij's smooth zoom and pan (as front-door-camera.js), p = [ux, uy, w] ──
  const RHO = Math.SQRT2;
  const cosh = x => (Math.exp(x) + Math.exp(-x)) / 2, sinh = x => (Math.exp(x) - Math.exp(-x)) / 2, tanh = x => { const e = Math.exp(2 * x); return (e - 1) / (e + 1); };
  function zoomPath(p0, p1) {
    const ux0 = p0[0], uy0 = p0[1], w0 = p0[2], ux1 = p1[0], uy1 = p1[1], w1 = p1[2], dx = ux1 - ux0, dy = uy1 - uy0, d2 = dx * dx + dy * dy;
    if (d2 < 1e-12) { const S = Math.log(w1 / w0) / RHO; return { S: Math.abs(S) || 1e-6, at: t => [ux0 + t * dx, uy0 + t * dy, w0 * Math.exp(RHO * t * S)] }; }
    const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + RHO ** 4 * d2) / (2 * w0 * RHO * RHO * d1), b1 = (w1 * w1 - w0 * w0 - RHO ** 4 * d2) / (2 * w1 * RHO * RHO * d1);
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (r1 - r0) / RHO;
    return { S, at: t => { const s = t * S, c0 = cosh(r0), u = w0 / (RHO * RHO * d1) * (c0 * tanh(RHO * s + r0) - sinh(r0)); return [ux0 + u * dx, uy0 + u * dy, w0 * c0 / cosh(RHO * s + r0)]; } };
  }
  const toP = v => [(mapW / 2 - v.px) / v.z, (mapH / 2 - v.py) / v.z, mapW / v.z];
  const fromP = p => { const z = mapW / p[2]; return { z, px: mapW / 2 - p[0] * z, py: mapH / 2 - p[1] * z }; };
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let _glide = 0;
  function stopGlide() { if (!on()) return D.stopGlide(); cancelAnimationFrame(_glide); _glide = 0; }
  // ms a length, or null for the path's own (bounded), as the 2D camera's: a faction picked flies there, out and in
  function glide(to, ms, done) {
    if (!on()) return D.glide(to, ms, done);
    stopGlide(); stopDrift();
    const path = zoomPath(toP(view()), toP(to)), T = ms || Math.max(1400, Math.min(3600, Math.abs(path.S) * 1000 * 1.15));
    // (the clock starts on the move's first frame, as the 2D camera's)
    let t0 = 0;
    const step = now => {
      if (!t0) t0 = now;
      const u = Math.max(0, Math.min(1, (now - t0) / T));
      setView(u < 1 ? fromP(path.at(ease(u))) : to);
      afterView();
      if (u < 1) _glide = requestAnimationFrame(step);
      else { _glide = 0; if (done) done(); }
    };
    _glide = requestAnimationFrame(step);
  }

  // ── the drift: the title's flight, the view along its path at its speed (map units a second) ──
  // The 2D camera's drift is one picture of the whole flight (up to 42 MP: ~1.5 s and ~170 MB), made only where the 2D
  // map shows it (no 3D, or the 3D map fallen back to 2D)
  const drift = { viewOf: null, total: 0, speed: 0, s: 0, raf: 0, last: 0 };
  let _dWant = null;
  const ensureD = () => { if (_dWant) { const a = _dWant; _dWant = null; D.buildDrift(...a); } };
  function buildDrift(viewOf, total, speed) {
    if (on()) _dWant = [viewOf, total, speed]; else { _dWant = null; D.buildDrift(viewOf, total, speed); }
    drift.viewOf = viewOf; drift.total = total; drift.speed = speed; drift.s = 0;
  }
  function stopDrift() { D.stopDrift(); cancelAnimationFrame(drift.raf); drift.raf = 0; }
  function startDrift() {
    if (!on()) { ensureD(); return D.startDrift(); }
    if (!drift.viewOf) return;
    stopDrift();
    drift.last = performance.now();
    const step = now => {
      drift.s += drift.speed * Math.min(0.1, (now - drift.last) / 1000); drift.last = now;
      setView(driftView()); afterView();
      drift.raf = requestAnimationFrame(step);
    };
    drift.raf = requestAnimationFrame(step);
  }
  function driftView() {
    if (!on() || !drift.viewOf) { ensureD(); return D.driftView(); }
    return drift.viewOf(((drift.s % drift.total) + drift.total) % drift.total);
  }

  // ── a dissolve: the frame before over the world after, faded off ──
  // (change may give a promise: the picture stands till it is kept, and the new land is painted; → a promise of it beginning to go)
  function dissolve(change, ms) {
    if (!on()) return D.dissolve(change, ms);
    return new Promise(shown => V.snapshot(async pic => {
      // (the map not drawn meanwhile: nobody sees it, and each frame of it had held the change up)
      M3.veiled = !!pic;
      try { await change(); } catch (e) { console.error('the change under a dissolve', e); } finally { M3.veiled = false; }
      afterView();
      if (!pic) { shown(); return; }
      await V.landIn(700);
      shown();
      pic.style.transition = 'opacity ' + Math.max(1, ms || 1) + 'ms ease';
      requestAnimationFrame(() => requestAnimationFrame(() => { pic.style.opacity = '0'; }));
      setTimeout(() => pic.remove(), Math.max(1, ms || 1) + 60);
    }));
  }

  // ── the faction stage's hand ──
  let _hand = false, _wheel = 0;
  function hand(onOff) { D.hand(onOff); _hand = !!onOff; _wheel = 0; }
  function centreView(cx, cy, z) { return C.viewAt(cx, cy, z, mapW / 2, mapH / 2); }
  function panBy(dx, dy) {
    if (!on()) return D.panBy(dx, dy);
    stopGlide();
    const v = view(), nv = { z: v.z, px: v.px + dx, py: v.py + dy };
    setView(centreView((mapW / 2 - nv.px) / nv.z, (mapH / 2 - nv.py) / nv.z, nv.z));
    afterView();
  }
  function panEnd() { if (!on()) return D.panEnd(); }
  function zoomAt(sx, sy, delta) {
    if (!on()) return D.zoomAt(sx, sy, delta);
    _wheel += delta;
    const steps = Math.trunc(_wheel / MAP_WHEEL_STEP_THRESHOLD);
    if (!steps) return;
    _wheel -= steps * MAP_WHEEL_STEP_THRESHOLD;
    const v = view(), z = Math.max(HAND_Z[0], Math.min(HAND_Z[1], stepZoomFromLevel(v.z, -steps)));
    if (Math.abs(z - v.z) < 1e-6) return;
    const mx = (sx - v.px) / v.z, my = (sy - v.py) / v.z, px = sx - mx * z, py = sy - my * z;
    glide(centreView((mapW / 2 - px) / z, (mapH / 2 - py) / z, z), 220);
  }

  Object.assign(C, {
    view, setView, glide, stopGlide, dissolve, buildDrift, startDrift, stopDrift, driftView, hand, panBy, panEnd, zoomAt,
    paint(v) { if (!on()) return D.paint(v); if (v) setView(v); afterView(); },
    // (the world changed under a dissolve: shown at once, not at the twice-a-second look at the campaign, map3d-view.js;
    // under the black, all of it: worldNow)
    refreshWorld() { if (!on()) return D.refreshWorld(); if (!II.frontDoor.covered()) M3.life.sync(); },
    prepare(v) { if (!on()) return D.prepare(v); if (II.frontDoor.covered()) V.comingTo(v); },
    release() { return D.release(); },
    moving: () => (on() ? !!_glide : D.moving()),
    onView(fn) { after.push(fn); D.onView(fn); },
  });
})();
