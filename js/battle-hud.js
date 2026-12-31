// ─────────────────────────────────────────────────────────────────────────────
// battle-hud.js — the battle HUD, the result card, return-to-campaign.
// Extracted from battle.js in the 2026-05 cleanup (Phase 6). Loads immediately
// after battle.js. Functions here are called from inside startBattle (which
// stays in battle.js) — that works because startBattle only invokes them at
// runtime, by which point this file has parsed.
//
// battle-graphics-v2 Phase 7: the HUD floats over the full-window canvas
// (#battle-hud, css/battle-hud.css). Land (battle.js) and naval (battle-naval.js)
// both drive it through II.battle.hud — open() once per battle, sync() with a
// plain snapshot, log() for the event lines — and no longer touch its DOM.
//
// Globals consumed: battleCommand (state.js), G, FACTION_DATA / fac, refresh,
//                   clearBattleOmenHud (omens.js), battleVersion.
// DOM IDs consumed: #battle-hud, #bcmd-*, #battle-reforming, #battle-charge-btn,
//                   #battle-log-events, #btac-modifiers, #battle-result-overlay,
//                   #brc-*, #battlearea, #maparea, #btn-endturn, #game.
// ─────────────────────────────────────────────────────────────────────────────

// ── The HUD ───────────────────────────────────────────────────────────────────

// The unit rows per battle kind. Naval reuses the first two keys (and their
// composition segments) for its assault and missile ships.
const _HUD_ROWS = {
  land: [
    { key: 'hinf', label: 'Heavy Inf', ico: 'cohors' },
    { key: 'linf', label: 'Light Inf', ico: 'velites' },
    { key: 'cav',  label: 'Cavalry',   ico: 'equites' },
    { key: 'arc',  label: 'Archers',   ico: 'sagittarii' },
  ],
  naval: [
    { key: 'hinf', label: 'Assault ships', ico: 'navis' },
    { key: 'linf', label: 'Missile ships', ico: 'sagittarii' },
  ],
};
// `spec`: a people's special (docs/features/unique-units/plan.md), a row of its own on a side that
// fields one, its name the label; the class rows leave it out.
const _HUD_ROW_KEYS = ['hinf', 'linf', 'cav', 'arc', 'spec'];
// Morale bands (battle-morale.js) as the banner names them.
const _HUD_BAND_LABEL = { steady: 'Steady', shaken: 'Shaken', wavering: 'Wavering', broken: 'Broken' };
const _HUD_PHASES = ['advancing', 'fighting', 'climax', 'over'];
// The log shows the latest two lines. A new line goes up at most every _GAP ms
// (a burst keeps only its latest _QUEUE) and fades _LINGER ms after it went up.
const _HUD_LOG_GAP = 1500;
const _HUD_LOG_QUEUE = 3;
const _HUD_LOG_LINGER = 7000;
const _HUD_LOG_SHOWN = 2;

let _hud = null;
const _hudLog = { queue: [], hold: 0 };
const _hudFlashes = new WeakMap();   // a composition segment → its loss flash, replayed (_hudSyncSide)
// A side card's collapsed state is the campaign's (G.hudCards, saved with it): every
// card starts open, and one the player closes stays closed at the start of each battle
// until they open it again (user, 2026-10-23).
const _hudCardCollapsed = side => !!(typeof G !== 'undefined' && G && G.hudCards && G.hudCards[side]);

// Writes that skip unchanged values — a sync is a dozen comparisons, not a dozen
// DOM writes.
function _hudText(el, v) {
  if (el && el._hv !== v) { el._hv = v; el.textContent = v; }
}
function _hudFill(el, pct) {
  const v = Math.max(0, Math.min(100, pct)).toFixed(1);
  if (el && el._hf !== v) { el._hf = v; el.style.setProperty('--fill', v); }
}

function _hudSideEls(root, side) {
  const card = root.querySelector('.bhud__card--' + side);
  const q = (el, k) => el && el.querySelector('[data-hud="' + k + '"]');
  const segs = {};
  card.querySelectorAll('.bhud__comp-seg').forEach(el => { segs[el.dataset.row] = el; });
  return {
    key:     side,
    card,
    head:    card.querySelector('.bhud__card-head'),
    name:    q(root, side + '-name'),
    morale:  q(root, side + '-morale'),
    moraleN: q(root, side + '-morale-num'),
    band:    q(root, side + '-band'),
    breakdown: null,
    kills:   q(card, 'kills'),
    rows:    q(card, 'rows'),
    bonuses: q(card, 'bonuses'),
    general: q(card, 'general'),
    genName: q(card, 'general-name'),
    genMeta: q(card, 'general-meta'),
    segs,
    counts:  {},
    prev:    {},
  };
}

// The formation buttons' ids, in slot order (bcmd-standard / -wedge / -signature).
const _FORMATION_SLOTS = ['standard', 'wedge', 'signature'];

/** Prepares the HUD for a battle. cfg = { mode: 'land'|'naval',
 *  atk / def: { name, owner } (owner → FACTION_DATA colours, which already follow
 *  the display identity; special: its special's name, when it fields one), terrain: { name, desc }, charge: label,
 *  chargeIco: the charge button's glyph (default gladii),
 *  formations: { standard, wedge, signature } button labels (naval), or
 *  formationIds: the attacking side's formation ids for the three slots (land) }. */
