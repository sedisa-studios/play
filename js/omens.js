// ── Auguries & Omens ──────────────────────────────────────────────────────────
// Pre-battle wheel UI + helpers. Data: OMENS in data.js §12.
// Design: docs/features/Implemented/auguries-omens.md

/** Clockwise slice order — must match assets/Omen Icons.html wheel builder */
const OMEN_WHEEL_ORDER = [
  'eagles_east', 'clear_liver', 'morning_thunder', 'sacred_fire_steady', 'swift_omen',
  'snake_at_altar', 'dark_liver', 'raven_west', 'dropped_eagle', 'cold_altar',
  'lightning_clear', 'divided_omen',
];

// naval-combat: the sea wheel (domain:'sea') — 12 slices, same 30°/slice geometry.
const NAVAL_OMEN_WHEEL_ORDER = [
  'sea_following_wind', 'sea_calm_seas', 'sea_dolphins', 'sea_neptune', 'sea_halcyon',
  'sea_albatross', 'sea_red_sky', 'sea_gulls', 'sea_fouled_rigging', 'sea_cross_swell',
  'sea_st_elmo', 'sea_sea_fog',
];

/** Omen table + wheel order for a domain ('sea' → naval, else land), in the player's words. */
function omenTableFor(domain) {
  if (domain === 'sea') return { OM: II.flavour.omens(NAVAL_OMENS), ORDER: NAVAL_OMEN_WHEEL_ORDER };
  return { OM: II.flavour.omens(OMENS), ORDER: OMEN_WHEEL_ORDER };
}

/** A sign for a battle. One an event promised (G.omenNext, events-catalogue.js) is a good one, and spent. */
function rollOmen(domain) {
  const tbl = omenTableFor(domain);
  const OM = tbl.OM;
  if (!OM) return null;
  const promised = typeof G !== 'undefined' && G && G.omenNext === 'good';
  if (promised) delete G.omenNext;
  const ids = promised ? tbl.ORDER.filter(id => OM[id] && OM[id].severity === 'good') : tbl.ORDER;
  let total = 0;
  const weights = ids.map(function (id) {
    return (OM[id] && OM[id].weight) || 1;
  });
  for (let i = 0; i < weights.length; i++) total += weights[i];
  let r = Math.random() * total;
  for (let j = 0; j < ids.length; j++) {
    r -= weights[j];
    if (r <= 0) return OM[ids[j]];
  }
  return OM[ids[ids.length - 1]];
}

function applyOmenToBattleCtx(omen, ctx) {
  if (!omen || !ctx) return;
  ctx.starting = Object.assign({}, omen.starting || {});
  ctx.mods = Object.assign({}, omen.mods || {});
  ctx.oneShot = Object.assign({}, omen.oneShot || {});
}

/**
 * The omen as the battle it is rolled for feels it. stage: { advanced: Battle V3 fights it, general: a general of yours is in
 * it }. An Advanced battle takes the entry's `advanced` parts; with no general there to call a Rally, the free one becomes one
 * more unit that holds instead of breaking. (Asked again of its own answer it gives the same.)
 */
function omenForBattle(omen, stage) {
  if (!omen || !stage || !stage.advanced) return omen;
  const o = Object.assign({}, omen, omen.advanced || {}), one = o.oneShot || {};
  if (one.rallyFirstClick && !stage.general) o.oneShot = Object.assign({}, one, { rallyFirstClick: false, holdFirst: (one.holdFirst || 0) + 1 });
  return o;
}

/** Plain-language mechanical summary for the result card */
/**
 * An omen's effects one by one, in plain words: [{ who ('you' | 'enemy'), icon (sword,
 * shield, standard, hourglass, arrow), good (helps you), pre, num, post }] — the line is
 * pre + num + post, num the figure to set off ('' when there is none). opts.storm: before a storm
 * (siege-battle.js), what it does there — no formations to change.
 */
