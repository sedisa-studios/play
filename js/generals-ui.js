// ─────────────────────────────────────────────────────────────────────────────
// generals-ui.js — the general's page (docs/features/Implemented/general-wheel.md). II.generalsUi.
//
// One dialog for the commander the dock's portrait, the rail's skill chip and the Realm's commanders
// open. In the middle, his bust with his experience round it and his skills a wheel round that: four
// paths, each its first skill, three after it, a last one on each. On the left, what he is worth: an
// enemy's character, his abilities in battle, his battle and campaign modifiers added up, your council's blocs behind him. On
// the right, whatever is chosen: a skill (its short line, the data's `does`; the whole rule behind a ?),
// or the man himself (title, level, record, office). Pointing at an ability, a modifier or a bloc lights
// its skills on the wheel. Picking is select, then Choose: a pick is for good, and a phone has no hover
// to read a skill by. An enemy commander opens read-only, in his colours, while his host is scouted.
// (The dock's card is army-bar-card.js's.)
// generals.js keeps the rules (pickSkill, canPickSkill, dismissGeneral); this file only draws.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  const HUB = 'hub';             // _sel: the man himself, not a skill
  let _id = null, _sel = HUB;

  const esc = s => escapeHtml(String(s == null ? '' : s));
  const ico = (g, cls) => '<span class="roman-ico roman-ico--' + g + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
  const cardEl = () => document.getElementById('gen-card');
  const picks = g => +g.pendingSkillPick || 0;
  const theirs = g => !!(g && g.faction);
  const has = (g, id) => (g.skills || []).includes(id);
  const nodeOf = (g, id) => skillTreeForGen(g).find(n => n.id === id) || null;
  // (an enemy's next skills are not yours to see: only what he has)
  const stateOf = (g, n) => has(g, n.id) ? 'owned' : !theirs(g) && canPickSkill(g, n.id) ? 'open' : 'locked';
  const pathsOf = g => GENERAL_SKILL_PATHS[isAdmiral(g) ? 'sea' : 'land'];
  const armyWord = () => String(II.flavour.t('army') || 'army').toLowerCase();
  const cohortWord = g => String(II.flavour.t('cohort', g.faction) || 'cohort').toLowerCase();
  const placeIn = id => (typeof isSeaZone === 'function' && isSeaZone(id)) ? 'in the ' : 'at ';
  /** The ability a skill brings in battle (Battle V3, docs/features/battle-v3-stratagems.md §4), or null. */
  const abilityOf = n => (n && n.ability && window.GENERAL_ABILITIES && GENERAL_ABILITIES[n.ability]) || null;
  const abilityLine = (g, a) => 'Nearby ' + cohortWord(g) + 's ' + a.does + ' for ' + a.secs + '\u00a0s.';
  /** A skill and those that lead to it. */
  const wayTo = (g, id) => { const out = []; for (let n = nodeOf(g, id); n; n = n.req && nodeOf(g, n.req)) out.push(n.id); return out; };

  // ── what the game knows of him ──────────────────────────────────────────────

  /** Your council: its blocs, the one in office and its seats. Null for an enemy, or a realm without one. */
  function council(g) {
    if (theirs(g) || !window.politics || !politics.hasCouncil || !politics.hasCouncil()) return null;
    const c = (G.politics && G.politics.consuls) || null;
    return { table: politics.factionTable() || {}, office: c ? c.factionId : null, consuls: c };
  }
  const wants = (b, id) => !!(b && b.eligibility && Array.isArray(b.eligibility.perkAny) && b.eligibility.perkAny.includes(id));
  const backs = (g, b) => (g.skills || []).some(id => wants(b, id));
  const seatOf = (g, cn) => { const c = cn && cn.consuls; return c && c.military === g.id ? politics.say('seat1') : c && c.civil === g.id ? politics.say('seat2') : ''; };

  /** Where he is and what he is doing; `go` is where a click on it takes the map. */
  function where(g) {
    const army = g.armyId && G.armies ? G.armies[g.armyId] : null;
    const loc = army ? R(army.locationId) : null;
    if (army && loc) {
      const go = 'army:' + army.id, at = placeIn(army.locationId);
      if (Array.isArray(army.passengerGenerals) && army.passengerGenerals.includes(g.id)) return { glyph: 'navis', text: 'Aboard the fleet ' + at, place: loc.name, go };
      if (typeof isNavalArmy === 'function' && isNavalArmy(army)) return { glyph: 'navis', text: 'Commands the fleet ' + at, place: loc.name, go };
      const adj = theirs(g) && II.flavour.t('adj', g.faction);
      const host = !theirs(g) ? armyWord() : adj ? adj + ' host' : 'host of ' + (fac(g.faction).name || g.faction);
      return { glyph: 'gladii', text: 'Leads the ' + host + ' ' + at, place: loc.name, go };
    }
    const home = R(g.homeRegionId);
    return { glyph: 'urbs', text: (isAdmiral(g) ? 'Awaits a fleet' : 'Awaits troops') + ' at ', place: home ? home.name : '—', go: home ? 'region:' + home.id : '' };
  }

  /** The troop tiers your faction would unlock if he reached level `lv` (its tree reads its best general). */
  function tiersAt(g, lv) {
    if (theirs(g) || isAdmiral(g) || typeof getTroopTree !== 'function' || typeof _troopMetricsForFaction !== 'function') return [];
    const fid = II.utils.playerKey();
    const m = _troopMetricsForFaction(fid), have = (G.troopProgress && G.troopProgress[fid]) || {};
    if (lv <= (m.level || 1)) return [];
    const tree = getTroopTree(fid) || {}, out = [];
    TROOP_TREE_CLASS_ORDER.forEach(cls => (tree[cls] || []).forEach(n => {
      if (n.tier > Number(have[cls] || 1) && n.unlock.level > (m.level || 1) && n.unlock.level <= lv && (m.battles || 0) >= n.unlock.battles) out.push(n.name);
    }));
    return out;
  }

  /** A skill's line with his own words in it: his home city, his people's cohorts. */
  function words(g, text) {
    const home = R(g.homeRegionId);
    const t = text.replace('{home}', home ? home.name : 'home').replace('{cohort}', cohortWord(g));
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  const signed = n => (n < 0 ? '−' : '+') + Math.abs(n);

  /** What his skills add up to: { battle, camp }, each a list of { text, fig, from: the skills it comes from }.
   *  Two that change the same thing are one line, added up; one a later skill betters is left out (data's `better`). */
  function modifiers(g) {
    const out = { battle: [], camp: [] };
    const put = (list, text, fig, id) => {
      const was = list.find(l => l.text === text);
      if (!was) { list.push({ text, fig, from: [id] }); return; }
      was.from.push(id);
      const num = f => /^([+−])(\d+(?:\.\d+)?)(.*)$/.exec(f || ''), a = num(was.fig), b = num(fig);
      if (a && b) was.fig = signed(+(a[1] + a[2]).replace('−', '-') + +(b[1] + b[2]).replace('−', '-')) + a[3];
    };
    skillTreeForGen(g).forEach(n => {
      if (has(g, n.id) && !(n.better && has(g, n.better))) put(n.camp ? out.camp : out.battle, words(g, n.does[0]), n.does[1], n.id);
    });
    if (isAdmiral(g)) {
      // at sea his level counts too, and his damage multiplies: the battle's own sums
      const m = navalAdmiralBattleMods(g), set = (i, text, fig) => {
        const was = out.battle.find(l => l.text === text);
        if (was) was.fig = fig; else out.battle.splice(i, 0, { text, fig, from: [] });
      };
      set(0, 'Damage dealt', signed(Math.round((m.dealMult - 1) * 100)) + '%');
      set(1, 'Starting morale', signed(m.moraleBonus));
    }
    return out;
  }

  // ── the wheel: where each skill, its line and its path's name stand, from the bust at 0,0 ──
  const RING = [122, 186, 252], BUS = 153, SPREAD = 27, CENTRES = [-135, -45, 45, 135], HUB_R = 88;
  const BOX = { x: -300, y: -290, w: 600, h: 580 };
  const at = (r, deg) => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];
  const pt = p => p[0].toFixed(1) + ' ' + p[1].toFixed(1);
  const place = p => 'style="--x:' + (p[0] - BOX.x).toFixed(1) + 'px;--y:' + (p[1] - BOX.y).toFixed(1) + 'px"';

  function layout(g) {
    // `side`: where a skill's name stands, clear of every other skill and name: the first and the middle of the second
    // ring beside it, the outer two of the second ring towards the bust, the last ring away from it
    const pos = {}, side = {}, lines = [], heads = [];
    pathsOf(g).forEach((p, i) => {
      const a0 = CENTRES[i], T = skillTreeForGen(g).filter(n => n.path === p.key), t1 = T.find(n => n.tier === 1);
      const [ex, ey] = at(1, a0), beside = ex < 0 ? 'l' : 'r', away = ey < 0 ? 'u' : 'd', back = ey < 0 ? 'd' : 'u';
      pos[t1.id] = at(RING[0], a0); side[t1.id] = beside + ' gen-node--first-' + away;
      lines.push({ to: t1.id, d: 'M' + pt(at(HUB_R + 4, a0)) + 'L' + pt(at(RING[0], a0)) });
      T.filter(n => n.tier === 2).forEach((n, k) => {
        const a = a0 + (k - 1) * SPREAD, t3 = T.find(x => x.req === n.id);
        pos[n.id] = at(RING[1], a); side[n.id] = k === 1 ? beside : back + ' gen-node--narrow';
        lines.push({ to: n.id, d: 'M' + pt(at(RING[0], a0)) + 'L' + pt(at(BUS, a0))
          + (k === 1 ? '' : 'A' + BUS + ' ' + BUS + ' 0 0 ' + (k === 2 ? 1 : 0) + ' ' + pt(at(BUS, a))) + 'L' + pt(at(RING[1], a)) });
        pos[t3.id] = at(RING[2], a); side[t3.id] = away;
        lines.push({ to: t3.id, d: 'M' + pt(at(RING[1], a)) + 'L' + pt(at(RING[2], a)) });
      });
      const [x, y] = at(332, a0);
      heads.push({ p, xy: [x, y + (y < 0 ? -16 : 16)] });
    });
    return { pos, side, lines, heads };
  }

  /** His experience round the bust, a piece a point, open at the foot for his level. */
  function xpRing(g) {
    if (theirs(g)) return '<circle r="' + HUB_R + '" class="gen-ring"/>';
    const lv = g.level || 1, max = lv >= GENERAL_MAX_LEVEL, need = max ? 1 : generalXpToNext(lv), xp = max ? 1 : g.xp || 0;
    const gap = need > 1 ? Math.min(6, 60 / need) : 0, from = 102, step = 336 / need;
    let s = '';
    for (let i = 0; i < need; i++) {
      const a = from + i * step + gap / 2, b = from + (i + 1) * step - gap / 2;
      s += '<path class="gen-ring' + (i + 1 <= xp ? ' is-full' : '') + '" d="M' + pt(at(HUB_R, a)) + 'A' + HUB_R + ' ' + HUB_R + ' 0 ' + (b - a > 180 ? 1 : 0) + ' 1 ' + pt(at(HUB_R, b)) + '"/>';
    }
    return s;
  }

  function wheel(g) {
    const L = layout(g), way = _sel === HUB ? [] : wayTo(g, _sel), n = theirs(g) ? 0 : picks(g);
    const rank = l => has(g, l.to) ? 2 : way.includes(l.to) ? 1 : 0;   // the walked ones last, over the rest
    const svg = '<svg class="gen-wheel__lines" viewBox="' + [BOX.x, BOX.y, BOX.w, BOX.h].join(' ') + '" aria-hidden="true">'
      + L.lines.slice().sort((a, b) => rank(a) - rank(b)).map(l => '<path data-gen-line="' + l.to + '" class="gen-wire gen-path--' + nodeOf(g, l.to).path
        + ['', ' is-way', ' is-lit'][rank(l)] + '" d="' + l.d + '"/>').join('') + xpRing(g) + '</svg>';
    const heads = L.heads.map(h => '<span class="gen-pathname gen-path--' + h.p.key + '" ' + place(h.xy) + '>' + ico(h.p.glyph) + esc(h.p.label) + '</span>').join('');
    const nodes = skillTreeForGen(g).map(s => {
      const st = stateOf(g, s), a = abilityOf(s);
      return '<button type="button" data-gen-node="' + s.id + '" aria-pressed="' + (_sel === s.id) + '" class="gen-node gen-node--' + st + (a ? ' gen-node--ability' : '') + ' gen-node--name-' + L.side[s.id]
        + (n && st === 'open' ? ' is-pickable' : '') + (_sel === s.id ? ' is-on' : way.includes(s.id) ? ' is-way' : '') + '" ' + place(L.pos[s.id]) + '>'
        + '<i>' + ico(s.glyph) + '</i><b>' + esc(s.name) + (a ? '<em>' + esc(a.name) + '</em>' : '') + '</b></button>';
    }).join('');
    const src = II.portraits.src(g);
    return '<div class="gen-wheel">' + svg + heads + nodes
      + '<button type="button" class="gen-hub" data-gen-node="' + HUB + '" aria-pressed="' + (_sel === HUB) + '" aria-label="' + esc(g.name) + '" ' + place([0, 0]) + '>' + (src ? '<img src="' + src + '" alt="">' : '') + '</button>'
      + '<span class="gen-level" ' + place([0, HUB_R]) + '>' + ROMAN[Math.max(0, Math.min(7, (g.level || 1) - 1))] + '</span>'
      + '<span class="gen-under" ' + place([0, 111]) + '>Age ' + II.generals.age(g) + '</span>'
      + (n ? '<span class="gen-under gen-under--pick" ' + place([0, 132]) + '>' + (n > 1 ? n + ' skills' : 'A skill') + ' to choose</span>' : '') + '</div>';
  }

  // ── the two sides ───────────────────────────────────────────────────────────

  const group = (name, inner, q) => '<section class="gen-grp"><h3><span>' + esc(name) + '</span>' + (q || '') + '</h3>' + inner + '</section>';
  /** A line: what it is, by how much. `from`: the skills it comes from; the last of them lends its mark and its path's colour. */
  function line(g, text, fig, from) {
    const n = from && from.length ? nodeOf(g, from[from.length - 1]) : null, tag = n ? 'button' : 'div';
    return '<' + tag + (n ? ' type="button" data-gen-from="' + from.join(' ') + '"' : '') + ' class="gen-row' + (n ? ' gen-path--' + n.path : '') + '">'
      + (n ? ico(n.glyph) : '') + '<span>' + esc(text) + '</span>' + (fig == null || fig === '' ? '' : '<b>' + esc(fig) + '</b>') + '</' + tag + '>';
  }
  /** An ability's tile: in its path's colour if he has it, dark if not. Rally, every general's, has no skill. */
  function tile(g, n, count) {
    const a = abilityOf(n), on = !n || has(g, n.id), tip = a ? a.name + ': ' + abilityLine(g, a) : 'Rally: steadies his men. Every general has it.';
    return '<button type="button" class="gen-tile' + (n ? ' gen-path--' + n.path : '') + (on ? ' is-his' : '') + '" title="' + esc(tip) + '"' + (n ? ' data-gen-way="' + n.id + '"' : ' disabled') + '>'
      + '<i>' + ico(a ? a.mark : 'vexillum') + (count > 1 ? '<small>×' + count + '</small>' : '') + '</i><span>' + esc(a ? a.name : 'Rally') + '</span></button>';
  }
  /** A bloc's coin: gold if it backs him, outlined where a skill he hasn't learned would win it, dark if not. */
  const coin = (key, b, cls, note) => '<button type="button" class="gen-coin' + (cls ? ' ' + cls : '') + '" data-gen-bloc="' + esc(key) + '"><i>' + ico(b.glyph || 'capitolium')
    + (note ? '<small>' + note + '</small>' : '') + '</i><span>' + esc(b.label || key) + '</span></button>';
  const coins = html => '<div class="gen-tiles gen-tiles--blocs">' + html + '</div>';

  /** How an enemy judges a battle (generals.js generalCharacter): the four characters, his in its colour, and what his means. */
  function character(g) {
    const his = II.generals.character(g);
    if (!his) return '';
    const C = GENERAL_CHARACTERS;
    return group('Character', '<div class="gen-tiles gen-tiles--blocs">' + Object.keys(C).map(k => '<span class="gen-coin gen-who--' + k + (k === his ? ' is-his' : '') + '" title="' + esc(C[k].name + ': ' + C[k].does) + '"><i>'
      + ico(C[k].mark) + '</i><span>' + esc(C[k].name) + '</span></span>').join('') + '</div><p class="gen-who">' + esc(C[his].does) + '</p>',
      II.help.mark('How he judges a battle, his own whatever army he leads. It changes what he dares, not how strong his men are.', 'Character'));
  }

  function sheet(g, cn) {
    const m = modifiers(g), none = '<div class="gen-none">None</div>', army = g.armyId && G.armies ? G.armies[g.armyId] : null;
    const rows = list => list.map(l => line(g, l.text, l.fig, l.from)).join('') || none;
    let html = character(g);
    if (!isAdmiral(g)) {
      const rallies = generalBattleModsForBattle(g, null, true).rallyCharges;
      html += group('Abilities', '<div class="gen-tiles">' + tile(g, null, rallies) + skillTreeForGen(g).filter(abilityOf).map(n => tile(g, n)).join('') + '</div>',
        II.help.mark('Orders he can give in battle, once each. Every general can Rally.', 'Abilities'));
    }
    // (Battle V3 caps what his damage skills add up to: battle-rts-combat.js _skills)
    const cap = !isAdmiral(g) && window.BATTLE_RTS && BATTLE_RTS.skills && BATTLE_RTS.skills.stack;
    html += group('Battle modifiers', rows(m.battle), cap ? II.help.mark('In Advanced battles his damage skills together give at most +' + Math.round(cap * 100) + '%. Cavalry charge damage comes on top.', 'Battle modifiers') : '')
      + group('Campaign modifiers', rows(m.camp));
    // (the blocs want skills of the land: an admiral has none to offer them)
    const blocs = cn ? Object.keys(cn.table).filter(k => skillTreeForGen(g).some(n => wants(cn.table[k], n.id))) : [];
    if (blocs.length) {
      const rate = (typeof POLITICS_CONSTANTS !== 'undefined' && POLITICS_CONSTANTS.protegeGainPerTurn) || 2;
      const lobbies = !army && !seatOf(g, cn);
      // (a man who has served one group twice is its own man: he speaks for it at double, whatever he has learned; politics-promises.js)
      const own = k => !!(politics.promise && politics.promise.isOwnMan(g.id, k));
      html += group('Political support', coins(blocs.map(k => { const on = backs(g, cn.table[k]) || own(k); return coin(k, cn.table[k], on ? 'is-his' : '', on && lobbies ? '+' + rate * (own(k) ? 2 : 1) : ''); }).join('')),
        II.help.mark('In gold: he has a skill they want. In office he serves them at full strength. Without an army he wins them ' + rate + ' influence each a turn.', 'Political support'));
    }
    return '<aside class="gen-side gen-side--sheet">' + html + '</aside>';
  }

  /** The man himself: his title, level and record, his office, what the next level brings. */
  function manHtml(g, cn) {
    const lv = g.level || 1, max = lv >= GENERAL_MAX_LEVEL, b = g.battles || 0, since = b - (g.recordFrom || 0), seat = seatOf(g, cn);
    let rows = line(g, 'Level', ROMAN[lv - 1]);
    if (!theirs(g) && !max) rows += line(g, 'Experience', Math.round((g.xp || 0) * 10) / 10 + ' / ' + generalXpToNext(lv));
    rows += line(g, 'Battles', b);
    // (an older save's earlier battles had no count of wins)
    if (g.wins != null && since > 0) rows += line(g, since < b ? 'Won, of the last ' + since : 'Won', g.wins);
    if (seat) rows += line(g, seat, ((cn.table[cn.office] || {}).label) || '');
    // his terms in office, and the group he speaks for after two of theirs (politics-promises.js)
    const T = cn && !theirs(g) && politics.promise ? politics.promise.termsOf(g.id) : null;
    if (T && T.terms.length) rows += line(g, 'Terms in office', T.terms.reduce((s, t) => s + t.n, 0));
    if (T && T.own) rows += line(g, 'Speaks for', ((cn.table[T.own] || {}).label) || T.own);
    let html = '<div class="gen-facts">' + group(generalRank(g), rows) + '</div>';
    if (!theirs(g) && !max) html += group('Next level', line(g, 'Skills', '+1') + tiersAt(g, lv + 1).map(t => line(g, t, 'unlocked')).join(''));
    return html;
  }

  /** A skill: what it does, the ability it brings, the blocs that want it — and Choose. */
  function skillHtml(g, n, cn) {
    const a = abilityOf(n), his = has(g, n.id);
    let html = group(n.name, line(g, words(g, n.does[0]), n.does[1]) + (n.also ? line(g, words(g, n.also[0]), n.also[1]) : '')
      + (his && g.gift === n.id ? line(g, 'Learned from his ' + (g.giftKin || 'father')) : ''), II.help.mark(esc(n.desc), n.name));
    if (a) html += group('Ability', '<div class="gen-ability"><span class="gen-tile gen-path--' + n.path + (his ? ' is-his' : ' is-would') + '"><i>' + ico(a.mark) + '</i></span><p><b>' + esc(a.name) + '</b>' + esc(abilityLine(g, a)) + '</p></div>');
    const blocs = cn ? Object.keys(cn.table).filter(k => wants(cn.table[k], n.id)) : [];
    if (blocs.length) html += group('Political support', coins(blocs.map(k => coin(k, cn.table[k], his ? 'is-his' : 'is-would')).join('')));
    if (picks(g) && stateOf(g, n) === 'open') html += '<button type="button" class="btn ii-modal__btn ii-modal__btn--go" data-gen-choose>Choose</button>';
    return html;
  }

  function chosen(g, cn) {
    const n = _sel !== HUB && nodeOf(g, _sel);
    return '<aside class="gen-side gen-side--chosen' + (n ? ' gen-path--' + n.path : '') + '">' + (n ? skillHtml(g, n, cn) : manHtml(g, cn)) + '</aside>';
  }

  function head(g) {
    const w = where(g);
    let state = '';
    const hurt = II.generals.woundTurns(g);   // a wound he heals: his army holds meanwhile (generals.js)
    if (hurt) state += '<span class="gen-state gen-state--hurt">Wounded · ' + hurt + (hurt === 1 ? ' turn' : ' turns') + '</span>';
    if (theirs(g)) {
      const h = g.armyId && G.intel && G.intel['host:' + g.armyId];
      const tl = h && typeof h === 'object' && h.turnsLeft ? h.turnsLeft : 0;
      state += '<span class="gen-state">' + ico('oculus') + 'Scouted' + (tl ? ' · ' + tl + (tl === 1 ? ' turn' : ' turns') : '') + '</span>';
    }
    let tools = '';
    if (!theirs(g)) {
      const why = dismissBlocked(g);
      tools += '<button type="button" class="btn ii-modal__btn ii-modal__btn--danger gen-dismiss" data-gen-dismiss' + (why ? ' disabled' : '') + '>Dismiss' + (why ? '<small>' + esc(why) + '</small>' : '') + '</button>';
      const roster = rosterOf(), i = roster.findIndex(x => x.id === g.id);
      if (roster.length > 1) tools += '<span class="gen-pager"><button type="button" data-gen-step="-1" aria-label="Previous commander">‹</button><b>' + (i + 1) + ' of ' + roster.length
        + '</b><button type="button" data-gen-step="1" aria-label="Next commander">›</button></span>';
    }
    return '<div class="ii-modal__head gen-head"><span class="ii-modal__title" id="gen-name">' + esc(g.name) + '</span>'
      + '<button type="button" class="gen-place" title="' + esc(w.text + w.place) + '"' + (w.go ? ' data-gen-go="' + esc(w.go) + '"' : ' disabled') + '>' + ico(w.glyph) + esc(w.place) + '</button>' + state
      + '<span class="ii-modal__tools">' + tools + '<button type="button" class="btn ii-modal__close" data-dialog-close aria-label="Close">✕</button></span></div>';
  }

  /** The card's inside for commander `g`, with `_sel` chosen. */
  function html(g) {
    const cn = council(g);
    return head(g) + '<div class="gen-body">' + sheet(g, cn) + wheel(g) + chosen(g, cn) + '</div>';
  }

  // ── open, step, act ─────────────────────────────────────────────────────────

  /** Your commanders in the pager's order: by rank, then name — an order a pick doesn't reshuffle. */
  function rosterOf() {
    return playerGenerals().sort((a, b) => ((b.level || 1) - (a.level || 1)) || String(a.name).localeCompare(String(b.name)));
  }
  /** With nothing chosen yet: the furthest skill he can learn while one waits, else the man himself. */
  function firstSel(g) {
    if (theirs(g) || !picks(g)) return HUB;
    const open = skillTreeForGen(g).filter(n => canPickSkill(g, n.id)).sort((a, b) => b.tier - a.tier)[0];
    return open ? open.id : HUB;
  }
  const scouted = g => { const a = g.armyId && G.armies && G.armies[g.armyId]; return !!(a && typeof isHostScouted === 'function' && isHostScouted(a)); };

  function render() {
    const el = cardEl(), g = _id && G.generals && G.generals[_id];
    if (!el) return;
    if (!g) { close(); return; }
    const fd = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[g.faction || II.utils.playerKey()]) || {};
    el.className = 'ii-modal__card ii-modal__card--dialog gen-card' + (theirs(g) ? ' gen-card--theirs' : '');
    el.style.setProperty('--fc', fd.border || '');
    el.style.setProperty('--fl', fd.light || '');
    el.innerHTML = html(g);
    fit();
  }
  /** The card drawn as big as the window's own step (--ui-fit), and smaller where the window is narrower or lower than
   *  that: the wheel has one shape, so it is scaled, never wrapped or scrolled. On a phone it may grow a little. */
  function fit() {
    const el = cardEl(), box = el && el.parentElement;
    if (!el || !box || !box.clientWidth) return;
    el.style.setProperty('--gen-zoom', 1);
    const pad = parseFloat(getComputedStyle(box).paddingTop) || 0, touch = document.body.classList.contains('is-touch-build');
    const want = touch ? 1.15 : parseFloat(getComputedStyle(el).getPropertyValue('--ui-fit')) || 1;
    const z = Math.min(want, 0.97 * box.clientWidth / el.offsetWidth, (box.clientHeight - 2 * pad) / el.offsetHeight);
    el.style.setProperty('--gen-zoom', z.toFixed(3));
  }
  window.addEventListener('resize', () => { if (_id) fit(); });

  function open(id) {
    const g = G.generals && G.generals[id];
    if (!g || (theirs(g) && !scouted(g))) return;
    _id = id;
    _sel = firstSel(g);
    render();
    II.dialog.open('general-profile', { label: 'General profile', onClose: () => { _id = null; } });
    fit();
  }
  function close() { II.dialog.close('general-profile'); }
  function refresh() { if (_id && II.dialog.isOpen('general-profile')) render(); }

  /** The next commander that way: while another has a skill to choose, the next of those; else the next. */
  function step(d) {
    const roster = rosterOf(), n = roster.length;
    if (n < 2) return;
    const i = roster.findIndex(x => x.id === _id);
    const along = Array.from({ length: n - 1 }, (_, k) => roster[(i + d * (k + 1) + n) % n]);
    const g = along.find(x => picks(x)) || along[0];
    _id = g.id;
    _sel = firstSel(g);
    render();
  }

  /** Centre the map on where he is: his army selected in the dock, an enemy's host in the scout view. */
  function go(target) {
    const [kind, id] = String(target).split(':');
    const g = G.generals[_id];
    close();
    const centre = rid => { const r = R(rid); if (r && II.map && II.map.centreOn) II.map.centreOn(r); };
    if (kind === 'army' && G.armies[id]) {
      const a = G.armies[id];
      centre(a.locationId);
      if (g && theirs(g)) { if (typeof showScoutBar === 'function') showScoutBar(id); }
      else { G.selectedArmy = id; G.selected = a.locationId; if (typeof showArmyBar === 'function') showArmyBar(id); }
    } else if (kind === 'region') {
      centre(id);
      G.selected = id;
    }
    if (typeof updateSidebar === 'function') updateSidebar();
    if (typeof drawMap === 'function') drawMap();
  }

  /** Dismiss, after the game's own confirm says what goes with him. */
  function dismiss() {
    const g = G.generals[_id];
    if (!g || dismissBlocked(g)) return;
    const army = g.armyId && G.armies[g.armyId], loc = army && R(army.locationId);
    let text = 'He leaves your service.';
    if (army && loc) {
      if (Array.isArray(army.passengerGenerals) && army.passengerGenerals.includes(g.id)) text = 'He leaves the fleet and your service.';
      else if (isAdmiral(g)) text = 'The fleet ' + placeIn(army.locationId) + loc.name + ' stays at sea without an admiral.';
      else { const home = R(army.homeRegionId); text = 'His ' + armyWord() + ' ' + placeIn(army.locationId) + loc.name + ' disbands; its men go home' + (home ? ' to ' + home.name : '') + ', their ranks lost.'; }
    }
    II.dialog.confirm({ title: 'Dismiss ' + g.name + '?', text, yes: 'Dismiss', no: 'Keep him', danger: true }, () => { dismissGeneral(g.id); close(); });
  }

  /** Light these skills on the wheel, the rest stepping back (null: none); `wires` lights the lines to them too. */
  function mark(ids, wires) {
    const el = cardEl(), w = el && el.querySelector('.gen-wheel');
    if (!w) return;
    w.classList.toggle('is-marking', !!ids);
    w.querySelectorAll('[data-gen-node]').forEach(b => b.classList.toggle('is-marked', !!ids && ids.includes(b.getAttribute('data-gen-node'))));
    w.querySelectorAll('[data-gen-line]').forEach(b => b.classList.toggle('is-marked', !!ids && !!wires && ids.includes(b.getAttribute('data-gen-line'))));
  }
  const MARKS = '[data-gen-way],[data-gen-from],[data-gen-bloc]';
  function markFor(b) {
    const g = G.generals && G.generals[_id], key = b.getAttribute('data-gen-bloc');
    if (!g) return;
    if (b.hasAttribute('data-gen-way')) mark(wayTo(g, b.getAttribute('data-gen-way')), true);
    else if (b.hasAttribute('data-gen-from')) mark(b.getAttribute('data-gen-from').split(' '));
    else { const cn = council(g); if (cn && cn.table[key]) mark(cn.table[key].eligibility.perkAny); }
  }
  const markAt = e => (e.target.closest && e.target.closest('#general-profile') ? e.target.closest(MARKS) : null);
  document.addEventListener('mouseover', e => { const b = markAt(e); if (b) markFor(b); });
  document.addEventListener('mouseout', e => { const b = markAt(e); if (b && !b.contains(e.relatedTarget)) mark(null); });

  document.addEventListener('click', e => {
    const t = e.target.closest ? e.target : null;
    if (!t) return;
    const opener = t.closest('[data-gen-open]');
    if (opener) { open(opener.getAttribute('data-gen-open')); return; }
    if (!t.closest('#general-profile')) return;
    const b = t.closest('[data-gen-node],[data-gen-way],[data-gen-from],[data-gen-bloc],[data-gen-choose],[data-gen-step],[data-gen-go],[data-gen-dismiss]');
    if (!b || b.disabled) return;
    const choose = id => { _sel = id; render(); };
    if (b.hasAttribute('data-gen-node')) choose(b.getAttribute('data-gen-node'));
    else if (b.hasAttribute('data-gen-way')) choose(b.getAttribute('data-gen-way'));
    else if (b.hasAttribute('data-gen-from')) choose(b.getAttribute('data-gen-from').split(' ').pop());
    else if (b.hasAttribute('data-gen-bloc')) markFor(b);   // (a tap: there is no pointing at it)
    else if (b.hasAttribute('data-gen-choose')) { if (_id && _sel !== HUB) pickSkill(_id, _sel); }
    else if (b.hasAttribute('data-gen-step')) step(+b.getAttribute('data-gen-step'));
    else if (b.hasAttribute('data-gen-go')) go(b.getAttribute('data-gen-go'));
    else if (b.hasAttribute('data-gen-dismiss')) dismiss();
  });

  /** The card's inside for a commander and a chosen skill, or 'hub' for the man (default: as open() would choose). */
  function cardHtml(g, sel) {
    const keep = _sel;
    _sel = sel === undefined ? firstSel(g) : sel;
    try { return html(g); } finally { _sel = keep; }
  }

  II.generalsUi = Object.assign(II.generalsUi || {}, { open, close, refresh, cardHtml });
})();
