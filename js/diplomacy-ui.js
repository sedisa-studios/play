// ── DIPLOMACY — the panel ────────────────────────────────────────────────────
// Campaign UI rework, the nav-panels slice (docs/features/Implemented/campaign-ui-rework.md, "Slice — nav
// panels"). Diplomacy left Strategy for a panel of its own, opened from its own topbar order:
//   Powers  — the great powers, one selected, its dossier (here);
//   Clients — the minors you hold or could take (diplomacy-ui-clients.js).
// The answers the turn waits for sit above both tabs. The envoys are sent from where they would
// serve. Every rule is behind a ? (II.help), never printed on the panel. The engine is diplomacy.js /
// diplomacy-subjects.js and actions.js's doDiplomacyAction; this file only reads and routes.
// The gates and labels below (diploCanAct, _diploActionsFor, _DIPLO_ACT_META, diploIntelLevel)
// moved here from sidebar.js and stay globals. II.diplomacyUi.
// ─────────────────────────────────────────────────────────────────────────────

// The great powers of the date the campaign opened at, in FACTION_DATA's order.
const DIPLO_FACTION_IDS = [];
const _diploPowersOfDate = () => DIPLO_FACTION_IDS.splice(0, DIPLO_FACTION_IDS.length, ...Object.keys(FACTION_DATA).filter(f => !FACTION_DATA[f].independent));
_diploPowersOfDate();
II.startDates.onChange(_diploPowersOfDate);

function diploEsc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function diploCountProvinces(fid) {
  const owned = G.regions.filter(r => r.owner === fid);
  return new Set(owned.map(r => r.province || r.id)).size;
}

function diploCountMilitary(fid) {
  return G.regions
    .filter(r => r.owner === fid)
    .reduce((s, r) => s + (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0), 0);
}

function diploCountArmies(fid) {
  return Object.values(G.armies || {}).filter(a => {
    const h = a && a.homeRegionId ? R(a.homeRegionId) : null;
    return h && h.owner === fid;
  }).length;
}

if (typeof window._diploSelectedFaction === 'undefined') window._diploSelectedFaction = null;

window.selectDiplomacyFaction = function (fid) {
  window._diploSelectedFaction = fid;
  updateFactionList();
};

