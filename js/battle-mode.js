/* ============================================================================
 * battle-mode.js — which battle a campaign's field battles are fought in
 * (docs/features/battle-v3-campaign-link.md).
 *
 *   Simple    engine v2: the battle the game has always had.
 *   Advanced  Battle V3 (battle-rts*.js): every unit yours to command, drawn in 3D where the
 *             device can and in 2D where it can't (battle-rts-view.js decides as a battle opens).
 *
 * Kept with the campaign (G.battleMode; a save without one plays Simple), picked on the faction
 * screen (front-door.js) and changed in the menu (main-menu.js). startBattle (battle.js) calls
 * apply() as a battle opens. A storm is a battle of its own in either mode (siege-battle.js), and so is the sea's (battle-sea.js,
 * docs/features/naval-v3.md), seen in 3D or 2D (seaView).
 *
 * On the phone, how an Advanced battle is drawn is the player's, kept on the device (the menu's Game
 * page; docs/features/Implemented/battle-v3-phone-performance.md): its view — 3D to start with; a 3D
 * battle that runs slowly offers 2D once, back on the map —, the men drawn for a full unit, and how
 * sharp a 3D field is drawn, three steps each.
 * ==========================================================================*/
(function () {
  'use strict';

  const MODES = ['simple', 'advanced'];
  const LABEL = { simple: 'Simple', advanced: 'Advanced' };
  // The words behind the row's "?" (no prose on the panel itself).
  const TIP = '<b>Simple</b> — you choose the formation and order the charge; the armies fight it out.<br>'
    + '<b>Advanced</b> — you place and command every unit yourself, on the ground the battle is fought over.';
  // The phone's warning (the user, 2026-11-29: a clear disclaimer that performance can be an issue): asked as Advanced
  // is picked there — the faction sheet has no room for a readable line at phone sizes.
  const PHONE_WARN = { title: 'Advanced battles', text: 'Advanced battles are heavier and can run slowly on phones.', yes: 'Use Advanced', no: 'Keep Simple' };
  // Men drawn for a full unit (a unit stays 10 men in the books: battle-v3.md §22a). The PC's; the phone's two rows,
  // the player's to set (the user, 2026-11-29: slice L4's detail, then "have the men be a separate setting"): the men
  // drawn, and the 3D field's sharpness — the share of the screen's pixels it is drawn at, each way. The men are the
  // processor's work, the pixels the graphics chip's (measured, the phone performance note's §2), so each row helps a
  // different slow phone. Three steps each, the middle one the start; a step up asks first.
  const MEN_PC = 30;
  const STEPS = ['low', 'mid', 'high'];
  const MEN = { low: 10, mid: 16, high: 30 };
  const MEN_TIP = 'How many men are drawn for each unit in an Advanced battle. A unit fights the same at every step.';
  const SHARP = { low: { label: 'Low', k: 0.5 }, mid: { label: 'Medium', k: 0.75 }, high: { label: 'High', k: 1 } };
  const SHARP_TIP = 'How sharp the field of a 3D battle is drawn. Lower is lighter for the phone; the cards and the words stay sharp.';
  const VIEWS = ['3d', '2d'];
  const VIEW_LABEL = { '3d': '3D', '2d': '2D' };
  const VIEW_TIP = '<b>3D</b> — the field as ground you can turn and tilt, with its hills, woods and water; heavier.<br>'
    + '<b>2D</b> — the field flat, seen from above; light to draw.';
  const VIEW_TIP_SEA = '<br>Sea battles are seen the same way.';   // (the phone's one row; the PC has a row for them)
  // A 3D battle that ran slowly here (the user's C3, 2026-11-29: the phone starts in 3D; a slow battle offers 2D once,
  // the player still deciding; the PC too since the demo, bug list DF2): under SLOW.fps frames a second (SLOW.pc on a
  // PC) over at least SLOW.secs of its fight.
  const SLOW = { fps: 40, pc: 28, secs: 8 };
  const slowAsk = () => ({ title: 'Battle view', text: 'That battle ran slowly on this ' + (_touch() ? 'phone' : 'computer') + '. 2D battles are lighter.', yes: 'Use 2D', no: 'Keep 3D' });
  // (detail: the one row the two were at first — a choice made then stands for both until each is set)
  const KEYS = { men: 'ii_battle_men', sharp: 'ii_battle_sharp', detail: 'ii_battle_detail', view: 'ii_battle_view', asked: 'ii_battle_view_asked', sea: 'ii_sea_view' };
  const _read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const _write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const AI_LEVEL = { easy: 'easy', normal: 'normal', hard: 'hard' };

  const _touch = () => document.body.classList.contains('is-touch-build');
  /** Whether this build can fight an Advanced battle at all (Battle V3 loaded). */
  const available = () => !!(II.rtsView && II.rts && II.rts.create);
  /** The campaign's mode. */
  const get = () => (available() && typeof G !== 'undefined' && G && G.battleMode === 'advanced' ? 'advanced' : 'simple');
  /** A new campaign's first pick: Advanced on PC, Simple on the phone. */
  const fresh = () => (available() && !_touch() ? 'advanced' : 'simple');

  actions.setBattleMode = function (mode) {
    G.battleMode = mode === 'advanced' && available() ? 'advanced' : 'simple';
    return G.battleMode;
  };

  /** The phone's men drawn and its 3D sharpness (each 'low' | 'mid' | 'high'; a PC's are fixed: its 30 men, every pixel)
   *  and the view ('3d' until 2D is chosen). */
  const _step = k => { const v = _read(k) || _read(KEYS.detail); return STEPS.indexOf(v) >= 0 ? v : 'mid'; };
  const men = () => _step(KEYS.men);
  const sharp = () => _step(KEYS.sharp);
  const view = () => (_read(KEYS.view) === '2d' ? '2d' : '3d');

  /** How a campaign's sea battle is seen: '3d' | '2d' (2D where 3D can't be drawn; on the phone as its field battles are); null:
   *  fought in squadrons (a page without battle-sea.js). */
  const seaView = () => (!(II.seaBattle && II.seaBattle.run) ? null : (_touch() ? view() : _read(KEYS.sea)) === '2d' || !II.seaBattle.supported() ? '2d' : '3d');

  // How the battle just left ran (battle-rts-view.js, as it is left); a slow 3D one is kept for the map. (Not one held
  // slow by the player's own frame limit.)
  let _slow = false;
  function _pace(fps, secs, was3d) {
    const limit = (II.graphics && II.graphics.get('fps')) || Infinity;
    if (was3d && secs >= SLOW.secs && fps < Math.min(_touch() ? SLOW.fps : SLOW.pc, limit * 0.9) && view() === '3d' && !_read(KEYS.asked)) _slow = true;
  }
  /** Back on the map after a battle (battle-hud.js returnToCampaign): a 3D battle that ran slowly offers 2D — once on
   *  this device, when nothing else is open. */
  function afterBattle() {
    let tries = 0;
    const ask = () => {
      if (!_slow || typeof G === 'undefined' || !G || G.phase !== 'campaign') { _slow = false; return; }
      if (II.nav && II.nav.layerStack && II.nav.layerStack().length && tries++ < 120) { setTimeout(ask, 500); return; }
      _slow = false;
      if (!(II.dialog && II.dialog.confirm)) return;
      _write(KEYS.asked, '1');
      II.dialog.confirm(slowAsk(), () => { _write(KEYS.view, '2d'); if (!_touch()) _write(KEYS.sea, '2d'); });
    };
    setTimeout(ask, 600);
  }

  /** As a battle opens: Battle V3 on or off for it, and how it is drawn. (A tutorial tour's first battle too: its
   *  cards know both battles, tutorial.js.) */
  function apply() {
    if (!available()) return false;
    const on = get() === 'advanced';
    Object.assign(II.rtsView.options, {
      // (campaign: the battle's end is written back and its card shown — battle.js; no Lab to leave to)
      enabled: on, campaign: true, view: view(), ky: 1, men: _touch() ? MEN[men()] : MEN_PC, sharp: _touch() ? SHARP[sharp()].k : 1,
      aiLevel: AI_LEVEL[G.difficulty] || 'normal', onLeave: null, onPace: _pace,
    });
    // (a 3D battle's programs compiling while the camp and the rite play — on PC they were started at launch, below)
    if (on && II.rtsView.options.view === '3d' && II.rts && II.rts.view3d) II.rts.view3d.warm();
    return on;
  }
  /** Once a campaign is on (front-door.js hudIn; after the map's own programs, so they never
   *  wait behind these): on PC the 3D battle's programs start compiling, on the GPU's own threads, and stay
   *  (battle-rts-3d.js warm). The phone keeps no battle context until a fight may be next (ahead) or opens (apply). */
  function warmAtLaunch() {
    if (_touch() || view() !== '3d' || !II.rts || !II.rts.view3d) return;
    // (a first launch: after the map's land, which the title waits for; a battle begun before that starts them itself)
    const M = window.M3;
    if (M && M.landWaits && M.landWaits() && !(II.map3d && II.map3d.failed())) { setTimeout(warmAtLaunch, 500); return; }
    II.rts.view3d.warm(true);
    warmSea();
  }
  // …and the sea battle's after them (battle-sea-water.js warm), on a stage of their own.
  function warmSea() {
    if (seaView() !== '3d' || !II.seaBattle.warm) return;
    if (!II.rts.view3d.warmed()) { setTimeout(warmSea, 1500); return; }
    II.seaBattle.warm();
  }

  /** The phone, a fight's card up on the map (army-orders.js, live-defence.js and their sea twins): that battle's 3D
   *  programs start compiling while the player decides — nothing covers the wait once it opens but the morning's sky
   *  (omen-3d.js). sea: a sea battle's. */
  function ahead(sea) {
    if (!_touch()) return;
    if (sea) { if (seaView() === '3d' && II.seaBattle.warm) II.seaBattle.warm(); return; }
    if (available() && get() === 'advanced' && view() === '3d' && II.rts && II.rts.view3d) II.rts.view3d.warm();
  }

  // A step picked in the menu: done() once it is set — a step up only once its warning is answered (the user,
  // 2026-11-29: a disclaimer again when choosing more).
  function _pickStep(key, now, to, warn, name, done) {
    if (STEPS.indexOf(to) < 0) return;
    const set = () => { _write(key, to); done(); };
    if (STEPS.indexOf(to) > STEPS.indexOf(now) && II.dialog && II.dialog.confirm) {
      II.dialog.confirm({ title: warn.title, text: warn.text, yes: 'Use ' + name(to), no: 'Keep ' + name(now) }, set);
    } else set();
  }
  const menLabel = s => String(MEN[s] || MEN.mid);
  const sharpLabel = s => (SHARP[s] || SHARP.mid).label;

  II.battleMode = Object.assign(II.battleMode || {}, {
    MODES, available, get, fresh, apply, afterBattle, warmAtLaunch, ahead, pace: _pace,
    label: m => LABEL[m] || LABEL.simple,
    tip: () => TIP,
    STEPS, VIEWS, men, sharp, view, menLabel, sharpLabel,
    menTip: () => MEN_TIP,
    sharpTip: () => SHARP_TIP,
    viewLabel: v => VIEW_LABEL[v] || VIEW_LABEL['3d'],
    viewTip: () => VIEW_TIP + (_touch() ? VIEW_TIP_SEA : ''),
    seaView, setSeaView: v => _write(KEYS.sea, v === '2d' ? '2d' : '3d'),
    setView: v => _write(KEYS.view, v === '2d' ? '2d' : '3d'),
    /** A view picked in the menu: set, then done(). (No warning on 3D any more: a battle that runs slowly says so.) */
    pickView(v, done) { _write(KEYS.view, v === '2d' ? '2d' : '3d'); done(); },
    setMen: s => _write(KEYS.men, STEPS.indexOf(s) >= 0 ? s : 'mid'),
    setSharp: s => _write(KEYS.sharp, STEPS.indexOf(s) >= 0 ? s : 'mid'),
    pickMen(s, done) { _pickStep(KEYS.men, men(), s, { title: 'Men drawn', text: 'More men drawn can make battles run slowly on phones.' }, v => menLabel(v) + ' men', done); },
    pickSharp(s, done) { _pickStep(KEYS.sharp, sharp(), s, { title: '3D sharpness', text: 'A sharper field can make 3D battles run slowly on phones.' }, sharpLabel, done); },
    /** A mode picked on a panel: done(mode) — on the phone, Advanced only once its warning is answered. */
    pick(mode, done) {
      if (mode === 'advanced' && _touch() && II.dialog && II.dialog.confirm) II.dialog.confirm(PHONE_WARN, () => done('advanced'));
      else done(mode === 'advanced' ? 'advanced' : 'simple');
    },
  });
})();
