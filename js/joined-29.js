// js/map-launch.js
// ─────────────────────────────────────────────────────────────────────────────
// map-launch.js — what the 2D map's first picture wants, made while the studio card plays. II.mapLaunch.
// docs/features/performance-checks-2d.md, check 19.
//
// The world's first picture is made once the card is by (front-door.js paintWorld), and all it is made of was worked out in it: the
// regions' grid, the ground's colours, the realms' colours, their names — 1.4 s of a phone in one frame, deaf to a tap, while the
// card's 9 s before had left it nearly idle (2026-12-25). Here each is worked out in steps, from the moment the title's world is
// chosen: a few ms a frame while the card moves, more while it stands still, most once it is gone.
//   • start() — front-door.js, the title's world chosen; nothing where the 3D map is in use (it has its own: map3d-view.js prepare)
//   • whenDone(fn) — fn once the first picture has all it wants (at once if it was never started)
//   • a maker (a generator) yields between its steps: 'wait' — nothing to do this frame; 'big' — the step that follows can't be cut
//     (tens of ms): it waits till nothing on the card moves (II.splash.calm), BIG_WAIT_MS at most (a sea's waves never stand)
// What the title's first seconds ask for (the towns' shapes and their harbours) is made after that, if the card leaves the time.
// Loads after the map's files and splash.js, before front-door.js (index.html, mobile.html); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const MOVING_MS = 4, STILL_MS = 10, ALONE_MS = 28;      // a frame's share: the card moving, standing, gone or going (then only bars and fades run, the compositor's)
  const BIG_WAIT_MS = 1500;
  let _it = null, _first = true, _raf = 0, _done = [];

  function* first() {
    yield* II.mapTerrain.launchSteps();
    yield* II.mapRegions.launchSteps();
    yield* II.mapLabels.launchSteps();
    yield 'big';
    if (II.mapRoads && II.mapRoads.fxData) II.mapRoads.fxData();
  }
  function* then() {
    if (!II.mapTowns.shapesAhead || !II.mapHarbours) return;
    yield 'big';
    const towns = II.mapTowns.shapesAhead();
    while (towns && II.mapHarbours.siteAll(towns, performance.now() + 3)) yield;
  }
  const gone = () => !II.splash || !II.splash.isOn || !II.splash.isOn() || II.splash.leaving();
  let _held = 0;                                          // since when a big step waits
  function frame() {
    _raf = 0;
    if (!_it) return;
    const t = performance.now(), out = gone(), still = out || II.splash.calm(), end = t + (out ? ALONE_MS : still ? STILL_MS : MOVING_MS);
    if (_held && !still && t - _held < BIG_WAIT_MS) { _raf = requestAnimationFrame(frame); return; }
    _held = 0;
    try {
      do {
        const r = _it.next();
        if (r.done) { if (_first) { over(); if (!out) { _it = then(); break; } } _it = null; return; }
        if (r.value === 'wait') break;
        if (r.value === 'big' && !still) { _held = t; break; }
      } while (performance.now() < end);
    } catch (e) { console.error('the map made ahead', e); _it = null; over(); return; }
    _raf = requestAnimationFrame(frame);
  }
  function over() { _first = false; _done.splice(0).forEach(fn => fn()); }

  II.mapLaunch = {
    start() {
      if (_it || !_first || (II.map3d && II.map3d.wanted && II.map3d.wanted() && II.map3d.supported() && !II.map3d.failed())) return;
      _it = first();
      _raf = requestAnimationFrame(frame);
    },
    whenDone(fn) {
      if (!_it && _first) { _first = false; fn(); return; }        // (never started: made in the picture, as it was)
      if (_first) { _done.push(fn); return; }
      _it = null; cancelAnimationFrame(_raf);                      // (the picture now: what was left for the title makes itself)
      fn();
    },
  };
})();

;
// js/front-door-cover.js
// ─────────────────────────────────────────────────────────────────────────────
// front-door-cover.js — one world put in place of another, never seen half done (the user, 2026-12-23: New Campaign over a
// saved game showed the faction screen on the save's map, then the new one laid under it for 6 s; and of a cut to black and
// back: "you need to kind of blend this better, maybe not go for a full black screen"). The map on the screen goes out of
// focus and dims, all that stands over it fading with it; the world is changed under that picture — owners, season, names,
// towns, camera, the panels' pictures —; then the new map comes up in the same dim blur, and into focus as the light
// returns. The pictures move by the compositor alone, so they drift on whatever the page is busy with. The wordmark and its
// bar stand over them from the first moment: on the title it is the title's own, come down to the middle (the user: "the
// logo and the loading bar take way too long … they need to come together").
//   II.frontDoor.cover(change, { unseen, dress, settle, lifted })
//     change:  the world itself. unseen: nothing of it shows on the screen by itself (the front door's: the map is held,
//              the HUD hidden), so it begins at once, under the picture as it comes in; else once that covers the screen
//     dress:   what stands over the map, once the picture covers the screen and the world is changed
//     settle:  the camera and what is placed by it, once the world is laid; before anything of it is drawn
//     lifted:  as the new map begins to come into focus
//   II.frontDoor.soften(change) → a promise: the same for the flat map alone, the panels over it as they are (another date
//     chosen on the faction stage, front-door.js): its layers take 1–2 s to make again, more on a phone
// Loads before front-door.js (index.html, mobile.html); front-door.css .fd-cover has the times.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const IN_MS = 500, TURN_MS = 300, OUT_MS = 1200;       // out of focus; the one map well into the other; into focus (front-door.css too)
  const PICS_MS = 1200;                                  // the longest the sheet's pictures are waited for
  const STILL_W = 480, LOOK = 'blur(5px) brightness(0.42) saturate(0.8)', SOFT = 'blur(5px) brightness(0.62) saturate(0.85)';   // the picture's px across; its blur is of those px
  const src = document.querySelector('#loading-screen .fd-plate'), bar = document.querySelector('#loading-screen .fd-loading');
  const el = (cls, tag) => { const e = document.createElement(tag || 'div'); e.className = cls; return e; };
  const cover = el('fd-cover'), map = el('fd-cover__map'), was = el('fd-cover__still', 'canvas'), now = el('fd-cover__still fd-cover__still--now', 'canvas'), mark = el('fd-cover__mark');
  cover.hidden = true;
  if (src) mark.append(src.cloneNode(true));
  if (bar) { const b = bar.cloneNode(true); b.querySelectorAll('[id]').forEach(e => { e.className = e.id; e.removeAttribute('id'); }); mark.append(b); }
  map.append(was, now);
  cover.append(map, mark);
  document.body.append(cover);

  let _on = false;
  const after = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => (function f() { if (n-- <= 0) r(); else requestAnimationFrame(f); })());
  // two frames in a row on time (within CALM_MAX_MS): the page has caught up
  const CALM_MAX_MS = 2500;
  async function calm() {
    const t0 = performance.now();
    for (let run = 0, last = t0; run < 2 && last - t0 < CALM_MAX_MS;) { await frames(1); const n = performance.now(); run = n - last < 50 ? run + 1 : 0; last = n; }
  }
  const in3d = () => !!(II.map3d && II.map3d.up && II.map3d.up());
  // no key reaches the game meanwhile (a turn ended unseen)
  window.addEventListener('keydown', e => { if (_on) e.stopImmediatePropagation(); }, true);

  // the map on the screen, small, soft and dim, onto cv: → a promise
  function still(cv, look) {
    const draw = pic => {
      const m = document.getElementById('maparea').getBoundingClientRect(), h = Math.max(1, Math.round(STILL_W * m.height / m.width)), g = cv.getContext('2d', in3d() ? undefined : { willReadFrequently: true }), out = 14;
      cv.width = STILL_W; cv.height = h;
      if (!look) cv.style.cssText = 'left:' + m.left + 'px;top:' + m.top + 'px;width:' + m.width + 'px;height:' + m.height + 'px';
      g.fillStyle = getComputedStyle(cover).color;        // (the ink, where there is no picture)
      g.fillRect(0, 0, STILL_W, h);
      if (!pic) return;
      g.imageSmoothingQuality = 'high';
      g.filter = look || LOOK;
      g.drawImage(pic, -out, -out * h / STILL_W, STILL_W + out * 2, h + out * 2 * h / STILL_W);   // (a little over: a blur fades at its edge)
      // (drawn now: left to the GPU, the fade began on an empty picture, a dip to black. Over the 3D map it is the GPU's all the same, and is
      // given two frames instead, all but unseen: asked for here the page stood 0.2 s till the card had caught up, 2026-12-26)
      if (g.getContextAttributes().willReadFrequently) g.getImageData(0, 0, 1, 1);
    };
    if (!in3d()) { draw(mapCanvas); return Promise.resolve(); }
    return new Promise(done => II.map3d.snapshot(pic => { draw(pic); if (pic) pic.remove(); done(); }));
  }
  // the pictures of what comes in, decoded: they stood blank for the first half second
  const pictures = () => Promise.race([after(PICS_MS), Promise.all([...document.querySelectorAll('#fd-root .fd-sheet img')].map(i => (i.decode ? i.decode().catch(() => {}) : 0)))]);

  // the title's wordmark, if it stands: the picture's own takes its place there and comes down to the middle
  function fromTitle() {
    const mine = mark.querySelector('.fd-plate'), its = document.querySelector('#fd-root .fd-mark:not(.is-off) .fd-tab');
    mine.style.transform = '';
    if (!its) return;
    const a = its.getBoundingClientRect(), b = mine.querySelector('.fd-tab').getBoundingClientRect();
    mine.style.transform = 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px)';
    cover.classList.add('is-from-title');
    const old = its.closest('.fd-mark');
    old.classList.add('is-landing', 'is-off');           // (gone at once, this one in its place)
    setTimeout(() => old.classList.remove('is-landing'), 100);
    mine.getBoundingClientRect();
  }

  const note = what => { try { performance.mark('cover:' + what); } catch (e) { /* no marks */ } };
  async function run(change, o) {
    note('asked');
    await still(was);
    cover.className = 'fd-cover is-near';
    cover.hidden = false;
    if (in3d()) await frames(2);
    fromTitle();
    cover.getBoundingClientRect();
    cover.classList.add('is-on');
    mark.querySelector('.fd-plate').style.transform = '';
    const shut = after(IN_MS + 20);
    await frames(2);                                     // (the fade under way, before the page is busy)
    if (!o.unseen) await shut;
    const map3d = in3d();
    if (map3d) II.map3d.hold(true);
    try {
      note('begun');
      await change();
      note('changed');
      const laid = map3d ? II.map3d.worldNow() : null;
      await shut;
      if (o.dress) o.dress();
      await Promise.all([laid, pictures()]);
      note('laid');
      if (o.settle) o.settle();
    } finally {
      if (map3d) await II.map3d.hold(false);
      else { countryNamePx(); await calm(); }            // (the flat map's own work for the names, ~0.7 s, else done as it comes into focus)
      note('drawn');
      await still(now);
      if (in3d()) await frames(2);
      cover.classList.add('is-turned');                  // the new map in the old one's place, both out of focus
      await after(TURN_MS);
      _on = false;
      cover.classList.add('is-lifting');
      note('lifted');
      setTimeout(() => { if (_on) return; cover.hidden = true; was.width = now.width = 0; }, OUT_MS + 60);
    }
    if (o.lifted) o.lifted();
  }

  // ── the flat map alone ──
  const SOFT_IN_MS = 260, SOFT_OUT_MS = 800;             // (front-door.css .fd-soft too)
  const soft = el('fd-soft'), softWas = el('fd-soft__still', 'canvas'), softNow = el('fd-soft__still fd-soft__still--now', 'canvas');
  soft.hidden = true;
  soft.append(softWas, softNow);
  async function soften(change) {
    const area = document.getElementById('maparea');
    if (!soft.parentNode) area.insertBefore(soft, document.getElementById('fd-root'));
    still(softWas, SOFT);
    soft.className = 'fd-soft';
    soft.hidden = false;
    soft.getBoundingClientRect();
    soft.classList.add('is-on');
    await frames(2);
    await after(SOFT_IN_MS);
    try { await change(); } finally {
      still(softNow, SOFT);
      soft.classList.add('is-turned');
      await after(TURN_MS);
      soft.classList.add('is-lifting');
      setTimeout(() => { if (!soft.classList.contains('is-lifting')) return; soft.hidden = true; softWas.width = softNow.width = 0; }, SOFT_OUT_MS + 60);
    }
  }

  II.frontDoor = Object.assign(II.frontDoor || {}, {
    soften,
    /** false: one is under way already. */
    cover(change, o) {
      if (_on) return false;
      _on = true;
      run(change, o || {}).catch(e => { console.error('the world could not be changed', e); });
      return true;
    },
    /** How much larger the old map's picture is by now (fdCoverDrift). */
    coverGrown: () => new DOMMatrix(getComputedStyle(was).transform).a || 1,
    // (a turn half played, endturn-pieces.js, is a world being changed too)
    covered: () => _on || !!(II.endturn.working && II.endturn.working()),
  });
})();