function openBattleHud(cfg) {
  const root = document.getElementById('battle-hud');
  if (!root) return;
  const touch = document.body.classList.contains('is-touch-build');
  const rowDefs = _HUD_ROWS[cfg.mode] || _HUD_ROWS.land;
  _hud = { root, mode: cfg.mode || 'land', sides: {}, phase: null, logEl: document.getElementById('battle-log-events') };
  root.classList.remove('bhud--over');
  root.classList.toggle('bhud--naval', _hud.mode === 'naval');

  ['atk', 'def'].forEach(side => {
    const sc = cfg[side] || {};
    const s = _hud.sides[side] = _hudSideEls(root, side);
    const fd = typeof fac === 'function' ? fac(sc.owner || 'neutral') : {};
    root.style.setProperty('--' + side + '-c', fd.border || fd.light || '');
    root.style.setProperty('--' + side + '-light', fd.light || '');
    root.style.setProperty('--' + side + '-dot', fd.dot || fd.light || '');
    _hudText(s.name, sc.name || '');
    s.card.setAttribute('aria-label', sc.name || side);
    s.rows.textContent = '';
    if (!s.segs.spec) {
      const seg = document.createElement('span');
      seg.className = 'bhud__comp-seg';
      seg.dataset.row = 'spec';
      s.segs.spec = s.segs.arc.parentNode.appendChild(seg);
    }
    const defs = sc.special && _hud.mode === 'land' ? rowDefs.concat([{ key: 'spec', label: sc.special, ico: 'stella' }]) : rowDefs;
    defs.forEach(r => {
      const li = document.createElement('li');
      li.className = 'bhud__row';
      li.dataset.row = r.key;
      li.title = r.label;
      li.innerHTML = '<span class="bhud__row-ico roman-ico roman-ico--' + r.ico + '" aria-hidden="true"></span>'
        + '<span class="bhud__row-label"></span><span class="bhud__row-count">—</span>';
      li.querySelector('.bhud__row-label').textContent = r.label;
      s.counts[r.key] = li.querySelector('.bhud__row-count');
      s.rows.appendChild(li);
    });
    _HUD_ROW_KEYS.forEach(k => { s.segs[k]._hf = null; _hudFill(s.segs[k], 0); });
    _hudText(s.kills, '0');
    _hudFill(s.morale, 100);
    _hudText(s.moraleN, '100');
    s.morale.classList.remove('is-warn', 'is-danger');
    s.morale.parentElement.classList.remove('is-over');
    _hudText(s.band, '');
    if (s.band) s.band.dataset.band = '';
    s.bonuses.textContent = '';
    s.bonuses._hv = '';
    if (s.general) s.general.hidden = true;
    s.head.setAttribute('aria-expanded', String(!_hudCardCollapsed(side)));
  });

  const terrain = cfg.terrain || {};
  _hudText(root.querySelector('[data-hud="terrain-name"]'), terrain.name || '');
  setBattleHudTerrain(terrain.effects || [], terrain.desc || '');
  _hud.timer = root.querySelector('[data-hud="timer"]');
  _hudText(_hud.timer, '0:00');
  _hud.phases = Array.from(root.querySelectorAll('.bhud__phase'));
  _hudSetPhase('advancing');
  _hudLogReset();
  setBattleHudEffects([]);

  // Land and naval each wire these with onclick; clear the last battle's, which a
  // naval battle used to leave running in the next land one (its Speed label, its
  // formation text).
  ['pause', 'speed', 'retreat', 'defensive', 'balanced', 'aggressive', 'standard', 'wedge', 'signature', 'rally'].forEach(k => {
    const b = document.getElementById('bcmd-' + k);
    if (b) b.onclick = null;
  });
  // Formation slots: Line, Wedge and the signature. A land battle names them from the
  // attacking side's formations and hides a slot it has none for; naval relabels all three.
  const ids = cfg.formationIds || ['standard', 'wedge'];
  _FORMATION_SLOTS.forEach((slot, i) => {
    const b = document.getElementById('bcmd-' + slot);
    if (!b) return;
    if (cfg.formations) { b.textContent = cfg.formations[slot]; b.hidden = false; return; }
    b.dataset.formation = ids[i] || '';
    b.hidden = !ids[i];
    if (ids[i]) b.textContent = FORMATION_INFO[ids[i]].label;
  });
  const charge = document.getElementById('battle-charge-btn');
  if (charge) {
    const ico = document.createElement('span');
    ico.className = 'roman-ico roman-ico--' + (cfg.chargeIco || 'gladii'); ico.setAttribute('aria-hidden', 'true');
    charge.replaceChildren(ico, cfg.charge || 'Order the charge!'); charge.hidden = true;
  }
  const reform = document.getElementById('battle-reforming');
  if (reform) reform.hidden = true;
  const pause = document.getElementById('bcmd-pause');
  if (pause) { pause.textContent = 'Pause'; pause.classList.remove('is-on'); }
  setBattlePaused(false);
  const speed = document.getElementById('bcmd-speed');
  if (speed) speed.textContent = 'Speed 1x';
  const retreat = document.getElementById('bcmd-retreat');
  if (retreat) { retreat.textContent = 'Retreat'; retreat.classList.remove('is-armed'); }
  setBattleHudStratagems([]);
  setBattleHudRally(0);
  ['atk', 'def'].forEach(side => setBattleHudFoeStratagems(side, []));
  _hudCloseTip();
}

function _hudSetPhase(phase) {
  if (!_hud || _hud.phase === phase) return;
  _hud.phase = phase;
  const idx = _HUD_PHASES.indexOf(phase);
  _hud.phases.forEach(el => {
    const i = _HUD_PHASES.indexOf(el.dataset.phase);
    el.classList.toggle('active', i === idx);
    el.classList.toggle('done', i < idx);
  });
  const rally = document.getElementById('bcmd-rally');
  if (rally) rally.disabled = phase === 'advancing' || phase === 'over';
}

function _hudSyncSide(s, d) {
  if (!d) return;
  if (d.morale != null) {
    const m = Math.max(0, Math.min(100, d.morale));
    _hudFill(s.morale, m);
    // The number is the true value: bonuses lift a start above 100 (the bar stays
    // full and its outer end shows a gold mark).
    _hudText(s.moraleN, String(Math.round(Math.max(0, d.morale))));
    // Land colours by band; naval, which has none, by the old thresholds.
    const band = d.band;
    s.morale.classList.toggle('is-warn', band ? band === 'shaken' : (m < 50 && m >= 25));
    s.morale.classList.toggle('is-danger', band ? (band === 'wavering' || band === 'broken') : m < 25);
    s.morale.parentElement.classList.toggle('is-over', d.morale > 100);
  }
  if (d.band != null && s.band && s.band.dataset.band !== d.band) {
    s.band.dataset.band = d.band;
    _hudText(s.band, _HUD_BAND_LABEL[d.band] || '');
  }
  if (d.breakdown) {
    s.breakdown = d.breakdown;
    if (_hud.tipSide === s.key) _hudRenderTip();
  }
  if (d.kills != null) _hudText(s.kills, String(d.kills));
  if (d.rows) {
    let total = 0;
    _HUD_ROW_KEYS.forEach(k => { if (d.rows[k]) total += d.rows[k][1]; });
    _HUD_ROW_KEYS.forEach(k => {
      const r = d.rows[k];
      const alive = r ? r[0] : 0;
      _hudFill(s.segs[k], total > 0 ? alive / total * 100 : 0);
      if (r && s.counts[k]) _hudText(s.counts[k], alive + ' / ' + r[1]);
      // A segment that just lost men flashes: the first time by its class, then by replaying the
      // animation that class made (a class toggled round an offsetWidth read forced a layout per
      // segment, each sync; a finished animation is no longer listed, so it is kept).
      if (s.prev[k] != null && alive < s.prev[k]) {
        const seg = s.segs[k], flash = _hudFlashes.get(seg);
        if (flash) { flash.currentTime = 0; flash.play(); }
        else {
          seg.classList.add('is-loss');
          const a = seg.getAnimations().find(x => x.animationName === 'bhud-loss');
          if (a) _hudFlashes.set(seg, a);
        }
      }
      s.prev[k] = alive;
    });
  }
  if (d.bonuses) {
    const key = d.bonuses.map(b => (b.tone || '') + '|' + b.text).join('\n');
    if (s.bonuses._hv !== key) {
      s.bonuses._hv = key;
      s.bonuses.textContent = '';
      d.bonuses.forEach(b => {
        const li = document.createElement('li');
        li.className = 'bhud__bonus' + (b.tone ? ' bhud__bonus--' + b.tone : '');
        li.textContent = b.text;
        s.bonuses.appendChild(li);
      });
    }
  }
  if (s.general && d.general !== undefined) {
    s.general.hidden = !d.general;
    if (d.general) {
      _hudText(s.genName, d.general.name);
      // the level, then his first skills as their glyphs
      const glyphs = d.general.glyphs || [], key = d.general.meta + '|' + glyphs.join(',');
      if (s.genMeta && s.genMeta._hv !== key) {
        s.genMeta._hv = key;
        s.genMeta.textContent = d.general.meta;
        glyphs.forEach(k => {
          const g = document.createElement('span');
          g.className = 'roman-ico roman-ico--' + k;
          g.setAttribute('aria-hidden', 'true');
          s.genMeta.append(' ', g);
        });
      }
    }
  }
}

