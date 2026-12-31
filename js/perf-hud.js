/* ============================================================================
 * perf-hud.js — the frame counter and drop recorder (docs/features/performance-plan.md).
 *
 * The user checks every performance step themself: this shows the frames a second, writes down each drop with
 * what was going on, and keeps a tally for each kind of moment, to set beside the same after a change.
 *
 * On and off: F3 on a PC, three fingers on a phone; II.perf.toggleFps() anywhere. Kept on the device
 * (localStorage 'ii_fps'). It costs nothing while off: its frames and its listeners stop.
 *
 *   • the line on top: the last half second's frames, mean and worst frame ("sim / draw" in a land battle)
 *   • under it the last drops: what was going on, how long, the longest standstill, how low otherwise
 *   • Copy report: the tally, every drop and the machine, as text; Clear: from nothing again
 *   • Now: NEW / OLD: the step under check and the way before it, live (js/debug-perf-test.js compare). Each has a tally of
 *     its own, side by side in the report (a press had wiped them until 2026-12-25: two of the user's reports were 7 s)
 *
 * A drop: quarter seconds under LOW frames a second, or with a frame over STOP ms, one after another (a gap of one
 * joined). Frames while the page is hidden don't count.
 * ==========================================================================*/
(function () {
  'use strict';
  const WIN = 250, LOW = 50, STOP = 100, SHOWN = 4, KEPT = 200;
  const AFTER_TURN = 2500;                              // ms the map goes on changing after a turn: still "End Turn"
  const FIRST = 10000;                                  // the first moments on the map, told apart
  const AFTER_HAND = 350;                               // ms a swipe or a zoom goes on after the last move of a hand

  let on = false, raf = 0, last = 0, el = null, line = null, list = null;
  let winAt = 0, winF = 0, winT = 0, winWorst = 0;      // the quarter second under way
  let shF = 0, shT = 0, shWorst = 0, shAt = 0;          // the line on top
  let drops = [], open = null, quiet = 0, tallies = { NEW: {}, OLD: {} }, began = 0;
  const way = () => (get(() => II.perf.compare.old()) ? 'OLD' : 'NEW');
  let wet = 0;                                          // ms with rain, snow or sand falling in view (the 3D map)
  let bits = 0;                                         // ms with the 3D land still drawn in pieces, its program not ready (map3d.js bridging): dearer frames
  const hand = { swipe: 0, zoom: 0, down: false };
  let turnAt = 0, turnWas = null, gameAt = 0;           // (gameAt: when the map was first the player's)
  let start = '';                                       // what was written down before the first test: the game's own start (a test ends in clear())

  // ── what is going on ──
  const get = f => { try { return f(); } catch (e) { return null; } };
  function where(now) {
    const stage = get(() => II.frontDoor && II.frontDoor.stage && II.frontDoor.stage());
    // (a still or softened picture over the whole map, moved by the compositor alone: a late frame of the page's isn't seen)
    if (get(() => M3.veiled || M3.unseen) || get(() => II.frontDoor.covered() && !II.endturn.working())) return 'waiting under a picture';
    if (stage && stage !== 'game') return stage === 'title' ? 'title' : stage === 'loading' ? 'loading' : stage === 'dive' ? 'the fall onto the map' : 'choosing a people';
    if (get(() => G.phase === 'battle') || get(() => window._sandboxMode && II.rtsView.current())) {
      const R = get(() => II.rtsView && II.rtsView.current());
      if (R && R.S.phase === 'deploy') return 'battle, before it starts';
      return 'battle' + (now - hand.zoom < AFTER_HAND || now - hand.swipe < AFTER_HAND ? ', camera moved' : '');
    }
    if (stage && !gameAt) gameAt = now;
    const turn = get(() => G.turn);
    if (turnWas !== null && turn !== turnWas) turnAt = now;
    turnWas = turn;
    if (gameAt && now - gameAt < FIRST) return 'first 10 s on the map' + (turnAt > gameAt ? ', a turn ended' : '');
    if (document.querySelector('.is-moving')) return 'a card dragged';   // (dialogs-move.js)
    if (now - turnAt < AFTER_TURN && turnAt) return 'End Turn';
    if (now - hand.zoom < AFTER_HAND) return 'map zoomed';
    if (now - hand.swipe < AFTER_HAND) return 'map moved';
    if (get(() => II.aiReplay && II.aiReplay.active())) return 'the others’ turn';
    if (get(() => document.getElementById('eventscreen').style.display === 'flex')) return 'an event’s card open';
    if (document.querySelector('.ii-modal--open')) return 'a panel open';
    if (get(() => II.cityDock && II.cityDock.isOpen())) return 'a town open';
    if (get(() => G.selectedArmy)) return 'a general picked';
    if (get(() => II.map && II.map.cameraMoving())) return 'map gliding';
    return 'map, still';
  }

  // ── the hand on the map ──
  const listen = [
    ['touchmove', e => { hand[e.touches.length > 1 ? 'zoom' : 'swipe'] = performance.now(); }],
    ['pointerdown', e => { hand.down = e.pointerType === 'mouse' && e.target.tagName === 'CANVAS'; }],
    ['pointerup', () => { hand.down = false; }],
    ['pointermove', e => { if (hand.down && e.buttons) hand.swipe = performance.now(); }],
    ['wheel', e => { if (e.target.tagName === 'CANVAS') hand.zoom = performance.now(); }],
    ['keydown', e => { if (/^[wasdqe]$/i.test(e.key) && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) hand.swipe = performance.now(); }],
    ['visibilitychange', () => { last = 0; }],
  ];

  // ── the frames ──
  function loop(now) {
    if (!on) return;
    if (last) {
      const dt = now - last;
      winF++; winT += dt; if (dt > winWorst) winWorst = dt;
      shF++; shT += dt; if (dt > shWorst) shWorst = dt;
      if (winT >= WIN) quarter(now);
      if (shT >= 500) top();
    }
    last = now;
    raf = requestAnimationFrame(loop);
  }
  function quarter(now) {
    const what = where(now), fps = winF * 1000 / winT, low = fps < LOW || winWorst > STOP, w = way(), tally = tallies[w];
    if (get(() => M3.weather.falling())) wet += winT;
    if (get(() => II.map3d.active() && M3.bridging())) bits += winT;
    const t = tally[what] || (tally[what] = { frames: 0, ms: 0, worst: 0, lowMs: 0, drops: 0 });
    t.frames += winF; t.ms += winT; t.worst = Math.max(t.worst, winWorst); if (low) t.lowMs += winT;
    if (low) {
      if (!open) { open = { what, way: w, at: now - winT, ms: 0, fps: Infinity, worst: 0 }; t.drops++; drops.push(open); if (drops.length > KEPT) drops.shift(); }
      open.ms = now - open.at; if (winWorst <= STOP) open.fps = Math.min(open.fps, fps); open.worst = Math.max(open.worst, winWorst); quiet = 0;
      draw();
    } else if (open && ++quiet > 1) open = null;
    winF = 0; winT = 0; winWorst = 0;
  }
  // (a frame over STOP is a standstill, told apart: mixed into a mean it reads as a mild dip)
  const words = d => d.what + ': ' + (d.ms / 1000).toFixed(1) + ' s' + (d.worst > STOP ? ', stood still ' + (d.worst / 1000).toFixed(2) + ' s' : '') + (isFinite(d.fps) ? ', down to ' + Math.round(d.fps) + ' fps' : '');
  function top() {
    const fc = get(() => II.battle.frameCost()), split = fc && fc.frames ? ' · sim ' + (fc.sim / fc.frames).toFixed(1) + ' draw ' + (fc.draw / fc.frames).toFixed(1) : '';
    line.textContent = Math.round(shF * 1000 / shT) + ' fps · ' + (shT / shF).toFixed(1) + ' ms · worst ' + Math.round(shWorst) + split;
    shF = 0; shT = 0; shWorst = 0;
  }
  function draw() {
    list.textContent = drops.slice(-SHOWN).map(words).join('\n') || 'No drops yet';
  }

  // ── the report ──
  function card() {
    const g = get(() => document.createElement('canvas').getContext('webgl2')), x = g && g.getExtension('WEBGL_debug_renderer_info');
    const name = g ? g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) : 'no 3D';
    const lose = g && g.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    return name;
  }
  function report() {
    const n = navigator, two = Object.keys(tallies.OLD).length > 0;
    const table = tally => Object.keys(tally).sort((a, b) => tally[b].ms - tally[a].ms).map(k => { const t = tally[k]; return k.padEnd(26) + (t.ms / 1000).toFixed(0).padStart(8) + String(Math.round(t.frames * 1000 / t.ms)).padStart(11) + (Math.round(100 * t.lowMs / t.ms) + ' %').padStart(11) + String(Math.round(t.worst)).padStart(11) + String(t.drops).padStart(8); });
    return ['IMPERIUM INVICTUM, performance report, ' + new Date().toISOString().slice(0, 16).replace('T', ' '),
      'Machine: ' + n.userAgent, 'Card: ' + card(),
      'Screen: ' + screen.width + ' × ' + screen.height + ' at ' + (window.devicePixelRatio || 1) + ', window ' + innerWidth + ' × ' + innerHeight + ', cores ' + (n.hardwareConcurrency || '?') + ', memory ' + (n.deviceMemory || '?') + ' GB',
      'Map: ' + (get(() => II.map3d.active()) ? '3D' : '2D') + ', turn ' + get(() => G.turn) + ', height ' + get(() => II.map.view().zoom.toFixed(1)) + ', recorded ' + Math.round((performance.now() - began) / 1000) + ' s' + (II.perf.compare && !two ? ', drawn the ' + way() + ' way' : '') + (wet > 1000 ? ', rain, snow or sand falling ' + Math.round(wet / 1000) + ' s of it' : '') + (bits > 1000 ? ', THE LAND STILL IN PIECES ' + Math.round(bits / 1000) + ' s of it' : ''), '',
      'What                       seconds   mean fps   under ' + LOW + '   worst ms   drops',
      ...(two ? ['-- the NEW way'] : []), ...table(tallies.NEW), ...(two ? ['-- the OLD way', ...table(tallies.OLD)] : []),
      '', 'Drops:', ...(drops.length ? drops.map(d => ((d.at - began) / 1000).toFixed(0).padStart(5) + ' s  ' + (two ? d.way + ' ' : '') + words(d)) : ['none']), ...(start ? ['', start] : []), ...(played ? ['', played] : []), ...(tested ? ['', tested] : [])].join('\n');
  }
  // (the title, the fall, the first moments: a test's end wiped them, and the seconds after it, the campaign being put back, were taken for
  // the game's start in two reports, 2026-12-26)
  function keepStart() {
    if (start || !Object.keys(tallies.NEW).length) return;
    const r = report().split('\n'), i = r.findIndex(l => /^What /.test(l));
    const held = get(() => II.perf.startHeld()) || '';
    start = 'BEFORE THE FIRST TEST, from ' + Math.round(began / 1000) + ' s after the page opened (drops from there on)\n' + r.slice(i).join('\n').trim() + (held ? '\n' + held : '');
  }
  function copy(btn) {
    const text = report(), done = ok => { btn.textContent = ok ? 'Copied' : 'Could not copy'; setTimeout(() => { btn.textContent = 'Copy report'; }, 1500); };
    const old = () => { const a = document.createElement('textarea'); a.value = text; a.className = 'perf-hud__copy'; document.body.appendChild(a); a.select(); const ok = get(() => document.execCommand('copy')); a.remove(); done(!!ok); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => done(true), old); else old();
  }
  // the map's test on this machine (js/debug-perf-test.js, PC only): its table goes with the report
  let tested = '', played = '';
  // …and the game's own test (js/debug-perf-play.js): pressed, it asks which part of it; while it runs, pressed again, it stops
  function playTest(btn) {
    if (II.perf.playing()) { II.perf.play(); return; }
    const was = el.querySelector('.perf-hud__parts');
    if (was) { was.remove(); return; }
    const row = document.createElement('div');
    row.className = 'perf-hud__foot perf-hud__parts';
    II.perf.PARTS.forEach(([k, name, long]) => row.appendChild(button(name + ', ' + long, () => { row.remove(); begin(btn, k); })));
    el.appendChild(row);
  }
  function begin(btn, part) {
    const say = t => { list.textContent = t; };
    keepStart();
    btn.textContent = 'Stop the test';
    II.perf.play(say, part).then(t => { if (/^GAME/.test(t || '')) { played = t; clear(); say('Game test done: Copy report'); } else if (t) say(t); }, e => { say('The game’s test failed: ' + e.message); }).then(() => { btn.textContent = 'Test the game'; });
  }
  function test(btn) {
    keepStart();
    btn.disabled = true;
    const say = t => { list.textContent = t; };
    II.perf.test(say).then(t => { tested = t || ''; clear(); say(/^MAP/.test(tested) ? 'Map test done: Copy report' : tested); }, e => { say('The map test failed: ' + e.message); }).then(() => { btn.disabled = false; });
  }
  function clear() {
    drops = []; open = null; quiet = 0; wet = 0; bits = 0; tallies = { NEW: {}, OLD: {} }; began = performance.now(); last = 0;
    winF = winT = winWorst = shF = shT = shWorst = 0;
    draw();
  }

  function button(t, f) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'perf-hud__btn'; b.dataset.audio = 'none'; b.textContent = t;
    b.addEventListener('click', e => { e.stopPropagation(); f(b); });
    return b;
  }
  // the map's test beside them, once its file is in: a box left open opens itself as the page loads, before that
  function testButton() {
    if (!el || !II.perf.test || el.querySelector('.perf-hud__test')) return;
    const foot = el.querySelector('.perf-hud__foot'), b = button('Test the map', test); b.classList.add('perf-hud__test'); foot.appendChild(b);
    if (II.perf.play) foot.appendChild(button('Test the game', playTest));
    // the step under check: the new way or the old, live
    const C = II.perf.compare, word = () => (C.old() ? 'Now: OLD' : 'Now: NEW');
    if (C) foot.appendChild(button(word(), k => { C.set(!C.old()); k.textContent = word(); open = null; winF = winT = winWorst = 0; }));
  }
  function make() {
    if (el) return;
    el = document.createElement('div'); el.id = 'perf-hud'; el.className = 'perf-hud';
    line = document.createElement('div'); line.className = 'perf-hud__line';
    list = document.createElement('div'); list.className = 'perf-hud__drops';
    const foot = document.createElement('div'); foot.className = 'perf-hud__foot';
    foot.append(button('Copy report', copy), button('Clear', clear));
    el.append(line, list, foot);
    // (its own presses are not the game's: a click on the map under it, a skip)
    ['pointerdown', 'mousedown', 'touchstart'].forEach(k => el.addEventListener(k, e => { if (!(e.touches && e.touches.length > 1)) e.stopPropagation(); }));
    document.body.appendChild(el);
  }
  function show(v) {
    if (!!v === on) return;
    on = !!v;
    try { localStorage.setItem('ii_fps', on ? '1' : '0'); } catch (e) { /* not kept */ }
    listen.forEach(([k, f]) => (on ? window.addEventListener(k, f, { passive: true, capture: true }) : window.removeEventListener(k, f, { capture: true })));
    if (on) { make(); clear(); line.textContent = '…'; raf = requestAnimationFrame(loop); } else { cancelAnimationFrame(raf); raf = 0; }
    el.hidden = !on;
    testButton();
  }
  const toggle = () => show(!on);

  document.addEventListener('touchstart', e => { if (e.touches && e.touches.length === 3) toggle(); }, { passive: true });
  window.addEventListener('keydown', e => { if (e.key === 'F3' && !e.repeat) { e.preventDefault(); toggle(); } });

  window.addEventListener('load', testButton);

  window.II = window.II || {};
  II.perf = Object.assign(II.perf || {}, { toggleFps: toggle, showFps: show, report, clear, where: () => where(performance.now()), on: () => on });
  try { if (localStorage.getItem('ii_fps') === '1') show(true); } catch (e) { /* storage off */ }
})();
