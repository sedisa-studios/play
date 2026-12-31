// cutscene.js — Cutscenes v2 (docs/features/cutscenes-v2.md): the card the big moments play in. War declared, peace,
// a vassal, a rebellion, an annexation, a siege begun, a great power's fall, the campaign won or lost.
// Each scene is drawn by its own file (js/cutscene-*.js) and registered here by kind (js/cutscene-scenes.js). Those
// files are loaded by this one, in order, once: quietly when the game is idle, or on first need; never in the
// headless sandbox, where nothing is drawn.
// Rules (§6): a scene only shows what has happened (nothing here touches G, and a drawing error closes the card and
// lets the game go on); one at a time; those from the end of the turn wait for the turn to be shown (endturn.js runs
// playQueued() in the turn-start queue and waits while isPlaying()); a click, a tap, Esc or Space skips; with reduced
// motion the wide shot stands still a moment. Settings › Game › Cutscenes turns them off (localStorage
// ii_cutscenes_off), and every caller's next step then runs at once.
(function () {
  'use strict';
  const OFF_KEY = 'ii_cutscenes_off', FADE_MS = 320, STILL_MS = 2600, IN_MS = 250;
  const FILES = ['cutscene-kit.js', 'cutscene-peace.js', 'cutscene-annex.js', 'cutscene-siege.js', 'cutscene-lost.js', 'cutscene-won.js',
    'cutscene-won-rome.js', 'cutscene-yield.js', 'cutscene-scenes.js'];
  const _src = (document.currentScript && document.currentScript.src) || '';
  const _base = _src.replace(/cutscene\.js(\?.*)?$/, '') || 'js/';
  const _kinds = {};
  let _loading = null, _tail = Promise.resolve(), _busy = 0, _turn = [];

  function isEnabled() { try { return localStorage.getItem(OFF_KEY) !== '1'; } catch (e) { return true; } }
  function setEnabled(on) { try { localStorage.setItem(OFF_KEY, on ? '0' : '1'); } catch (e) {} }
  const _headless = () => !!(document.body && document.body.classList.contains('csim-mode'));
  const _wanted = () => isEnabled() && !_headless();
  const _call = fn => { if (typeof fn !== 'function') return; try { fn(); } catch (e) { console.error('[cutscene] after', e); } };

  /** A scene's kind: { SW, SH, TL, build(p) → S, bake(S) (async), draw(S, t) → canvas, camera(S, t, cw, ch) →
   *  { shot, k, x, y }, words(p, S) → { title, latin, s1, s2, s3 }, sound? }. */
  function register(kind, def) { _kinds[kind] = def; }

  /** The scenes' files, each a plain script, in order; once. */
  function load() {
    if (_loading) return _loading;
    _loading = FILES.reduce((p, f) => p.then(() => new Promise(done => {
      const s = document.createElement('script');
      s.src = _base + f; s.async = false;
      s.onload = done; s.onerror = () => { console.error('[cutscene] could not load ' + f); done(); };
      document.head.appendChild(s);
    })), Promise.resolve());
    return _loading;
  }

  /** Plays a scene now (after any already playing); done runs when its card has closed, or at once if scenes are
   *  off, missing or fail. */
  function play(kind, p, done) {
    if (!_wanted()) { setTimeout(() => _call(done), 0); return; }
    _busy++;
    _tail = _tail.then(() => _run(kind, p || {})).catch(e => console.error('[cutscene] ' + kind, e)).then(() => {
      _busy--; _call(done);
      if (!_busy) { const fns = [..._after]; _after.clear(); fns.forEach(fn => setTimeout(() => _call(fn), 0)); }
    });
  }
  /** Runs fn now, or once the last scene has closed: what would pop up meanwhile (an event, the next dispatch, its
   *  sound) waits for the scene (random-events.js holds its pop-ups so). Each fn once, however often asked. */
  const _after = new Set();
  function whenDone(fn) { if (_busy) _after.add(fn); else _call(fn); }
  /** Keeps a scene for the turn start (those that come from the end of the turn); made before the replay
   *  (prepareTurn). */
  function queue(kind, p) { if (_wanted()) _turn.push([kind, p || {}]); }
  /** The turn start's step (endturn.js): plays what was kept, in order. */
  function playQueued() { _turn.splice(0).forEach(([k, p]) => play(k, p)); }
  const isPlaying = () => _busy > 0;
  /** Nothing up on the map: on the campaign, no dialog, event or scene open (twice in a row, as the turn start asks). */
  function _clear() {
    if (typeof G === 'undefined' || G.phase !== 'campaign' || _busy) return false;
    if (document.querySelector('.ii-modal--open')) return false;
    const ev = document.getElementById('eventscreen'), end = document.getElementById('endscreen');
    return !(ev && ev.style.display === 'flex') && !(end && end.style.display === 'flex');
  }
  /** Plays a scene that comes in the player's own turn (a great power's last city taken) once the screen is clear:
   *  after the battle's result, the settlement's choice, any card. */
  function playWhenClear(kind, p, done) {
    if (!_wanted()) { setTimeout(() => _call(done), 0); return; }
    prepare(kind, p);                         // made while the battle's result and the rest are read
    let streak = 0;
    (function poll() {
      streak = _clear() ? streak + 1 : 0;
      if (streak >= 2) { play(kind, p, done); return; }
      setTimeout(poll, 200);
    })();
  }

  // ── made ahead ──────────────────────────────────────────────────────────────────────────────────────────────────
  // A scene is made (its files read, built, its pictures drawn: a phone takes seconds over a town) before its
  // moment where the moment is known: the end of the turn makes the turn start's scenes and the sieges your armies
  // could begin (endturn.js, before the replay); a great power's fall is made while its battle's result is read.
  // Its play then opens the card straight onto the moving picture; one not made ahead is made at its play, the map
  // darkening meanwhile. Each made scene is played once (then dropped); a few wait at most, the oldest dropped first.
  const KEEP = 6, _made = new Map();
  const _key = (kind, p) => kind + ' ' + JSON.stringify(p || {});
  async function _build(kind, p) {
    await _paint();                           // (what asked for it, a card or the map, painted first)
    await load();
    const def = _kinds[kind];
    if (!def) throw new Error('no scene for ' + kind);
    const S = def.build(p);
    await def.bake(S);
    return { def, S };
  }
  function _make(kind, p) {
    const key = _key(kind, p);
    let m = _made.get(key);
    if (!m) {
      m = { ready: _build(kind, p) };
      m.ready.catch(e => { console.error('[cutscene] ' + kind, e); if (_made.get(key) === m) _made.delete(key); });
      _made.set(key, m);
      while (_made.size > KEEP) _made.delete(_made.keys().next().value);
    }
    return m.ready;
  }
  /** Makes a scene ahead of its play (nothing if scenes are off or headless). */
  function prepare(kind, p) { if (_wanted()) _make(kind, p || {}).catch(() => {}); }
  /** The end of the turn's making (endturn.js, before the replay): the scenes kept for the turn start, then the
   *  sieges given (those your armies could begin: armies.js likelySieges, two at most); a siege made for a turn
   *  before and no longer likely is dropped. Resolves once all are made, at once if none, after 8 s at most (the
   *  rest made on); never fails. */
  function prepareTurn(sieges) {
    if (!_wanted()) return Promise.resolve();
    const want = (sieges || []).slice(0, 2).map(p => ['siege', p]), keep = new Set(want.map(([k, p]) => _key(k, p)));
    [..._made.keys()].forEach(k => { if (k.indexOf('siege ') === 0 && !keep.has(k)) _made.delete(k); });
    const all = _turn.concat(want);
    if (!all.length) return Promise.resolve();
    const made = all.reduce((pr, [k, p]) => pr.then(() => _make(k, p).then(() => {}, () => {})), Promise.resolve());
    return Promise.race([made, new Promise(r => setTimeout(r, 8000))]);
  }

  // ── the card ────────────────────────────────────────────────────────────────────────────────────────────────────
  function _card() {
    const el = document.createElement('div');
    el.className = 'cs-overlay';
    el.innerHTML = '<div class="cs-card" role="dialog" aria-modal="true">'
      + '<div class="cs-card__head"><h2 class="cs-card__title"></h2><span class="cs-card__latin"></span></div>'
      + '<canvas class="cs-card__scene"></canvas>'
      + '<p class="cs-card__caption" aria-live="polite"></p></div>';
    const q = s => el.querySelector(s);
    return { el, card: q('.cs-card'), title: q('.cs-card__title'), latin: q('.cs-card__latin'), cv: q('.cs-card__scene'), caption: q('.cs-card__caption') };
  }
  /** The card's size from the window: half its width, held under its height; the picture 16 : 9 at the device's
   *  pixels (no CSS scaling: it would blur the pixel art). */
  function _layout(C) {
    const W = window.innerWidth, H = window.innerHeight, chrome = 104;
    const cw = Math.max(240, Math.round(Math.min(W * 0.5, (H - chrome - 24) * 16 / 9, W - 24))), ch = Math.round(cw * 9 / 16);
    const dpr = window.devicePixelRatio || 1;
    C.cv.style.width = cw + 'px'; C.cv.style.height = ch + 'px';
    C.cv.width = Math.round(cw * dpr); C.cv.height = Math.round(ch * dpr);
    C.card.style.width = cw + 'px';
    C.card.style.fontSize = Math.max(11, Math.min(18, cw / 52)) + 'px';
  }
  function _present(def, S, t, cv) {
    const g = cv.getContext('2d'), src = def.draw(S, t), c = def.camera(S, t, cv.width, cv.height);
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
    g.setTransform(c.k, 0, 0, c.k, -c.x, -c.y); g.drawImage(src, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    return c;
  }

  /** One frame's pause (a timer if no frame comes), so what was just put on the page is painted. */
  const _paint = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 120); });

  async function _run(kind, p) {
    // The map darkens at once; the card opens onto its picture once that is made: at once if made ahead, else
    // when made here (a click meanwhile cancels it).
    const C = _card();
    _layout(C);
    document.body.appendChild(C.el);
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    C.el.addEventListener('click', cancel);
    const key = _key(kind, p), m = _made.get(key);
    if (m) _made.delete(key);
    await _paint();
    C.el.classList.add('is-open');
    let made;
    try { made = await (m ? m.ready : _build(kind, p)); }
    catch (e) { C.el.remove(); throw e; }
    C.el.removeEventListener('click', cancel);
    if (cancelled) { C.el.classList.remove('is-open'); await new Promise(r => setTimeout(r, FADE_MS)); C.el.remove(); return; }
    const { def, S } = made, W = def.words(p, S) || {};
    C.title.textContent = W.title || ''; C.latin.textContent = W.latin || '';
    C.card.classList.add('is-open');
    const TL = def.TL, reduced = !!(II.utils && II.utils.prefersReducedMotion && II.utils.prefersReducedMotion());
    // The sound: the scene's plan (AUDIO_SCENES, through cutscene-scenes.js), each cue or bed at its moment; the game's
    // music hushed under a scene with sounds of its own (its own music), else low.
    // Reduced motion keeps the opening sounds alone.
    const A = II.audio, plan = (def.sounds ? def.sounds(p, S) : def.sound ? [{ at: 0, cue: def.sound }] : []).slice().sort((x, y) => x.at - y.at)
      .filter(x => !reduced || x.at === 0), beds = [];
    let next = 0;
    const sound = el => {
      while (next < plan.length && plan[next].at <= el) {
        const x = plan[next++];
        try { if (x.cue) A.play(x.cue); else if (x.bed) { A.bed(x.bed); beds.push(x.bed); } else if (x.stop) A.stopBed(x.stop, 1.2); } catch (e) {}
      }
    };
    if (A && A.duck) A.duck(plan.length ? 0 : 0.35, (reduced ? STILL_MS : TL.close) / 1000);
    return new Promise(resolve => {
      let t0 = 0, raf = 0, said = '', closing = 0, over = false;
      const say = s => { if (s && s !== said) { said = s; C.caption.textContent = s; } };
      const skip = () => { if (!closing) { next = plan.length; t0 = performance.now() - (reduced ? STILL_MS : TL.close); } };
      // the game's keys stay with the card (no hotkey reaches the game under it; the browser's own keys, F-keys and
      // Ctrl / Alt / Cmd chords, pass); Esc, Space and Enter skip
      const onKey = e => {
        if (e.ctrlKey || e.altKey || e.metaKey || /^F\d+$/.test(e.key)) return;
        e.preventDefault(); e.stopPropagation();
        if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') skip();
      };
      const onResize = () => _layout(C);
      const end = () => {
        if (over) return; over = true;
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', onResize);
        try { beds.forEach(id => A.stopBed(id, 0.8)); if (A.unduck) A.unduck(); } catch (e) {}
        C.el.classList.remove('is-open');
        setTimeout(() => { C.el.remove(); resolve(); }, FADE_MS + 40);
      };
      const frame = now => {
        try {
          const el = now - t0;
          if (!closing) sound(el);
          if (reduced) {                                              // the wide shot, still, a moment
            if (!said) { _present(def, S, TL.cut2 + 0.6 * (TL.end - TL.cut2), C.cv); say(W.s3); }
            if (el > STILL_MS && !closing) { closing = now; C.card.classList.remove('is-open'); }
          } else {
            const c = _present(def, S, el, C.cv);
            if (el < IN_MS) { const g = C.cv.getContext('2d'); g.fillStyle = 'rgba(0,0,0,' + (1 - el / IN_MS).toFixed(3) + ')'; g.fillRect(0, 0, C.cv.width, C.cv.height); }
            say(c.shot === 1 ? W.s1 : c.shot === 2 ? W.s2 : W.s3);
            if (el > TL.close && !closing) { closing = now; C.card.classList.remove('is-open'); }
          }
          if (closing && now - closing > FADE_MS) { end(); return; }
          raf = requestAnimationFrame(frame);
        } catch (e) { console.error('[cutscene] ' + kind + ' frame', e); end(); }
      };
      C.el.addEventListener('click', skip);
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', onResize);
      requestAnimationFrame(() => { t0 = performance.now(); raf = requestAnimationFrame(frame); });
    });
  }

  // the scenes' files, read while the game is idle once a campaign is under way (not in the sandbox, not if off)
  function _preload() {
    if (!_wanted()) return;
    const go = () => load();
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 15000 }); else setTimeout(go, 3000);
  }
  window.addEventListener('load', () => setTimeout(_preload, 6000));

  window.II = window.II || {};
  // A load: the turn's queued scenes and those made ahead are the old campaign's (endturn.js; bug list W4).
  const reset = () => { _turn.splice(0); _made.clear(); };
  II.cutscene = Object.assign(II.cutscene || {}, { register, play, queue, playQueued, playWhenClear, whenDone, isPlaying, isEnabled, setEnabled, load, reset,
    prepare, prepareTurn, def: kind => _kinds[kind] || null });
})();
