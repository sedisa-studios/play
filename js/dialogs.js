// ── Dialogs: the shell at decision size (2026-10 campaign UI rework, 8a) ─────
// docs/features/Implemented/campaign-ui-rework.md. One way to open, close and fill the
// player-action dialogs — appoint a general or admiral, board a fleet, deploy,
// transfer (reinforce's too), launch a fleet, the general's profile, the End Turn check.
// The markup wears .ii-modal--dialog (components.css); this file shows it,
// registers its Esc layer, closes it on a click outside the card or on any
// [data-dialog-close], and paints its pictures (dialogs.css) with the game's own
// painters: the map's towns and galleys, the dock's unit cards, the busts.
//
// Pictures are placeholders in the markup — [data-art="town|gen|galley|unit"] — (a town with
// data-patch stands on its own patch of the map, II.mapTowns.patch: its ground and its neighbours) —
// so a builder can stay a string; open() and pick() paint them.
//
// Public surface: II.dialog

(function () {
  const _open = new Map();     // dialog id → { onClose, layer, locked }
  const _wired = new WeakSet(); // dialog elements with their click listener installed (a rebuilt one is new)
  const _picks = new Map();    // pick dialog id → onPick

  const _esc = s => (typeof escapeHtml === 'function' ? escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s));
  const _el = id => (typeof id === 'string' ? document.getElementById(id) : id);

  /** One of the game's glyphs (roman-symbols.css) as markup. */
  function ico(name, cls) {
    return '<span class="roman-ico roman-ico--' + name + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
  }

  function isOpen(id) {
    const el = _el(id);
    return !!(el && el.classList.contains('ii-modal--open'));
  }

  /** Show a dialog. opts: { onClose, priority (an II.nav.NAV_PRI tier; default
   *  NESTED_MODAL), layer (its Esc layer id), label, locked }. onClose runs however
   *  it closes — Esc, a click outside, Close / Cancel, or close(). A locked dialog
   *  (a proposal that wants an answer) takes no Esc and no click outside: only its
   *  own buttons close it. A dialog marked .ii-modal--rise fades and rises in. */
  function open(id, opts) {
    const el = _el(id);
    if (!el) return null;
    opts = opts || {};
    if (!_wired.has(el)) {
      _wired.add(el);
      el.addEventListener('click', e => {
        const t = e.target;
        const st = _open.get(el.id);
        if (t.closest && t.closest('[data-dialog-close]')) { close(el); return; }
        if (t === el) { if (!(st && st.locked)) close(el); return; }
        const row = t.closest && t.closest('[data-pick]');
        if (row && !row.disabled && _picks.has(el.id)) {
          const keep = _picks.get(el.id)(row.getAttribute('data-pick')) === false;
          if (!keep) close(el);
        }
      });
    }
    clearTimeout(el._dlgHide);
    el.classList.add('ii-modal--open');
    if (el.classList.contains('ii-modal--rise')) {
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-shown')));
    }
    const layer = opts.layer || ('dialog:' + el.id);
    _open.set(el.id, { onClose: opts.onClose || null, layer: opts.locked ? null : layer, locked: !!opts.locked });
    if (!opts.locked && window.II && II.nav) II.nav.registerLayer(layer, {
      priority: opts.priority != null ? opts.priority : II.nav.NAV_PRI.NESTED_MODAL,
      isOpen: () => isOpen(el),
      close: () => close(el),
      label: opts.label || el.id,
    });
    paintArt(el);
    return el;
  }

  function close(id) {
    const el = _el(id);
    if (!el || !isOpen(el)) return;
    const st = _open.get(el.id);
    _open.delete(el.id);
    if (el.classList.contains('ii-modal--rise') && el.classList.contains('is-shown')) {
      // Sinks and fades first (dialogs.css), then leaves.
      el.classList.remove('is-shown');
      el._dlgHide = setTimeout(() => el.classList.remove('ii-modal--open'), 400);
    } else {
      el.classList.remove('ii-modal--open');
    }
    if (st && st.layer && window.II && II.nav) II.nav.unregisterLayer(st.layer);
    if (st && st.onClose) st.onClose();
  }

  /** The game's own confirm, in place of the browser's (window.confirm / alert): built on
   *  first use, over everything (.ii-modal--confirm). opts: { title, text (\n breaks
   *  lines), yes, no (null: a single button — an alert), danger (the verb in red) }.
   *  onYes runs on the verb; Esc, a click outside and Cancel only close it. */
  function ask(opts, onYes) {
    opts = opts || {};
    let el = document.getElementById('ii-confirm');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ii-confirm';
      el.className = 'ii-modal ii-modal--dialog ii-modal--confirm';
      el.setAttribute('role', 'alertdialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML = '<div class="ii-modal__card ii-modal__card--dialog ii-modal__card--narrow">'
        + '<div class="ii-modal__head"><span class="ii-modal__title" data-c-title></span></div>'
        + '<div class="ii-modal__body"><p class="confirm__text" data-c-text></p><div class="confirm__fx" data-c-rows></div></div>'
        + '<div class="ii-modal__actions">'
        + '<button type="button" class="btn ii-modal__btn ii-modal__btn--quiet" data-dialog-close data-c-no></button>'
        + '<button type="button" class="btn ii-modal__btn" data-c-yes></button></div></div>';
      document.body.appendChild(el);
    }
    el.querySelector('[data-c-title]').textContent = opts.title || 'Are you sure?';
    el.querySelector('[data-c-text]').textContent = opts.text || '';
    const rows = el.querySelector('[data-c-rows]');
    rows.textContent = '';
    // what it does, as an event's answer shows it: gains, then costs, each one's details behind it (event-answer-effects.md)
    if (opts.rows && II.fx) II.fx.ledger(opts.rows, rows, { mode: 'tone', detail: 'tip' });
    const no = el.querySelector('[data-c-no]'), yes = el.querySelector('[data-c-yes]');
    no.textContent = opts.no || 'Cancel';
    no.hidden = opts.no === null;
    yes.textContent = opts.yes || 'OK';
    yes.className = 'btn ii-modal__btn ' + (opts.danger ? 'ii-modal__btn--danger' : 'ii-modal__btn--go');
    yes.onclick = () => { close(el); if (typeof onYes === 'function') onYes(); };
    open(el, { label: opts.title || 'Confirm', priority: II.nav ? II.nav.NAV_PRI.MAIN_MENU + 1 : undefined });
    yes.focus();
  }

  /** A faction's colour on a dialog (its accent rule, title, quote): --dlg-accent, as the
   *  faction screen passes --fd-accent. Null clears it back to the bronze. */
  function accent(el, color) {
    el = _el(el);
    if (!el) return;
    if (color) el.style.setProperty('--dlg-accent', color);
    else el.style.removeProperty('--dlg-accent');
  }

  // ── The pictures ────────────────────────────────────────────────────────────

  /** A map sprite ({ w, h, data }, or a raw grid's .d) on a canvas at 1:1; CSS scales it. */
  function _spriteCanvas(sp) {
    const px = sp && (sp.data || sp.d);
    if (!px || !sp.w || !sp.h) return null;
    const c = document.createElement('canvas');
    c.width = sp.w; c.height = sp.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), sp.w, sp.h), 0, 0);
    return c;
  }

  function _paintOne(ph, kind) {
    if (kind === 'town') {
      const r = typeof R === 'function' ? R(ph.getAttribute('data-region')) : null;
      const patch = r && ph.hasAttribute('data-patch') && II.mapTowns && II.mapTowns.patch ? II.mapTowns.patch(r) : null;
      ph.classList.toggle('is-patch', !!patch);
      if (patch) return patch;
      return r && II.mapTowns && II.mapTowns.regionSprite ? _spriteCanvas(II.mapTowns.regionSprite(r)) : null;
    }
    if (kind === 'galley') {
      return II.mapHosts && II.mapHosts.stationedGalley ? _spriteCanvas(II.mapHosts.stationedGalley(II.utils.playerKey())) : null;
    }
    if (kind === 'gen') {
      const g = G.generals && G.generals[ph.getAttribute('data-gen')];
      const src = g && II.portraits && II.portraits.src ? II.portraits.src(g) : null;
      if (!src) return null;
      const img = new Image();
      img.alt = '';
      img.src = src;
      return img;
    }
    if (kind === 'unit') {
      const ab = II.ui && II.ui.armyBar;
      const special = ph.getAttribute('data-special');   // a people's special (armies-special.js)
      return ab && ab.unitCard ? ab.unitCard(ph.getAttribute('data-cls'), Number(ph.getAttribute('data-tier')) || 1, Number(ph.getAttribute('data-n')) || 0,
        null, special ? { special } : null) : null;
    }
    return null;
  }

  /** Paint every picture placeholder under root that has not been painted for this faction. */
  function paintArt(root) {
    if (!root || typeof G === 'undefined' || !G) return;
    const pk = II.utils.playerKey();
    root.querySelectorAll('[data-art]').forEach(ph => {
      if (ph.getAttribute('data-painted') === pk) return;
      const kind = ph.getAttribute('data-art');
      ph.querySelectorAll('canvas, img, .cab-card').forEach(n => n.remove());
      let node = null;
      try { node = _paintOne(ph, kind); } catch (e) { node = null; }
      ph.setAttribute('data-painted', pk);
      if (node) { ph.insertBefore(node, ph.firstChild); return; }
      // No painter to hand: the game's glyph for the thing.
      const glyph = { town: 'urbs', gen: 'gladii', galley: 'navis' }[kind];
      if (glyph) { ph.classList.add('dlg-tile--glyph'); ph.insertAdjacentHTML('afterbegin', ico(glyph)); }
    });
  }

  /** A unit-card placeholder's count, on the card's foot at a size you can read. */
  function setCardCount(ph, n) {
    if (!ph) return;
    ph.setAttribute('data-n', String(n));
    const s = ph.querySelector('.dlg-unit__n');
    if (s) s.textContent = n;
  }

  // ── Building blocks for the builders ────────────────────────────────────────

  const CLASS_LABEL = { light: 'light infantry', heavy: 'heavy infantry', cav: 'cavalry', arc: 'archers' };
  const CLASS_SHORT = { light: 'Light', heavy: 'Heavy', cav: 'Cavalry', arc: 'Archers' };

  /** A unit-card placeholder: the dock's card (painted later, dressed for its tier) with a
   *  count — or any short label, a tier numeral — over its foot. `special`: a people's special's id. */
  function unitHtml(cls, n, tier, special) {
    return '<span class="dlg-unit" data-art="unit" data-cls="' + cls + '" data-n="' + (Number(n) || 0) + '"'
      + (tier ? ' data-tier="' + tier + '"' : '') + (special ? ' data-special="' + _esc(special) + '"' : '')
      + '><span class="dlg-unit__n">' + _esc(n) + '</span></span>';
  }

  /** A city's garrison as [cls, count] pairs, light infantry first as the dock orders it; then its
   *  people's specials as [cls, count, specialId] (armies-special.js). */
  function garrisonCards(r) {
    return [['light', r.lightInf || 0], ['heavy', r.troops || 0], ['cav', r.cavalry || 0], ['arc', r.archers || 0]]
      .filter(p => p[1] > 0)
      .concat(II.armies.garrisonSpecials ? II.armies.garrisonSpecials(r).map(g => [g.sp.cls, g.n, g.id]) : []);
  }

  /** A garrison as the tray's cards, each with its count on it and its class (or a special's name) under it. */
  function cardsHtml(cards) {
    if (!cards || !cards.length) return '';
    return '<span class="dlg-cards">' + cards.map(([cls, n, special]) => {
      const sp = special && II.armies.specialById ? II.armies.specialById(special) : null;
      return '<span class="dlg-stack" title="' + n + ' ' + (sp ? _esc(sp.name) : CLASS_LABEL[cls]) + '">' + unitHtml(cls, n, null, special)
        + '<span class="dlg-stack__k">' + (sp ? _esc(sp.name) : CLASS_SHORT[cls]) + '</span></span>';
    }).join('') + '</span>';
  }

  function shipsHtml(s) {
    if (!s) return '';
    return '<span class="dlg-ships">'
      + '<span class="dlg-ship" title="Assault ships — rams and marines">' + ico('navis') + '<b>' + (s.assault || 0) + '</b> assault</span>'
      + '<span class="dlg-ship" title="Missile ships — archers and bolts">' + ico('arcus') + '<b>' + (s.missile || 0) + '</b> missile</span>'
      + '</span>';
  }

  /** A framed picture: { town: regionId } | { gen: generalId } | { galley: true, badge } | { glyph }. */
  function tileHtml(t) {
    if (!t) return '';
    if (t.town) return '<span class="dlg-tile" data-art="town" data-region="' + _esc(t.town) + '"></span>';
    if (t.gen) return '<span class="dlg-tile dlg-tile--round" data-art="gen" data-gen="' + _esc(t.gen) + '"></span>';
    if (t.galley) return '<span class="dlg-tile" data-art="galley">' + (t.badge ? ico(t.badge, 'dlg-tile__badge') : '') + '</span>';
    if (t.glyph) return '<span class="dlg-tile dlg-tile--glyph">' + ico(t.glyph) + '</span>';
    return '';
  }

  /** Who gives → who receives. Each end: { k (its eyebrow), name, tile (see tileHtml), note (HTML
   *  under the name, optional) }. With `swap` (its tooltip) the arrow is a button that turns the
   *  way round: [data-dlg-swap], which the dialog's own code answers. */
  function routeHtml(from, to, swap) {
    const end = (e, mod) => '<div class="dlg-route__end' + mod + '">' + tileHtml(e.tile)
      + '<div class="dlg-route__text"><span class="dlg-route__k">' + _esc(e.k) + '</span>'
      + '<span class="dlg-route__name">' + _esc(e.name) + '</span>'
      + (e.note ? '<span class="dlg-route__note">' + e.note + '</span>' : '') + '</div></div>';
    const arrow = swap
      ? '<button type="button" class="dlg-route__arrow dlg-route__swap" data-dlg-swap title="' + _esc(swap) + '">⇄</button>'
      : '<span class="dlg-route__arrow" aria-hidden="true">→</span>';
    return end(from, '') + arrow + end(to, ' dlg-route__end--to');

  }

  function _rowHtml(r) {
    return '<button type="button" class="dlg-row" data-pick="' + _esc(r.id) + '"' + (r.off ? ' disabled' : '') + '>'
      + tileHtml(r.tile)
      + '<span class="dlg-row__body"><span class="dlg-row__name">' + _esc(r.name) + '</span>'
      + (r.sub ? '<span class="dlg-row__sub">' + r.sub + '</span>' : '') + '</span>'
      + cardsHtml(r.cards) + shipsHtml(r.ships)
      + '<span class="dlg-row__go">' + _esc(r.off || r.go || 'Choose') + '</span>'
      + '</button>';
  }

  /** The cost chip in a dialog's head: what it costs and what the treasury reads after. */
  function costHtml(au) {
    const gold = Math.floor((G && G.gold) || 0);
    return ico('aureus') + '<b>' + au + '</b> Au<span class="ii-modal__cost-after">' + gold + ' → ' + (gold - au) + '</span>';
  }

  /** Fill a pick-one dialog and open it. Its markup carries [data-dlg-title],
   *  [data-dlg-cost], [data-dlg-lede] and [data-dlg-list].
   *  opts: { title, glyph, cost (Au; 0 for none), lede (html), rows, offLabel,
   *          onPick(id) — return false to keep the dialog open }
   *  row:  { id, tile, name, sub (html), cards ([cls, n] pairs), ships ({ assault, missile }),
   *          go (the verb), off (why it can't be picked — shown where the verb would be) } */
  function pick(id, opts) {
    const el = _el(id);
    if (!el) return null;
    const q = s => el.querySelector(s);
    const title = q('[data-dlg-title]');
    if (title) title.innerHTML = (opts.glyph ? ico(opts.glyph, 'ii-modal__glyph') : '') + _esc(opts.title);
    const cost = q('[data-dlg-cost]');
    if (cost) { cost.hidden = !opts.cost; cost.innerHTML = opts.cost ? costHtml(opts.cost) : ''; }
    const lede = q('[data-dlg-lede]');
    if (lede) lede.innerHTML = opts.lede || '';
    const on = (opts.rows || []).filter(r => !r.off), off = (opts.rows || []).filter(r => r.off);
    const list = q('[data-dlg-list]');
    if (list) {
      list.innerHTML = on.map(_rowHtml).join('')
        + (off.length ? '<div class="dlg-rule">' + _esc(opts.offLabel || 'Not now') + '</div>' + off.map(_rowHtml).join('') : '')
        + (!on.length && !off.length ? '<div class="dlg-empty">Nothing to choose from.</div>' : '');
      list.scrollTop = 0;
    }
    _picks.set(el.id, opts.onPick || (() => {}));
    return open(el, { label: opts.title, onClose: opts.onClose });
  }

  II.dialog = Object.assign(II.dialog || {}, {
    open,
    close,
    isOpen,
    accent,
    confirm: ask,
    pick,
    paintArt,
    setCardCount,
    ico,
    tileHtml,
    routeHtml,
    unitHtml,
    cardsHtml,
    shipsHtml,
    costHtml,
    garrisonCards,
  });
})();