// ── The morale breakdown: hovering a side's morale (long-press on touch, through
// mobile-ui.js's [data-tip] bridge) opens a small panel under the banner — the start's
// lines, then the live ones (battle-morale.js breakdown). Closes on leave.
function _hudOpenTip(side) {
  if (!_hud) return;
  _hud.tipSide = side;
  _hudRenderTip();
}
function _hudCloseTip() {
  if (_hud) _hud.tipSide = null;
  const tip = document.getElementById('bhud-mortip');
  if (tip) tip.hidden = true;
}
function _hudRenderTip() {
  const tip = document.getElementById('bhud-mortip');
  const s = _hud && _hud.tipSide && _hud.sides[_hud.tipSide];
  const b = s && s.breakdown;
  if (!tip) return;
  if (!b) { tip.hidden = true; return; }
  const row = (label, v, cls, signed) => {
    const r = document.createElement('div');
    r.className = 'bhud__mortip-row' + (cls ? ' bhud__mortip-row--' + cls : '');
    const k = document.createElement('span');
    k.textContent = label;
    const n = document.createElement('b');
    const rv = Math.round(v);
    n.textContent = signed ? (rv > 0 ? '+' + rv : rv < 0 ? '−' + (-rv) : '0') : String(rv);
    if (signed && rv) n.className = rv > 0 ? 'bhud__mortip-up' : 'bhud__mortip-down';
    r.append(k, n);
    return r;
  };
  tip.textContent = '';
  tip.dataset.side = s.key;
  const head = document.createElement('div');
  head.className = 'bhud__mortip-head';
  head.textContent = (s.name ? s.name.textContent + ' · ' : '') + (_HUD_BAND_LABEL[b.band] || '');
  tip.appendChild(head);
  b.parts.forEach((p, i) => {
    if (i === b.startLines) tip.appendChild(row('Start', b.start, 'sum'));
    tip.appendChild(row(p[0], p[1], null, i > 0));
  });
  if (b.parts.length <= b.startLines) tip.appendChild(row('Start', b.start, 'sum'));
  tip.appendChild(row('Now', Math.max(0, b.value), 'sum'));
  tip.hidden = false;
}
document.querySelectorAll('#battle-hud [data-mortip]').forEach(el => {
  el.addEventListener('mouseenter', () => _hudOpenTip(el.dataset.mortip));
  el.addEventListener('mouseleave', _hudCloseTip);
});

/** The player's Rally in the dock: shown while `charges` > 0 ("Rally · n"); `onUse`,
 *  when given, becomes the click handler. Disabled before the lines meet. Its group stays
 *  while engine v2's stratagems stand beside it. */
function setBattleHudRally(charges, onUse) {
  const group = document.getElementById('bhud-rally');
  const btn = document.getElementById('bcmd-rally');
  if (!group || !btn) return;
  if (onUse !== undefined) btn.onclick = onUse;
  btn.hidden = !(charges > 0);
  group.hidden = btn.hidden && !_hudStrat.btns.size;
  group.parentElement.hidden = _hudIsNaval() && group.hidden;   // at sea the dock holds nothing else
  btn.textContent = 'Rally · ' + Math.max(0, charges || 0);
  // Its title from the number Rally gives (MORALE.rally.points); at sea it is morale alone.
  const pts = (window.MORALE && MORALE.rally && MORALE.rally.points) || 15;
  btn.title = '+' + pts + ' morale' + (_hudIsNaval() ? '' : ', the shocks shaken off, cohorts freshly broken near your general turn back');
}

// Engine v2's stratagems (battle-sim-stratagems.js, through battle-sim-ui.js), after Rally in its
// group: the label becomes Stratagems with a ? — a row each, its name, what it does, when it
// acts. A button each: ready; timed and running, lit, its time a gold rule draining under its
// name; conditional and armed, a dashed gold edge. Spent, or its troops gone, it leaves.
const _hudStrat = { btns: new Map(), tip: '' };
function _hudStratRow(group) {
  let row = group.querySelector('.bhud__seg');
  if (!row) {
    row = document.createElement('div');
    row.className = 'bhud__seg';
    group.appendChild(row);
    row.appendChild(document.getElementById('bcmd-rally'));
  }
  return row;
}
/** list — [{ id, name, state: 'ready' | 'armed' | the share of its time left (0–1) }]; tip — the
 *  ?'s rows [{ name, does, when }]; onUse(id) — a ready one tapped. An empty list: Rally's alone. */
