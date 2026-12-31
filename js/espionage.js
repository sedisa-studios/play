// ─────────────────────────────────────────────────────────────────────────────
// espionage.js — the agents (docs/features/Implemented/espionage-rework.md). II.espionage.
//
// A corps of agents (G.agents) you recruit and post to someone else's city: one beside your land
// or an army of yours. An agent settles in over a turn. While it stays you know the city — its
// garrison, ships and walls — through G.intel, refreshed each turn (the fog, the Diplomacy panel
// and the panels read it), and at each turn's end it may be caught: likelier behind walls and a
// large garrison, less for a seasoned agent. In place, it runs one operation a turn: Sabotage,
// Undermine (the walls a level lower for two turns), Stir revolt (the city's disquiet, which
// fades; from 50 its garrison stops growing and its income halves, at 100 it revolts) or Forge
// a claim (ticked in diplomacy.js). The AI's agents in your cities may be caught by your walls
// and garrison (ai.js aiRunEspionage). Scout host, the army dock's scout view, stays a one-shot.
//
// The numbers are ESPIONAGE_CONSTANTS (data-game.js). The UI: the city dock's Agents tab
// (city-dock.js), the city's card (city-dock-card.js), the corps beside the envoys
// (diplomacy-ui-clients.js), the alert rail. End of turn: endTurn() from endturn.js.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const C = () => ESPIONAGE_CONSTANTS;
  const turn = () => (G && G.turn) || 1;
  const say = (msg, kind) => { if (typeof log === 'function') log(msg, kind); };
  const bump = (key, n) => { if (typeof bumpMissionCounter === 'function') bumpMissionCounter(key, n); };
  const men = r => (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0);
  const pct = p => Math.round(p * 100) + ' %';

  function _store() {
    if (!G.agents || typeof G.agents !== 'object') G.agents = {};
    return G.agents;
  }
  /** Your agents. */
  const list = () => Object.values(_store()).filter(Boolean);
  const get = id => _store()[id] || null;
  /** Your agent posted to (or on its way to) a city. */
  const agentAt = regionId => list().find(a => a.postedTo != null && String(a.postedTo) === String(regionId)) || null;

  // ── an agent's standing ──────────────────────────────────────────────────────
  const RANKS = ['Recruit', 'Veteran', 'Master'];
  function rank(a) {
    const o = a.ops || 0, at = C().rankOps;
    return o >= at[1] ? 2 : o >= at[0] ? 1 : 0;
  }
  const rankName = a => RANKS[rank(a)];
  /** 'Speculator Lucius' — the player's word for an agent, and the name. */
  const title = a => II.flavour.t('agent') + ' ' + a.name;

  /** The claim an agent is forging (a faction's claimForge naming it), or null. */
  function forgeOf(a) {
    const F = (G.diplomacy && G.diplomacy.factions) || {};
    for (const fid in F) {
      const cf = F[fid] && F[fid].claimForge;
      if (cf && cf.agentId === a.id) return cf;
    }
    return null;
  }
  /** 'free' · 'travelling' (in place next turn) · 'placed' · 'forging' · 'returning' (free next turn). */
  function status(a) {
    if (a.postedTo == null) return (a.returns || 0) > turn() ? 'returning' : 'free';
    if ((a.arrives || 0) > turn()) return 'travelling';
    return forgeOf(a) ? 'forging' : 'placed';
  }
  const free = () => list().filter(a => status(a) === 'free');

  // ── what you know of a city ──────────────────────────────────────────────────
  function intel(regionId) {
    if (!G || !G.intel || regionId == null) return null;
    const e = G.intel[regionId] !== undefined ? G.intel[regionId] : G.intel[String(regionId)];
    return e !== undefined && (typeof e !== 'object' || e.turnsLeft > 0) ? e : null;
  }
  const _yourClient = r => {
    const s = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[r.owner];
    return !!(s && II.utils.isPlayerKey(s.liege));
  };
  const _yourAlly = r => {
    const f = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[r.owner];
    return !!(f && f.state === 'alliance');
  };
  /** Whose a city is, if it is no place for your agents: yours, your subject's, your ally's. */
  const _friendlyWord = r => II.utils.isPlayerKey(r.owner) ? 'now yours' : _yourClient(r) ? 'now your subject’s'
    : _yourAlly(r) ? 'now your ally’s' : '';
  /** 'uncharted' · 'charted' · 'observed' (in sight) · 'intel' (an agent's report, or your client) ·
   *  'full' (no fog). The garrison is known at 'intel' and 'full' only. */
  function knowledge(r) {
    if (!r) return 'uncharted';
    if (!II.fog || !II.fog.active()) return 'full';
    if (II.utils.isPlayerKey(r.owner) || _yourClient(r)) return 'intel';
    if (!II.fog.isExplored(r.id)) {
      // your own border is no mystery: a neighbour is charted even before it is explored
      return adj(r.id).some(id => { const n = R(id); return n && II.utils.isPlayerKey(n.owner); }) ? 'charted' : 'uncharted';
    }
    if (intel(r.id)) return 'intel';
    return II.fog.isVisible(r.id) ? 'observed' : 'charted';
  }
  const knows = r => { const k = knowledge(r); return k === 'intel' || k === 'full'; };

  // ── the risks ────────────────────────────────────────────────────────────────
  function _politics(ch) {
    const m = window.politics && typeof politics.activeModifiers === 'function' ? politics.activeModifiers().spyDetectionMult : 1;
    return typeof m === 'number' ? ch * m : ch;
  }
  const _rankMult = a => C().rankMult[rank(a)];
  /** An agent's chance of being caught at a turn's end in r: the city's watch, politics, its rank. */
  function risk(a, r) {
    const c = C();
    const watch = Math.min(c.catchCap, c.catchBase + (r.fort || 0) * c.catchPerFort + Math.floor(men(r) / 10) * c.catchPerTenMen);
    return Math.min(0.95, _politics(watch) * _rankMult(a));
  }
  /** An operation's own chance of getting the agent caught. Forge's is diplomacy.js's, a turn. */
  function opRisk(a, op) {
    const base = op === 'forge' ? ((typeof DIPLOMACY_CONSTANTS !== 'undefined' && DIPLOMACY_CONSTANTS.forgeClaimDetect) || 0.18) : C().ops[op].risk;
    return Math.min(0.95, _politics(base) * _rankMult(a));
  }

  // ── the corps ────────────────────────────────────────────────────────────────
  function recruit() {
    const c = C();
    if (list().length >= c.agentCap) return { ok: false, why: 'The corps is full (' + c.agentCap + ' agents)' };
    if (G.gold < c.agentCost) return { ok: false, why: 'Need ' + c.agentCost + ' Au' };
    actions.spendGold(c.agentCost, 'recruit_agent');
    const taken = new Set(list().map(a => a.name));
    let name = 'Lucius';
    for (let i = 0; i < 12; i++) {
      name = String(pickRandomGeneralName()).split(' ')[0];
      if (!taken.has(name)) break;
    }
    const id = 'agt_' + turn() + '_' + Math.floor(Math.random() * 1e6);
    _store()[id] = { id, name, ops: 0, postedTo: null };
    say(title(_store()[id]) + ' joins your agents.', 'ev');
    return { ok: true, id };
  }

  /** Can an agent be posted to r? Someone else's charted city, beside your land or an army of yours. */
  function postable(r) {
    if (!r || r.isSea || isSeaZone(r.id)) return { ok: false, why: 'Not a city' };
    if (II.utils.isPlayerKey(r.owner)) return { ok: false, why: 'Yours' };
    if (_yourClient(r)) return { ok: false, why: 'Your client hides nothing from you' };
    if (_yourAlly(r)) return { ok: false, why: 'Your ally' };
    if (knowledge(r) === 'uncharted') return { ok: false, why: 'Uncharted' };
    if (agentAt(r.id)) return { ok: false, why: 'An agent of yours is there' };
    const army = id => Object.values(G.armies || {}).some(x => x && String(x.locationId) === String(id) && II.utils.isPlayerKey(_armyFaction(x)));
    const near = army(r.id) || adj(r.id).some(id => { const n = R(id); return (n && II.utils.isPlayerKey(n.owner)) || army(id); });
    return near ? { ok: true } : { ok: false, why: 'Not beside your land or an army of yours' };
  }

  function post(agentId, regionId) {
    const a = get(agentId), r = R(regionId);
    if (!a || !r) return { ok: false, why: 'No such agent' };
    if (status(a) !== 'free') return { ok: false, why: title(a) + ' is not free' };
    const p = postable(r);
    if (!p.ok) return p;
    a.postedTo = r.id;
    a.arrives = turn() + 1;
    delete a.returns;
    bump('espionageActions', 1);
    say(title(a) + ' sets out for ' + r.name + ' — in place next turn.', 'ev');
    return { ok: true };
  }

  /** The claim agent a is forging, abandoned. True if there was one. */
  function _abandonForge(a) {
    const cf = forgeOf(a);
    if (!cf) return false;
    const F = G.diplomacy.factions;
    for (const fid in F) if (F[fid] && F[fid].claimForge === cf) F[fid].claimForge = null;
    return true;
  }

  /** Home next turn; a claim being forged is abandoned. */
  function recall(agentId) {
    const a = get(agentId);
    if (!a || a.postedTo == null) return { ok: false };
    const r = R(a.postedTo), cf = _abandonForge(a);
    a.postedTo = null;
    delete a.arrives;
    a.returns = turn() + 1;
    say(title(a) + ' leaves ' + (r ? r.name : 'the city') + (cf ? ', the claim abandoned' : '') + ' — home next turn.', 'ev');
    return { ok: true };
  }

  /** The city an agent was posted to changed hands (actions.captureRegion → diplomacy): it comes home —
   *  it was sent against the old masters, and its claim on them is abandoned (D3). */
  function cityChanged(regionId) {
    const a = agentAt(regionId);
    if (!a) return;
    const r = R(regionId), cf = _abandonForge(a);
    a.postedTo = null;
    delete a.arrives;
    a.returns = turn() + 1;
    say(title(a) + ' comes home from ' + (r ? r.name : 'the city') + ', ' + ((r && _friendlyWord(r)) || 'in new hands')
      + (cf ? '; the claim is abandoned' : '') + '.', 'ev');
  }

  // Caught: the agent is lost; a great power holds it against you and tightens its guard.
  function _caught(a, r, doing) {
    delete _store()[a.id];
    const owner = r.owner;
    const great = !isIndependentOwner(owner) && !!(G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[owner]);
    if (great) {
      addOpinionModifier(owner, { id: 'spy_detected', label: 'Spy detected', value: -20, decayPerTurn: 1, expiresTurn: turn() + 12 });
      if (typeof aiReactToDetectedSpy === 'function') aiReactToDetectedSpy(owner, r);
    }
    say(title(a) + ' is caught' + (doing ? ' ' + doing : '') + ' in ' + r.name + (great ? ' — ' + fac(owner).name + ' will remember it.' : ' and lost.'), 'ba');
  }

  // An operation come through: the agent's count, and its rank.
  function _done(a) {
    const was = rank(a);
    a.ops = (a.ops || 0) + 1;
    if (rank(a) > was) say(title(a) + ' is now a ' + rankName(a) + '.', 'go');
  }

  // ── the operations ───────────────────────────────────────────────────────────
  const _homeOwner = r => startNativeOf(r.id);
  const _capital = r => factionCapitalRegion(r.owner) === r;

  /** The operations agent a can run in its city r, each with its verb and why not. */
  function ops(a, r) {
    const c = C(), st = status(a);
    const why0 = G.phase !== 'campaign' ? 'Not now'
      : _friendlyWord(r) ? 'The city is ' + _friendlyWord(r)
      : st === 'travelling' ? 'In place next turn'
      : st === 'forging' ? 'Forging a claim'
      : a.lastOp === turn() ? 'Once a turn' : '';
    const verb = (word, cost, why) => {
      const w = why0 || why || (G.gold < cost ? 'Need ' + cost + ' Au' : '');
      return { word: word + ' · ' + cost + ' Au', ok: !w, why: w };
    };
    const caught = op => pct(opRisk(a, op)) + ' caught';
    const out = [];
    const known = knows(r);
    out.push({ id: 'sabotage', cat: 'military', glyph: 'gladius', name: 'Sabotage', cost: c.ops.sabotage.cost,
      line: 'Sabotage', sub: '2–3 of their men · ' + caught('sabotage'),
      help: 'Your agent fires the stores and the barracks: two or three of the garrison lost, of any kind.',
      verb: verb('Sabotage', c.ops.sabotage.cost, known && men(r) <= 1 ? 'No garrison to strike' : '') });
    const down = r.wallsDown || 0;
    out.push({ id: 'undermine', cat: 'military', glyph: 'turris', name: 'Undermine', cost: c.ops.undermine.cost,
      line: 'Undermine', sub: down ? 'undermined · ' + down + ' turn' + (down === 1 ? '' : 's') + ' left' : 'walls a level lower · ' + caught('undermine'),
      help: 'The walls lose a level for ' + c.ops.undermine.turns + ' turns, until they are repaired — for your assault.',
      verb: verb('Undermine', c.ops.undermine.cost, down ? 'Undermined already' : (r.fort || 0) < 1 ? 'No walls' : '') });
    const dq = Math.round(r.disquiet || 0), cap = _capital(r);
    out.push({ id: 'stir', cat: 'strategic', glyph: 'torch', name: 'Stir revolt', cost: c.ops.stir.cost,
      line: 'Stir revolt', sub: 'disquiet ' + dq + ' → ' + Math.min(cap ? c.disquietRevolt - 1 : c.disquietRevolt, dq + c.ops.stir.disquiet) + ' · ' + caught('stir'),
      help: 'Disquiet +' + c.ops.stir.disquiet + '; it fades ' + c.disquietFade + ' a turn. From ' + c.disquietUnsettled
        + ' the garrison stops growing and the income halves. At ' + c.disquietRevolt + ' the city revolts: one its ruler took goes back to its own people, a home city loses half its garrison. A capital never revolts.',
      verb: verb('Stir', c.ops.stir.cost, cap && dq >= c.disquietRevolt - 1 ? 'A capital never revolts' : '') });
    const DC = typeof DIPLOMACY_CONSTANTS !== 'undefined' ? DIPLOMACY_CONSTANTS : {};
    const f = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[r.owner];
    const held = f && diploActiveCB(r.owner);
    const forgeWhy = !f ? 'Only against a great power'
      : !f.contact ? 'No contact with them'
      : f.state === 'war' ? 'At war already'
      : f.state !== 'peace' && f.state !== 'cold_war' ? 'A treaty stands'
      : f.claimForge ? 'A claim is being forged'
      : held && held.expiresTurn == null ? 'You hold a claim on them' : '';
    out.push({ id: 'forge', cat: 'civic', glyph: 'volumen', name: 'Forge claim', cost: c.ops.forge.cost,
      line: 'Forge a claim', sub: (DC.forgeClaimTurns || 3) + ' turns · ' + pct(opRisk(a, 'forge')) + ' caught a turn',
      help: 'Forged documents give you a claim on ' + r.name + ': a war goal against ' + fac(r.owner).name + ' for 15 turns. The agent is busy until it is done.',
      verb: verb('Forge', c.ops.forge.cost, forgeWhy) });
    return out;
  }

  function run(agentId, op) {
    const a = get(agentId), r = a && a.postedTo != null ? R(a.postedTo) : null;
    if (!a || !r) return { ok: false };
    const o = ops(a, r).find(x => x.id === op);
    if (!o || !o.verb.ok) return { ok: false, why: o && o.verb.why };
    actions.spendGold(o.cost, 'spy_' + op);
    a.lastOp = turn();
    bump('espionageActions', 1);
    if (op === 'forge') {
      II.audio.play('spy');
      const turns = (typeof DIPLOMACY_CONSTANTS !== 'undefined' && DIPLOMACY_CONSTANTS.forgeClaimTurns) || 3;
      G.diplomacy.factions[r.owner].claimForge = { targetRegionId: r.id, readyTurn: turn() + turns, agentId: a.id };
      say(title(a) + ' begins forging a claim on ' + r.name + ' — ready in ' + turns + ' turns.', 'ev');
      return { ok: true };
    }
    const doing = { sabotage: 'firing the stores', undermine: 'under the walls', stir: 'stirring the crowds' }[op];
    if (Math.random() < opRisk(a, op)) { II.audio.play('spyCaught'); _caught(a, r, doing); return { ok: true, caught: true }; }
    II.audio.play('spy');   // the deed done: its sound after the dice, so a capture sounds its own
    if (op === 'sabotage') {
      const n = 2 + Math.floor(Math.random() * 2);
      let lost = 0;
      for (; lost < n && men(r) > 1; lost++) {
        let i = Math.floor(Math.random() * men(r));
        const k = ['troops', 'lightInf', 'cavalry', 'archers'].find(key => (i -= (r[key] || 0)) < 0);
        r[k]--;
      }
      bump('spySabotageCount', 1);
      say('Sabotage in ' + r.name + ': ' + lost + ' of the garrison lost.', 'go');
    } else if (op === 'undermine') {
      r.fort = Math.max(0, (r.fort || 0) - 1);
      r.wallsDown = C().ops.undermine.turns;
      say('The walls of ' + r.name + ' are undermined — a level lower for ' + r.wallsDown + ' turns.', 'go');
    } else if (op === 'stir') {
      const c = C(), top = _capital(r) ? c.disquietRevolt - 1 : c.disquietRevolt;
      r.disquiet = Math.min(top, (r.disquiet || 0) + c.ops.stir.disquiet);
      bump('spyInciteCount', 1);
      if (r.disquiet >= c.disquietRevolt) _revolt(r);
      else say('Disquiet in ' + r.name + ' rises to ' + Math.round(r.disquiet) + '.', 'go');
    }
    _done(a);
    return { ok: true };
  }

  // A city at the end of its patience: one its ruler took goes back to its own people (an
  // independent minor); a home city — or one with no people of its own to return to — loses
  // half its garrison in the streets.
  function _revolt(r) {
    const owner = r.owner, them = fac(owner).name;
    const native = nativeIndependentOwnerForRegion(r);
    delete r.disquiet;
    if (_homeOwner(r) !== owner && native !== 'neutral' && native !== owner) {
      actions.captureRegion(r.id, native);
      r.troops = Math.max(r.troops || 0, 4);
      if (typeof syncTownOwnership === 'function') syncTownOwnership();
      say(r.name + ' rises against ' + them + ' and returns to ' + _diploThe(fac(native).name, native) + '!', 'go');
    } else {
      ['troops', 'lightInf', 'cavalry', 'archers'].forEach(k => { r[k] = Math.floor((r[k] || 0) / 2); });
      say(r.name + ' rises against ' + them + ' — half its garrison falls in the streets.', 'go');
    }
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
  }

  /** Disquiet from which a city's garrison stops growing and its income halves (ai.js, ai-strategy.js). */
  const unsettled = r => !!r && (r.disquiet || 0) >= C().disquietUnsettled;

  // diplomacy.js's claim tick: the forger caught (lost — the tick has logged it and its price)
  // or done (an operation come through).
  function forgeEnded(agentId, caught) {
    const a = get(agentId);
    if (!a) return;
    if (!caught) { _done(a); return; }
    delete _store()[a.id];
    say(title(a) + ' is lost with it.', 'ba');
  }

  // ── the AI's agents in your cities ───────────────────────────────────────────
  /** An AI operation in your city r: caught by its walls and garrison? (ai.js aiRunEspionage) */
  function catchAi(fid, r) {
    const c = C();
    const ch = Math.min(c.aiCatchCap, c.aiCatchBase + (r.fort || 0) * c.aiCatchPerFort + Math.floor(men(r) / 10) * c.aiCatchPerTenMen);
    if (Math.random() >= ch) return false;
    const who = II.flavour.t('adj', fid) ? II.flavour.adj('a', fid) + ' agent' : 'an agent of ' + fac(fid).name;
    say('Caught ' + who + ' in ' + r.name + '.', 'go');
    return true;
  }

  // ── the turn's end (endturn.js, after the intel decay) ───────────────────────
  function endTurn() {
    if (!G || !Array.isArray(G.regions)) return;
    const c = C();
    for (const r of G.regions) {
      if (!r) continue;
      if (r.disquiet && (II.utils.isPlayerKey(r.owner) || (r.disquiet -= c.disquietFade) <= 0)) delete r.disquiet;
      if (r.wallsDown && --r.wallsDown <= 0) {
        delete r.wallsDown;
        r.fort = Math.min(3, (r.fort || 0) + 1);
      }
    }
    for (const a of list()) {
      if (a.returns && a.returns <= turn()) delete a.returns;
      if (a.postedTo == null) continue;
      const r = R(a.postedTo);
      if (!r || _friendlyWord(r)) {             // yours, or your subject's or your ally's since (D3)
        _abandonForge(a);
        say(title(a) + ' comes home' + (r ? ' from ' + r.name + ', ' + _friendlyWord(r) : '') + '.', 'ev');
        a.postedTo = null;
        delete a.arrives;
        continue;
      }
      // in place through the turn just ended (a forger's risk is the claim's, in diplomacy.js)
      if (a.arrives < turn() && !forgeOf(a) && Math.random() < risk(a, r)) { _caught(a, r, ''); continue; }
      if (a.arrives === turn()) {
        if (typeof establishContact === 'function') establishContact(r.owner, 'espionage');
        if (II.fog && II.fog.reveal) II.fog.reveal(r.id);
        say(title(a) + ' is in place in ' + r.name + '.', 'ev');
      }
      if (a.arrives <= turn()) G.intel[r.id] = { report: men(r) + ' men · fort ' + (r.fort || 0), turnsLeft: 1, agent: a.id };
    }
    if (typeof markFogDirty === 'function') markFogDirty();
  }

  /** Cities a free agent could be posted to now (the alert rail's chip): your enemies' first, then
   *  the great powers', then the free peoples'. */
  function targets() {
    const order = r => {
      const f = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[r.owner];
      return f && f.state === 'war' ? 0 : f ? 1 : 2;
    };
    return (G.regions || []).filter(r => r && !II.utils.isPlayerKey(r.owner) && !isSeaZone(r.id) && postable(r).ok)
      .sort((a, b) => order(a) - order(b));
  }

  // ── SCOUT HOST — an AI war host's composition for 3 turns (the army dock's scout view) ──
  // Keyed to the army (it moves), not a region; decays in the same G.intel sweep. An agent's report
  // on a city also counts for any host standing in it.
  function isHostScouted(army) {
    if (!army || !G || !G.intel) return false;
    const sub = army.faction && G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[army.faction];
    if (sub && II.utils.isPlayerKey(sub.liege)) return true;      // your subject's: you know it, as its cities
    const h = G.intel['host:' + army.id];
    if (h && (typeof h !== 'object' || h.turnsLeft > 0)) return true;
    return !!intel(army.locationId);
  }

  // A city of yours beside the region, or within reach of it (map space).
  const SCOUT_REACH = 0.13;
  function _nearYou(target) {
    const dist = r => Math.hypot((Number(r.fx) || 0) - (Number(target.fx) || 0), (Number(r.fy) || 0) - (Number(target.fy) || 0));
    if (adj(target.id).some(id => { const n = R(id); return n && II.utils.isPlayerKey(n.owner); })) return true;
    return G.regions.some(r => r && II.utils.isPlayerKey(r.owner) && r.id !== target.id && dist(r) <= SCOUT_REACH);
  }

  function scoutHost(armyId) {
    const army = G && G.armies && G.armies[armyId];
    if (!army || !army.faction || II.utils.isPlayerKey(army.faction)) return;
    const reg = R(army.locationId);
    if (!reg) return;
    if (isHostScouted(army)) { say('That host is already under observation.', 'wa'); return; }
    if (!II.utils.isPlayerKey(reg.owner) && !_nearYou(reg)) { say('That host is too far from your territory to scout.', 'wa'); return; }
    const c = C(), cost = c.scoutHostCost;
    if (G.gold < cost) { say('Need ' + cost + ' Au to scout the host.', 'wa'); return; }
    actions.spendGold(cost, 'scout_host');
    bump('espionageActions', 1);
    if (typeof SFX !== 'undefined' && SFX.spy) SFX.spy();
    const name = fac(army.faction).name;
    if (Math.random() < _politics(c.scoutHostRisk)) {
      if (!isIndependentOwner(reg.owner) && !II.utils.isPlayerKey(reg.owner) && G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[reg.owner]) {
        addOpinionModifier(reg.owner, { id: 'spy_detected', label: 'Spy detected', value: -20, decayPerTurn: 1, expiresTurn: turn() + 12 });
      }
      actions.gainGold(Math.floor(cost / 2), 'scout_refund');
      say('Your scouts are caught near the ' + name + ' host in ' + reg.name + '.', 'ba');
    } else {
      G.intel['host:' + army.id] = { report: name + ' host scouted in ' + reg.name, turnsLeft: 3, scout: true };
      say('Scouts report on the ' + name + ' host near ' + reg.name + '. Intel valid 3 turns. (-' + cost + ' Au)', 'ev');
    }
    updateTopbar();
    updateSidebar();
    if (typeof window.showScoutBar === 'function' && G.armies[armyId]) window.showScoutBar(armyId);
  }
  window.scoutHost = scoutHost;
  window.isHostScouted = isHostScouted;

  II.espionage = Object.assign(II.espionage || {}, {
    // the corps
    list, get, agentAt, free, status, rank, rankName, title, recruit, postable, post, recall, targets,
    // a city
    knowledge, knows, intel, risk, opRisk, ops, run, unsettled,
    // the turn, the claim, the AI, a city changing hands
    endTurn, forgeEnded, catchAi, cityChanged,
    scoutHost, isHostScouted,
  });
})();