function _diploFac(fid) {
  if (typeof ensureDiplomacyState === 'function' &&
      !(G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[fid])) {
    ensureDiplomacyState();
  }
  return (G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions[fid] : null;
}
const _DIPLO_INTEL_TIERS = [
  { key: 'unmet',    label: 'Unmet',    hint: 'You have never made contact — only what the map itself shows.' },
  { key: 'contact',  label: 'Contact',  hint: 'Border their land or go to war to read their strength.' },
  { key: 'presence', label: 'Presence', hint: 'Sign a pact or send a spy to read their treasury.' },
  { key: 'embassy',  label: 'Embassy',  hint: 'A standing agreement or a live spy report — their books are open to you.' },
];

/** 0 unmet · 1 contact · 2 presence · 3 embassy. Derived, never stored. */
function diploIntelLevel(fid) {
  if (!fid || fid === II.utils.playerKey()) return 3;
  const f = _diploFac(fid);
  if (!f || !f.contact) return 0;

  // Embassy — a standing agreement, or eyes inside one of their cities.
  if (['nap', 'trade', 'alliance', 'vassal'].indexOf(f.state) >= 0) return 3;
  if (G.aiPacts && G.aiPacts[fid]) return 3;
  const S = (G.diplomacy && G.diplomacy.subjects) || {};
  if (S[fid] && S[fid].liege === II.utils.playerKey()) return 3;
  if (G.intel) {
    for (const r of G.regions) {
      if (r && r.owner === fid && G.intel[r.id] !== undefined) return 3;
    }
  }

  // Presence — at war, or your territory touches theirs.
  if (f.state === 'war') return 2;
  if (typeof adj === 'function') {
    for (const r of G.regions) {
      if (!r || r.owner !== fid || r.isSea) continue;
      if (adj(r.id).some(nId => { const n = R(nId); return n && n.owner === II.utils.playerKey(); })) return 2;
    }
  }
  return 1;
}
window.diploIntelLevel = diploIntelLevel;

function diploStateMeta(f) {
  if (!f || !f.contact) return { key: 'distant', label: 'Distant', icon: '\u{1F5FA}' };
  switch (f.state) {
    case 'war':      return { key: 'war',      label: 'At War',    icon: '⚔' };
    case 'truce':    return { key: 'truce',    label: 'Truce',     icon: '\u{1F54A}' };
    case 'nap':      return { key: 'nap',      label: 'NAP',       icon: '\u{1F91D}' };
    case 'trade':    return { key: 'trade',    label: 'Trade',     icon: '\u{1FA99}' };
    case 'alliance': return { key: 'alliance', label: 'Alliance',  icon: '\u{1F6E1}' };
    case 'vassal':   return { key: 'vassal',   label: 'Vassal',    icon: '⚜' };
    case 'cold_war': return { key: 'coldwar',  label: 'Cold War',  icon: '❄' };
    default:         return { key: 'peace',    label: 'Peace',     icon: '⚖' };
  }
}
const _DIPLO_ACT_META = {
  tribute:               { label: 'Tribute',               cost: '80 Au'  },
  nap:                   { label: 'Non-Aggression',        cost: ''       },   // its price in Influence (diplomacy-v3.md §11.1)
  trade:                 { label: 'Trade',                 cost: ''       },
  end_trade:             { label: 'End Trade',             cost: ''       },
  alliance:              { label: 'Alliance',              cost: ''       },
  bond:                  { label: 'Bond',                  cost: ''       },   // its words your people's (II.flavour.t('bond'))
  share_maps:            { label: 'Share Maps',            cost: ''       },
  declare_war:           { label: 'Declare War',           cost: ''       },
  negotiate_peace:       { label: 'Negotiate Peace',       cost: ''       },
  request_passage:       { label: 'Request Passage',       cost: ''       },
  demand_tribute:        { label: 'Demand Tribute',        cost: ''       },
  call_to_arms:          { label: 'Call to Arms',          cost: ''       },
  break_alliance:        { label: 'Break Alliance',        cost: ''       },
  strike:                { label: 'Pay to Strike',         cost: ''       },   // its price by their size (diplomacy-v3.md §12.8)
};
function _diploActionsFor(f) {
  if (!f || !f.contact) return [];
  const st = f.state;
  if (st === 'war') return ['negotiate_peace', 'demand_tribute'];
  if (st === 'vassal') return ['tribute'];   // release/placate live in the subject panel
  // A bond and shared maps, once a power: offered until done (diplomacy-v3.md §11).
  const once = [].concat(f.bond ? [] : ['bond'], f.mapsShared ? [] : ['share_maps']);
  // While you are at war, gold for them to strike your enemy (§12.8).
  const strike = diploWarsOf(II.utils.playerKey()).length ? ['strike'] : [];
  if (st === 'alliance') return ['call_to_arms', 'break_alliance', 'tribute'].concat(once, f.trade ? ['end_trade'] : []);
  if (st === 'trade') return ['tribute', 'alliance'].concat(strike, once, ['end_trade', 'declare_war']);
  if (st === 'nap') return ['tribute', 'trade'].concat(strike, once);
  if (st === 'truce') return ['tribute'].concat(strike);
  return ['tribute', 'nap', 'trade', 'alliance'].concat(strike, once, ['request_passage', 'demand_tribute', 'declare_war']);
}
function diploCanAct(fid, action) {
  const f = _diploFac(fid);
  if (!f) return { ok: false, why: 'No record' };
  const op = f.opinion || 0, st = f.state, gold = G.gold;
  const blocked = (st === 'nap' || st === 'trade' || st === 'alliance' || st === 'truce');
  switch (action) {
    case 'tribute': {
      const cool = II.diplomacy.tributeCooldown(fid);
      if (cool.blocked) return { ok: false, why: 'Tribute sent — again in ' + cool.turnsLeft + 't' };
      return gold >= 80 ? { ok: true } : { ok: false, why: 'Need 80 Au' };
    }
    case 'nap':
      if (st === 'war') return { ok: false, why: 'End the war first' };
      if (blocked) return { ok: false, why: 'An agreement is already active' };
      if (op <= -20) return { ok: false, why: 'Opinion too low (> −20)' };
      return II.diplomacy.canSpendInfluence('nap');
    case 'trade':
      if (st === 'war') return { ok: false, why: 'End the war first' };
      if (st !== 'peace' && st !== 'cold_war' && st !== 'nap') return { ok: false, why: 'An agreement is already active' };
      if (op <= 10) return { ok: false, why: 'Opinion too low (> 10)' };
      return { ok: true };
    case 'end_trade':
      return f.trade ? { ok: true } : { ok: false, why: 'No trade' };
    case 'alliance':
      if (st === 'war') return { ok: false, why: 'End the war first' };
      if (blocked && st !== 'trade') return { ok: false, why: 'An agreement is already active' };
      if (op <= 60) return { ok: false, why: 'Opinion must exceed 60' };
      return II.diplomacy.canSpendInfluence('alliance');
    case 'bond':
      return II.diplomacy.canBond(fid);
    case 'share_maps':
      return II.diplomacy.canShareMaps(fid);
    case 'declare_war':
      if (!f.contact) return { ok: false, why: 'Not met' };
      if (st === 'war') return { ok: false, why: 'Already at war' };
      if (blocked && st !== 'trade') return { ok: false, why: 'Break the standing agreement first' };   // a trade ends with it
      return { ok: true };
    case 'negotiate_peace':
      return st === 'war' ? { ok: true } : { ok: false, why: 'Not at war' };
    case 'request_passage': {
      if (st === 'war' || st === 'truce') return { ok: false, why: 'Not while hostile' };
      if (st === 'nap') return { ok: false, why: 'The pact bars foreign armies' };
      if (st === 'alliance' || st === 'trade' || st === 'vassal') return { ok: false, why: 'You already hold transit rights' };
      if (f.militaryAccess && ((G.turn || 1) < f.militaryAccess.expiresTurn)) {
        return { ok: false, why: 'Passage already granted (' + (f.militaryAccess.expiresTurn - (G.turn || 1)) + 't left)' };
      }
      if (f._passageRefusedUntil && (G.turn || 1) < f._passageRefusedUntil) return { ok: false, why: 'Refused · ' + (f._passageRefusedUntil - (G.turn || 1)) + 't' };
      if (op < 20) return { ok: false, why: 'Opinion must be 20 or better' };
      const ch = (typeof diploPassageChance === 'function') ? diploPassageChance(fid) : 0;
      return { ok: true, why: ch >= 1 ? 'They will grant it freely' : 'Likely to grant passage (' + Math.round(ch * 100) + '%)' };
    }
    case 'demand_tribute': {
      const cool = (typeof diploTributeDemandCooldown === 'function')
        ? diploTributeDemandCooldown(fid) : { blocked: false, turnsLeft: 0 };
      if (cool.blocked) {
        return { ok: false, why: 'Already extracted — ' + cool.turnsLeft + 't left' };
      }
      const rs = (typeof _diploStr === 'function') ? _diploStr(II.utils.playerKey()) : 0;
      const fs = (typeof _diploStr === 'function') ? _diploStr(fid) : 1;
      if (II.diplomacy.tributeDemandSum(fid) < 1) return { ok: false, why: 'Their treasury is empty' };   // (C15)
      // R8: make the one-off nature legible — tribute is NOT subjugation.
      return (rs > fs * 2 && op < 0)
        ? { ok: true, why: 'One-off extortion — gold now, no lasting bond' }
        : { ok: false, why: 'Need 2× their strength and negative opinion' };
    }
    case 'call_to_arms': {
      const cc = II.diplomacy.callToArmsChance(fid);
      return cc.chance ? { ok: true, chance: cc.chance } : { ok: false, why: cc.why };
    }
    case 'break_alliance':
      return st === 'alliance' ? { ok: true } : { ok: false, why: 'Not allied' };
    case 'strike':
      return II.diplomacy.canStrike(fid);
  }
  return { ok: false, why: '' };
}

// ── the panel's words and pictures ─────────────────────────────────────────────

const _dipIco = (g, cls) => '<span class="roman-ico roman-ico--' + g + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
const _dipName = fid => diploEsc(String((FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid).replace(/^(Kingdom|Empire) of /i, ''));
/** A faction's colours as the custom properties every row and card reads. */
const _dipColours = fid => {
  const fd = FACTION_DATA[fid] || {};
  return 'style="--fc:' + (fd.border || '#8b6914') + ';--fl:' + (fd.light || '#f0d060') + '"';
};
/** Its medallion (II.heraldry); a seal in its colour for one without ('neutral'). */
function _dipMedal(fid, cls) {
  const m = II.heraldry ? II.heraldry.medal(fid, 'dip-medal' + (cls ? ' ' + cls : '')) : '';
  if (m) return m;
  return '<span class="dip-seal' + (cls ? ' ' + cls : '') + '" ' + _dipColours(fid) + '>' + _dipIco('vexillum') + '</span>';
}
const _dipKey = (title, aside, help) => '<div class="dip-k"><span>' + title + (help || '') + '</span>' + (aside || '') + '</div>';
const _dipSigned = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
const _DIP_STATE_GLYPH = { war: 'gladii', coldwar: 'torch', peace: 'libra', truce: 'libra', nap: 'scutum', trade: 'nummi', alliance: 'vexillum', vassal: 'capitolium', distant: 'charta' };
const _DIP_VERB_GLYPH = { tribute: 'aureus', nap: 'scutum', trade: 'nummi', alliance: 'vexillum', call_to_arms: 'gladii', declare_war: 'gladii', negotiate_peace: 'laurus',
  request_passage: 'equus', demand_tribute: 'libra', break_alliance: 'torch', end_trade: 'nummi', bond: 'diadema', share_maps: 'circinus', strike: 'aureus' };
/** Your aggressive expansion beside the hostile pips (diplomacy-v3.md §12): the two peoples you have alarmed most,
 *  the rest and the rules behind the ?. */
function _dipAggression() {
  const k = (typeof DIPLOMACY_CONSTANTS !== 'undefined' && DIPLOMACY_CONSTANTS.ae) || {};
  const rows = II.diplomacy.aeRows();
  if (!rows.length) return '';
  const turnsPer = v => Math.round(1 / v);
  const shown = rows.slice(0, 2).map(r => diploEsc(r.word) + ' <b>' + r.value + '</b>').join(' · ');
  const rest = rows.length > 2 ? ' Also: ' + rows.slice(2).map(r => r.word + ' ' + r.value).join(', ') + '.' : '';
  return '<span class="dip-coal">' + _dipIco('fulmen') + 'Aggression ' + shown
    + _dipHelp('What your conquests make the powers fear, kept by the people you take from, 0–100 each.' + rest + ' A town taken +' + k.town
      + ', a war declared +' + k.declare + ' (+' + k.declareNoCause + ' with no cause), a client made +' + k.client + ', a vassal +' + k.vassal
      + '; a truce broken +' + k.truceBroken + ', an alliance or a bond broken +' + k.allianceBroken + ', and those oaths count with everyone. '
      + 'Each fades a point every ' + turnsPer(k.fadePeace) + ' turns at peace, every ' + turnsPer(k.fadeWar) + ' at war. A power takes its own people\'s '
      + 'share to heart, its neighbours\' by half, the rest hardly at all; and it borders you, twice as much.', 'Aggression') + '</span>';
}
/** A price in Influence, as a verb's cost: its glyph and the number (diplomacy-v3.md §11.1). */
const _dipInf = n => _dipIco('laurus') + n;
const _dipOpinionWord = op => op <= -50 ? 'hostile' : op <= -15 ? 'cold' : op >= 50 ? 'warm' : 'neutral';

/** The engine's reason a verb is barred, in the few words a button has room for. (diploCanAct keeps
 *  its own sentences: the foreign city's briefing prints them.) */
const _DIP_WHY = [
  [/^Need (\d+) (.+)$/, 'need $1 $2'],             // Au, or Influence in your people's word
  [/^End the war first$|^Already at war$/, 'at war'],
  [/^An agreement is already active$|^Break the standing agreement first$/, 'a pact stands'],
  [/^Opinion too low \(> (−?\d+)\)$|^Opinion must exceed (\d+)$/, (m, a, b) => 'opinion over ' + (a || b)],
  [/^Opinion must be (\d+) or better$/, 'opinion $1+'],
  [/^Need 2× their strength and negative opinion$/, '2× them, opinion below 0'],
  [/^Already extracted — (\d+)t left$/, 'again in $1t'],
  [/^Tribute sent — again in (\d+)t$/, 'again in $1t'],
  [/^Passage already granted \((\d+)t left\)$/, 'granted · $1t'],
  [/^Not while hostile$/, 'hostile'],
  [/^The pact bars foreign armies$/, 'the pact bars it'],
  [/^You already hold transit rights$/, 'you have transit'],
];
function _dipWhy(why) {
  for (const [re, to] of _DIP_WHY) if (re.test(why)) return why.replace(re, to);
  return why;
}
/** A verb: its glyph and name; its cost, or — when barred — why, in a few words under the name. */
function _dipVerb(label, o) {
  return '<button type="button" class="dip-btn' + (o.go ? ' dip-btn--go' : '') + (o.red ? ' dip-btn--red' : '') + (o.quiet ? ' dip-btn--quiet' : '')
    + '"' + (o.off ? ' disabled' : '') + (o.data || '') + '>' + (o.g ? _dipIco(o.g) : '')
    + '<span>' + label + (o.why ? '<small>' + diploEsc(o.why) + '</small>' : '') + '</span>'
    + (o.cost ? '<em>' + o.cost + '</em>' : '') + '</button>';
}
/** A bar 0–100 (`tick` marks a threshold on it). */
function _dipMeter(pct, cls, tick) {
  return '<span class="dip-meter' + (cls ? ' ' + cls : '') + '" style="--fill:' + Math.max(0, Math.min(100, Math.round(pct))) + '%'
    + (tick != null ? ';--tick:' + Math.max(0, Math.min(100, tick)) + '%' : '') + '"><i></i>' + (tick != null ? '<b></b>' : '') + '</span>';
}
/** Opinion −100…+100 as a bar from the middle: green to the right, red to the left. */
function _dipOpinionBar(op) {
  const w = Math.min(50, Math.abs(op) / 2), l = op < 0 ? 50 - w : 50;
  return '<span class="dip-op" title="Opinion ' + _dipSigned(Math.round(op)) + '"><i class="' + (op < 0 ? 'dip-neg' : 'dip-pos') + '" style="--l:' + l + '%;--w:' + w + '%"></i></span>';
}
/** Them against you on one bar — the attack order's tug-of-war: your share in gold, theirs in their colour. */
function _dipTug(label, glyph, you, them, themText) {
  if (them == null) {
    return '<div class="dip-tug is-unknown"><span class="dip-tug__k">' + _dipIco(glyph) + label + '</span><span class="dip-tug__bar"></span><span class="dip-tug__v">?</span></div>';
  }
  const pct = Math.round(100 * you / Math.max(1, you + them));
  return '<div class="dip-tug"><span class="dip-tug__k">' + _dipIco(glyph) + label + '</span>'
    + '<span class="dip-tug__bar" style="--you:' + pct + '%"><i></i><b></b></span><span class="dip-tug__v">' + themText + '</span></div>';
}
const _dipHelp = (html, label) => (window.II && II.help && II.help.mark) ? II.help.mark(html, label) : '';

// ── the answers the turn waits for ─────────────────────────────────────────────

/** Every unanswered event, answerable in place, in the sender's colour. The Diplomacy order's
 *  badge counts exactly this list. The message itself is behind its ?. */
function _diploAnswersHtml() {
  // (on the Clients tab a subject's request waits on its own sheet, diplomacy-ui-sheet.js)
  const own = ev => _diploTab === 'clients' && diploSubjectsOf(II.utils.playerKey()).indexOf(ev.factionId) >= 0;
  const q = ((G.diplomacy && Array.isArray(G.diplomacy.pending)) ? G.diplomacy.pending : []).filter(ev => !own(ev));
  if (!q.length) return '';
  const row = ev => {
    const fid = ev.factionId;
    const lapsed = typeof diploEventLapse === 'function' ? diploEventLapse(ev) : '';
    const head = (fid ? _dipMedal(fid, 'dip-medal--sm') : _dipIco('libra', 'dip-answer__g'))
      + '<div class="dip-answer__t"><b>' + diploEsc(ev.title || '') + (lapsed ? '' : _dipHelp(diploEsc(ev.text || ''), 'The message')) + '</b></div>';
    const colours = fid ? ' ' + _dipColours(fid) : '';
    if (lapsed) return '<div class="dip-answer is-lapsed"' + colours + '>' + head + '<span class="dip-answer__w">lapsed · ' + diploEsc(lapsed) + '</span></div>';
    const bar = typeof diploEventBar === 'function' ? diploEventBar(ev) : '';
    return '<div class="dip-answer"' + colours + '>' + head + '<div class="dip-answer__acts">'
      + _dipVerb(diploEsc(ev.yesLabel || 'Accept'), { go: true, off: !!bar, why: bar, data: ' data-act="answer" data-ev="' + diploEsc(ev.id) + '" data-yes="1"' })
      + _dipVerb(diploEsc(ev.noLabel || 'Decline'), { quiet: true, data: ' data-act="answer" data-ev="' + diploEsc(ev.id) + '" data-yes="0"' })
      + '</div></div>';
  };
  const shown = window._diploAnswersAll ? q : q.slice(0, 3);
  return shown.map(row).join('')
    + (q.length > shown.length ? '<button type="button" class="dip-sort" data-act="answers-all">+' + (q.length - shown.length) + ' more ›</button>' : '');
}

/** Answer a queued event from the panel rather than the popup. */
window.diploAnswerPendingUI = function (evId, accepted) {
  if (typeof diploResolveEvent !== 'function') return;
  if (!diploResolveEvent(evId, accepted)) return;
  if (typeof refresh === 'function') refresh();
  else updateFactionList();
};

// ── Powers: the list ──────────────────────────────────────────────────────────

// Ordering is a view preference — it belongs on window, not in G, so it never reaches a save.
const _DIPLO_SORTS = [
  { key: 'strength', label: 'strength' },
  { key: 'opinion',  label: 'opinion' },
  { key: 'state',    label: 'standing' },
  { key: 'name',     label: 'name' },
];
window._diploSort = window._diploSort || 'strength';
window.diploCycleSort = function () {
  const i = _DIPLO_SORTS.findIndex(s => s.key === window._diploSort);
  window._diploSort = _DIPLO_SORTS[(i + 1) % _DIPLO_SORTS.length].key;
  updateFactionList();
};
// War first, then the rest of the ladder — "standing" means how dangerous this
// relationship is right now, which is the order you want when several are hot.
const _DIPLO_STATE_RANK = { war: 0, cold_war: 1, neutral: 2, peace: 2, truce: 3, nap: 4, trade: 5, alliance: 6, vassal: 7 };

/** The great powers still on the map, met ones sorted, unmet ones apart. */
function _diploPowers() {
  const pk = II.utils.playerKey();
  const strength = {};
  for (const r of G.regions) {
    if (!r || r.isSea) continue;
    strength[r.owner] = (strength[r.owner] || 0) + (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0);
  }
  const live = DIPLO_FACTION_IDS.filter(id => id !== pk && strength[id] != null);
  const rows = live.map(fid => ({ fid, f: _diploFac(fid), mil: strength[fid] }));
  const met = rows.filter(x => x.f && x.f.contact), unmet = rows.filter(x => !(x.f && x.f.contact));
  const known = x => (diploIntelLevel(x.fid) >= 2 ? x.mil : -1);
  const s = window._diploSort;
  met.sort((a, b) => {
    if (s === 'opinion') return (a.f.opinion || 0) - (b.f.opinion || 0);
    if (s === 'state') {
      const rk = x => _DIPLO_STATE_RANK[x.f.state] != null ? _DIPLO_STATE_RANK[x.f.state] : 2;
      return (rk(a) - rk(b)) || (known(b) - known(a));
    }
    if (s === 'name') return String(FACTION_DATA[a.fid].name).localeCompare(String(FACTION_DATA[b.fid].name));
    return known(b) - known(a);
  });
  const fallen = DIPLO_FACTION_IDS.filter(id => id !== pk && strength[id] == null && _diploFac(id) && _diploFac(id).contact && _diploFac(id).fallen);
  return { met, unmet, fallen };
}

function _diploListHtml(P, sel) {
  const turn = G.turn || 1;
  const envoys = (G.diplomacy && G.diplomacy.envoys) || {};
  const posted = {};
  Object.keys(envoys).forEach(id => { const e = envoys[id]; if (e && e.postedTo) posted[e.postedTo] = e; });
  // diploCheckCoalition() fires at three hostile powers — at war with you, or opinion −50 or worse.
  const hostile = P.met.filter(x => x.f.state === 'war' || (x.f.opinion || 0) <= -50).length;
  const sort = _DIPLO_SORTS.find(x => x.key === window._diploSort) || _DIPLO_SORTS[0];
  const corps = (II.diplomacyUi && II.diplomacyUi.corpsHtml) ? II.diplomacyUi.corpsHtml() : '';

  // A coalition against you (diplomacy-v3.md §12.4): its leader and how many follow it; else the hostile pips.
  const C = II.diplomacy.coalition();
  const coal = C
    ? '<span class="dip-coal is-hot">' + _dipIco('torch') + 'Coalition · ' + _dipName(C.leader) + (C.members.length > 1 ? ' +' + (C.members.length - 1) : '')
      + _dipHelp('Led by ' + _dipName(C.leader) + ', with ' + C.members.filter(m => m !== C.leader).map(_dipName).join(', ') + '. '
        + (C.stage === 'war' ? 'They fight you as one war: peace with the leader ends it for all.' : 'Their demand is sent: meet it and they part; defy it and they march together.'), 'Coalition') + '</span>'
    : '<span class="dip-coal' + (hostile >= 3 ? ' is-hot' : '') + '">' + _dipIco('torch') + 'Coalition'
      + '<span class="dip-pips">' + [0, 1, 2].map(i => '<i' + (i < hostile ? ' class="is-on"' : '') + '></i>').join('') + '</span>'
      + _dipHelp('Powers hostile to you: at war with you, or at opinion −50 or worse. When three of them, each wary of your conquests (−10 or worse) '
        + 'and bound to you by no pact, are hostile at once, they league together: their leader makes a demand, and if you defy it, they go to war as one.', 'Coalition') + '</span>';
  let html = '<div class="dip-pows__hd">' + coal
    + _dipAggression() + corps + '</div>'
    + '<button type="button" class="dip-sort" data-act="sort">sort: ' + sort.label + ' ›</button>';

  html += P.met.map(({ fid, f }) => {
    const sm = diploStateMeta(f);
    const left = (typeof f.stateUntil === 'number' && ['truce', 'nap', 'trade'].indexOf(f.state) >= 0) ? Math.max(0, f.stateUntil - turn) : null;
    const cb = (typeof diploActiveCB === 'function') ? diploActiveCB(fid) : null;
    return '<button type="button" class="dip-pow' + (fid === sel ? ' is-on' : '') + '" data-act="select" data-fid="' + fid + '" ' + _dipColours(fid) + '>'
      + _dipMedal(fid)
      + '<span class="dip-pow__id"><b>' + _dipName(fid) + '</b>'
      + '<span class="dip-state dip-state--' + sm.key + '">' + _dipIco(_DIP_STATE_GLYPH[sm.key] || 'libra') + sm.label + (left != null ? ' · ' + left + 't' : '')
      + (cb && f.state !== 'war' ? '<i class="dip-pow__mark" title="You hold a casus belli">' + _dipIco('gladius') + '</i>' : '')
      + (C && C.members.indexOf(fid) >= 0 ? '<i class="dip-pow__mark" title="In the coalition against you">' + _dipIco('torch') + '</i>' : '')
      + (posted[fid] ? '<i class="dip-pow__mark" title="' + diploEsc(posted[fid].name) + ' attends this court">' + _dipIco('caduceus') + '</i>' : '')
      + '</span></span>'
      + _dipOpinionBar(Math.round(f.opinion || 0))
      + '</button>';
  }).join('');

  if (P.unmet.length) {
    html += '<div class="dip-unmet"><span>Not yet met</span>' + P.unmet.map(({ fid }) =>
      '<button type="button" class="' + (fid === sel ? 'is-on' : '') + '" data-act="select" data-fid="' + fid + '" title="' + _dipName(fid) + '">' + _dipMedal(fid) + '</button>').join('')
      + '</div>';
  }
  if (P.fallen.length) {
    html += '<div class="dip-unmet dip-fallen"><span>Fallen</span>' + P.fallen.map(fid => {
      const line = _dipName(fid) + ' fell on turn ' + _diploFac(fid).fallen;
      return '<button type="button" data-act="fallen" data-line="' + diploEsc(line) + '" title="' + diploEsc(line) + '">' + _dipMedal(fid) + '</button>';
    }).join('') + '</div>';
  }
  if (!P.met.length && !P.unmet.length) html += '<div class="dip-none">No great power left on the map.</div>';
  return html;
}

// ── Powers: the dossier ──────────────────────────────────────────────────────

/** The terms a peace may carry, in order, with what each comes to here. */
function _diploTerms(fid) {
  const clients = (typeof diploSubjectsOf === 'function') ? diploSubjectsOf(fid) : [];
  const allowed = diploPeaceTermsFor(fid);
  const cap = II.diplomacy.cedableCapital(fid);
  // A Protection war: every term returns what they took from your client (diploRestoreDue); the white peace is that
  // return, and a plain one walks away without it.
  const wards = [...new Set(II.diplomacy.restoreDue(fid).map(b => b.ward))];
  return [
    wards.length ? { id: 'white', g: 'scutum', label: 'Restore ' + (wards.length === 1 ? _dipName(wards[0]) : 'their towns'), sub: 'white peace' }
      : { id: 'white',      g: 'scutum',     label: 'White peace',      sub: 'as things stand' },
    { id: 'walk_away',      g: 'scutum',     label: 'White peace',      sub: 'nothing returned' },
    { id: 'reparations',    g: 'aureus',     label: 'Reparations',      sub: '+' + diploReparationsGold(fid) + ' Au' },
    { id: 'cede',           g: 'vexillum',   label: 'Cede a town',      sub: 'a border town' },
    { id: 'cede_capital',   g: 'arx',        label: 'Cede their capital', sub: cap ? cap.name : '', none: !cap },
    { id: 'release_client', g: 'libra',      label: 'Release a client', sub: 'freed from their sphere', none: !clients.length },
    { id: 'vassalize',      g: 'capitolium', label: 'Vassalize',        sub: 'they become your subject' },
  ].filter(t => !t.none && allowed.indexOf(t.id === 'cede_capital' ? 'cede' : t.id) >= 0).map(t => Object.assign(t, { cost: diploPeaceTermCost(fid, t.id) }));
}
/** What the terms do at home: a white peace one way, any gains another. Once each, under the rows. */
function _diploPeaceAtHome(terms) {
  if (!window.politics || !politics.deedWords) return '';
  const line = (k, kinds) => { const w = politics.deedWords(kinds); return w ? '<div><i>' + k + '</i>' + w + '</div>' : ''; };
  const has = id => terms.some(t => t.id === id);
  return '<div class="dip-terms__home">'
    + (has('white') || has('walk_away') ? line('White peace', 'peaceWhite') : '')
    + (terms.some(t => t.id !== 'white' && t.id !== 'walk_away' && t.id !== 'vassalize') ? line('With gains', 'peaceGains') : '')
    + (has('vassalize') ? line('Vassalage', ['peaceGains', 'subjectGained']) : '')
    + '</div>';
}
/** Negotiate Peace: over the one peace engine (diploWarScore / diploPeaceTermCost / diploOfferPeaceTerms);
 *  a row's cost is its mark on the war card's bar. */
function _diploPeaceTermsHtml(fid) {
  const terms = _diploTerms(fid);
  if (!terms.length) return '';
  const score = diploWarScore(fid);
  const clients = (typeof diploSubjectsOf === 'function') ? diploSubjectsOf(fid) : [];
  const cedeOpts = II.diplomacy.cedableTowns(fid)
    .map(r => '<option value="' + r.id + '">' + diploEsc(r.name) + '</option>').join('');
  const clientOpts = clients.map(c => '<option value="' + c + '">' + diploEsc((FACTION_DATA[c] && FACTION_DATA[c].name) || c) + '</option>').join('');
  const rows = terms.map(t => {
    const noTown = t.id === 'cede' && !cedeOpts;
    const ok = score >= t.cost && !noTown;
    const pick = t.id === 'cede' && cedeOpts ? '<select id="diplo-cede-region" class="dip-select">' + cedeOpts + '</select>'
      : t.id === 'release_client' ? '<select id="diplo-client-release" class="dip-select">' + clientOpts + '</select>' : '';
    return '<div class="dip-term' + (ok ? '' : ' is-off') + '">' + _dipIco(t.g)
      + '<div class="dip-term__t"><b>' + t.label + '</b><span>' + (noTown ? 'no border town' : t.sub) + '</span>' + pick + '</div>'
      + '<button type="button" class="dip-btn' + (ok ? ' dip-btn--go' : ' dip-btn--quiet') + '"' + (ok ? ' onclick="diploApplyPeaceTermUI(\'' + fid + '\',\'' + t.id + '\')"' : ' disabled') + '><span>Offer</span></button>'
      + '</div>';
  }).join('');
  const separate = terms.filter(t => t.id !== 'walk_away').length < 3;
  // What a Protection war gives back, by people: once, above the terms.
  const back = II.diplomacy.restoreDue(fid), by = {};
  back.forEach(b => { (by[b.ward] = by[b.ward] || []).push(diploEsc(b.r.name)); });
  const backLine = back.length ? '<div class="dip-terms__home">' + Object.keys(by).map(w => '<div><i>Back to ' + _dipName(w) + '</i>' + by[w].join(', ') + '</div>').join('') + '</div>' : '';
  return '<section class="dip-terms">'
    + _dipKey(separate ? 'Separate peace' : 'Peace terms', '', _dipHelp('Each term costs war score: its mark on the bar above. Once your score passes it they cannot refuse. '
        + (separate ? 'A separate peace ends this one power’s part in the war; the war goes on.' : 'Every term but vassalage ends in an 8-turn truce. Peace with their leader ends the war for their whole side.')
        + (back.length ? ' A war for your protection gives back what they took from those under it: every term returns those towns, for ' + DIPLOMACY_CONSTANTS.restorePrice + ' more; the plain white peace returns nothing.' : ''),
        'Peace terms'))
    + backLine + rows + _diploPeaceAtHome(terms) + '</section>';
}

const _DIP_GOAL_WORD = { conquest: 'Conquest', protection: 'Protection', subjugation: 'Subjugation', retaliation: 'Retaliation', no_cb: 'No claim' };
/** The war card: the two sides, the war's own score with the terms as marks on its bar, its verbs. Its
 *  age and the goal once, here; the score's parts behind its ?. */
function _diploWarCardHtml(fid, f, verbs) {
  const pk = II.utils.playerKey();
  const w = II.diplomacy.warBetween(pk, fid), p = II.diplomacy.warScoreParts(fid);
  if (!w || !p) return '<div class="dip-verbs">' + verbs + '</div>';
  const roleOf = x => {
    if (II.diplomacy.warRole(w, x) === 'leader') return 'leads';
    const s = G.diplomacy.subjects[x];
    if (s && s.liege === pk) return 'vassal';
    const fx = _diploFac(x);
    return x === pk ? 'joined' : fx && fx.state === 'alliance' ? 'ally' : 'joined';
  };
  const mem = x => '<div class="dip-mem' + (roleOf(x) === 'leads' ? ' is-lead' : '') + '" ' + _dipColours(x) + '>' + _dipMedal(x)
    + '<span><b>' + _dipName(x) + '</b><i>' + roleOf(x) + '</i></span></div>';
  const side = sd => {
    const all = [w[sd].leader].concat(w[sd].members);
    return all.slice(0, 4).map(mem).join('') + (all.length > 4 ? '<div class="dip-mem__more">+' + (all.length - 4) + '</div>' : '');
  };
  const mine = w.a.leader === pk || w.a.members.indexOf(pk) >= 0 ? 'a' : 'b';
  const v = p.score, wd = Math.min(50, Math.abs(v) / 2), l = v < 0 ? 50 - wd : 50;
  const ticks = _diploTerms(fid).filter(t => t.cost > 0).map(t =>
    '<span class="dip-wscore__tick' + (v >= t.cost ? ' is-ok' : '') + '" style="--at:' + Math.min(100, 50 + t.cost / 2) + '%" title="' + t.label + ' · ' + t.cost + '"><span>' + _dipIco(t.g) + '</span></span>').join('');
  const partRow = (k, n) => '<div><span>' + k + '</span><b>' + _dipSigned(n) + '</b></div>';
  const help = 'Counted from this war alone:<div class="help-rows">' + partRow('Towns', p.towns) + partRow('Field', p.field) + partRow('Time', p.time) + partRow('Exhaustion', p.exhaustion) + '</div>'
    + 'Towns taken from their side and lost to it, battles won and lost against it, then a long war’s drag and your exhaustion. Each mark on the bar is a term: once the score passes it they cannot refuse.'
    + (p.cap != null ? ' A young war’s score is capped: it reaches its full worth after ' + p.ramp + ' turns.' : '')
    + (v < 0 ? ' Below nothing, no term is yours: only their offer can end it.' : '');
  const goal = f.war && _DIP_GOAL_WORD[f.war.goal];
  return '<section class="dip-war">'
    + _dipKey('The war' + (goal ? ' · ' + goal : ''), '<em>' + p.turns + (p.turns === 1 ? ' turn' : ' turns') + '</em>',
        _dipHelp('A war has two sides: its leaders, and whoever joined them — allies who answered a call, vassals, a coalition. Peace between the leaders ends it for both sides; a member may make a separate peace with you first.', 'The war'))
    + '<div class="dip-sides"><div class="dip-side">' + side(mine) + '</div><div class="dip-vs">vs</div><div class="dip-side dip-side--them">' + side(mine === 'a' ? 'b' : 'a') + '</div></div>'
    + '<div class="dip-wscore"><div class="dip-wscore__top">War score <b class="' + (v >= 0 ? 'dip-pos' : 'dip-neg') + '">' + _dipSigned(v) + '</b>' + _dipHelp(help, 'War score') + '</div>'
    + '<div class="dip-wscore__bar' + (p.cap != null ? ' is-young' : '') + '"' + (p.cap != null ? ' style="--cap:' + (50 + p.cap / 2) + '%"' : '') + '><i class="' + (v < 0 ? 'is-neg' : '') + '" style="--l:' + l + '%;--w:' + wd + '%"></i>' + ticks + '</div></div>'
    + '<div class="dip-war__acts">' + verbs + '</div></section>';
}

window.diploApplyPeaceTermUI = function (fid, type) {
  let regionId = null, clientId = null;
  if (type === 'cede_capital') {
    const cap = II.diplomacy.cedableCapital(fid);
    if (!cap) return;
    type = 'cede'; regionId = cap.id;
  } else if (type === 'cede') {
    const sel = document.getElementById('diplo-cede-region');
    regionId = sel ? sel.value : null;
    if (!regionId) { II.topbar.hint('Choose a region to demand.'); return; }
  }
  if (type === 'release_client') {
    const sel2 = document.getElementById('diplo-client-release');
    clientId = sel2 ? sel2.value : null;
    if (!clientId) { II.topbar.hint('Choose a client to free.'); return; }
  }
  const res = (typeof diploOfferPeaceTerms === 'function')
    ? diploOfferPeaceTerms(fid, { type, regionId, clientId }) : { ok: false };
  if (!res.ok) {
    if (typeof log === 'function') {
      log('They refuse the terms — war score ' + (res.score || 0) + ' of ' + (res.cost || '?') + ' needed.', 'wa');
    }
  } else {
    window._diploPeaceOpen = null;
    // The scene (cutscene.js): vassalage, the oath at your platform; else the peace by its terms. Then the peace's
    // card (diplomacy-cards.js): the war's story, and on Continue what it brought.
    const pk = II.utils.playerKey(), card = () => II.diplomacyCards.peace(fid, res);
    if (!II.cutscene) card();
    else if (res.type === 'vassalize') II.cutscene.play('vassal', { you: pk, them: fid }, card);
    else II.cutscene.play('peace', { you: pk, them: fid, outcome: res.type === 'reparations' ? 'won-gold' : res.type === 'cede' ? 'won-town' : 'white' }, card);
  }
  updateFactionList();
  if (typeof refresh === 'function') refresh();
};
window.diploReleaseSubjectUI = function (fid) {
  const nm = (FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  II.dialog.confirm({ title: 'Release ' + nm + '?', text: 'They go free, and their tribute with them.', rows: politics.deedRows ? politics.deedRows('subjectLost') : [], yes: 'Release them', no: 'Keep them', danger: true }, () => {
    diploReleaseSubject(fid);
    if (typeof drawMap === 'function') drawMap();
    if (typeof refresh === 'function') refresh(); else updateFactionList();
  });
};
window.diploPlacateSubjectUI = function (fid) {
  const res = (typeof diploPlacateSubject === 'function') ? diploPlacateSubject(fid) : { ok: false };
  if (!res.ok && res.why) II.topbar.hint(res.why);
  updateFactionList();
};

/** The selected power, in three columns: them and you, their mood, your move. */
function renderDiplomacyDetailPanel() {
  const el = document.getElementById('dip-dossier');
  if (!el) return;
  const fid = window._diploSelectedFaction;
  if (!fid || !FACTION_DATA[fid] || fid === II.utils.playerKey()) { el.innerHTML = ''; return; }
  const pk = II.utils.playerKey(), turn = G.turn || 1;
  const fd = FACTION_DATA[fid];
  const f = _diploFac(fid);
  const doc = II.utils.aiDoctrineFor(fid);
  const lore = (typeof FACTION_LORE !== 'undefined') ? FACTION_LORE[fid] : null;
  const art = II.heraldry ? II.heraldry.banner(fid) : null;
  const lvl = diploIntelLevel(fid);
  const met = !!(f && f.contact);

  // ── the head: who they are, where you stand with them ──
  const tier = _DIPLO_INTEL_TIERS[lvl];
  const pills = met ? '<span class="dip-pill">' + _dipIco('volumen') + tier.label + _dipHelp(diploEsc(tier.hint), 'What you know') + '</span>'
    : '<span class="dip-pill">' + _dipIco('charta') + 'Not yet met</span>';
  const head = '<header class="dip-dos__hd' + (art ? '' : ' is-plain') + '"' + (art ? ' style="--art:url(\'' + art + '\')"' : '') + '>'
    + _dipMedal(fid, 'dip-medal--lg')
    + '<div class="dip-dos__id"><b>' + diploEsc(lore ? lore.title : fd.name) + '</b>'
    + '<span>' + diploEsc([doc && doc.label, lore && lore.era].filter(Boolean).join(' · ')) + '</span></div>'
    + '<div class="dip-dos__pills">' + pills + '</div></header>';

  // ── them and you ──
  const provs = diploCountProvinces(fid);
  let them = _dipTug('Provinces', 'vexillum', diploCountProvinces(pk), provs, String(provs));
  them += lvl >= 2 ? _dipTug('Strength', 'gladii', diploCountMilitary(pk), diploCountMilitary(fid), diploCountMilitary(fid).toLocaleString())
    : _dipTug('Strength', 'gladii', 0, null);
  them += lvl >= 2 ? _dipTug('Armies', 'cohors', diploCountArmies(pk), diploCountArmies(fid), String(diploCountArmies(fid)))
    : _dipTug('Armies', 'cohors', 0, null);
  const theirGold = Math.floor((G.aiGold && G.aiGold[fid]) || 0);
  them += lvl >= 3 ? _dipTug('Treasury', 'aureus', Math.max(0, G.gold), theirGold, theirGold.toLocaleString() + ' Au')
    : _dipTug('Treasury', 'aureus', 0, null);
  if (lvl >= 2 && typeof diploPowerRatio === 'function') {
    const pr = diploPowerRatio(fid);
    const v = (typeof diploStrengthVerdict === 'function') ? diploStrengthVerdict(fid) : 'even';
    const word = v === 'dominant' ? 'You dominate' : v === 'outmatched' ? 'They outmatch you' : 'Evenly matched';
    // ratio = your side's strength over theirs (allies counted): say it from the stronger side
    const r = pr.ratio;
    const times = r >= 1 ? 'you ' + (r >= 10 ? '10+' : r.toFixed(1)) + '× them' : 'they ' + (1 / r >= 10 ? '10+' : (1 / r).toFixed(1)) + '× you';
    them += '<div class="dip-verdict dip-verdict--' + v + '">' + word + ' · ' + times + '</div>';
  }
  if (met && doc && doc.agenda && (doc.agenda.provinces || []).length) {
    them += _dipKey('They want', '', doc.agenda.desc ? _dipHelp(diploEsc(doc.agenda.desc), 'Their agenda') : '')
      + '<div class="dip-agenda">' + doc.agenda.provinces.map(pid => {
        const inProv = (G.regions || []).filter(r => r && (r.province || r.id) === pid);
        const ours = inProv.some(r => r.owner === pk);
        const theirs = inProv.length && inProv.every(r => r.owner === fid);
        const name = (typeof PROVINCE_GROUPS !== 'undefined' && PROVINCE_GROUPS[pid]) ? PROVINCE_GROUPS[pid].name : pid;
        return '<span class="' + (ours ? 'is-yours' : theirs ? 'is-held' : '') + '">' + diploEsc(name) + '</span>';
      }).join('') + '</div>';
  }

  // ── their mood ──
  let mood = '';
  if (met) {
    const op = Math.round(f.opinion || 0);
    if (lvl >= 2) {
      mood += (f.modifiers || []).slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
        .filter(m => Math.round(m.value || 0) !== 0)
        .map(m => {
          const v = Math.round(m.value);
          const note = (typeof m.expiresTurn === 'number') ? 'to t' + m.expiresTurn : (m.decayPerTurn ? 'fading' : '');
          return '<div class="dip-row"><span>' + diploEsc(m.label || m.id) + (note ? ' <i>· ' + note + '</i>' : '') + '</span>'
            + '<b class="' + (v >= 0 ? 'dip-pos' : 'dip-neg') + '">' + _dipSigned(v) + '</b></div>';
        }).join('') || '<div class="dip-row dip-row--none"><span>No standing grievance or debt</span></div>';
    } else {
      mood += '<div class="dip-row is-unknown"><span>What moves them</span><b>?</b></div>';
    }
    const cb = (typeof diploActiveCB === 'function') ? diploActiveCB(fid) : null;
    if (cb && f.state !== 'war') mood += _dipKey('Casus belli') + '<div class="dip-row">' + _dipIco('gladius') + '<span>' + diploEsc(cb.label) + '</span><b>' + (cb.expiresTurn == null ? 'standing' : 'to t' + cb.expiresTurn) + '</b></div>';
    const hist = (f.history || []).slice(0, 4);
    if (hist.length) mood += _dipKey('Lately') + '<div class="dip-hist">' + hist.map(h => '<div><i>t' + h.turn + '</i>' + diploEsc(h.note || h.kind || '') + '</div>').join('') + '</div>';
    mood = _dipKey('Their mood', '<b class="' + (op >= 0 ? 'dip-pos' : 'dip-neg') + '">' + _dipSigned(op) + ' · ' + _dipOpinionWord(op) + '</b>') + mood;
  }

  // ── your move ──
  let move = '';
  if (met) {
    const cb = (typeof diploActiveCB === 'function') ? diploActiveCB(fid) : null;
    const verbs = _diploActionsFor(f).map(aid => {
      const meta = _DIPLO_ACT_META[aid] || { label: aid, cost: '' };
      const ca = diploCanAct(fid, aid);
      const o = { g: _DIP_VERB_GLYPH[aid], data: ' data-act="verb" data-fid="' + fid + '" data-aid="' + aid + '"' };
      if (!ca.ok) { o.off = true; o.why = _dipWhy(ca.why || ''); }
      else if (aid === 'declare_war') { o.red = true; o.why = cb ? 'casus belli' : 'no casus belli'; }
      else if (aid === 'request_passage') o.cost = (ca.why || '').replace(/^.*\((\d+%)\).*$/, '$1').replace(/^They will grant it freely$/, 'free');
      else if (aid === 'call_to_arms') { o.go = true; o.cost = Math.round(ca.chance * 100) + '%'; }
      else if (aid === 'trade') o.cost = '+' + II.diplomacy.tradeIncome(fid) + ' Au';
      else if (aid === 'demand_tribute') o.cost = '+' + II.diplomacy.tributeDemandSum(fid) + ' Au';   // what they can pay (C15)
      else if (aid === 'end_trade') o.quiet = true;
      else if (aid === 'nap' || aid === 'alliance' || aid === 'bond') o.cost = _dipInf(ca.cost);
      else if (aid === 'share_maps') o.cost = 'free';
      else if (aid === 'strike') o.cost = ca.cost + ' Au';
      else if (meta.cost) o.cost = meta.cost;
      if (aid === 'negotiate_peace') {
        o.go = true;
        if (window._diploPeaceOpen === fid) o.quiet = true;
        if (!diploPeaceTermsFor(fid).length) { o.off = true; o.go = false; o.why = 'through their leader'; }
        return _dipVerb(diploPeaceTermsFor(fid).length < 3 ? 'Separate Peace' : meta.label, o);
      }
      return _dipVerb(aid === 'bond' ? diploEsc(II.flavour.t('bond').verb) : meta.label, o);
    }).join('');
    // At war, your allies who could join it, their odds on the verb.
    const calls = f.state !== 'war' ? '' : Object.keys(G.diplomacy.factions).map(a => [a, II.diplomacy.callToArmsChance(a).chance]).filter(c => c[1] > 0).slice(0, 3)
      .map(c => _dipVerb('Call ' + _dipName(c[0]), { g: 'vexillum', cost: Math.round(c[1] * 100) + '%', data: ' data-act="verb" data-fid="' + c[0] + '" data-aid="call_to_arms"' })).join('')
      // …and the two powers likeliest to strike them for your gold (§12.8), their odds on the verb.
      + (f.state !== 'war' ? '' : Object.keys(G.diplomacy.factions).map(a => [a, II.diplomacy.strikeTargets(a).find(o => o.target === fid)]).filter(c => c[1])
        .sort((x, y) => y[1].chance - x[1].chance).slice(0, 2)
        .map(c => _dipVerb('Pay ' + _dipName(c[0]), { g: 'aureus', cost: Math.round(c[1].chance * 100) + '%', data: ' data-act="strike" data-fid="' + c[0] + '" data-target="' + fid + '"' })).join(''));
    move = _dipKey('Your move') + (f.state === 'war' ? _diploWarCardHtml(fid, f, verbs + calls) : '<div class="dip-verbs">' + verbs + '</div>');
    if (window._diploPeaceOpen === fid && f.state === 'war') move += _diploPeaceTermsHtml(fid);
    if (f.trade) move += '<div class="dip-row">' + _dipIco('nummi') + '<span>Your trade</span><b>+' + II.diplomacy.tradeIncome(fid) + ' Au a turn</b></div>';
    if (f.bond) move += '<div class="dip-row">' + _dipIco('diadema') + '<span>' + diploEsc(II.flavour.t('bond').made) + '</span><b>since t' + f.bond.turn + '</b></div>';
    const paid = II.diplomacy.strikeTarget(fid);
    if (paid) move += '<div class="dip-row">' + _dipIco('aureus') + '<span>Paid to strike ' + _dipName(paid) + '</span><b>since t' + f.strike.turn + '</b></div>';
    if (f.militaryAccess && (f.militaryAccess.expiresTurn - turn) > 0) {
      move += '<div class="dip-row">' + _dipIco('equus') + '<span>Passage through their land</span><b>' + (f.militaryAccess.expiresTurn - turn) + 't left</b></div>';
    }
    if (f.claimForge) move += '<div class="dip-row">' + _dipIco('pilum') + '<span>A claim being forged</span><b>ready t' + f.claimForge.readyTurn + '</b></div>';
    // Your vassal: its one place is its card in Clients — its ladder, loyalty, tribute, verbs (§5.2).
    const subj = (typeof diploIsSubject === 'function' && diploIsSubject(fid)) ? G.diplomacy.subjects[fid] : null;
    if (subj && subj.liege === pk) {
      move += '<div class="dip-verbs">' + _dipVerb('Your vassal ›', { g: 'capitolium', data: ' data-act="goto-client" data-fid="' + fid + '"' }) + '</div>';
    }
    if (II.diplomacyUi && II.diplomacyUi.envoySlotHtml) move += II.diplomacyUi.envoySlotHtml(fid);
  } else {
    move = _dipKey('Your move') + '<div class="dip-none">No channel to their court' + _dipHelp(diploEsc(_DIPLO_INTEL_TIERS[0].hint), 'Unmet') + '</div>';
  }

  el.innerHTML = '<div class="dip-dos" ' + _dipColours(fid) + '>' + head
    + '<div class="dip-dos__cols"><section>' + _dipKey('Them and you') + them + '</section>'
    + '<section>' + mood + '</section><section class="dip-dos__move">' + move + '</section></div></div>';
}

// ── the panel ────────────────────────────────────────────────────────────────

let _diploTab = 'powers';
const _diploModal = () => document.getElementById('diplomacy-modal');
const _diploIsOpen = () => { const m = _diploModal(); return !!(m && m.classList.contains('ii-modal--open')); };

/** Draw whatever is open; always keep the order's coin true (red while answers wait). (refresh() calls this on every change.) */
function updateFactionList() {
  II.topbar.wants('btn-diplomacy', typeof G !== 'undefined' && G && G.diplomacy && (G.diplomacy.pending || []).length ? 'act' : '');
  if (!_diploIsOpen() || typeof G === 'undefined' || !G || !G.regions) return;
  II.diplomacy.reading(_diploDraw);
}
function _diploDraw() {
  const answers = document.getElementById('dip-answers');
  if (answers) answers.innerHTML = _diploAnswersHtml();
  const powers = document.getElementById('dip-powers'), clients = document.getElementById('dip-clients');
  if (powers) powers.hidden = _diploTab !== 'powers';
  if (clients) clients.hidden = _diploTab !== 'clients';
  document.querySelectorAll('#diplomacy-modal [data-dip-tab]').forEach(b =>
    b.setAttribute('aria-selected', b.getAttribute('data-dip-tab') === _diploTab ? 'true' : 'false'));
  const stalled = (II.diplomacyUi && II.diplomacyUi.clientsAttention) ? II.diplomacyUi.clientsAttention() : 0;
  const n = document.getElementById('dip-tab-clients-n');
  const dhead = document.getElementById('dip-head');
  if (dhead) dhead.classList.toggle('is-off', _diploTab !== 'clients');
  if (n) { n.textContent = stalled ? String(stalled) : ''; n.hidden = !stalled || _diploTab === 'clients'; }

  // Both tabs drawn: the unseen one holds the card at the taller one's height (components.css .ii-modal__pane).
  if (clients && II.diplomacyUi && II.diplomacyUi.clientsHtml) { clients.innerHTML = II.diplomacyUi.clientsHtml(); II.diplomacyUi.fitClients(clients); }
  const P = _diploPowers();
  let fid = window._diploSelectedFaction;
  const all = P.met.concat(P.unmet).map(x => x.fid);
  if (!fid || all.indexOf(fid) < 0) { fid = all[0] || null; window._diploSelectedFaction = fid; }
  const list = document.getElementById('dip-list');
  if (list) list.innerHTML = _diploListHtml(P, fid);
  renderDiplomacyDetailPanel();
  _diploFit();
}

/** The boxes that must not overflow in a short window (II.panelFit zooms the card until they don't). */
function _diploFitBoxes() {
  const m = _diploModal();
  return ['#dip-clients', '.dsh-cols', '#dip-list', '.dip-dos__cols'].map(sel => m && m.querySelector(sel));
}
function _diploFit() {
  const m = _diploModal();
  if (m && II.panelFit) II.panelFit.fit(m.querySelector('.ii-modal__card'), _diploFitBoxes());
}

function _diploIsMinorSide(fid) {
  if (!fid || fid === II.utils.playerKey()) return false;
  if (DIPLO_FACTION_IDS.indexOf(fid) >= 0) return false;
  return typeof isIndependentOwner === 'function' ? isIndependentOwner(fid) : true;
}

/** Open Diplomacy. `target`: a faction id (a great power opens Powers on it; a minor, Clients
 *  with it to the fore; your own key keeps the last choice), or { tab, fid }. */
function openDiplomacy(target) {
  const m = _diploModal();
  if (!m) return;
  const fid = (target && typeof target === 'object') ? target.fid : target;
  const tab = (target && typeof target === 'object' && target.tab) || (fid ? (_diploIsMinorSide(fid) ? 'clients' : (fid === II.utils.playerKey() ? _diploTab : 'powers')) : _diploTab);
  _diploTab = tab === 'clients' ? 'clients' : 'powers';
  if (fid && _diploTab === 'powers' && fid !== II.utils.playerKey()) window._diploSelectedFaction = fid;
  if (II.diplomacyUi && II.diplomacyUi.focusClient) II.diplomacyUi.focusClient(_diploTab === 'clients' && fid !== II.utils.playerKey() ? fid : null);
  m.classList.add('ii-modal--open');
  if (II.panelFit) II.panelFit.watch(m.querySelector('.ii-modal__card'), _diploFitBoxes);
  const btn = document.getElementById('btn-diplomacy');
  if (btn) btn.setAttribute('aria-expanded', 'true');
  if (II.nav) II.nav.registerLayer('diplomacy:modal', {
    priority: II.nav.NAV_PRI.MODAL,
    group: 'panel',
    isOpen: _diploIsOpen,
    close: closeDiplomacy,
    label: 'Diplomacy',
  });
  updateFactionList();
}

function closeDiplomacy() {
  const m = _diploModal();
  if (m) m.classList.remove('ii-modal--open');
  if (m && II.panelFit) II.panelFit.unwatch(m.querySelector('.ii-modal__card'));
  const btn = document.getElementById('btn-diplomacy');
  if (btn) btn.setAttribute('aria-expanded', 'false');
  if (II.help && II.help.hide) II.help.hide();
  if (II.nav) II.nav.unregisterLayer('diplomacy:modal');
}

function setDiplomacyTab(tab) {
  _diploTab = tab === 'clients' ? 'clients' : 'powers';
  updateFactionList();
}

// One listener for the panel: every button carries what it does in data-act.
(function wireDiplomacy() {
  const btn = document.getElementById('btn-diplomacy');
  if (btn) btn.addEventListener('click', () => { if (_diploIsOpen()) closeDiplomacy(); else openDiplomacy(); });
  const m = _diploModal();
  if (!m) return;
  m.addEventListener('click', (e) => {
    if (e.target === m) { closeDiplomacy(); return; }
    if (e.target.closest('#diplomacy-modal-close')) { closeDiplomacy(); return; }
    const tabBtn = e.target.closest('[data-dip-tab]');
    if (tabBtn) { setDiplomacyTab(tabBtn.getAttribute('data-dip-tab')); return; }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const d = b.dataset;
    switch (d.act) {
      case 'select': selectDiplomacyFaction(d.fid); break;
      case 'fallen': if (II.topbar && II.topbar.hint) II.topbar.hint(d.line); break;
      case 'sort': diploCycleSort(); break;
      case 'answer': diploAnswerPendingUI(d.ev, d.yes === '1'); break;
      case 'answers-all': window._diploAnswersAll = true; updateFactionList(); break;
      case 'verb': if (typeof doDiplomacyAction === 'function') doDiplomacyAction(d.fid, d.aid); updateFactionList(); break;
      case 'strike': doDiplomacyAction(d.fid, 'strike', d.target); break;   // from the war card: that enemy alone
      case 'placate': diploPlacateSubjectUI(d.fid); break;
      case 'release': diploReleaseSubjectUI(d.fid); break;
      case 'goto-client': openDiplomacy({ tab: 'clients', fid: d.fid }); break;
      default: if (II.diplomacyUi && II.diplomacyUi.act) II.diplomacyUi.act(d);
    }
  });
})();

II.diplomacyUi = Object.assign(II.diplomacyUi || {}, {
  open: openDiplomacy,
  close: closeDiplomacy,
  isOpen: _diploIsOpen,
  setTab: setDiplomacyTab,
  render: updateFactionList,
  medal: _dipMedal,
  colours: _dipColours,
  name: _dipName,
  ico: _dipIco,
  verb: _dipVerb,
  meter: _dipMeter,
  key: _dipKey,
  help: _dipHelp,
});

// Relation chip data for other UIs (enemy-PV intelligence briefing) — wraps
// the module-private _diploFac/diploStateMeta so the G.diplomacy state machine
// stays the single source of truth (never legacy G.aiRel).
II.diplomacy = Object.assign(II.diplomacy || {}, {
  relationSummary: function (fid) {
    const f = _diploFac(fid);
    const meta = diploStateMeta(f);
    return {
      key: meta.key,
      label: meta.label,
      icon: meta.icon,
      contact: !!(f && f.contact),
      opinion: f ? (f.opinion || 0) : 0,
    };
  },
});