function setBattleHudStratagems(list, tip, onUse) {
  const group = document.getElementById('bhud-rally'), rally = document.getElementById('bcmd-rally');
  if (!group || !rally) return;
  list = list || [];
  const row = _hudStratRow(group), label = group.querySelector('.bhud__group-label');
  const tipKey = list.length && tip ? tip.map(r => r.name).join('|') : '';
  if (tipKey !== _hudStrat.tip) {
    _hudStrat.tip = tipKey;
    const esc = s => escapeHtml(String(s));
    if (!tipKey) label.textContent = 'Rally';
    else label.innerHTML = 'Stratagems' + II.help.mark('<div class="strat-tip">' + tip.map(r => '<span class="strat-tip__name">'
      + esc(r.name) + '</span><span class="strat-tip__does">' + esc(r.does) + '</span><span class="strat-tip__when">' + esc(r.when)
      + '</span>').join('') + '</div>', 'Stratagems');
    group.setAttribute('aria-label', tipKey ? 'Stratagems' : 'Rally');
  }
  const seen = new Set();
  list.forEach(s => {
    seen.add(s.id);
    let b = _hudStrat.btns.get(s.id);
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'bhud__seg-btn bhud__strat';
      b.textContent = s.name;
      b.appendChild(Object.assign(document.createElement('i'), { className: 'bhud__strat-time' }));
      row.appendChild(b);
      _hudStrat.btns.set(s.id, b);
    }
    const running = typeof s.state === 'number';
    b.classList.toggle('is-active', running);
    b.classList.toggle('is-armed', s.state === 'armed');
    if (running) b.lastChild.style.setProperty('--left', s.state.toFixed(3));
    b.onclick = s.state === 'ready' ? () => onUse(s.id) : null;
  });
  _hudStrat.btns.forEach((b, id) => { if (!seen.has(id)) { b.remove(); _hudStrat.btns.delete(id); } });
  group.hidden = rally.hidden && !list.length;
}
/** The enemy's stratagems in its card, scouted (engine v2): [{ name, spent }] — grey, a spent one
 *  struck through; an empty list shows none. side: 'atk' | 'def'. */
function setBattleHudFoeStratagems(side, list) {
  const s = _hud && _hud.sides[side], body = s && s.card.querySelector('.bhud__card-body');
  if (!body) return;
  let el = body.querySelector('.bhud__foe-strats');
  const key = (list || []).map(x => x.name + (x.spent ? '·' : '')).join('|');
  if (!key) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.className = 'bhud__foe-strats';
    body.appendChild(el);
  }
  if (el._hv === key) return;
  el._hv = key;
  el.innerHTML = '<span class="bhud__group-label">Stratagems</span>' + list.map(x => '<span class="bhud__foe-strat'
    + (x.spent ? ' is-spent' : '') + '">' + escapeHtml(x.name) + '</span>').join('');
}

/** snap = { phase, elapsed (s), atk / def: { morale, kills, rows: { hinf: [alive, max], … },
 *  band, breakdown (land: battle-morale.js), bonuses: [{ text, tone }], general:
 *  { name, meta } | null (atk) } }. Omitted fields are left as they are. */
function syncBattleHud(snap) {
  if (!_hud || !snap) return;
  _hudSyncSide(_hud.sides.atk, snap.atk);
  _hudSyncSide(_hud.sides.def, snap.def);
  if (snap.phase) _hudSetPhase(snap.phase);
  if (snap.elapsed != null) {
    const e = Math.max(0, Math.floor(snap.elapsed));
    _hudText(_hud.timer, Math.floor(e / 60) + ':' + String(e % 60).padStart(2, '0'));
  }
}

/** The player's orders as effect chips in the attacker's card — the effects only,
 *  no mentality or formation names: [{ v: '+20%', label: 'damage dealt', good }]. */
function setBattleHudEffects(list) {
  const el = document.getElementById('btac-modifiers');
  if (el) _hudFxChips(el, list);
}

/** Effect chips into `el`: [{ v, label, good }] — good true / false tints them gain /
 *  loss; good null is an even-handed effect (gold), its arrow following the sign. */
function _hudFxChips(el, list) {
  const key = list.map(e => e.v + '|' + e.label + '|' + e.good).join(';');
  if (el._hv === key) return;
  el._hv = key;
  el.textContent = '';
  list.forEach(e => {
    const chip = document.createElement('span');
    chip.className = 'bhud__fx bhud__fx--' + (e.good == null ? 'even' : e.good ? 'good' : 'bad')
      + (e.good == null && /^[−-]/.test(e.v) ? ' bhud__fx--down' : '');
    const v = document.createElement('b');
    v.className = 'bhud__fx-v';
    v.textContent = e.v;
    chip.appendChild(v);
    if (e.label) chip.appendChild(document.createTextNode(' ' + e.label));
    el.appendChild(chip);
  });
}

/** One event line under the banner; `color` is the line's own colour. Lines
 *  queue behind the newest (see _HUD_LOG_*). */
function battleHudLog(text, color) {
  _hudLog.queue.push({ text, color });
  if (_hudLog.queue.length > _HUD_LOG_QUEUE) _hudLog.queue.shift();
  if (!_hudLog.hold) _hudLogNext();
}

function _hudLogNext() {
  _hudLog.hold = 0;
  const line = _hudLog.queue.shift();
  const el = _hud && _hud.logEl;
  if (!line || !el) return;
  const div = document.createElement('div');
  div.className = 'bhud__log-line';
  if (line.color) div.style.setProperty('--blog-c', line.color);
  div.textContent = line.text;
  el.insertBefore(div, el.firstChild);
  while (el.children.length > _HUD_LOG_SHOWN) el.removeChild(el.lastChild);
  setTimeout(() => {
    div.classList.add('is-gone');
    setTimeout(() => div.remove(), 600);
  }, _HUD_LOG_LINGER);
  _hudLog.hold = setTimeout(_hudLogNext, _HUD_LOG_GAP);
}

function _hudLogReset() {
  clearTimeout(_hudLog.hold);
  _hudLog.queue.length = 0;
  _hudLog.hold = 0;
  if (_hud && _hud.logEl) _hud.logEl.textContent = '';
}

/** Screen px the field leaves free at the bottom for the dock's strip: the
 *  --bhud-band token at the HUD's own zoom (the touch build scales it up). Read
 *  from computed style, so it holds while the HUD is hidden between battles. */
function battleHudBandHeight() {
  const root = document.getElementById('battle-hud');
  if (!root) return 0;
  const cs = getComputedStyle(root);
  return Math.round((parseFloat(cs.getPropertyValue('--bhud-band')) || 0) * (parseFloat(cs.zoom) || 1));
}