function omenEffects(omen, opts) {
  if (!omen) return [];
  const out = [];
  const s = omen.starting || {}, m = omen.mods || {}, o = omen.oneShot || {};
  const sign = v => (v > 0 ? '+' : '−') + Math.abs(v);
  const pct = v => sign(Math.round((v - 1) * 100)) + '%';
  const perSec = v => '−' + String(+(v * (window.BATTLE_SIM_HZ || 50)).toFixed(1));
  const add = (who, icon, good, pre, num, post) => out.push({ who, icon, good, pre, num: num || '', post: post || '' });
  if (s.attackerMorale) add('you', 'standard', s.attackerMorale > 0, 'Your morale ', sign(s.attackerMorale), ' at the start');
  if (s.defenderMorale) add('enemy', 'standard', s.defenderMorale < 0, 'Enemy morale ', sign(s.defenderMorale), ' at the start');
  if (m.dealMult && m.dealMult !== 1) add('you', 'sword', m.dealMult > 1, 'You deal ', pct(m.dealMult), ' damage');
  if (m.takeMult && m.takeMult !== 1) add('you', 'shield', m.takeMult < 1, 'You take ', pct(m.takeMult), ' damage');
  if (m.arrowDealMult && m.arrowDealMult !== 1) add('you', 'arrow', m.arrowDealMult > 1, 'Your arrows deal ', pct(m.arrowDealMult), ' damage');
  if (m.attackerDrain) add('you', 'hourglass', false, 'Your morale ', perSec(m.attackerDrain), ' a second in the fight');
  if (m.defenderDrain) add('enemy', 'hourglass', true, 'Enemy morale ', perSec(m.defenderDrain), ' a second in the fight');
  if (m.attackerNerve) add('you', 'standard', m.attackerNerve > 0, 'Your units start with ', sign(m.attackerNerve), ' nerve');
  if (m.defenderNerve) add('enemy', 'standard', m.defenderNerve < 0, 'Enemy units start with ', sign(m.defenderNerve), ' nerve');
  if (m.chargeMult && m.chargeMult !== 1) add('you', 'sword', m.chargeMult > 1, 'Your cavalry charges deal ', pct(m.chargeMult), ' damage');
  if (o.holdFirst) add('you', 'shield', true, o.holdFirst > 1 ? 'Your first ' + o.holdFirst + ' units to break hold instead' : 'Your first unit to break holds instead');
  if (o.extraVolley && omen.seaState) add('you', 'arrow', true, 'Your missile ships’ first ' + NAVAL_SIM.omenVolleys.n + ' volleys deal ', pct(NAVAL_SIM.omenVolleys.k), ' damage');
  else if (o.extraVolley) add('you', 'arrow', true, opts && opts.storm ? 'An extra volley of arrows as the storm begins' : 'An extra volley of arrows, when you order it');
  if (o.freeReform && !(opts && opts.storm)) add('you', 'standard', true, 'Your first change of formation is free');
  if (o.rallyFirstClick) add('you', 'standard', true, 'One free Rally from the gods');
  return out;
}

function omenMechanicalSummary(omen, opts) {
  return omenEffects(omen, opts).map(function (e) { return e.pre + e.num + e.post; }).join(' · ');
}

function renderBattleOmenHud(omen) {
  const sec = document.getElementById('bhud-omen');
  const badge = document.getElementById('bhud-omen-badge');
  if (!sec || !badge || !omen) return;
  // No augury taken (battle.js's no_augury stub): nothing to show.
  if (!omen.label) { sec.hidden = true; return; }
  sec.hidden = false;
  const sev = omen.severity === 'good' ? 'good' : omen.severity === 'bad' ? 'bad' : 'weird';
  badge.className = 'hud-badge ' + sev;
  const span = document.createElement('span');
  span.className = 'omen-ico omen-ico--16 ' + (omen.iconClass || '');
  const lab = document.createElement('span');
  lab.className = 'hud-badge-label';
  lab.textContent = omen.label || '';
  badge.textContent = '';
  badge.appendChild(span);
  badge.appendChild(lab);
}

function clearBattleOmenHud() {
  const sec = document.getElementById('bhud-omen');
  const badge = document.getElementById('bhud-omen-badge');
  if (sec) sec.hidden = true;
  if (badge) badge.textContent = '';
  window._battleOmen = null;
  window._omenFreeReformAvailable = false;
}

/** Gilt outline of the landed slice idx (seams at idx·30 ± 15°), drawn into the spokes
 *  layer so it turns with the rotor and sits exactly on the seams. */
function _gildSlice(svg, idx) {
  if (!svg) return;
  const r = 49.2;
  const pt = function (deg) {
    const rad = (deg * Math.PI) / 180;
    return (50 + r * Math.sin(rad)).toFixed(2) + ' ' + (50 - r * Math.cos(rad)).toFixed(2);
  };
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('class', 'wheel-gilt');
  path.setAttribute('d', 'M50 50 L' + pt(idx * 30 - 15) + ' A' + r + ' ' + r + ' 0 0 1 ' + pt(idx * 30 + 15) + ' Z');
  svg.appendChild(path);
}

