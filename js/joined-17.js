// js/endturn-pieces.js
// ─────────────────────────────────────────────────────────────────────────────
// endturn-pieces.js — the player's End Turn, a few pieces a frame (docs/features/performance-checks-2d.md, check 9).
// The turn (endturn.js _endTurnSteps, the AI's in it: ai.js aiTurn) was one task of 0.2-0.4 s, the page frozen meanwhile. Its
// pieces are the same work in the same order; between them the screen is drawn. The game is half played there, so nothing
// else may touch it or show it: the player's hand and keys are let go by, the map stands as it was (II.map.hold, II.mapFx.still),
// and what wakes by itself asks working() first (the save, the tour, the waiting defences, the 3D map by way of
// II.frontDoor.covered). Whatever can't wait — the page hidden, the window another size — has the rest played at once.
// Load order: after endturn.js. Public surface: II.endturn.play, .working.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  // of a frame, for the turn (a piece more may run over): less after a frame that came late, a little more after one in time. A fixed
  // 11 beside the 3D map's own 10 to 15 on a slow processor had every frame of the turn late, 20 to 30 a second; and the other work
  // measured instead read too high on a phone now and then, and a turn went on for 0.9 s in place of 0.4 (2026-12-25)
  const MOST_MS = 11, LEAST_MS = 5, LATE_MS = 21;
  const STUCK_MS = 700;                  // no frame for so long: the rest at once
  let _turn = null, _gen = 0;            // the turn being played, and its campaign's count (endturn.js _turnGen)
  let _in = false;                       // a piece is running
  let _raf = 0, _late = 0;
  let _share = 8, _last = 0;             // ms of the next frame's; when the last one was
  let _press = false;                    // a press begun meanwhile: let go by to its end

  /** Between two pieces: the game is half played. */
  const working = () => !!_turn && !_in;

  function play() {
    if (_turn) return;
    if (document.hidden || II.map.moving() || !II.map.hold) { _runEndTurnLogic(); return; }   // (a map on the move is painted from the game as it goes)
    _gen = _turnGen;
    _turn = _beginTurn();
    if (!_turn) return;
    world(false);
    next();
  }
  // The map stands as it was / shows the game again.
  function world(on) {
    II.map.hold(!on);
    if (II.mapFx && II.mapFx.still) II.mapFx.still(!on);
  }
  function next() {
    _raf = requestAnimationFrame(t => {
      if (_last) _share = t - _last > LATE_MS ? Math.max(LEAST_MS, _share - 2) : Math.min(MOST_MS, _share + 0.5);
      _last = t;
      pieces(performance.now() + _share);
    });
    clearTimeout(_late);
    _late = setTimeout(finish, STUCK_MS);
  }
  function over() {
    cancelAnimationFrame(_raf);
    clearTimeout(_late);
    _turn = null; _last = 0;
  }
  function pieces(until) {
    if (!_turn) return;
    if (_gen !== _turnGen) { over(); world(true); return; }        // (another campaign since)
    let r = null, shown = false;
    _in = true;
    try {
      do {
        r = _turn.next();
        if (r.value === 'show') { world(true); shown = true; }
      } while (!r.done && (shown || performance.now() < until));
    } catch (e) {
      _in = false; over();
      if (!shown) world(true);
      _endTurnFailed(e);
      return;
    }
    _in = false;
    if (r.done) over(); else next();
  }
  /** The rest of the turn, at once. */
  function finish() { if (working()) { cancelAnimationFrame(_raf); pieces(Infinity); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); });
  window.addEventListener('pagehide', finish);
  window.addEventListener('resize', finish, true);

  // The player's hand meanwhile. A press begun then is let go by whole, so its end isn't taken for a click on what came up since.
  const stop = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  function hand(e) {
    if (e.type === 'pointerdown') _press = working();
    if (working() || _press) stop(e);
  }
  ['pointerdown', 'mousedown', 'touchstart', 'pointermove', 'mousemove', 'touchmove', 'click', 'dblclick', 'contextmenu'].forEach(t =>
    window.addEventListener(t, hand, { capture: true, passive: false }));
  // (the click comes after the release)
  ['pointerup', 'touchend', 'touchcancel'].forEach(t => window.addEventListener(t, () => { if (_press) setTimeout(() => { _press = false; }, 60); }, true));
  window.addEventListener('wheel', e => { if (working()) stop(e); }, { capture: true, passive: false });
  window.addEventListener('keydown', e => {
    if (!working()) return;
    if (e.ctrlKey || e.metaKey || /^F\d+$/.test(e.key)) e.stopImmediatePropagation(); else stop(e);   // (the browser's own keys are left to it)
  }, true);

  II.endturn = Object.assign(II.endturn || {}, { play, working });
})();