/** Where the HUD covers the field, for the view chooser to keep the armies clear of
 *  (battle-spawn.js chooseView, docs/features/battle-camera.md): the corner columns
 *  and the banner as [{ x0, y0, x1, y1 }] in #battlearea px, at the HUD's own zoom (the
 *  window fit, the touch build). Read after open() and the cards' bonuses; the omen's
 *  line and the orders' chips fill in after the view is chosen, so a stand-in holds
 *  their place while they are measured. A collapsed card counts as collapsed. */
function battleHudKeepOut() {
  const root = document.getElementById('battle-hud'), area = document.getElementById('battlearea');
  if (!root || !area) return [];
  const undo = [];
  const omen = document.getElementById('bhud-omen'), badge = document.getElementById('bhud-omen-badge');
  if (omen && omen.hidden) { omen.hidden = false; undo.push(() => { omen.hidden = true; }); }
  if (badge && !badge.childNodes.length) { badge.textContent = '—'; undo.push(() => { badge.textContent = ''; }); }
  const orders = document.getElementById('btac-modifiers');
  if (orders && !orders.childNodes.length) {
    const chip = document.createElement('span');
    chip.className = 'bhud__fx';
    chip.textContent = '—';
    orders.appendChild(chip);
    undo.push(() => chip.remove());
  }
  const a = area.getBoundingClientRect();
  const boxes = Array.from(root.querySelectorAll('.bhud__col, .bhud__mid')).map(el => {
    const r = el.getBoundingClientRect();
    return { x0: r.left - a.left, y0: r.top - a.top, x1: r.right - a.left, y1: r.bottom - a.top };
  }).filter(b => b.x1 > b.x0 && b.y1 > b.y0);
  undo.forEach(f => f());
  return boxes;
}

/** The battle is decided: the chrome steps aside for the result. */
// A battle paused, or going on: its streams wait with it, the marks on the field go away.
function setBattlePaused(on) {
  if (II.audio && II.audio.holdStreams) II.audio.holdStreams(!!on);
  const area = document.getElementById('battlearea');
  if (area) area.classList.toggle('battle-paused', !!on);
}

function endBattleHud() {
  setBattlePaused(false);
  const root = document.getElementById('battle-hud');
  if (root) root.classList.add('bhud--over');
}

function _hudIsNaval() { return !!(_hud && _hud.mode === 'naval'); }

// Side cards collapse on a click of their head; the choice is kept for the campaign.
document.querySelectorAll('#battle-hud .bhud__card-head').forEach(head => {
  head.addEventListener('click', () => {
    const open = head.getAttribute('aria-expanded') !== 'false';
    head.setAttribute('aria-expanded', String(!open));
    G.hudCards = Object.assign({}, G.hudCards, { [head.closest('.bhud__card').dataset.side]: open });
  });
});

// ── Command buttons (land) ────────────────────────────────────────────────────
// The listeners stay attached in a naval battle, which wires the same buttons with
// its own onclick; there they keep their state changes but show nothing (no
// reforming penalty or land modifier text at sea).

/** Effect chips from multipliers: [[mult, label, goodWhenUp]] → one chip per
 *  multiplier that isn't 1 (land formations and naval stances share this). */
/** The field chip's effects: chips, or (none) a line of text — naval's sea, or a
 *  plain field's "No modifier". */
function setBattleHudTerrain(fx, desc, name) {
  const el = _hud && _hud.root.querySelector('[data-hud="terrain-desc"]');
  if (!el) return;
  if (name != null) _hudText(_hud.root.querySelector('[data-hud="terrain-name"]'), name);
  el.classList.toggle('bhud__field-desc--fx', fx.length > 0);
  if (fx.length) _hudFxChips(el, fx);
  else { el._hv = null; _hudText(el, desc || ''); }
}

/** A land terrain's effects as chips — what battle.js's sim applies: a TERRAIN_TABLE
 *  entry or the ground's row with the weather on it (II.weather.mods: its cavalry split
 *  into cavTerrain × cavWeather, its weatherDrain apart), and per side (`sides.a` / `.d`)
 *  what changes it — `parthia` (its cavalry never charges below ×1.2 for the ground; the
 *  weather comes after), `terrainExpert` (the attacker's general cancels the attacker-melee
 *  penalty; either side's halves its own ground's morale drain). An effect alike on both
 *  sides is one gold chip; one that differs is a chip per side, tinted for the attacker —
 *  the player, in a realtime battle (`sides.swapped`: a defence on the field, the player in
 *  the attacker's seat, the real attackers across). */
function battleHudTerrainFx(t, sides) {
  if (!t) return [];
  const A = (sides && sides.a) || {}, D = (sides && sides.d) || {}, swapped = !!(sides && sides.swapped);
  const fx = [];
  const pct = m => {
    const d = Math.round(((m == null ? 1 : m) - 1) * 100);
    return d ? (d > 0 ? '+' : '−') + Math.abs(d) + '%' : null;
  };
  // One side's chip: good for the player when the attacker gains or the defender loses.
  const side = (v, label, k) => { if (v) fx.push({ v, label, good: (k === 'a') === (v[0] === '+') }); };
  const pair = (va, vd, label) => {
    if (va === vd) { if (va) fx.push({ v: va, label: label + ', both sides', good: null }); return; }
    side(va, (swapped ? 'defender ' : 'attacker ') + label, 'a');
    side(vd, (swapped ? 'attacker ' : 'defender ') + label, 'd');
  };
  const cavT = t.cavTerrain != null ? t.cavTerrain : (t.cavMult == null ? 1 : t.cavMult), cavW = t.cavWeather || 1;
  const cav = p => p ? Math.max(1.2, cavT) * cavW : cavT * cavW;
  pair(pct(cav(A.parthia)), pct(cav(D.parthia)), 'cavalry charges');
  pair(pct(t.arrowAccuracy), pct(t.arrowAccuracy), 'arrow damage');
  side((swapped ? D : A).terrainExpert ? null : pct(t.attackerAttackMult), 'attacker melee', swapped ? 'd' : 'a');
  side(t.defDefBonus ? '+' + t.defDefBonus : null, 'defender melee def', swapped ? 'a' : 'd');
  const drain = half => {
    const v = Math.round(((t.moraleDrain || 0) * (half ? 0.5 : 1) + (t.weatherDrain || 0)) * (window.BATTLE_SIM_HZ || 50) * 10) / 10;
    return v ? '−' + v + '/s' : null;
  };
  pair(drain(A.terrainExpert), drain(D.terrainExpert), 'morale');
  return fx;
}

/** A sea's effects as chips, as the land's — battle-naval.js's ram and missile multipliers
 *  (the sea's, with the weather on them). Alike on both sides unless one side's admiral has
 *  Weather Eye (`sides.a` / `.d`: `weatherEye` — what the sea takes away doesn't touch his
 *  ships); a side's own chip is tinted for `player` ('a' | 'd'). */
