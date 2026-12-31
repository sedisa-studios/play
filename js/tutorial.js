// ─────────────────────────────────────────────────────────────────────────────
// tutorial.js — the tutorial (docs/features/Implemented/tutorial.md): Tutorial mode, begun from the main menu
// (front-door.js): a real campaign with the guided start's steps (data-tutorial.js: the town,
// building, recruiting, the general and his army, the first battle, Missions, End Turn) and the gates
// that pass them, the card kept off the screen while anything else is up. While the tour runs the
// campaign is held still around it: the turn's pop-ups wait, the build step shows only new buildings,
// the first battle always has its rite. After it, and in every campaign, the first-time cards: one the
// first time the player meets each deeper system, once ever on this device (localStorage), off by
// Settings › Game › Tutorial. The card itself: tutorial-ui.js. II.tutorial.
//
// G.tutorial (additive, saved with G; none = no tutorial, as before it existed):
//   { on, mode — Tutorial mode; tour — 'on' | 'done' | 'skipped', step — the TUTORIAL_TOUR index,
//     sub — the card of a several-card step, entered — the step the baselines were taken for,
//     turn0 — its turn, loc0 — the army's town then, far / via — the battle's town is two marches
//     away, through via; toldEnd — End Turn explained; fightDone — the fight's cards are told }
// The gates are checked four times a second. A step already done when its turn comes is passed at
// once (the player recruited before being asked).
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const TICK_MS = 250;
  let _shown = null;   // the key of the card that is up (step:card:variant)
  let _busy = false;   // a card coming in or going out, or the fight's cards running
  let _held = false;   // the tutorial paused the battle (and keeps its marks shown)
  let _fieldSince = 0; // when a Simple battle's field was first seen up, while the battle's kind is not yet known
  let _deployFilled = false;   // the deploy dialog's sliders set to all, once while it is open
  let _ownedLast = null;       // the player's towns at the last look before the first battle
  let _holding = false;        // the tour holds the turn's pop-ups (setEventsDeferred): only letGo / release undo it

  const T = () => (typeof G !== 'undefined' && G) ? G.tutorial : null;
  const ui = () => II.tutorial.ui;
  const q = s => document.querySelector(s);
  const vis = el => !!el && el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const touch = () => document.body.classList.contains('is-touch-build');
  const fid = () => II.utils.playerKey();
  const capital = () => factionCapitalRegion(fid());
  const idx = id => TUTORIAL_TOUR.findIndex(s => s.id === id);
  const stepIs = (s, id) => s && s.id === id;

  // ── The first mission (every people's root mission: general, recruit, build, take a town) ──
  const rootMission = () => { const tree = typeof MISSION_TREES !== 'undefined' ? MISSION_TREES[fid()] : null; return tree && tree.root; };
  function taskDone(id) {
    const root = rootMission();
    if (!root || typeof objectiveProgress !== 'function') return false;
    const tasks = (root.objective && root.objective.tasks) || [], i = tasks.findIndex(x => x.id === id);
    const sub = i >= 0 ? (objectiveProgress(root).subs || [])[i] : null;
    return !!(sub && sub.done);
  }
  function missionState() {
    const root = rootMission();
    if (!root || typeof missionFactionState !== 'function') return null;
    const fState = missionFactionState(missionActiveFaction());
    return { claimed: !!(fState.claimed && fState.claimed[root.id]), ready: typeof missionStatus === 'function' && missionStatus(root, fState) === 'completable' };
  }
  function firstTown() {
    const root = rootMission(), tasks = (root && root.objective && root.objective.tasks) || [];
    const t = tasks.find(x => x.type === 'control_region_city');
    return t ? R(t.params.regionId) : null;
  }
  const playerArmy = () => Object.values(G.armies || {}).find(a => a && II.utils.isPlayerKey(a.faction) && a.generalId && !a.naval);
  // The first battle's town: the people's own (data-tutorial.js), else the first mission's.
  const battleTown = () => { const id = TUTORIAL_TARGETS[fid()]; return (id && R(id)) || firstTown(); };
  const townHeld = () => { const r = battleTown(); return !!(r && II.utils.isPlayerKey(r.owner)); };
  // The town the first battle took: one of the player's now that was not before it (it may be another than the
  // tour's, struck early). T().ownedBefore: the player's towns as the battle began.
  const takenTown = () => {
    const t = T(), before = t && t.ownedBefore ? new Set(t.ownedBefore) : null;
    return before ? G.regions.find(r => r && !r.isSea && II.utils.isPlayerKey(r.owner) && !before.has(String(r.id))) || null : null;
  };
  const wonTown = () => !!takenTown() || townHeld();
  const ownerName = r => { const f = r && typeof fac === 'function' ? fac(r.owner) : null; return (f && f.name) || (r ? r.owner : ''); };
  // Two marches away: the town of ours to march through first (beside the army, beside the battle's town).
  function viaTown() {
    const a = playerArmy(), t = battleTown();
    if (!a || !t) return null;
    const near = adj(a.locationId).map(String);
    if (near.includes(String(t.id))) return null;
    const id = near.find(n => { const r = R(n); return r && !r.isSea && II.utils.isPlayerKey(r.owner) && adj(n).map(String).includes(String(t.id)); });
    return id ? R(id) : null;
  }

  // ── Words ──────────────────────────────────────────────────────────────────
  function omenWords() {
    const sky = q('.omen-sky');
    if (!sky) return {};
    const name = ((sky.querySelector('.omen-sky__title h3') || {}).textContent || '').trim();
    const does = [...sky.querySelectorAll('.omen-sky__eff')].map(b => (b.querySelector('span') || b).textContent.trim().replace(/^./, c => c.toLowerCase()));
    const sev = sky.dataset.sev;
    return { omen: name, does: does.join('; '), omenTone: sev === 'good' ? 'A good sign' : sev === 'bad' ? 'A bad sign' : 'A strange sign' };
  }
  function words(s, extra) {
    const c = capital(), t = battleTown(), m = firstTown(), tt = T(), via = tt && tt.via ? R(tt.via) : null, rite = riteButton(), adv = TUTORIAL_ADVISORS[fid()] || TUTORIAL_ADVISORS.rome;
    const council = II.flavour.t('council'), took = takenTown();
    const W = Object.assign({
      Council: council.charAt(0).toUpperCase() + council.slice(1),
      click: touch() ? 'Tap' : 'Click',
      order: touch() ? 'tap' : 'right-click',
      all: touch() ? 'A card tapped twice takes all of its kind' : 'Ctrl+A takes them all',
      keys: touch() ? '' : ' The small letters are their keys; <em>F1</em> lists them all.',
      pan: TUTORIAL_PAN[touch() ? 'touch' : II.map3d && II.map3d.active() ? 'pc' : 'pc2d'],
      capital: c ? c.name : '',
      people: II.flavour.playerName(),
      town: took ? took.name : t ? t.name : '',   // (after the first battle: the town it took)
      owner: ownerName(t),
      whose: !t ? '' : ownerName(t) === t.name ? ', a free city' : ', the ' + ownerName(t) + '’s',
      missionTown: m ? m.name : '',
      via: via ? via.name : '',
      word: adv.word,
      advisor: adv.name,
      seers: II.flavour.t('seers'),
      rite: rite ? rite.textContent.trim() : '',
    }, omenWords(), extra || {});
    return String(s || '').replace(/\{(\w+)\}/g, (m, k) => (k in W ? W[k] : m));
  }

  // ── Targets: what a step's card points at, as the player goes ──────────────
  const union = els => {
    const rs = els.filter(vis).map(e => e.getBoundingClientRect());
    if (!rs.length) return null;
    const x = Math.min(...rs.map(r => r.left)), y = Math.min(...rs.map(r => r.top));
    return { x, y, w: Math.max(...rs.map(r => r.right)) - x, h: Math.max(...rs.map(r => r.bottom)) - y };
  };
  const tab = k => q('#cab-tabs [data-ctab="' + k + '"]');
  const onTab = k => { const b = tab(k); return !!(b && b.getAttribute('aria-selected') === 'true'); };
  // the city dock's rail (city-dock.js): the picked card's details and its button, on the tab row
  const railFor = kind => (vis(q('#cab-tabs .cd-rail [data-cverb^="' + kind + ':"]')) ? q('#cab-tabs .cd-rail__well') : null);
  function riteButton() { return [...document.querySelectorAll('.omen-btn-active, .omen-no-augury-accept')].find(vis) || null; }
  const pillOf = m => m && (m.querySelector('.bmo__pill') || m);
  const markBy = re => [...document.querySelectorAll('.bmo__mark')].find(e => vis(e) && re.test(e.textContent));
  const TARGETS = {
    capital: () => { const c = capital(); return c ? { region: c.id, w: 150, h: 104, dy: 10 } : null; },
    pages: () => union([...document.querySelectorAll('#cab-tabs .cab-tab')]),   // the tabs, not the rail beside them
    build: () => {
      if (!onTab('buildings')) return tab('buildings');
      const picked = railFor('new');   // a new building picked: what it gives and Build, on the rail
      if (picked) return picked;
      if (q('#cab-tray-cards [data-ccard^="new:"]')) return q('#cab-tray-cards');
      return q('#cab-tray-cards [data-ccard="slot"]') || q('#cab-tray-cards');
    },
    recruit: () => !onTab('recruit') ? tab('recruit') : railFor('rec') || q('#cab-tray-cards'),
    // Appoint, beside the city's name (city-dock.js); pressed, its choices on the rail
    appoint: () => { const g = q('#cab-tabs .cd-rail [data-ccmd="general"]'); return vis(g) ? g : q('#cd-card [data-ccmd="appoint"]'); },
    deploy: () => {
      if (II.dialog.isOpen('army-deploy-modal')) return q('#army-deploy-modal .ii-modal__card');
      return [q('#cab-cmds [data-cmd="deploy"]'), q('#cab-tabs .cd-rail [data-ccmd="deploy"]')].find(vis) || q('#cd-card [data-ccmd="appoint"]');
    },
    army: () => { const a = playerArmy(); return a ? { region: a.locationId, w: 380, h: 300, dy: -40 } : null; },
    strike: () => {
      const fight = q('.map-order [data-order="attack"]');
      if (vis(fight)) return q('.map-order');
      const t = battleTown();
      return t ? { region: t.id, w: 150, h: 104, dy: 10 } : null;
    },
    via: () => { const t = T(), v = t && t.via ? R(t.via) : null; return v ? { region: v.id, w: 150, h: 104, dy: 10 } : null; },
    omenBox: () => { let b = riteButton(); while (b && b.parentElement && b.getBoundingClientRect().width < 320) b = b.parentElement; return b; },
    genMark: () => pillOf(markBy(/^\s*General/)),
    frontMark: () => pillOf(markBy(/^\s*Front/)),
    foeMark: () => pillOf([...document.querySelectorAll('.bmo__mark--foe')].find(vis)),
    orders: () => union(['#bcmd-defensive', '#bcmd-aggressive', '#bcmd-standard', '#bcmd-wedge', '#bcmd-signature'].map(q).filter(Boolean)),
    // an Advanced battle's (battle-rts-ui.js): its unit cards, its charge button, its clock and Retreat
    rtsCards: () => q('.rts-hud .rts-cards'),   // (in the Army dock since the docks, d36f4688)
    rtsCharge: () => q('.rts-hud .rts-charge'),
    rtsTime: () => q('.rts-hud .rts-corner'),
    misTasks: () => union([...document.querySelectorAll('#missions-modal .mis-det .mis-task')]),
    misRewards: () => union([...document.querySelectorAll('#missions-modal .mis-det .mis-rew')]),
    misClaim: () => q('#missions-modal .mis-det [data-act="claim"]'),
  };
  // A target as tutorial-ui.js takes it: an element, a place on the map, a box (or a function giving one).
  function targetOf(t) {
    if (!t) return null;
    if (TARGETS[t]) return () => TARGETS[t]();
    return t;
  }
  const present = t => { const b = ui().boxOf(targetOf(t)); return !!(b && b.w > 0); };

  // ── The gates ──────────────────────────────────────────────────────────────
  const dockOnCapital = () => { const c = capital(); return !!(c && II.cityDock && II.cityDock.isOpen() && String(II.cityDock.openId()) === String(c.id)); };
  // An Advanced battle (Battle V3's view up, battle-rts-view.js): its run; before its charge it is in deployment.
  const rtsRun = () => (II.rtsView && II.rtsView.current ? II.rtsView.current() : null);
  // The field up and the charge not yet given: a Simple battle's charge button, an Advanced one's deployment.
  const chargeUp = () => { const b = q('#battle-charge-btn'), R0 = rtsRun(); return (vis(b) && !b.hidden) || !!(R0 && R0.S.phase === 'deploy'); };
  const onTheField = () => chargeUp() || !!(T() && T().charged);
  const resultUp = () => vis(q('#battle-result-overlay'));
  const GATES = {
    dockOnCapital,
    onTheField,
    got: (t, s) => s.cards ? t.sub >= s.cards.length : t.got === s.id,
    built: () => taskDone('build'),
    recruited: () => taskDone('recruit'),
    generalAppointed: () => { const c = capital(); return taskDone('general') || !!(c && getGeneralAtRegion(c.id)); },
    armyFormed: () => taskDone('general'),
    fought: t => { if (G.phase === 'battle' || resultUp()) { t.fought = true; return true; } return townHeld(); },
    moved: t => { const a = playerArmy(); return !!(a && t.loc0 != null && String(a.locationId) !== String(t.loc0)); },
    riteDone: (t, s) => !riteButton() && (t.seenRite || onTheField()),
    // (the verdict passes when the field is up; with no augury there is none to show)
    charged: t => t.seenCharge && !chargeUp(),
    fightTold: t => !!t.fightDone,
    // the result card read and closed: a fought battle's, or auto-resolve's over the map
    resultClosed: t => !resultUp() && (t.seenResult || G.phase !== 'battle'),
    missionsOpen: () => II.dialog.isOpen('missions-modal'),
    // a town taken: its dialog seen and answered (none comes after a battle lost)
    settled: t => G.phase === 'campaign' && !resultUp() && !II.dialog.isOpen('settlement-modal') && (t.seenSettle || !wonTown() || Date.now() - (t.enteredAt || 0) > 4000),
    claimedOrTold: (t, s) => { const m = missionState(); return !!(m && m.claimed) || t.sub >= s.cards.length; },
    // the turn over and its sequence done: the other powers moved, the new turn's pop-ups let out (endturn.js)
    turnEnded: t => G.turn > (t.turn0 || G.turn) && G.phase === 'campaign' && !window._eventsDeferred && !(II.aiReplay && II.aiReplay.active()),
  };

  // ── When the card keeps away ───────────────────────────────────────────────
  // Not before the game is in, during the other powers' replay, under an event card or a council
  // sitting, or under any dialog or panel but the step's own. Campaign steps not in battle; battle
  // steps only in it.
  function blocked(step) {
    if (II.frontDoor && II.frontDoor.stage && II.frontDoor.stage() !== 'game') return true;
    if (step.scene === 'battle') return G.phase !== 'battle' && !(step.id === 'result' && resultUp());   // (auto-resolve's card is over the map)
    if (G.phase !== 'campaign' || resultUp() || G.campaignOver || II.edition.over()) return true;   // (over: its end screen is up, endturn-screen.js)
    if (II.aiReplay && II.aiReplay.active && II.aiReplay.active()) return true;
    const scr = q('#eventscreen');
    if (scr && scr.style.display === 'flex' && step.id !== 'strike') return true;   // (the strike's own: the war's card)
    if (q('#pol-overlay')) return true;
    return [...document.querySelectorAll('.ii-modal.ii-modal--open')].some(m => m.id !== step.over);
  }

  // The card for a step now: its own (or its current card's), the "back" card when its need fails.
  function cardFor(t, step) {
    const camp = TUTORIAL_TOUR.filter(s => s.scene !== 'battle' && s.id !== 'hello' && (!s.far || t.far)), n = camp.indexOf(step);
    const count = step.scene === 'battle' ? { step: step.count ? [step.count, TUTORIAL_BATTLE_LENGTH] : null, stepWord: 'First battle', skipWord: 'Skip' }
      : { step: n >= 0 ? [n + 1, camp.length] : null, skipWord: 'Skip the tour' };
    if (step.need && !GATES[step.need](t, step)) {
      if (step.need === 'dockOnCapital') return { key: step.id + ':back', o: Object.assign({}, count, TUTORIAL_BACK_TO_CAPITAL) };
      return null;   // (the battle's: wait)
    }
    let c = step.cards ? step.cards[t.sub] : step, variant = '';
    if (!c) return null;
    let text = c.text, got = c.got, wait = c.wait;
    if (stepIs(step, 'omen') && riteButton() && riteButton().classList.contains('omen-no-augury-accept')) { text = step.textNone; variant = 'none'; }
    if (stepIs(step, 'verdict') && II.rtsView && II.rtsView.wanted && II.rtsView.wanted()) { text = step.textAdvanced; variant = 'advanced'; }
    let title = c.title, target = c.target, free = step.free;
    if (stepIs(step, 'strike')) {
      const scr = q('#eventscreen');
      if (scr && scr.style.display === 'flex') { title = step.war.title; text = step.war.text; wait = step.war.wait; target = '#eventbox'; free = true; variant = 'war'; }
      else if (battleTown() !== firstTown()) { text = step.textOther; variant = 'other'; }
    }
    if (stepIs(step, 'won')) {
      const m = missionState();
      if (!(m && m.ready)) { text = wonTown() ? step.textIncomplete : step.textLost; variant = wonTown() ? 'incomplete' : 'lost'; }
    }
    if (stepIs(step, 'endturn') && t.toldEnd) { text = step.textAgain; variant = 'again'; }
    // a building or a unit picked: its card tells what the rail shows, and the rail's button is the act
    if ((stepIs(step, 'build') && railFor('new')) || (stepIs(step, 'recruit') && railFor('rec'))) { text = step.textPicked; wait = step.waitPicked; variant = 'picked'; }

    if (stepIs(step, 'mission') && c.textLost) {
      const m = missionState();
      if (!(m && m.ready)) { text = c.textLost; got = true; wait = null; variant = 'lost'; target = 'misTasks'; }   // (no Claim to point at)
    }
    const o = Object.assign({}, count, {
      target: targetOf(target), place: c.place, pad: c.pad, clear: (c.clear || step.clear) === 'dock' ? '#campaign-army-dock' : null, small: c.small || step.small, isNew: step.isNew,
      title: words(title), text: words(text), got: got || null, wait: wait ? words(wait) : null,
    });
    if (free) { o.beside = o.target; o.target = null; }
    return { key: step.id + ':' + (t.sub || 0) + ':' + variant, o, needsTarget: !!target };
  }

  async function show(t, step, card) {
    _busy = true;
    try {
      // a town off the screen: the map glides to it first
      const raw = card.key.endsWith(':back') ? 'capital' : step.cards ? (step.cards[t.sub] || {}).target : step.target;
      const mt = TARGETS[raw] ? TARGETS[raw]() : null;
      if (mt && mt.region != null && step.scene !== 'battle') {
        const b = ui().boxOf(mt);
        if (!b || b.x < 0 || b.y < 0 || b.x + b.w > innerWidth || b.y + b.h > innerHeight) await ui().glideTo(R(mt.region));
      }
      card.o.onGot = () => { if (step.cards) t.sub = (t.sub || 0) + 1; else t.got = step.id; };
      card.o.onSkip = step.scene === 'battle' ? skipBattle : skip;
      await ui().show(card.o);
      _shown = card.key;
    } finally { _busy = false; }
  }

  // The step is done: "✓ Done" on its card when it is up, then the next (gliding from this card).
  async function advance(t, withCard) {
    _busy = true;
    try {
      if (withCard) await ui().done();
      goTo(t, t.step + 1);
      if (t.tour !== 'on') { _shown = null; await ui().hide(true); if (t.mode) release(); }
    } finally { _busy = false; }
    tick();   // the next step's card at once, not at the next check
  }
  function goTo(t, i) {
    t.step = i; t.sub = 0;
    delete t.got;
    if (t.step >= TUTORIAL_TOUR.length) t.tour = 'done';
  }
  // Entering a step: its turn, for End Turn.
  function enter(t, step) {
    if (t.entered === step.id) return;
    t.entered = step.id; t.sub = 0; t.turn0 = G.turn; t.enteredAt = Date.now();
    if (step.id === 'march') { const v = viaTown(); t.far = !!v; t.via = v ? v.id : null; const a = playerArmy(); t.loc0 = a ? a.locationId : null; }
    if (step.id === 'marchTurn') t.toldEnd = true;
    if (step.id === 'taken') markSeen('taken');   // (the tour tells it: its first-time card would say it again)
  }

  function tick() {
    if (_busy || (II.endturn.working && II.endturn.working())) return;   // (a turn half played)
    const t = T();
    const running = !!(t && t.on && t.tour === 'on' && t.step < TUTORIAL_TOUR.length && ui());
    if (!running) {
      if (_shown) { _shown = null; ui().hide(true); }
      if (_held) hold(false);
      if (!(t && t.tour === 'on')) firstTimeTick();
      return;
    }
    const step = TUTORIAL_TOUR[t.step];
    enter(t, step);
    if (step.far && !t.far) { goTo(t, t.step + 1); return; }   // (one march away: no march to make)
    if (t.mode) {
      // the turn's pop-ups wait, but for the end of a turn (the game's own sequence runs it)
      if (step.id !== 'endturn' && step.id !== 'marchTurn' && G.phase === 'campaign' && !(II.aiReplay && II.aiReplay.active()) && typeof setEventsDeferred === 'function') { setEventsDeferred(true); _holding = true; }
      document.body.classList.toggle('tut-lock-build', step.id === 'build');
      // the first army takes every man the town can spare (the dialog's own sliders, set once as it opens)
      const dep = II.dialog.isOpen('army-deploy-modal');
      if (step.id === 'army' && dep && !_deployFilled) { _deployFilled = true; fillDeploy(); }
      if (!dep) _deployFilled = false;
    }
    // The first battle, whenever it comes: the player may strike before the tour asks (at "Orders on the map", on the
    // march). Its cards then, from the strike on; the player's towns as it began say what it took.
    const fighting = G.phase === 'battle' || resultUp();
    if (t.step <= idx('strike')) {
      if (!fighting) _ownedLast = G.regions.filter(r => r && !r.isSea && II.utils.isPlayerKey(r.owner)).map(r => String(r.id));
      else if (!t.ownedBefore) {
        t.ownedBefore = _ownedLast || [];
        if (t.step < idx('strike')) { if (_shown) { _shown = null; ui().hide(); } goTo(t, idx('strike')); return; }
      }
    }
    if (t.step > idx('strike') && resultUp()) { t.seenResult = true; t.fightDone = true; }
    // the battle's steps when there is no battle (auto-resolved, or over): its result card, then what follows
    if (step.scene === 'battle' && G.phase !== 'battle' && t.step > idx('strike') && step.id !== 'result') {
      if (_held) hold(false);
      goTo(t, idx('result'));
      return;
    }
    if (step.id === 'taken') {
      if (II.dialog.isOpen('settlement-modal')) t.seenSettle = true;
      if (resultUp() || G.phase === 'battle') t.enteredAt = Date.now();   // (its dialog comes when the result card is closed)
    }
    if (step.scene === 'battle') {
      if (step.id === 'omen' && riteButton()) t.seenRite = true;
      // which battle it is, once its field is up: Advanced (Battle V3's view), else Simple (its charge button — when
      // Advanced is the campaign's, only once that view has had its time to come)
      if (!t.kind && G.phase === 'battle') {
        if (rtsRun()) t.kind = 'advanced';
        else if (vis(q('#battle-charge-btn'))) {
          _fieldSince = _fieldSince || Date.now();
          if (!(II.rtsView && II.rtsView.wanted && II.rtsView.wanted()) || Date.now() - _fieldSince > 2500) t.kind = 'simple';
        }
      }
      if (chargeUp()) t.seenCharge = true;
      else if (t.seenCharge) t.charged = true;
      // the charge already given: the cards for before it are passed; the result up: the fight's too
      if ((t.charged && step.count && !step.after) || (t.seenResult && step.after)) { goTo(t, t.step + 1); return; }
      // a step of the other battle's is passed over; of a battle not yet known, it waits
      if (step.mode) {
        if (!t.kind) { if (_shown) { _shown = null; ui().hide(); } return; }
        if (step.mode !== t.kind) { goTo(t, t.step + 1); return; }
      }
    }
    const gate = GATES[step.gate];
    if (gate && gate(t, step)) { advance(t, !!_shown && ui().showing()); return; }
    if (blocked(step)) {
      if (_shown) { _shown = null; ui().hide(); }
      return;
    }
    if (step.kind === 'fight') { runFight(t); return; }
    if (step.kind === 'fightAdvanced') { runFightAdvanced(t); return; }
    const card = cardFor(t, step);
    if (!card || (card.needsTarget && !card.o.beside && !present(card.o.target)) || (card.o.beside && !present(card.o.beside))) {
      if (_shown) { _shown = null; ui().hide(); }   // its target not up yet: wait for it
      return;
    }
    if (_shown !== card.key || !ui().showing()) show(t, step, card);
  }

  function fillDeploy() {
    ['deploy-light', 'deploy-inf', 'deploy-cav', 'deploy-arc'].forEach(id => { const el = q('#' + id); if (el) el.value = el.max; });
    if (typeof updateDeployUI === 'function') updateDeployUI();
  }

  // ── The fight: the battle held while the advisor speaks, its marks kept in view ──
  function hold(on) {
    const R0 = rtsRun();
    if (R0) {   // (an Advanced battle: its own clock; orders given meanwhile wait for it)
      if (on && !R0.paused) { R0.paused = true; _held = true; }
      if (!on && _held) { R0.paused = false; _held = false; }
      return;
    }
    const pb = q('#bcmd-pause'), area = q('#battlearea');
    const paused = !!(pb && pb.classList.contains('is-on'));
    if (on && !paused && pb) { pb.click(); _held = true; }
    if (!on && _held) { if (paused && pb) pb.click(); _held = false; }
    if (area) area.classList.toggle('is-coached', !!on);
  }
  // A card up until its button is pressed or `until` holds; false if the tour was left meanwhile.
  function ask(o, until) {
    return new Promise(res => {
      let done = false;
      const finish = v => { if (!done) { done = true; clearInterval(iv); res(v); } };
      o.onGot = () => finish(true);
      o.onSkip = () => { skipBattle(); finish(false); };
      const iv = setInterval(() => {
        const t = T();
        if (!t || t.tour !== 'on' || G.phase !== 'battle') finish(false);
        else if (until && until()) finish(true);
      }, 150);
      ui().show(o);
    });
  }
  async function waitFor(fn, ms) { for (let s = 0; s < ms; s += 150) { const v = fn(); if (v) return v; await sleep(150); } return null; }
  const lasting = (e, t0) => !/Overlap/.test(e.textContent) || Date.now() - t0 > 12000;   // (an Overlap comes and goes)
  const upMark = (sel, re, t0) => [...document.querySelectorAll(sel)].find(e => vis(e) && (!re || re.test(e.textContent)) && (!t0 || lasting(e, t0)));
  async function runFight(t) {
    if (_busy) return;
    _busy = true;
    try {
      if (_shown) { _shown = null; await ui().hide(true); }
      const live = () => T() && T().tour === 'on' && G.phase === 'battle' && !vis(q('#battle-result-overlay'));
      const head = { step: [6, TUTORIAL_BATTLE_LENGTH], stepWord: 'First battle', skipWord: 'Skip' };
      const t0 = Date.now();
      const mark = await waitFor(() => upMark('.bmo__mark--threat, .bmo__mark--chance', null, t0), 30000);
      if (!live()) return;
      if (mark) {
        hold(true);
        const word = Object.keys(TUTORIAL_MOMENTS).find(k => mark.textContent.indexOf(k) >= 0) || 'Lapped';
        const intro = TUTORIAL_FIGHT.intro[mark.classList.contains('bmo__mark--threat') ? 'threat' : 'chance'];
        let lapped = word === 'Lapped' ? mark : null;
        if (!lapped) {
          if (!await ask(Object.assign({}, head, { target: pillOf(mark), place: 'above', title: word, text: intro + TUTORIAL_MOMENTS[word], got: 'Next' }))) return;
          lapped = upMark('.bmo__mark--threat', /Lapped/);
          if (!lapped) {   // it comes a little into the clash: the battle runs on until it does
            await ui().hide(true); hold(false);
            lapped = await waitFor(() => upMark('.bmo__mark--threat', /Lapped/), 15000);
            if (!live()) return;
            if (lapped) hold(true);
          }
        }
        if (lapped) {
          const gap = upMark('.bmo__mark--threat', /\bGap\b/);
          if (!await ask(Object.assign({}, head, { target: () => union([pillOf(lapped), gap && pillOf(gap)].filter(Boolean)), place: 'above',
            title: gap ? 'Lapped and Gap' : 'Lapped', text: (word === 'Lapped' ? intro : 'Red is for danger. ') + TUTORIAL_MOMENTS.Lapped + ' ' + TUTORIAL_GAP_IN_LAPPED, got: 'Show me' }))) return;
        } else if (!await ask(Object.assign({}, head, { target: pillOf(mark), place: 'above', title: word, text: intro + TUTORIAL_MOMENTS[word], got: 'Show me' }))) return;
        // its answers: the mark opened, the player's word awaited
        const open = lapped || mark;
        if (vis(open)) open.click();
        const ansUp = () => { const e = q('.bmo__ans'); return vis(e) && !e.hidden && e.querySelector('button') ? e : null; };
        let ans = await waitFor(ansUp, 1200);
        if (!ans) { hold(false); ans = await waitFor(ansUp, 2500); }   // (the mark's own slow time, then)
        if (ans) {
          const first = ans.querySelector('button');
          if (!await ask(Object.assign({}, head, { target: ans, place: 'above', title: TUTORIAL_FIGHT.answers.title, text: TUTORIAL_FIGHT.answers.text,
            wait: first.textContent.trim().replace(/ · \d+$/, '') }), () => !ansUp())) return;
          await ui().done('Ordered');
        }
      }
      if (!live()) return;
      hold(true);
      await ask(Object.assign({}, head, { target: () => union(['#bcmd-pause', '#bcmd-speed', '#bcmd-retreat'].map(q).filter(Boolean)), place: 'below',
        title: TUTORIAL_FIGHT.controls.title, text: TUTORIAL_FIGHT.controls.text, got: true }));
      const tt = T();
      if (tt) tt.fightDone = true;
      await ui().hide(true);
      _shown = null;
    } finally {
      hold(false);
      _busy = false;
    }
  }

  // An Advanced battle's fight (battle-v3-campaign-link.md §13), the battle held from the charge. First the order
  // every such battle needs, in two cards with the whole field left lit — no ring and no dim (the user, 2026-11-29: the
  // darkened screen hid the field the player must act on), the card set aside at the left —: a unit chosen (on the
  // field or by its card), then sent at an enemy (an attack in the battle's order log). The battle then runs a moment,
  // so the order is seen to be taken, and is held again for what the dock shows: the orders row, the general's Rally,
  // the clock.
  async function runFightAdvanced(t) {
    if (_busy) return;
    _busy = true;
    try {
      if (_shown) { _shown = null; await ui().hide(true); }
      const R0 = rtsRun(), F = TUTORIAL_FIGHT_ADVANCED;
      const live = () => T() && T().tour === 'on' && G.phase === 'battle' && !resultUp() && rtsRun() === R0;
      if (!R0 || !live()) return;
      const head = n => ({ step: [n, TUTORIAL_BATTLE_LENGTH], stepWord: 'First battle', skipWord: 'Skip' });
      const aside = () => ({ x: 0, y: Math.round(innerHeight * 0.14), w: 1, h: 1 });   // (a card's place with no target: the left edge, under the armies' bar)
      const card = (n, c, o) => Object.assign(head(n), { title: c.title, text: words(c.text) }, o);
      const sent = () => R0.S.log.some(e => e.side === R0.side && e.ord && e.ord.type === 'attack');
      const chosen = () => R0.h && R0.h.chosen && R0.h.chosen().length > 0;
      hold(true);
      if (!sent()) {
        if (!chosen()) {
          if (!await ask(card(5, F.choose, { beside: aside, wait: F.choose.wait }), () => chosen() || sent())) return;
          await ui().done('Chosen');
        }
        if (!sent()) {
          if (!await ask(card(5, F.send, { beside: aside, wait: F.send.wait }), sent)) return;
          await ui().done('Ordered');
        }
        // (they set off: the battle's own clock a moment, then held again)
        await ui().hide(true);
        hold(false);
        await sleep(2500);
        if (!live()) return;
        hold(true);
      }
      // the orders row: its buttons for the chosen (none chosen, or too few to ring: the card aside, its words the same)
      const rowBox = () => { const b = [...document.querySelectorAll('.rts-hud .rts-orders .rts-ob:not(.rts-ob--gen)')].filter(vis); return b.length >= 3 ? union(b) : null; };
      if (!await ask(card(6, F.row, rowBox() ? { target: rowBox, place: 'above', got: 'Next' } : { beside: aside, got: 'Next' }))) return;
      const rally = [...document.querySelectorAll('.rts-hud .rts-ob--gen')].find(vis);
      if (rally && !await ask(card(6, F.general, { target: rally, place: 'above', got: 'Next' }))) return;
      if (!live()) return;
      await ask(card(6, F.rest, { target: targetOf('rtsTime'), place: 'below', got: true }));
      const tt = T();
      if (tt) tt.fightDone = true;
      await ui().hide(true);
      _shown = null;
    } finally {
      hold(false);
      _busy = false;
    }
  }

  // ── First-time cards (§6): one each, the first time the player meets the thing, in any campaign but while
  // the tour runs; once ever on this device. Settings › Game › Tutorial turns them off (and ends a tour). ──
  const OFF_KEY = 'ii_tutorial_off', SEEN_KEY = 'ii_tutorial_seen';
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  let _off = null;                                 // (asked four times a second: read from the storage once, and when another tab writes it)
  const isEnabled = () => { if (_off === null) _off = store.get(OFF_KEY) === '1'; return !_off; };
  window.addEventListener('storage', () => { _off = null; });
  // the cards seen; the one up, its words (fixed as it came), its time on screen and the tick last counted, hidden
  // while the campaign is off the screen; the one about to come, since when; none before this time
  let _seen = null, _ft = null, _ftWords = null, _ftUp = 0, _ftLast = 0, _ftHidden = false, _ftNext = null, _ftAfter = 0;
  const FT_SETTLE_MS = 400, FT_MIN_MS = 8000, FT_GAP_MS = 1000;
  const seen = () => _seen || (_seen = (() => { try { return new Set(JSON.parse(store.get(SEEN_KEY) || '[]')); } catch (e) { return new Set(); } })());
  function markSeen(id) { seen().add(id); store.set(SEEN_KEY, JSON.stringify([...seen()])); }

  const chip = (id, prefix) => q('#alert-rail [data-alert' + (prefix ? '^' : '') + '="' + id + '"]');
  const evKind = k => { const s = q('#eventscreen'), b = q('#eventbox'); return !!(s && s.style.display === 'flex' && b && b.dataset.kind === k); };
  const playerSiege = () => Object.keys(G.sieges || {}).find(id => { const s = G.sieges[id], a = s && G.armies && G.armies[s.armyId]; return !!(a && II.utils.isPlayerKey(a.faction)); });
  const hasSubject = () => Object.values((G.diplomacy && G.diplomacy.subjects) || {}).some(s => s && II.utils.isPlayerKey(s.liege));
  // when: it has come; at: what the card points at, or (beside) the dialog it sits beside; words: its {tokens}.
  const FIRST = {
    event:     { when: () => evKind('event'), at: () => q('#eventbox'), beside: true },
    sitting:   { when: () => !!q('#pol-overlay:not([data-kind="panel"])'), at: () => q('#pol-card'), beside: true },
    taken:     { when: () => II.dialog.isOpen('settlement-modal'), at: () => q('#settlement-modal .occ-card'), beside: true },
    diplomacy: { when: () => evKind('dip_notice') || !!chip('proposals'), at: () => evKind('dip_notice') ? q('#eventbox') : chip('proposals'), beside: () => evKind('dip_notice') },
    siege:     { when: () => !!playerSiege(), at: () => { const id = playerSiege(); return id ? { region: id, w: 150, h: 104, dy: 10 } : null; },
                 words: () => { const r = R(playerSiege()); return { siegeTown: r ? r.name : '' }; } },
    skill:     { when: () => !!chip('skill'), at: () => chip('skill') },
    fleet:     { when: () => !!chip('ships'), at: () => chip('ships') },
    unrest:    { when: () => (G.unrest || 0) > 30, at: () => q('#tstat-unrest') },
    crisis:    { when: () => !!chip('crisis:', true), at: () => chip('crisis:', true) },
    client:    { when: hasSubject, at: () => q('#btn-diplomacy') },
  };
  const besideOf = def => typeof def.beside === 'function' ? def.beside() : !!def.beside;
  // The campaign off the screen (a battle, its result, the replay, a cutscene, the main menu): a card waits, hidden.
  const offScreen = () => (II.frontDoor && II.frontDoor.stage && II.frontDoor.stage() !== 'game') || G.phase !== 'campaign' || resultUp() || !!G.campaignOver || II.edition.over()
    || !!(II.aiReplay && II.aiReplay.active && II.aiReplay.active()) || !!(II.cutscene && II.cutscene.isPlaying && II.cutscene.isPlaying())
    || !!(II.mainMenu && II.mainMenu.isOpen && II.mainMenu.isOpen());
  // The general's page, which fills the middle of the window: a card waits, hidden, while it is open.
  const pageOpen = () => II.dialog.isOpen('general-profile');
  // The player free to read it: the campaign on screen with nothing over it (a card beside a dialog: only that dialog).
  function freeFor(def) {
    if (offScreen()) return false;
    if (besideOf(def)) return true;
    const scr = q('#eventscreen');
    if ((scr && scr.style.display === 'flex') || q('#pol-overlay')) return false;
    return !document.querySelector('.ii-modal.ii-modal--open');
  }
  const due = but => Object.keys(FIRST).find(k => k !== but && !seen().has(k) && TUTORIAL_FIRST_TIME[k] && FIRST[k].when() && freeFor(FIRST[k]) && present(FIRST[k].at));
  function firstTimeTick() {
    if (!isEnabled() || typeof G === 'undefined' || !G || !G.regions || !ui()) return;
    const now = Date.now();
    if (_ft) {
      // Up, it stays whatever is clicked meanwhile: until Got it, or until it has been on screen long enough and its
      // moment has passed (its dialog closed, its chip gone). The campaign off the screen, or the general's page over
      // it: hidden, then back. (The skill's card has done its work once a general with one to choose is open.)
      if (_ft === 'skill' && pageOpen() && q('#general-profile .gen-under--pick')) { closeFirst(true); return; }
      if (offScreen() || pageOpen()) { if (!_ftHidden) { _ftHidden = true; _ftLast = 0; ui().hide(); } return; }
      if (_ftHidden) { _ftHidden = false; showFirst(); return; }
      if (_ftLast) _ftUp += now - _ftLast;
      _ftLast = now;
      const def = FIRST[_ft], next = due(_ft);
      // a dialog's card comes at once over one at a chip or a figure (a dialog is soon gone; the chip's card comes back)
      if (next && besideOf(FIRST[next]) && !besideOf(def)) { closeFirst(false, true); openFirst(next); return; }
      if (_ftUp >= FT_MIN_MS && !def.when()) closeFirst(false);
      return;
    }
    if (now < _ftAfter) return;
    const id = due();
    if (!id) { _ftNext = null; return; }
    // a dialog's card at once; any other once its moment has held a little (not on a screen still changing)
    if (!besideOf(FIRST[id])) {
      if (!_ftNext || _ftNext.id !== id) { _ftNext = { id, since: now }; return; }
      if (now - _ftNext.since < FT_SETTLE_MS) return;
    }
    _ftNext = null;
    openFirst(id);
  }
  function openFirst(id) {
    const def = FIRST[id], c = TUTORIAL_FIRST_TIME[id], extra = def.words ? def.words() : null;
    _ft = id; _ftUp = 0; _ftLast = 0; _ftHidden = false;
    _ftWords = { title: words(c.title, extra), text: words(c.text, extra) };
    return showFirst();
  }
  // Where it goes now: beside its dialog, pointing at its thing, or (gone meanwhile) under the top bars.
  async function showFirst() {
    const id = _ft, def = FIRST[id], c = TUTORIAL_FIRST_TIME[id], beside = besideOf(def), there = present(def.at);
    _busy = true;
    try {
      await ui().show({ target: !beside && there ? def.at : null, beside: beside && there ? def.at : null, light: true, place: 'below', small: true, isNew: true,
        title: _ftWords.title, text: _ftWords.text, got: true, more: c.topic ? TUTORIAL_MORE : null,
        onGot: () => closeFirst(true), onMore: () => { closeFirst(true); openTopic(c.topic); } });
    } finally { _busy = false; }
  }
  // Away. Seen once read: Got it, How to Play, or long enough on screen (one cut short, by the switch or by a dialog's
  // card, comes again). swap: another card takes its place, the card itself stays up.
  function closeFirst(read, swap) {
    if (!_ft) return;
    if (read || _ftUp >= FT_MIN_MS) markSeen(_ft);
    _ft = null; _ftHidden = false; _ftAfter = Date.now() + FT_GAP_MS;
    if (!swap) ui().hide(true);
  }
  // How to Play at a topic, by its title ('council': the people's own council's, which sits before the last).
  function openTopic(topic) {
    if (!II.mainMenu || !II.help || !II.help.topics) return;
    const list = II.help.topics({ neutral: false });
    const i = topic === 'council' ? list.length - 2 : list.findIndex(x => x.title === topic);
    II.mainMenu.open('howto', Math.max(0, i));
  }
  /** Settings › Game › Tutorial. Off: no first-time cards, and a tour that runs ends. On again: the cards from the start. */
  function setEnabled(on) {
    if (!!on === isEnabled()) return;
    _off = !on; store.set(OFF_KEY, on ? '0' : '1');
    if (on) { _seen = new Set(); store.set(SEEN_KEY, '[]'); return; }
    const t = T();
    if (t && t.tour === 'on') skip();
    closeFirst();
  }

  // ── The way in, and the ways out ───────────────────────────────────────────
  /** Tutorial mode, from the main menu: the campaign just begun, the tour from its first card. */
  function startMode() {
    G.tutorial = { on: true, mode: true, tour: 'on', step: 0, sub: 0 };
    if (!isEnabled()) setEnabled(true);   // the Tutorial chosen: the first-time cards after it too
    // the first battle is a field battle: its town without walls (Parthia's Kabalaka, the user's call 2026-11-15)
    const bt = battleTown();
    if (bt && (bt.fort || 0) > 0) actions.setWalls(bt.id, 0);
    if (bt && TUTORIAL_GARRISONS[bt.id]) actions.setGarrison(bt.id, TUTORIAL_GARRISONS[bt.id]);
    if (typeof setEventsDeferred === 'function') { setEventsDeferred(true); _holding = true; }
  }
  // The tour over (done or skipped): what waited comes in, the campaign goes on as any other.
  function release() {
    letGo();
    if (typeof setEventsDeferred === 'function') setEventsDeferred(false);
    if (typeof drainDeferredEvents === 'function') drainDeferredEvents();
    if (typeof refresh === 'function') refresh();
  }
  /** The tour left without its end (a load, a new campaign): its holds go — the build lock, and the pop-ups if the tour
   *  held them (not another's hold: the front door's, while it falls). A loaded tour takes them up again at its next tick. */
  function letGo() {
    document.body.classList.remove('tut-lock-build');
    if (_holding && typeof setEventsDeferred === 'function') setEventsDeferred(false);
    _holding = false;
  }
  /** While Tutorial mode's tour runs: its first battle always reads the signs (omens.js), and no power or tribe
   *  marches on a town of the player's (ai.js). */
  const touring = () => { const t = T(); return !!(t && t.mode && t.tour === 'on'); };
  /** …and the battle town's owner sits out its turns (ai.js), so the town is the one the tour showed: in its turn
   *  Trapezus raised a host and the tour's army went from winning every time to winning 1 in 100. */
  const sitsOut = owner => touring() && !!owner && (battleTown() || {}).owner === owner;
  /** …and its first general costs nothing (generals.js), whatever the recruits before him spent (the user's call). */
  const freeGeneral = () => touring() && T().step <= idx('general');
  /** A new campaign's welcome (not Tutorial mode): nothing of a last campaign's tour on screen. */
  function reset() {
    if (typeof G !== 'undefined' && G) delete G.tutorial;
    _shown = null; _ft = null; _ftHidden = false;
    if (ui()) ui().hide();
    letGo();
  }
  function skip() {
    const t = T();
    if (t) t.tour = 'skipped';
    _shown = null;
    ui().hide(true);
    if (t && t.mode) release();
  }
  // The battle's Skip: its cards go, the tour goes on after the battle (the town taken, its dialog).
  function skipBattle() {
    const t = T();
    if (t) goTo(t, idx('taken'));
    if (_held) hold(false);
    _shown = null;
    ui().hide(true);
  }

  document.addEventListener('DOMContentLoaded', function () {
    setInterval(tick, TICK_MS);
  });

  II.tutorial = Object.assign(II.tutorial || {}, { startMode, touring, wantsRite: touring, holdsAi: touring, sitsOut, freeGeneral, reset, letGo, skip, state: T, isEnabled, setEnabled });
})();
