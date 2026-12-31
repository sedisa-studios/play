// ─────────────────────────────────────────────────────────────────────────────
// tutorial-ui.js — the tutorial's coach card and highlight (docs/features/Implemented/tutorial.md §7; the
// mock-up's coach.js, docs/mockups/tutorial/). II.tutorial.ui: show / done / hide / glideTo.
//
// The card: the advisor's bust, his word and name, a title, a line or two, and a foot with the
// step's dots, Skip and either "Got it" or the words of what it waits for. The highlight: four dim
// panels round the target and a gold ring on it, visual only (every click goes through).
// The motion (css/tutorial.css): the first card fades the dim in, draws the ring onto its target
// and lifts the card in; from one step to the next the card sinks, the hole and the ring glide to
// the new target and the ring flashes as it lands; done() stamps "✓ Done" and flashes the ring.
// A card with no target sits under the top bars, nothing dimmed. The ring and the card follow
// their target while the map moves.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const GLIDE = 380, OUT = 170, IN = 340, DONE = 350;   // tutorial.css's timings; how long "✓ Done" holds
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let root, card, pos, ring, dims, tip;
  let cur = null, lit = false, gliding = 0, last = null, lastBy = null, raf = 0, lastStep = 0, handlers = {};
  // follow()'s reads: the map area's box (kept until the page may have moved), and when the page last may have
  let _areaBox = null, _busyUntil = 0, _lastRead = 0, _navKey = '';
  const pageMoves = () => { _areaBox = null; _busyUntil = performance.now() + 1000; };
  ['pointerdown', 'pointerup', 'pointercancel', 'keydown', 'wheel', 'transitionrun', 'animationstart'].forEach(e => document.addEventListener(e, pageMoves, true));
  window.addEventListener('resize', pageMoves);

  const advisor = fid => TUTORIAL_ADVISORS[fid] || TUTORIAL_ADVISORS.rome;
  // His bust: the general portrait code, a fixed id per people, a man in his late fifties.
  function bustSrc(fid) {
    const a = advisor(fid);
    return II.portraits.src({ id: 'advisor_' + fid, name: a.name, faction: fid, level: 7, born: II.utils.yearOf(G.turn) + 58 });
  }

  function build() {
    root = document.createElement('div');
    root.className = 'coach'; root.hidden = true;
    root.innerHTML = '<div class="coach__dim"></div><div class="coach__dim"></div><div class="coach__dim"></div><div class="coach__dim"></div>'
      + '<div class="coach__ring"></div><div class="coach__pos is-out"><div class="coach__card" role="dialog" aria-live="polite"></div></div>';
    document.body.appendChild(root);
    dims = [...root.querySelectorAll('.coach__dim')];
    ring = root.querySelector('.coach__ring');
    pos = root.querySelector('.coach__pos');
    card = root.querySelector('.coach__card');
    card.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-coach]');
      if (!b) return;
      const fn = handlers[b.getAttribute('data-coach')];
      if (fn) fn();
    });
  }

  // A target's box on screen: an element (or selector), or a place on the map { region, w, h, dy }.
  function boxOf(t) {
    if (!t) return null;
    if (typeof t === 'function') return boxOf(t());
    if (typeof t === 'string') t = document.querySelector(t);
    if (!t) return null;
    if (t instanceof Element) { const r = t.getBoundingClientRect(); return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; }
    if (t.region != null) {
      const area = _areaBox || (_areaBox = document.getElementById('maparea').getBoundingClientRect()), s = II.map.toScreen(t.region);
      if (!s) return null;
      const cx = area.left + s.x, cy = area.top + s.y, w = t.w || 120, h = t.h || 70;
      return { x: cx - w / 2 + (t.dx || 0), y: cy - h / 2 + (t.dy || 0), w, h };
    }
    return (t.x != null && t.w != null) ? t : null;
  }

  // The camera's glide onto a town (when the step's town is off the screen).
  function glideTo(region, ms) { return II.map.glideTo(region, ms); }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function fill(o) {
    const fid = II.utils.playerKey(), a = advisor(fid);
    const lore = (typeof FACTION_LORE !== 'undefined' && FACTION_LORE[fid]) || {};
    card.className = 'coach__card' + (o.small ? ' coach__card--small' : '');
    II.dialog.accent(card, lore.color || null);
    const n = o.step ? o.step[0] : 0;
    const dots = o.step ? '<span class="coach__dots">' + Array.from({ length: o.step[1] }, (_, i) =>
      '<i class="' + (i < n ? 'on' : '') + (i === n - 1 && n > lastStep ? ' is-new' : '') + '"></i>').join('') + '</span>'
      + '<span class="coach__step">' + (o.stepWord ? esc(o.stepWord) + ' · ' : '') + n + ' of ' + o.step[1] + '</span>' : '';
    lastStep = n;
    const right = o.got ? '<button type="button" class="btn ii-modal__btn ii-modal__btn--go coach__got" data-coach="got">' + esc(o.got === true ? 'Got it' : o.got) + '</button>'
      : o.wait ? '<span class="coach__wait">' + esc(o.wait) + '</span>' : '';
    const skip = o.skipWord ? '<button type="button" class="coach__skip" data-coach="skip">' + esc(o.skipWord) + '</button>' : '';
    const more = o.more ? '<button type="button" class="coach__more" data-coach="more">' + esc(o.more) + '</button>' : '';
    card.innerHTML = '<div class="coach__bust"><img alt="" src="' + bustSrc(fid) + '"></div>'
      + '<div><div class="coach__eyebrow">' + (o.isNew ? '<span class="coach__new">NEW</span>' : 'Your ' + esc(a.word) + ' · ') + '<b>' + esc(a.name) + '</b></div>'
      + '<div class="coach__title">' + esc(o.title) + '</div><p class="coach__text">' + o.text + '</p></div>'
      + '<div class="coach__foot">' + dots + '<span class="coach__gap"></span>' + more + skip + right + '</div>'
      + '<span class="coach__tip"></span>';
    tip = card.querySelector('.coach__tip');
    card.style.width = '';
  }

  const SIDE_MIN = 270;   // the narrowest a card may be drawn beside a dialog, in its own px
  // The hole, the ring and the card where the target is now.
  function layout(o) {
    const vw = innerWidth, vh = innerHeight, M = 10, GAP = 16;
    const b = boxOf(o.target), pad = o.pad == null ? 6 : o.pad;
    const r = b && { x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad };
    last = r;
    lastBy = o.beside ? boxOf(o.beside) : null;
    if (r) {
      const px = v => v + 'px', set = (el, x, y, w, h) => { el.style.left = px(x); el.style.top = px(y); el.style.width = px(Math.max(0, w)); el.style.height = px(Math.max(0, h)); };
      set(ring, r.x, r.y, r.w, r.h);
      set(dims[0], 0, 0, vw, r.y);
      set(dims[1], 0, r.y + r.h, vw, vh - r.y - r.h);
      set(dims[2], 0, r.y, r.x, r.h);
      set(dims[3], r.x + r.w, r.y, vw - r.x - r.w, r.h);
    }
    // the card: the preferred side if it fits, else the first that does; never off the window
    card.style.width = '';
    const cr = card.getBoundingClientRect();
    let cw = cr.width, ch = cr.height;
    const z = parseFloat(getComputedStyle(card).zoom) || 1;
    const clampX = x => Math.max(M, Math.min(vw - cw - M, x)), clampY = y => Math.max(M, Math.min(vh - ch - M, y));
    let x, y, side = null;
    const by = o.beside ? boxOf(o.beside) : null;
    if (by) {
      const room = Math.max(SIDE_MIN * z, Math.max(vw - by.x - by.w, by.x) - GAP - M), right = vw - by.x - by.w >= by.x;
      if (room < cw) { card.style.width = room / z + 'px'; }
      const w2 = card.getBoundingClientRect().width;
      x = Math.max(M, Math.min(vw - w2 - M, right ? by.x + by.w + GAP : by.x - GAP - w2)); y = clampY(by.y + 30);
    } else if (!r) {
      // no target: under the top bars, in the middle
      const bars = [document.getElementById('topbar'), document.getElementById('alert-rail')].filter(e => e && !e.hidden)
        .reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
      x = (vw - cw) / 2; y = clampY(bars + 24);
    } else {
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      // o.clear: an element the card must stay off (the dock): above it, not just above the target
      const cl = o.clear ? boxOf(o.clear) : null, top = cl ? Math.min(r.y, cl.y) : r.y;
      const fits = { below: r.y + r.h + GAP + ch <= vh - M, above: top - GAP - ch >= M, right: r.x + r.w + GAP + cw <= vw - M, left: r.x - GAP - cw >= M };
      side = [o.place || 'below', 'below', 'above', 'right', 'left'].find(s => fits[s]);
      if (!side) {
        // a big dialog leaves it whole on no side: narrower beside it, on the wider side; with no room there, over its head
        const roomR = vw - M - r.x - r.w - GAP, roomL = r.x - GAP - M, room = Math.max(roomR, roomL);
        if (room >= SIDE_MIN * z) {
          card.style.width = room / z + 'px';
          const b2 = card.getBoundingClientRect();
          cw = b2.width; ch = b2.height;
          side = roomR >= roomL ? 'right' : 'left';
        }
      }
      if (!side) { x = clampX(cx - cw / 2); y = M; }
      if (side === 'below') { x = clampX(cx - cw / 2); y = r.y + r.h + GAP; }
      if (side === 'above') { x = clampX(cx - cw / 2); y = top - GAP - ch; }
      if (side === 'right') { x = r.x + r.w + GAP; y = clampY(cy - ch / 2); }
      if (side === 'left')  { x = r.x - GAP - cw; y = clampY(cy - ch / 2); }
      // never over the city list while it is open (bug list V21: it covered its title and sort): to its left, else under it
      const nav = document.getElementById('city-navigator'), kb = nav && nav.getBoundingClientRect(), k = kb && kb.width && kb.height ? kb : null;   // (fixed: no offsetParent)
      if (k && x + cw > k.left - GAP && x < k.right && y < k.bottom && y + ch > k.top) {
        if (k.left - GAP - cw >= M) x = k.left - GAP - cw; else y = clampY(k.bottom + GAP);
      }
      tip.dataset.side = { below: 'up', above: 'down', right: 'left', left: 'right' }[side] || '';
      if (side === 'below' || side === 'above') tip.style.setProperty('--tip-at', (Math.max(22, Math.min(cw - 22, cx - x)) - 7 * z) / z + 'px');
      else tip.style.setProperty('--tip-at', (Math.max(22, Math.min(ch - 22, cy - y)) - 7 * z) / z + 'px');
    }
    tip.hidden = !side;
    pos.style.left = x + 'px'; pos.style.top = y + 'px';
    pos.style.setProperty('--coach-from', (x > vw / 2 ? 28 : -28) + 'px');   // a free card slides in from its own side
  }

  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  /** Show a card. o: { target, pad, place, clear (an element to keep off), beside (a box to sit beside, no ring), light (pointing at its
   *  target with no dim and no ring: a first-time card), title, text (html), step: [n, m], stepWord, skipWord, wait, got, more (a link's
   *  words), isNew, small, onGot, onSkip, onMore }. Resolves once the card is in. */
  async function show(o) {
    if (!root) build();
    const was = !root.hidden && cur, wasLit = lit, willLit = !!o.target && !o.light;
    if (was) { pos.classList.remove('is-in', 'is-in-side'); pos.classList.add('is-out'); await sleep(OUT); }
    cur = o;
    handlers = { got: o.onGot, skip: o.onSkip, more: o.onMore };
    fill(o);
    root.hidden = false;
    document.body.classList.add('is-coached');   // (what a card would lie half over steps aside: battle-rts.css)
    const glide = !!was && wasLit && willLit;
    root.classList.add('coach--snap');            // land where it is, unless it glides from the last target
    if (glide) { void root.offsetWidth; root.classList.remove('coach--snap'); }
    layout(o);
    void root.offsetWidth;
    root.classList.toggle('coach--lit', willLit);
    lit = willLit;
    if (glide) { gliding++; await sleep(GLIDE); gliding--; restart(ring, 'is-arrive'); }
    else if (willLit) { restart(ring, 'is-draw'); await sleep(200); }
    root.classList.remove('coach--snap');
    ring.classList.remove('is-done');
    pos.classList.remove('is-out');
    restart(pos, willLit ? 'is-in' : 'is-in-side');
    pageMoves();
    if (!raf) raf = requestAnimationFrame(follow);
    await sleep(IN);
  }

  /** The player did what the card asked: "✓ Done" where the waiting words were, the ring flashes. */
  async function done(word) {
    if (!cur || !root || root.hidden) return;
    const foot = card.querySelector('.coach__foot');
    const d = document.createElement('span');
    d.className = 'coach__done'; d.textContent = '✓ ' + (word || 'Done');
    const w = foot.querySelector('.coach__wait, .coach__got');
    if (w) w.replaceWith(d); else foot.appendChild(d);
    if (lit) { ring.classList.remove('is-draw', 'is-arrive'); restart(ring, 'is-done'); }
    await sleep(DONE);
  }

  /** Away: at once, or (fade) the card sinks and the dim lifts. */
  async function hide(fade) {
    if (!root || root.hidden) return;
    if (fade) {
      pos.classList.remove('is-in', 'is-in-side'); pos.classList.add('is-out');
      root.classList.remove('coach--lit');
      await sleep(320);
    }
    document.body.classList.remove('is-coached');
    root.hidden = true; root.classList.remove('coach--lit'); pos.classList.add('is-out');
    cur = null; lit = false; lastStep = 0; handlers = {};
  }

  // While the map moves, the hole, the ring and the card stay on the target. A place on the map is
  // worked out from the view each frame (the map area's box kept, no layout read); an element is read
  // each frame for a second after an input, a transition or a resize (what moves the page), else four
  // times a second — a read every frame forced a layout wherever something else had touched the page.
  function follow() {
    raf = 0;
    if (!cur || root.hidden) return;
    const now = performance.now();
    const t = !gliding && cur.target ? (typeof cur.target === 'function' ? cur.target() : cur.target) : null;
    const onMap = !!t && typeof t === 'object' && !(t instanceof Element) && t.region != null;
    if (t && (onMap || now < _busyUntil || now - _lastRead >= 250)) {
      if (!onMap) _lastRead = now;
      const b = boxOf(t), pad = cur.pad == null ? 6 : cur.pad;
      // (the city list opened or shut since: the card moves off it, or back — V21)
      const nb = document.getElementById('city-navigator'), nr = nb && nb.getBoundingClientRect();
      const navKey = nr && nr.width && nr.height ? Math.round(nr.left) + ':' + Math.round(nr.bottom) : '';
      const navMoved = navKey !== _navKey; _navKey = navKey;
      if (b && last && (navMoved || Math.abs(b.x - pad - last.x) > 0.5 || Math.abs(b.y - pad - last.y) > 0.5 || Math.abs(b.w + 2 * pad - last.w) > 0.5)) {
        root.classList.add('coach--snap');
        layout(cur);
        void root.offsetWidth;
        root.classList.remove('coach--snap');
      }
    }
    // beside a card the player drags (dialogs-move.js): it goes with it
    if (!gliding && cur.beside && lastBy && now < _busyUntil) {
      const b = boxOf(cur.beside);
      if (b && (Math.abs(b.x - lastBy.x) > 0.5 || Math.abs(b.y - lastBy.y) > 0.5)) { root.classList.add('coach--snap'); layout(cur); void root.offsetWidth; root.classList.remove('coach--snap'); }
    }
    raf = requestAnimationFrame(follow);
  }

  const showing = () => !!(root && !root.hidden && cur);

  II.tutorial = Object.assign(II.tutorial || {}, { ui: { show, done, hide, glideTo, boxOf, showing, bustSrc } });
})();