function battleHudSeaFx(ram, volley, sides, player) {
  const A = (sides && sides.a) || {}, D = (sides && sides.d) || {};
  const fx = [];
  const pct = (m, eye) => {
    const d = Math.round(((eye ? Math.max(1, m) : m) - 1) * 100);
    return d ? (d > 0 ? '+' : '−') + Math.abs(d) + '%' : null;
  };
  const side = (v, label, k) => { if (v) fx.push({ v, label, good: player ? (k === player) === (v[0] === '+') : null }); };
  [[ram, 'ram damage'], [volley, 'missile damage']].forEach(([m, label]) => {
    const va = pct(m || 1, A.weatherEye), vd = pct(m || 1, D.weatherEye);
    if (va === vd) { if (va) fx.push({ v: va, label: label + ', both sides', good: null }); return; }
    side(va, 'attacker ' + label, 'a');
    side(vd, 'defender ' + label, 'd');
  });
  return fx;
}

function battleHudMultFx(list) {
  const fx = [];
  list.forEach(([m, label, goodUp]) => {
    const d = Math.round(((m == null ? 1 : m) - 1) * 100);
    if (d) fx.push({ v: (d > 0 ? '+' : '−') + Math.abs(d) + '%', label, good: (d > 0) === goodUp });
  });
  return fx;
}
// Mentality's multipliers mirror battle.js's mentalityMod (inline in the sim);
// formations read FORMATION_MODS (data-units-combat.js §13e) directly.
const _MENTALITY_MULTS = {
  defensive:  { dealMult: 0.90, takeMult: 0.75 },
  balanced:   {},
  aggressive: { dealMult: 1.20, takeMult: 1.15 },
};
// The sim multiplies mentality and formation together, so the chips show the
// combined figure — one chip per effect.
function _orderFx() {
  const m = _MENTALITY_MULTS[battleCommand.mentality] || {};
  const f = (typeof FORMATION_MODS !== 'undefined' && FORMATION_MODS[battleCommand.formation]) || {};
  return battleHudMultFx([
    [(m.dealMult || 1) * (f.dealMult || 1), 'damage dealt', true],
    [(m.takeMult || 1) * (f.takeMult || 1), 'melee damage taken', false],
    [f.cavBonus, 'cavalry', true],
    [f.arrowResist, 'arrow damage taken', false],
    [f.rangedBonus, 'ranged', true],
  ]);
}

// Highlights the active command button and updates the speed display
function updateBattleHUD() {
  if (_hudIsNaval()) return;
  // Mentality buttons
  ['defensive','balanced','aggressive'].forEach(m => {
    const btn = document.getElementById('bcmd-' + m);
    if (btn) btn.classList.toggle('active', battleCommand.mentality === m);
  });
  // Formation slots (Line / Wedge / the signature)
  _FORMATION_SLOTS.forEach(slot => {
    const btn = document.getElementById('bcmd-' + slot);
    if (btn) btn.classList.toggle('active', battleCommand.formation === btn.dataset.formation);
  });
  const _sb = document.getElementById('bcmd-speed'); if (_sb) _sb.textContent = 'Speed ' + battleCommand.speed + 'x';

  // The orders' effects, as chips in the attacker's card.
  setBattleHudEffects(_orderFx());
}

// Wire up all HUD buttons
function _triggerReforming() {
  if (_hudIsNaval()) return;
  const reformEl = document.getElementById('battle-reforming');
  if (window._omenFreeReformAvailable) {
    window._omenFreeReformAvailable = false;
    battleCommand.reformingFrames = 0;
    if (reformEl) reformEl.hidden = true;
    return;
  }
  // Mid-battle switch — 90-frame reforming window. Counts down only while
  // battle is unpaused (handled inside sim() each tick), so you can't cheese
  // the penalty by switching while paused.
  battleCommand.reformingFrames = 90;
  if (reformEl) reformEl.hidden = false;
}

['defensive','balanced','aggressive'].forEach(m => {
  const btn = document.getElementById('bcmd-' + m);
  if (btn) btn.addEventListener('click', () => {
    if (battleCommand.mentality === m) return;
    battleCommand.mentality = m;
    _triggerReforming();
    updateBattleHUD();
  });
});
function setFormation(f) {
  if (battleCommand.formation === f) return;
  battleCommand.formation = f;
  _triggerReforming();
  updateBattleHUD();
}

_FORMATION_SLOTS.forEach(slot => {
  const btn = document.getElementById('bcmd-' + slot);
  if (btn) btn.addEventListener('click', () => {
    if (btn.disabled) return;
    setFormation(btn.dataset.formation);
  });
});

// Speed button (naval cycles its own speed with its own onclick)
const _speedBtn = document.getElementById('bcmd-speed');
if (_speedBtn) _speedBtn.addEventListener('click', () => {
  if (_hudIsNaval()) return;
  battleCommand.speed = battleCommand.speed === 1 ? 2 : battleCommand.speed === 2 ? 4 : 1;
  _speedBtn.textContent = 'Speed ' + battleCommand.speed + 'x';
});

// ── The result card (land and naval) ──────────────────────────────────────────

const _brcMoraleTone = m => (m > 50 ? 'good' : m > 25 ? 'warn' : 'bad');
// The turns a wounded general's army holds (engine v2's Lead, generals.js).
const _brcWoundTurns = () => ((window.BATTLE_SIM_V2 && BATTLE_SIM_V2.general) ? BATTLE_SIM_V2.general.wound.turns : 2);

/** Fills and shows #battle-result-overlay. view = { won, subtitle, honor, context,
 *  sides: [player, enemy] — each { name, owner (FACTION_DATA colours), rows:
 *  [[label, value, tone?]] } — onContinue; a custom battle's also continueLabel and other, a second
 *  button { label, go } (battle-sandbox.html's markup alone has it) }. Hides itself through _brcHide, never
 *  the window global (the battle sandbox stubs that one out). */
