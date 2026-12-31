// ── MISSIONS — the panel ───────────────────────────────────────────────────────
// Campaign UI rework, the nav-panels slice (step 3). The topbar's laurel opens it. Two tabs:
// Conquests — the guidance mission, then each front as a lane of chapters, the selected mission
// on the right — and Deeds, each standing alone (shown once a faction's missions have them). The
// model is II.missions.view() (missions-engine.js). Rewards and objectives read in words: the same
// words in the panel, the reward Notice and the branch picker. The card fits any window
// (II.panelFit). Loads after missions-engine.js; the panel is wired once the page has parsed (below).
// ───────────────────────────────────────────────────────────────────────────

let _misTab = 'conquests';
let _misSel = null;

const _misEsc = s => escapeHtml(String(s == null ? '' : s));
const _misIco = g => '<span class="roman-ico roman-ico--' + g + '" aria-hidden="true"></span>';
const _misHelp = (html, label) => (II.help && II.help.mark) ? II.help.mark(html, label) : '';
const _misPct = v => (v > 0 ? '+' : '−') + Math.round(Math.abs(v || 0) * 100) + '%';
const _misSgn = n => (n < 0 ? '−' : '+') + Math.abs(Math.round(n || 0));
const _misN = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
const _misTitle = id => String(id || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const _misTown = id => ((typeof R === 'function' && R(id)) || {}).name || _misTitle(id);
const _misProv = id => ((typeof PROVINCE_GROUPS !== 'undefined' && PROVINCE_GROUPS[id]) || {}).name || _misTitle(id);
const _misBld = b => ((typeof BUILDING_CATALOG !== 'undefined' && BUILDING_CATALOG[b]) || {}).name || _misTitle(b);
const _misFac = fid => String((FACTION_DATA[fid] || {}).name || _misTitle(fid)).replace(/^(Kingdom|Empire) of /i, '');
const _misAnd = list => list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : (list[0] || '');
const _misK = (title, aside) => '<div class="mis-k"><span>' + title + '</span>' + (aside ? '<em>' + aside + '</em>' : '') + '</div>';

// ── words ────────────────────────────────────────────────────────────────────

/** A reward in words, from what applyMissionReward does with it: { g: glyph, t: text, once: granted
 *  once, bad: a cost, dead: written but read by nothing yet }. */
function missionRewardWords(r) {
  const p = (r && r.params) || {};
  const asm = II.flavour.t('assimilation.noun');
  switch (r && r.type) {
    case 'gold_flat': return { g: 'aureus', t: _misSgn(p.amount) + ' Au', once: true, bad: p.amount < 0 };
    case 'unrest_delta': return { g: 'torch', t: 'Unrest ' + _misSgn(p.amount), once: true, bad: p.amount > 0 };
    case 'war_exhaustion_delta': return { g: 'scutum', t: 'War exhaustion ' + _misSgn(p.amount), once: true, bad: p.amount > 0 };
    case 'income_pct_buff': return { g: 'aureus', t: _misPct(p.value) + ' income from every city' };
    case 'battle_stat_buff': {
      const v = Math.round((p.value || 0) * 100);
      if (p.key === 'infantry_attack') return { g: 'gladius', t: 'Infantry strike ' + v + '% harder' };
      if (p.key === 'infantry_defense_owned') return { g: 'scutum', t: 'Infantry take ' + v + '% less damage at home' };
      if (p.key === 'morale_global') return { g: 'vexillum', t: '+' + v + ' morale in every battle' };
      if (p.key === 'morale_owned') return { g: 'vexillum', t: '+' + v + ' morale at home' };
      return { g: 'gladii', t: _misTitle(p.key), dead: true };
    }
    case 'movement_pct_buff': return { g: 'equus', t: _misPct(p.value) + ' army movement', dead: true };
    case 'recruit_cost_pct': return { g: 'cohors', t: 'Recruiting ' + _misPct(p.value), bad: p.value > 0 };
    case 'upkeep_pct': return { g: 'cohors', t: 'Army upkeep ' + _misPct(p.value), bad: p.value > 0 };
    case 'building_cost_pct': return { g: 'urbs', t: 'Buildings ' + _misPct(p.value), bad: p.value > 0 };
    case 'merc_cost_pct': return { g: 'nummi', t: 'Mercenaries ' + _misPct(p.value), bad: p.value > 0 };
    case 'trade_pact_income_flat': return { g: 'nummi', t: '+' + (p.value || 0) + ' Au a turn per trade pact' };
    case 'unrest_decay_pct': return { g: 'torch', t: 'Unrest fades ' + Math.round((p.value || 0) * 100) + '% faster' };
    case 'timed': return { g: p.glyph || 'vexillum', t: (p.turns || 5) + ' turns: ' + (p.label || ''), once: true };
    case 'war_exhaustion_floor_reduction': return { g: 'scutum', t: 'War exhaustion caps ' + (p.value || 0) + ' lower' };
    case 'relations_delta': return { g: 'caduceus', t: 'Opinion of ' + _misFac(p.factionId) + ' ' + _misSgn(p.amount), once: true, bad: p.amount < 0 };
    case 'romanization_rate_pct': return { g: 'capitolium', t: asm + ' ' + Math.round((p.value || 0) * 100) + '% faster' };
    case 'romanization_flat_region': return { g: 'capitolium', t: '+' + (p.value || 0) + ' ' + asm.toLowerCase() + ' in ' + _misTown(p.regionId), once: true };
    case 'free_colonia_in_region': return { g: 'colonia', t: 'A ' + II.flavour.t('colony') + ' at ' + _misTown(p.regionId), once: true };
    case 'free_recruit_unit': return { g: 'cohors', t: (p.qty || 2) + ' ' + ({ cav: 'cavalry', arc: 'archers', light: 'light infantry' }[p.cls] || 'heavy infantry') + ' at ' + _misTown(p.regionId), once: true };
    case 'free_fort_tier_in_region': return { g: 'fort', t: 'The walls of ' + _misTown(p.regionId) + ' to level ' + (p.tier || 1), once: true };
    case 'grant_general_perk_slot': return { g: 'sol', t: 'Your best general: a skill to choose', once: true };
    case 'grant_dynasty_general': return { g: 'scutum', t: 'A general of your house joins you', once: true };
    case 'spawn_named_general': return { g: 'scutum', t: p.name + ' joins you', once: true };
    case 'upgrade_named_general': return { g: 'sol', t: p.name + ' +' + _misN(p.addLevels || 1, 'level'), once: true };
    case 'bloc_influence': return { g: 'capitolium', t: '+' + (p.amount || 0) + ' influence with the bloc in office', once: true };
    case 'envoy_effect_pct': return { g: 'caduceus', t: 'Envoys win ' + Math.round((p.value || 0) * 100) + '% more opinion and loyalty' };
    case 'client_loyalty': return { g: 'libra', t: '+' + (p.amount || 0) + ' loyalty with every client', once: true };
    case 'unlock_unit': return { g: 'cohors', t: 'Unlocks ' + _misTitle(p.unitId || p.id), dead: true };
    case 'unlock_mechanic': {
      const e = (typeof MISSION_UNLOCK_EFFECTS !== 'undefined' && MISSION_UNLOCK_EFFECTS[p.id]) || null;
      if (!e) return { g: 'laurus', t: _misTitle(p.id), dead: true };
      const what = [];
      if (e.income) what.push(_misPct(e.income) + ' income from every city');
      if (e.tradePact) what.push(_misPct(e.tradePact) + ' from every trade pact');
      if (e.recruit) what.push('recruiting ' + _misPct(-e.recruit));
      if (e.merc) what.push('mercenaries ' + _misPct(-e.merc));
      return { g: e.income ? 'aureus' : e.tradePact ? 'nummi' : 'cohors', t: _misTitle(p.id) + ': ' + what.join(', ') };
    }
  }
  return { g: 'laurus', t: _misTitle(r && r.type), dead: true };
}

/** The branch picker's line (missions-engine.js). */
function missionRewardText(rew) {
  return missionRewardWords(rew).t;
}

const _MIS_OBJ_GLYPH = {
  control_provinces_specific: 'vexillum', control_provinces_any_count: 'vexillum', control_province_cities_all: 'vexillum',
  control_region_city: 'vexillum', defeat_faction: 'gladii', field_armies_count: 'cohors', treasury_threshold: 'aureus',
  net_income_threshold: 'aureus', trade_pacts_count: 'nummi', markets_count_total: 'market', recruit_units_total: 'cohors',
  recruit_tier3_count: 'cohors', battles_won_total: 'gladii', battles_won_in_region: 'gladii', named_general_battles: 'sol',
  named_general_level: 'sol', pacts_active_count: 'caduceus', alliance_with_faction: 'caduceus', relations_threshold_with: 'caduceus',
  peace_streak: 'libra', romanization_threshold_count: 'capitolium', colonia_count: 'colonia', build_count_in_capital: 'urbs',
  roads_built_total: 'road', building_total_count: 'urbs', unrest_below_for_turns: 'torch', war_exhaustion_below: 'scutum',
  reduce_region_unrest_below: 'torch', espionage_actions_total: 'oculus', incite_count: 'oculus', sabotage_count: 'oculus',
  favourable_omens_battles_won: 'sol', auguries_performed: 'sol', reach_tier_count: 'urbs', city_population_total: 'urbs',
  multi_task: 'laurus', hold_provinces: 'vexillum', general_in_command: 'scutum', admiral_in_command: 'navis',
  capital_built: 'urbs', buildings_in_capital: 'urbs', naval_battles_won: 'navis', walls_stormed: 'turris', ports_blockaded: 'navis',
  envoy_at_power: 'caduceus', clients_count: 'libra', client_stage: 'libra', general_skills: 'sol', office_aligned: 'capitolium',
};

/** What an objective asks, in words (the engine's label carries only the count). */
function missionObjectiveWords(type, p) {
  p = p || {};
  const n = p.count || 1;
  switch (type) {
    case 'control_region_city': return _misTown(p.regionId) + ' is yours';
    case 'control_province_cities_all': return 'Every city of ' + _misProv(p.provinceId);
    case 'control_provinces_specific': return (p.provinceIds || []).map(_misProv).join(', ');
    case 'control_provinces_any_count': return 'Any ' + (p.count || (p.provinceIds || []).length) + ' of ' + (p.provinceIds || []).map(_misProv).join(', ');
    case 'defeat_faction': return _misFac(p.factionId) + ' destroyed';
    case 'field_armies_count': return _misN(n, 'army', 'armies') + ' in the field';
    case 'treasury_threshold': return (p.amount || 0) + ' Au in the treasury';
    case 'net_income_threshold': return (p.amount || 0) + ' Au a turn';
    case 'trade_pacts_count': return _misN(n, 'trade pact');
    case 'markets_count_total': return _misN(n, _misBld('market'));
    case 'recruit_units_total': return 'Recruit ' + (n === 1 ? 'a unit' : n + ' units');
    case 'recruit_tier3_count': return _misN(n, 'unit') + ' at tier III';
    case 'battles_won_total': return 'Win ' + _misN(n, 'battle');
    case 'battles_won_in_region': return 'Win ' + _misN(n, 'battle') + ' at ' + _misTown(p.regionId);
    case 'named_general_battles': return p.name + ' fights ' + _misN(n, 'battle');
    case 'named_general_level': return p.name + ' at level ' + (p.level || 5);
    case 'pacts_active_count': return _misN(n, 'pact') + ' in force';
    case 'alliance_with_faction': return 'An alliance with ' + _misFac(p.factionId);
    case 'relations_threshold_with': return 'Opinion of ' + _misFac(p.factionId) + ' at ' + (p.value || 0);
    case 'peace_streak': return _misN(n, 'turn') + ' at peace';
    case 'romanization_threshold_count': return _misN(n, p.conquered ? 'conquered city' : 'city', p.conquered ? 'conquered cities' : 'cities') + ' at ' + (p.threshold != null ? p.threshold : 70) + ' ' + II.flavour.t('assimilation.noun').toLowerCase();
    case 'colonia_count': return n + ' × ' + II.flavour.t('colony');
    case 'build_count_in_capital': return 'A ' + _misBld(p.building) + ' in ' + II.flavour.playerCapitalName();
    case 'roads_built_total': return _misN(n, 'road');
    case 'building_total_count': return n === 1 ? 'A ' + _misBld(p.building) : n + ' × ' + _misBld(p.building);
    case 'unrest_below_for_turns': return 'Unrest under ' + (p.threshold != null ? p.threshold : 30) + ' for ' + _misN(n, 'turn');
    case 'war_exhaustion_below': return 'War exhaustion under ' + (p.threshold || 0);
    case 'reduce_region_unrest_below': return 'Unrest under ' + (p.threshold || 30);
    case 'espionage_actions_total': return _misN(n, 'spy operation');
    case 'incite_count': return 'Incite unrest ' + _misN(n, 'time');
    case 'sabotage_count': return 'Sabotage ' + _misN(n, 'time');
    case 'favourable_omens_battles_won': return 'Win ' + _misN(n, 'battle') + ' under a good omen';
    case 'auguries_performed': return 'Read the omens ' + _misN(n, 'time');
    case 'reach_tier_count': return _misN(n, 'city', 'cities') + ' at tier ' + (p.tier || 3);
    case 'city_population_total': return (p.amount || 0) + ' people in your cities';
    case 'hold_provinces': return 'Every city of ' + _misAnd((p.provinceIds || []).map(_misProv));
    case 'destroy_faction': return _misFac(p.factionId) + ' destroyed or your vassal';
    case 'general_in_command': return n === 1 ? 'A general leads an army' : n + ' armies under generals';
    case 'admiral_in_command': return n === 1 ? 'An admiral commands a fleet' : n + ' fleets under admirals';
    case 'capital_built': return 'Build in ' + II.flavour.playerCapitalName();
    case 'buildings_in_capital': return _misAnd((p.buildings || []).map((b, i) => (i ? 'a ' : 'A ') + _misBld(b))) + ' in ' + II.flavour.playerCapitalName();
    case 'naval_battles_won': return 'Win ' + _misN(n, 'battle') + ' at sea';
    case 'walls_stormed': return n === 1 ? 'Storm a walled city' : 'Storm ' + n + ' walled cities';
    case 'ports_blockaded': return 'Blockade ' + _misN(n, 'enemy port') + ' at once';
    case 'envoy_at_power': return n === 1 ? 'An envoy at a great power\'s court' : n + ' envoys at great powers\' courts';
    case 'clients_count': return n === 1 ? 'A minor becomes your client' : _misN(n, 'client');
    case 'client_stage': return 'A client becomes ' + II.flavour.t('subjects.' + (p.stage || 'socius'));
    case 'general_skills': return 'A general with ' + _misN(n, 'skill');
    case 'office_aligned': return 'An aligned bloc in office';
  }
  return '';
}

// ── the parts ────────────────────────────────────────────────────────────────

const _misGlyph = node => node && node.objective ? (_MIS_OBJ_GLYPH[node.objective.type] || 'laurus') : 'laurus';
const _misFind = (view, id) => missionNodes(view).find(n => n.id === id) || null;

/** Where a mission sits: its front and chapter, or the first mission. */
function _misWhere(view, node) {
  const f = view.fronts.find(fr => fr.chapters.includes(node));
  if (f) return f.la + ' · ' + (f.chapters.indexOf(node) + 1) + ' of ' + f.chapters.length;
  const d = view.deeds.find(g => g.list.includes(node));
  return d ? d.k : 'The first mission';
}

/** A mission's pixel scene (missions-art.js), or '' when it has none. `lazy`: a card's, loaded as it
 *  scrolls into view; a large one is kept crisp by II.missionArt.sharpen. */
const _misArt = (node, cls, lazy) => {
  const src = node && II.missionArt ? II.missionArt.of(node) : '';
  if (!src) return '';
  return '<img class="' + cls + '" src="' + src + '" alt=""' + (lazy ? ' loading="lazy"' : ' data-sharp') + '>';
};

const _misMeter = prog => '<span class="mis-meter"><i style="--w:' + Math.max(0, Math.min(100, Math.round(100 * (prog.current || 0) / (prog.target || 1)))) + '%"></i></span>';

function _misRow(g, text, ok, right) {
  return '<div class="mis-task' + (ok ? '' : ' is-not') + '">' + _misIco(g) + '<span>' + text + '</span><b>' + (ok ? _misIco('check') : (right || '')) + '</b></div>';
}

function _misRewards(list) {
  return (list || []).map(r => {
    const w = missionRewardWords(r);
    return '<div class="mis-rew' + (w.bad ? ' is-bad' : '') + (w.dead ? ' is-dead' : '') + '">' + _misIco(w.g) + '<span>' + _misEsc(w.t) + '</span>'
      + (w.once ? '<i>once</i>' : '') + (w.dead ? '<i>does nothing yet</i>' : '') + '</div>';
  }).join('');
}

/** A mission's ask as rows: the lands to hold, its tasks, or its one count. */
function _misObjective(node, prog, st) {
  const o = node.objective || {}, p = o.params || {}, met = st === 'done' || st === 'claim';
  const held = II.missions.townHeld;
  switch (o.type) {
    case 'control_provinces_specific':
      return _misK('Hold') + (p.provinceIds || []).map(pid => _misRow('vexillum', _misEsc(_misProv(pid)), met || isProvinceControlledByRome(pid))).join('');
    case 'control_provinces_any_count': {
      const ids = p.provinceIds || [];
      return _misK('Hold', 'any ' + (p.count || ids.length) + ' of ' + ids.length) + ids.map(pid => _misRow('vexillum', _misEsc(_misProv(pid)), isProvinceControlledByRome(pid))).join('');
    }
    case 'control_province_cities_all': {
      const towns = (typeof townsInProvince === 'function') ? townsInProvince(p.provinceId) : [];
      return _misK('Hold', _misEsc(_misProv(p.provinceId))) + towns.map(t => _misRow('vexillum', _misEsc(t.name), met || held(t))).join('');
    }
    case 'control_region_city':
      return _misK('Hold') + _misRow('vexillum', _misEsc(_misTown(p.regionId)), met || held(R(p.regionId)));
    case 'hold_provinces': {
      const ids = p.provinceIds || [];
      const towns = [].concat(...ids.map(pid => (typeof townsInProvince === 'function') ? townsInProvince(pid) : []));
      return _misK('Hold', _misEsc(ids.map(_misProv).join(' · '))) + towns.map(t => _misRow('vexillum', _misEsc(t.name), met || held(t))).join('');
    }
    case 'destroy_faction': {
      // Destroyed (both rows) or vassalized (the last): the rows say what is so, the mission is met by either.
      const left = (G.regions || []).filter(r => r && r.owner === p.factionId && !r.isSea);
      const kneels = II.missions.kneels(p.factionId), razed = met && !kneels;
      const D = II.diplomacyUi;
      return _misK('Destroy', 'or vassalize') + '<div class="mis-rival" ' + (D ? D.colours(p.factionId) : '') + '>' + (D ? D.medal(p.factionId) : '')
        + '<div><b>' + _misEsc(_misFac(p.factionId)) + '</b><span>' + _misEsc(left.length ? _misN(left.length, 'town') + ' left: ' + left.map(r => r.name).join(', ') : 'No town left') + '</span></div></div>'
        + _misRow('vexillum', 'They hold no town', razed || !left.length)
        + _misRow('urbs', _misEsc(_misTown(p.capitalId)) + ' is yours', razed || held(R(p.capitalId)))
        + _misRow('capitolium', 'Or they kneel as your vassal', kneels);
    }
    case 'multi_task':
      return _misK('Tasks', o.mode === 'count' ? 'any ' + (o.countTarget || (o.tasks || []).length) : '') + (o.tasks || []).map((t, i) => {
        const sub = (prog.subs || [])[i] || {};
        const tr = (node.taskRewards || {})[t.id];
        const each = tr && tr.length ? '<em>' + _misEsc(tr.map(r => missionRewardWords(r).t).join(', ')) + '</em>' : '';
        return _misRow(_MIS_OBJ_GLYPH[t.type] || 'laurus', _misEsc(missionObjectiveWords(t.type, t.params) || sub.label || t.id) + each, met || sub.done);
      }).join('');
  }
  return _misK('Objective') + _misRow(_misGlyph(node), _misEsc(missionObjectiveWords(o.type, p) || prog.label),
    met || prog.done, (prog.target || 1) > 1 ? (prog.current || 0) + '/' + prog.target : '');
}

function _misBranches(node, st, fState) {
  const chosen = (fState.choices || {})[node.id];
  return _misK('Choose one') + '<div class="mis-branches">' + node.branches.map(b => '<div class="mis-branch' + (chosen === b.id ? ' is-on' : '') + '">'
    + '<b>' + _misEsc(b.label || b.id) + '</b>' + _misRewards(b.rewards)
    + (st === 'claim' && !chosen ? '<button type="button" class="btn mis-go" data-act="choose" data-id="' + _misEsc(node.id) + '" data-branch="' + _misEsc(b.id) + '">Choose</button>'
      : chosen === b.id ? '<span class="mis-ok">' + _misIco('check') + 'chosen</span>' : '')
    + '</div>').join('') + '</div>';
}

/** The selected mission: where it sits, its ask, what it waits on, what it gives. */
function _misDetail(view, node, fState) {
  if (!node) return '';
  const st = missionNodeState(node, fState), prog = objectiveProgress(node);
  const branched = Array.isArray(node.branches) && node.branches.length;
  const after = st === 'locked' ? _misK('After') + (node.prereqs || []).map(id => {
    const n = _misFind(view, id);
    return _misRow('laurus', _misEsc(n ? n.latinTitle : _misTitle(id)), false);
  }).join('') : '';
  return '<aside class="mis-det">' + _misArt(node, 'mis-det__art')
    + '<div class="mis-det__hd"><span class="mis-det__col">' + _misEsc(_misWhere(view, node)) + '</span>'
    + '<b>' + _misEsc(node.latinTitle) + (node.lore ? _misHelp(_misEsc(node.lore), 'History') : '') + '</b>'
    + '<span>' + _misEsc(node.englishTitle) + '</span></div>'
    + _misObjective(node, prog, st) + after
    + (branched ? _misBranches(node, st, fState) : _misK('Rewards') + _misRewards(node.rewards))
    + (st === 'claim' && !branched ? '<button type="button" class="btn mis-go" data-act="claim" data-id="' + _misEsc(node.id) + '">' + _misIco('laurus') + 'Claim</button>' : '')
    + '</aside>';
}

function _misNode(node, fState, cls, prev) {
  const st = missionNodeState(node, fState);
  const o = node.objective || {};
  const cap = o.type === 'destroy_faction';   // a front's end: a double border
  const early = st === 'claim' && prev && ['done', 'claim'].indexOf(missionNodeState(prev, fState)) < 0;
  const art = _misArt(node, 'mis-node__art', true);
  return '<button type="button" class="mis-node mis-node--' + st + (cls ? ' ' + cls : '') + (cap ? ' mis-node--cap' : '') + (art ? ' mis-node--art' : '') + (node.id === _misSel ? ' is-on' : '')
    + '" data-act="sel" data-id="' + _misEsc(node.id) + '">'
    + (art || '<span class="mis-node__g">' + _misIco(cls ? 'laurus' : _misGlyph(node)) + '</span>')
    + '<b>' + _misEsc(node.latinTitle) + '</b>'
    + (st === 'claim' ? '<span class="mis-node__mark mis-node__mark--claim">!</span>' : st === 'done' ? '<span class="mis-node__mark">' + _misIco('check') + '</span>' : '')
    + (early ? '<span class="mis-node__early">early</span>' : st === 'active' ? _misMeter(objectiveProgress(node)) : '')
    + '</button>';
}

function _misConquests(view, fState) {
  const lanes = view.fronts.map(f => '<div class="mis-lane"><div class="mis-lane__k"><b>' + _misEsc(f.la) + '</b>' + (f.en ? '<span>' + _misEsc(f.en) + '</span>' : '') + '</div>'
    + '<div class="mis-lane__row">' + f.chapters.map((n, i) => _misNode(n, fState, '', f.chapters[i - 1])).join('<span class="mis-link"></span>') + '</div></div>').join('');
  return '<div class="mis-split"><div class="mis-tree"><div class="mis-rootcol">' + _misNode(view.root, fState, 'mis-node--root') + '</div>'
    + '<div class="mis-lanes">' + lanes + '</div></div>' + _misDetail(view, _misFind(view, _misSel), fState) + '</div>';
}

function _misDeed(d, fState) {
  const st = missionNodeState(d, fState), prog = objectiveProgress(d), o = d.objective || {};
  const end = st === 'claim' ? '<button type="button" class="btn mis-go" data-act="claim" data-id="' + _misEsc(d.id) + '">Claim</button>'
    : st === 'done' ? '<span class="mis-ok">' + _misIco('check') + '</span>'
    : (prog.target || 1) > 1 ? '<span class="mis-count">' + (prog.current || 0) + '/' + prog.target + '</span>' : '';
  return '<div class="mis-deed mis-deed--' + st + '"><span class="mis-node__g">' + _misIco(_misGlyph(d)) + '</span>'
    + '<div class="mis-deed__t"><b>' + _misEsc(d.latinTitle) + (d.lore ? _misHelp(_misEsc(d.lore), 'History') : '') + '</b>'
    + '<span>' + _misEsc(o.type === 'multi_task' ? (o.tasks || []).map(t => missionObjectiveWords(t.type, t.params)).join(' · ') : missionObjectiveWords(o.type, o.params) || prog.label) + '</span>'
    + '<div class="mis-inline">' + (d.rewards || []).map(r => { const w = missionRewardWords(r); return '<i>' + _misIco(w.g) + _misEsc(w.t) + '</i>'; }).join('') + '</div></div>'
    + end + '</div>';
}

function _misDeeds(view, fState) {
  return '<div class="mis-deeds">' + view.deeds.map(gp => '<section><div class="mis-deeds__k">' + _misIco(gp.g || 'laurus') + _misEsc(gp.k) + '</div>'
    + gp.list.map(d => _misDeed(d, fState)).join('') + '</section>').join('') + '</div>';
}

// ── the panel ────────────────────────────────────────────────────────────────

const _misModal = () => document.getElementById('missions-modal');
const _misCard = () => document.querySelector('#missions-modal .ii-modal__card');
const _misBoxes = () => ['#missions-pane-conquests', '#missions-pane-deeds'].map(s => document.querySelector(s));

/** Recount the claimable missions (the order's coin, the tabs) and, while the panel is open, redraw it.
 *  refresh() calls it after every change. */
window.updateMissionPanel = function () {
  ensureMissionState();
  const view = missionView();
  const fState = missionFactionState(missionActiveFaction());
  const counts = missionClaimable();
  const nConq = counts.conquests, nDeeds = counts.deeds;
  II.topbar.wants('btn-missions', nConq + nDeeds ? 'ready' : '');

  const modal = _misModal();
  if (!modal || !modal.classList.contains('ii-modal--open') || !view) return;
  const hasDeeds = view.deeds.some(g => g.list.length);
  if (!hasDeeds) _misTab = 'conquests';
  if (!_misFind(view, _misSel)) {
    const lanes = [].concat(...view.fronts.map(f => f.chapters));
    const pick = lanes.find(n => missionNodeState(n, fState) === 'claim') || lanes.find(n => missionNodeState(n, fState) === 'active');
    _misSel = missionNodeState(view.root, fState) !== 'done' || !pick ? view.root.id : pick.id;
  }
  modal.querySelectorAll('[data-mis-tab]').forEach(b => {
    const which = b.getAttribute('data-mis-tab'), n = which === 'deeds' ? nDeeds : nConq;
    b.setAttribute('aria-selected', which === _misTab ? 'true' : 'false');
    if (which === 'deeds') b.hidden = !hasDeeds;
    const chip = b.querySelector('.mis-tab__n');
    if (chip) { chip.textContent = n; chip.hidden = !n; }
  });
  const conq = document.getElementById('missions-pane-conquests'), deeds = document.getElementById('missions-pane-deeds');
  // Both tabs drawn: the unseen one holds the card at the taller one's height (components.css .ii-modal__pane).
  if (conq) { conq.hidden = _misTab !== 'conquests'; conq.innerHTML = _misConquests(view, fState); }
  if (deeds) { deeds.hidden = _misTab !== 'deeds'; deeds.innerHTML = hasDeeds ? _misDeeds(view, fState) : ''; }
  if (II.panelFit) II.panelFit.fit(_misCard(), _misBoxes());
  if (conq && II.missionArt) II.missionArt.sharpen(conq);
};

// A Notice on the dialog shell (II.dialog, dialogs.css): where the mission sits, its names, then
// what it gave — in the panel's words, in the player's colour.
function showMissionRewardPopup(node) {
  const modal = document.getElementById('mission-reward-modal');
  const body = document.getElementById('mission-reward-body');
  if (!modal || !body || !II.dialog) return;
  const _fd = (typeof fac === 'function') ? fac(II.utils.playerKey()) : null;
  const view = missionView();
  const fState = missionFactionState(missionActiveFaction());
  const br = (node.branches || []).find(b => b.id === (fState.choices || {})[node.id]);
  // its tasks' pay comes with it (missions-engine.js _grantMissionNode): all the gold as one sum
  const all = (node.rewards || []).concat(br ? br.rewards || [] : [], ...Object.values(node.taskRewards || {}));
  const gold = all.filter(r => r.type === 'gold_flat'), got = all.filter(r => r.type !== 'gold_flat');
  if (gold.length) got.push({ type: 'gold_flat', params: { amount: gold.reduce((s, r) => s + r.params.amount, 0) } });
  II.dialog.accent(modal.querySelector('.ii-modal__card'), (_fd && (_fd.light || _fd.border)) || null);
  body.innerHTML = _misArt(node, 'notice__art') + '<div class="notice__eyebrow">' + _misEsc(view ? _misWhere(view, node) : II.flavour.playerName()) + '</div>'
    + '<div class="notice__title">' + _misEsc(node.latinTitle) + '</div>'
    + '<div class="notice__sub">' + _misEsc(node.englishTitle) + '</div>'
    + '<div class="notice__rewards"><div class="notice__eyebrow">Rewards</div>'
    + _misRewards(got) + '</div>';
  II.dialog.open(modal, { label: 'Mission reward' });
  if (II.missionArt) II.missionArt.sharpen(body);
  II.audio.play('missionComplete');
}

window.openMissionsModal = function () {
  const modal = _misModal();
  if (!modal) return;
  modal.classList.add('ii-modal--open');
  updateMissionPanel();
  if (II.panelFit) II.panelFit.watch(_misCard(), _misBoxes);
  if (II.nav) II.nav.registerLayer('missions:modal', {
    priority: II.nav.NAV_PRI.MODAL,
    group: 'panel',
    isOpen: () => { const m = _misModal(); return !!(m && m.classList.contains('ii-modal--open')); },
    close: window.closeMissionsModal,
    label: 'Missions',
  });
};

window.closeMissionsModal = function () {
  const modal = _misModal();
  if (!modal) return;
  modal.classList.remove('ii-modal--open');
  if (II.panelFit) II.panelFit.unwatch(_misCard());
  if (II.help && II.help.hide) II.help.hide();
  if (II.nav) II.nav.unregisterLayer('missions:modal');
};

function wireMissionsModal() {
  const btn = document.getElementById('btn-missions');
  const closeBtn = document.getElementById('missions-modal-close');
  const modal = _misModal();
  if (btn) btn.addEventListener('click', openMissionsModal);
  if (closeBtn) closeBtn.addEventListener('click', closeMissionsModal);
  if (!modal) return;
  // Esc is II.nav.closeTopmost() through the registered layer. The reward Notice is a dialog: its
  // Understood, Esc and a click outside close it (II.dialog).
  modal.addEventListener('click', e => {
    if (e.target === modal) { closeMissionsModal(); return; }
    const tab = e.target.closest('[data-mis-tab]');
    if (tab) { _misTab = tab.getAttribute('data-mis-tab'); updateMissionPanel(); return; }
    const b = e.target.closest('[data-act]');
    if (!b || !modal.contains(b)) return;
    const id = b.getAttribute('data-id');
    if (b.dataset.act === 'sel') { _misSel = id; updateMissionPanel(); }
    else if (b.dataset.act === 'claim') claimMissionReward(id);
    else if (b.dataset.act === 'choose') claimMissionWithChoice(id, b.getAttribute('data-branch'));
  });
}

// Wired when the page has parsed: missions-engine.js once did it from a setTimeout(0), which a busy
// page ran before this file had loaded (wireMissionsModal undefined — the panel never opened).
function _misInit() {
  ensureMissionState();
  wireMissionsModal();
  updateMissionPanel();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _misInit);
else _misInit();

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.missions = Object.assign(II.missions || {}, {
  openModal:      window.openMissionsModal,
  closeModal:     window.closeMissionsModal,
  rewardWords:    missionRewardWords,
  objectiveWords: missionObjectiveWords,
});
