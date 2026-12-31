// ── The panels drawn once, unseen, under the loading screen (docs/features/performance-checks.md, check 16) ─────
// The first time the browser meets a new kind of drawing (a glass card, a shadow cut to a picture's shape, a dashed ring)
// the graphics card's driver makes a program for it, and the 3D map stands still meanwhile: 130–170 ms at the first event of
// a visit and at the first look at Diplomacy, in a browser that had played before too. So the kinds that take long are drawn
// here, a tenth of a second each, while the wordmark stands alone on the black (front-door.js riseWhenLaid): the black lets a
// thousandth through (front-door.css is-titled), so what lies under it is truly drawn, and seen by no one.
// The pieces wear the panels' own classes, so they follow a change of their look. A new kind of panel that stops the map at
// its first opening gets a piece here; which element costs is found by showing a panel's elements one by one.
//   II.rehearsal.run(then): then, once they are drawn (at most MOST ms, half a second mostly; MOST_FIRST on a first visit, whose every program is new). Made behind a battle (front-door.js ?behind=1) the
//   page isn't shown, so nothing is drawn: it waits there for the word that the battle is being left.
(function () {
  const MOST = 3200, MOST_FIRST = 6000, FRAMES = 3, EACH = 110;         // (ms a piece: drawn after the frame that shows it, taken away sooner it never was)
  const ico = n => '<span class="roman-ico roman-ico--' + n + '"></span>';
  const card = (cls, html) => '<div class="ii-modal__card ' + cls + '">' + html + '</div>';
  // Each on a layer of its own: the driver's program differs by the picture it is drawn into too (four samples a px or one, by what else is on
  // that picture), so a coin drawn beside a panel's shapes had made the wrong one
  const apart = html => '<div class="ii-rehearsal__apart">' + html + '</div>', chip = (cls, icon, html) => '<button type="button" class="alert-chip ' + cls + '"><span class="alert-chip__ico roman-ico roman-ico--' + icon + '"></span>' + (html || '') + '</button>';
  const PIECES = [
    // what the game's bars have and the title's haven't: the alert rail's coins (their gilt: 130 ms), the people's medal and its shadow (35),
    // the message at the foot: 0.1 to 0.2 s as the camera landed on a new campaign (2026-12-26; Chrome's trace names each program made: gpu.dawn)
    apart(chip('alert-chip--coin has-n', 'urbs', '<b class="alert-chip__n">7</b>') + chip('alert-chip--coin', 'caduceus') + chip('alert-chip--answer', 'navis', '<span class="alert-chip__t">I</span>') + chip('alert-chip--reward', 'navis', '<span class="alert-chip__t">I</span>'))
      + apart('<span class="tb-realm__medal"><img class="ii-heraldry" src="img/heraldry/rome.png" alt=""></span>') + apart('<div id="msgbar">The First Syrian War</div>'),
    // the welcome's letter
    '<div class="ii-modal__card ii-modal__card--dialog ii-modal__card--notice dlg-accented ii-rehearsal__alone"><div class="notice__hero"><span class="notice__emblem"><img class="ii-heraldry" src="img/heraldry/rome.png" alt=""></span><div><div class="notice__eyebrow">I</div><div class="notice__title notice__title--accent">I</div></div></div>'
      + '<div class="ii-modal__body"><blockquote class="notice__quote notice__letter">I</blockquote><div class="notice__from">I</div></div><div class="ii-modal__actions notice__foot"><strong class="notice__goal">I</strong><button type="button" class="btn ii-modal__btn ii-modal__btn--go">I</button></div></div>',
    // an event: the glass and its shadow, the seal, the painted picture, the answers
    '<div id="eventbox" class="ii-modal__card ii-modal__card--dialog dlg-accented ev-card ev-card--spread" data-source="realm"><div class="ek-head"><div class="ek-band">' + ico('urbs') + '<b>I</b></div><header class="ev-plate"><span class="notice__emblem ev-emblem ev-emblem--seal">' + ico('torch')
      + '</span><div class="ev-ident"><div class="ev-eyebrow">I</div><h2 class="ev-title">I</h2></div></header></div><figure class="ev-pic ev-pic--painted"><img alt="" src="img/events/incendium-rome.webp"><span class="ev-tags"><span class="ev-tag">I</span></span></figure>'
      + '<div class="ev-answers"><button type="button" class="ev-answer"><b>I</b></button><button type="button" class="ev-answer ev-answer--danger"><b>I</b></button></div></div>',
    // Diplomacy: its small buttons, a power picked and one not; the power's page, on its banner (in its own two scrolling halves:
    // each is a picture of its own to the card)
    card('ii-modal__card--fit', '<div class="ii-modal__body"><div id="dip-powers" class="ii-modal__pane"><aside id="dip-list"><div class="dip-pows__hd"><span class="dip-envs">' + ico('caduceus') + '<button type="button" class="dip-env-add">+</button></span></div><button type="button" class="dip-sort">I</button>'
      + ['peace', 'war'].map((s, i) => '<button type="button" class="dip-pow' + (i ? '' : ' is-on') + '"><img class="ii-heraldry dip-medal" src="img/heraldry/rome.png" alt=""><span class="dip-pow__id"><b>I</b><span class="dip-state dip-state--' + s + '">'
        + ico(i ? 'gladii' : 'libra') + 'I</span></span><span class="dip-op"><i class="dip-neg" style="--l:40%;--w:10%"></i></span></button>').join('')
      + '<div class="dip-unmet"><span>I</span><button type="button"><img class="ii-heraldry dip-medal" src="img/heraldry/rome.png" alt=""></button></div></aside>'
      + '<div id="dip-dossier"><div class="dip-dos" style="--fc:#4488ff;--fl:#88aaff"><header class="dip-dos__hd" style="--art:url(\'' + new URL('img/heraldry/banners/rome.png', document.baseURI).href + '\')"><img class="ii-heraldry dip-medal dip-medal--lg" src="img/heraldry/rome.png" alt=""><div class="dip-dos__id"><b>I</b></div>'
      + '<div class="dip-dos__pills"><span class="dip-pill">' + ico('volumen') + 'I<span class="ii-q">?</span></span></div></header><div class="dip-dos__cols"><section><div class="dip-tug"><span class="dip-tug__bar" style="--you:40%"><i></i><b></b></span></div><div class="dip-tug is-unknown"><span class="dip-tug__bar"></span></div></section>'
      + '<section class="dip-dos__move"><div class="dip-verbs"><button type="button" class="dip-btn">' + ico('aureus') + '<span>I</span><em>I</em></button><button type="button" class="dip-btn" disabled>' + ico('scutum') + '<span>I<small>I</small></span></button><button type="button" class="dip-btn dip-btn--red">' + ico('gladii') + '<span>I</span></button></div></section></div></div></div></div></div>'),
    // the main menu's empty slot; Politics' side and its number
    card('ii-modal__card--dialog', '<div class="save-slot"><span class="save-slot__medal save-slot__medal--empty"></span><button type="button" class="btn ii-modal__btn ii-modal__btn--go">I</button></div>'),
    card('ii-modal__card--dialog pc-card', '<div class="pc-duels"><section class="pc-duel"><div class="pc-side pc--war"><div class="pc-top"><div class="pc-num"><strong>50</strong></div><i class="pc-mark">' + ico('capitolium') + '</i></div></div></section></div>'),
  ];
  // what a campaign's first moments had worked out on the spot, one a frame: the map's own lettering, the helper's bust, the fog's light
  const AHEAD = [
    () => mapFontSerif(),
    () => II.tutorial && II.tutorial.ui && II.tutorial.ui.bustSrc(II.utils.playerKey()),
    () => { const cap = factionCapitalRegion(II.utils.playerKey()); if (window._fogEnabled) II.mapRegions.lit(); else if (cap) II.mapRegions.litAhead([cap.id].concat(adj(cap.id)).map(String)); },
  ];
  const frame = () => new Promise(requestAnimationFrame);
  let _done = null;
  async function draw() {
    const stage = document.createElement('div');
    stage.className = 'ii-rehearsal';
    stage.setAttribute('aria-hidden', 'true');
    stage.inert = true;
    stage.innerHTML = PIECES.map(p => '<div hidden>' + p + '</div>').join('');
    document.body.append(stage);                         // (last in the page: an id asked for is still the panel's own)
    try {
      for (const f of AHEAD) { try { f(); } catch (e) { console.warn('rehearsal', e); } await frame(); }   // (first: a first visit's drawing may take up all the time there is)
      await Promise.all([...stage.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
      for (const p of stage.children) {
        if (!stage.isConnected) return;
        p.hidden = false;
        const t0 = performance.now();
        for (let i = 0; i < FRAMES || performance.now() - t0 < EACH; i++) await frame();
      }
      await dock(stage);
      await panels(stage);
    } finally { stage.remove(); }
  }
  // The dock, by its own hand: the capital's opened and closed again. Its first opening, a town's, an army's or a fleet's, was the
  // longest of all (0.11–0.14 s on a processor slowed twice), over half of it the browser laying out letters and icons it had not met
  async function dock(stage) {
    const cap = II.cityDock && G && G.regions && factionCapitalRegion(II.utils.playerKey());
    if (!cap || !stage.isConnected) return;
    const was = [G.selected, G.selectedArmy], b = document.body.classList;
    b.add('is-rehearsing');                              // (the game's bars are hidden at the title: dialogs.css)
    try {
      II.cityDock.open(cap.id);
      if (typeof _stableCityLabelAnchor === 'function') _stableCityLabelAnchor(cap.id);   // (the towns' names' places: 40 ms as the dive landed)
      const t0 = performance.now();
      for (let i = 0; i < FRAMES || performance.now() - t0 < EACH; i++) await frame();
    } finally { II.cityDock.close(true); [G.selected, G.selectedArmy] = was; b.remove('is-rehearsing'); }
  }
  // The four big panels, by their own hand: opened and shut again. The first opening of one took three to five times the second's (on a
  // processor slowed twice 48 ms against 13 for Missions, 80 / 21 Politics, 72 / 24 Diplomacy, 69 / 15 the Realm): letters, icons and styles
  // the browser had not met. (Politics drawn, not opened: its button may begin a sitting.)
  async function panels(stage) {
    const b = document.body.classList, frames = async () => { for (let i = 0; i < FRAMES; i++) await frame(); };
    const sel = window._diploSelectedFaction;
    for (const [open, close] of [
      [() => openMissionsModal(), () => closeMissionsModal()],
      [() => politicsUi.redraw(), () => politicsUi.close()],
      [() => openDiplomacy(), () => closeDiplomacy()],
      [() => openFactionsModal(), () => closeFactionsModal()],
      // (a town taken: its card came up with a frame of 40 ms of the card's driver, 2026-12-26)
      [() => II.settlement.preview(factionCapitalRegion(II.utils.playerKey())), () => II.settlement.preview(null)],
    ]) {
      if (!stage.isConnected || !G || !G.regions) return;
      b.add('is-rehearsing');
      try { open(); await frames(); } catch (e) { console.warn('rehearsal', e); } finally { try { close(); } catch (e) { console.warn('rehearsal', e); } b.remove('is-rehearsing'); }
      await frame();
    }
    window._diploSelectedFaction = sel;
  }
  const once = () => _done || (_done = Promise.race([draw(), new Promise(r => setTimeout(r, window.M3 && M3.bridging && M3.bridging() ? MOST_FIRST : MOST))]).catch(() => {})
    .then(() => document.querySelectorAll('.ii-rehearsal').forEach(e => e.remove())));

  const behind = window.parent !== window && new URLSearchParams(location.search).get('behind') === '1';
  if (behind) window.addEventListener('message', e => { if (e.source === window.parent && e.data === 'ii-title-wake') once(); });
  function run(then) { if (behind) then(); else once().then(then); }

  II.rehearsal = Object.assign(II.rehearsal || {}, { run });
})();
