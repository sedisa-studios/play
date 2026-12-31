// ── AI Turn Replay (ai-turn-replay feature) ──────────────────────────────────
// Post-hoc visual sequencer: after runAI() collects events into _aiReplayQueue,
// this module groups them by faction and plays them back one card at a time,
// panning the map to each event's location. When done (or skipped), the map glides back to the
// view you ended the turn on, and the onComplete callback supplied by endturn.js
// (_afterAiTurnSequence) is called.

let _active = false;
let _paused = false;
let _timer = null;
let _cards = [];
let _idx = 0;
let _onComplete = null;
let _fast = false;
let _skipped = false;
let _deciding = false;   // a town of yours attacked: its card waits for Fight or Auto-resolve (live-defence.js)
let _homeView = null;    // the view you ended the turn on (map-view.js), glided back to when the replay ends
let _coming = false;     // the turn has ended and its replay is on its way (endturn.js makes the coming turn's scenes first)
const _DELAY_NORMAL = 5000;
const _DELAY_FAST = 500;
// The player's, kept on the device: the speed last picked, and what is shown (Settings › Game › Turn replay).
const _KEY_FAST = 'ii_replay_fast', _KEY_SHOW = 'ii_replay_show', _SHOWS = ['all', 'near', 'off'];
function _read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function _write(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
/** 'all', 'near' (what touches your land, your subjects' or your wars) or 'off' (an attack on you alone, which waits for your answer). */
function _show() { const v = _read(_KEY_SHOW); return _SHOWS.includes(v) ? v : 'all'; }

// ── Event label text ─────────────────────────────────────────────────────────

function _eventLabel(ev) {
  const fd = (typeof FACTION_DATA !== 'undefined') ? FACTION_DATA : {};
  switch (ev.type) {
    case 'conquest': {
      const prevName = (fd[ev.prevOwner] && fd[ev.prevOwner].name) || ev.prevOwner || '?';
      return 'Captured ' + (ev.regionName || ev.regionId) + ' (from ' + prevName + ')';
    }
    case 'muster':
      return 'Raised host at ' + (ev.regionName || ev.regionId);
    case 'march':
      return 'Host marched to ' + (ev.toName || ev.toId || '?');
    case 'repelled':
      return 'Attack on ' + (ev.regionName || ev.regionId) + ' repelled';
    case 'assault':   // on a town of yours, fought or decided when its card shows (live-defence.js); your fleet, a landing (§22)
      if (ev.sea) return 'Attacks your fleet in ' + (ev.regionName || ev.regionId) + (ev.outcome === 'held' ? ' — beaten off' : ev.outcome === 'taken' ? ' — your fleet beaten' : '');
      return (ev.landing ? 'Lands at ' : 'Attacks ') + (ev.regionName || ev.regionId) + (ev.outcome === 'held' ? ' — held' : ev.outcome === 'taken' ? ' — taken' : '');
    case 'war_declared':
      return 'War declared on ' + II.flavour.playerName();
    // ── Diplomacy cards (diplomacy-refinement R6) ──
    case 'clientage': {
      const mn = (fd[ev.minorId] && fd[ev.minorId].name) || ev.minorId || '?';
      return 'Subjugated ' + _diploThe(mn, ev.minorId) + ' as a client state';
    }
    case 'fvf_war': {
      const on = (fd[ev.otherId] && fd[ev.otherId].name) || ev.otherId || '?';
      return 'Declared war on ' + on;
    }
    case 'fvf_peace': {
      const on = (fd[ev.otherId] && fd[ev.otherId].name) || ev.otherId || '?';
      return 'Signed peace with ' + on;
    }
    case 'ultimatum':
      return 'Issued an ultimatum to ' + II.flavour.playerName();
    case 'peace_plea':
      return 'Sued ' + II.flavour.playerName() + ' for peace';
    case 'peace_demand':
      return 'Dictated peace terms to ' + II.flavour.playerName();
    default:
      return ev.regionName || ev.type || '';
  }
}

// Each line's glyph (roman-symbols.css), before its words.
const _EV_GLYPH = { conquest: 'gladii', muster: 'vexillum', march: 'via', repelled: 'scutum', war_declared: 'fulmen', clientage: 'capitolium',
  fvf_war: 'fulmen', fvf_peace: 'laurus', ultimatum: 'volumen', peace_plea: 'laurus', peace_demand: 'volumen' };
function _eventGlyph(ev) {
  if (ev.type === 'assault') return ev.sea ? 'navis' : ev.landing ? 'ancora' : 'gladius';
  return _EV_GLYPH[ev.type] || '';
}

// Diplomacy events are not geographic — they bypass the fog gate (like
// war_declared always has) but respect a KNOWLEDGE gate instead: the player
// only hears about powers they have actually met.
const _DIPLO_EV = { war_declared: 1, clientage: 1, fvf_war: 1, fvf_peace: 1,
  ultimatum: 1, peace_plea: 1, peace_demand: 1 };
const _FACES_YOU = { war_declared: 1, ultimatum: 1, peace_plea: 1, peace_demand: 1 };   // (said to you: always known)
function _evMet(id) {
  return !!id && II.diplomacy.met(id);
}

/** What is near you, for the 'near' replay: lands (yours, your subjects' and those beside them) and powers (who holds
 *  them, and whoever you are at war or allied with). */
function _nearYou() {
  const me = II.utils.playerKey(), D = G.diplomacy || {}, S = D.subjects || {}, F = D.factions || {};
  const lands = new Set(), powers = new Set();
  G.regions.forEach(r => {
    if (r.isSea || !r.owner || (r.owner !== me && !(S[r.owner] && S[r.owner].liege === me))) return;
    lands.add(String(r.id));
    adj(r.id).forEach(id => lands.add(String(id)));
  });
  lands.forEach(id => { const r = R(id); if (r && r.owner) powers.add(r.owner); });
  Object.keys(F).forEach(id => { if (F[id] && (F[id].state === 'war' || F[id].state === 'alliance')) powers.add(id); });
  return { lands, powers, me };
}
function _isNear(ev, near) {
  if (_DIPLO_EV[ev.type]) return _FACES_YOU[ev.type] || [ev.fid, ev.otherId, ev.minorId].some(id => id && near.powers.has(id));
  return ev.type === 'assault' || ev.prevOwner === near.me || ev.targetOwner === near.me
    || near.lands.has(String(ev.type === 'march' ? ev.toId : ev.regionId));
}

// ── Build faction cards from raw queue ───────────────────────────────────────
// Groups events by fid, filters to factions with at least one notable event,
// picks the best focal region for the camera.

function _buildCards(queue) {
  if (!queue || !queue.length) return [];
  const fd = (typeof FACTION_DATA !== 'undefined') ? FACTION_DATA : {};

  // Fog of war: don't narrate (or pan to) AI actions in uncharted lands.
  // War declarations are diplomatic, not geographic — they always show.
  const _fogOn = !!(window._fogEnabled && window._fogVisCache);
  const _lit = id => !_fogOn || id == null || window._fogVisCache.has(id);

  const show = _show(), near = show === 'near' ? _nearYou() : null;
  const byFaction = new Map();
  for (const ev of queue) {
    if (!ev || !ev.fid) continue;
    if (show === 'off' && ev.type !== 'assault') continue;
    if (near && !_isNear(ev, near)) continue;
    if (_DIPLO_EV[ev.type]) {
      // Knowledge gate (R6): player-facing events always show; world events
      // (spheres, FvF wars/peaces) only if the player has met a participant.
      if (!_FACES_YOU[ev.type] && !_evMet(ev.fid) && !_evMet(ev.otherId)) continue;
    } else {
      const focusId = ev.type === 'march' ? (ev.toId || null) : (ev.regionId || null);
      if (!_lit(focusId)) continue;
    }
    if (!byFaction.has(ev.fid)) byFaction.set(ev.fid, []);
    byFaction.get(ev.fid).push(ev);
  }

  const cards = [];
  byFaction.forEach(function (events, fid) {
    const notable = events.some(function (e) {
      if (e.type === 'conquest' || e.type === 'war_declared' || e.type === 'muster' || e.type === 'assault') return true;
      if (_DIPLO_EV[e.type]) return true;             // R6: diplomacy is news
      // Only surface repelled attacks on Rome — AI-vs-AI failed attacks are noise.
      if (e.type === 'repelled' && e.targetOwner === II.utils.playerKey()) return true;
      return false;
    });
    if (!notable) return;

    const fdata = fd[fid] || null;
    if (!fdata) return;

    // Best focal: an attack on a town of yours (its card waits there) > last conquest > last repelled
    // > last march > last muster
    const priority = ['assault', 'conquest', 'repelled', 'march', 'muster', 'war_declared'];
    let focal = null;
    for (const ptype of priority) {
      const found = events.slice().reverse().find(function (e) { return e.type === ptype && e.fx != null; });
      if (found) { focal = found; break; }
    }

    // Drop AI-vs-AI repelled (noise); deduplicate march destinations.
    const seen = new Set();
    const deduped = events.filter(function (e) {
      if (e.type === 'repelled' && e.targetOwner !== II.utils.playerKey()) return false;
      if (e.type !== 'march') return true;
      const key = e.toId || e.toName;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    cards.push({ fid, fdata, events: deduped, focal });
  });

  return cards;
}

// ── Overlay DOM ───────────────────────────────────────────────────────────────

function _createOverlay() {
  const existing = document.getElementById('ai-replay-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'ai-replay-overlay';

  overlay.innerHTML =
    '<div id="ai-replay-card">' +
      '<div id="ai-replay-header">' +
        '<span id="ai-replay-faction-name"></span>' +
        '<span class="ai-replay-label">Enemy Turn</span>' +
      '</div>' +
      '<ul id="ai-replay-events"></ul>' +
      '<div id="ai-replay-footer">' +
        '<span id="ai-replay-progress"></span>' +
        '<button id="ai-replay-fast-btn" type="button">' + (_fast ? 'Normal' : 'Fast') + '</button>' +
        '<button id="ai-replay-pause-btn" type="button">Pause</button>' +
        // (the key only where there is a keyboard: the phone build has none — bug list P2)
        '<button id="ai-replay-skip-btn" type="button">' + (document.body.classList.contains('is-touch-build') ? 'Skip' : 'Skip (Esc)') + '</button>' +
        '<button id="ai-replay-next-btn" type="button">Next →</button>' +
      '</div>' +
    '</div>';

  document.body.appendChild(overlay);

  document.getElementById('ai-replay-skip-btn').addEventListener('click', function () { skip(); });
  document.getElementById('ai-replay-next-btn').addEventListener('click', function () { _advance(); });
  document.getElementById('ai-replay-fast-btn').addEventListener('click', function () {
    _fast = !_fast;
    _write(_KEY_FAST, _fast ? '1' : '0');
    this.textContent = _fast ? 'Normal' : 'Fast';
    if (!_paused && _timer) {
      clearTimeout(_timer);
      _timer = setTimeout(_advance, _fast ? _DELAY_FAST : _DELAY_NORMAL);
    }
  });
  document.getElementById('ai-replay-pause-btn').addEventListener('click', function () { _togglePause(); });
}

function _togglePause() {
  if (_deciding) return;
  _paused = !_paused;
  const btn = document.getElementById('ai-replay-pause-btn');
  if (_paused) {
    clearTimeout(_timer);
    _timer = null;
    if (btn) btn.textContent = 'Resume';
  } else {
    if (btn) btn.textContent = 'Pause';
    _timer = setTimeout(_advance, _fast ? _DELAY_FAST : _DELAY_NORMAL);
  }
}

// ── Show one card ─────────────────────────────────────────────────────────────

/** Whose turn this is, to you: an ally's plea isn't an enemy's. */
function _turnWord(fid) {
  const D = G.diplomacy, sub = D && D.subjects && D.subjects[fid], f = D && D.factions && D.factions[fid];
  if (sub && sub.liege === II.utils.playerKey()) return sub.type === 'vassal' ? 'Vassal’s Turn' : 'Client’s Turn';
  if (f && f.state === 'alliance') return 'Ally’s Turn';
  return f && f.state === 'war' ? 'Enemy Turn' : 'Their Turn';
}

function _showCard(i) {
  const card = _cards[i];
  if (!card) { _finish(); return; }

  const cardEl = document.getElementById('ai-replay-card');
  if (!cardEl) return;

  // Faction name + left-border accent colour
  const nameEl = document.getElementById('ai-replay-faction-name');
  if (nameEl) nameEl.textContent = card.fdata.name;
  const kindEl = cardEl.querySelector('.ai-replay-label');
  if (kindEl) kindEl.textContent = _turnWord(card.fid);
  const accentColor = card.fdata.light || card.fdata.border || '#c8a040';
  cardEl.style.borderLeftColor = accentColor;
  if (nameEl) nameEl.style.color = accentColor;

  // Progress counter
  const progEl = document.getElementById('ai-replay-progress');
  if (progEl) progEl.textContent = (i + 1) + ' / ' + _cards.length;

  _renderEvents(card);

  // Pan map to focal region
  if (card.focal && card.focal.fx != null && card.focal.fy != null && II.map && II.map.view && II.map.view()) {
    II.map.centreOn({ fx: card.focal.fx, fy: card.focal.fy });
  }
  // the next card's place, or the way home, made ready while this one is read
  const next = _cards.slice(i + 1).find(function (c) { return c.focal && c.focal.fx != null; });
  if (II.map && II.map.ahead) II.map.ahead(next ? { fx: next.focal.fx, fy: next.focal.fy } : _homeView);
  // repaint: the map rings this faction's battles (map-war.js, current())
  if (typeof drawMap === 'function') drawMap();

  // Slide in
  requestAnimationFrame(function () {
    cardEl.classList.add('is-visible');
  });

  // A town of yours attacked: the replay waits on its defence card.
  const assault = _nextAssault(card);
  if (assault) { _decide(card, assault); return; }
  _timer = setTimeout(_advance, _fast ? _DELAY_FAST : _DELAY_NORMAL);
}

function _renderEvents(card) {
  const listEl = document.getElementById('ai-replay-events');
  if (!listEl) return;
  listEl.innerHTML = '';
  card.events.forEach(function (ev) {
    const li = document.createElement('li');
    const g = _eventGlyph(ev);
    if (g) { const ico = document.createElement('span'); ico.className = 'roman-ico roman-ico--' + g + ' ai-replay-ev__ico'; ico.setAttribute('aria-hidden', 'true'); li.appendChild(ico); }
    li.appendChild(document.createTextNode(_eventLabel(ev)));
    if (ev.type === 'conquest' || ev.type === 'war_declared' || (ev.type === 'assault' && ev.outcome !== 'held')) li.className = 'ai-replay-ev--urgent';
    else if (ev.type === 'repelled' || ev.type === 'assault') li.className = 'ai-replay-ev--repelled';
    listEl.appendChild(li);
  });
}

// ── A town of yours attacked (live-defence.js) ────────────────────────────────
// The card stops at it: the town's chip grows into its defence card (Fight / Auto-resolve), the replay's
// own buttons step back until it is decided, then the card plays on.

function _nextAssault(card) {
  if (!(window.II && II.liveDefence)) return null;
  return card.events.find(function (e) { return e.type === 'assault' && !e.outcome; }) || null;
}

function _decide(card, ev) {
  _deciding = true;
  const cardEl = document.getElementById('ai-replay-card');
  if (cardEl) cardEl.classList.add('is-deciding');
  II.liveDefence.offer(ev.pending, function (held) {
    ev.outcome = held === true ? 'held' : held === false ? 'taken' : 'gone';
    _deciding = false;
    if (cardEl) cardEl.classList.remove('is-deciding');
    if (!_active) return;
    _renderEvents(card);
    const next = _nextAssault(card);
    if (next) { _decide(card, next); return; }
    _timer = setTimeout(_advance, _fast ? _DELAY_FAST : _DELAY_NORMAL);
  });
}

// ── Advance / finish ──────────────────────────────────────────────────────────

function _goHome() {
  const v = _homeView;
  if (II.map && II.map.ahead) II.map.ahead(null);
  _homeView = null;
  if (v && G.phase === 'campaign') II.map.glideTo(v);
}

function _advance() {
  if (_deciding) return;   // a defence card waits on its answer
  // Manually advancing always unpauses
  _paused = false;
  const pauseBtn = document.getElementById('ai-replay-pause-btn');
  if (pauseBtn) pauseBtn.textContent = 'Pause';

  clearTimeout(_timer);
  _timer = null;
  const cardEl = document.getElementById('ai-replay-card');
  if (cardEl) cardEl.classList.remove('is-visible');

  _idx++;
  _showSoon(180);   // Small pause for the slide-out before showing next
}

// The card at _idx, in ms (past the last: the end). One wait at a time: Next or Skip pressed again inside it had shown a card
// twice, or let the replay end with an attack's defence card just opening in it: gone with the replay, its battle still waited
// and no turn could end (2026-12-25).
let _soon = null;
function _showSoon(ms) {
  clearTimeout(_soon);
  _soon = setTimeout(function () { if (_active) _showCard(_idx); }, ms);
}

function _finish() {
  clearTimeout(_timer);
  _timer = null;
  _active = false;

  document.removeEventListener('keydown', _keyHandler);

  const overlay = document.getElementById('ai-replay-overlay');
  if (overlay) overlay.remove();
  if (typeof drawMap === 'function') drawMap();   // the ring comes off
  // a battle at a town of yours no card showed: decided now (live-defence.js)
  if (window.II && II.liveDefence) { try { II.liveDefence.settleRest(); } catch (e) { console.error('settleRest', e); } }   // (a throw: the turn goes on)
  if (window.II && II.support) II.support.newRound();   // the AI's round over: yours (armies-support.js)
  _goHome();

  if (typeof _onComplete === 'function') {
    const cb = _onComplete;
    _onComplete = null;
    cb();
  }
}

function _keyHandler(e) {
  if (!_active) return;
  if (e.key === 'Escape') { e.preventDefault(); skip(); return; }
  if (e.key === ' ') { e.preventDefault(); _togglePause(); return; }
  if (e.key === 'ArrowRight') { e.preventDefault(); _advance(); }
}

// ── Public API ────────────────────────────────────────────────────────────────

function start(queue, onComplete) {
  _coming = false;
  _onComplete = onComplete || null;
  _cards = _buildCards(queue || []);
  _idx = 0;
  _fast = _read(_KEY_FAST) === '1';
  _paused = false;
  _skipped = false;

  if (!_cards.length) {
    // Nothing notable happened — skip straight to Chronicle
    if (window.II && II.liveDefence) { try { II.liveDefence.settleRest(); } catch (e) { console.error('settleRest', e); } }   // (a throw: the turn goes on)
    if (window.II && II.support) II.support.newRound();
    if (typeof _onComplete === 'function') {
      const cb = _onComplete;
      _onComplete = null;
      cb();
    }
    return;
  }

  _active = true;
  _homeView = II.map.view();
  _createOverlay();
  document.addEventListener('keydown', _keyHandler);
  // Brief delay so the overlay is in the DOM before the first card slides in
  _showSoon(40);
}

function skip() {
  if (_deciding) return;
  // Never past a town of yours attacked: on to the next card that waits on one (live-defence.js), the one about to show with them.
  const at = _cards.findIndex(function (c, i) { return i >= _idx && _nextAssault(c); });
  if (at >= 0) {
    clearTimeout(_timer);
    _timer = null;
    const el = document.getElementById('ai-replay-card');
    if (el) el.classList.remove('is-visible');
    _idx = at;
    _showSoon(180);
    return;
  }
  clearTimeout(_soon);
  clearTimeout(_timer);
  _timer = null;
  _active = false;
  _skipped = true;
  document.removeEventListener('keydown', _keyHandler);
  const cardEl = document.getElementById('ai-replay-card');
  if (cardEl) cardEl.classList.remove('is-visible');
  if (typeof drawMap === 'function') drawMap();   // the ring comes off
  if (window.II && II.support) II.support.newRound();
  _goHome();
  setTimeout(function () {
    const overlay = document.getElementById('ai-replay-overlay');
    if (overlay) overlay.remove();
    if (typeof _onComplete === 'function') {
      const cb = _onComplete;
      _onComplete = null;
      cb();
    }
  }, 180);
}

/** A load in the middle of it (endturn.js): the replay stops where it is and nothing of its end runs — its waiting
 *  battles and the turn's start are the old campaign's (bug list W4). */
function cancel() {
  clearTimeout(_soon);
  clearTimeout(_timer);
  _timer = null;
  _active = false; _coming = false; _deciding = false; _onComplete = null;
  if (II.map && II.map.ahead) II.map.ahead(null);
  document.removeEventListener('keydown', _keyHandler);
  const overlay = document.getElementById('ai-replay-overlay');
  if (overlay) overlay.remove();
}

II.aiReplay = Object.assign(II.aiReplay || {}, {
  start,
  skip,
  cancel,
  // The faction on the card showing (the map rings its battles this round), or null.
  current: () => ((_active && _cards[_idx]) ? _cards[_idx].fid : null),
  // Is a replay running (the living map holds the AI's moves until their card)?
  active: () => _active,
  // Was the last replay skipped (the living map then lands what it held, playing nothing)?
  skipped: () => _skipped,
  // Is a replay on its way (the turn ended, its scenes still being made)? The living map holds the AI's moves for it.
  coming: () => _coming,
  expect: on => { _coming = on !== false; },
  show: _show,
  setShow: v => _write(_KEY_SHOW, v),
});
