// ─────────────────────────────────────────────────────────────────────────────
// help-marks.js — the "?" beside what it explains (campaign UI rework, slice 2). II.help.
//
// Panels carry state and verbs, not explanations: a rule, a breakdown or a description sits
// behind a small ? beside the thing it explains, and opens on hover, focus or a tap (touch has no
// hover). The mark is `<span class="ii-q" tabindex="0">?<span class="ii-q__tip">…</span></span>`;
// II.help.mark(html) writes one. Its tip is shown in one floating bubble on the page (fixed, so a
// scrolling panel can't clip it), placed beside the mark and kept on screen. (help-text.js adds
// II.help.topics and keys, the How to Play and Shortcuts text.)
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  // a ? mark, or an answer's dotted line (effect-chips.js: today's number and the rule behind it)
  const _SEL = '.ii-q, .fx-q';
  let _bubble = null, _for = null, _pinned = false;

  /** A "?" mark whose tip is `html` (trusted markup — escape any game text before passing it);
   *  `label` (plain text) names it for a screen reader. */
  function mark(html, label) {
    return '<span class="ii-q" tabindex="0" role="button" aria-label="' + escapeHtml(label || 'Explain') + '">?'
      + '<span class="ii-q__tip">' + html + '</span></span>';
  }

  function bubble() {
    if (_bubble) return _bubble;
    _bubble = document.createElement('div');
    _bubble.className = 'ii-help-tip';
    _bubble.hidden = true;
    document.body.appendChild(_bubble);
    return _bubble;
  }
  function show(q) {
    const tip = q.querySelector('.ii-q__tip');
    if (!tip) return;
    const b = bubble();
    b.innerHTML = tip.innerHTML;
    b.hidden = false;
    _for = q;
    // beside the mark, below it if there is room, kept inside the window
    const r = q.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight;
    let x = r.right + 6, y = r.top - 4;
    if (x + w > window.innerWidth - 8) x = Math.max(8, r.left - w - 6);
    if (y + h > window.innerHeight - 8) y = Math.max(8, window.innerHeight - h - 8);
    b.style.left = Math.round(x) + 'px';
    b.style.top = Math.round(y) + 'px';
  }
  function hide() {
    if (_bubble) _bubble.hidden = true;
    _for = null;
    _pinned = false;
  }

  document.addEventListener('mouseover', function (e) {
    const q = e.target.closest && e.target.closest(_SEL);
    if (q && q !== _for) show(q);
  });
  document.addEventListener('mouseout', function (e) {
    const q = e.target.closest && e.target.closest(_SEL);
    if (q && !_pinned && !q.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', function (e) {
    const q = e.target.closest && e.target.closest(_SEL);
    if (q) show(q);
  });
  document.addEventListener('focusout', function (e) {
    if (e.target.closest && e.target.closest(_SEL) && !_pinned) hide();
  });
  // a tap (or a click) pins it open; another tap, or a tap elsewhere, closes it
  document.addEventListener('click', function (e) {
    const q = e.target.closest && e.target.closest(_SEL);
    if (q) {
      e.stopPropagation();
      if (_pinned && _for === q) { hide(); return; }
      show(q);
      _pinned = true;
      return;
    }
    if (_pinned) hide();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && _for) hide(); });

  window.II = window.II || {};
  II.help = Object.assign(II.help || {}, { mark, hide });
})();