/** 12 radial seams for conic-gradient(from -15deg, dark 0 30, …): boundaries at −15° + k·30° from top, clockwise */
function appendWheelSpokesSvg(rotor) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'wheel-spokes');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('aria-hidden', 'true');
  const g = document.createElementNS(ns, 'g');
  for (let k = 0; k < 12; k++) {
    const deg = -15 + k * 30;
    const rad = (deg * Math.PI) / 180;
    const x2 = 50 + 50 * Math.sin(rad);
    const y2 = 50 - 50 * Math.cos(rad);
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', '50');
    line.setAttribute('y1', '50');
    line.setAttribute('x2', String(x2));
    line.setAttribute('y2', String(y2));
    g.appendChild(line);
  }
  svg.appendChild(g);
  rotor.appendChild(svg);
}

// ── The spin (battle-graphics-v2 Phase 3.5) ───────────────────────────────────
// A short wind-up, a long deceleration to just past the landing point, and a settle
// back onto it. The landing point is random inside the winning slice, clear of its
// seams, so the wheel never looks rigged to stop dead centre. Angles are the rotor's
// clockwise rotation in degrees; the pointer reads the slice at -angle.
const SPIN_WINDUP_MS = 180, SPIN_MAIN_MS = 3000, SPIN_SETTLE_MS = 450;
const SPIN_WINDUP_DEG = 6;
const SPIN_TOTAL_MS = SPIN_WINDUP_MS + SPIN_MAIN_MS + SPIN_SETTLE_MS;

/** Where the rotor comes to rest for slice winIdx, and how far it overshoots first. */
function _spinPlan(winIdx, rnd) {
  const turns = rnd() < 0.5 ? 4 : 5;
  const off = (rnd() * 2 - 1) * 12;          // slices span ±15° — stay 3° off the seams
  return { land: turns * 360 - (winIdx * 30 + off), over: 3 + rnd() * 3 };
}

/** Rotor angle t ms into the spin. */
function _spinAngle(p, t) {
  if (t <= 0) return 0;
  if (t < SPIN_WINDUP_MS) return -SPIN_WINDUP_DEG * (1 - Math.cos(Math.PI * t / SPIN_WINDUP_MS)) / 2;
  t -= SPIN_WINDUP_MS;
  const peak = p.land + p.over;
  if (t < SPIN_MAIN_MS) {
    const u = t / SPIN_MAIN_MS;
    return -SPIN_WINDUP_DEG + (peak + SPIN_WINDUP_DEG) * (1 - Math.pow(1 - u, 2.6));
  }
  t -= SPIN_MAIN_MS;
  if (t < SPIN_SETTLE_MS) return peak - p.over * (1 - Math.cos(Math.PI * t / SPIN_SETTLE_MS)) / 2;
  return p.land;
}

/** Which seam gap the pointer is in: changes each time a seam (−15° + k·30°) passes it. */
function _seamIndex(angle) {
  return Math.floor((angle - 15) / 30);
}

// battle-graphics-v2 O1: the root is aria-hidden in the markup; expose it to
// assistive tech while a modal is up and hide it again on close.
function _openOmenRoot(root, labelId) {
  root.removeAttribute('aria-hidden');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', labelId);
}
function _closeOmenRoot(root) {
  root.setAttribute('aria-hidden', 'true');
  root.removeAttribute('role');
  root.removeAttribute('aria-modal');
  root.removeAttribute('aria-labelledby');
}

/** Chance (0–1) that a battle consults the augurs; otherwise the commander presses on
 *  without (no omen modifiers). Optional override: window.OMEN_WHEEL_UI_CHANCE. */
function auguryWheelChance() {
  if (typeof G !== 'undefined' && G && G.omenNext) return 1;   // a promised sign is always consulted
  if (II.tutorial && II.tutorial.wantsRite && II.tutorial.wantsRite()) return 1;   // Tutorial mode's first battle (tutorial.js)
  const c = window.OMEN_WHEEL_UI_CHANCE;
  return (typeof c === 'number' && !Number.isNaN(c)) ? Math.max(0, Math.min(1, c)) : 0.5;
}