function renderBattleResultCard(view) {
  const ov = document.getElementById('battle-result-overlay');
  if (!ov) return;
  document.body.classList.add('battle-result-visible');
  const q = k => ov.querySelector('[data-brc="' + k + '"]');
  ov.classList.toggle('brc--win', !!view.won);
  ov.classList.toggle('brc--loss', !view.won);
  q('title').textContent = view.won ? 'Victory' : 'Defeat';
  q('subtitle').textContent = view.subtitle || '';
  q('honor').textContent = view.honor || '';
  q('context').textContent = view.context || '';
  view.sides.forEach((sd, i) => {
    const sec = q('side-' + i);
    if (!sec) return;
    const fd = typeof fac === 'function' ? fac(sd.owner || 'neutral') : {};
    sec.style.setProperty('--side-c', fd.border || fd.light || '');
    sec.style.setProperty('--side-light', fd.light || '');
    sec.querySelector('.brc__side-name').textContent = sd.name;
    const stats = sec.querySelector('.brc__stats');
    stats.textContent = '';
    sd.rows.forEach(([label, value, tone]) => {
      const row = document.createElement('div');
      row.className = 'brc__row';
      const l = document.createElement('span');
      l.className = 'brc__row-label';
      l.textContent = label;
      const v = document.createElement('b');
      v.className = 'brc__row-val' + (tone ? ' brc__row-val--' + tone : '');
      v.textContent = value;
      row.appendChild(l);
      row.appendChild(v);
      stats.appendChild(row);
    });
  });

  ov.classList.remove('is-shown');
  ov.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('is-shown')));
  II.audio.play(view.won ? 'battleWon' : 'battleLost');   // every battle's card: field, storm, sea, auto-resolve
  const cont = document.getElementById('brc-continue');
  if (cont) {
    cont.textContent = view.continueLabel || 'Continue';
    cont.onclick = () => { _brcHide(); view.onContinue(); };
  }
  const other = document.getElementById('brc-other');
  if (other) {
    other.hidden = !view.other;
    if (view.other) { other.textContent = view.other.label; other.onclick = () => { _brcHide(); view.other.go(); }; }
  }
}

function _brcHide() {
  const ov = document.getElementById('battle-result-overlay');
  if (ov) { ov.classList.remove('is-shown'); ov.hidden = true; }
  document.body.classList.remove('battle-result-visible');
}

// The land battle's card. data = { attackerWon, attackerName, defenderName,
//   attackerOwner, defenderOwner, playerIsAttacker, atk/def Inf/Cav/Arc Lost/Left,
//   atkMorale, defMorale, honor, contextLine, defenderRegionName, retaken, relieved, atk/def Wounded }
//   retaken: a city of yours won back — occupied at once, no choice asked (settlement.js).
//   relieved: the besiegers of a city of yours beaten (siege.js relieve) — the city its name.
//   defended: a city of yours attacked and fought (live-defence.js) — held, or fallen.
function showBattleResultCard(data) {
  const playerName = II.flavour.playerName();
  const playerIsAttacker = data.playerIsAttacker != null ? data.playerIsAttacker : data.attackerName === playerName;
  // The "won" flag is the attacker's; what does it mean for the player?
  const playerWon = playerIsAttacker === !!data.attackerWon;
  let subtitle;
  // defended: a town of yours attacked, fought from the attacker's seat (live-defence.js) — the town its name
  if (data.subtitle) subtitle = data.subtitle;   // (a custom battle's)
  else if (data.defended) subtitle = data.defenderRegionName + (playerWon ? ' holds — the enemy is repulsed.' : ' has fallen.');
  else if (playerWon && playerIsAttacker && data.relieved) subtitle = data.defenderRegionName + ' is relieved!';
  else if (playerWon && playerIsAttacker && data.retaken) subtitle = data.defenderRegionName + ' is yours again!';
  else if (playerWon && playerIsAttacker)  subtitle = data.defenderRegionName + ' falls to ' + playerName + '!';
  else if (playerWon && !playerIsAttacker) subtitle = data.defenderRegionName + ' holds — the enemy is repulsed.';
  else if (!playerWon && playerIsAttacker) subtitle = 'Our forces retreat in disarray.';
  else                                     subtitle = data.defenderRegionName + ' has fallen.';

  const side = atk => {
    const p = atk ? 'atk' : 'def';
    const left = [data[p + 'InfLeft'], data[p + 'CavLeft'], data[p + 'ArcLeft']];
    const mor = Math.round(data[p + 'Morale']);
    return {
      name: atk ? data.attackerName : data.defenderName,
      owner: atk ? data.attackerOwner : data.defenderOwner,
      rows: [
        ['Infantry lost', data[p + 'InfLost']],
        ['Cavalry lost', data[p + 'CavLost']],
        ['Archers lost', data[p + 'ArcLost']],
        ['Surviving', (left[0] + left[1] + left[2]) + '  (' + left[0] + 'i ' + left[1] + 'c' + (left[2] > 0 ? ' ' + left[2] + 'a' : '') + ')'],
      ].concat(data.noMorale ? [] : [['Final morale', mor, _brcMoraleTone(mor)]]).concat(data[p + 'Wounded'] ? [['General', data.other ? 'Wounded' : 'Wounded · holds ' + _brcWoundTurns() + ' turns', 'bad']] : []),
    };
  };
  // Doctrine tiers unlocked by this battle (troop-trees.js buffers them meanwhile).
  if (typeof populateBattleResultTroopTierSection === 'function') populateBattleResultTroopTierSection();
  renderBattleResultCard({
    won: playerWon,
    subtitle,
    honor: data.honor,
    context: data.contextLine,
    sides: [side(playerIsAttacker), side(!playerIsAttacker)],
    continueLabel: data.continueLabel, other: data.other,
    // (An auto-resolved attack's: the card closes over the map — armies-autoresolve.js.)
    onContinue: data.onContinue || (() => {
      if (typeof SFX !== 'undefined' && SFX.stopArmyCheer) SFX.stopArmyCheer();
      if (typeof returnToCampaign === 'function') returnToCampaign();
    }),
  });
}

function hideBattleResultCard() { _brcHide(); }

