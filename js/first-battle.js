// ─────────────────────────────────────────────────────────────────────────────
// first-battle.js — a new player's first minute: a battle, before the campaign (docs/features/first-battle.md).
// battle-sandbox.html?first=1 opens on it instead of the custom battle's setup, on that page's own battle
// (battle-sandbox.js). The campaign's files, the 3D map's most of all, come down behind the fight; after it, the title.
// Loaded between battle-sandbox.js and battle-sandbox-ui.js, whose boot hands over to II.firstBattle.boot. Inert without
// ?first=1.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  if (!window._sandboxMode || new URLSearchParams(location.search).get('first') !== '1') return;
  const { SBX, startLand, defaults } = II.battleSandbox;
  const TOUCH = document.body.classList.contains('is-touch-build'), HOME = TOUCH ? 'mobile.html' : 'index.html';
  // (kept once it is fought or left: a visit after it opens on the title — desktop/build-demo.js TO_BATTLE)
  const met = () => { try { localStorage.setItem('ii_first_battle', '1'); } catch (e) { /* storage off */ } };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const run = () => II.rtsView.current();

  // ── The battle: Rome against the Senones, the campaign's neighbours to the north. ──
  const line = (heavy, light, cav, arc) => ({ heavy: { t1: heavy }, light: { t1: light }, cav: { t1: cav }, arc: { t1: arc } });
  SBX.cfg = Object.assign(defaults(), {
    attacker: { faction: 'rome', composition: line(6, 2, 2, 2), general: { level: 3, skillId: '' }, hired: {} },
    defender: { faction: 'tribe_senones', composition: line(4, 2, 1, 0), general: { level: 1, skillId: '' }, hired: {} },
    terrain: 'plain', weather: 'clear', season: 'Summer', timeOfDay: 'golden', omen: 'bare', difficulty: 'easy', character: 'steady',
    battleMode: 'advanced', rtsView: '3d', rtsMen: TOUCH ? 16 : 30,   // (the phone's middle steps: battle-mode.js MEN, SHARP)
    seed: new URLSearchParams(location.search).get('seed') || '272',   // (always the same field)
  });
  // An open field, no road, brook or crop rows on it: its ground's painter (battle-rts-3d-ground.js _trim) then takes the card's
  // compiler under 2 s the first time, not 7, and that is what the opening waits for. The farms about it stay.
  { const B = window.BATTLE_RTS; B.view3d.pieces.cropsMost = 0; B.terrain.brook.chance = 0; B.terrain.track.chance = {}; }

  // Yours to win by what the cards teach, everyone sent at one enemy, whichever it is (measured: the note). Your foot and
  // horse start Aggressive, so they go on to the next enemy near them instead of standing; your men strike harder and stand
  // more, his army has less heart.
  const HEART = 60, DEAL = 1.25, TAKE = 0.75;
  async function onField(was) {
    while (!run() || run() === was || run().S.phase !== 'deploy' || !document.querySelector('.rts-hud .rts-charge')) await sleep(100);
    const R = run(), S = R.S, foe = R.side === 'a' ? 'd' : 'a';
    II.rts.order(S, R.side, S.side[R.side].filter(u => !u.gen && u.cls !== 'arc').map(u => u.id), { type: 'ment', ment: 'aggressive' });
    S.mods[foe].start = S.army[foe].start = S.army[foe].value = HEART;
    S.mods[R.side].deal *= DEAL; S.mods[R.side].take *= TAKE;
    return R;
  }

  // ── The way on: the title, its page made in a frame behind the battle (front-door.js onWord) ──
  // Made with the field, under the title in the sky and its bar, so that nothing is made behind the fight (the user,
  // 2026-12-24: "start with a loading screen then"); the sky is held for it. Not nearly done after WAIT_MOST (a slow line, a
  // busy machine), it is let go and made after the battle, as the phone's is: never both at once. Once ready it sleeps (front-door.js restBehind) till the
  // battle is left. Not ready by then: its own wordmark and bar. On the phone its making would stop the
  // battle for seconds: there the page is changed after it, on the loading screen both share.
  const WAIT_MOST = +(new URLSearchParams(location.search).get('wait') || 30000), NEARLY = 0.6;   // ms on the screen; the share made from which it is waited for, twice as long at most
  // The battle that doesn't come (it failed as it began, or stands still): on to the title, never a full bar for good.
  const FALL_MOST = 25000;                               // ms from the last look at the sky's wait to the camera's start down
  let _fell = false;
  // The clock of both waits: the time the page has been on the screen. (In another tab nothing is drawn and little is made: by the
  // plain clock, half a minute away had skipped the battle.)
  let _shown = 0, _due = 0;
  let at = performance.now();
  setInterval(() => {
    const now = performance.now();
    if (!document.hidden) _shown += Math.min(1000, now - at);
    at = now;
    if (_due && _shown > _due) { _due = 0; failed(); }
  }, 200);
  function failed() { if (_fell || _gone) return; console.warn('first-battle: it did not begin; on to the title'); toTitle(); }
  let _title = null, _ready = false, _late = false, _share = 0, _field = 0;
  const bar = () => document.getElementById('loading-screen').style.setProperty('--fd-done', (_ready && _field ? 1 : 0.75 * _share + 0.2 * _field).toFixed(3));
  // The field is made: whether the sky waits on for the title's page (omen-3d.js take).
  function waits() {
    _field = 1; bar();
    _due = _shown + FALL_MOST;
    if (TOUCH || _ready || _late) return false;
    const t = _shown;
    if (t < WAIT_MOST || (_share >= NEARLY && t < WAIT_MOST * 2)) return true;
    _late = true; _title.remove(); _title = null;
    return false;
  }
  function titleBehind() {
    if (_title || TOUCH) return;
    const f = _title = document.createElement('iframe');
    window.addEventListener('message', e => {
      if (e.source !== f.contentWindow || !e.data) return;
      if (e.data.iiTitleShare > _share) { _share = e.data.iiTitleShare; bar(); }
      if (e.data === 'ii-title-ready') { _ready = true; bar(); if (!_gone) f.hidden = true; }
    });
    f.className = 'fb-title'; f.allow = 'autoplay; fullscreen'; f.title = 'Imperium Invictum';
    f.src = HOME + '?title=1&behind=1' + (II.embed && II.embed.framed ? '&framed=1' : '');
    document.body.appendChild(f);
  }
  let _gone = false;
  function toTitle() {
    if (_gone) return;
    _gone = true;
    met();
    document.documentElement.classList.add('is-leaving');   // (the HUD doesn't come back as the result card goes)
    if (TOUCH || _late) { _leave(HOME + '?title=1'); return; }
    titleBehind();
    const f = _title;
    try { history.replaceState(null, '', HOME); } catch (e) { /* (a file's address can't be changed) */ }   // (the page loaded again is the game's own)
    f.hidden = false;
    f.contentWindow.postMessage('ii-title-wake', '*');
    requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add('is-on')));   // (shown and drawn, then faded in)
    setTimeout(() => {                                    // (the field covered: the battle let go, the title's word given)
      try {                                               // (a battle that failed may fail here too: the word goes out all the same)
        II.rtsView.stop();
        II.audio.music.stop();
        II.audio.ctx().suspend();
      } catch (e) { console.warn('first-battle: the battle did not close', e); }
      document.getElementById('battlearea').hidden = true;
      document.getElementById('battle-result-overlay').hidden = true;
      f.contentWindow.focus();
      f.contentWindow.postMessage('ii-title-go', '*');
    }, 1000);
  }
  let _leave = null;
  SBX.onLeave = toTitle;
  SBX.onFail = failed;
  SBX.ending = again => {
    met();
    return { onContinue: toTitle, continueLabel: 'To the campaign', other: { label: 'Fight again', go: () => { const was = run(); again(); onField(was); } } };
  };

  // ── The campaign's files, fetched behind the opening ──
  // Every script the game's page names, then the 3D map's own (its workers ask for them by name): the browser keeps them,
  // at its lowest priority. Not for the phone's page (it has no 3D map).
  const MAP_FILES = ['world', 'fixed', 'laid', 'table'].map(n => 'assets/map3d/' + n + '.js');
  async function fetchAhead() {
    if (TOUCH || location.protocol === 'file:') return;   // (the desktop's are on the disk)
    const page = await fetch('index.html').then(r => r.text()), have = new Set([...document.scripts].map(s => s.getAttribute('src')));
    const files = [...page.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !have.has(f));
    MAP_FILES.concat(files).forEach(href => {
      const l = document.createElement('link');
      l.rel = 'prefetch'; l.href = href;
      document.head.appendChild(l);
    });
  }

  // ── The advisor's cards: the tutorial's, for its three orders (data-tutorial.js TUTORIAL_TOUR, TUTORIAL_FIGHT_ADVANCED) ──
  const load = src => new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = src; s.async = false; s.onload = done; s.onerror = fail;
    document.head.appendChild(s);
  });
  const cardsIn = Promise.all(['js/dialogs.js', 'js/data-tutorial.js', 'js/tutorial-ui.js'].map(load));
  const over = R => run() !== R || R.ended || document.body.classList.contains('battle-result-visible');

  // The first card painted once unseen while the title hangs in the sky (as the HUD is: battle-rts-ui.js ahead; css .is-in-sky).
  async function cardAhead() {
    const inSky = () => document.documentElement.classList.contains('is-in-sky'), at = '.rts-hud .rts-charge';
    await cardsIn;
    while (inSky() && !document.querySelector(at)) await sleep(30);
    const c = TUTORIAL_TOUR.find(s => s.id === 'advCharge');
    if (inSky()) II.tutorial.ui.show({ step: [1, 3], stepWord: 'First battle', skipWord: 'Skip', title: c.title, text: c.text, wait: c.wait, target: at, place: 'above' });
  }
  async function guide(R) {
    await cardsIn;
    const ui = II.tutorial.ui, F = TUTORIAL_FIGHT_ADVANCED, word = TOUCH ? 'Tap' : 'Click';
    const say = t => t.replace('{click}', word).replace('{order}', word === 'Tap' ? 'tap' : 'right-click').replace('{all}', word === 'Tap' ? 'A card tapped twice takes all of its kind' : 'Ctrl+A takes them all');
    let skipped = false;
    // a card up until `until` holds; false once the battle is over or the player skips the cards
    const ask = async (n, c, o, until) => {
      ui.show(Object.assign({ step: [n, 3], stepWord: 'First battle', skipWord: 'Skip', title: c.title, text: say(c.text), wait: c.wait, onSkip: () => { skipped = true; } }, o));
      while (!until()) { if (skipped || over(R)) return false; await sleep(120); }
      return true;
    };
    const charge = TUTORIAL_TOUR.find(s => s.id === 'advCharge');
    const aside = () => ({ x: 0, y: Math.round(innerHeight * 0.14), w: 1, h: 1 });
    const chosen = () => R.h.chosen().length > 0, sent = () => R.S.log.some(e => e.side === R.side && e.ord && e.ord.type === 'attack');
    const hold = on => { R.paused = on; };
    try {
      if (!await ask(1, charge, { target: '.rts-hud .rts-charge', place: 'above' }, () => R.S.phase !== 'deploy')) return;
      await ui.hide(true);
      await sleep(1200);
      if (over(R) || sent()) return;
      hold(true);
      if (!await ask(2, F.choose, { beside: aside }, () => chosen() || sent())) return;
      if (!sent()) await ask(3, F.send, { beside: aside }, sent);
    } finally {
      hold(false);
      ui.hide(true);
    }
  }

  // ── The opening: the title in the morning's sky while the 3D field gets ready; then the camera down out of it onto the army
  // on the march (omen-3d.js fall), the title left behind above ──
  const el = (cls, html) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; document.body.appendChild(e); return e; };
  // Its clouds, the battle's own: [across, down (vw, vh), how big].
  const CLOUDS = [[4, 16, 3], [62, 9, 4], [83, 34, 2], [24, 66, 3], [70, 74, 3], [-4, 48, 2]];
  function clouds(veil) {
    const cc = II.scene.cloudConfig('Summer', 'plain', 'none');
    CLOUDS.forEach(([x, y, k], i) => {
      const c = II.scene.bakeCloud(70 + (i * 37) % 60, 18 + (i * 11) % 12, cc, Math.random);
      if (!c) return;
      c.className = 'fb-cloud';
      Object.assign(c.style, { left: x + 'vw', top: y + 'vh', width: c.width * k + 'px', animationDelay: -i * 13 + 's' });
      veil.appendChild(c);
      requestAnimationFrame(() => requestAnimationFrame(() => c.classList.add('is-on')));
    });
  }
  function fallIn(veil, ms) {
    _fell = true; _due = 0;
    if (II.tutorial && II.tutorial.ui) II.tutorial.ui.hide();
    document.documentElement.classList.remove('is-in-sky');
    veil.style.setProperty('--fall', ms + 'ms');
    veil.classList.add('is-falling');
    const name = el('fb-name', '<small>Ariminum, summer of 272 BCE</small>Rome marches on the Senones');
    // (over the march alone: skipped, it had come in across the army's cards)
    const marching = () => { const R = run(); return !R || R.S.phase === 'march'; };
    setTimeout(() => { if (marching()) name.classList.add('is-on'); }, ms * 0.7);
    const look = setInterval(() => { if (!marching()) { name.remove(); clearInterval(look); } }, 60);
    setTimeout(() => { name.classList.remove('is-on'); clearInterval(look); }, ms + 2600);
    setTimeout(() => { name.remove(); veil.classList.add('is-off'); }, ms + 3600);
    // (out of sight: the loading screen as every page has it again, for the way out)
    setTimeout(() => {
      veil.querySelectorAll('.fb-cloud').forEach(c => c.remove());
      veil.classList.remove('is-falling');
      document.documentElement.classList.remove('is-first-battle');
    }, ms + 4400);
  }
  async function boot(veil, leave) {
    _leave = leave;
    document.title = 'IMPERIUM INVICTUM';                 // (the window's, on Windows)
    // (no 3D on this machine: the title at once, whose campaign and battles have their 2D)
    if (!II.rts.view3d.supported()) { met(); location.replace(HOME + '?title=1'); return; }
    document.documentElement.classList.add('is-in-sky');
    try { clouds(veil); } catch (e) { console.warn('first-battle: no clouds', e); }
    SBX.bare = { onFall: ms => fallIn(veil, ms), wait: waits };
    cardAhead();
    if (!TOUCH) veil.classList.add('is-waiting');           // (its bar: front-door.css)
    document.getElementById('sandbox-config-root').hidden = true;
    if (TOUCH) II.rtsView.options.sharp = 0.75;
    _due = WAIT_MOST * 3;
    startLand();
    titleBehind();
    fetchAhead().catch(e => console.warn('first-battle: the campaign was not fetched ahead', e));
    const area = document.getElementById('battlearea');
    while (getComputedStyle(area).display === 'none') await sleep(30);
    const flat = !area.querySelector('.omen3d-morning');   // (motion reduced: no flight and no march, the sky fades off the field drawn up)
    const R = await onField(null);
    if (flat) fallIn(veil, 900);
    guide(R);
  }

  II.firstBattle = Object.assign(II.firstBattle || {}, { boot });
})();
