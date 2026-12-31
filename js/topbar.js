// ── 4. TOPBAR UI ─────────────────────────────────────────────────────────────

// A line in the chronicle (js/chronicle.js) and the message bar.
// type: '' (plain), 'go' (good), 'wa' (warning), 'ev' (an event), 'ba' (bad); kind, when the caller
// knows it: 'war' | 'realm' | 'diplomacy' | 'world' (otherwise the chronicle reads it from the words).
function log(message, type = '', kind) {
  if (II.chronicle && II.chronicle.add) II.chronicle.add(message, type, kind);
  _hint(message, type === 'wa' || type === 'ba');
}

// A hint about the controls or a choice still to make ("Scroll to zoom in…", "Choose a region…"): the
// message bar only — it is not something that happened, so it stays out of the chronicle. II.topbar.hint.
function _hint(message, flash = true) {
  const mb = document.getElementById('msgbar');
  if (!mb) return;
  mb.textContent = message;
  if (flash) _flashOnPhone(mb);
}

// On the phone the message bar stays hidden (a pill always over the map), but what the player's own tap brought —
// a refusal, a hint — shows there for a moment (bug list P1), and fades (mobile.css #msgbar.is-flash).
let _tapAt = -1e9, _flashT = 0;
// (not End Turn's tap, nor Begin's: the turn's own lines — its upkeep, the AI's news, the wars a campaign opens with — are not what the tap brought)
document.addEventListener('pointerdown', e => {
  if (e.target && e.target.closest && e.target.closest('#btn-endturn, #idle-warning-modal, .fd-begin')) return;
  _tapAt = performance.now();
}, true);
function _flashOnPhone(mb) {
  if (!document.body.classList.contains('is-touch-build') || performance.now() - _tapAt > 1000) return;
  mb.classList.add('is-flash');
  clearTimeout(_flashT);
  _flashT = setTimeout(() => mb.classList.remove('is-flash'), 2600);
}

/** A hint for as long as a choice is open: what the bar said before comes back when the function it returns is called
 *  (unless something else was said meanwhile). II.topbar.hintWhile. */
function _hintWhile(message) {
  const mb = document.getElementById('msgbar'), was = mb ? mb.textContent : '';
  _hint(message);
  return () => { if (mb && mb.textContent === message) mb.textContent = was; };
}

// Whose realm: the player's medallion (II.heraldry) and name, as the faction screen shows
// them (intro.js FACTION_TABS); redrawn only when the player's faction changes.
let _realmKey = null;
function _syncRealm() {
  const key = II.utils.playerKey();
  if (key === _realmKey) return;
  _realmKey = key;
  const tab = (typeof FACTION_TABS !== 'undefined') ? FACTION_TABS.find(t => t.id === key) : null;
  const medal = document.getElementById('tb-medal');
  const name  = document.getElementById('tb-realm-name');
  if (medal) medal.innerHTML = II.heraldry ? II.heraldry.medal(key) : '';
  if (name) name.textContent = tab ? tab.name : II.flavour.playerName();
  _queueFit();
}

// A meter under a figure fills to pct (topbar.css .tb-meter reads --fill).
function _meter(id, pct) {
  const el = document.getElementById(id);
  if (el) el.style.setProperty('--fill', Math.max(0, Math.min(100, pct)) + '%');
}

