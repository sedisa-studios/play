// ── PANEL FIT — a nav panel that fits any window ─────────────────────────────
// Campaign UI rework, the nav-panels slice. A card with .ii-modal__card--fit (components.css) zooms
// with --ui-fit; when what it holds still outgrows it, it zooms further (--panel-zoom) until it fits,
// no further than 0.5 — past that its boxes scroll. Its lengths are divided by its zoom, so a smaller
// zoom gives the content more room in the same drawn box: at zoom z the card holds K·z0/z, so
// z = z0·K / (K + overflow), repeated until it fits. Measured after each draw and on resize.
// II.panelFit.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const MIN = 0.5;
  const _watched = new Map();   // card → () => the boxes that must not overflow

  /** Fit `card` so none of `boxes` (elements; hidden ones are skipped) overflows. */
  function fit(card, boxes) {
    if (!card || !card.offsetParent) return;
    card.style.removeProperty('--panel-zoom');
    let z = parseFloat(getComputedStyle(card).zoom) || 1;
    // One step is exact only when everything scales with the zoom; touch-sized controls and
    // rewrapping leave a remainder, so measure again until nothing overflows.
    for (let i = 0; i < 4 && z > MIN; i++) {
      let over = 0;
      (boxes || []).forEach(b => { if (b && b.offsetParent) over = Math.max(over, b.scrollHeight - b.clientHeight); });
      if (over <= 0) return;   // one pixel over still draws the body's scrollbar
      const K = card.clientHeight;
      z = Math.max(MIN, z * K / (K + over + 2));
      card.style.setProperty('--panel-zoom', z.toFixed(3));
    }
  }

  /** Refit `card` on every resize while it is open; `boxesFn` names its boxes at that moment. */
  function watch(card, boxesFn) { if (card) _watched.set(card, boxesFn); }
  function unwatch(card) { _watched.delete(card); }

  let _queued = false;
  window.addEventListener('resize', () => {
    if (_queued || !_watched.size) return;
    _queued = true;
    requestAnimationFrame(() => { _queued = false; _watched.forEach((fn, card) => fit(card, fn())); });
  });

  II.panelFit = { fit, watch, unwatch };
})();
