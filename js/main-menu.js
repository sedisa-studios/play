// ── The Main Menu ────────────────────────────────────────────────────────────
// One card on the dialog shell: the menu's sections on the left (Campaign · Settings · Help),
// the page on the right, and every page opens in the card (docs/features/Implemented/campaign-ui-rework.md,
// "The Main Menu"; mockups/main-menu.html). How to Play has its own topics: while it is open they
// take the sections' place, ‹ Main Menu above them.
// From the topbar's menu button in a campaign (Resume, Save, Return to title; it opens on the page
// last used) and from the title screen (front-door.js: Load, Settings, Controls, How to Play,
// About — no Save, no way back to the title: the title's own menu is that). H opens Shortcuts.
// The saves are endturn.js's (II.endturn), the sound audio.js's (II.audio), the How to Play and
// Shortcuts text help-text.js's (II.help). Built here, once; styles in dialogs.css §The Main Menu.
// Loads after endturn.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const E = () => II.endturn;
  const _touch = () => document.body.classList.contains('is-touch-build');
  let _el = null, _rail = null, _pane = null, _head = null;
  let _page = 'save', _last = null, _prev = null, _title = false, _topic = 0;

  // The sections, in their groups. `title: false` — not from the title screen; `touch: false` —
  // not on the phone build (no keyboard).
  const SECTIONS = [
    { group: 'Campaign', items: [{ id: 'save', label: 'Save', title: false }, { id: 'load', label: 'Load' }] },
    { group: 'Settings', items: [{ id: 'sound', label: 'Sound' }, { id: 'display', label: 'Display' }, { id: 'graphics', label: 'Graphics' }, { id: 'game', label: 'Game' }] },
    { group: 'Help', items: [{ id: 'howto', label: 'How to Play' }, { id: 'keys', label: 'Shortcuts', touch: false }, { id: 'about', label: 'About' }] },
  ];
  const _shown = it => !(it.title === false && _title) && !(it.touch === false && _touch());
  const _has = id => SECTIONS.some(s => s.items.some(it => it.id === id && _shown(it)));

  // ── The parts of a page ─────────────────────────────────────────────────────
  const _esc = s => escapeHtml(String(s == null ? '' : s));
  // A setting's row: its name and, beside it, its ?; its control in the right-hand column (mod 'sub': under the row above)
  const _row = (k, c, tip, mod) => '<div class="mm-row' + (mod ? ' mm-row--' + mod : '') + '"><span class="mm-row__k">' + k + (tip || '') + '</span><span class="mm-row__c">' + c + '</span></div>';
  const _group = name => '<div class="mm-group">' + name + '</div>';
  const _switch = (key, on, label, opts = {}) => '<button type="button" class="mm-switch" role="switch" data-mm-set="' + key + '" aria-checked="' + !!on + '"'
    + ' aria-label="' + _esc(label) + '"' + (opts.id ? ' id="' + opts.id + '"' : '') + (opts.disabled ? ' disabled' : '') + '></button>';
  const _seg = (key, opts, cur, label) => '<span class="mm-seg" role="group" aria-label="' + _esc(label) + '">' + opts.map(o =>
    '<button type="button" data-mm-set="' + key + '" data-v="' + o.v + '" aria-pressed="' + (o.v === cur) + '">' + o.label + '</button>').join('') + '</span>';
  const _q = (html, label) => (II.help && II.help.mark) ? II.help.mark(html, label) : '';
  const _btn = (text, kind, data) => '<button type="button" class="btn ii-modal__btn ii-modal__btn--' + kind + '" ' + data + '>' + text + '</button>';

  // ── Campaign: the save slots ────────────────────────────────────────────────
  // One row per slot (dialogs.css .save-slot): the medallion of the faction it holds, its name and
  // record, its verbs.
  function _slotRow(id, info, verbs) {
    const label = id === 'auto' ? 'Auto-save' : 'Slot ' + id;
    const m = info && info.compatible && info.faction && II.heraldry ? II.heraldry.medal(info.faction) : '';
    let meta;
    if (!info) meta = 'Empty';
    else if (!info.compatible) meta = 'Incompatible (v' + _esc(info.version) + ')';
    else {
      const d = new Date(info.timestamp);
      meta = 'Turn ' + II.edition.turnLabel(info.turn) + '  ·  ' + (info.ownedProvinces || 0) + ' provinces  ·  ' + E().difficultyLabel(info.difficulty)
        + '  ·  ' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return '<div class="save-slot' + (info && !info.compatible ? ' save-slot--bad' : '') + '">'
      + (m ? '<span class="save-slot__medal">' + m + '</span>' : '<span class="save-slot__medal save-slot__medal--empty" aria-hidden="true"></span>')
      + '<div class="save-slot__body"><div class="save-slot__name">' + label
      + (info && info.compatible && info.factionDisplay ? ' · <span class="save-slot__faction">' + _esc(info.factionDisplay) + '</span>' : '')
      + '</div><div class="save-slot__meta">' + meta + '</div></div><div class="save-slot__btns">' + verbs + '</div></div>';
  }

  function _savePage() {
    const shut = G.phase !== 'campaign';
    return '<div class="mm-slots">' + E().slots.map(id => {
      const info = E().saveInfo(id);
      return _slotRow(id, info, _btn('Save', info ? 'quiet' : 'go', 'data-save="' + id + '"' + (shut ? ' disabled' : '')));
    }).join('') + '</div>' + (shut ? '<p class="save-note">Saving is closed during a battle</p>' : '');
  }

  // What can be loaded: the auto-save first, then the slots that hold a save.
  function _loadPage() {
    const ids = ['auto'].concat(E().slots).filter(id => E().saveInfo(id));
    if (!ids.length) return '<p class="mm-empty">No saves yet</p>';
    return '<div class="mm-slots">' + ids.map(id => {
      const info = E().saveInfo(id);
      return _slotRow(id, info, (info.compatible ? _btn('Load', 'go', 'data-load="' + id + '"') : '')
        + _btn('Delete', 'danger', 'data-delete="' + id + '"'));
    }).join('') + '</div>';
  }

  function _onSave(slot) {
    const info = E().saveInfo(slot);
    const go = () => {
      // A save fails when the browser's storage is full, which more slots make likelier.
      if (!E().saveGame(slot)) II.dialog.confirm({ title: 'The save did not go through', no: null, yes: 'OK',
        text: 'The browser may be out of room for saves. Delete one you no longer need on the Load page and try again.' });
      _render();
    };
    // Over another faction's campaign, ask first; over your own, a save is a save.
    if (info && info.faction && info.faction !== II.utils.playerKey()) {
      II.dialog.confirm({ title: 'Save over slot ' + slot + '?', yes: 'Save over', danger: true,
        text: 'It holds a ' + (info.factionDisplay || 'different') + ' campaign' + (info.turn ? ' (turn ' + info.turn + ')' : '') + '.' }, go);
    } else go();
  }

  function _onLoad(slot) {
    if (_title) { E().loadGameFromTitle(slot); return; }   // asks, then closes the menu and resumes
    const label = slot === 'auto' ? 'the auto-save' : 'slot ' + slot;
    II.dialog.confirm({ title: 'Load this save?', text: 'The campaign you are playing will be replaced by ' + label + '.', yes: 'Load' },
      () => { close(); if (II.frontDoor && II.frontDoor.resume) II.frontDoor.resume(slot); else E().loadGame(slot); });
  }

  function _onDelete(slot) {
    const label = slot === 'auto' ? 'The auto-save' : 'Slot ' + slot;
    II.dialog.confirm({ title: 'Delete this save?', text: label + ' will be gone for good.', yes: 'Delete', danger: true }, () => {
      E().deleteSave(slot);
      _render();
      if (_title) E().refreshContinueButton();
    });
  }

  // ── Settings ────────────────────────────────────────────────────────────────
  const VOL = [['master', 'Master', 'main-menu-vol'], ['music', 'Music', 'main-menu-vol-music'],
    ['ambience', 'Ambience', 'main-menu-vol-ambience'], ['sfx', 'Effects', 'main-menu-vol-sfx']];
  const VOL_SET = { master: 'setMaster', music: 'setMusic', ambience: 'setAmbience', sfx: 'setSfx' };
  // The sliders and the mute switch keep their ids: audio.js's syncUi moves them (the M key).
  function _soundPage() {
    const s = II.audio.settings.get();
    return VOL.map(([k, label, id]) => _row(label, '<input type="range" class="range-slider" id="' + id + '" data-mm-range="' + k
      + '" min="0" max="100" value="' + Math.round(s[k] * 100) + '"><span class="mm-row__v" data-mm-val="' + k + '">' + Math.round(s[k] * 100) + '%</span>')).join('')
      + _row('Mute', _switch('mute', s.muted, 'Mute', { id: 'main-menu-mute' }));
  }

  function _uiScale() {
    try { return Number(localStorage.getItem('ii_ui_scale')) || 100; } catch (e) { return 100; }
  }
  function _applyUiScale(pct) {
    const v = Math.max(60, Math.min(140, pct));
    document.documentElement.style.setProperty('--ui-scale', (v / 100).toFixed(2));
    try { localStorage.setItem('ii_ui_scale', String(v)); } catch (e) {}
    if (II.topbar && II.topbar.fit) II.topbar.fit();   // a larger scale may leave the pills no room for words
    if (II.ui && II.ui.armyBar && II.ui.armyBar.fitLanes) II.ui.armyBar.fitLanes();   // the dock between the side lanes, or under them
    if (II.cityDock) II.cityDock.refresh();
    return v;
  }

  // Fullscreen: the desktop app's window (desktop/preload.js puts iiDesktop on the page), else the
  // browser's Fullscreen API. Not on the phone build: the app is the whole screen already.
  const _desk = () => window.iiDesktop || null;
  let _deskFull = false;
  const _canFull = () => !_touch() && !!(_desk() || document.fullscreenEnabled);
  const _isFull = () => _desk() ? _deskFull : !!document.fullscreenElement;
  function _setFull(on) {
    // The switch shows the new state at once; the window's own change (or a refusal) sets it right after.
    if (_desk()) { _deskFull = !!on; _desk().setFullscreen(on).then(v => { _deskFull = v; _onFullChange(); }); return; }
    if (on) document.documentElement.requestFullscreen().then(_onFullChange, _onFullChange);
    else if (document.fullscreenElement) document.exitFullscreen().then(_onFullChange, _onFullChange);
  }
  const _onFullChange = () => { if (isOpen() && _page === 'display') _render(); };
  if (_desk()) {
    _desk().isFullscreen().then(on => { _deskFull = on; _onFullChange(); });
    _desk().onFullscreenChange(on => { _deskFull = on; _onFullChange(); });
  } else document.addEventListener('fullscreenchange', _onFullChange);

  // The campaign map in 3D or 2D (PC with WebGL 2: map3d-view.js; the phone has the 2D map alone)
  // (one that stopped shows 2D; 3D again restarts it: the campaign saved, the page opened on it anew — bug list B33)
  const M3V = () => (II.map3d && II.map3d.supported && II.map3d.supported() ? II.map3d : null);
  const _in3d = () => M3V().wanted() && !M3V().failed();
  function _set3d(on) {
    if (!M3V().failed()) { M3V().setWanted(on); return; }
    if (!on) return;
    II.dialog.confirm({ title: 'Restart the 3D map?', text: 'The game opens again. A campaign is saved first, and you return to it.', yes: 'Restart 3D' }, M3V().restart);
  }
  function _displayPage() {
    const glyphs = !!(II.topbar && II.topbar.glyphsOnly && II.topbar.glyphsOnly());
    return (_canFull() ? _row('Fullscreen', _switch('fullscreen', _isFull(), 'Fullscreen'),
        _desk() ? _q('F11 or Alt+Enter, anywhere in the game. The game opens the way you left it.', 'Fullscreen') : '') : '')
      + _row('UI scale', '<input type="range" class="range-slider" data-mm-range="ui" min="60" max="140" step="5" value="' + _uiScale() + '">'
        + '<span class="mm-row__v" data-mm-val="ui">' + _uiScale() + '%</span>',
        _q('Scales the panels and dialogs. The map and the battle field keep their size.', 'UI scale'))
      + _row('Topbar buttons', _seg('glyphs', [{ v: '0', label: 'Glyph and word' }, { v: '1', label: 'Glyphs only' }], glyphs ? '1' : '0', 'Topbar buttons'))
      + _row('Battle buttons', _seg('battlemarks', [{ v: '0', label: 'Icons and words' }, { v: '1', label: 'Icons only' }], _battleMarks() ? '1' : '0', 'Battle buttons'))
      // The keyboard's hint bar: never shown on the phone, so no setting there.
      + (_touch() ? '' : _row('Hint bar', _switch('hints', !document.body.classList.contains('hint-dismissed'), 'Hint bar')));
  }

  // How the map is drawn and what it shows (graphics.js keeps these; docs/features/Implemented/graphics-settings.md). The 2D map has
  // fewer of them, the phone has only that one. What moves greys out while the map's animation is off.
  const FPS_MIN = 30, FPS_MAX = 240;                    // (the slider's last step, past the most: no limit)
  const _fpsText = n => (n ? String(n) : 'Unlimited');
  function _graphicsPage() {
    const GX = II.graphics, in3d = !!M3V() && _in3d(), aa = in3d && window.M3 && M3.aa && M3.aa.can() ? M3.aa : null;
    const reduced = II.utils.prefersReducedMotion(), anim = !!(II.mapFx && II.mapFx.isEnabled()) && !reduced;
    const moves = (k, label, tip) => _row(label, _switch('gfx-' + k, anim && GX.get(k), label, { disabled: !anim }), tip ? _q(tip, label) : '', 'sub');
    return _group('Picture')
      + (M3V() ? _row('Campaign map', _seg('map3d', [{ v: '1', label: '3D' }, { v: '0', label: '2D' }], in3d ? '1' : '0', 'Campaign map'),
        _q('The campaign map in 3D, or the flat 2D map. It changes at once.', 'Campaign map')) : '')
      + (aa ? _row('Anti-aliasing', _switch('aa', aa.isOn(), 'Anti-aliasing'),
        _q('Smooths the edges of the 3D map, so coasts and towns don’t flicker as it moves.', 'Anti-aliasing')) : '')
      + _row('Frame limit', '<input type="range" class="range-slider" data-mm-range="fps" aria-label="Frame limit" min="' + FPS_MIN + '" max="' + (FPS_MAX + 1) + '" step="1" value="' + (GX.get('fps') || FPS_MAX + 1) + '">'
        + '<span class="mm-row__v" data-mm-val="fps">' + _fpsText(GX.get('fps')) + '</span>',
        _q((in3d ? 'The 3D map and the battles draw' : 'The battles draw') + ' at most this many frames a second. Fewer keep a laptop or phone cooler, and its battery going longer.', 'Frame limit'))
      + _group('On the map')
      + (in3d ? _row('Trees', _seg('gfx-trees', [{ v: 'all', label: 'All' }, { v: 'few', label: 'Fewer' }, { v: 'none', label: 'None' }], GX.get('trees'), 'Trees'))
        + _row('Clouds and rain', _switch('gfx-clouds', GX.get('clouds'), 'Clouds and rain'),
          _q('Only how the weather looks on the map. Your battles are still fought in it.', 'Clouds and rain')) : '')
      + _row('Map animation', _switch('mapanim', anim, 'Map animation', { disabled: reduced }),
        reduced ? _q('Your system asks for reduced motion, which holds the map still.', 'Map animation') : '')
      + moves('trade', 'Caravans and ships', 'Trade and fishing only. Armies, fleets, sieges and blockades always show.')
      + moves('animals', 'Animals and birds')
      + (in3d ? moves('people', 'Townspeople') : '');
  }

  function _gamePage() {
    return (II.tutorial && II.tutorial.setEnabled ? _row('Tutorial', _switch('tutorial', II.tutorial.isEnabled(), 'Tutorial'),
        _q('A short card the first time you meet each part of the game: an event, a siege, a council sitting, a fleet… Each shows once. Off ends a tour that is running; on again shows them all again.', 'Tutorial')) : '')
      + (II.splash ? _row('Studio intro', _switch('splash', II.splash.isEnabled(), 'Studio intro'),
        _q('The studio card at launch, from the next launch.', 'Studio intro')) : '')
      + (II.cutscene ? _row('Cutscenes', _switch('cutscenes', II.cutscene.isEnabled(), 'Cutscenes'),
        _q('The short scenes for the big moments: a war declared, a peace, a vassal, a rebellion, a siege begun, a great power’s fall, the campaign’s end.', 'Cutscenes')) : '')
      + _row('Turn replay', _seg('replay', [{ v: 'all', label: 'All' }, { v: 'near', label: 'Near me' }, { v: 'off', label: 'Off' }], II.aiReplay.show(), 'Turn replay'),
        _q('The other powers’ moves, shown on the map as your turn ends. <b>Near me</b>: what touches your land, your subjects or your wars. <b>Off</b>: attacks on you alone, which wait for your answer.', 'Turn replay'))
      + (_title || !II.alerts.mutedIds().length ? '' : _row('Muted reminders', _seg('unmute', [{ v: 'keep', label: String(II.alerts.mutedIds().length) }, { v: 'show', label: 'Show all' }], 'keep', 'Muted reminders'),
        _q('The marks under the top bar you muted with a right-click. <b>Show all</b> brings them back.', 'Muted reminders')))
      + (_title ? '' : _row('Difficulty', '<span class="mm-locked">' + E().difficultyLabel(G.difficulty) + '</span>',
        _q('Chosen when the campaign began; it holds for the whole campaign.', 'Difficulty')))
      + (_title || !BM() ? '' : _battlesRow())
      + (BM() && !_touch() && II.rts.view3d && II.rts.view3d.supported() ? _battleViewRow() : '')
      + (BM() && !_touch() && BM().seaView() && II.seaBattle.supported() ? _row('Sea battles', _seg('seaview', [{ v: '3d', label: '3D' }, { v: '2d', label: '2D' }], BM().seaView(), 'Sea battles'),
        _q('The same battle, seen in 3D or flat from above. From the next one on.', 'Sea battles')) : '')
      + (BM() && _touch() ? _battleDeviceRows() : '');
  }
  // The campaign's battles (battle-mode.js: Simple or Advanced), changed here at any time: the next battle is fought
  // in it. (On the phone, Advanced once its warning is answered: battle-mode.js.)
  const BM = () => (II.battleMode && II.battleMode.available() ? II.battleMode : null);
  function _battlesRow() {
    return _row('Battles', _seg('battlemode', BM().MODES.map(m => ({ v: m, label: BM().label(m) })), BM().get(), 'Battles'), _q(BM().tip(), 'Battles'));
  }
  // An Advanced battle's view, 3D or 2D, kept on the device (the PC's too since the demo: a slow 3D battle offers 2D).
  function _battleViewRow() {
    return _row('Battle view', _seg('battleview', BM().VIEWS.map(v => ({ v, label: BM().viewLabel(v) })), BM().view(), 'Battle view'), _q(BM().viewTip(), 'Battle view'));
  }
  // The phone's own three: the view, the men drawn a unit, and a 3D field's sharpness (a step up of either asks first).
  function _battleDeviceRows() {
    return _battleViewRow()
      + _row('Men drawn', _seg('battlemen', BM().STEPS.map(s => ({ v: s, label: BM().menLabel(s) })), BM().men(), 'Men drawn'), _q(BM().menTip(), 'Men drawn'))
      + _row('3D sharpness', _seg('battlesharp', BM().STEPS.map(s => ({ v: s, label: BM().sharpLabel(s) })), BM().sharp(), '3D sharpness'), _q(BM().sharpTip(), '3D sharpness'));
  }

  // Battle V3's order buttons (docs/features/battle-v3-ui.md §11h): their icons and words, or the icons alone — the key
  // battle-rts-ui.js reads as a battle opens.
  const BATTLE_MARKS = 'ii_battle_marks';
  function _battleMarks() { try { return localStorage.getItem(BATTLE_MARKS) === '1'; } catch (e) { return false; } }
  function _setBattleMarks(on) { try { localStorage.setItem(BATTLE_MARKS, on ? '1' : '0'); } catch (e) {} }

  function _setHints(on) {
    document.body.classList.toggle('hint-dismissed', !on);
    try { localStorage.setItem('ii_nav_hints_off', on ? '0' : '1'); } catch (e) {}
  }

  function _setGraphics(k, v) {
    II.graphics.set(k, k === 'trees' ? v : !II.graphics.get(k));
  }

  function _onSet(b) {
    const key = b.dataset.mmSet, v = b.dataset.v;
    if (key === 'mute') II.audio.toggleMute();
    else if (key === 'fullscreen') _setFull(!_isFull());
    else if (key === 'glyphs') II.topbar.setGlyphsOnly(v === '1');
    else if (key === 'battlemarks') _setBattleMarks(v === '1');
    else if (key === 'seaview') BM().setSeaView(v);
    else if (key === 'map3d') _set3d(v === '1');
    else if (key === 'mapanim') { II.mapFx.setEnabled(!II.mapFx.isEnabled()); if (M3V() && M3V().active()) M3.traffic.living(); }
    else if (key === 'aa') M3.aa.set(!M3.aa.isOn());
    else if (key.startsWith('gfx-')) _setGraphics(key.slice(4), v);
    else if (key === 'hints') _setHints(document.body.classList.contains('hint-dismissed'));
    else if (key === 'replay') II.aiReplay.setShow(v);
    else if (key === 'unmute') { if (v === 'show') II.alerts.unmuteAll(); }
    else if (key === 'tutorial') II.tutorial.setEnabled(!II.tutorial.isEnabled());
    else if (key === 'splash') II.splash.setEnabled(!II.splash.isEnabled());
    else if (key === 'cutscenes') II.cutscene.setEnabled(!II.cutscene.isEnabled());
    else if (key === 'battlemode') BM().pick(v, m => { II.actions.setBattleMode(m); _render(); });
    else if (key === 'battlemen') BM().pickMen(v, _render);
    else if (key === 'battlesharp') BM().pickSharp(v, _render);
    else if (key === 'battleview') BM().pickView(v, _render);
    _render();
  }

  function _onRange(input) {
    const k = input.dataset.mmRange, n = Number(input.value);
    const val = _pane.querySelector('[data-mm-val="' + k + '"]');
    if (k === 'fps') { const v = n > FPS_MAX ? 0 : n; II.graphics.set('fps', v); if (val) val.textContent = _fpsText(v); return; }
    if (k === 'ui') { const v = _applyUiScale(n); if (val) val.textContent = v + '%'; return; }
    II.audio.settings[VOL_SET[k]](n / 100);
    if (val) val.textContent = n + '%';
  }

  // ── Help ────────────────────────────────────────────────────────────────────
  // How to Play: at the title no faction is chosen yet, so the topics speak for none.
  const _topics = () => II.help.topics({ neutral: _title });
  function _howtoPage() {
    const t = _topics()[_topic] || _topics()[0];
    return '<div class="howto-detail"><div class="howto-pane is-active"><h5>' + t.title + '</h5>' + t.html + '</div></div>';
  }
  function _keysPage() {
    return '<div class="hk-cols">' + II.help.keys().map(c => '<div class="hk-col"><div class="hk-col__head">' + c.head + '</div>'
      + c.rows.map(([k, d]) => '<div class="hk-row"><span class="hk-key">' + k + '</span><span class="hk-desc">' + d + '</span></div>').join('')
      + '</div>').join('') + '</div>';
  }
  function _aboutPage() {
    return '<div class="mm-about"><p class="about-lede"><b>Imperium Invictum</b> is a turn-based grand-strategy game of the ancient Mediterranean, '
      + 'opening in 272 BCE. Lead one of its powers: grow its cities, command its armies in battle, deal with its neighbours and its own '
      + 'ruling class, and hold enough of the known world to master it.</p>'
      + '<div class="about-credit"><div class="about-credit__by">SedIsa Studios</div><div class="about-credit__role">Design, direction, and every balance call.</div>'
      + '<div class="about-credit__by about-credit__by--second">Claude</div><div class="about-credit__role">Code and systems work, at the keyboard.</div></div>'
      + '<p class="about-tech">No engine, no framework, no build step: plain JavaScript, HTML and CSS drawn to a canvas. Everything here, from the '
      + 'campaign map to the battle sprites, is rendered by hand in code.</p>'
      + (_touch() ? '' : '<p class="about-tip">Press <b>H</b> for keyboard shortcuts · <b>M</b> to mute</p>') + '</div>';
  }

  const PAGES = { save: _savePage, load: _loadPage, sound: _soundPage, display: _displayPage, graphics: _graphicsPage, game: _gamePage,
    howto: _howtoPage, keys: _keysPage, about: _aboutPage };

  // ── The card ────────────────────────────────────────────────────────────────
  function _railHtml() {
    if (_page === 'howto') {
      return '<button type="button" class="mm-rail__back" data-mm-back>‹ Main Menu</button><div class="mm-rail__group">How to Play</div>'
        + _topics().map((t, i) => '<button type="button" class="mm-rail__item" data-mm-topic="' + i + '" aria-selected="' + (i === _topic) + '">' + t.title + '</button>').join('');
    }
    return SECTIONS.map(s => {
      const items = s.items.filter(_shown);
      return items.length ? '<div class="mm-rail__group">' + s.group + '</div>'
        + items.map(it => '<button type="button" class="mm-rail__item" data-mm-page="' + it.id + '" aria-selected="' + (it.id === _page) + '">' + it.label + '</button>').join('') : '';
    }).join('') + (_title ? '' : '<div class="mm-rail__foot"><button type="button" class="mm-rail__item mm-rail__item--danger" data-mm-exit>Return to title…</button></div>');
  }

  function _render() {
    if (!_el) return;
    _rail.innerHTML = _railHtml();
    _pane.innerHTML = PAGES[_page]();
    _pane.dataset.page = _page;
    _head.innerHTML = _title ? '<button type="button" class="btn ii-modal__close" data-mm-close>Close</button>'
      : '<button type="button" class="btn ii-modal__btn ii-modal__btn--go" data-mm-close>Resume</button>';
  }

  function _go(page) {
    if (!_has(page)) page = _title ? 'load' : 'save';
    if (page === 'howto' && _page !== 'howto') _prev = _page;
    _page = page;
    if (!_title) _last = page;
    _render();
    if (page !== 'howto') _pane.scrollTop = 0;
  }

  function _build() {
    if (_el) return;
    _el = document.createElement('div');
    _el.id = 'main-menu-modal';
    _el.className = 'ii-modal ii-modal--dialog ii-modal--system';
    _el.setAttribute('role', 'dialog');
    _el.setAttribute('aria-modal', 'true');
    _el.setAttribute('aria-labelledby', 'main-menu-title');
    _el.innerHTML = '<div class="ii-modal__card ii-modal__card--dialog mm-card">'
      + '<div class="ii-modal__head"><span id="main-menu-title" class="ii-modal__title">Main Menu</span><span class="mm-head"></span></div>'
      + '<div class="mm-split"><nav class="mm-rail" aria-label="Main menu"></nav><div class="mm-pane"></div></div></div>';
    document.body.appendChild(_el);
    _rail = _el.querySelector('.mm-rail');
    _pane = _el.querySelector('.mm-pane');
    _head = _el.querySelector('.mm-head');
    _el.addEventListener('click', e => {
      const t = e.target.closest && e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.hasAttribute('data-mm-close')) close();
      else if (t.dataset.mmPage) _go(t.dataset.mmPage);
      else if (t.hasAttribute('data-mm-back')) _go(_prev || (_title ? 'load' : 'save'));
      else if (t.dataset.mmTopic != null) {
        _topic = Number(t.dataset.mmTopic);
        _render();
        const d = _pane.querySelector('.howto-detail');
        if (d) d.scrollTop = 0;
      } else if (t.hasAttribute('data-mm-exit')) {
        II.dialog.confirm({ title: 'Return to the title screen?', text: 'All unsaved progress will be lost.', yes: 'Leave', danger: true },
          () => location.reload());
      } else if (t.dataset.save) _onSave(t.dataset.save);
      else if (t.dataset.load) _onLoad(t.dataset.load);
      else if (t.dataset.delete) _onDelete(t.dataset.delete);
      else if (t.dataset.mmSet) _onSet(t);
    });
    _el.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.mmRange) _onRange(e.target); });
  }

  let _onTitleClose = null;   // openFromTitle's onClose
  function _show() {
    _build();
    _render();
    II.dialog.open(_el, {
      layer: 'main-menu:root', priority: II.nav ? II.nav.NAV_PRI.MAIN_MENU : undefined, label: 'Main menu',
      onClose: () => { const fn = _onTitleClose; _onTitleClose = null; if (fn) fn(); },
    });
  }

  /** In a campaign, from the topbar's menu button: on `page`, else the page last used (Save at first);
   *  How to Play at `topic` (its index), when given (the tutorial's first-time cards). */
  function open(page, topic) {
    _title = false;
    _onTitleClose = null;
    _page = (typeof page === 'string' && _has(page)) ? page : (_last || 'save');
    if (_page === 'howto') { _prev = 'save'; if (typeof topic === 'number') _topic = topic; }
    _last = _page;
    _show();
  }

  /** From the title screen: on `page` ('load', 'sound', 'keys', 'howto', 'about'), without Save or
   *  Return to title; onClose(), if given, once it closes. */
  function openFromTitle(page, onClose) {
    _title = true;
    _onTitleClose = onClose || null;
    _page = _has(page) ? page : 'load';
    if (_page === 'howto') { _prev = 'load'; _topic = 0; }
    _show();
  }

  function close() { if (_el) II.dialog.close(_el); }
  function isOpen() { return !!(_el && II.dialog.isOpen(_el)); }

  /** H: the shortcuts, and H again closes them (not on the phone build: no keyboard). */
  function toggleKeys() {
    if (_touch()) return;
    if (isOpen() && _page === 'keys') close();
    else if (isOpen()) _go('keys');
    else if (document.body.classList.contains('at-title-screen')) openFromTitle('keys');
    else open('keys');
  }

  // The topbar's menu button; the UI scale and the hint bar as last left.
  const _menuBtn = document.getElementById('btn-savemenu');
  if (_menuBtn) _menuBtn.addEventListener('click', () => open());
  { const s = _uiScale(); if (s !== 100) _applyUiScale(s); }
  const _hintX = document.getElementById('hint-dismiss-btn');
  if (_hintX) _hintX.addEventListener('click', () => _setHints(false));

  II.mainMenu = Object.assign(II.mainMenu || {}, { open, openFromTitle, close, isOpen, toggleKeys });
})();