;
// js/endturn-screen.js
// ── The campaign's end ───────────────────────────────────────────────────────
// docs/features/Implemented/campaign-end-screen.md. After the people's own scene (endturn.js _endWithScene ← the
// triumph or the exodus, cutscene.js), over the map as the campaign left it, its HUD hidden (front-door.css
// body.fd-hud-off): the title's stone plate with the people's own words (II.flavour endWin / endLose), "Your campaign"
// (its numbers and chronicle) and "Play again as…" (the seven peoples on their banners, the one just played first).
// A loss is the same screen in ash and blood (screens.css #endscreen.ce--loss). New campaign and a people's banner go
// to the faction stage on that people (front-door.js ?new=), Main menu to the title (?title=1).
//
// The demo's end (edition.js) is the same screen: "The War Goes On", the demo's seasons and what the full game adds.
//
// Public surface: showEndScreen(won, message, sceneShown) (global, as before), II.endturn.showEndScreen, II.endturn.showDemoEnd.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const esc = s => escapeHtml(String(s == null ? '' : s));
  const ico = k => '<span class="roman-ico roman-ico--' + k + '" aria-hidden="true"></span>';
  // 9,340 → "9,340"; 61,400 → "61.4k"
  const num = n => { n = Math.round(n || 0); return n >= 10000 ? (Math.round(n / 100) / 10) + 'k' : n.toLocaleString('en-US'); };
  const STYLE_SUB = { election: 'elections', favour: 'royal favour', assembly: 'the vote' };

  const titleCase = s => s.charAt(0) + s.slice(1).toLowerCase();
  const peopleName = fid => { const t = FACTION_TABS.find(x => x.id === fid); return titleCase(t ? t.name : String(fid)); };
  // a people's council by name, as the faction stage gives it (front-door.js councilName)
  function councilName(fid) {
    const rc = (typeof RULING_CLASSES !== 'undefined' && RULING_CLASSES[fid]) || null;
    const t = rc && rc.words && rc.words.topbar ? rc.words.topbar.replace(/^Politics\s*&\s*/i, '') : '';
    return !t ? '' : /^the /i.test(t) ? 'The ' + t.slice(4) : 'The ' + t;
  }
  // the home city the campaign was fought from: the camera's place, won or lost
  function homeCity() {
    const prov = typeof playerHomeProvinceKey === 'function' ? playerHomeProvinceKey() : null;
    return (prov && typeof provinceCapital === 'function' ? provinceCapital(prov) : null) || factionCapitalRegion(II.utils.playerKey());
  }
  // To the title (?title=1: no studio card, no opening), or on to the faction stage on a people (?new=, front-door.js).
  const leave = fid => { window.location.href = window.location.pathname + '?title=1' + (fid ? '&new=' + encodeURIComponent(fid) + (G.start && G.start !== II.startDates.FIRST ? '&start=' + G.start : '') : ''); };

  function plateHtml(won) {
    const pk = II.utils.playerKey(), lore = (typeof FACTION_LORE !== 'undefined' && FACTION_LORE[pk]) || {};
    const turns = (G.stats && G.stats.turnCount) || G.turn || 0;
    return '<div class="fd-plate"><img class="fd-plate__eagle" src="img/title/eagle.png" alt="">'
      + '<div class="fd-tab"><img class="fd-tab__stone" src="img/title/tablet.png" alt="">'
      + '<h2 class="fd-tab__title">' + esc(II.flavour.t(won ? 'endWin' : 'endLose')) + '</h2>'
      + '<div class="fd-tab__line">' + esc(lore.title || II.flavour.playerName()) + '</div></div>'
      + '<div class="fd-plate__sub">' + (won ? 'Victory' : 'Defeat') + ' · ' + turns + ' turns · ' + esc(II.endturn.difficultyLabel(G.difficulty)) + '</div></div>';
  }

  function youHtml(title) {
    const s = G.stats || {}, mc = (G.missions && G.missions.counters) || {};
    const prov = typeof countOwnedProvinces === 'function' ? countOwnedProvinces(II.utils.playerKey()) : 0;
    const big = [['urbs', prov, 'Provinces held'], ['gladii', s.battlesWon, 'Battles won'],
      ['vexillum', s.regionsConquered, 'Regions taken'], ['aureus', s.goldEarned, 'Gold earned']];
    const small = [['Battles lost', num(s.battlesLost)], ['Regions lost', num(s.regionsLost)], ['Wars declared', num(s.warsDeclared)], ['Subjects', num(s.subjectsTaken)],
      ['Roads built', num(G.roadsBuilt)], ['Peak income', num(s.peakIncome) + '/t'], ['Gold spent', num(s.goldSpent)],
      [II.flavour.t('auguries'), num(mc.auguriesPerformed)], ['Espionage ops', num(mc.espionageActions)]];
    const ms = s.milestones || [];
    return '<section class="ce-panel ce-panel--you fd-panel"><div class="ce-head"><h2 class="ce-head__t">' + esc(title || 'Your campaign') + '</h2></div>'
      + '<div class="ce-big">' + big.map(([g, n, l]) => '<div class="ce-big__c">' + ico(g)
        + '<span class="ce-big__n" data-n="' + (Math.round(n || 0)) + '">' + num(n) + '</span><span class="ce-big__l">' + esc(l) + '</span></div>').join('') + '</div>'
      + '<div class="ce-small">' + small.map(([l, v]) => '<div class="ce-small__r"><span>' + esc(l) + '</span><b>' + esc(v) + '</b></div>').join('') + '</div>'
      + (ms.length ? '<div class="ce-chron"><span class="fd-eyebrow">Chronicle</span><div class="ce-chron__list">'
        + ms.map(m => '<div class="ce-chron__e' + ((m.weight || 0) >= 7 ? ' ce-chron__e--big' : '') + '" data-w="' + (m.weight || 1) + '">'
          + '<span class="ce-chron__t">T' + esc(m.turn) + '</span><span>' + esc(m.text) + '</span></div>').join('')
        + '</div></div>' : '')
      + '</section>';
  }

  function nextHtml(won) {
    const pk = II.utils.playerKey();
    const order = [pk].concat(PLAYABLE_START_FACTIONS.filter(f => f !== pk));
    return '<section class="ce-panel ce-panel--next fd-panel"><div class="ce-head">'
      + '<h2 class="ce-head__t">' + (won ? 'Play again as…' : 'Try again as…') + '</h2><span class="ce-head__k">Seven peoples · ' + II.startDates.label() + '</span></div>'
      + '<div class="ce-peoples">' + order.map((fid, i) => {
          const sp = II.armies.specialOf(fid), played = fid === pk, council = councilName(fid);
          const ban = II.heraldry.banner(fid), pitch = II.flavour.of(fid).pitch;
          return '<button type="button" class="ce-p' + (played ? ' ce-p--played' : '') + '" data-fid="' + fid + '"'
            + ' style="--fl:' + ((FACTION_DATA[fid] || {}).light || '') + ';' + (ban ? '--ban:url(' + ban + ');' : '') + 'animation-delay:' + (0.7 + i * 0.07) + 's">'
            + '<span class="ce-p__ban"><span class="ce-p__txt"><span class="ce-p__name">' + esc(peopleName(fid))
            + (played ? '<span class="ce-p__tag">' + (won ? 'Won' : 'Fallen') + '</span>' : '') + '</span>'
            + (pitch ? '<span class="ce-p__hook">' + esc(pitch) + '</span>' : '') + '</span></span>'
            + '<span class="ce-p__side">' + (council ? '<span class="ce-p__v"><span class="ce-p__k">Council</span>' + esc(council) + '</span>' : '')
            + (sp ? '<span class="ce-p__v"><span class="ce-p__k">Special</span>' + esc(sp.name) + '</span>' : '') + '</span></button>';
        }).join('') + '</div>'
      + '<div class="ce-go"><button type="button" class="fd-begin" data-ce="new"><span class="fd-begin__k">' + (won ? 'A new war' : 'Rise again') + '</span>'
      + '<span class="fd-begin__v">New campaign ›</span></button><button type="button" class="ce-menu" data-ce="menu">Main menu</button></div>'
      + '</section>';
  }

  // The plate's words are each people's own, some long ("The house of Antigonus falls..."): smaller until they fit.
  function fitTitle(screen) {
    const tab = screen.querySelector('.fd-tab'), title = screen.querySelector('.fd-tab__title');
    if (!tab || !title) return;
    title.style.fontSize = '';
    let px = parseFloat(getComputedStyle(title).fontSize);
    while (title.scrollWidth > tab.clientWidth - 24 && px > 9) { px -= 1; title.style.fontSize = px + 'px'; }
  }
  // The left panel is given the right one's height; its chronicle keeps what fits, the slightest moments (then the
  // earliest) giving way first, in the campaign's order. The last line, how it ended, always stays.
  function fit(screen) {
    if (screen.style.display !== 'flex') return;
    fitTitle(screen);
    const you = screen.querySelector('.ce-panel--you'), next = screen.querySelector('.ce-panel--next');
    if (!you || !next) return;
    const ch = you.querySelector('.ce-chron'), es = [...you.querySelectorAll('.ce-chron__e')];
    es.forEach(e => { e.hidden = false; }); if (ch) ch.hidden = false;
    you.style.height = next.offsetHeight + 'px';
    const over = () => ch && ch.scrollHeight > ch.clientHeight + 1;
    const byLeast = es.slice(0, -1).map((e, i) => ({ e, w: +e.dataset.w, i })).sort((a, b) => a.w - b.w || a.i - b.i);
    for (const x of byLeast) { if (!over()) break; x.e.hidden = true; }
    if (ch && es.every(e => e.hidden)) ch.hidden = true;
  }
  // The four great numbers count up as their panel rises.
  function countUp(screen) {
    const cells = [...screen.querySelectorAll('.ce-big__n')];
    if (II.utils.prefersReducedMotion()) return;
    const t0 = performance.now() + 450, DUR = 1100;
    cells.forEach(c => { c.textContent = '0'; });
    const step = now => {
      const k = Math.max(0, Math.min(1, (now - t0) / DUR)), e = 1 - Math.pow(1 - k, 3);
      cells.forEach(c => { c.textContent = num(+c.dataset.n * e); });
      if (k < 1 && screen.style.display === 'flex') requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ── The demo's end (docs/features/demo.md §2; edition.js) ──
  // After its last turn, over the campaign as it stands: "The War Goes On", what the player did in the demo's seasons,
  // and what the full game adds: the other peoples on their banners (each opens its page), Follow on itch.io.
  const SEASONS = { 10: 'ten', 20: 'twenty', 30: 'thirty', 40: 'forty' };
  function demoPlateHtml() {
    const pk = II.utils.playerKey(), lore = (typeof FACTION_LORE !== 'undefined' && FACTION_LORE[pk]) || {};
    return '<div class="fd-plate"><img class="fd-plate__eagle" src="img/title/eagle.png" alt="">'
      + '<div class="fd-tab"><img class="fd-tab__stone" src="img/title/tablet.png" alt="">'
      + '<h2 class="fd-tab__title">The War Goes On</h2>'
      + '<div class="fd-tab__line">' + esc(lore.title || II.flavour.playerName()) + '</div></div>'
      + '<div class="fd-plate__sub">The demo ends here · ' + II.edition.cap + ' turns · ' + esc(II.endturn.difficultyLabel(G.difficulty)) + '</div></div>';
  }
  function fullHtml() {
    const others = PLAYABLE_START_FACTIONS.filter(f => !II.edition.plays(f));
    const pillar = (g, t, l) => '<div class="ce-pillar">' + ico(g) + '<span class="ce-pillar__t">' + t + '</span><span class="ce-pillar__l">' + l + '</span></div>';
    return '<section class="ce-panel ce-panel--next fd-panel"><div class="ce-head">'
      + '<h2 class="ce-head__t">In the full game</h2><span class="ce-head__k">Seven peoples · ' + II.startDates.label() + '</span></div>'
      + '<div class="ce-pillars">' + pillar('aquila', 'Six more peoples', 'Each its own start, wars and story.')
      + pillar('hora', 'No turn limit', 'Play on to empire, or to ruin.')
      + pillar('volumen', 'Tell me what you think', 'In the comments on the itch.io page.') + '</div>'
      + '<div class="ce-peoples">' + others.map((fid, i) => {
          const sp = II.armies.specialOf(fid), council = councilName(fid), ban = II.heraldry.banner(fid), pitch = II.flavour.of(fid).pitch;
          return '<button type="button" class="ce-p" data-fid="' + fid + '"'
            + ' style="--fl:' + ((FACTION_DATA[fid] || {}).light || '') + ';' + (ban ? '--ban:url(' + ban + ');' : '') + 'animation-delay:' + (0.7 + i * 0.07) + 's">'
            + '<span class="ce-p__ban"><span class="ce-p__txt"><span class="ce-p__name">' + esc(peopleName(fid)) + '</span>'
            + (pitch ? '<span class="ce-p__hook">' + esc(pitch) + '</span>' : '') + '</span></span>'
            + '<span class="ce-p__side">' + (council ? '<span class="ce-p__v"><span class="ce-p__k">Council</span>' + esc(council) + '</span>' : '')
            + (sp ? '<span class="ce-p__v"><span class="ce-p__k">Special</span>' + esc(sp.name) + '</span>' : '') + '</span></button>';
        }).join('') + '</div>'
      + '<div class="ce-go"><button type="button" class="fd-begin" data-ce="follow"><span class="fd-begin__k">The full game is coming</span>'
      + '<span class="fd-begin__v">Follow on itch.io ›</span></button><button type="button" class="ce-menu" data-ce="menu">Main menu</button></div>'
      + '</section>';
  }
  function showDemoEnd() {
    ensureStatsState();
    if (II.decisions) II.decisions.clearScreen();
    const screen = document.getElementById('endscreen'), cap = II.edition.cap;
    screen.className = 'ce--win ce--demo';
    screen.innerHTML = demoPlateHtml()
      + '<div class="ce-body">' + youHtml('Your ' + (SEASONS[cap] || cap) + ' seasons') + fullHtml() + '</div>';
    _open(screen);
  }

  let _wired = false;
  function showEndScreen(won, message, sceneShown) {
    if (!sceneShown) II.audio.play(won ? 'campaignWon' : 'campaignLost');   // (the scene played it)
    ensureStatsState();
    const screen = document.getElementById('endscreen');
    screen.className = won ? 'ce--win' : 'ce--loss';
    screen.innerHTML = plateHtml(won) + '<div class="ce-msg">' + esc(message) + '</div>'
      + '<div class="ce-body">' + youHtml() + nextHtml(won) + '</div>';
    _open(screen);
  }
  function _open(screen) {
    document.body.classList.add('fd-hud-off');
    if (II.map && II.map.closeChronicle) II.map.closeChronicle();   // (its rail would stand beside the screen)
    // the camera onto the home the campaign was fought from
    const home = homeCity();
    if (home && II.map && II.map.centreOn) { II.map.centreOn(home.id); if (typeof drawMap === 'function') drawMap(); }
    screen.style.display = 'flex';
    if (!_wired) {
      _wired = true;
      screen.addEventListener('click', e => {
        const p = e.target.closest('.ce-p'), b = e.target.closest('[data-ce]');
        if (p) leave(p.dataset.fid);
        else if (b && b.dataset.ce === 'follow') II.edition.openPage();
        else if (b) leave(b.dataset.ce === 'new' ? II.utils.playerKey() : null);
      });
      window.addEventListener('resize', () => fit(screen));
    }
    fit(screen);
    if (document.fonts) document.fonts.ready.then(() => fit(screen));
    countUp(screen);
  }
  window.showEndScreen = showEndScreen;

  II.endturn = Object.assign(II.endturn || {}, { showEndScreen, showDemoEnd });
})();

;