// Refreshes all stat displays in the top navigation bar
function updateTopbar() {
  if (window.politics && typeof politics.ensurePoliticsState === 'function') politics.ensurePoliticsState();
  markIncomeDirty();   // income has many inputs, and not all of them mark it: a refresh recounts
  _syncRealm();
  document.getElementById('t-turn').textContent    = II.edition.turnLabel(G.turn);
  const gEl = document.getElementById('t-gold');
  if (gEl) {
    gEl.textContent = G.gold.toLocaleString();
    gEl.classList.toggle('is-neg', G.gold < 0);
  }
  // Provinces, and a meter toward the win
  const owned = countOwnedProvinces(II.utils.playerKey());
  document.getElementById('t-reg').textContent     = owned;
  const winEl = document.getElementById('t-winreg');
  if (winEl) winEl.textContent = WIN_REGIONS;
  _meter('t-reg-meter', 100 * owned / WIN_REGIONS);
  document.getElementById('t-season').textContent  = II.utils.dateOf(G.turn).label;
  // The season's icon (and its colour, topbar.css [data-season])
  const _sIcon = document.getElementById('t-season-icon');
  if (_sIcon) {
    _sIcon.textContent = '';
    _sIcon.dataset.season = season() || 'Spring';
  }
  // Income, as the treasury's trend line
  const incomeEl = document.getElementById('t-income');
  if (incomeEl) {
    const gross = calculateTotalIncome();
    const upkeep = typeof sumPlayerArmyUpkeepGold === 'function' ? sumPlayerArmyUpkeepGold() : 0;
    const net = gross - upkeep;
    const incSign = net >= 0 ? '+' : '';
    incomeEl.textContent = incSign + net;
    const line = document.getElementById('t-income-line');
    if (line) line.classList.toggle('is-neg', net < 0);
  }
  // Unrest: amber past 30, red past 60
  const uEl   = document.getElementById('t-unrest');
  const uStat = document.getElementById('tstat-unrest');
  if (uEl) {
    uEl.textContent = G.unrest;
    _meter('t-unrest-meter', G.unrest);
    if (uStat) {
      uStat.classList.toggle('is-danger', G.unrest > 60);
      uStat.classList.toggle('is-warn', G.unrest > 30 && G.unrest <= 60);
    }
  }
  // War exhaustion: amber past 20
  const wEl   = document.getElementById('t-exhaust');
  const wStat = document.getElementById('tstat-exhaust');
  if (wEl) {
    wEl.textContent = G.warExhaustion;
    _meter('t-exhaust-meter', G.warExhaustion);
    if (wStat) wStat.classList.toggle('is-warn', G.warExhaustion > 20);
  }
  // Influence: what asking a power costs, and what it grows by (diplomacy-v3.md §11.1)
  const infEl = document.getElementById('t-influence');
  if (infEl) {
    infEl.textContent = Math.floor(II.diplomacy.influence());
    const gain = document.getElementById('t-influence-gain');
    if (gain) gain.textContent = _signed(II.diplomacy.influenceIncome().total);
  }

  const chip = document.getElementById('treasury-strain-chip');
  const banner = document.getElementById('treasury-strain-banner');
  if (typeof treasuryStrain === 'function' && chip && banner) {
    const s = treasuryStrain(G.gold);
    if (G.gold < 0 && s.tier > 0) {
      chip.hidden = false;
      chip.textContent = s.label;
      chip.dataset.tier = s.tier;
      const morPct = Math.round((1 - s.moraleMult) * 100);
      const atkPct = Math.round((1 - s.attackMult) * 100);
      const lines = [
        'TIER ' + s.tier + ' — ' + String(s.label).toUpperCase() + ' (gold: ' + G.gold + ')',
        '· Army morale −' + morPct + '%',
      ];
      if (atkPct > 0) lines.push('· Attack damage −' + atkPct + '%');
      lines.push('· Unrest +' + s.unrestPerTurn + '/turn');
      if (!s.canRecruit) lines.push('· Recruitment blocked');
      if (s.disbandChance > 0) lines.push('· Armies may lose a stack each turn (' + Math.round(s.disbandChance * 100) + '%/army)');
      chip.title = lines.join('\n');
    } else {
      chip.hidden = true;
      chip.textContent = '';
      chip.title = '';
    }
    if (G.gold < 0 && s.tier >= 2) {
      banner.hidden = false;
      const morPct = Math.round((1 - s.moraleMult) * 100);
      const atkPct = Math.round((1 - s.attackMult) * 100);
      let html = '<span class="tsb-icon roman-ico roman-ico--warn" aria-hidden="true"></span><span class="tsb-main"><strong>TREASURY ' + String(s.label).toUpperCase()
        + '</strong> (' + G.gold + ' Au) — Tier ' + s.tier + '</span>';
      html += '<span class="tsb-sub">Armies fight at −' + morPct + '% morale' + (atkPct > 0 ? ' and −' + atkPct + '% attack' : '') + '.';
      if (!s.canRecruit) html += ' Recruitment blocked until the treasury is positive.';
      if (s.disbandChance > 0) html += ' At collapse, armies may disband stacks each turn.';
      html += '</span>';
      banner.innerHTML = html;
    } else {
      banner.hidden = true;
      banner.innerHTML = '';
    }
  }
  // The topbar steps down under the strain banner (topbar.css body.treasury-strained).
  if (typeof treasuryStrain === 'function') {
    document.body.classList.toggle('treasury-strained', G.gold < 0 && treasuryStrain(G.gold).tier >= 2);
  }
  if (window.politicsUi && typeof politicsUi.syncTopbar === 'function') politicsUi.syncTopbar();
  _queueFit();
}

