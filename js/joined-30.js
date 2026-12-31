// js/touch-input.js
/* ============================================================================
 * touch-input.js — touch/gesture layer for the mobile/tablet build.
 *
 * Active ONLY when document.body carries .is-touch-build (set in mobile.html).
 * It drives the EXISTING, already-hoisted map logic in map.js rather
 * than reimplementing any pan/zoom/selection math:
 *   • one-finger drag  → pan      (mutates window.mapPanX/Y, like the mouse path)
 *   • one-finger tap   → select   (dispatches a synthetic 'click' on the canvas,
 *                                   so the existing map.js click handler runs)
 *   • double tap       → zoom/rst (a synthetic 'click' for the second tap, then 'dblclick')
 *   • two-finger pinch → zoom     (feeds bumpZoomAtScreen a synthesized wheel)
 *   • two-finger drag  → pan
 *
 * Public surface: II.touch.
 * ==========================================================================*/
(function () {
  if (!document.body.classList.contains('is-touch-build')) return;

  const mapCanvas  = document.getElementById('mapcanvas');

  // ── Tuning (all in CSS pixels / milliseconds; tweak freely) ──────────────
  const TAP_MOVE_PX      = 8;    // total travel under this = a tap, not a drag
  const PAN_MOVE_PX      = 4;    // travel over this marks the gesture as a pan
  const DBLTAP_MS        = 300;  // max gap between two taps to count as double
  const DBLTAP_PX        = 30;   // max distance between two taps
  const PINCH_WHEEL_GAIN = 6.0;  // pinch-distance px → synthesized wheel delta
  const PINCH_MIN_PX     = 0.5;  // ignore pinch jitter below this

  // ── Gesture state ────────────────────────────────────────────────────────
  let mode = 'none';            // 'none' | 'pan' | 'pinch'
  let panLastX = 0, panLastY = 0;
  let startX = 0, startY = 0;
  let moved = false;
  let pinchDist = 0;
  let lastTapTime = 0, lastTapX = 0, lastTapY = 0;

  function mid(a, b)  { return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; }
  function dist(a, b) { return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }

  function dispatchMouse(type, el, clientX, clientY) {
    el.dispatchEvent(new MouseEvent(type, {
      clientX, clientY, bubbles: true, cancelable: true, view: window
    }));
  }

  function applyPan(dx, dy) {
    window.mapPanX += dx;
    window.mapPanY += dy;
    if (typeof clampPan === 'function') clampPan();
    if (typeof syncMapViewTargets === 'function') syncMapViewTargets();
  }

  // ── Map canvas ───────────────────────────────────────────────────────────
  if (mapCanvas) {
    mapCanvas.addEventListener('touchstart', function (e) {
      if (typeof cancelMapZoomAnimation === 'function') cancelMapZoomAnimation();
      if (e.touches.length === 1) {
        const t = e.touches[0];
        mode = 'pan';
        moved = false;
        window._didPan = false;
        startX = panLastX = t.clientX;
        startY = panLastY = t.clientY;
      } else if (e.touches.length === 2) {
        mode = 'pinch';
        moved = true;                       // a two-finger gesture is never a tap
        pinchDist = dist(e.touches[0], e.touches[1]);
        const m = mid(e.touches[0], e.touches[1]);
        panLastX = m.x; panLastY = m.y;
      }
      e.preventDefault();
    }, { passive: false });

    mapCanvas.addEventListener('touchmove', function (e) {
      if (mode === 'pan' && e.touches.length === 1) {
        const t = e.touches[0];
        if (Math.abs(t.clientX - startX) > PAN_MOVE_PX ||
            Math.abs(t.clientY - startY) > PAN_MOVE_PX) {
          moved = true;
          window._didPan = true;
        }
        applyPan(t.clientX - panLastX, t.clientY - panLastY);
        panLastX = t.clientX; panLastY = t.clientY;
        // view-only pan: blit the cache (drawMapPan) instead of a full re-render
        if (typeof drawMapPan === 'function') drawMapPan();
        else if (typeof drawMap === 'function') drawMap();
      } else if (mode === 'pinch' && e.touches.length === 2) {
        const newDist = dist(e.touches[0], e.touches[1]);
        const m = mid(e.touches[0], e.touches[1]);
        // NOTE: do NOT call applyPan here — its syncMapViewTargets() resets
        // mapZoomTarget back to the current zoom every move, which cancels the
        // zoom animation. bumpZoomAtScreen owns the zoom + focal pan + redraw.
        if (pinchDist > 0 && Math.abs(newDist - pinchDist) > PINCH_MIN_PX &&
            typeof bumpZoomAtScreen === 'function') {
          const bounds = mapCanvas.getBoundingClientRect();
          const sx = (m.x - bounds.left) * (window.mapW / bounds.width);
          const sy = (m.y - bounds.top)  * (window.mapH / bounds.height);
          // pinch-out (distance grows) → negative deltaY → zoom in (matches wheel-up)
          bumpZoomAtScreen(sx, sy, (pinchDist - newDist) * PINCH_WHEEL_GAIN, 0);
        }
        pinchDist = newDist;
        panLastX = m.x; panLastY = m.y;
      }
      e.preventDefault();
    }, { passive: false });

    mapCanvas.addEventListener('touchend', function (e) {
      // Lifting one finger of a pinch → keep panning with the remaining finger.
      if (mode === 'pinch' && e.touches.length === 1) {
        const t = e.touches[0];
        mode = 'pan'; moved = true;
        panLastX = t.clientX; panLastY = t.clientY;
        e.preventDefault();
        return;
      }
      if (e.touches.length === 0) {
        if (mode === 'pan' && !moved) {
          const t = e.changedTouches && e.changedTouches[0];
          // a unit's sheet open: the tap closes it, and gives no order (the user, 2026-12-14 — its × is gone, and this
          // canvas's touches never reach the sheet's own mousedown)
          if (t && document.body.classList.contains('show-unit-stat-panel') && typeof closeUnitStatPanel === 'function') {
            closeUnitStatPanel();
            lastTapTime = 0;
          } else if (t) {
            const now = Date.now();
            const isDouble = (now - lastTapTime) < DBLTAP_MS &&
                             Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY) < DBLTAP_PX;
            if (isDouble) {
              // the second tap is a tap too, then the double tap (a mouse's click, click, dblclick)
              dispatchMouse('click', mapCanvas, t.clientX, t.clientY);
              dispatchMouse('dblclick', mapCanvas, t.clientX, t.clientY);
              lastTapTime = 0;              // consume so a 3rd tap starts fresh
            } else {
              dispatchMouse('click', mapCanvas, t.clientX, t.clientY);
              lastTapTime = now; lastTapX = t.clientX; lastTapY = t.clientY;
            }
          }
        }
        mode = 'none';
      }
      e.preventDefault();
    }, { passive: false });

    mapCanvas.addEventListener('touchcancel', function () {
      mode = 'none'; moved = false; window._didPan = false;
    });
  }

  // ── Public surface ───────────────────────────────────────────────────────
  window.II = window.II || {};
  II.touch = Object.assign(II.touch || {}, {
    enabled: true,
    tuning: { TAP_MOVE_PX, PAN_MOVE_PX, DBLTAP_MS, DBLTAP_PX, PINCH_WHEEL_GAIN }
  });
})();

