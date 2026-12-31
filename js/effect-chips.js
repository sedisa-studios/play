// ── EFFECT CHIPS ─────────────────────────────────────────────────────────────
//
// One renderer for "a typed game effect, shown with a good/bad tone": since 2026-11 a ledger of rows, one
// each, what changes on the left and by how much on the right (the chips are gone; the file keeps its name).
//
// The game had four of these before this file existed, each with its own shape,
// its own colours and its own idea of which direction is good:
//
//   missions-ui.js  missionRewardText / _rewardChips  {type, params}, 27 types
//   intro.js        renderDifficultyEffects           chip(label, txt, good)
//   utils.js        incomeBreakdown                   {label, value, kind}
//   random-events.js .ev-choice preview               prose string
//
// This is the shared one. It adopts the missions vocabulary — {type, params} —
// because that is the most developed of the four and already covers most of
// what events need, so the two can converge rather than diverge further.
// See docs/features/Implemented/event-effect-chips.md §Synergy.
//
// Events add the one thing missions does not need: a spec may be a FUNCTION,
// evaluated at render time, so computed values (100 + roadsBuilt*30) and
// gold-conditional branches resolve to real numbers before the player commits.
//
// Public: II.fx.list / text / tone / tip / render, and the ledger in groups (ledger / outcomes / group / timed)
// the pop-up's answers use (events-v2.md §8.13); its gains & costs, most first (weight / now / cond;
// docs/features/Implemented/event-answer-effects.md)
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const MINUS = '−';   // U+2212, not a hyphen — matches the rest of the UI

  /** Signed number with a true minus sign. */
  function _sgn(n) {
    const v = Math.round(Number(n) || 0);
    return (v < 0 ? MINUS : '+') + Math.abs(v);
  }

  /** A building's change: its level, and its repair when a fall would have taken it under level 1. */
  function _bldWords(p) {
    return [p.amount ? _sgn(p.amount) + ' level' : '', p.out ? 'under repair, 1 turn' : ''].filter(Boolean).join(' · ');
  }

  /** "1 troop" / "2 troops". Sign-insensitive: −1 is still singular. */
  function _plural(n, word) {
    return Math.abs(Math.round(Number(n) || 0)) === 1 ? word : word + 's';
  }

  /** "+40" or, when a spread is given, "+40–75". */
  function _sgnRange(n, max) {
    if (max == null || Math.round(max) === Math.round(n)) return _sgn(n);
    return _sgn(n) + '–' + Math.abs(Math.round(max));
  }

  // ── The type table ─────────────────────────────────────────────────────────
  //
  //   text   — chip label. Receives params.
  //   good   — which sign is good: +1 (up is good), -1 (down is good),
  //            or a fixed 'good' / 'bad' / '' for types with no number.
  //
  const TYPES = {
    // — treasury —
    gold_flat:        { good:  1, text: p => _sgnRange(p.amount, p.amountMax) + ' Au' },
    income_delta:     { good:  1, text: p => _sgn(p.amount) + ' Au/turn' },

    // — order —
    unrest_delta:         { good: -1, text: p => 'Unrest ' + _sgn(p.amount) },
    war_exhaustion_delta: { good: -1, text: p => 'War exhaustion ' + _sgn(p.amount) },
    romanization_flat_region: { good: 1, text: p => II.flavour.t('assimilation.noun') + ' ' + _sgn(p.amount) },

    // — forces —
    // `unit` is used verbatim — mass nouns ("cavalry", "infantry") must not be
    // pluralised, so only the default is.
    troops_delta: { good: 1, text: p => _sgn(p.amount) + ' ' + (p.unit || _plural(p.amount, 'troop')) },
    fort_delta:   { good: 1, text: p => 'Fort ' + _sgn(p.amount) },

    // — a city —
    resist_delta:   { good: -1, text: p => 'Resistance ' + _sgn(p.amount) },
    // `label` the building's name; `lost` when it goes to nothing.
    building_delta: { good:  1, text: p => (p.label || 'Building') + ' ' + _bldWords(p) },

    // — standing —
    relations_delta: { good: 1, text: p => (p.label || 'Relations') + ' ' + _sgn(p.amount) },
    influence_delta: { good: 1, text: p => (p.label || 'Influence') + ' ' + _sgn(p.amount) },

    // — generals —
    general_xp:              { good:  1,      text: p => 'General ' + _sgn(p.amount) + ' XP' },
    general_level:           { good:  1,      text: p => 'General ' + _sgn(p.amount) + ' level' },
    general_gain:            { good: 'good',  text: p => p.label || 'New general' },
    general_loss:            { good: 'bad',   text: p => p.label || 'General lost' },
    grant_general_perk_slot: { good: 'good',  text: () => 'Free skill pick' },

    // — territory & misc —
    region_gain:     { good: 'good', text: p => (p.label || 'Region') + ' joins you' },
    region_loss:     { good: 'bad',  text: p => (p.label || 'A province') + ' is lost' },
    army_reactivate: { good: 'good', text: () => 'Army acts again' },
    none:            { good: '',     text: () => 'No effect' },

    // Escape hatch for effects with no number and no reusable shape. Tone is
    // the author's to state via params.tone ('good' | 'bad'); neutral otherwise.
    text: { good: '', text: p => p.label || '' },
    // A row of the ledger's one shape for what has no type of its own: its glyph, what it moves, its value
    // ("Morale" "+3 · 3 turns", "Desertion" "2 stacks"), the group it lands in (events-v2.md §8.13).
    stat: { good: '', text: p => (p.name || '') + (p.value ? ' ' + p.value : '') },
  };

  /** Resolve a spec to a plain array. A spec may be an array, or a function
   *  evaluated now against live state.
   *
   *  The try/catch is load-bearing, not defensive habit: a dynamic spec reads
   *  G and helpers (playerRegions()[0].name, _pGens()), and a throw during
   *  render would take the event popup down with it — leaving the player unable
   *  to resolve the event AND unable to end the turn, since #btn-endturn stays
   *  disabled until the modal closes. Silence is strictly better than that. */
  function fxList(spec) {
    let list = spec;
    if (typeof spec === 'function') {
      try {
        list = spec();
      } catch (err) {
        if (window.console) console.warn('[fx] effects spec threw; chips omitted', err);
        return [];
      }
    }
    return Array.isArray(list) ? list.filter(Boolean) : [];
  }

  function _def(entry) {
    return (entry && TYPES[entry.type]) || null;
  }

  /** Chip label. An unknown type renders its own name rather than vanishing —
   *  an authoring typo should be visible, not silently dropped. */
  function fxText(entry) {
    const d = _def(entry);
    if (!d) return (entry && entry.type) || '';
    try {
      return d.text(entry.params || {});
    } catch (err) {
      return entry.type;
    }
  }


  /** 'good' | 'bad' | '' — from the sign of the amount measured against the
   *  type's good direction. This is the piece that replaces three separately
   *  maintained tone mechanisms, and why the events' unreliable per-choice
   *  `type` field stops mattering. */
  function fxTone(entry) {
    const d = _def(entry);
    if (!d) return '';
    // An explicit params.tone wins — the escape-hatch `text` type has no number
    // to derive from, so its tone can only be stated.
    const stated = (entry.params || {}).tone;
    if (stated === 'good' || stated === 'bad') return stated;
    if (typeof d.good === 'string') return d.good;
    const amt = Number((entry.params || {}).amount) || 0;
    if (!amt) return '';
    return (amt > 0) === (d.good > 0) ? 'good' : 'bad';
  }

  /** A bloc's own glyph, by the name the effect gives it. */
  function _blocGlyph(label) {
    const tbl = (window.politics && politics.factionTable) ? politics.factionTable() : {};
    const k = Object.keys(tbl).find(id => tbl[id] && tbl[id].label === label);
    return (k && tbl[k].glyph) || 'libra';
  }

  /** The row of a numbered effect: the topbar's glyph where it has one, what changes, by how much. */
  const ROWS = {
    gold_flat:                p => ['aureus', 'Treasury', _sgnRange(p.amount, p.amountMax) + ' Au'],
    income_delta:             p => ['aureus', 'Income', _sgn(p.amount) + ' Au a turn'],
    unrest_delta:             p => ['torch', 'Unrest', _sgn(p.amount)],
    war_exhaustion_delta:     p => ['scutum', 'War exhaustion', _sgn(p.amount)],
    romanization_flat_region: p => ['aquila', II.flavour.t('assimilation.noun'), _sgn(p.amount)],
    troops_delta:             p => ['gladii', (w => w.charAt(0).toUpperCase() + w.slice(1))(p.unit || 'troops'), _sgn(p.amount)],
    fort_delta:               p => ['turris', 'Fort', _sgn(p.amount)],
    resist_delta:             p => ['hora', 'Resistance', _sgn(p.amount)],
    building_delta:           p => [p.id ? p.id.replace(/_/g, '-') : 'urbs', p.label || 'Building', _bldWords(p)],
    relations_delta:          p => ['caduceus', p.label || 'Relations', _sgn(p.amount)],
    influence_delta:          p => [_blocGlyph(p.label), p.label || 'Influence', _sgn(p.amount)],
    general_xp:               p => ['laurus', 'General', _sgn(p.amount) + ' XP'],
    general_level:            p => ['laurus', 'General', _sgn(p.amount) + ' level'],
    general_gain:             p => ['laurus', p.name || 'New general', p.value || ''],
    general_loss:             p => ['laurus', p.name || 'General', p.value || 'leaves'],
    grant_general_perk_slot:  () => ['sol', 'Skill to choose', '+1'],
    army_reactivate:          () => ['vexillum', 'Marches again', 'this turn'],
    region_gain:              p => ['urbs', p.label || 'A town', 'yours'],
    region_loss:              p => ['urbs', p.label || 'A town', 'lost'],
    stat:                     p => [p.glyph || 'hora', p.name || '', p.value || ''],
  };

  /** A bundle's modifiers (a timed bundle, a crown, a kingdom), each with the group it lands in, its glyph, what
   *  it moves, its value, and whether that is good. */
  const TIMED = {
    battleMoraleBonus: v => ['Army', 'vexillum', 'Morale', (v > 0 ? '+' : MINUS) + Math.abs(v), v > 0],
    cityIncomeMult: v => ['Realm', 'aureus', 'City income', (v >= 1 ? '+' : MINUS) + Math.round(Math.abs(v - 1) * 100) + '%', v >= 1],
    mercCostMult: v => ['Army', 'gladius', 'Mercenaries’ price', (v >= 1 ? '+' : MINUS) + Math.round(Math.abs(v - 1) * 100) + '%', v < 1],
    recruitGoldMult: v => ['Army', 'barracks', 'Recruiting cost', (v >= 1 ? '+' : MINUS) + Math.round(Math.abs(v - 1) * 100) + '%', v < 1],
    tradePactGoldMult: v => ['Abroad', 'trade-post', 'Trade pacts', (v >= 1 ? '+' : MINUS) + Math.round(Math.abs(v - 1) * 100) + '%', v >= 1],
    endTurnReduceUnrestExtra: v => ['Realm', 'torch', 'Unrest a turn', (v > 0 ? MINUS : '+') + Math.abs(v), v > 0],
    spyDetectionMult: v => ['Abroad', 'oculus', 'Spies caught', (v >= 1 ? '+' : MINUS) + Math.round(Math.abs(v - 1) * 100) + '%', v >= 1],
    warshipCostMult: v => ['Army', 'navis', 'Warships’ price', (v >= 1 ? '+' : MINUS) + Math.round(Math.abs(v - 1) * 100) + '%', v < 1],
  };
  /** A bundle as rows, one a modifier, its term after the value ("+3 · 3 turns"): `turns` a number of turns, or
   *  words ('for life'), or none while it holds. A bundle of none of these: one row of its `label`, if it has one. */
  function fxTimed(mods, turns, label, tone) {
    const term = turns == null || turns === '' ? '' : typeof turns === 'number' ? turns + ' turns' : String(turns);
    const keys = Object.keys(mods || {}).filter(k => TIMED[k]);
    if (!keys.length) return label ? [{ type: 'stat', params: { group: 'Realm', glyph: 'hora', name: label, value: term, tone: tone || '' } }] : [];
    return keys.map(k => {
      const [group, glyph, name, value, good] = TIMED[k](mods[k]);
      return { type: 'stat', params: { group, glyph, name, value: value + (term ? ' · ' + term : ''), tone: good ? 'good' : 'bad' } };
    });
  }

  /** Optional tooltip — names the target or the rule behind the number, so the
   *  row itself can stay short ("Troops −2", tip "largest garrison"). */
  function fxTip(entry) {
    return (entry && entry.params && entry.params.where) || '';
  }

  /** A row's cells (glyph, what it moves, its value), or null for a row of words. */
  function _cells(entry) {
    const num = ROWS[entry && entry.type];
    try { return num ? num(entry.params || {}) : null; } catch (err) { return null; }
  }

  // ── What a row means (event-answer-effects.md): its term, its condition, today's number ──────────

  /** A value and its term apart: "+5 · 10 turns" → +5, 10 turns; "20 turns" alone is a term. Only a term of time
   *  ("joins Marcus's army · no hire" stays whole). */
  const _TERM = /\bturns?\b|^for (life|good)$|^under |^until /i;
  function _split(v) {
    v = String(v == null ? '' : v);
    const i = v.lastIndexOf(' · ');
    if (i > 0 && _TERM.test(v.slice(i + 3))) return { val: v.slice(0, i), term: v.slice(i + 3) };
    if (/^\d+ turns?$/.test(v)) return { val: '', term: v };
    return { val: v, term: '' };
  }
  const _COND = /^(If|Until|Unless|Not on|While)\b/;
  /** A tip that says when the row holds ("If the Phalanx stands below 30"): shown under it, never hidden. */
  function fxCond(entry) { const t = fxTip(entry); return _COND.test(t) ? t : ''; }
  /** A tip that explains the row; not one that only names its own place (that is its group). */
  function _rule(entry) { const t = fxTip(entry); return t && !_COND.test(t) && t !== fxGroup(entry) ? t : ''; }

  const _plain = n => (n < 0 ? MINUS : '') + Math.abs(Math.round(n));
  /** The number a row moves, as it stands now: the treasury, unrest, exhaustion, a bloc, a power's opinion of
   *  you, a town's garrison or resistance. Null when the row moves nothing the game counts that way. */
  function fxNow(entry) {
    const p = (entry && entry.params) || {};
    try {
      switch (entry.type) {
        case 'gold_flat': return p.amountMax != null && p.amountMax !== p.amount ? null : Math.round(G.gold || 0);
        case 'unrest_delta': return Math.round(G.unrest || 0);
        case 'war_exhaustion_delta': return Math.round(G.warExhaustion || 0);
        case 'influence_delta': {
          const t = politics.factionTable(), k = Object.keys(t).find(id => t[id] && t[id].label === p.label);
          return k ? politics.influenceOf(k) : null;
        }
        case 'relations_delta': {
          const F = (G.diplomacy && G.diplomacy.factions) || {};
          const id = Object.keys(F).find(x => FACTION_DATA[x] && FACTION_DATA[x].name === p.label);
          return id && typeof F[id].opinion === 'number' ? F[id].opinion : null;
        }
        case 'troops_delta': case 'resist_delta': {
          const r = (G.regions || []).find(x => x && x.name === p.where);
          return !r ? null : entry.type === 'troops_delta' ? (r[{ cavalry: 'cavalry', archers: 'archers', 'light foot': 'lightInf' }[p.unit] || 'troops'] || 0) : Math.round(r.resistance || 0);
        }
      }
    } catch (err) { /* a row with nothing to read: no number */ }
    return null;
  }
  /** What the row moves, today and after: { label, from, to }, or null. */
  function _fromTo(entry) {
    const p = entry.params || {}, n = Number(p.amount), now = fxNow(entry);
    if (now == null || !isFinite(n) || !n) return null;
    const label = { gold_flat: 'Treasury', unrest_delta: 'Unrest', war_exhaustion_delta: 'War exhaustion', influence_delta: p.label,
      relations_delta: (p.label || '') + '’s opinion of you', troops_delta: 'Garrison of ' + p.where, resist_delta: 'Resistance in ' + p.where }[entry.type];
    const cap = { influence_delta: [0, 100], unrest_delta: [0, Infinity], war_exhaustion_delta: [0, 50], troops_delta: [0, Infinity],
      resist_delta: [0, 100], relations_delta: [-100, 100] }[entry.type] || [-Infinity, Infinity];
    return label ? { label, from: now, to: Math.max(cap[0], Math.min(cap[1], now + n)) } : null;
  }

  /** How much a row matters, to put it first: a man or a town gone, a rising or a war; then what lasts; then the
   *  size of its number, weighed per thing it moves (5 unrest ≈ 8 influence ≈ 75 Au). */
  function fxWeight(entry) {
    const p = (entry && entry.params) || {}, c = _cells(entry) || ['', fxText(entry), ''];
    const v = String(c[2] || ''), a = Math.abs(Number(p.amount) || 0);
    if (entry.type === 'general_loss' || entry.type === 'region_loss') return 100;
    if (/\b(rise|rises|falls|flees|war with|lost|death|exiled)\b/i.test(c[1] + ' ' + v)) return 90;
    if (/for life|for good/.test(v)) return 60;
    const per = { gold_flat: a / 12, income_delta: a * 2, unrest_delta: a * 1.3, war_exhaustion_delta: a * 1.5, influence_delta: a * 0.8,
      relations_delta: a * 0.35, troops_delta: a * 3, fort_delta: a * 6, resist_delta: a * 0.6, general_xp: a * 3, building_delta: 9 }[entry.type];
    let w = per != null ? per : 8;
    if (_split(v).term) w += 10;
    if (!fxTone(entry)) w -= 6;
    return w;
  }

  const _el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  /** The answers' row: its glyph; what it moves, and where when the ledger has no place captions (o.at); today's
   *  number and the new one, and the rule — written out (o.detail 'inline', a hover card) or behind the name
   *  (o.detail 'tip': the ? bubble, help-marks.js), not on a card already answered (o.now false); its value; its
   *  term as a clock tag; its condition under it. */
  function _richRow(entry, tone, cells, o) {
    const row = _el('span', 'fx-row fx-row--rich' + (tone ? ' fx-row--' + tone : ''));
    const s = _split(cells ? cells[2] : ''), cond = fxCond(entry), rule = _rule(entry), ft = o.now === false ? null : _fromTo(entry);
    if (cells) { const ico = _el('span', 'roman-ico roman-ico--' + cells[0]); ico.setAttribute('aria-hidden', 'true'); row.appendChild(ico); }
    else row.classList.add('fx-row--word');
    const name = _el('span', 'fx-row__name');
    const word = cells ? cells[1] : fxText(entry);
    if (o.detail === 'tip' && (ft || rule || (s.term && !/^(under|for )/.test(s.term)))) {
      const q = _el('span', 'fx-q', word);
      q.tabIndex = 0;
      q.setAttribute('role', 'button');
      const tip = _el('span', 'ii-q__tip');
      if (ft || s.term) {
        const rows = _el('span', 'help-rows');
        if (ft) { rows.appendChild(_el('span', '', ft.label)); rows.appendChild(_el('span', '', _plain(ft.from) + ' → ' + _plain(ft.to))); }
        if (s.term && !/^(under|for )/.test(s.term)) { rows.appendChild(_el('span', '', 'Lasts')); rows.appendChild(_el('span', '', s.term)); }
        tip.appendChild(rows);
      }
      if (rule) tip.appendChild(_el('span', ft || s.term ? 'help-note' : '', rule));
      q.appendChild(tip);
      name.appendChild(q);
    } else name.appendChild(document.createTextNode(word));
    if (o.at) {
      const g = fxGroup(entry), at = entry.type === 'relations_delta' ? 'opinion' : _groupRank(g) === 1 ? g : '';
      if (at) name.appendChild(_el('span', 'fx-at', at));
    }
    row.appendChild(name);
    if (cells) {
      if (o.detail === 'inline' && ft) row.appendChild(_el('span', 'fx-from', _plain(ft.from) + ' → ' + _plain(ft.to)));
      if (s.val) row.appendChild(_el('b', '', s.val));
      if (s.term) { const t = _el('span', 'fx-term'); t.appendChild(_el('span', 'roman-ico roman-ico--hora')); t.appendChild(document.createTextNode(s.term)); row.appendChild(t); }
      if (/[a-z]{2}/i.test(s.val) && s.val.length > 14) row.classList.add('fx-row--phrase');
    }
    const under = cond || (o.detail === 'inline' ? rule : '');
    if (under) row.appendChild(_el('span', 'fx-row__if', under));
    return row;
  }

  /** Render the rows into a container, replacing its contents. What has no number is its words alone.
   *  Built as DOM nodes rather than an innerHTML string because the values are
   *  computed at runtime. Returns the number of rows rendered. opts.rich: the answers' row (_richRow). */
  function fxRender(spec, container, opts) {
    if (!container) return 0;
    container.textContent = '';
    const list = fxList(spec);
    list.forEach(entry => {
      const tone = fxTone(entry);
      const cells = _cells(entry);
      if (opts && opts.rich) { container.appendChild(_richRow(entry, tone, cells, opts)); return; }
      const row = document.createElement('span');
      row.className = 'fx-row' + (tone ? ' fx-row--' + tone : '');
      const tip = fxTip(entry);
      if (tip) row.title = tip;
      const name = document.createElement('span');
      name.className = 'fx-row__name';
      if (cells) {
        const ico = document.createElement('span');
        ico.className = 'roman-ico roman-ico--' + cells[0];
        ico.setAttribute('aria-hidden', 'true');
        row.appendChild(ico);
        name.textContent = cells[1];
        row.appendChild(name);
        const val = document.createElement('b');
        val.textContent = cells[2];
        row.appendChild(val);
        // a phrase for a value ("joins Marcus Licinius's army · no hire"): too long beside its name, it goes under it
        if (/[a-z]{2}/i.test(String(cells[2] || '')) && String(cells[2]).length > 14) row.classList.add('fx-row--phrase');
      } else {
        row.classList.add('fx-row--word');
        name.textContent = fxText(entry);
        row.appendChild(name);
      }
      container.appendChild(row);
    });
    return list.length;
  }

  // ── The ledger: an action's effects in groups (events-v2.md §8.13) ───────────
  // Never strung in a line: each row of one shape, and the rows under small captions by where they land —
  // the realm, a town or a man by name, the army, abroad, the council — side by side.

  /** The council's name in the people's words, for its caption: "Senate", "Council of chiefs". */
  function _councilWord() {
    const w = (II.flavour && II.flavour.t) ? II.flavour.t('council') : '';
    const s = String(w || 'Council').replace(/^the /i, '');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /** Where a row lands, its group's caption: 'Realm', 'Army', 'Abroad', the council's word, or a place by name
   *  (a town's or a man's rows: their `where`). '' for a row of words with no group. */
  function fxGroup(entry) {
    const p = (entry && entry.params) || {};
    switch (entry && entry.type) {
      case 'stat': case 'text': return p.group === 'Council' ? _councilWord() : (p.group || '');
      case 'influence_delta': return _councilWord();
      case 'relations_delta': case 'region_gain': case 'region_loss': return 'Abroad';
      case 'gold_flat': case 'income_delta': case 'unrest_delta': case 'war_exhaustion_delta': return p.where && entry.type === 'income_delta' ? p.where.replace(/ — for good$/, '') : 'Realm';
      case 'troops_delta': case 'fort_delta': case 'resist_delta': case 'building_delta': case 'romanization_flat_region': return p.where || 'Realm';
      case 'general_xp': case 'general_level': case 'general_gain': case 'general_loss': case 'grant_general_perk_slot': case 'army_reactivate': return p.where || 'Army';
      default: return '';
    }
  }
  /** The groups' order: the realm, then places by name, the army, abroad, the council, words last. */
  function _groupRank(g) {
    if (g === 'Realm') return 0;
    if (g === 'Army') return 2;
    if (g === 'Abroad') return 3;
    if (g === _councilWord()) return 4;
    return g ? 1 : 5;
  }

  /** Render the rows as a ledger in groups into the container (class fx-ledger). Returns the number of rows.
   *  opts.mode 'tone' (an event's answers, event-answer-effects.md): Gains, then Costs, then what is neither, each
   *  most important first (fxWeight), the rows rich (opts.detail, see _richRow) and saying where they land. */
  function fxLedger(spec, container, opts) {
    if (!container) return 0;
    container.textContent = '';
    container.classList.add('fx-ledger');
    const list = fxList(spec);
    container.classList.toggle('fx-ledger--none', !!list.length && list.every(e => e && e.type === 'none'));
    if (container.classList.contains('fx-ledger--none')) { container.textContent = fxText(list[0]); return list.length; }
    container.classList.toggle('fx-ledger--tone', !!(opts && opts.mode === 'tone'));
    if (opts && opts.mode === 'tone') {
      const ranked = list.map((e, i) => ({ e, i, w: fxWeight(e) })).sort((x, y) => y.w - x.w || x.i - y.i).map(x => x.e);
      [['good', 'Gains'], ['bad', 'Costs'], ['', '']].forEach(([t, k]) => {
        const rows = ranked.filter(e => fxTone(e) === t);
        if (!rows.length) return;
        const box = _el('span', 'fx-grp fx-grp--' + (t || 'other'));
        if (k) box.appendChild(_el('span', 'fx-grp__k fx-grp__k--' + t, k));
        const inner = _el('span', 'fx-rows');
        fxRender(rows, inner, { rich: true, at: true, detail: opts.detail || 'tip', now: opts.now });
        box.appendChild(inner);
        container.appendChild(box);
      });
      return list.length;
    }
    const groups = new Map();
    list.forEach(e => { const g = fxGroup(e); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(e); });
    [...groups.keys()].sort((x, y) => _groupRank(x) - _groupRank(y)).forEach(g => {
      const box = document.createElement('span');
      box.className = 'fx-grp';
      if (g) {
        const k = document.createElement('span');
        k.className = 'fx-grp__k';
        k.textContent = g;
        box.appendChild(k);
      }
      const rows = document.createElement('span');
      rows.className = 'fx-rows';
      fxRender(groups.get(g), rows);
      box.appendChild(rows);
      container.appendChild(box);
    });
    return list.length;
  }

  /** Two outcomes of one answer (a goal's in time and too late, a vote's carried and refused) as one table: what
   *  it moves in rows, a value column for each. Into the container (class fx-oc). Returns the number of rows. */
  function fxOutcomes(a, b, k1, k2, container) {
    if (!container) return 0;
    container.textContent = '';
    container.classList.add('fx-oc');
    const rows = new Map();
    const add = (e, col) => {
      const tmp = document.createElement('span');
      fxRender([e], tmp);
      const row = tmp.firstChild;
      if (!row) return;
      const g = fxGroup(e), name = ((row.querySelector('.fx-row__name') || {}).textContent) || '', key = g + '|' + name;
      if (!rows.has(key)) rows.set(key, { g, row, v: [null, null] });
      rows.get(key).v[col] = row;
    };
    fxList(a).forEach(e => add(e, 0));
    fxList(b).forEach(e => add(e, 1));
    const cell = (cls, text) => { const s = document.createElement('span'); s.className = cls; if (text != null) s.textContent = text; return s; };
    container.appendChild(cell(''));
    container.appendChild(cell('fx-oc__k', k1 || ''));
    container.appendChild(cell('fx-oc__k', k2 || ''));
    [...rows.values()].sort((x, y) => _groupRank(x.g) - _groupRank(y.g)).forEach(r => {
      const n = cell('fx-oc__n');
      const ico = r.row.querySelector('.roman-ico');
      if (ico) n.appendChild(ico.cloneNode(true));
      n.appendChild(cell('', ((r.row.querySelector('.fx-row__name') || {}).textContent) || ''));
      if (_groupRank(r.g) === 1) n.appendChild(cell('fx-oc__at', r.g));   // a place: the row says where
      container.appendChild(n);
      r.v.forEach(row => {
        const v = cell('fx-oc__v');
        if (row) {
          v.textContent = ((row.querySelector('b') || {}).textContent) || '✓';
          if (row.classList.contains('fx-row--good')) v.classList.add('fx-row--good');
          if (row.classList.contains('fx-row--bad')) v.classList.add('fx-row--bad');
        }
        container.appendChild(v);
      });
    });
    return rows.size;
  }

  // ── Answers: how they show what they do (event-answer-effects.md) ─────────────
  // The pop-up's answers and the council's sittings alike: on a PC, bars, each one's card beside the dialog as you
  // point at it, a click answering; on the phone, a column an answer, all of it in view, one button answering.

  /** 'hover' with a mouse that can point (not the touch build), 'cols' anywhere else. By the pointer, not the build. */
  function fxLayout() {
    const mouse = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    return mouse && !document.body.classList.contains('is-touch-build') ? 'hover' : 'cols';
  }

  /** The card of the answer under the pointer, beside `dialog` (on its right, else its left, else over it beside the
   *  bar), at the dialog's zoom — the topbar tips' look. Its gains and costs, most first, each number from today's to
   *  the new and the rule written out (nothing in it can be pointed at). o: { title, em (its price, chance), need (why
   *  it can't be taken), cost (its price in Au: the treasury after it), rows, goal, two: { done, fail, k1, k2 },
   *  quote, past (answered already: no numbers of today's) }. */
  function fxHoverCard(dialog, bar, o) {
    let c = document.getElementById('fx-hover');
    if (!c) {
      c = _el('div', 'fx-hover');
      c.id = 'fx-hover';
      c.setAttribute('role', 'tooltip');
      document.body.appendChild(c);
    }
    c.textContent = '';
    const t = _el('div', 'fx-hover__t');
    t.appendChild(_el('b', '', o.title || ''));
    const gold = Math.round((typeof G !== 'undefined' && G && G.gold) || 0);
    const em = o.need || (o.cost > 0 ? o.cost + ' Au' + (o.past ? '' : ' · ' + gold + ' → ' + (gold - o.cost)) : o.em || '');
    if (em) t.appendChild(_el('em', o.need ? 'ev-need' : '', em));
    c.appendChild(t);
    if (o.goal) {
      const g = _el('div', 'ev-goal');
      g.innerHTML = (II.dialog && II.dialog.ico ? II.dialog.ico('hora') : '');
      g.appendChild(document.createTextNode(o.goal));
      c.appendChild(g);
    }
    const led = _el('span');
    const n = fxLedger(o.rows || [], led, { mode: 'tone', detail: 'inline', now: !o.past });
    if (n) c.appendChild(led);
    if (o.two) { const oc = _el('span'); fxOutcomes(o.two.done, o.two.fail, o.two.k1, o.two.k2, oc); c.appendChild(oc); }
    if (!n && !o.two) c.appendChild(_el('span', 'fx-hover__none', o.cost > 0 ? 'Nothing else' : 'No effect'));
    if (o.quote) c.appendChild(_el('span', 'ev-quote', o.quote));
    c.hidden = false;
    const z = parseFloat(getComputedStyle(dialog).zoom) || 1;
    c.style.zoom = z;
    const card = dialog.getBoundingClientRect(), r = bar.getBoundingClientRect();
    const w = c.offsetWidth * z, h = c.offsetHeight * z, W = window.innerWidth, H = window.innerHeight, gap = 12;
    let x = card.right + gap;
    if (x + w > W - 8) x = card.left - gap - w;
    if (x < 8) x = r.left - gap - w;                              // a wide dialog: over its left side, beside the bar
    if (x < 8) x = Math.max(8, Math.min(W - w - 8, r.left));
    const y = Math.max(8, Math.min(H - h - 8, r.top));
    c.style.left = Math.round(x / z) + 'px';
    c.style.top = Math.round(y / z) + 'px';
  }
  function fxHoverHide() {
    const c = document.getElementById('fx-hover');
    if (c) c.hidden = true;
  }
  window.addEventListener('resize', fxHoverHide);

  II.fx = Object.assign(II.fx || {}, {
    list:  fxList,
    text:  fxText,
    tone:  fxTone,
    tip:   fxTip,
    render: fxRender,
    ledger: fxLedger,
    outcomes: fxOutcomes,
    group: fxGroup,
    timed: fxTimed,
    weight: fxWeight,
    now: fxNow,
    cond: fxCond,
    layout: fxLayout,
    hoverCard: fxHoverCard,
    hoverHide: fxHoverHide,
    TYPES: TYPES,
  });
})();