const BACK_CARD_MS = 460;                             // (after the field's going: battlePassage FADE_MS)
function returnToCampaign() {
  // Halt the battle's animation loop. battleVersion is the loop's liveness token
  // (loop() bails when battleVersion !== its captured id). Bumping it here stops
  // the rAF loop from running on in the background after we leave the battle —
  // the Continue button reaches this without otherwise touching battleVersion.
  if (typeof battleVersion === 'number') battleVersion++;
  // Stop EVERY battle-scoped loop, not just the two the melee starts.
  //
  // The bug this fixes: pre-battle ambience begins when the battle opens, but
  // its only stop was tied to ORDERING THE CHARGE. Retreat before charging and
  // it followed you back to the campaign map and looped forever. The same hole
  // existed for the naval loops, which only stopped on a naval battle's own
  // resolution path. Leaving a battle is the one moment where all of them must
  // be silent, so they are all stopped here rather than at each start site.
  if (typeof SFX !== 'undefined') {
    if (SFX.stopPreBattleAmbience) SFX.stopPreBattleAmbience();
    if (SFX.stopBattleAmbience) SFX.stopBattleAmbience();
    if (SFX.stopRainThunderAmbience) SFX.stopRainThunderAmbience();
    II.audio.weather(null);
    II.audio.stopBed('fire');
    II.audio.stopBed('seaWaves');
    II.audio.stopBed('seaDeckFight');
    if (SFX.stopArmyCheer) SFX.stopArmyCheer();
  }
  II.audio.stopBed('march');
  endBattleHud();
  // Tier unlocks pop up again on the map (in battle they wait for the result card).
  window._accumulateBattleTierUnlocks = false;
  // (the field stays on the screen as it was left till the map under it is drawn: battlePassage)
  battlePassage.back(() => {
    if (typeof showPendingSettlementOnCampaign === 'function') showPendingSettlementOnCampaign(BACK_CARD_MS);   // (once the field is off the screen: the card's first drawing had held its going up)
    if (II.charges) II.charges.endMet();   // a town retaken: its ending now (events-charges.js)
    setTimeout(drainAfterBattle, BACK_CARD_MS + 300);     // the pop-ups that came meanwhile (random-events.js)
    if (II.battleMode && II.battleMode.afterBattle) II.battleMode.afterBattle();   // (a slow 3D battle on a phone: 2D offered, once)
  }, () => {
    if (II.scene && II.scene.clearCache) II.scene.clearCache();   // the battle's pictures go with it (P7)
    if (II.battleRender) II.battleRender.release();
  });
  document.getElementById('btn-endturn').disabled     = false;
  // Ensure game is always fully visible when back in campaign
  document.getElementById('game').style.opacity = '1';
  G.phase = 'campaign';
  if (II.audio && II.audio.music) II.audio.music.playCampaign();
  if (typeof clearBattleOmenHud === 'function') clearBattleOmenHud();
  refresh();
}

// ── The map and the battle, one into the other (the user, 2026-12-25: "we also need to look at the transition in between all these").
// They lie one over the other (layout.css), the battle on top. In: the map stays, its last picture still, till the battle has something to
// show, and the battle comes up over it; it had been a cut, often to the bare dark ground for half a second. Back: the field stays as it
// was left till the map has drawn under it, and goes; it had been a dip to black that lasted as long as the map took. The fades are the
// compositor's (.is-coming, .is-going). Shared by the land's, the sea's and the storm's battles.
const battlePassage = (() => {
  const FADE_MS = 420, IN_MAX_MS = 1300, BACK_MAX_MS = 1500, LAND_MAX_MS = 700, CALM_MS = 50;   // (the longest either is waited for; a frame on time)
  let run = 0, going = false;
  // what a battle's view lets go of last, its picture: kept while the field still stands on the screen, else let go at once
  const kept = [];
  const flush = () => { kept.splice(0).forEach(f => { try { f(); } catch (e) { console.warn('a battle let go', e); } }); };
  const keep = end => { kept.push(end); setTimeout(() => { if (!going) flush(); }, 0); };
  const areas = () => [document.getElementById('maparea'), document.getElementById('battlearea')];
  // two frames in a row on time, and `ready`: the page has caught up with what it was given to draw
  const calm = (ready, most) => new Promise(done => {
    const t0 = performance.now(); let last = t0, good = 0;
    requestAnimationFrame(function step() {
      const t = performance.now(); good = t - last <= CALM_MS ? good + 1 : 0; last = t;
      if ((good >= 2 && ready()) || t - t0 > most) done(); else requestAnimationFrame(step);
    });
  });
  function into() {
    const n = ++run, [map, field] = areas();
    going = false; flush();
    field.style.display = 'block';
    field.classList.remove('is-going', 'is-gone');
    if (window._sandboxMode || !map || map.style.display === 'none') { if (map) map.style.display = 'none'; return; }
    field.classList.add('is-coming');
    calm(() => true, IN_MAX_MS).then(() => {
      if (n !== run) return;
      field.classList.add('is-here');
      setTimeout(() => { if (n !== run) return; field.classList.remove('is-coming', 'is-here'); map.style.display = 'none'; }, FADE_MS + 40);
    });
  }
  // seen: as the map comes up; gone: once the field is off the screen
  function back(seen, gone) {
    const n = ++run, [map, field] = areas(), body = document.body.classList, M = II.map3d;
    going = true;
    map.style.display = 'block';
    field.classList.remove('is-coming', 'is-here');
    field.classList.add('is-going');
    let drawn = 0; const stop = M && M.inUse && M.inUse() && M.onFrame ? M.onFrame(() => { drawn++; }) : null;
    // (what the battle changed laid out under the field's last picture too — a town's new borders, the names, its land in the new colours —:
    // it had come in the very frames the field went in, 12 late ones on the user's laptop, 2026-12-26)
    calm(() => !stop || drawn >= 2, BACK_MAX_MS).then(() => { if (n !== run || !stop || !M.landIn) return null; M.followNow(); return M.landIn(LAND_MAX_MS); }).then(() => {
      if (typeof stop === 'function') stop();
      if (n !== run) return;                             // (another battle is on already)
      body.remove('battle-fullscreen');
      seen();
      field.classList.add('is-gone');
      setTimeout(() => { if (n !== run) return; field.style.display = 'none'; field.classList.remove('is-going', 'is-gone'); going = false; flush(); gone(); }, FADE_MS + 40);
    });
  }
  return { into, back, keep, flush };
})();

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.battle = Object.assign(II.battle || {}, {
  start:            startBattle,
  showResult:       showBattleResultCard,
  hideResult:       hideBattleResultCard,
  returnToCampaign: returnToCampaign,
  passage: battlePassage,
  setFormation:     setFormation,
  hud: {
    open: openBattleHud,
    sync: syncBattleHud,
    log:  battleHudLog,
    end:  endBattleHud,
    paused: setBattlePaused,
    effects: setBattleHudEffects,
    rally: setBattleHudRally,
    stratagems: setBattleHudStratagems,
    foeStratagems: setBattleHudFoeStratagems,
    multFx: battleHudMultFx,
    terrainFx: battleHudTerrainFx,
    fxChips: _hudFxChips,
    seaFx: battleHudSeaFx,
    terrain: setBattleHudTerrain,
    result: renderBattleResultCard,
    bandHeight: battleHudBandHeight,
    keepOut: battleHudKeepOut,
  },
});
