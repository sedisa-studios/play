// ── The cards that want an answer, moved off what you want to see (the user, 2026-12-20) ─────
// An event's card (and the dispatches, councils and crises that share it), the conquest's choice and the council's
// sitting: dragged by the top, kept on the screen. Round the card the map answers the mouse and the fingers — dragged,
// turned (the 3D map's right-drag), zoomed — but a click gives nothing: no order, no town opened, till the answer.
// The overlay under the card still takes every press (so nothing else on the screen works under it) and hands the map
// its own events; the keys (WASD) reach the map already.
//
// A card stays where it was put while one follows another; the next time it opens it stands in its own place.
// Looks: dialogs.css (the grips, --mv-x / --mv-y). No public surface.
(function () {
  const KINDS = [
    { screen: '#eventscreen', card: '#eventbox', grip: '.ev-plate, .ek-band' },
    { screen: '#settlement-modal', card: '.occ-card', grip: '.occ-hero' },
    { screen: '#pol-overlay[data-kind="dialog"]', card: '#pol-card', grip: '.ev-plate, .ii-modal__head' },
  ];
  const DRAG = 4, KEEP = 90;                       // px before a press is a drag; how much of the grip stays in the window
  const PINCH = 6;                                 // a pinch's px → the wheel's (touch-input.js)

  // ── the card ──
  const _at = new WeakMap();                       // card → [x, y], in its own (zoomed) px
  function put(card, x, y) {
    if (x || y) _at.set(card, [x, y]); else _at.delete(card);
    card.style.setProperty('--mv-x', x + 'px');
    card.style.setProperty('--mv-y', y + 'px');
  }
  // the screen px a px of the card's own makes (its zooms, its parents')
  function scaleOf(card) {
    const [x, y] = _at.get(card) || [0, 0], l = card.getBoundingClientRect().left;
    card.style.setProperty('--mv-x', (x + 100) + 'px');
    const k = (card.getBoundingClientRect().left - l) / 100;
    card.style.setProperty('--mv-x', x + 'px');
    put(card, x, y);
    return k || 1;
  }
  // its grip kept within reach: how far a grip standing at `g` has to come back
  const back = g => [g.right < KEEP ? KEEP - g.right : g.left > innerWidth - KEEP ? innerWidth - KEEP - g.left : 0,
    g.top < 0 ? -g.top : g.bottom > innerHeight ? innerHeight - g.bottom : 0];
  function keepIn(card, grip, k) {
    const [dx, dy] = back(grip.getBoundingClientRect()), [x, y] = _at.get(card) || [0, 0];
    if (dx || dy) put(card, x + dx / k, y + dy / k);
  }
  let _drag = null;
  function dragStart(e, card, grip) {
    const [x, y] = _at.get(card) || [0, 0];
    _drag = { id: e.pointerId, card, grip, x, y, x0: e.clientX, y0: e.clientY, k: 0 };
  }
  // (the page is read once, as the drag begins, and the card's place set once a move: read after each write, it was laid
  // out again every time. In whole px of the screen: the card is slid as it was painted, and stays sharp.)
  const px = v => Math.round(v * devicePixelRatio) / devicePixelRatio;
  function dragMove(e) {
    const d = _drag;
    let dx = px(e.clientX - d.x0), dy = px(e.clientY - d.y0);
    if (!d.k) {
      if (Math.hypot(dx, dy) < DRAG) return;
      d.k = scaleOf(d.card);
      d.g = d.grip.getBoundingClientRect();
      d.card.classList.add('is-moving');
      if (II.fx && II.fx.hoverHide) II.fx.hoverHide();
    }
    const g = d.g, [bx, by] = back({ left: g.left + dx, right: g.right + dx, top: g.top + dy, bottom: g.bottom + dy });
    put(d.card, d.x + (dx + bx) / d.k, d.y + (dy + by) / d.k);
  }
  function dragEnd() { _drag.card.classList.remove('is-moving'); _drag = null; }

  // ── the map round it ──
  const in3d = () => !!(II.map3d && II.map3d.active && II.map3d.active());
  const mapEl = () => (in3d() ? document.getElementById('map3d-canvas') : window.mapCanvas);
  const FAKE = -7;                                 // (no real pointer's id: the 3D map can't capture it)
  const _on = new Map();                           // the pointers down on the overlay: id → { x, y }
  let _pan = null, _pinch = 0;
  function tell(type, x, y, o) {
    const el = mapEl();
    if (!el) return;
    const at = Object.assign({ clientX: x, clientY: y, bubbles: true, cancelable: true }, o);
    if (in3d()) el.dispatchEvent(new PointerEvent('pointer' + type, Object.assign(at, { pointerId: FAKE })));
    else if (type !== 'leave') el.dispatchEvent(new MouseEvent('mouse' + (type === 'cancel' ? 'up' : type), Object.assign(at, { button: 2 })));   // (2D: its pan is the right button's)
  }
  // (let go: never as a click — the 3D map's 'cancel', the 2D map's right button)
  function panEnd() { if (!_pan) return; tell('cancel', _pan.x, _pan.y); tell('leave', _pan.x, _pan.y); _pan = null; }
  function panStart(p, o) { _pan = { x: p.x, y: p.y }; tell('down', p.x, p.y, o); }
  const wheel = (x, y, dy, mode) => { const el = mapEl(); if (el) el.dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, deltaY: dy, deltaMode: mode || 0, cancelable: true })); };
  const two = () => { const [a, b] = [..._on.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };

  const kindAt = el => { for (const k of KINDS) { const s = el.closest && el.closest(k.screen); if (s) return { k, screen: s, card: s.querySelector(k.card) }; } return null; };

  document.addEventListener('pointerdown', e => {
    const t = kindAt(e.target);
    if (!t || !t.card) return;
    if (e.target === t.screen) {
      _on.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { t.screen.setPointerCapture(e.pointerId); } catch (_) { /* (already up) */ }
      panEnd();
      if (_on.size === 1) panStart({ x: e.clientX, y: e.clientY }, { button: e.button, altKey: e.altKey });
      else if (_on.size === 2) _pinch = two().d;
      e.preventDefault();
      return;
    }
    const grip = e.target.closest(t.k.grip);
    if (!grip || e.button !== 0 || e.target.closest('button, a, input')) return;
    dragStart(e, t.card, grip);
    try { grip.setPointerCapture(e.pointerId); } catch (_) { /* (already up) */ }
  });
  document.addEventListener('pointermove', e => {
    if (_drag && e.pointerId === _drag.id) { dragMove(e); return; }
    const p = e.pointerId !== FAKE && _on.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (_on.size === 2) {
      const q = two();
      if (Math.abs(q.d - _pinch) > 0.5) { wheel(q.x, q.y, (_pinch - q.d) * PINCH); _pinch = q.d; }
    } else if (_pan) { _pan.x = p.x; _pan.y = p.y; tell('move', p.x, p.y); }
  });
  const up = e => {
    if (_drag && e.pointerId === _drag.id) { dragEnd(); return; }
    if (e.pointerId !== FAKE && _on.delete(e.pointerId)) panEnd();   // (the finger left of a pinch does nothing more: the zoom runs out)
  };
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
  document.addEventListener('wheel', e => { const t = kindAt(e.target); if (t && e.target === t.screen) wheel(e.clientX, e.clientY, e.deltaY, e.deltaMode); }, { passive: true });
  document.addEventListener('contextmenu', e => { const t = kindAt(e.target); if (t && e.target === t.screen) e.preventDefault(); });

  // ── its place: kept from card to card, forgotten once it has closed (a sitting's card is made anew each time) ──
  function settle() {
    KINDS.slice(0, 2).forEach(k => {
      const s = document.querySelector(k.screen), card = s && s.querySelector(k.card);
      if (!card || !_at.has(card)) return;
      if (getComputedStyle(s).display === 'none') { put(card, 0, 0); return; }
      const grip = card.querySelector(k.grip);
      if (grip && !_drag) keepIn(card, grip, scaleOf(card));
    });
  }
  window.addEventListener('resize', () => requestAnimationFrame(settle));
  KINDS.slice(0, 2).forEach(k => {
    const s = document.querySelector(k.screen);
    if (s) new MutationObserver(settle).observe(s, { attributes: true, attributeFilter: ['style', 'class'], childList: true });
    const card = s && s.querySelector(k.card);
    if (card) new MutationObserver(settle).observe(card, { childList: true });
  });
})();