/**
 * Full-screen interstitial when the commander declines auguries — no omen modifiers.
 * Mirrors the wheel overlay (same root, dismiss + optional backdrop).
 * @param {{ name?: string }|null} gen — the player's general / admiral if any
 * @param {{ domain?: 'land'|'sea' }} [opts] — 'sea' words it for a fleet
 */
function showNoAuguryModal(gen, opts) {
  const sea = !!(opts && opts.domain === 'sea');
  if (opts && opts.stage && opts.stage.rite3d) return opts.stage.rite3d.take(null);   // (refused in the 3D camp: omen-3d.js)
  // In the army's camp the general waves the rite away himself (F6, omen-camp.js).
  const campRoot = document.getElementById('omen-wheel-root');
  if (opts && opts.stage && opts.stage.campScene && campRoot && window.II && II.omenCamp) {
    return II.omenCamp.refuse({ stage: opts.stage, root: campRoot, domain: sea ? 'sea' : 'land' });
  }
  return new Promise(function (resolve) {
    function bodyText() {
      const who = (gen && gen.name) ? gen.name : (sea ? 'The admiral' : 'The general');
      return sea
        ? who + ' is confident in the fleet and does not seek an omen — the sea\'s signs go unread.'
        : who + ' is confident in the line and does not seek an omen — the day\'s signs go unread.';
    }

    const root = document.getElementById('omen-wheel-root');
    if (!root) {
      resolve();
      return;
    }

    root.className = 'omen-wheel-overlay';
    root.innerHTML = '';

    const column = document.createElement('div');
    column.className = 'omen-wheel-modal-inner omen-no-augury-inner';

    const modalHead = document.createElement('header');
    modalHead.className = 'omen-wheel-modal-head';
    modalHead.setAttribute('role', 'presentation');
    const eyebrow = document.createElement('p');
    eyebrow.className = 'omen-wheel-eyebrow';
    eyebrow.textContent = 'Before the clash';
    const mainTitle = document.createElement('h2');
    mainTitle.className = 'omen-wheel-title';
    mainTitle.id = 'omen-modal-title';
    mainTitle.textContent = 'No ' + II.flavour.t('augury');
    const subTitle = document.createElement('p');
    subTitle.className = 'omen-wheel-subtitle';
    subTitle.textContent = sea
      ? II.flavour.tCap('seaSeer') + ' is not summoned — the fleet relies on oar and ram alone.'
      : II.flavour.tCap('seer') + ' is not summoned — the ' + II.flavour.t('army').toLowerCase() + ' relies on steel and order alone.';
    modalHead.appendChild(eyebrow);
    modalHead.appendChild(mainTitle);
    modalHead.appendChild(subTitle);

    const card = document.createElement('div');
    card.className = 'omen-no-augury-card';

    const lead = document.createElement('p');
    lead.className = 'omen-no-augury-lead';
    lead.textContent = bodyText();

    const note = document.createElement('p');
    note.className = 'omen-no-augury-note';
    note.textContent = 'This battle receives no divine favour or ill omen — modifiers from the wheel do not apply.';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn omen-no-augury-accept omen-btn-active';
    btn.textContent = sea ? 'Out oars — close with the enemy' : 'To the line — sound the advance';

    card.appendChild(lead);
    card.appendChild(note);
    card.appendChild(btn);

    column.appendChild(modalHead);
    column.appendChild(card);
    root.appendChild(column);
    _openOmenRoot(root, 'omen-modal-title');

    let armed = true;

    function closeAndResolve() {
      if (!armed) return;
      armed = false;
      document.removeEventListener('keydown', onDocKey);
      root.removeEventListener('click', onBackdropClick);
      root.classList.remove('omen-wheel-visible');
      setTimeout(function () {
        root.innerHTML = '';
        root.className = '';
        _closeOmenRoot(root);
        resolve();
      }, 300);
    }

    function onDocKey(e) {
      if (!armed) return;
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        try {
          if (typeof SFX !== 'undefined' && SFX.click) SFX.click();
        } catch (err) {}
        closeAndResolve();
      }
    }

    function onBackdropClick(e) {
      if (!armed) return;
      if (e.target === btn || btn.contains(e.target)) return;
      if (e.target.closest('.omen-no-augury-card')) return;
      try {
        if (typeof SFX !== 'undefined' && SFX.click) SFX.click();
      } catch (e2) {}
      closeAndResolve();
    }

    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      try {
        if (typeof SFX !== 'undefined' && SFX.click) SFX.click();
      } catch (e3) {}
      closeAndResolve();
    });

    document.addEventListener('keydown', onDocKey);
    root.addEventListener('click', onBackdropClick);

    requestAnimationFrame(function () {
      root.classList.add('omen-wheel-visible');
      btn.focus();
    });
  });
}
window.showNoAuguryModal = showNoAuguryModal;