// ── The figures' tips: provinces, unrest and war exhaustion, as the treasury's income ──
// Made here into each figure (the bar's markup in index / mobile / campaign-sandbox stays as it
// is) and filled when it is pointed at; mobile-ui.js opens any .tstat--tip on a tap. Rows say what
// moves the figure next turn; a ladder below shows what each threshold does, the ones passed lit.
const _UNREST_STEPS = [
  { at: 40, does: ['Bad events likelier'] },                   // random-events.js: bad events × 1.5 (> 40)
  { at: 45, does: ['Disorder builds'] },                       // events-crises.js: the Unrest crisis's meter rises (> 45)
  { at: 70, does: ['Cities may revolt'] },                     // ai.js maybeRomanRebellionFromUnrest (> 70)
];
const _EXHAUST_STEPS = [
  { at: 30, does: ['Cities grow slower', 'Subjects restless', 'Foes grow bolder'] },   // province.js, diplomacy.js, ai.js (> 30)
  { at: 40, does: ['Building +1 turn'] },                                              // province.js tickConstructionEndOfTurn (> 40)
];
const _signed = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v);
const _tipRow = (k, v, kind, note) => '<div class="tb-tip__row"><span>' + k + (note ? '<span class="tb-tip__note">' + note + '</span>' : '')
  + '</span><span' + (kind ? ' class="tb-tip__v--' + kind + '"' : '') + '>' + v + '</span></div>';
// A rise in unrest or war exhaustion is the bad way.
const _tipMoves = rows => rows.map(r => _tipRow(r.label, _signed(r.value), r.value > 0 ? 'neg' : 'pos')).join('');
const _tipTotal = (k, delta) => '<div class="tb-tip__row tb-tip__total' + (delta > 0 ? ' tb-tip__total--neg' : '') + '"><span>' + k + '</span><span>' + _signed(delta) + '</span></div>';
function _tipSteps(v, steps) {
  const reached = s => s.from ? v >= s.at : v > s.at;
  const next = steps.findIndex(s => !reached(s));
  return '<div class="tb-tip__steps">' + steps.map((s, i) => '<div class="tb-tip__step' + (reached(s) ? ' is-reached' : i === next ? ' is-next' : '') + '">'
    + '<b>' + s.at + '</b><span>' + s.does.join('<br>') + '</span></div>').join('') + '</div>';
}

// Provinces: held, held through subjects, overextension, and the capitals of the provinces partly taken.
function _provincesTip() {
  const me = II.utils.playerKey(), S = (G.diplomacy && G.diplomacy.subjects) || {}, from = II.romanization.overextensionFrom;
  let held = 0, subjects = 0;
  const part = [];
  Object.values(PROVINCE_GROUPS).forEach(p => {
    const cap = R(p.capitalId);
    if (!cap) return;
    if (cap.owner === me) { held++; return; }
    if (S[cap.owner] && S[cap.owner].liege === me) { subjects++; return; }
    const mine = p.cityIds.filter(id => { const r = R(id); return r && r.owner === me; }).length;
    if (mine) part.push({ p, cap, mine });
  });
  const past = held + subjects - from;
  let h = _tipRow('Held', held) + (subjects ? _tipRow('Through subjects', subjects) : '')
    + _tipRow('Overextension', past > 0 ? past + ' past ' + from : 'from ' + (from + 1), past > 0 ? 'neg' : 'note');
  if (part.length) {
    part.sort((a, b) => b.mine / b.p.cityIds.length - a.mine / a.p.cityIds.length || a.p.cityIds.length - b.p.cityIds.length);
    h += '<div class="tb-tip__sub">Capitals to take</div>'
      + part.slice(0, 3).map(x => _tipRow(x.p.name, x.cap.name, '', x.mine + '/' + x.p.cityIds.length)).join('');
  }
  return h;
}

// War exhaustion: next turn's change and its ladder (the income it costs is the treasury's tip's).
function _exhaustTipBody() {
  const f = II.endturn.warExhaustionForecast();
  return (f.rows.length > 1 ? _tipMoves(f.rows) : '') + _tipTotal('Next turn', f.delta) + _tipSteps(G.warExhaustion || 0, _EXHAUST_STEPS);
}

// Unrest: next turn's change line by line, its ladder — and on the phone, which shows no war
// exhaustion figure, war exhaustion's under it (mobile.css).
function _unrestTip() {
  const f = II.romanization.unrestForecast();
  return _tipMoves(f.rows) + _tipTotal('Next turn', f.delta) + _tipSteps(G.unrest || 0, _UNREST_STEPS)
    + '<div class="tb-tip__part--exhaust"><div class="tb-tip__sub">War exhaustion · ' + (G.warExhaustion || 0) + '%</div>' + _exhaustTipBody() + '</div>';
}