;
// js/front-door.js
// ─────────────────────────────────────────────────────────────────────────────
// front-door.js — the front door: the loading screen, the title, the faction stage and the fall
// into the campaign, over the campaign map itself (docs/features/Implemented/title-faction-v2.md). II.frontDoor.
//
// The stages:
//   loading → the opening on the black (index.html's markup), after the studio card (splash.js):
//             "SedIsa Studios presents", then the wordmark alone in the middle. Once the map has
//             painted, the black lifts on the whole table and the wordmark moves up into the title.
//   title   → the camera comes down from the table into the world: the last save's (its year, its
//             fog, its realm and its table) or 272 BCE, then drifts — round your realm, or along
//             the Mediterranean's ports. The menu: Continue (the newest save), New Campaign, Load
//             Game, How to Play, Custom Battle; Settings, Controls, About.
//   select  → 272 BCE (a save's world rewinds under a dissolve), the seven capitals pinned, the
//             roster, the sheet; the picked realm framed in the room between them, onto the table
//             if it lies at the map's edge, the table that people's.
//   dive    → Begin: the fog settles where you stand, then the camera falls into the capital
//             (Continue and Load: into your army or capital), its name written in the sky.
//   game    → the HUD comes in, then the turn's pop-ups (held by setEventsDeferred until then).
//   leaving → Custom Battle: the loading screen comes back over the title (leaveFor), then
//             battle-sandbox.html, which opens on it. Back from there (?title=1): no studio card
//             or opening, the loading screen with its bar until the world has painted.
// The map shows the realms and their names alone until the dive (II.map.setNamesOnly); its own
// repaints wait while the camera moves (front-door-camera.js). The campaign's hotkeys wait for the
// game. Loads last, after every game script (index.html, mobile.html).
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const C = II.frontDoor.camera;
  const maparea = document.getElementById('maparea');
  if (!maparea) return;

  // ── what the stages read ────────────────────────────────────────────────────────────────
  const PLAYABLE = PLAYABLE_START_FACTIONS;
  const STYLE = {
    election: { sub: 'elections', tip: 'Its blocs elect your officers; their influence follows your deeds and gifts.' },
    favour:   { sub: 'royal favour', tip: 'You raise favourites to office with a standing grant, kept up by gifts.' },
    assembly: { sub: 'the vote', tip: 'You put a bloc’s course to a vote; the chance shows before you call it.' },
  };
  const CLASSES = [['heavy', 'troops'], ['light', 'lightInf'], ['cav', 'cavalry'], ['arc', 'archers']];
  // The fresh world's drift: along the Mediterranean's ports, from Rome east and back by Africa and Hispania (the camera
  // comes down onto its first: Rome, the user, 2026-12-12 — not Hispania).
  const ROUTE = ['roma_cap', 'tarentum', 'athenae', 'byzantium', 'sinope', 'antiochia', 'alexandria', 'cyrene', 'knossos', 'syracusae', 'carthago', 'arse', 'massilia'];
  const SELECT_Z = [1.6, 2.0];    // the faction stage: the living map's extras, short of the town chips
  const DIVE_Z = 3 * MAP_ART_SCALE, BACK_Z = 2.6 * MAP_ART_SCALE;   // the fall lands in the detail view, the towns shown
  const DRIFT = { fresh: 16, save: 8 };   // screen px a second
  const FACTION_KEY = 'ii_front_faction';  // the faction last picked, picked again next time

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const ico = k => '<span class="roman-ico roman-ico--' + k + '" aria-hidden="true"></span>';
  const q = (html, label) => (II.help && II.help.mark ? II.help.mark(html, label) : '');
  const fd = fid => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid]) || {};
  const tab = fid => FACTION_TABS.find(t => t.id === fid) || { name: String(fid).toUpperCase() };
  const lore = fid => FACTION_LORE[fid] || {};
  const medal = (fid, cls) => '<span class="fd-medal' + (cls ? ' ' + cls : '') + '">' + II.heraldry.medal(fid) + '</span>';
  const titleCase = s => s.charAt(0) + s.slice(1).toLowerCase();
  const owned = fid => G.regions.filter(r => r.owner === fid);
  const capitalOf = fid => (typeof factionCapitalRegion === 'function' ? factionCapitalRegion(fid) : null) || owned(fid).find(r => r.capital) || owned(fid)[0] || null;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage off */ } },
  };

  let stage = 'loading', hoverFid = null;
  let tutorialMode = false;   // the faction stage reached from the menu's Tutorial (tutorial.js)
  let battleMode = null;      // the battles picked on the sheet (battle-mode.js): its own first pick until one is made
  // The date a new campaign opens at (START_DATES), chosen on the faction stage (toDate); ?start=<date> asks for one
  let startDate = (() => { const d = new URLSearchParams(location.search).get('start'); return d && II.startDates.has(d) ? d : II.startDates.FIRST; })();
  const TITLE_URL = location.pathname + '?title=1' + (startDate !== II.startDates.FIRST ? '&start=' + startDate : '');
  // ?new=<fid>: the campaign's end screen asked for a new campaign as that people (endturn-screen.js); the loading screen
  // lifts on the faction stage itself (liftToSelect), and the address loses it, so a reload is the plain title
  const NEW_AS = (() => { const f = new URLSearchParams(location.search).get('new'); return PLAYABLE.indexOf(f) >= 0 ? f : null; })();
  if (NEW_AS) { store.set(FACTION_KEY, NEW_AS); history.replaceState(null, '', TITLE_URL); }
  // ?open=<slot>: a campaign left to start the page again (the 3D map's restart, map3d-view.js); its world under the title
  // from the start, opened once the title stands
  const OPEN = new URLSearchParams(location.search).get('open');
  if (OPEN) history.replaceState(null, '', TITLE_URL);
  let selFid = PLAYABLE.indexOf(store.get(FACTION_KEY)) >= 0 ? store.get(FACTION_KEY) : 'rome';
  let askAtBegin = !!NEW_AS;   // (that the auto-save will be replaced: asked by the menu's New Campaign, which this way skips)
  let titleMode = 'fresh', loadedSlot = null, FRESH = null, savedAt = null;

  const dateWanted = () => (tutorialMode ? II.startDates.FIRST : startDate);   // (the tour is told of 272)

  // ── the world under the title: the last save's, else 272 BCE ───────────────────────────
  const pickSave = () => (typeof pickNewestCompatibleSave === 'function' ? pickNewestCompatibleSave() : null);
  // The world, not the moment it was saved in: nothing selected (no outlines, no orders lit, no
  // chip); Continue still falls to the place that was.
  function loadSave(slot) {
    if (!loadGame(slot)) return false;
    works(false);
    savedAt = G.selected;
    G.selected = null;
    G.selectedArmy = null;
    refresh();
    titleMode = 'save'; loadedSlot = slot;
    return true;
  }
  // loadGame()'s restore steps, for a new campaign's world: the 272 BCE one kept at boot, or another date's made from it.
  function restoreFresh() {
    const data = II.startDates.world(FRESH, dateWanted());
    if (II.decisions) II.decisions.clearScreen();   // the save's pop-ups, held for the dive, aren't this world's
    Object.keys(G).forEach(k => { delete G[k]; });
    Object.assign(G, data);
    if (typeof markFogDirty === 'function') markFogDirty();
    initBuildings();
    if (typeof applyDifficulty === 'function') applyDifficulty('normal');
    if (II.mapModes) II.mapModes.reset();
    if (typeof markOwnershipDirty === 'function') markOwnershipDirty();
    refresh();
    titleMode = 'fresh'; loadedSlot = null;
  }
  // On the 3D map the opening world's finished towns are read while a save's title stands, for New Campaign (map3d-kept.js),
  // and the other way round, a save's while the opening one stands, for Continue
  const flatMap = () => !(II.map3d && II.map3d.inUse && II.map3d.inUse());
  function newAhead() {
    const save = titleMode === 'save';
    if (!flatMap()) {
      if (save) M3.kept.saved();                       // (kept already: nothing to do)
      if (save || pickSave()) M3.kept.ahead(save ? 'new' : 'save');   // (in a worker)
    }
  }
  const tableFor = fid => { if (II.map.table) II.map.table.faction(fid || null); };

  // ── the title's drift ──────────────────────────────────────────────────────────────────
  function realmCentre(fid) {
    const pts = owned(fid).map(r => nodeXY(r)), cap = capitalOf(fid);
    if (!pts.length) return cap ? nodeXY(cap) : { x: mapW / 2, y: mapH / 2 };
    const c = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
    if (cap) { const k = nodeXY(cap); c.x = (c.x + k.x) / 2; c.y = (c.y + k.y) / 2; }
    return c;
  }
  // A closed path (points, smoothed through by Catmull-Rom if `smooth`) and its length along the way.
  function loop(pts, smooth) {
    const cat = (a, b, c, d, t) => {
      const t2 = t * t, t3 = t2 * t;
      const f = k => 0.5 * ((2 * b[k]) + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t3);
      return { x: f('x'), y: f('y') };
    };
    const out = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      if (!smooth) { out.push(pts[i]); continue; }
      for (let k = 0; k < 40; k++) out.push(cat(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n], k / 40));
    }
    const cum = [0];
    for (let i = 1; i <= out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i % out.length].x - out[i - 1].x, out[i % out.length].y - out[i - 1].y));
    return { pts: out, cum, total: cum[cum.length - 1] };
  }
  function pointAt(p, s) {
    let lo = 0, hi = p.cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p.cum[m] <= s) lo = m; else hi = m; }
    const a = p.pts[lo], b = p.pts[(lo + 1) % p.pts.length], f = (s - p.cum[lo]) / ((p.cum[lo + 1] - p.cum[lo]) || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }
  // Where a save's title comes down: your capital (a realm's middle fell in the sea once it held lands far off: Rome's,
  // off Hispania — the user, 2026-12-12), else the realm's middle
  function homeOf(fid) { const cap = capitalOf(fid); return cap ? nodeXY(cap) : realmCentre(fid); }
  // A save's: an orbit round your capital. The fresh world's: the route of the ports.
  function titlePath() {
    const z = C.titleZ();
    if (titleMode === 'save') {
      const c = homeOf(II.utils.playerKey()), rx = 0.07 * mapW / z, ry = 0.045 * mapH / z, pts = [];
      for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; pts.push({ x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry }); }
      return loop(pts, false);
    }
    return loop(ROUTE.map(id => R(id)).filter(Boolean).map(r => nodeXY(r)), true);
  }
  // The drift keeps to the map (the table is for the faction stage and the edges of the world).
  function titleViewOf(path) {
    const z = C.titleZ();
    return s => { const p = pointAt(path, s); return C.viewAt(p.x, p.y, z, mapW * 0.5, mapH * 0.6, C.mapBox()); };
  }
  let _titlePrepared = false;
  function prepareTitle() {
    const path = titlePath(), z = C.titleZ();
    C.buildDrift(titleViewOf(path), path.total, DRIFT[titleMode] / z);
    _titlePrepared = true;
  }
  /** Down from where the camera is to the title's view, then the drift. */
  function settleTitle(ms) {
    if (!_titlePrepared) prepareTitle();
    _titlePrepared = false;
    C.glide(C.driftView(), ms, () => { if (stage !== 'title') return; if (!II.mainMenu.isOpen()) C.startDrift(); newAhead(); });   // (under a panel: when it closes)
  }

  // ── the DOM ─────────────────────────────────────────────────────────────────────────────
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  const root = el('div'); root.id = 'fd-root';
  const catcher = el('div'); catcher.id = 'fd-catch';
  const shadeTitle = el('div', 'fd-shade fd-shade--title');
  const shadeSelect = el('div', 'fd-shade fd-shade--select is-off');
  const mark = el('div', 'fd-mark fd-fade is-off');
  const loadPlate = document.querySelector('#loading-screen .fd-plate');
  const plate = loadPlate ? loadPlate.cloneNode(true) : el('div', 'fd-plate');   // the wordmark, as the loading screen has it
  const loadBar = document.querySelector('#loading-screen .fd-loading');           // its bar and phrase, for leaveFor()'s veil
  mark.appendChild(plate);
  const menu = el('div', 'fd-menu fd-panel fd-live');
  const foot = el('nav', 'fd-foot fd-live',
    '<button type="button" data-act="settings">Settings</button>'
    + (document.body.classList.contains('is-touch-build') ? '' : '<button type="button" data-act="controls">Controls</button>')
    + '<button type="button" data-act="about">About</button><span class="fd-foot__ver">v1.1</span>');
  const menuDock = el('div', 'fd-menu-dock fd-fade fd-fade--down is-off');
  menuDock.append(menu, foot);
  // The demo's card at the right (edition.js card): the latest devlog, the road to release — the stops reached filled, the
  // next one red —, and where to follow the game. It comes and goes with the menu.
  const news = II.edition.card ? demoCard(II.edition.card) : null;
  function demoCard(C) {
    const link = (cls, url, html) => '<button type="button" class="' + cls + '" data-url="' + esc(url) + '">' + html + '</button>';
    return el('aside', 'fd-card fd-panel fd-live fd-fade fd-fade--right is-off',
      link('fd-card__news', C.devlog.url, '<img class="fd-card__pic" src="' + esc(C.devlog.pic) + '" alt=""><span class="fd-card__k">Latest devlog</span><span class="fd-card__t">' + esc(C.devlog.title) + ' ›</span>')
      + '<div class="fd-card__head">Road to release</div><ol class="fd-card__road">'
      + C.road.map(s => '<li class="' + (s.at ? 'is-' + s.at : '') + '"><i></i><b>' + esc(s.name) + '</b><span>' + esc(s.when || '') + '</span>' + (s.what ? '<small>' + esc(s.what) + '</small>' : '') + '</li>').join('')
      + '</ol><div class="fd-card__foot">' + link('fd-card__btn', C.youtube, '<span class="fd-card__yt" aria-hidden="true"></span>YouTube') + link('fd-card__btn', II.edition.page, 'Follow on itch.io') + '</div>');
  }
  const showMenu = on => { show(menuDock, on); if (news) show(news, on); };
  const pins = el('div', 'fd-pins is-off');
  const roster = el('div', 'fd-roster fd-panel fd-live fd-fade fd-fade--left is-off');
  const sheet = el('div', 'fd-sheet fd-panel fd-live fd-fade fd-fade--right is-off');
  const sky = el('div', 'fd-sky', '<div class="fd-sky__name"></div><div class="fd-sky__quote"></div>');
  const show = (e, on) => e.classList.toggle('is-off', !on);

  function renderMenu() {
    const pick = pickSave();
    let cont = '';
    if (pick) {
      const info = pick.info, fid = info.faction || 'rome', n = info.ownedProvinces;
      const season = typeof SEASONS !== 'undefined' ? SEASONS[((info.turn || 1) - 1) % 4] : '';
      const meta = [info.factionDisplay || titleCase(tab(fid).name), 'Turn ' + II.edition.turnLabel(info.turn), season,
        n != null ? n + (n === 1 ? ' province' : ' provinces') : ''].filter(Boolean).join(' · ');
      cont = '<button type="button" class="fd-item fd-item--go fd-cont" data-act="continue">' + medal(fid)
        + '<span class="fd-cont__txt"><span class="fd-cont__go">Continue</span><span class="fd-cont__meta">' + esc(meta) + '</span></span></button>';
    }
    menu.innerHTML = cont
      + '<button type="button" class="fd-item' + (pick ? '' : ' fd-item--go') + '" data-act="new">' + ico('gladii') + 'New Campaign</button>'
      + '<button type="button" class="fd-item" data-act="tutorial">' + ico('laurus') + 'Tutorial</button>'
      + '<button type="button" class="fd-item" data-act="load">' + ico('volumen') + 'Load Game</button>'
      + '<div class="fd-menu__sep"></div>'
      + '<button type="button" class="fd-item" data-act="howto">' + ico('charta') + 'How to Play</button>'
      + '<button type="button" class="fd-item" data-act="battle">' + ico('scutum') + 'Custom Battle</button>';
  }

  // ── the sheet ───────────────────────────────────────────────────────────────────────────
  function councilName(fid) {
    const rc = (typeof RULING_CLASSES !== 'undefined' && RULING_CLASSES[fid]) || null;
    const t = rc && rc.words && rc.words.topbar ? rc.words.topbar.replace(/^Politics\s*&\s*/i, '') : 'Council';
    return /^the /i.test(t) ? 'The ' + t.slice(4) : 'The ' + t;
  }
  function signature(fid) {
    const list = II.flavour && II.flavour.formations ? II.flavour.formations(fid) : [];
    return list.find(f => f !== 'standard' && f !== 'wedge') || null;
  }
  function cultureAdj(fid) {
    const cul = fd(fid).culture, F = typeof FACTION_FLAVOUR !== 'undefined' ? FACTION_FLAVOUR : null;
    return (F && F.cultures && F.cultures[cul] && F.cultures[cul].terms && F.cultures[cul].terms.adj) || '';
  }
  // Each level: the player's two dials as they run (DIFFICULTY_CONSTANTS), the AI's half in words.
  function diffTip() {
    const D = typeof DIFFICULTY_CONSTANTS !== 'undefined' ? DIFFICULTY_CONSTANTS : null;
    const row = lv => {
      const p = (D && D[lv] && D[lv].player) || {};
      const pct = m => (m == null || m === 1 ? null : (m > 1 ? '+' : '−') + Math.round(Math.abs(m - 1) * 100) + '%');
      const bits = [];
      if (pct(p.incomeMult)) bits.push('your income ' + pct(p.incomeMult));
      if (pct(p.unrestMult)) bits.push('unrest ' + pct(p.unrestMult));
      const ai = _DIFFICULTY_AI_NOTE[lv] || '';
      return '<b>' + titleCase(lv) + '</b> — ' + esc(bits.concat(ai ? [ai] : []).join('; ')) + '.';
    };
    return ['easy', 'normal', 'hard'].map(row).join('<br>');
  }
  function renderSheet(fid) {
    const L = lore(fid), Fd = fd(fid), cap = capitalOf(fid);
    sheet.style.setProperty('--fl', Fd.light || '');
    let html = '<div class="fd-sec"><div class="fd-head">' + medal(fid, 'fd-medal--head')
      + '<div class="fd-head__txt"><h2 class="fd-head__name">' + esc(L.title || Fd.name || fid) + '</h2>'
      + '<div class="fd-head__sub">' + esc([cultureAdj(fid), cap ? cap.name : ''].filter(Boolean).join(' · ')) + q(esc(L.history || ''), 'History') + '</div></div>'
      + '</div></div>';

    const B = (typeof FACTION_COMBAT_BONUSES !== 'undefined' && FACTION_COMBAT_BONUSES[fid]) || [];
    const main = B.find(b => b.kind === 'unique') || B[0];
    const rc = (typeof RULING_CLASSES !== 'undefined' && RULING_CLASSES[fid]) || {};
    const st = STYLE[rc.style] || STYLE.election;
    const sig = signature(fid), FI = typeof FORMATION_INFO !== 'undefined' && sig ? FORMATION_INFO[sig] : null;
    const tile = (g, k, v, tip, label) => '<div class="fd-tile"><span class="fd-tile__well">' + ico(g) + '</span>'
      + '<span class="fd-tile__k">' + k + '</span><span class="fd-tile__v">' + esc(v) + q(tip, label) + '</span></div>';
    html += '<div class="fd-sec"><div class="fd-eyebrow">How it plays</div><div class="fd-tiles">'
      + tile('capitolium', 'Council · ' + st.sub, councilName(fid), esc(st.tip), 'The council')
      + (FI ? tile('scutum', 'Formation', FI.label, '<b>' + esc(FI.label) + '</b> — ' + (FI.note || esc(FI.sub || '')), 'The formation') : '')
      + (main ? tile('vexillum', main.short, main.name, B.map(b => '<b>' + esc(b.name) + '</b> — ' + esc(b.effect)).join('<br>'), 'The bonus') : '')
      + '</div></div>';

    const own = owned(fid), trees = (typeof TROOP_TREES !== 'undefined' && TROOP_TREES[fid]) || {};
    const units = CLASSES.map(([cls, key]) => ({ cls, n: own.reduce((s, r) => s + (r[key] || 0), 0), name: ((trees[cls] || [])[0] || {}).name || cls }))
      .filter(u => u.n > 0);
    // After a rule, under its own title, the people's special (docs/features/Implemented/unique-units.md
    // §4d): no count, as none stands in the starting army. A card opens its unit's stat panel.
    const sp = II.armies.specialOf(fid);
    html += '<div class="fd-sec fd-forces"><div class="fd-forces__group"><div class="fd-eyebrow">Your army'
      + q('Tier I of each line, and how many stand in your cities at the start. Battles won unlock tiers II and III.', 'Your army') + '</div>'
      + '<div class="fd-army">' + units.map(u => '<div class="fd-unit"><span class="fd-unit__card" data-cls="' + u.cls + '" data-n="' + u.n + '"></span>'
        + '<span class="fd-unit__name">' + esc(u.name) + '</span></div>').join('') + '</div></div>'
      + (sp ? '<span class="fd-forces__rule"></span><div class="fd-forces__group"><div class="fd-eyebrow">Special unit</div>'
        + '<div class="fd-army"><div class="fd-unit fd-unit--special"><span class="fd-unit__special"></span>'
        + '<span class="fd-unit__name">' + esc(sp.name) + q(II.armies.specialTip(sp), sp.name) + '</span></div></div></div>' : '')
      + '</div>';

    const tree = (typeof MISSION_TREES !== 'undefined' && MISSION_TREES[fid]) || {};
    const art = f => (f.chapters || []).slice().reverse().map(c => (II.missionArt ? II.missionArt.of(c) : '')).find(Boolean) || '';
    // (a front with no power at its end: Pontus's sea, in 218 the Arverni's Gaul)
    const land = (tree.fronts || []).find(f => !f.chapters.some(c => c.objective.type === 'destroy_faction'));
    html += '<div class="fd-sec"><div class="fd-eyebrow">Your wars' + q(land ? 'Four fronts: ' + esc(land.en) + ' to win, then a war on each of three powers: take its lands, then its capital. They are your Missions.' : 'Four fronts, each a war on one power: take its lands, then its capital. They are your Missions.', 'Your wars') + '</div>'
      + '<div class="fd-wars">' + (tree.fronts || []).slice(0, 4).map(f => '<div class="fd-war" title="' + esc(f.la + ' — ' + f.en) + '">'
        + (art(f) ? '<img class="fd-war__pic" alt="" src="' + art(f) + '">' : '<span class="fd-war__pic"></span>')
        + '<span class="fd-war__la">' + esc(f.la) + '</span><span class="fd-war__vs">' + esc(f.en) + '</span></div>').join('') + '</div></div>';

    // The campaign's two picks, one under the other — the difficulty, then the battles (battle-mode.js: Simple or
    // Advanced) — and Begin beside them, as tall as both.
    const BM = II.battleMode && II.battleMode.available() ? II.battleMode : null;
    if (BM && !battleMode) battleMode = BM.fresh();
    // (a people the demo doesn't play: its page whole, and at its foot the full game's — edition.js)
    if (!II.edition.plays(fid)) html += '<div class="fd-go"><button type="button" class="fd-begin" data-act="follow">'
      + '<span class="fd-begin__k">Full game</span><span class="fd-begin__v">Follow on itch.io ›</span></button></div>';
    else html += '<div class="fd-go"><div class="fd-picks"><span class="fd-eyebrow">Difficulty' + q(diffTip(), 'Difficulty') + '</span>'
      + '<div class="fd-seg" role="group">' + ['easy', 'normal', 'hard'].map(lv =>
        '<button type="button" data-diff="' + lv + '" aria-pressed="' + (lv === chosenDifficulty) + '">' + titleCase(lv) + '</button>').join('') + '</div>'
      + (BM ? '<span class="fd-eyebrow">Battles' + q(BM.tip(), 'Battles') + '</span><div class="fd-seg" role="group">' + BM.MODES.map(m =>
        '<button type="button" data-battles="' + m + '" aria-pressed="' + (m === battleMode) + '">' + BM.label(m) + '</button>').join('') + '</div>' : '')
      + '</div>'
      + '<button type="button" class="fd-begin" data-act="begin"><span class="fd-begin__k">' + (tutorialMode ? 'Begin' : 'Begin as') + '</span>'
      + '<span class="fd-begin__v">' + (tutorialMode ? 'The tutorial' : esc(titleCase(tab(fid).name))) + ' ›</span></button></div>';
    sheet.innerHTML = html;
    const statsOn = (card, opts) => { card.onclick = () => II.ui.unitStatPanel.open(Object.assign({ fid, tier: 1, mode: 'recruit' }, opts)); return card; };
    sheet.querySelectorAll('.fd-unit__card').forEach(ph => {
      try { ph.replaceWith(statsOn(II.ui.armyBar.unitCard(ph.dataset.cls, 1, +ph.dataset.n, fid), { cls: ph.dataset.cls })); }
      catch (e) { ph.remove(); }
    });
    const spPh = sheet.querySelector('.fd-unit__special');
    if (spPh) {
      try { spPh.replaceWith(statsOn(II.ui.armyBar.unitCard(sp.cls, 1, sp.figures, fid, { special: sp.id }), { cls: sp.cls, special: sp.id })); }
      catch (e) { spPh.remove(); }
    }
  }

  // ── the roster and the pins ─────────────────────────────────────────────────────────────
  const facStyle = fid => '--fl:' + (fd(fid).light || '') + ';--fb:' + (fd(fid).border || '');
  function renderRoster() {
    const more = dates().length > 1, go = (d, label, mark) => (more ? '<button type="button" class="fd-date__go" data-date="' + d + '" aria-label="' + label + '">' + mark + '</button>' : '');
    roster.innerHTML = '<div class="fd-roster__head"><button type="button" class="fd-back" data-act="title">‹ Back</button>'
      + '<div class="fd-date__row">' + go(-1, 'An earlier date', '‹') + '<span class="fd-date__year" aria-live="polite"></span>' + go(1, 'A later date', '›') + '</div></div>'
      + '<div class="fd-date"><' + (more ? 'button type="button" data-date="next" aria-label="The next date"' : 'div') + ' class="fd-date__art"></' + (more ? 'button' : 'div') + '>'
      + '<div class="fd-date__era"></div></div>'
      + PLAYABLE.map(fid => '<button type="button" class="fd-fac" data-fid="' + fid + '" aria-pressed="' + (fid === selFid) + '"'
        + ' style="' + facStyle(fid) + '">' + medal(fid) + esc(titleCase(tab(fid).name)) + '</button>').join('');
  }
  // ── the date: its year between two arrows beside Back, a painting of the time, its name (docs/features/start-dates.md) ──
  const dates = () => (tutorialMode ? [II.startDates.FIRST] : II.startDates.list());
  const eraPic = id => 'img/events/' + START_DATES[id].era.art[0] + '.webp';
  function renderDate() {
    const id = dateWanted(), D = START_DATES[id], all = dates(), i = all.indexOf(id), art = roster.querySelector('.fd-date__art'), was = art.lastElementChild;
    roster.querySelector('.fd-date__year').textContent = II.startDates.label();
    roster.querySelectorAll('.fd-date__go').forEach(b => { b.disabled = !all[i + +b.dataset.date]; });
    roster.querySelector('.fd-date__era').innerHTML = D.era.lines.map(esc).join('<br>') + q(esc(D.era.about), D.era.lines.join(' '));
    const pic = el('div', 'fd-date__pic' + (was ? ' is-new' : ''));   // (the new over the old, which goes once it is covered)
    pic.style.backgroundImage = 'url(' + eraPic(id) + ')';
    pic.style.setProperty('--x', -D.era.art[1] + 'px');
    art.append(pic);
    if (was) setTimeout(() => { while (pic.previousElementSibling) pic.previousElementSibling.remove(); }, 950);
  }
  // Another date: the map, the year and the sheet in one frame, the old map fading off the new; then the camera, to where
  // the picked people stands now (the user, 2026-12-23: the map had come after the date, and no sound of towns lost: the
  // world comes in as a load's does, restoreFresh).
  const DATE_MS = 600;
  function toDate(id) {
    if (stage !== 'select' || id === dateWanted() || dates().indexOf(id) < 0 || II.frontDoor.covered()) return;
    startDate = id;
    if (flatMap()) { toDateFlat(); return; }
    C.stopGlide();
    C.dissolve(() => {
      if (stage !== 'select' || II.startDates.now() === dateWanted()) return;   // (clicked on: the last one's is up already)
      restoreFresh();
      C.paint();
      C.refreshWorld();
      renderDate(); renderSheet(selFid); placePins();
      const now = startDate;
      setTimeout(() => { if (stage === 'select' && startDate === now) frame(selFid, null); }, DATE_MS + 60);
    }, DATE_MS);
  }
  // The flat map takes a moment to make again, long on a phone: the year, its painting and the sheet change at the click, the
  // map going out of focus with them, and the new one comes into focus, framed on the picked people (front-door-cover.js
  // soften). Only what shows is made again, the realms and their names; the towns and their land stay as they were till the
  // campaign begins (works), the sea's motion stops meanwhile. A date clicked on the way is taken along.
  const works = kept => { [II.mapTowns, II.mapLand, II.mapRoads].forEach(l => { if (l) l.hold(kept); }); };
  let turning = null;                                  // (a promise, while it is under way)
  let wideDue = 0;                                     // (the whole map's picture, under a glide's edges: made after)
  const wideNow = () => { if (wideDue) { clearTimeout(wideDue); wideDue = 0; C.refreshWorld(); } };
  function toDateFlat() {
    C.stopGlide();
    C.hand(false);
    works(true);
    II.mapFx.hold(true);
    restoreFresh();
    renderDate(); renderSheet(selFid);
    if (turning) return;
    const breath = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    turning = II.frontDoor.soften(async () => {
      for (let at = null; at !== startDate;) {
        at = startDate;
        await breath();
        if (at === startDate) C.paint(framing(selFid) || undefined);
      }
      await breath();
      countryNamePx();                                 // (for the sea's motion, which keeps off the names)
    }).catch(e => { console.error('the date could not be changed', e); }).then(() => {
      turning = null;
      II.mapFx.hold(false);
      if (stage !== 'select') return;
      C.hand(true);
      placePins();
      wideDue = setTimeout(wideNow, 1200);
    });
  }
  // The seven capitals, pinned: their medallion over the town, the picked one raised.
  function renderPins() {
    pins.innerHTML = PLAYABLE.map(fid => '<button type="button" class="fd-pin" data-fid="' + fid + '" title="' + esc(titleCase(tab(fid).name)) + '"'
      + ' style="' + facStyle(fid) + '">' + medal(fid) + '<i></i></button>').join('');
    markPins();
  }
  function markPins() {
    pins.querySelectorAll('.fd-pin').forEach(p => {
      p.classList.toggle('is-sel', p.dataset.fid === selFid);
      p.classList.toggle('is-hover', p.dataset.fid === hoverFid && p.dataset.fid !== selFid);
    });
    roster.querySelectorAll('.fd-fac').forEach(b => b.classList.toggle('is-hover', b.dataset.fid === hoverFid));
  }
  function placePins() {
    if (stage !== 'select' && stage !== 'dive') return;
    pins.querySelectorAll('.fd-pin').forEach(p => {
      const cap = capitalOf(p.dataset.fid);
      const n = cap && II.map.toScreen(cap);
      p.hidden = !n;                                     // (none: behind the 3D camera)
      if (!n) return;
      p.style.transform = 'translate(' + n.x.toFixed(1) + 'px,' + (n.y - 14).toFixed(1) + 'px)';
    });
  }
  C.onView(placePins);

  // ── stages ──────────────────────────────────────────────────────────────────────────────
  // The world on the map stays the faction stage's: a save's comes in once it is asked for (resume), not to be looked at.
  function toTitle() {
    show(roster, false); show(sheet, false); show(shadeSelect, false); show(pins, false);
    C.hand(false);
    stage = 'title';
    tutorialMode = false;
    renderMenu();
    show(mark, true); showMenu(true); show(shadeTitle, true);
    catcher.hidden = false;
    tableFor(null);
    settleTitle();
  }

  function toSelect() {
    stage = 'select';
    layAhead(2200);
    C.stopDrift();
    if (flatMap()) C.stopGlide();                      // (the title's own fall, still under way: it went on under the cover, over the new world's view)
    const from = flatMap() ? C.view() : null;
    if (II.mapTerrain && II.mapTerrain.prepare) II.mapTerrain.prepare(II.mapTerrain.seasonOfTurn(1), true);   // the new campaign's first ground, ready for its dissolve
    // the world rewinds to the start date's (a save was on the title, or another date): out of sight, the stage
    // standing whole, its realm framed, as it lifts
    if (titleMode === 'save' || II.startDates.now() !== dateWanted()) {
      II.frontDoor.cover(async () => {
        await groundOf(II.mapTerrain.seasonOfTurn(1));
        works(false);
        restoreFresh();
        C.refreshWorld();
        tableFor(selFid);
      }, { unseen: true, dress: () => { hideTitle(); makeStage(); }, settle: () => arriveFrom(from), lifted: arrive });
      return;
    }
    hideTitle();
    makeStage();
    showStage();
    placePins();
    setTimeout(() => { tableFor(selFid); frame(selFid, null); }, 60);
  }
  // What the campaign's map will want — the towns' shapes, where their harbours fit, the ranges' tables; on the title a save's own
  // land — made while the title or the peoples' screen stands, a little a frame: Begin and Continue have the rest to make in one go
  // (the 2D map; till then the world is painted without its towns: map.js).
  let _aheadRun = 0, _aheadTowns = null;
  // first: its one longer piece (the towns' shapes, the first siting) at once, before anything moves
  function layAhead(wait, first) {
    if (!flatMap() || !II.mapHarbours || !II.mapHarbours.siteAll) return;
    const run = ++_aheadRun, now = () => performance.now(), at = stage, save = at === 'title' && titleMode === 'save';
    let towns = _aheadTowns = first ? II.mapTowns.shapesAhead() : null, sited = false;
    if (towns) II.mapHarbours.siteAll(towns, now() + 1);
    const step = () => {
      if (run !== _aheadRun || stage !== at) return;
      if (C.moving() || drag.on) { setTimeout(step, 300); return; }
      if (!towns) { towns = _aheadTowns = II.mapTowns.shapesAhead(); if (towns) requestAnimationFrame(step); return; }
      const till = now() + 6;
      if (!sited) {
        sited = !II.mapHarbours.siteAll(towns, till);
        if (sited && save) II.mapHarbours.drawn(towns);         // (the land is laid out round them)
        requestAnimationFrame(step);
        return;
      }
      if (II.mapRegions.ahead() || (save && II.mapLand.ahead(till))) requestAnimationFrame(step);
    };
    setTimeout(step, wait);
  }
  // Begin pressed before that was through: the whole world's harbours first, each where it stands whatever is explored
  const siteRest = () => { if (_aheadTowns) II.mapHarbours.siteAll(_aheadTowns, 0); _aheadTowns = null; };
  const hideTitle = () => { show(mark, false); showMenu(false); show(shadeTitle, false); };
  // the stage's pieces, for the people picked
  function makeStage() {
    renderRoster(); renderDate(); renderPins(); renderSheet(selFid);
    dates().forEach(id => { new Image().src = eraPic(id); });
    PLAYABLE.forEach(f => II.map.table && II.map.table.prefetch(f));
  }
  const showStage = () => { show(roster, true); show(sheet, true); show(shadeSelect, true); show(pins, true); C.hand(true); };
  // The stage come to from another world (front-door-cover.js) or from the loading screen: the camera a little above its
  // realm as the map shows, coming down on it as it clears; the panels a beat behind, then the capitals' pins.
  const ARRIVE_Z = 0.8, ARRIVE_MS = 2300, PANELS_AT = 400, PINS_AT = 1300;
  // from (the flat map, off the title): the title's own view, as large as its picture has grown under the cover. The new world comes
  // up where the old one stood and the camera goes on inwards: it jumped back out here, to come in once more (the user, 2026-12-25).
  function arriveFrom(from) {
    const v = framing(selFid);
    if (!v) { C.paint(); return; }
    if (from) {
      const z = Math.min(v.z, from.z * II.frontDoor.coverGrown());
      C.paint(C.viewAt((mapW / 2 - from.px) / from.z, (mapH / 2 - from.py) / from.z, z, mapW / 2, mapH / 2));
      C.prepare(v);
      return;
    }
    C.paint(C.viewAt((mapW / 2 - v.px) / v.z, (mapH / 2 - v.py) / v.z, v.z * ARRIVE_Z, mapW / 2, mapH / 2));
    C.prepare(v);
  }
  function arrive() {
    const here = fn => () => { if (stage === 'select') fn(); };
    root.classList.add('is-arriving');
    frame(selFid, ARRIVE_MS);
    show(shadeSelect, true);
    setTimeout(here(() => { show(roster, true); show(sheet, true); C.hand(true); }), PANELS_AT);
    setTimeout(here(() => { placePins(); show(pins, true); }), PINS_AT);
    setTimeout(() => root.classList.remove('is-arriving'), PINS_AT + 900);
  }
  // → a promise of the ground of a season (made ahead: map-terrain.js), for the flat map's first picture of a world in it
  const groundOf = season => new Promise(r => (II.mapTerrain && II.mapTerrain.whenReady ? II.mapTerrain.whenReady(season, r) : r()));

  /** The view that shows `fid`'s lands in the room left between the roster and the sheet, onto the
   *  table if the realm lies at the map's edge. */
  function framing(fid) {
    const pts = owned(fid).map(r => nodeXY(r));
    if (!pts.length) return null;
    const m = maparea.getBoundingClientRect();
    const box = e => { const r = e.getBoundingClientRect(); return { l: r.left - m.left, r: r.right - m.left }; };
    const rs = box(roster), sh = box(sheet);
    const room = { l: rs.r + 20, r: sh.l - 20, t: 30, b: mapH - 30 };
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y), pad = 0.06 * imgDrawW;
    const bw = Math.max(...xs) - Math.min(...xs) + pad * 2, bh = Math.max(...ys) - Math.min(...ys) + pad * 2;
    const z = Math.max(SELECT_Z[0], Math.min(SELECT_Z[1], (room.r - room.l) / bw, (room.b - room.t) / bh));
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    return C.viewAt(cx, cy, z, (room.l + room.r) / 2, (room.t + room.b) / 2);
  }
  function frame(fid, ms) { if (turning) return; wideNow(); const v = framing(fid); if (v) C.glide(v, ms); }   // (turning: once the new map is up)

  function pick(fid) {
    if (PLAYABLE.indexOf(fid) < 0 || stage !== 'select' || fid === selFid) return;
    selFid = fid;
    store.set(FACTION_KEY, fid);
    roster.querySelectorAll('.fd-fac').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fid === fid)));
    markPins();
    show(sheet, false);
    setTimeout(() => { renderSheet(fid); show(sheet, true); }, 180);
    tableFor(fid);
    frame(fid, null);
  }
  function hover(fid) { if (fid !== hoverFid) { hoverFid = fid; markPins(); } }

  // The faction's name and line in the sky, over the fall.
  function skyFor(fid, name, line) {
    sky.style.setProperty('--fl', fd(fid).light || '');
    sky.querySelector('.fd-sky__name').textContent = name;
    sky.querySelector('.fd-sky__quote').textContent = line;
    setTimeout(() => sky.classList.add('is-on'), 300);
  }
  function leaveTitle() {
    show(roster, false); show(sheet, false); show(shadeSelect, false); show(pins, false);
    show(mark, false); showMenu(false); show(shadeTitle, false);
    C.hand(false);
    // the catcher stays over the map through the fall (hudIn lifts it): a town picked or hovered mid-glide drew its
    // outline at the map's own zoom over the camera's moving picture, off its province
    C.stopDrift();
    C.holdStage(true);                              // the dive is made of moves: the map's own repaints wait
    if (typeof setTitleScreenActive === 'function') setTitleScreenActive(false);
    if (window.SFX && SFX.transition) SFX.transition();
  }

  // Begin: the fog settles where you stand, then the fall into the capital.
  function begin() {
    if (stage !== 'select' || !II.edition.plays(selFid)) return;
    if (askAtBegin && typeof hasAnySave === 'function' && hasAnySave()) { askNew(() => { askAtBegin = false; begin(); }); return; }
    stage = 'dive';
    const fid = selFid, tutorial = tutorialMode && !!II.tutorial;
    leaveTitle();
    // (the new campaign's first ground, made ahead: in by now, else waited for here — see toSelect)
    const ground = fn => (II.mapTerrain && II.mapTerrain.whenReady ? II.mapTerrain.whenReady(II.mapTerrain.seasonOfTurn(1), fn) : fn());
    // (and, a date just changed, its towns on the 3D map: they would come in under the fall)
    const till = performance.now() + 3500, laid = fn => (!flatMap() && !M3.life.resting() && performance.now() < till ? setTimeout(() => laid(fn), 50) : fn());
    // the campaign's world: on the 2D map laid out a step a frame before it is shown (0.9 s of a phone in one frame, 2026-12-25);
    // the camera, if it is still on its way to the people picked, stops there: its landing painted the new world whole
    const start = () => { siteRest(); works(false); II.intro.startCampaign(fid, chosenDifficulty, { tutorial, battleMode }); if (tutorial) II.tutorial.startMode(); };
    const show1 = () => { C.paint(); C.refreshWorld(); };
    const board = then => { if (flatMap() && II.map.layOutSoon) requestAnimationFrame(() => { C.stopGlide(); C.keepPicture(start); II.map.layOutSoon(() => { C.dissolve(show1, 1100); then(); }); }); else { let did = null; Promise.resolve(C.dissolve(() => (did = (async () => {
      start();
      // (the fog a step a frame, the faction stage's picture over it: it had all been one frame, 0.3 s of it)
      if (!flatMap() && M3.life && M3.life.fogIn) { try { await M3.life.fogIn(); } catch (e) { console.warn('the fog in steps', e); } }
      show1();
    })()), 1100)).then(() => did).then(then); } };
    setTimeout(() => laid(() => ground(() => board(() => {
      setTimeout(() => {
        const cap = capitalOf(fid), p = cap ? nodeXY(cap) : { x: mapW / 2, y: mapH / 2 };
        skyFor(fid, lore(fid).title || fd(fid).name || fid, (typeof CURTAIN_QUOTES !== 'undefined' && CURTAIN_QUOTES[fid]) || '');
        II.map.setNamesOnly(false);                 // the move's destination shows the towns
        C.glide(C.viewAt(p.x, p.y, DIVE_Z, mapW / 2, mapH * 0.56), 2800, () => {
          setTimeout(() => sky.classList.remove('is-on'), 700);
          settleIn(900, () => hudIn(() => {
            if (typeof log === 'function') log('You lead ' + II.flavour.playerName() + '. Conquer ' + WIN_REGIONS + ' regions to win.', 'ev');
            if (tutorial) return;   // the tour's first card is the welcome; the turn's pop-ups wait for its end (tutorial.js)
            if (typeof showWelcomePopup === 'function') showWelcomePopup();
            releasePopups(400);
          }));
        });
      }, 1200);
    }))), 450);
  }

  // The camera down and still, `ms` before the HUD comes in: what the landing would do in one frame done meanwhile, a piece at a time, unseen —
  // the names' pictures, the war's marks, each of the HUD's bars drawn once (79 and 36 ms in two frames of a desktop's, 2026-12-26).
  function settleIn(ms, fn) {
    const after = t => new Promise(r => setTimeout(r, t)), two = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const work = async () => {
      if (flatMap() || !II.map3d.landAhead) return;
      await II.map3d.landAhead();
      for (const e of document.querySelectorAll('.fd-hud')) { if (stage !== 'dive') return; const r = e.getClientRects()[0]; if (r && r.width > 2 && r.height > 2) { e.classList.add('is-ahead'); await two(); } }
    };
    Promise.all([after(ms), Promise.race([work().catch(e => console.warn('the landing made ahead', e)), after(ms + 500)])]).then(fn);
  }
  // The HUD comes in; then whatever the turn had waiting.
  let _landedAt = -Infinity;
  function hudIn(then) {
    stage = 'game'; _landedAt = performance.now();
    // the battles' programs, now one may come (not at the title: no page can be left while they compile, and Custom Battle
    // pressed there stood still for 14–25 s on a machine's first launch; its page makes its own as the battle is set up)
    setTimeout(() => {
      if (II.rts && II.rts.view3d && II.rts.view3d.warmAll) II.rts.view3d.warmAll();   // (the late ones too, told first: begun after the rest)
      if (II.battleMode && II.battleMode.warmAtLaunch) II.battleMode.warmAtLaunch();
    }, 3000);
    catcher.hidden = true;                          // the map's own clicks and hovers from here
    C.holdStage(false);
    C.release();                                    // the title's pictures, no longer shown
    if (typeof M3 !== 'undefined' && M3.kept) M3.kept.forget();
    tableFor(null);                                 // the table is the player's from here
    document.body.classList.add('fd-hud-in');
    document.body.classList.remove('fd-hud-off');
    document.querySelectorAll('.is-ahead').forEach(e => e.classList.remove('is-ahead'));
    setTimeout(() => document.body.classList.remove('fd-hud-in'), 1400);
    setTimeout(() => { root.hidden = true; }, 1200);
    if (II.audio && II.audio.music && II.audio.music.playCampaign) II.audio.music.playCampaign();
    setTimeout(() => { if (then) then(); else releasePopups(0); }, 600);
  }
  function releasePopups(delay) {
    setTimeout(() => {
      if (typeof setEventsDeferred === 'function') setEventsDeferred(false);
      if (typeof drainDeferredEvents === 'function') drainDeferredEvents();
      refresh();   // the sitting, if one is due (politics-ui.js maybeReopenSenatePopup)
      setTimeout(() => {   // a new campaign's first sitting, unless refresh() has already opened it
        if (G.phase === 'campaign' && !document.getElementById('pol-overlay') && window.politics
            && politics.checkSenateConvenes && politics.runSenateConvene && politics.checkSenateConvenes()) politics.runSenateConvene();
      }, 300);
    }, delay || 0);
  }

  // Continue: the world is already the save's — only the fall into your army or your capital.
  function continueIn(info) {
    stage = 'dive';
    leaveTitle();
    const fid = II.utils.playerKey(), cap = capitalOf(fid), sel = savedAt && R(savedAt);
    const p = nodeXY(sel || cap || G.regions[0]);
    skyFor(fid, 'Welcome back', ((info && info.factionDisplay) || '') + ' · Turn ' + G.turn);
    II.map.setNamesOnly(false);
    C.glide(C.viewAt(p.x, p.y, BACK_Z, mapW / 2, mapH * 0.56), 2600, () => {
      setTimeout(() => sky.classList.remove('is-on'), 500);
      settleIn(700, () => hudIn());
    });
  }
  /** Continue and Load Game's slots (endturn.js resumeCampaignFromSave): the save's world, then the fall. In a campaign
   *  (the menu's Load, main-menu.js): that save's in its place, the same way. */
  function resume(slot) {
    if (stage !== 'title' && stage !== 'select') {
      if (stage !== 'game' || !II.frontDoor.cover(() => { loadGame(slot); })) loadGame(slot);
      return;
    }
    const info = typeof getSaveInfo === 'function' ? getSaveInfo(slot) : null;
    if (II.mainMenu) II.mainMenu.close();
    if (slot === loadedSlot) { continueIn(info); return; }
    // another slot, or a save over the opening world: its world comes in out of focus, the fall as it clears
    C.stopDrift();
    C.stopGlide();
    let ok = false;
    II.frontDoor.cover(async () => {
      if (info) await groundOf(II.mapTerrain.seasonOfTurn(info.turn || 1));
      ok = !!loadSave(slot);
      if (!ok) return;
      tableFor(null);
      C.refreshWorld();
      if (flatMap()) II.map.layOut();               // (its towns and land, for the dive that follows)
    }, {
      unseen: true,
      dress: () => { if (!ok) { show(mark, stage === 'title'); return; } hideTitle(); show(roster, false); show(sheet, false); show(shadeSelect, false); show(pins, false); },
      settle: () => { if (!ok) return; const c = homeOf(II.utils.playerKey()); C.paint(C.viewAt(c.x, c.y, C.titleZ(), mapW / 2, mapH * 0.56)); },
      lifted: () => {
        if (ok) { continueIn(info); return; }
        // a load that failed (loadGame put the world back): the title stays, said plainly — not a dive into a world with
        // no people seated (bug list W2's review)
        if (stage === 'title') C.startDrift();
        if (II.dialog) II.dialog.confirm({ title: 'This save could not be loaded',
          text: 'Something in it could not be read. Choose another save, or start a new campaign.', yes: 'OK', no: null }, () => {});
      },
    });
  }

  // ── input ───────────────────────────────────────────────────────────────────────────────
  // A system panel over the title (load, settings, …): the drift waits under its dimmed screen, where
  // each of its frames still repainted the map, and goes on from where it stood when the panel closes.
  function panel(page) {
    C.stopDrift();
    II.mainMenu.openFromTitle(page, () => { if (stage === 'title' && !C.moving()) C.startDrift(); });   // (still gliding: the glide's end starts it)
  }
  const askNew = yes => II.dialog.confirm({ title: 'Start a new campaign?', text: 'A new campaign will replace your auto-save.\nYour saves in the numbered slots are kept.', yes: 'Begin', danger: true }, yes);
  function act(a) {
    if (turning && (a === 'title' || a === 'begin')) { turning.then(() => act(a)); return; }
    switch (a) {
      case 'continue': { const best = pickSave(); if (best) resume(best.slot); return; }
      case 'tutorial':
      case 'new':
        tutorialMode = a === 'tutorial';
        askAtBegin = false;
        newAhead();
        if (typeof hasAnySave === 'function' && hasAnySave()) askNew(toSelect); else toSelect();
        return;
      case 'load': panel('load'); return;
      case 'howto': panel('howto'); return;
      // battle-sandbox.html is one page for both builds: tell it which one opened it
      case 'battle': leaveFor('battle-sandbox.html' + (document.body.classList.contains('is-touch-build') ? '?touch=1' : '')); return;
      case 'settings': panel('sound'); return;
      case 'controls': panel('keys'); return;
      case 'about': panel('about'); return;
      case 'title': toTitle(); return;
      case 'begin': begin(); return;
      case 'follow': II.edition.openPage(); return;
    }
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act],[data-fid],[data-diff],[data-battles],[data-date],[data-url]');
    if (!b || !root.contains(b)) return;
    if (b.dataset.fid) pick(b.dataset.fid);
    else if (b.dataset.url) II.edition.openUrl(b.dataset.url);   // (the demo's card)
    else if (b.dataset.date) { const all = dates(), i = all.indexOf(dateWanted()); toDate(b.dataset.date === 'next' ? all[(i + 1) % all.length] : all[i + +b.dataset.date]); }
    else if (b.dataset.diff) {
      chosenDifficulty = b.dataset.diff;
      sheet.querySelectorAll('[data-diff]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.diff === chosenDifficulty)));
    } else if (b.dataset.battles) {
      // (on the phone, Advanced once its warning is answered: battle-mode.js)
      II.battleMode.pick(b.dataset.battles, m => {
        battleMode = m;
        sheet.querySelectorAll('[data-battles]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.battles === battleMode)));
      });
    } else act(b.dataset.act);
  });
  // A roster row or a pin lights the other; so does the realm under the cursor.
  root.addEventListener('mouseover', e => {
    if (stage !== 'select') return;
    const b = e.target.closest('.fd-fac, .fd-pin');
    hover(b ? b.dataset.fid : null);
  });
  // A pointer's place on the map's screen (the phone build's page is scaled: map.js's own sums).
  function onMap(x, y) {
    const m = maparea.getBoundingClientRect();
    return { x: (x - m.left) * (mapW / m.width), y: (y - m.top) * (mapH / m.height) };
  }
  function realmAt(e) {
    const s = onMap(e.clientX, e.clientY), id = II.map.pick(s.x, s.y).region, r = id && R(id);
    return r && PLAYABLE.indexOf(r.owner) >= 0 ? r.owner : null;
  }
  // The map's own handlers are on #mapcanvas: the catcher over it keeps them out of the front door.
  catcher.addEventListener('mousemove', e => {
    if (stage !== 'select' || C.moving() || drag.on) return;
    const f = realmAt(e);
    catcher.classList.toggle('is-over', !!f);
    hover(f);
  });
  catcher.addEventListener('click', e => {
    if (stage !== 'select') return;
    if (drag.moved) { drag.moved = false; return; }   // the end of a drag, not a pick
    const f = realmAt(e);
    if (f) pick(f);
  });
  catcher.addEventListener('contextmenu', e => e.preventDefault());
  // The faction stage's map is the player's to move: a drag pans it (any button, one finger), the
  // wheel or a pinch zooms it; a click or a tap on a realm still picks it.
  const DRAG_PX = 5;
  const drag = { on: false, moved: false, pts: new Map(), x: 0, y: 0, pinch: 0 };
  const pinchOf = () => { const [a, b] = [...drag.pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  catcher.addEventListener('pointerdown', e => {
    if (stage !== 'select') return;
    if (e.button === 1) e.preventDefault();          // no autoscroll
    catcher.setPointerCapture(e.pointerId);
    drag.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag.pts.size === 1) { drag.on = true; drag.moved = false; drag.x = e.clientX; drag.y = e.clientY; drag.sx = e.clientX; drag.sy = e.clientY; }
    else if (drag.pts.size === 2) { drag.moved = true; drag.pinch = pinchOf().d; }
  });
  catcher.addEventListener('pointermove', e => {
    const p = drag.pts.get(e.pointerId);
    if (!p || stage !== 'select') return;
    p.x = e.clientX; p.y = e.clientY;
    if (drag.pts.size >= 2) {                        // a pinch: its centre the zoom's
      const q = pinchOf(), s = onMap(q.x, q.y);
      C.zoomAt(s.x, s.y, (drag.pinch - q.d) * 6);    // touch-input.js's gain: spread → zoom in
      drag.pinch = q.d;
      return;
    }
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < DRAG_PX) return;
    if (!drag.moved) { drag.moved = true; catcher.classList.add('is-dragging'); hover(null); }
    const k = mapW / maparea.getBoundingClientRect().width;
    C.panBy((e.clientX - drag.x) * k, (e.clientY - drag.y) * k);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const letGo = e => {
    if (!drag.pts.delete(e.pointerId)) return;
    if (drag.pts.size === 1) { const [q] = drag.pts.values(); drag.x = q.x; drag.y = q.y; return; }   // a pinch's last finger pans on
    if (drag.pts.size) return;
    drag.on = false;
    catcher.classList.remove('is-dragging');
    if (drag.moved && stage === 'select') C.panEnd();
  };
  catcher.addEventListener('pointerup', letGo);
  catcher.addEventListener('pointercancel', e => { letGo(e); drag.moved = false; });
  catcher.addEventListener('wheel', e => {
    e.preventDefault();
    if (stage !== 'select') return;
    const s = onMap(e.clientX, e.clientY);
    C.zoomAt(s.x, s.y, e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * mapH : e.deltaY);
  }, { passive: false });
  // The campaign's hotkeys (WASD pans, Tab picks a city, E ends the turn) wait for the campaign;
  // Escape still reaches the dialogs.
  window.addEventListener('keydown', e => {
    if (stage !== 'game' && e.key !== 'Escape' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) e.stopPropagation();
  }, true);
  let _resizeT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(_resizeT);
    _resizeT = setTimeout(() => {
      if (stage === 'title') { C.refreshWorld(); settleTitle(800); }
      else if (stage === 'select') { C.refreshWorld(); frame(selFid, 600); }
    }, 250);
  });

  // ── boot ────────────────────────────────────────────────────────────────────────────────
  // The HUD (everything but the map) and the turn's pop-ups wait for the dive. (Not the unit stat
  // panel: the sheet's cards open it, beside the roster — front-door.css.)
  if (typeof setEventsDeferred === 'function') setEventsDeferred(true);
  document.body.classList.add('fd-hud-off');
  const game = document.getElementById('game');
  Array.from(game.children).forEach(c => { if (c !== maparea && c.id !== 'unit-stat-panel-root') c.classList.add('fd-hud'); });
  ['city-nav-sidebar', 'army-nav-sidebar', 'log', 'campaign-army-dock', 'hotkey-hint', 'msgbar', 'map-mode-menu',
    'eventscreen', 'settlement-modal', 'politics-modal-root']
    .forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('fd-hud'); });
  // The map shows the realms and their names alone until the dive.
  II.map.setNamesOnly(true);
  root.append(shadeTitle, shadeSelect, pins, mark, menuDock, roster, sheet, sky);
  if (news) root.append(news);
  maparea.append(catcher, root);
  C.holdStage(true);                                // the camera paints the map from here to the HUD

  // The title's world: the last save's, kept beside the 272 BCE one (New Campaign rewinds to it).
  try { FRESH = structuredClone(G); } catch (e) { FRESH = null; }
  // (or the one asked for: ?open; none for ?new, which has no use for it: the old campaign's world stood on the screen first)
  const best = NEW_AS ? null : OPEN ? { slot: OPEN } : pickSave();
  if (best && !loadSave(best.slot) && OPEN) { const other = pickSave(); if (other) loadSave(other.slot); }
  if (titleMode === 'fresh') { if (NEW_AS && startDate !== II.startDates.FIRST) restoreFresh(); else initBuildings(); }
  // the title's ground made ahead (bake-ground.js): its file read and decoded now, its colours looked up for the
  // world's first picture (paintSoon), not under the studio card
  if (II.mapTerrain && II.mapTerrain.prepare) II.mapTerrain.prepare(II.mapTerrain.seasonOfTurn(G.turn || 1));
  tableFor(null);
  renderMenu();
  // …and on PC the 3D map's programs compiling on the GPU's own threads now, under the studio card; its world read,
  // made and laid in the card's calm moments, never over its march (map3d-view.js prepare; docs/features/
  // loading-and-transitions.md T3, T4)
  if (II.map3d && II.map3d.prepare) II.map3d.prepare();
  // …and the 2D map's first picture: what it is made of, a few ms a frame from now on (map-launch.js)
  if (II.mapLaunch && !II.splash.backToTitle) II.mapLaunch.start();

  // ── The opening: after the studio card (splash.js), on the loading screen's black, "SedIsa
  // Studios presents" comes and goes, then the wordmark stands alone in the middle until the world
  // has painted, and lift() carries it up into the title. The title's music starts with the credit
  // (at once where the sound may start by itself, else on the first gesture). A click, a tap, Esc,
  // Enter or Space moves it on. Each step: its class (front-door.css), then how long it holds (ms).
  const OPENING = [['is-presenting', 2200], ['is-presented', 800], ['is-titled', 1200]];
  const loadingScreen = document.getElementById('loading-screen');
  if (!II.splash.backToTitle) loadingScreen.classList.add('fd-cue');   // (the launch's: its bar under the wordmark, cueIn)
  let openStep = -1, openCue = 0, afterOpening = null;
  function openTo(i) {
    clearTimeout(openCue);
    openStep = i;
    if (i < OPENING.length) {
      loadingScreen.classList.add(OPENING[i][0]);
      openCue = setTimeout(() => openTo(i + 1), OPENING[i][1]);
      return;
    }
    window.removeEventListener('pointerdown', hurry, true);
    window.removeEventListener('keydown', hurryKey, true);
    if (afterOpening) afterOpening(); else cueIn();
  }

  // The wordmark waits for the world (T3; the user, 2026-12-11): past its moment, a bar under it fills with the share
  // of the world made, its phrase what is being made; once it stands, the bar fills, fades, and the wordmark rises. A
  // machine that is ready in time never sees it. The bar runs full rather than jumps, then fades.
  const CUE_FILL_MS = 450, CUE_OUT_MS = 500;
  const CUE_PHRASES = { ground: 'Terra Paratur…', programs: 'Terra Paratur…', world: 'Terra Paratur…', picture: 'Nomina Scribuntur…',
    towns: 'Urbes Conduntur…', country: 'Agri Coluntur…', ships: 'Classes Instruuntur…' };
  const made = { ground: false, picture: false };   // (paintSoon's steps)
  let cue = null;
  // The share made, and what is being made: the table and the ground's file, then (3D) the map's programs and its world,
  // the world's first picture, and the map laid — its towns, its countryside, its ships (map3d-view.js progress)
  function madeSoFar() {
    const p = II.map3d && II.map3d.progress ? II.map3d.progress() : null;
    const parts = p ? [['ground', 0.1, made.ground ? 1 : 0], ['programs', 0.3, p.programs], ['world', 0.1, p.world ? 1 : 0], ['picture', 0.05, made.picture ? 1 : 0], ['laid', 0.45, p.laid]]
      : [['ground', 0.7, made.ground ? 1 : 0], ['picture', 0.3, made.picture ? 1 : 0]];
    const now = parts.find(q => q[2] < 1);
    const what = !now ? 'picture' : now[0] !== 'laid' ? now[0] : now[2] < 0.6 ? 'towns' : now[2] < 0.9 ? 'country' : 'ships';
    return { share: parts.reduce((t, q) => t + q[1] * q[2], 0), what };
  }
  function cueIn() {
    if (cue || !loadBar) return;
    const phrase = loadBar.querySelector('#loading-phrase');
    cue = { raf: 0, phrase, was: phrase ? phrase.textContent : '' };
    const pr = loadPlate.getBoundingClientRect(), sr = loadingScreen.getBoundingClientRect();
    loadingScreen.style.setProperty('--fd-cue-top', Math.round(pr.bottom - sr.top) + 'px');
    loadingScreen.classList.add('is-waiting');
    const step = () => {
      const m = madeSoFar();
      loadingScreen.style.setProperty('--fd-done', m.share.toFixed(3));
      if (_behind) window.parent.postMessage({ iiTitleShare: m.share }, '*');   // (for the bar over there: first-battle.js)
      if (phrase && phrase.textContent !== CUE_PHRASES[m.what]) phrase.textContent = CUE_PHRASES[m.what];
      cue.raf = requestAnimationFrame(step);
    };
    step();
  }
  // The opening through and the world's first picture made: the rise once the whole map is laid — its towns, its
  // countryside, its ships, its table (map3d-view.js whenLaid: T4, nothing laid after the title is up) —, the bar under
  // the wordmark meanwhile
  // Made behind a battle (?behind=1: first-battle.js, this page in a frame of its): it says when it is ready, and the rise, the
  // title's music and the battles' programs wait for its word. By message: the desktop's pages are files, which can't look
  // into each other.
  const _behind = window.parent !== window && new URLSearchParams(location.search).get('behind') === '1';
  const _word = _behind ? new Promise(done => window.addEventListener('message', e => { if (e.source === window.parent && e.data === 'ii-title-go') done(); })) : null;
  const onWord = fn => { if (_word) _word.then(fn); else fn(); };
  // (ready, the map sleeps, till the battle is being left: 'ii-title-wake', a second before the word. Left before it was
  // ready, it never sleeps)
  let _left = false;
  if (_behind) window.addEventListener('message', e => {
    if (e.source !== window.parent || e.data !== 'ii-title-wake') return;
    _left = true;
    // (a frame not shown has no size: the whole table's view again once it has one — the window may be another size by now.
    // Woken without it, the camera stood in a field, the page white about it)
    (function wake() {
      if (!document.getElementById('maparea').clientWidth) { setTimeout(wake, 16); return; }
      if (II.map3d) II.map3d.rest(false);
      if (!made.picture || stage !== 'loading') return;
      resizeMap();
      C.paint(C.wideView());
      if (!NEW_AS) prepareTitle();
    })();
  });
  function restBehind() {
    if (!_behind) return;
    if (II.map3d && !_left) II.map3d.rest(true);
    loadingScreen.classList.add('is-rested');
    window.parent.postMessage('ii-title-ready', '*');
  }
  function riseWhenLaid() {
    let up = false;
    const drawn = fn => (II.rehearsal ? II.rehearsal.run(fn) : fn());   // (the panels' first drawing, unseen; PC only)
    const laid = fn => (II.map3d && II.map3d.whenLaid ? II.map3d.whenLaid(() => drawn(fn)) : drawn(fn));
    laid(() => { up = true; cueOut(() => { restBehind(); onWord(NEW_AS ? liftToSelect : lift); }); });
    if (!up) cueIn();
  }
  // The world stands: the bar run full, faded, then fn (the rise); at once if it never came in
  function cueOut(fn) {
    if (!cue) { fn(); return; }
    cancelAnimationFrame(cue.raf);
    loadingScreen.style.setProperty('--fd-done', '1');
    loadingScreen.classList.add('is-cue-full');
    setTimeout(() => loadingScreen.classList.add('is-cued-out'), CUE_FILL_MS);
    setTimeout(() => {
      if (cue.phrase) cue.phrase.textContent = cue.was;   // (leaveFor's veil copies the bar and its phrase)
      cue = null;
      fn();
    }, CUE_FILL_MS + CUE_OUT_MS);
  }
  // Out of the credit, or from the wordmark into the title; a fade already under way runs on.
  function hurry() { if (openStep === 0 || openStep === 2) openTo(openStep + 1); }
  function hurryKey(e) {
    if (['Escape', 'Enter', ' '].indexOf(e.key) < 0) return;
    e.preventDefault();
    e.stopPropagation();
    hurry();
  }
  function whenOpened(fn) { if (openStep >= OPENING.length) fn(); else afterOpening = fn; }
  II.splash.whenDone(() => {
    onWord(() => II.audio.music.playIntro());
    // Back from the custom battle: the wordmark and the bar from the first paint (front-door.css),
    // lifted as soon as the world has painted.
    if (II.splash.backToTitle) { openTo(OPENING.length); paintSoon(); return; }
    window.addEventListener('pointerdown', hurry, true);
    window.addEventListener('keydown', hurryKey, true);
    // styled first, so the credit fades in (the compositor's: it runs on through the world's making)
    requestAnimationFrame(() => requestAnimationFrame(() => { openTo(0); paintSoon(); }));
  });

  // The world's first picture is the heavy one (the names, the borders, the towns' land; the terrain
  // from its file), so it is made after the studio card, never during it: under the opening's credit,
  // or the loading screen's bar, whose fades and shimmer run on through it (the compositor's).
  function paintSoon() {
    // the table's images and the ground's file (map-terrain.js: made ahead by bake-ground.js) in first
    const ground = fn => (II.mapTerrain && II.mapTerrain.whenReady ? II.mapTerrain.whenReady(fn) : fn());
    // …and on PC the 3D map's world, where it is asked for (map3d-view.js; at once where it isn't)
    const world3d = fn => (II.map3d && II.map3d.whenReady ? II.map3d.whenReady(fn) : fn());
    const then = () => { made.ground = true; world3d(paintWorld); }, ahead = fn => (II.mapLaunch ? II.mapLaunch.whenDone(fn) : fn());
    requestAnimationFrame(() => { if (II.map.table) II.map.table.whenReady(() => ahead(() => ground(then))); else ahead(() => ground(then)); });
  }
  // The world's first pictures wait for the table under it (its images); then, after the opening,
  // the loading screen lifts on the whole table, the wordmark moves up to its place and the camera
  // comes down.
  function paintWorld() {
    // (four pictures of the map: the 2D one's a frame each, under the loading screen)
    const steps = [() => { resizeMap(); C.paint(C.wideView()); },   // the whole table
      () => C.refreshWorld()].concat(NEW_AS ? [() => { stage = 'select'; hideTitle(); makeStage(); tableFor(selFid); arriveFrom(); }]
      : [prepareTitle, () => { C.prepare(C.driftView()); showMenu(true); }],   // the drift's picture, and the opening move's destination; the menu drawn under the black, so the rise doesn't draw it: fdIn hides it till then
      () => { game.classList.add('is-in'); made.picture = true; whenOpened(riseWhenLaid); });
    if (!flatMap()) { steps.forEach(fn => fn()); return; }
    (function next() { steps.shift()(); if (steps.length) requestAnimationFrame(next); })();
  }
  // The wordmark the opening stood in the middle rises itself, over the black as the black fades;
  // where it lands, the title's own copy (the same markup, cloned at boot) takes its place. One beat
  // (front-door.css holds the same numbers): the rise 2.5 s and the black's fade 2.6 s over the still table, the menu
  // up from 2.3 s as the wordmark lands (fdIn), and only once it has landed the camera down (the user, 2026-12-12: the
  // zoom under the rising wordmark read as rushed).
  const RISE_MS = 2600, CAMERA_AT = RISE_MS, CAMERA_MS = 3400, MENU_DONE_MS = 3400;
  function lift() {
    stage = 'title';
    layAhead(100, true);                             // (from the first, while the sign rises: Continue may be pressed as soon as the menu stands)
    document.body.classList.add('fd-intro');        // the menu fades in after the wordmark has moved
    const a = loadPlate.querySelector('.fd-tab').getBoundingClientRect(), b = plate.querySelector('.fd-tab').getBoundingClientRect();
    loadPlate.style.transform = 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px)';
    loadingScreen.classList.add('is-lifted');
    // Landed: the copy in its place at once, and the loading screen leaves the page ([hidden] lost
    // to its display: flex, it stayed over everything).
    setTimeout(() => {
      // (only while the title still stands: New Campaign clicked during the rise has hidden it for the faction stage, and
      // it stayed across the map there — bug list C54)
      if (stage === 'title') {
        mark.classList.add('is-landing');
        show(mark, true);
        mark.getBoundingClientRect();
        mark.classList.remove('is-landing');
      }
      loadingScreen.remove();
      if (II.map3d && II.map3d.inUse && II.map3d.inUse()) newAhead();
      if (OPEN && stage === 'title') resume(OPEN);
    }, RISE_MS);
    setTimeout(() => document.body.classList.remove('fd-intro'), MENU_DONE_MS);
    setTimeout(() => { if (stage === 'title') settleTitle(CAMERA_MS); }, CAMERA_AT);   // (New Campaign clicked first: the faction stage's framing stands)
  }

  // From the campaign's end screen, on to a new one (?new): the wordmark fades with the black off the faction stage.
  function liftToSelect() {
    loadingScreen.classList.add('is-lifted', 'is-straight');
    arrive();
    setTimeout(() => loadingScreen.remove(), 1700);
  }

  // Custom Battle: lift() played back. A loading screen (the veil, front-door.css) comes over the
  // title with the wordmark where the title has it; the wordmark comes down into the middle as the
  // black comes in, then the bar, the music fading; the page is left on the screen
  // battle-sandbox.html opens on — once the bar's fade, the last, is done and on screen (a slow
  // compositor shows its last steps a few frames late).
  const SETTLE_MS = 120;
  function leaveFor(url) {
    if (stage !== 'title') return;
    stage = 'leaving';
    const veil = el('div', 'fd-veil is-titled is-lifted is-placing'), open = el('div', 'fd-open'), p = plate.cloneNode(true);
    const bar = loadBar.cloneNode(true);
    veil.id = 'loading-screen';
    open.appendChild(p);
    veil.append(open, bar);
    p.addEventListener('transitionend', e => { if (e.target === p) veil.classList.add('is-down'); });
    bar.addEventListener('transitionend', e => {
      if (e.target === bar) requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { window.location.href = url; }, SETTLE_MS)));
    });
    document.body.appendChild(veil);
    // the bar's glint on the wall clock, as the next page has it (index.html)
    veil.querySelector('#loading-bar').getAnimations().forEach(g => { g.startTime = -(performance.timeOrigin % g.effect.getTiming().duration); });
    const a = p.querySelector('.fd-tab').getBoundingClientRect(), b = plate.querySelector('.fd-tab').getBoundingClientRect();
    p.style.transform = 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px)';
    veil.getBoundingClientRect();
    veil.classList.remove('is-placing', 'is-lifted');
    p.style.transform = '';
    mark.classList.add('is-landing');               // the veil's copy in its place at once
    show(mark, false);
    showMenu(false);
    II.audio.music.stop();
  }

  II.frontDoor = Object.assign(II.frontDoor, {
    renderMenu,
    resume,
    stage: () => stage, landing: ms => stage === 'dive' || performance.now() - _landedAt < ms,
  });
})();

;