/** The augury's heading: "Before the clash", the faction's title, a line under it. */
function _omenHead(domain, subtitle) {
  const modalHead = document.createElement('header');
  modalHead.className = 'omen-wheel-modal-head';
  modalHead.setAttribute('role', 'presentation');
  const eyebrow = document.createElement('p');
  eyebrow.className = 'omen-wheel-eyebrow';
  eyebrow.textContent = 'Before the clash';
  const mainTitle = document.createElement('h2');
  mainTitle.className = 'omen-wheel-title';
  mainTitle.id = 'omen-modal-title';
  mainTitle.textContent = II.flavour.t('omenTitle');
  const subTitle = document.createElement('p');
  subTitle.className = 'omen-wheel-subtitle';
  subTitle.textContent = subtitle || (domain === 'sea'
    ? II.flavour.tCap('seaSeer') + ' reads the sea-birds and the swell'
    : II.flavour.tCap('seer') + ' casts for a sign from the gods');
  modalHead.appendChild(eyebrow);
  modalHead.appendChild(mainTitle);
  modalHead.appendChild(subTitle);
  return modalHead;
}

/** The result card for a rolled omen: { card, acceptBtn } (shown by adding .omen-result-visible). */
function _omenResultCard(rolled, opts) {
  const card = document.createElement('div');
  card.className = 'omen-result-card';
  card.dataset.sev = rolled.severity || 'weird';

  const head = document.createElement('div');
  head.className = 'omen-result-head';
  const well = document.createElement('div');
  well.className = 'omen-result-icon-well';
  const bigIc = document.createElement('span');
  bigIc.className = 'omen-ico omen-ico--48 ' + (rolled.iconClass || '');
  const glyph = document.createElement('span');
  glyph.className = 'omen-result-glyph';   // unmasked box that carries the engraving
  glyph.appendChild(bigIc);
  well.appendChild(glyph);
  const titles = document.createElement('div');
  const titleEl = document.createElement('div');
  titleEl.className = 'omen-result-title';
  titleEl.textContent = rolled.label || '';
  titles.appendChild(titleEl);
  head.appendChild(well);
  head.appendChild(titles);

  const flavour = document.createElement('p');
  flavour.className = 'omen-result-flavour';
  flavour.textContent = rolled.flavour || '';

  const mech = document.createElement('div');
  mech.className = 'omen-result-mech';
  mech.textContent = omenMechanicalSummary(rolled, opts);

  const acceptBtn = document.createElement('button');
  acceptBtn.type = 'button';
  acceptBtn.className = 'btn omen-accept-btn';
  acceptBtn.textContent = 'Accept the will of the gods';

  card.appendChild(head);
  card.appendChild(flavour);
  card.appendChild(mech);
  card.appendChild(acceptBtn);
  return { card: card, acceptBtn: acceptBtn };
}

/**
 * Full-screen wheel → spin → card → Accept. Resolves to rolled omen row from OMENS.
 * With opts.stage carrying a prepared camp (omen-camp.js — a field battle by a people with
 * a camp and a rite), the rite plays in the camp instead of the wheel.
 */