;
// js/mobile-ui.js
/* ============================================================================
 * mobile-ui.js — behaviour layer for the mobile/tablet build (mobile.html only).
 *
 * Active ONLY when document.body carries .is-touch-build. Adds touch-native
 * affordances on top of the existing UI without changing any game logic:
 *   • Long-press → tooltip bridge (hover-only tooltips never fire on touch, so
 *     a long press synthesizes the mouse-enter their own handlers listen for)
 *
 * Later phases grow this file with drawer / bottom-sheet open-close behaviour.
 * Public surface: II.mobileUI.
 * ==========================================================================*/
(function () {
  if (!document.body.classList.contains('is-touch-build')) return;

  /* ── Long-press → tooltip bridge ────────────────────────────────────────────
     Many panels reveal info via mouseenter/mouseleave (e.g. topbar .tstat--tip, unit
     rows). Those never fire on touch. On a stationary long press over such an
     element, synthesize the mouse-enter; dismiss on release or if the finger
     moves (i.e. a scroll/drag, not a press). The map canvas handles its own
     touches in touch-input.js and has no tooltip targets here. */
  const LONGPRESS_MS = 450;
  // .tstat--tip is handled by setupTopbarStatTaps (single-tap toggle) instead, so it's
  // not in this long-press selector — otherwise the two would fight.
  const TIP_SELECTOR = '.bhud__row, .cab-card, [data-tip], [title]';
  let lpTimer = null, lpTarget = null;

  function fireMouse(el, type) {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
  }
  function cancelLongPress() {
    if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
  }
  function dismissTip() {
    cancelLongPress();
    if (lpTarget) {
      fireMouse(lpTarget, 'mouseleave');
      fireMouse(lpTarget, 'mouseout');
      lpTarget = null;
    }
  }
  function onTouchStart(e) {
    if (e.touches && e.touches.length !== 1) { cancelLongPress(); return; }
    const target = e.target.closest && e.target.closest(TIP_SELECTOR);
    if (!target) return;
    dismissTip();
    lpTarget = target;
    lpTimer = setTimeout(() => {
      if (!lpTarget) return;
      fireMouse(lpTarget, 'mouseover');
      fireMouse(lpTarget, 'mouseenter');
    }, LONGPRESS_MS);
  }

  document.addEventListener('touchstart',  onTouchStart, { passive: true });
  document.addEventListener('touchmove',   cancelLongPress, { passive: true });
  document.addEventListener('touchend',    dismissTip, { passive: true });
  document.addEventListener('touchcancel', dismissTip, { passive: true });

  /* ── Army-nav × closes only the nav, not the dock ──────────────────────────
     The game's #army-nav-close handler runs _closeArmyNav(), which also removes
     show-army-bar (hiding the dock). On mobile we want closing the nav to leave
     the dock open, so intercept the click in the capture phase and just hide the
     nav. */
  function setupArmyNavClose() {
    const x = document.getElementById('army-nav-close');
    if (!x || x.dataset.mNavOnly) return;
    x.dataset.mNavOnly = '1';
    x.addEventListener('click', (e) => {
      e.stopImmediatePropagation();   // block the game's handler (which hides the dock too)
      document.body.classList.remove('show-army-nav');
      const nav = document.getElementById('army-nav-sidebar');
      if (nav) nav.setAttribute('aria-hidden', 'true');
    }, true);   // capture: runs before the game's bubble listener
  }

  // (The dock's combat targets used to move into a popup here; since slice 1 of the campaign UI
  // rework, attacks are ordered on the map — a tap on a red city — on every build.)

  /* ── Topbar stats: one-tap tooltips ─────────────────────────────────────────
     Stats that carry a hover tooltip are .tstat--tip (the realm's season and every
     figure: topbar.js). On touch those hovers never fire, so a SINGLE TAP reveals
     the detail (tap again, or tap away, to dismiss); m-has-tip lights the figure
     while it is pressed (mobile.css). Any future .tstat--tip stat is covered. */
  function setupTopbarStatTaps() {
    const bar = document.getElementById('topbar');
    if (!bar) return;
    let any = false;
    bar.querySelectorAll('.tstat--tip').forEach(stat => { stat.classList.add('m-has-tip'); any = true; });
    if (!any) return;

    let open = null, sx = 0, sy = 0, moved = false;
    const hide = () => { if (open) { fireMouse(open, 'mouseleave'); fireMouse(open, 'mouseout'); open = null; } };
    bar.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) { moved = true; return; }
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; moved = false;
    }, { passive: true });
    bar.addEventListener('touchmove', (e) => {
      if (Math.abs(e.touches[0].clientX - sx) > 8 || Math.abs(e.touches[0].clientY - sy) > 8) moved = true;
    }, { passive: true });
    bar.addEventListener('touchend', (e) => {
      if (moved) return;
      const stat = e.target.closest('.m-has-tip');
      if (!stat) { hide(); return; }
      if (open === stat) { hide(); return; }   // tap again closes
      hide();
      fireMouse(stat, 'mouseover'); fireMouse(stat, 'mouseenter');
      open = stat;
    }, { passive: true });
    document.addEventListener('touchend', (e) => {
      if (open && !bar.contains(e.target)) hide();
    }, { passive: true });
  }

  // (Income merged into Treasury used to be done here; since 8c the topbar itself
  // shows income as the treasury's trend line on every build.)

  /* ── The phone's Back (Android) ─────────────────────────────────────────────
     The app's MainActivity hands Android's Back to back() and leaves the app only when it
     answers false. The game answers as Esc does: the topmost panel closes, or the selection
     clears. With nothing to close in a campaign the Main Menu opens, so Back never drops a
     campaign; a battle holds it; at the title with nothing open it answers false. */
  function back() {
    if (typeof G !== 'undefined' && G.phase === 'battle') return true;
    const nav = II.nav;
    // Custom Battle (battle-sandbox.html: no nav layers, no Main Menu): Back is its ‹ Title (bug list P8)
    if (!nav) {
      const title = document.querySelector('.cb-back');
      if (title) { title.click(); return true; }
      return false;
    }
    const before = nav ? nav.layerStack().length : 0;
    const picked = typeof G !== 'undefined' && !!(G.selected || G.selectedArmy);
    if (nav) nav.closeTopmost();
    if ((nav && nav.layerStack().length < before) || picked) return true;
    if (document.body.classList.contains('at-title-screen')) return false;
    if (II.mainMenu) II.mainMenu.open();
    return true;
  }

  // ── Init ───────────────────────────────────────────────────────────────────
  function init() {
    setupArmyNavClose();
    setupTopbarStatTaps();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.II = window.II || {};
  II.mobileUI = Object.assign(II.mobileUI || {}, { dismissTip, back });
})();

;
