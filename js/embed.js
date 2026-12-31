// ============================================================
// embed.js — the game in a frame of another page (itch.io's browser game).
// What the game doesn't scroll itself, the browser hands to the page round it: the arrows, Page Down, Space and the
// wheel slid itch's page, and the game out of sight with it (found 2026-12-24). In a frame they stay here: a panel that
// can scroll that way still does, typing and pressing a button by Space as ever, Ctrl + wheel still the browser's zoom.
// By itself in its window nothing here runs. Loads after utils.js (index.html, mobile.html, battle-sandbox.html).
// ============================================================
(function () {
  'use strict';
  if (window.top === window) return;
  // (the title made behind the first battle is a frame of the game's own page: whether that one is in another's, it says)
  const q = new URLSearchParams(location.search), framed = q.get('behind') !== '1' || q.get('framed') === '1';
  II.embed = Object.assign(II.embed || {}, { framed });
  // (itch.io's fullscreen button lies over the game's corner, bottom right: what stands there steps aside, embed's css in
  // battle-hud.css and battle-rts.css)
  document.documentElement.classList.toggle('is-framed', framed);
  // the keyboard: after Run game it was still the page's, and the arrows scrolled it. The page's own fields keep it.
  if (framed && q.get('behind') !== '1') window.focus();
  const DOWN = { ArrowDown: 1, PageDown: 1, End: 1, ' ': 1, ArrowUp: -1, PageUp: -1, Home: -1 }, ACROSS = { ArrowRight: 1, ArrowLeft: -1 };
  // Whether el, or what holds it, can still scroll that way (dx, dy: which way).
  function scrolls(el, dx, dy) {
    for (let e = el instanceof Element ? el : null; e && e !== document.documentElement; e = e.parentElement) {
      const down = dy && e.scrollHeight > e.clientHeight + 1, across = dx && e.scrollWidth > e.clientWidth + 1;
      if (!down && !across) continue;
      const s = getComputedStyle(e);
      if (down && /auto|scroll/.test(s.overflowY) && (dy > 0 ? e.scrollTop + e.clientHeight < e.scrollHeight - 1 : e.scrollTop > 0)) return true;
      if (across && /auto|scroll/.test(s.overflowX) && (dx > 0 ? e.scrollLeft + e.clientWidth < e.scrollWidth - 1 : e.scrollLeft > 0)) return true;
    }
    return false;
  }
  window.addEventListener('keydown', e => {
    const dy = DOWN[e.key] || 0, dx = ACROSS[e.key] || 0, t = e.target;
    if ((!dy && !dx) || e.altKey || e.metaKey) return;
    if (t instanceof Element && (t.isContentEditable || t.closest('input, textarea, select') || (e.key === ' ' && t.closest('button, a, summary, [role="button"]')))) return;
    if (!scrolls(t, dx, e.key === ' ' && e.shiftKey ? -1 : dy)) e.preventDefault();
  }, true);
  window.addEventListener('wheel', e => {
    if (!e.ctrlKey && !scrolls(e.target, Math.sign(e.deltaX), Math.sign(e.deltaY))) e.preventDefault();
  }, { capture: true, passive: false });
})();