function showOmenWheel(opts) {
  opts = opts || {};
  const domain = opts.domain === 'sea' ? 'sea' : 'land';
  return new Promise(function (resolve, reject) {
    const tbl = omenTableFor(domain);
    const OM = tbl.OM, ORDER = tbl.ORDER;
    const rolled = omenForBattle((opts.forced && OM && OM[opts.forced]) ? OM[opts.forced] : rollOmen(domain), opts.stage);
    if (!rolled) {
      reject(new Error('OMENS data missing'));
      return;
    }
    // The stage learns the omen before the rite shows it: the battle bakes the ground its weather
    // will turn to while the rite plays (battle-weather.md §7d).
    if (opts.stage && typeof opts.stage.onRoll === 'function') { try { opts.stage.onRoll(rolled); } catch (e) {} }
    if (typeof bumpMissionCounter === 'function') bumpMissionCounter('auguriesPerformed', 1);

    const root = document.getElementById('omen-wheel-root');
    if (!root) {
      resolve(rolled);
      return;
    }

    let winIdx = ORDER.indexOf(rolled.id);
    if (winIdx < 0) winIdx = 0;

    // The rite in the 3D battle's own field: shown there once the battle is made, with this roll (omen-3d.js).
    if (opts.stage && opts.stage.rite3d) {
      opts.stage.rite3d.take({ rolled: rolled, OM: OM, ORDER: ORDER }).then(function () { resolve(rolled); });
      return;
    }
    // The people's own rite, in the army's camp (F6, docs/features/Implemented/omen-visuals.md).
    if (opts.stage && opts.stage.campScene && window.II && II.omenCamp) {
      II.omenCamp.play({ stage: opts.stage, domain: domain, rolled: rolled, OM: OM, ORDER: ORDER, root: root })
        .then(resolve, function () { resolve(rolled); });
      return;
    }

    root.className = 'omen-wheel-overlay';
    root.innerHTML = '';

    const column = document.createElement('div');
    // The sea wheel wears its own skin (bronze and verdigris, rope rim — omens.css).
    column.className = 'omen-wheel-modal-inner' + (domain === 'sea' ? ' omen-wheel-modal-inner--sea' : '');

    const modalHead = _omenHead(domain);

    const stage = document.createElement('div');
    stage.className = 'wheel-stage';

    const wheel = document.createElement('div');
    wheel.className = 'wheel';

    const pointer = document.createElement('div');
    pointer.className = 'wheel-pointer';

    const rotor = document.createElement('div');
    rotor.className = 'omen-wheel-rotor';

    const disk = document.createElement('div');
    disk.className = 'wheel-disk';
    rotor.appendChild(disk);
    appendWheelSpokesSvg(rotor);

    ORDER.forEach(function (id, i) {
      const o = OM[id];
      if (!o) return;
      const slice = document.createElement('div');
      slice.className = 'wheel-slice';
      slice.dataset.fill = i % 2 === 0 ? 'dark' : 'light';
      slice.dataset.omenId = id;
      slice.dataset.sev = o.severity || 'weird';
      slice.style.setProperty('--rot', i * 30 + 'deg');
      const inner = document.createElement('div');
      inner.className = 'wheel-slice-inner';
      const ic = document.createElement('span');
      ic.className = 'omen-ico omen-ico--48 ' + (o.iconClass || '');
      inner.appendChild(ic);
      slice.appendChild(inner);
      rotor.appendChild(slice);
    });

    wheel.appendChild(pointer);
    wheel.appendChild(rotor);

    const caption = document.createElement('div');
    caption.className = 'wheel-caption';

    const consultBtn = document.createElement('button');
    consultBtn.type = 'button';
    consultBtn.className = 'btn';
    consultBtn.textContent = 'Consult the gods';

    const note = document.createElement('span');
    note.className = 'note';
    note.textContent = '\u2014 ' + II.flavour.t('seer') + ' reads the wheel \u2014';

    const _rc = _omenResultCard(rolled, { storm: !!(opts && opts.stage && opts.stage.storm) });
    const card = _rc.card, acceptBtn = _rc.acceptBtn;

    caption.appendChild(consultBtn);
    caption.appendChild(note);

    stage.appendChild(wheel);
    stage.appendChild(caption);
    column.appendChild(modalHead);
    column.appendChild(stage);
    root.appendChild(column);
    _openOmenRoot(root, 'omen-modal-title');

    let spun = false;
    let acceptArmed = false;

    function armAccept() {
      acceptArmed = true;
      acceptBtn.focus();
    }

    function disarmAccept() {
      acceptArmed = false;
    }

    function closeAndResolve() {
      disarmAccept();
      document.removeEventListener('keydown', onDocKey);
      root.removeEventListener('click', onBackdropClick);
      root.classList.remove('omen-wheel-visible');
      setTimeout(function () {
        root.innerHTML = '';
        root.className = '';
        _closeOmenRoot(root);
        resolve(rolled);
      }, 300);
    }

    // The omen is already cast, so once the card is up Escape accepts it too.
    function onDocKey(e) {
      if (!acceptArmed) return;
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        try {
          if (typeof SFX !== 'undefined' && SFX.click) SFX.click();
        } catch (err) {}
        closeAndResolve();
      }
    }

    function onBackdropClick(e) {
      if (!acceptArmed) return;
      if (e.target.closest('.omen-result-card')) return;
      if (e.target === consultBtn || consultBtn.contains(e.target)) return;
      closeAndResolve();
    }

    acceptBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      try {
        if (typeof SFX !== 'undefined' && SFX.click) SFX.click();
      } catch (e2) {}
      closeAndResolve();
    });

    document.addEventListener('keydown', onDocKey);
    root.addEventListener('click', onBackdropClick);

    requestAnimationFrame(function () {
      root.classList.add('omen-wheel-visible');
    });

    setTimeout(function () {
      consultBtn.classList.add('omen-btn-active');
      if (!spun) consultBtn.focus();
    }, 320);

    function runSpin() {
      if (spun) return;
      spun = true;
      consultBtn.disabled = true;
      try {
        if (typeof SFX !== 'undefined' && SFX.click) SFX.click();
      } catch (e3) {}

      const landed = rotor.querySelector('[data-omen-id="' + rolled.id + '"]');
      const plan = _spinPlan(winIdx, Math.random);
      let spinDone = false;
      // The pegs flick the pointer the way the rim is moving; it springs back between them.
      let flex = 0, lastAngle = 0, lastSeam = _seamIndex(0), lastT = 0, t0 = 0;
      function setTurn(angle) {
        rotor.style.setProperty('--wheel-turn', angle.toFixed(2) + 'deg');
        pointer.style.setProperty('--pointer-flex', flex.toFixed(2) + 'deg');
      }
      function finish() {
        if (spinDone) return;
        spinDone = true;
        flex = 0;
        setTurn(plan.land);
        try {
          if (typeof SFX !== 'undefined' && SFX.wheelLand) SFX.wheelLand();
        } catch (e4) {}
        if (landed) landed.classList.add('omen-slice-landed');
        _gildSlice(rotor.querySelector('.wheel-spokes'), winIdx);
        setTimeout(function () {
          if (!card.parentNode) column.appendChild(card);
          requestAnimationFrame(function () {
            card.classList.add('omen-result-visible');
          });
          setTimeout(armAccept, 380);
        }, reduced ? 0 : 420);
      }
      function frame(now) {
        if (spinDone) return;
        if (!t0) t0 = lastT = now;
        const t = now - t0;
        if (t >= SPIN_TOTAL_MS) { finish(); return; }
        const angle = _spinAngle(plan, t);
        const dt = Math.max(1, now - lastT);
        flex *= Math.exp(-dt / 70);
        const seam = _seamIndex(angle);
        if (seam !== lastSeam) {
          const speed = Math.abs(angle - lastAngle) / dt;          // deg per ms
          flex = (angle > lastAngle ? -1 : 1) * Math.min(20, 5 + speed * 8);
          try {
            if (typeof SFX !== 'undefined' && SFX.wheelTick) SFX.wheelTick();
          } catch (e5) {}
        }
        lastSeam = seam; lastAngle = angle; lastT = now;
        setTurn(angle);
        requestAnimationFrame(frame);
      }
      // Reduced motion: no spin — straight to the landed slice and the card.
      const reduced = !!(window.II && II.utils && II.utils.prefersReducedMotion());
      if (reduced) finish();
      else requestAnimationFrame(frame);
      // O2: rAF stops in a hidden tab — never let that hold the battle up.
      setTimeout(finish, SPIN_TOTAL_MS + 400);
    }

    consultBtn.addEventListener('click', runSpin);
  });
}

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.omens = Object.assign(II.omens || {}, {
  rollOmen:           rollOmen,
  showWheel:          showOmenWheel,
  showNoAuguryModal:  showNoAuguryModal,
  wheelChance:        auguryWheelChance,
  applyToBattleCtx:   applyOmenToBattleCtx,
  mechanicalSummary:  omenMechanicalSummary,
  effects:            omenEffects,
  forBattle:          omenForBattle,
  renderHud:          renderBattleOmenHud,
  clearHud:           clearBattleOmenHud,
  appendWheelSpokes:  appendWheelSpokesSvg,
  // shared with the camp (omen-camp.js)
  head:               _omenHead,
  resultCard:         _omenResultCard,
  openRoot:           _openOmenRoot,
  closeRoot:          _closeOmenRoot,
});