function _statTip(statId, ico, title, fill) {
  const stat = document.getElementById(statId);
  if (!stat) return;
  stat.classList.add('tstat--tip');
  stat.removeAttribute('title');
  const tip = document.createElement('div');
  tip.className = 'tb-tip tb-tip--wide';
  tip.hidden = true;
  tip.innerHTML = '<div class="tb-tip__title"><span class="tb-tip__ico roman-ico roman-ico--' + ico + '" aria-hidden="true"></span>' + title + '</div>'
    + '<div class="tb-tip__rows"></div>';
  stat.appendChild(tip);
  stat.addEventListener('mouseenter', () => { tip.lastChild.innerHTML = fill(); tip.hidden = false; });
  stat.addEventListener('mouseleave', () => { tip.hidden = true; });
}
_statTip('tstat-regions', 'vexillum', 'Provinces', _provincesTip);
_statTip('tstat-unrest', 'torch', 'Unrest', _unrestTip);
_statTip('tstat-exhaust', 'scutum', 'War exhaustion', _exhaustTipBody);
// Influence: what it grows by next turn, under your people's word for it (diplomacy-v3.md §11.1).
function _influenceTip() {
  const title = document.querySelector('#tstat-influence .tb-tip__title');
  if (title && title.lastChild) title.lastChild.textContent = II.diplomacy.influenceWord();
  const inc = II.diplomacy.influenceIncome();
  return inc.rows.map(r => _tipRow(r.label, _signed(r.n), 'pos')).join('')
    + '<div class="tb-tip__row tb-tip__total"><span>Next turn</span><span>' + _signed(inc.total) + '</span></div>'
    + _tipRow('Holds at most', DIPLOMACY_CONSTANTS.influence.cap, 'note');
}
_statTip('tstat-influence', 'laurus', 'Influence', _influenceTip);

/** A figure's breakdown opened from elsewhere (the Crisis tab's links, crisis-panel.md), as pointing at it opens it;
 *  the next click or tap anywhere else shuts it. `statId`: 'treasury-stat', 'tstat-unrest', … */
function _showTip(statId) {
  const stat = document.getElementById(statId), tip = stat && stat.querySelector('.tb-tip');
  if (!tip) return;
  stat.dispatchEvent(new MouseEvent('mouseenter'));
  const shut = e => {
    if (stat.contains(e.target)) return;
    tip.hidden = true;
    document.removeEventListener('pointerdown', shut, true);
  };
  setTimeout(() => document.addEventListener('pointerdown', shut, true), 0);
}

// When the two pills would meet (a narrow window, a large UI scale), the orders drop
// their words and keep their glyphs (topbar.css #topbar.is-cramped); still meeting, both
// pills close up (.is-tight); and past that they are drawn smaller, by what is missing
// (--tb-squeeze). Nothing they show is dropped. Measured at most once a frame.
let _fitQueued = false;
function _queueFit() {
  if (_fitQueued) return;
  _fitQueued = true;
  requestAnimationFrame(() => { _fitQueued = false; _fitTopbar(); });
}
function _fitTopbar() {
  const bar = document.getElementById('topbar');
  const left = bar && bar.querySelector('.topbar-left');
  const right = bar && bar.querySelector('.topbar-right');
  if (!left || !right) return;
  const GAP = 12;
  const over = () => left.getBoundingClientRect().right + GAP > right.getBoundingClientRect().left;
  bar.classList.remove('is-cramped', 'is-tight', 'is-squeezed');
  if (over()) bar.classList.add('is-cramped');
  if (over()) bar.classList.add('is-tight');
  if (over()) {
    const room = bar.getBoundingClientRect().width - GAP, want = left.getBoundingClientRect().width + right.getBoundingClientRect().width;
    if (room > 0 && want > 0) {
      bar.style.setProperty('--tb-squeeze', String(Math.floor(room / want * 100) / 100));
      bar.classList.add('is-squeezed');
    }
  }
  if (II.alerts && II.alerts.fit) II.alerts.fit();     // the rail hangs under the left pill, as wide as it
}
window.addEventListener('resize', _queueFit);

// Settings → "Topbar buttons: Glyphs only": the orders keep their glyphs in bronze plates
// and drop their words. Remembered per browser.
const _GLYPHS_KEY = 'ii_topbar_glyphs';
function topbarGlyphsOnly() { return document.body.classList.contains('tb-glyphs-only'); }
function setTopbarGlyphsOnly(on) {
  document.body.classList.toggle('tb-glyphs-only', !!on);
  try { localStorage.setItem(_GLYPHS_KEY, on ? '1' : '0'); } catch (e) {}
  _queueFit();
}
try { if (localStorage.getItem(_GLYPHS_KEY) === '1') document.body.classList.add('tb-glyphs-only'); } catch (e) {}

/** Something waits behind an order (a .tb-order's id): its glyph on a coin (topbar.css) — 'act', it needs you now;
 *  'ready', something to take; '' nothing. II.topbar.wants. */
function _wants(id, tone) {
  const btn = document.getElementById(id);
  if (!btn) return;
  if (tone) btn.dataset.wants = tone; else delete btn.dataset.wants;
}

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.topbar = Object.assign(II.topbar || {}, {
  update: updateTopbar,
  fit: _queueFit,
  glyphsOnly: topbarGlyphsOnly,
  setGlyphsOnly: setTopbarGlyphsOnly,
  hint: _hint,
  hintWhile: _hintWhile,
  showTip: _showTip,
  wants: _wants,
});
