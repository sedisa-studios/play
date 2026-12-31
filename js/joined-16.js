// js/politics.js
// ── POLITICS — the ruling classes ─────────────────────────────────────────────
//
// Pure system logic + action funnels for the player's council: Rome's Senate and
// every other playable faction's own (RULING_CLASSES, js/data-politics.js). No
// direct DOM access (event popups go through window.showEventPopup, the same
// boundary random-events / espionage use). The Politics MODAL lives in
// js/politics-ui.js + js/politics-ui-appoint.js; the signature arcs (Caesar and
// the six F5 arcs) in js/politics-arcs.js.
//
// State: G.politics (declared in state.js). Mutated ONLY through the funnels
// below — actions.shiftInfluence / nominateConsuls / grantFavour / withdrawFavour
// / putCourse / skipNomination / courtFaction / denounceFaction — plus the
// per-turn tick helpers and the arcs.
//
// Three styles (ruling-classes.md §2), one machine: blocs with influence, a
// bundle on the shared ledger, rivals, patronage, patron/opposition events.
//   election — a bloc and two seats for a fixed term, on a calendar (Rome, Carthage)
//   favour   — a standing grant that must be kept up (Parthia, Egypt, Pontus)
//   assembly — a course put to a vote, one Speaker (Arverni, Macedon)
// The AI runs no politics. See docs/features/ruling-classes.md.
// ─────────────────────────────────────────────────────────────────────────────

window.politics  = window.politics  || {};
window.actions   = window.actions   || {};

(function () {
  const PC = () => (typeof POLITICS_CONSTANTS !== 'undefined' ? POLITICS_CONSTANTS : {});
  const SEN = () => (typeof SENATE_FACTIONS   !== 'undefined' ? SENATE_FACTIONS   : {});
  const IMP = () => (typeof IMPERIAL_FACTIONS !== 'undefined' ? IMPERIAL_FACTIONS : {});

  function _log(msg, kind) { if (typeof log === 'function') log(msg, kind || ''); }
  function _sfx(name) { try { if (typeof SFX !== 'undefined' && SFX[name]) SFX[name](); } catch (e) {} }
  function _arcs() { return window.politicsArcs || null; }
  function _dirty() { if (typeof markIncomeDirty === 'function') markIncomeDirty(); }   // cityIncomeMult may change

  // ── The council ────────────────────────────────────────────────────────────

  /** The player's RULING_CLASSES entry, or null (no council: no politics). */
  politics.council = function () {
    if (typeof RULING_CLASSES === 'undefined') return null;
    const k = (window.II && II.utils && II.utils.playerKey) ? II.utils.playerKey() : 'rome';
    return RULING_CLASSES[k] || null;
  };
  politics.hasCouncil = function () { return !!politics.council(); };

  /** The council's own glyph (the kingdom's, once an arc has made one). */
  politics.glyph = function () {
    const c = politics.council();
    const p = (typeof G !== 'undefined' && G && G.politics) || null;
    if (c && p && p.styleOverride && c.kingdom && c.kingdom.glyph) return c.kingdom.glyph;
    return (c && c.glyph) || 'capitolium';
  };

  /** 'election' | 'favour' | 'assembly'. An arc may change it (the Barcid Kingdom). */
  politics.style = function () {
    const p = (typeof G !== 'undefined' && G && G.politics) || null;
    if (p && p.styleOverride) return p.styleOverride;
    const c = politics.council();
    return (c && c.style) || 'election';
  };

  /** The council's words, with the kingdom's on top once an arc has changed the style. */
  politics.words = function () {
    const c = politics.council();
    if (!c) return {};
    const p = (typeof G !== 'undefined' && G && G.politics) || null;
    if (p && p.styleOverride && c.kingdom && c.kingdom.words) return Object.assign({}, c.words, c.kingdom.words);
    return c.words || {};
  };

  /** One council line with its {bloc} {rival} {old} {course} {n} {cost} {skills} filled. */
  politics.say = function (key, vars) {
    const s = politics.words()[key];
    if (s == null) return '';
    const v = vars || {};
    return String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(v[k]) : m));
  };

  function _cadenceTurn(t) {
    const cad = PC().senateCadenceTurns || 5;
    const first = PC().senateFirstTurn || 6;
    return t >= first && (t - first) % cad === 0;
  }
  politics.isGatheringTurn = _cadenceTurn;

  // ── State lifecycle ────────────────────────────────────────────────────────

  /** Default-init G.politics and every sub-key. Idempotent — safe on load. The
   *  per-bloc maps follow the player's own council: a non-Rome campaign starts
   *  (and every save written before F5 loads) with Rome's four blocs from
   *  state.js, which are dropped here for its own. */
  politics.ensurePoliticsState = function () {
    if (typeof G === 'undefined' || !G) return;
    if (!G.politics || typeof G.politics !== 'object') G.politics = {};
    const p = G.politics;
    if (p.mode !== 'empire' && p.mode !== 'republic') p.mode = 'republic';
    if (politics.migrateCaesarEnding) politics.migrateCaesarEnding();
    const keys = politics.factionKeys();
    const own = new Set(keys);
    function _keyed(name, init) {
      if (!p[name] || typeof p[name] !== 'object') p[name] = {};
      const m = p[name];
      if (keys.length) Object.keys(m).forEach(k => { if (!own.has(k)) delete m[k]; });
      keys.forEach(k => { if (typeof m[k] !== 'number') m[k] = init; });
    }
    _keyed('influence', 50);
    if (p.consuls && typeof p.consuls !== 'object') p.consuls = null;
    if (p.consuls && keys.length && !own.has(p.consuls.factionId)) { p.consuls = null; _dirty(); }
    _keyed('cooldowns', 0);
    // Patronage runs on its own timer: denouncing a bloc must not also lock it
    // out of the next nomination, which is what p.cooldowns means.
    _keyed('patronage', 0);
    if (typeof p.interregnumTurnsLeft !== 'number') p.interregnumTurnsLeft = 0;
    if (typeof p.lastSenateTurnHandled !== 'number') p.lastSenateTurnHandled = 0;
    if (typeof p.patronFiredThisTurn !== 'boolean') p.patronFiredThisTurn = false;
    if (!p.caesar || typeof p.caesar !== 'object') p.caesar = {};
    const c = p.caesar;
    if (typeof c.arcStarted !== 'boolean') c.arcStarted = false;
    if (c.arcStage === undefined) c.arcStage = null;
    if (c.generalId === undefined) c.generalId = null;
    if (typeof c.turnsInStage !== 'number') c.turnsInStage = 0;
    if (typeof c.everSpawned !== 'boolean') c.everSpawned = !!(politics.caesarGeneral && politics.caesarGeneral());
    if (typeof c.stalemateTurnsLeft !== 'number') c.stalemateTurnsLeft = 0;
    if (typeof c.civilWarTurnsLeft !== 'number') c.civilWarTurnsLeft = 0;
    if (!Array.isArray(p.history)) p.history = [];
  };

  /** Re-key G.politics if its bloc maps are not this council's. A campaign begins
   *  with state.js's Rome blocs, and only the topbar's refresh used to fix that —
   *  a headless or refresh-less path would run the council on blocs that do not
   *  exist. Cheap when the keys already match (always so for Rome). */
  politics.syncState = function () {
    if (typeof G === 'undefined' || !G) return;
    const p = G.politics;
    const k = politics.factionKeys();
    if (!p || !p.influence || (k.length && typeof p.influence[k[0]] !== 'number')) politics.ensurePoliticsState();
  };

  /** The bloc table for the current mode (Senate vs Imperial for Rome), with any
   *  label an arc has renamed (Carthage's War Party → the Barcid faction). */
  politics.factionTable = function () {
    const mode = (G && G.politics && G.politics.mode) || 'republic';
    const c = politics.council();
    let tbl;
    if (mode === 'empire') tbl = (c && c.empireBlocs) || IMP();
    else tbl = c ? c.blocs : SEN();
    const ov = _arcs() && politicsArcs.labelOverrides ? politicsArcs.labelOverrides() : null;
    if (!ov) return tbl;
    const out = {};
    Object.keys(tbl).forEach(k => { out[k] = ov[k] ? Object.assign({}, tbl[k], { label: ov[k] }) : tbl[k]; });
    return out;
  };
  politics.factionKeys = function () { return Object.keys(politics.factionTable()); };
  function _label(fid) { return (politics.factionTable()[fid] || {}).label || fid; }

  /** A bloc's influence as the panel shows it. It drifts in fractions, so every threshold is checked
   *  against this number: what reads 70 commands the council. */
  politics.influenceOf = function (fid) {
    return Math.round((G && G.politics && G.politics.influence && G.politics.influence[fid]) || 0);
  };

  // ── Influence funnel ───────────────────────────────────────────────────────

  /** Single door for any influence change. Clamps [0,100], logs threshold crossings. */
  actions.shiftInfluence = function (factionId, delta, reason) {
    if (typeof G === 'undefined' || !G || !G.politics) return;
    const inf = G.politics.influence;
    if (typeof inf[factionId] !== 'number') return;
    const before = inf[factionId];
    let after = before + delta;
    if (after < 0) after = 0;
    if (after > 100) after = 100;
    inf[factionId] = after;
    const label = _label(factionId);
    const hi = PC().patronThresholdHigh || 70;
    const lo = PC().oppositionThresholdLow || 20;
    const was = Math.round(before), now = Math.round(after);
    if (was < hi && now >= hi)      _log(politics.say('logHigh', { bloc: label, n: now }), 'ev');
    else if (was >= hi && now < hi) _log(politics.say('logFall', { bloc: label }), 'wa');
    if (was > lo && now <= lo)      _log(politics.say('logLow', { bloc: label }), 'wa');
    // Favour: the favourite slipping under the half-strength line.
    const half = PC().favourHalfBelow || 50;
    if (politics.style() === 'favour' && G.politics.consuls && G.politics.consuls.factionId === factionId
        && was >= half && now < half) {
      _log(politics.say('slipping', { bloc: label }), 'wa');
      _dirty();
    }
  };

  function _shiftAll(delta, reason) {
    politics.factionKeys().forEach(k => actions.shiftInfluence(k, delta, reason));
  }

  // ── Skill alignment ────────────────────────────────────────────────────────

  function _genHasAnySkill(genId, pool) {
    const g = G.generals && G.generals[genId];
    if (!g) return false;
    const sk = Array.isArray(g.skills) ? g.skills : [];
    return pool.some(id => sk.includes(id));
  }

  /** True if either consul's skills satisfy faction.eligibility.perkAny. */
  politics.consulPerkAligned = function (factionId, milGenId, civGenId) {
    const f = politics.factionTable()[factionId];
    if (!f || !f.eligibility || !Array.isArray(f.eligibility.perkAny)) return true;
    const pool = f.eligibility.perkAny;
    return _genHasAnySkill(milGenId, pool) || _genHasAnySkill(civGenId, pool);
  };

  // ── Active modifier ledger ─────────────────────────────────────────────────
  //
  // Returns a flattened ledger. Multiplier keys default to neutral (1.0) when
  // no source sets them; additive keys default to 0. perkAligned === false
  // lerps multipliers toward 1.0 and scales addends by halfStrengthMultiplier.

  const MULT_KEYS = ['cityIncomeMult', 'tradePactGoldMult', 'recruitGoldMult', 'mercCostMult', 'spyDetectionMult', 'warshipCostMult'];
  const ADD_KEYS  = ['endTurnReduceUnrestExtra', 'onNominateAddUnrest', 'warExhaustionPerTurn', 'battleMoraleBonus'];

  function _identityLedger() {
    const o = {};
    MULT_KEYS.forEach(k => { o[k] = 1; });
    ADD_KEYS.forEach(k => { o[k] = 0; });
    return o;
  }

  function _applyBundle(out, mods, strength) {
    if (!mods) return;
    const s = (typeof strength === 'number') ? strength : 1;
    Object.keys(mods).forEach(k => {
      const v = mods[k];
      if (MULT_KEYS.indexOf(k) !== -1) {
        // lerp toward neutral 1.0 by strength
        const eff = 1 + (v - 1) * s;
        out[k] = (out[k] == null ? 1 : out[k]) * eff;
      } else if (ADD_KEYS.indexOf(k) !== -1) {
        out[k] = (out[k] || 0) + v * s;
      }
    });
  }

  /** The strength the office's bloc runs at: full, or halved without an aligned
   *  commander — and, in the favour style, halved again below the 50 line. */
  politics.officeStrength = function () {
    const p = G && G.politics;
    if (!p || !p.consuls) return 0;
    const half = PC().halfStrengthMultiplier || 0.5;
    let s = politics.officeAligned() ? 1 : half;
    if (politics.style() === 'favour'
        && politics.influenceOf(p.consuls.factionId) < (PC().favourHalfBelow || 50)) s *= half;
    if (politics.promise) s *= politics.promise.strength(p.consuls.factionId);   // a promise refused (politics-promises.js)
    return s;
  };

  /** Is the office aligned? It follows whoever sits in it, as they learn skills or die. An arc's own
   *  office was judged when the arc set it. */
  politics.officeAligned = function () {
    const c = G && G.politics && G.politics.consuls;
    if (!c) return false;
    if (c.arc) return !!c.perkAligned;
    return politics.consulPerkAligned(c.factionId, c.military, c.civil);
  };

  /** Is the vacancy penalty running (interregnum, empty chairs, the King Alone …)? */
  politics.vacancyActive = function () {
    const p = (typeof G !== 'undefined' && G && G.politics) || null;
    return !!(p && (p.interregnumTurnsLeft > 0 || p.kingAlone || (p.caesar && p.caesar.arcStage === 'scattered')));
  };

  /** The bundle a regime puts in the office's place (the Dictatorship), or null. */
  politics.regimeBundle = function () {
    const p = (typeof G !== 'undefined' && G && G.politics) || null;
    return (p && p.caesar && p.caesar.arcStage === 'dictator' && (PC().caesar || {}).dictatorBundle)
      || (politics.scipioRegime && politics.scipioRegime()) || null;   // or the Scipios' kingship
  };

  /** Flattened ledger from the office / Caesar bundle / vacancy / arcs. Pure read. */
  politics.activeModifiers = function () {
    const out = _identityLedger();
    if (typeof G === 'undefined' || !G || !G.politics) return out;
    const p = G.politics;
    const regime = politics.regimeBundle();

    if (regime) {
      _applyBundle(out, regime, 1);
    } else if (p.consuls && p.consuls.factionId) {
      const f = politics.factionTable()[p.consuls.factionId];
      if (f) _applyBundle(out, f.modifiers, politics.officeStrength());
    }

    // Dictator for life stands on top of the consulship.
    if (politics.caesarLifeBundle) _applyBundle(out, politics.caesarLifeBundle(), 1);

    // The vacancy income penalty stacks on whatever the above produced.
    if (politics.vacancyActive()) {
      out.cityIncomeMult = (out.cityIncomeMult == null ? 1 : out.cityIncomeMult)
        * (1 + (PC().interregnumIncomePct || -0.05));
    }
    if (_arcs() && politicsArcs.bundles) {
      politicsArcs.bundles().forEach(b => _applyBundle(out, b.mods, b.strength));
    }
    // An open crisis's stage, while it holds (events-crises.js): famine's dearer recruits, a mutiny's morale …
    if (II.crises && II.crises.mods) _applyBundle(out, II.crises.mods(), 1);
    return out;
  };

  /** What each ledger key is called: the Realm's In force chips and a bundle's own words. */
  politics.modWords = {
    cityIncomeMult: 'City income', tradePactGoldMult: 'Trade pacts', recruitGoldMult: 'Recruiting',
    mercCostMult: 'Mercenaries', spyDetectionMult: 'Spies caught', battleMoraleBonus: 'Morale',
    endTurnReduceUnrestExtra: 'Unrest a turn', warExhaustionPerTurn: 'War weariness',
  };
  /** A bundle's mods in those words ("City income +5%, Unrest a turn −2"), for a bundle with no words of
   *  its own (an old save's, events-v2.md §7.1). */
  politics.modsText = function (mods) {
    const W = politics.modWords, sg = n => (n > 0 ? '+' : '−') + Math.abs(n);
    return Object.keys(mods || {}).filter(k => W[k] && typeof mods[k] === 'number').map(k => {
      const v = mods[k];
      if (/Mult$/.test(k)) return W[k] + ' ' + sg(Math.round((v - 1) * 100)) + '%';
      if (k === 'endTurnReduceUnrestExtra') return W[k] + ' ' + sg(-v);
      return W[k] + ' ' + sg(v) + (k === 'warExhaustionPerTurn' ? ' a turn' : '');
    }).join(', ');
  };

  // ── The sitting (start of turn) ────────────────────────────────────────────

  /** Should the appointment popup fire at the start of this turn? Election and
   *  assembly: on the calendar, when no term runs. Favour: once, from turn 6,
   *  until the first grant (after that the favour moves from the panel). */
  politics.checkSenateConvenes = function () {
    if (!politics.hasCouncil() || !G.politics) return false;
    if (G.politics.mode !== 'republic') return false;
    if (politics.suspendedBy()) return false;
    // Turn 1 was the first session, and no general has a skill on turn 1 — so the
    // opening consulship was always unaligned, at half strength, with nothing on
    // screen explaining why. Meet the mechanic once it can be engaged with.
    const first = PC().senateFirstTurn || 6;
    if ((G.turn || 1) < first) return false;
    if (politics.style() === 'favour') {
      return !G.politics.consuls && !G.politics.kingAlone && !(G.politics.lastSenateTurnHandled > 0);
    }
    if (!_cadenceTurn(G.turn || 1)) return false;
    if ((G.politics.lastSenateTurnHandled || 0) === G.turn) return false;
    return G.politics.consuls === null;
  };

  /** What holds the council's sittings, as a phrase, or '': the calendar names it. */
  politics.suspendedBy = function () {
    return (politics.caesarHolds && politics.caesarHolds()) || (politics.scipioHolds && politics.scipioHolds())
      || (politics.pyrrhusHolds && politics.pyrrhusHolds())
      || (_arcs() && politicsArcs.suspendedBy && politicsArcs.suspendedBy()) || '';
  };

  /** Fire the appointment popup (delegates to politics-ui.js, which picks the
   *  style's — and waits until the end turn's replay and events are done). */
  politics.runSenateConvene = function () {
    if (!politics.checkSenateConvenes()) return;
    if (window.politicsUi && typeof politicsUi.maybeReopenSenatePopup === 'function') {
      politicsUi.maybeReopenSenatePopup();
    }
  };

  // ── Per-turn ticks (end of turn) ───────────────────────────────────────────

  /** Commanders with no army who match a bloc's perks lobby for it while idle.
   *  Gives a benched general a use, and gives the board a second input the
   *  player controls without spending anything. */
  politics.protegeSupport = function () {
    const out = {};
    if (!G || !G.generals) return out;
    const tbl = politics.factionTable();
    const rate = PC().protegeGainPerTurn || 2;
    const own = (id, fid) => !!(politics.promise && politics.promise.isOwnMan(id, fid));
    Object.values(G.generals).forEach(g => {
      if (!g || g.faction || g.armyId) return;
      const sk = Array.isArray(g.skills) ? g.skills : [];
      Object.keys(tbl).forEach(fid => {
        const pool = (tbl[fid].eligibility && tbl[fid].eligibility.perkAny) || [];
        // a man who has served a group twice is its own man: he speaks for it at double, whatever he has learned
        if (own(g.id, fid) || pool.some(id => sk.includes(id))) {
          if (!out[fid]) out[fid] = { gain: 0, names: [] };
          out[fid].gain += own(g.id, fid) ? rate * 2 : rate;
          out[fid].names.push(g.name || 'Commander');
        }
      });
    });
    return out;
  };

  /** Homeostasis drift toward 50, proportional to the distance.
   *
   *  This used to be a flat 1/turn. With a 5-turn Senate cadence and a -5
   *  "ignored" penalty the two cancelled exactly, so any bloc the player did not
   *  nominate oscillated between 45 and 50 for the entire campaign and the
   *  opposition threshold of 20 was mathematically unreachable — three authored
   *  opposition events could never fire. Proportional decay keeps the middle
   *  sticky (the player's choice sticks) while pulling extremes back quickly. */
  politics.tickInfluence = function () {
    if (!G.politics) return;
    const pct  = PC().influenceDriftPct || 0.04;
    const snap = PC().influenceDriftSnap || 0.5;
    const inf = G.politics.influence;
    Object.keys(inf).forEach(k => {
      const d = 50 - inf[k];
      inf[k] = (Math.abs(d) <= snap) ? 50 : inf[k] + d * pct;
    });
    // Favour: the great men always want more.
    if (politics.style() === 'favour' && G.politics.consuls && G.politics.consuls.factionId) {
      actions.shiftInfluence(G.politics.consuls.factionId, -(PC().favourUpkeep || 1), 'favour_upkeep');
    }
    // Idle aligned commanders lobby for their bloc, applied after the drift so
    // the support is not immediately decayed away in the same tick.
    const sup = politics.protegeSupport();
    Object.keys(sup).forEach(fid => actions.shiftInfluence(fid, sup[fid].gain, 'protege'));
    G.politics.patronFiredThisTurn = false;
  };

  /** Tick cooldowns, the term, the vacancy. (Caesar's stage timers: politics-arcs.js.) */
  politics.tickCooldowns = function () {
    if (!G.politics) return;
    const p = G.politics;
    Object.keys(p.cooldowns).forEach(k => {
      if (p.cooldowns[k] > 0) p.cooldowns[k]--;
    });
    if (p.patronage) Object.keys(p.patronage).forEach(k => {
      if (p.patronage[k] > 0) p.patronage[k]--;
    });
    if (p.interregnumTurnsLeft > 0) p.interregnumTurnsLeft--;

    // A favour has no term; it stands until it is moved.
    if (p.consuls && typeof p.consuls.turnsLeft === 'number') {
      p.consuls.turnsLeft--;
      if (p.consuls.turnsLeft <= 0) {
        const fid = p.consuls.factionId;
        if (!p.consuls.arc) {
          p.history.unshift({
            turn: G.turn,
            factionId: fid,
            consuls: [p.consuls.military, p.consuls.civil],
          });
          const cap = PC().historyCap || 20;
          if (p.history.length > cap) p.history.length = cap;
        }
        const f = politics.factionTable()[fid] || {};
        if (!p.consuls.arc && politics.promise) politics.promise.termServed(fid, [G.generals[p.consuls.military], G.generals[p.consuls.civil]]);
        if (!p.consuls.arc) (f.locksAfter || []).forEach(k => { if (p.cooldowns[k] != null) p.cooldowns[k] = PC().cooldownTurns || 5; });
        _log(politics.say('termEnded', { bloc: f.label || fid, course: f.course || '' }), 'wa');
        p.consuls = null;
        _dirty();
      }
    }
  };

  // ── Patron / Opposition events ─────────────────────────────────────────────

  function _perkForFaction(factionId) {
    const f = politics.factionTable()[factionId];
    const pool = (f && f.eligibility && f.eligibility.perkAny) || [];
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  }

  function _firstPlayerProvinceKey() {
    // Spawn the patron general at the player home province if held, else any.
    const home = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : 'rome';
    if (typeof provinceCapital === 'function') {
      const cap = provinceCapital(home);
      if (cap && cap.owner === II.utils.playerKey()) return home;
    }
    if (typeof PROVINCE_GROUPS !== 'undefined') {
      for (const pid of Object.keys(PROVINCE_GROUPS)) {
        const g = PROVINCE_GROUPS[pid];
        const cap = (typeof R === 'function') ? R(g.capitalId) : null;
        if (cap && cap.owner === II.utils.playerKey()) return pid;
      }
    }
    return home;
  }

  function _fill(s, vars) {
    return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
  }

  /** A patron's retinue: men in the capital's garrison, or silver. */
  function _giftEffects(gift) {
    if (!gift) return [];
    const out = [], cap = (typeof provinceCapital === 'function') ? provinceCapital(_firstPlayerProvinceKey()) : null;
    const at = (cap && cap.name) || 'Capital';
    if (gift.cavalry) out.push({ type: 'troops_delta', params: { amount: gift.cavalry, unit: 'cavalry', where: at } });
    if (gift.troops)  out.push({ type: 'troops_delta', params: { amount: gift.troops, unit: 'infantry', where: at } });
    if (gift.gold)    out.push({ type: 'gold_flat', params: { amount: gift.gold } });
    return out;
  }
  function _giveGift(gift, prov) {
    if (!gift) return;
    const cap = (typeof provinceCapital === 'function') ? provinceCapital(prov) : null;
    if (cap && cap.owner === II.utils.playerKey()) {
      if (gift.cavalry) cap.cavalry = (cap.cavalry || 0) + gift.cavalry;
      if (gift.troops)  cap.troops  = (cap.troops  || 0) + gift.troops;
    }
    if (gift.gold && actions.gainGold) actions.gainGold(gift.gold, 'politics_patron');
  }

  /** End-turn: maybe fire one Patron event (faction influence >= high). The offer is a decision in
   *  the save (decisions.js): a reload shows it again until it is answered. */
  politics.maybeFirePatronEvent = function () {
    if (!politics.hasCouncil() || !G.politics) return;
    if (G.politics.patronFiredThisTurn || G.eventFiredThisTurn) return;
    const hi = PC().patronThresholdHigh || 70;
    const chance = (PC().patronEventChancePct || 30) / 100;
    const eligible = politics.factionKeys().filter(k => politics.influenceOf(k) >= hi);
    if (!eligible.length) return;
    if (Math.random() >= chance) return;
    const fid = eligible[Math.floor(Math.random() * eligible.length)];
    if (!politics.factionTable()[fid]) return;
    G.politics.patronFiredThisTurn = true;
    II.decisions.open('patron', { fid: fid, perk: _perkForFaction(fid) }, { slot: true });
  };

  /** The player's council's own voices (data-politics-events.js; Rome's since E6). The shared templates in its
   *  RULING_CLASSES entry stand in for a council that has none. */
  function _voices() {
    return (typeof COUNCIL_VOICES !== 'undefined' && COUNCIL_VOICES[II.utils.playerKey()]) || null;
  }

  /** The patron's offer, from its record { fid, perk }. Accepting binds you, and the bloc's rival notices;
   *  gifts turn it down without offence; refusing offends. */
  function _patronOffer(a) {
    const fid = a.fid, perk = a.perk;
    const f = politics.factionTable()[fid];
    if (!f) return null;
    const E = ((politics.council() || {}).events || {}).patron || {};
    const V = _voices(), B = V && V.patrons && V.patrons[fid], W = (V && V.words) || E;
    const v = { bloc: f.label };
    const giftCost = PC().patronGiftCost || 40, rivalLoss = PC().patronRivalLoss || 5;
    const rival = (f.locksAfter || [])[0], rf = rival && politics.factionTable()[rival];
    const acc = PC().influenceOnPatronAccept || 5;
    const ref = PC().influenceOnPatronRefuse || -10;
    const _perkLabel = (perk && typeof GENERAL_SKILL_TREE !== 'undefined')
      ? (GENERAL_SKILL_TREE.find(s => s.id === perk) || { name: perk }).name
      : (perk || 'aligned');
    return {
      eyebrow: f.label,
      title: B ? B.title : _fill(E.title, v),
      type: 'good',
      theme: 'council',
      body: B ? B.body : _fill(E.body, v),
      choices: [
        {
          label: _fill(W.accept, v),
          effects: [
            { type: 'general_gain',    params: { value: _perkLabel } },
            { type: 'influence_delta', params: { label: f.label, amount: acc } },
          ].concat(rf ? [{ type: 'influence_delta', params: { label: rf.label, amount: -rivalLoss } }] : [], _giftEffects(f.gift)),
          preview: B ? '' : _fill(E.acceptPreview, v),   // a bloc with its own story needs no general line
          type: 'good',
          effect: function () {
            if (typeof window.createNamedGeneral === 'function') {
              const prov = _firstPlayerProvinceKey();
              const nm = (typeof pickRandomGeneralName === 'function')
                ? pickRandomGeneralName() : _fill(E.fallbackName, v);
              const ok = window.createNamedGeneral(nm, prov, perk);
              if (!ok) _log(_fill(E.noPostLog, v), 'wa');
              _giveGift(f.gift, prov);
            }
            actions.shiftInfluence(fid, acc, 'patron_accept');
            if (rf) actions.shiftInfluence(rival, -rivalLoss, 'patron_accept');
          },
        },
        {
          label: _fill(W.gifts, v),
          cost: giftCost,
          effects: [ { type: 'gold_flat', params: { amount: -giftCost } }, { type: 'stat', params: { group: 'Council', glyph: f.glyph || 'libra', name: f.label, value: 'no offence' } } ],
          type: '',
          effect: function () {
            if (!actions.pay(giftCost, 'patron_gifts')) return;
            _log('The offer of the ' + f.label + ' is turned down with gifts, and no offence is taken.', 'ev');
          },
        },
        {
          label: _fill(W.decline, v),
          effects: [ { type: 'influence_delta', params: { label: f.label, amount: ref } } ],
          preview: _fill(E.declinePreview, v),
          type: 'bad',
          effect: function () {
            actions.shiftInfluence(fid, ref, 'patron_refuse');
          },
        },
      ],
    };
  }
  II.decisions.define('patron', { build: _patronOffer });

  /** End-turn: maybe fire an Opposition event (faction influence <= low) — now interactive.
   *  The three harassments are the same three for every council (same costs, same
   *  answers); their words are the council's. A decision in the save, like the patron's offer. */
  politics.maybeFireOppositionEvent = function () {
    if (!politics.hasCouncil() || !G.politics) return;
    if (G.politics.patronFiredThisTurn || G.eventFiredThisTurn) return;
    const lo = PC().oppositionThresholdLow || 20;
    const chance = (PC().oppositionEventChancePct || 25) / 100;
    const eligible = politics.factionKeys().filter(k => politics.influenceOf(k) <= lo);
    if (!eligible.length) return;
    if (Math.random() >= chance) return;
    const fid = eligible[Math.floor(Math.random() * eligible.length)];
    const T = ((politics.council() || {}).events || {}).opposition || [];
    if (!politics.factionTable()[fid] || (T.length < 3 && !_voices())) return;
    G.politics.patronFiredThisTurn = true;
    II.decisions.open('opposition', { fid: fid, pick: Math.floor(Math.random() * 3) }, { slot: true });
  };

  /** What "let them" costs for 3 turns in a harassment of the shape that withholds. */
  const _WITHHELD = {
    morale:      { mods: { battleMoraleBonus: -3 }, label: 'morale −3' },
    trade:       { mods: { tradePactGoldMult: 0.85 }, label: 'trade pacts −15%' },
    land:        { mods: { recruitGoldMult: 1.10 }, label: 'recruits 10% dearer' },
    mercenaries: { mods: { mercCostMult: 1.15 }, label: 'mercenaries 15% dearer' },
  };

  /** A bloc's own harassment: its words, in one of three shapes with one set of numbers. */
  function _harassment(fid, f, H) {
    const inf = n => ({ type: 'influence_delta', params: { label: f.label, amount: n } });
    const gold = n => ({ type: 'gold_flat', params: { amount: n } });
    const unrest = n => ({ type: 'unrest_delta', params: { amount: n } });
    const we = n => ({ type: 'war_exhaustion_delta', params: { amount: n } });
    const doInf = n => actions.shiftInfluence(fid, n, 'opposition');
    const doUnrest = n => { if (n > 0) actions.addUnrest(n, 'opposition'); else actions.reduceUnrest(-n, 'opposition'); };
    const doWe = n => { G.warExhaustion = Math.max(0, Math.min(50, (G.warExhaustion || 0) + n)); };
    const paid = (n, then) => function () { if (!actions.pay(n, 'opposition')) return; if (then) then(); };
    const shapes = {
      A: () => {
        const w = _WITHHELD[H.cost] || _WITHHELD.morale;
        return [
          { label: H.c[0], type: 'good', cost: 80, effects: [gold(-80), inf(5)], effect: paid(80, () => doInf(5)) },
          { label: H.c[1], type: '', effects: [unrest(6), we(-3)], effect: () => { doUnrest(6); doWe(-3); } },
          { label: H.c[2], type: 'bad', effects: II.fx.timed(w.mods, 3),
            effect: () => politicsArcs.timed('withheld_' + fid, w.mods, 3, w.label) },
        ];
      },
      B: () => [
        { label: H.c[0], type: 'good', cost: 60, effects: [gold(-60)], effect: paid(60) },
        { label: H.c[1], type: '', effects: [inf(-8), we(-5), unrest(8)], effect: () => { doInf(-8); doWe(-5); doUnrest(8); } },
        { label: H.c[2], type: 'bad', effects: [unrest(10)], effect: () => doUnrest(10) },
      ],
      C: () => [
        { label: H.c[0], type: 'good', effects: [inf(-3), unrest(-4)], effect: () => { doInf(-3); doUnrest(-4); } },
        { label: H.c[1], type: '', cost: 50, effects: [gold(-50), inf(-3)], effect: paid(50, () => doInf(-3)) },
        { label: H.c[2], type: 'bad', effects: [inf(-5), unrest(4)], effect: () => { doInf(-5); doUnrest(4); } },
      ],
    };
    return { eyebrow: f.label, title: H.title, type: 'bad', theme: 'council', body: H.body, choices: shapes[H.shape]() };
  }

  /** One of the three harassments, from its record { fid, pick }; a bloc with its own has that. */
  function _oppositionEvent(a) {
    const fid = a.fid;
    const f = politics.factionTable()[fid];
    const V = _voices();
    if (f && V && V.harass && V.harass[fid]) return _harassment(fid, f, V.harass[fid]);
    const T = ((politics.council() || {}).events || {}).opposition || [];
    if (!f || T.length < 3) return null;
    const v = { bloc: f.label };
    const W = (e, i) => (e.w && e.w[i]) || undefined;
    const pool = [
      {
        t: T[0].t,
        b: _fill(T[0].b, v),
        choices: [
          { label: T[0].c[0], type: 'good', cost: 80,
            effects: [ { type: 'gold_flat', params: { amount: -80 } },
                       { type: 'influence_delta', params: { label: f.label, amount: 5 } } ],
            preview: T[0].p[0],
            effect: function () { if (!actions.pay(80, 'opposition')) return; actions.shiftInfluence(fid, 5, 'opposition_counter'); } },
          { label: T[0].c[1], type: '',
            effects: [ { type: 'unrest_delta', params: { amount: 6 } },
                       { type: 'war_exhaustion_delta', params: { amount: -3 } } ],
            preview: T[0].p[1],
            effect: function () { if (actions.addUnrest) actions.addUnrest(6, 'opposition'); G.warExhaustion = Math.max(0, G.warExhaustion - 3); } },
          { label: T[0].c[2], type: 'bad',
            effects: [ { type: 'unrest_delta', params: { amount: 6 } } ],
            preview: T[0].p[2],
            effect: function () { if (actions.addUnrest) actions.addUnrest(6, 'opposition'); } },
        ]
      },
      {
        t: T[1].t,
        b: _fill(T[1].b, v),
        choices: [
          { label: T[1].c[0], type: 'good', cost: 60,
            effects: [ { type: 'gold_flat', params: { amount: -60, where: W(T[1], 0) } } ],
            preview: T[1].p[0],
            effect: function () { actions.pay(60, 'opposition'); } },
          { label: T[1].c[1], type: '',
            effects: [ { type: 'influence_delta', params: { label: f.label, amount: -8 } },
                       { type: 'war_exhaustion_delta', params: { amount: -5 } },
                       { type: 'unrest_delta', params: { amount: 8 } } ],
            preview: T[1].p[1],
            effect: function () { if (actions.addUnrest) actions.addUnrest(8, 'opposition'); G.warExhaustion = Math.max(0, G.warExhaustion - 5); actions.shiftInfluence(fid, -8, 'opposition_challenge'); } },
          { label: T[1].c[2], type: 'bad',
            effects: [ { type: 'unrest_delta', params: { amount: 10 } } ],
            preview: T[1].p[2],
            effect: function () { if (actions.addUnrest) actions.addUnrest(10, 'opposition'); } },
        ]
      },
      {
        t: T[2].t,
        b: _fill(T[2].b, v),
        choices: [
          { label: T[2].c[0], type: 'good',
            effects: [ { type: 'influence_delta', params: { label: f.label, amount: -3 } },
                       { type: 'unrest_delta', params: { amount: -4 } } ],
            preview: T[2].p[0],
            effect: function () { actions.shiftInfluence(fid, -3, 'opposition'); if (actions.reduceUnrest) actions.reduceUnrest(4, 'opposition'); } },
          { label: T[2].c[1], type: '', cost: 50,
            effects: [ { type: 'gold_flat', params: { amount: -50 } },
                       { type: 'influence_delta', params: { label: f.label, amount: -3, where: W(T[2], 1) } } ],
            preview: T[2].p[1],
            effect: function () { if (!actions.pay(50, 'opposition')) return; actions.shiftInfluence(fid, -3, 'opposition'); } },
          { label: T[2].c[2], type: 'bad',
            effects: [ { type: 'influence_delta', params: { label: f.label, amount: -5 } },
                       { type: 'unrest_delta', params: { amount: 4 } } ],
            preview: T[2].p[2],
            effect: function () { actions.shiftInfluence(fid, -5, 'opposition'); if (actions.addUnrest) actions.addUnrest(4, 'opposition'); } },
        ]
      },
    ];
    const pick = pool[a.pick] || pool[0];
    return {
      title: pick.t,
      latin: politics.say('latinOpposition'),
      type: 'bad',
      theme: 'council',
      body: pick.b,
      choices: pick.choices,
    };
  }
  II.decisions.define('opposition', { build: _oppositionEvent });

  // ── Election funnels ───────────────────────────────────────────────────────

  /** Seat a Consul pair. Applies influence deltas, perkAligned, one-shot unrest. */
  /** opts: { refuse } — its promise refused: none asked, the office at half (politics-promises.js). */
  actions.nominateConsuls = function (factionId, milGenId, civGenId, opts) {
    if (!G.politics) return false;
    politics.syncState();
    const tbl = politics.factionTable();
    const f = tbl[factionId];
    if (!f) return false;
    if ((G.politics.cooldowns[factionId] || 0) > 0) return false;
    // Two consuls are two men. One commander cannot hold both seats — that would
    // let a single aligned general satisfy every bloc in the Senate.
    if (milGenId && civGenId && milGenId === civGenId) civGenId = null;
    const aligned = politics.consulPerkAligned(factionId, milGenId, civGenId);
    const len = PC().consulshipLengthTurns || 5;
    G.politics.consuls = {
      factionId: factionId,
      military:  milGenId || null,
      civil:     civGenId || null,
      turnsLeft: len,
      perkAligned: aligned,
    };
    _dirty();
    G.politics.lastSenateTurnHandled = G.turn || 0;
    // Influence: chosen +nominate, others -ignore
    const up = PC().influenceOnNominate || 15;
    const dn = PC().influenceOnIgnore || -5;
    politics.factionKeys().forEach(k => {
      actions.shiftInfluence(k, k === factionId ? up : dn, 'nominate');
    });
    // One-shot unrest spike (e.g. Populares).
    const spike = (f.modifiers && f.modifiers.onNominateAddUnrest) || 0;
    if (spike > 0 && actions.addUnrest) actions.addUnrest(spike, 'nominate');
    _sfx('councilWon');
    _log(politics.say('elected', { bloc: f.label }) + (aligned ? '.' : ' (no aligned commander — reduced effect).'),
      aligned ? 'go' : 'wa');
    if (politics.promise) politics.promise.begin(factionId, !!(opts && opts.refuse));
    return true;
  };

  /** A sitting that leaves no office in force: a skip, or a course the vote refused. */
  function _vacancy(why) {
    if (actions.addUnrest) actions.addUnrest(PC().interregnumUnrest || 1, 'interregnum');
    _shiftAll(PC().influenceOnIgnore || -5, why);
    G.politics.interregnumTurnsLeft = PC().interregnumIncomeTurns || 5;
    G.politics.lastSenateTurnHandled = G.turn || 0;
  }

  politics.applyVacancy = _vacancy;

  /** Skip the sitting → the vacancy (interregnum, empty chairs, no oath …). In the
   *  favour style the same button is "the King Alone". */
  actions.skipNomination = function () {
    if (!G.politics) return;
    politics.syncState();
    if (politics.promise) politics.promise.cancel();
    if (politics.style() === 'favour') { actions.withdrawFavour(); return; }
    _vacancy('interregnum');
    _log(politics.say('vacancyLog'), 'wa');
  };

  // ── Favour funnels ─────────────────────────────────────────────────────────

  /** Why this bloc cannot receive the favour now, or null. */
  politics.favourBlock = function (factionId) {
    const p = G && G.politics;
    if (!p) return 'No council';
    const tbl = politics.factionTable();
    if (!tbl[factionId]) return 'Unknown bloc';
    const cur = p.consuls;
    if (cur && cur.factionId === factionId) return politics.say('seatHeld');
    if (cur && ((tbl[cur.factionId] || {}).locksAfter || []).indexOf(factionId) !== -1) {
      return 'The favourite’s rival — not straight from one to the other';
    }
    if ((p.cooldowns[factionId] || 0) > 0) return 'Barred — ' + p.cooldowns[factionId] + 't';
    return null;
  };

  /** Turns until the favour may move, or be granted again after the King Alone (0 = now). */
  politics.favourMoveIn = function () {
    const p = G && G.politics;
    if (!p) return 0;
    const since = p.consuls ? p.consuls.since : p.kingAlone ? p.aloneSince : null;
    if (typeof since !== 'number') return 0;
    return Math.max(0, (PC().favourMinHoldTurns || 5) - ((G.turn || 0) - since));
  };

  /** Grant (or move) the favour. Moving jilts the old favourite. */
  actions.grantFavour = function (factionId, milGenId, civGenId, opts) {
    if (!G.politics) return false;
    politics.syncState();
    const tbl = politics.factionTable();
    const f = tbl[factionId];
    if (!f || politics.favourBlock(factionId)) return false;
    const old = G.politics.consuls;
    if (politics.favourMoveIn() > 0) return false;
    if (milGenId && civGenId && milGenId === civGenId) civGenId = null;
    const aligned = politics.consulPerkAligned(factionId, milGenId, civGenId);
    if (old) {
      actions.shiftInfluence(old.factionId, -(PC().jiltLoss || 15), 'jilt');
      if (actions.addUnrest) actions.addUnrest(PC().jiltUnrest || 3, 'jilt');
      if (G.politics.history[0] && G.politics.history[0].factionId === old.factionId) {
        G.politics.history[0].jiltedTurn = G.turn || 0;
      }
    }
    G.politics.consuls = {
      factionId: factionId,
      military:  milGenId || null,
      civil:     civGenId || null,
      turnsLeft: null,
      since:     G.turn || 0,
      perkAligned: aligned,
    };
    G.politics.kingAlone = false;
    G.politics.lastSenateTurnHandled = G.turn || 0;
    _dirty();
    const up = PC().influenceOnNominate || 15;
    const dn = PC().influenceOnIgnore || -5;
    politics.factionKeys().forEach(k => {
      actions.shiftInfluence(k, k === factionId ? up : dn, 'favour');
    });
    const spike = (f.modifiers && f.modifiers.onNominateAddUnrest) || 0;
    if (spike > 0 && actions.addUnrest) actions.addUnrest(spike, 'favour');
    G.politics.history.unshift({ turn: G.turn, factionId: factionId, consuls: [milGenId || null, civGenId || null] });
    const cap = PC().historyCap || 20;
    if (G.politics.history.length > cap) G.politics.history.length = cap;
    _sfx('councilWon');
    const line = old
      ? politics.say('moved', { old: (tbl[old.factionId] || {}).label || old.factionId, bloc: f.label })
      : politics.say('granted', { bloc: f.label }) + '.';
    _log(line + (aligned ? '' : ' (no aligned commander — reduced effect.)'), aligned ? 'go' : 'wa');
    if (politics.promise) politics.promise.begin(factionId, !!(opts && opts.refuse));
    return true;
  };

  /** New officers for the favourite, without moving the favour (no jilt, no influence). */
  actions.reseatFavour = function (milGenId, civGenId) {
    const c = G && G.politics && G.politics.consuls;
    if (!c || politics.style() !== 'favour') return false;
    if (milGenId && civGenId && milGenId === civGenId) civGenId = null;
    c.military = milGenId || null;
    c.civil = civGenId || null;
    c.gone = null;
    c.perkAligned = politics.consulPerkAligned(c.factionId, c.military, c.civil);
    _dirty();
    _log(politics.say('seat1') + ' and ' + politics.say('seat2') + ' are named anew'
      + (c.perkAligned ? '.' : ' (no aligned commander — reduced effect).'), c.perkAligned ? 'go' : 'wa');
    return true;
  };

  /** A seat in office emptied (its man dead, or gone from your service) filled for the rest of the term: no vote,
   *  no influence moved. seat: 'military' | 'civil'. */
  actions.fillSeat = function (seat, genId) {
    const c = G && G.politics && G.politics.consuls, g = genId && G.generals[genId];
    if (!c || c.arc || (seat !== 'military' && seat !== 'civil') || !g || g.faction) return false;
    if (c[seat] && G.generals[c[seat]]) return false;
    if (c.military === genId || c.civil === genId) return false;
    c[seat] = genId;
    c.gone = null;
    c.perkAligned = politics.consulPerkAligned(c.factionId, c.military, c.civil);
    _dirty();
    _log(g.name + ' takes the empty seat of ' + politics.say(seat === 'military' ? 'seat1' : 'seat2') + '.', 'go');
    return true;
  };

  /** The King Alone: the favour withdrawn from everyone; income suffers while it lasts. The favour's
   *  rules hold: not before it may move, the house that held it is jilted, and it stands as long. */
  actions.withdrawFavour = function () {
    if (!G.politics) return false;
    politics.syncState();
    const p = G.politics, old = p.consuls;
    if (p.kingAlone || politics.favourMoveIn() > 0) return false;
    if (old) {
      actions.shiftInfluence(old.factionId, -(PC().jiltLoss || 15), 'jilt');
      if (actions.addUnrest) actions.addUnrest(PC().jiltUnrest || 3, 'jilt');
      if (p.history[0] && p.history[0].factionId === old.factionId) p.history[0].endedTurn = G.turn || 0;
    }
    const u = PC().interregnumUnrest || 1;
    if (actions.addUnrest) actions.addUnrest(u, 'interregnum');
    _shiftAll(PC().influenceOnIgnore || -5, 'king_alone');
    p.consuls = null;
    p.kingAlone = true;
    if (politics.promise) politics.promise.cancel();
    p.aloneSince = G.turn || 0;
    p.lastSenateTurnHandled = G.turn || 0;
    _dirty();
    _log(politics.say('vacancyLog'), 'wa');
    return true;
  };

  // ── Assembly funnels ───────────────────────────────────────────────────────

  /** Chance (0..1) that this bloc's course carries: its influence, more if it
   *  stands highest, kept inside [voteMin, voteMax]. */
  politics.courseChance = function (factionId) {
    const inf = (G.politics && G.politics.influence) || {};
    const v = politics.influenceOf(factionId);
    const highest = Object.keys(inf).every(k => k === factionId || politics.influenceOf(k) <= v);
    const pc = v + (highest ? (PC().voteHighestBonus || 20) : 0);
    return Math.max(PC().voteMin || 10, Math.min(PC().voteMax || 95, pc)) / 100;
  };

  /** Put one bloc's course to the assembly. Returns { carried, chance } or null. */
  actions.putCourse = function (factionId, speakerId, opts) {
    if (!G.politics) return null;
    politics.syncState();
    const tbl = politics.factionTable();
    const f = tbl[factionId];
    if (!f) return null;
    if ((G.politics.cooldowns[factionId] || 0) > 0) return null;
    const chance = politics.courseChance(factionId);
    const carried = Math.random() < chance;
    G.politics.lastSenateTurnHandled = G.turn || 0;
    const cap = PC().historyCap || 20;
    if (!carried) {
      actions.shiftInfluence(factionId, -(PC().refuseLoss || 10), 'course_refused');
      if (actions.addUnrest) actions.addUnrest(PC().refuseUnrest || 3, 'course_refused');
      _vacancy('course_refused');
      G.politics.history.unshift({ turn: G.turn, factionId: factionId, consuls: [speakerId || null], refused: true });
      if (G.politics.history.length > cap) G.politics.history.length = cap;
      _log(politics.say('refused', { bloc: f.label, course: f.course || '' }), 'wa');
      _sfx('councilLost');
      return { carried: false, chance: chance };
    }
    const aligned = politics.consulPerkAligned(factionId, speakerId, null);
    G.politics.consuls = {
      factionId: factionId,
      military:  speakerId || null,
      civil:     null,
      turnsLeft: PC().consulshipLengthTurns || 5,
      perkAligned: aligned,
    };
    _dirty();
    const up = PC().influenceOnNominate || 15;
    const dn = PC().influenceOnIgnore || -5;
    politics.factionKeys().forEach(k => {
      actions.shiftInfluence(k, k === factionId ? up : dn, 'course_carried');
    });
    const spike = (f.modifiers && f.modifiers.onNominateAddUnrest) || 0;
    if (spike > 0 && actions.addUnrest) actions.addUnrest(spike, 'course_carried');
    _sfx('councilWon');
    _log(politics.say('carried', { bloc: f.label, course: f.course || '' })
      + (aligned ? '.' : ' (no aligned Speaker — reduced effect).'), aligned ? 'go' : 'wa');
    if (politics.promise) politics.promise.begin(factionId, !!(opts && opts.refuse));
    return { carried: true, chance: chance };
  };

  /** The hub's one-line realm state: "Consulship of the Optimates", "Sworn to: Ride to war" … */
  politics.realmLine = function () {
    const p = G && G.politics;
    if (!p || !p.consuls || !p.consuls.factionId) return '';
    const f = politics.factionTable()[p.consuls.factionId];
    if (!f || !f.label) return '';
    return politics.say('realm', { bloc: f.label, course: f.course || '' });
  };

  // ── Patronage ──────────────────────────────────────────────────────────────

  /** Gold cost to court a bloc — cheap to rescue, dear to top up. */
  politics.courtCost = function (factionId) {
    const inf = (G.politics && G.politics.influence && G.politics.influence[factionId]) || 0;
    return Math.round((PC().courtCostBase || 60) + inf * (PC().courtCostPerPoint || 2));
  };

  /** The bloc that gains when this one is denounced: its declared rival, else
   *  whichever other bloc stands highest. */
  politics.rivalOf = function (factionId) {
    const tbl = politics.factionTable();
    const declared = ((tbl[factionId] || {}).locksAfter || [])[0];
    if (declared && tbl[declared]) return declared;
    const inf = (G.politics && G.politics.influence) || {};
    return Object.keys(tbl)
      .filter(k => k !== factionId)
      .sort((a, b) => (inf[b] || 0) - (inf[a] || 0))[0] || null;
  };

  /** Why a patronage act is unavailable, or null if it is. */
  politics.patronageBlock = function (factionId, kind) {
    if (!G.politics) return 'No council';
    const cd = (G.politics.patronage && G.politics.patronage[factionId]) || 0;
    if (cd > 0) return 'Your agents are already at work — ' + cd + 't';
    if (kind === 'court') {
      const c = politics.courtCost(factionId);
      if ((G.gold || 0) < c) return 'Need ' + c + ' Au';
      if (politics.influenceOf(factionId) >= 100) return 'Already at full influence';
    }
    if (kind === 'denounce') {
      if (politics.influenceOf(factionId) <= 0) return 'Already spent as a force';
      if (G.politics.consuls && G.politics.consuls.factionId === factionId) {
        return politics.say('denounceHeld');
      }
    }
    return null;
  };

  /** Spend gold to raise a bloc. */
  actions.courtFaction = function (factionId) {
    if (!G.politics || politics.patronageBlock(factionId, 'court')) return false;
    const cost = politics.courtCost(factionId);
    if (actions.spendGold) actions.spendGold(cost, 'politics_court');
    actions.shiftInfluence(factionId, PC().courtGain || 8, 'court');
    G.politics.patronage[factionId] = PC().courtCooldownTurns || 3;
    _log(politics.say('court', { bloc: _label(factionId), cost: cost }), 'go');
    _sfx('councilCourt');
    return true;
  };

  /** Spend unrest — and hand a rival ground — to pull a bloc down. */
  actions.denounceFaction = function (factionId) {
    if (!G.politics || politics.patronageBlock(factionId, 'denounce')) return false;
    const rival = politics.rivalOf(factionId);
    actions.shiftInfluence(factionId, -(PC().denounceLoss || 10), 'denounce');
    if (rival) actions.shiftInfluence(rival, PC().denounceRivalGain || 5, 'denounce_rival');
    if (actions.addUnrest) actions.addUnrest(PC().denounceUnrest || 3, 'denounce');
    G.politics.patronage[factionId] = PC().denounceCooldownTurns || 4;
    const lbl = _label(factionId);
    const rl  = rival ? _label(rival) : null;
    _log(politics.say('denounce', { bloc: lbl })
      + (rl ? politics.say('denounceRival', { rival: rl }) : '.'), 'wa');
    if (_arcs() && politicsArcs.onDenounce) politicsArcs.onDenounce(factionId);
    return true;
  };
})();

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
// politics.js is an IIFE that attaches everything to window.politics; the II.*
// alias just points at the same object so new code can do II.politics.fn(...).
II.politics = window.politics;

;
// js/politics-deeds.js
// ── POLITICS — what you do abroad moves your council ─────────────────────────
// diplomacy-politics-v2.md §4.4. Each bloc holds a stance (war, peace, trade, land); your acts abroad are
// deeds (POLITICS_DEEDS, data-politics.js), and each moves the blocs by stance, at most a set amount a turn.
// Nothing the AI does to you is a deed. One reckoning serves both the preview, before you choose, and the
// deed itself. The diplomacy funnels call politics.onDeed; the AI runs no council. Loads after politics.js.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const CAP = () => (typeof POLITICS_CONSTANTS !== 'undefined' && POLITICS_CONSTANTS.deedCapPerTurn) || 8;

  function _moved() {
    const p = G.politics;
    if (!p.deeds || p.deeds.turn !== G.turn) p.deeds = { turn: G.turn, moved: {} };
    return p.deeds.moved;
  }

  /** Who a deed (or deeds together) moves now, and by how much, within the turn's cap: [{ fid, label, n }]. */
  function deltas(kinds) {
    if (typeof G === 'undefined' || !G || !G.politics || !politics.hasCouncil() || typeof POLITICS_DEEDS === 'undefined') return [];
    const list = [].concat(kinds), tbl = politics.factionTable(), moved = _moved(), cap = CAP();
    return Object.keys(tbl).map(fid => {
      const st = tbl[fid].stance;
      if (!st) return null;
      const v = list.reduce((s, k) => s + ((POLITICS_DEEDS[k] || {})[st] || 0), 0);
      if (!v) return null;
      const had = moved[fid] || 0;
      const n = v > 0 ? Math.min(v, Math.max(0, cap - had)) : Math.max(v, Math.min(0, -cap - had));
      return n ? { fid, label: tbl[fid].label, n } : null;
    }).filter(Boolean);
  }

  const _signed = n => (n > 0 ? '+' : '−') + Math.abs(n);

  /** A deed's rows for a ledger (II.fx). */
  politics.deedRows = kinds => deltas(kinds).map(d => ({ type: 'influence_delta', params: { label: d.label, amount: d.n } }));

  /** The same as markup, for a dialog written as a string. */
  politics.deedHtml = function (kinds) {
    const rows = politics.deedRows(kinds);
    if (!rows.length || !II.fx) return '';
    const el = document.createElement('span');
    el.className = 'fx-rows';
    II.fx.render(rows, el);
    return el.outerHTML;
  };

  /** The same in a line, where a ledger has no room. */
  politics.deedWords = kinds => deltas(kinds).map(d => escapeHtml(d.label) + ' <b class="' + (d.n > 0 ? 'dip-pos' : 'dip-neg') + '">' + _signed(d.n) + '</b>').join(' · ');

  /** A deed is done. `what` opens its chronicle line: "The war on Rome: War Party +4 · Landowners −2." */
  politics.onDeed = function (kinds, what) {
    if (politics.promise) politics.promise.note('deed', kinds);   // a promise of a pact, a peace, a client (politics-promises.js)
    const ds = deltas(kinds);
    if (!ds.length) return;
    const moved = _moved();
    ds.forEach(d => {
      moved[d.fid] = (moved[d.fid] || 0) + d.n;
      actions.shiftInfluence(d.fid, d.n, 'deed');
    });
    if (II.chronicle && II.chronicle.add) II.chronicle.add((what ? what + ': ' : '') + ds.map(d => d.label + ' ' + _signed(d.n)).join(' · ') + '.', 'ev', 'realm');
  };
})();

;
// js/politics-caesar.js
// ── POLITICS — Rome's Caesar arc ──────────────────────────────────────────────
//
// The Senate's signature arc: the Rubicon → the Dictatorship → the Ides, where it ends: Dictator for
// life, or the civil war and then the Republic restored or the Senate scattered
// (docs/features/diplomacy-politics-v2.md §4.2). Either way the council works again afterwards.
// Everything here runs only with the `senate` module (Rome); the six other councils' arcs are in
// politics-arcs.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const PC = () => (typeof POLITICS_CONSTANTS !== 'undefined' ? POLITICS_CONSTANTS : {});
  const IMP = () => (typeof IMPERIAL_FACTIONS !== 'undefined' ? IMPERIAL_FACTIONS : {});

  function _log(msg, kind) { if (typeof log === 'function') log(msg, kind || ''); }
  function _sfx(name) { try { if (typeof SFX !== 'undefined' && SFX[name]) SFX[name](); } catch (e) {} }
  function _hasSenate() {
    return II.flavour.has('senate');
  }

  // ── Caesar arc ─────────────────────────────────────────────────────────────

  /** The mission-spawned "Gaius Julius Caesar", or null.
   *
   *  Identity is a FLAG first. It used to be a name-string match only, which
   *  made the entire endgame depend on one string surviving every rename — and
   *  gave no way to tell "he has not been spawned yet" from "he is dead".
   *  The name match below is the fallback for saves written before the flag
   *  existed (the flag now comes from Rome's mission reward). */
  politics.caesarGeneral = function () {
    if (typeof G === 'undefined' || !G || !G.generals) return null;
    for (const id of Object.keys(G.generals)) {
      const g = G.generals[id];
      if (g && g.isCaesar) return g;
    }
    for (const id of Object.keys(G.generals)) {
      const g = G.generals[id];
      const n = g && String(g.name || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (n === 'gaius julius caesar' || n === 'gaius iulius caesar') return g;
    }
    return null;
  };

  /** 'unborn' | 'alive' | 'fallen'. The Rubicon panel used to say "requires
   *  Caesar in your service" forever after he died in battle, which reads as a
   *  condition you can still meet. */
  politics.caesarFate = function () {
    if (politics.caesarGeneral()) return 'alive';
    return (G.politics && G.politics.caesar && G.politics.caesar.everSpawned) ? 'fallen' : 'unborn';
  };

  // ── The man of the story (generals-and-late-game.md §6) ──
  // Caesar; or, Caesar dead before the Rubicon, your most famous general, who marches on Rome in his place, as
  // Sulla did: rank (level) marchLevel and marchWins won battles, the most wins first. Once the arc has begun it
  // is the man who began it (c.generalId), or nobody when he is dead.
  const _wins = g => (g && g.wins) || 0;
  function _marchMan() {
    const C = PC().caesar || {}, lv = C.marchLevel || 5, w = C.marchWins || 5;
    return Object.values(G.generals || {}).filter(g => g && !g.faction && !isAdmiral(g) && (g.level || 1) >= lv && _wins(g) >= w)
      .sort((a, b) => _wins(b) - _wins(a) || (b.level || 1) - (a.level || 1))[0] || null;
  }
  politics.rubiconMan = function () {
    const c = G && G.politics && G.politics.caesar;
    if (c && c.arcStarted) return c.generalId ? (G.generals[c.generalId] || null) : politics.caesarGeneral();
    const cz = politics.caesarGeneral();
    return cz || politics.caesarFate() !== 'fallen' ? cz : _marchMan();
  };
  /** Is the story's man someone other than Caesar (the march on Rome's words)? */
  politics.rubiconStandIn = function () {
    const m = politics.rubiconMan();
    return !!m && !m.isCaesar && m !== politics.caesarGeneral();
  };
  /** The cards' badge: the march on Rome's when its man is not Caesar (c.standIn, kept from the crossing). */
  const _crisis = () => (G.politics && G.politics.caesar && G.politics.caesar.standIn) || politics.rubiconStandIn() ? 'The march on Rome' : 'The Caesar crisis';
  const _name = () => { const m = politics.rubiconMan(), c = G.politics && G.politics.caesar; return m ? m.name : (c && c.manName) || 'Caesar'; };

  /** { eligible, generalId, standIn, why }. Rubicon needs Populares high + its man in your service (Caesar with
   *  rubiconWins wins, or the march's man) + arc not started. `why`: what is missing, for the panel's button. */
  politics.checkRubiconConditions = function () {
    const res = { eligible: false, generalId: null, standIn: false, why: '' };
    if (!_hasSenate() || !G.politics || G.politics.mode !== 'republic') return res;
    const c = G.politics.caesar;
    if (!c || c.arcStarted) return res;
    const C = PC().caesar || {}, thr = C.rubiconPopularesThreshold || 70;
    const man = politics.rubiconMan(), fate = politics.caesarFate();
    res.standIn = politics.rubiconStandIn();
    if (!man) { res.why = fate === 'fallen' ? 'no general of rank ' + levelToRoman(C.marchLevel || 5) + ' with ' + (C.marchWins || 5) + ' victories' : 'no Caesar yet'; return res; }
    if (!res.standIn && _wins(man) < (C.rubiconWins || 5)) { res.why = (C.rubiconWins || 5) + ' victories needed'; return res; }
    if (politics.influenceOf('populares') < thr) { res.why = (politics.factionTable().populares || {}).label + ' ' + thr + ' needed'; return res; }
    res.eligible = true;
    res.generalId = man.id;
    return res;
  };

  const _STAGE = {
    rubicon:   { label: 'Caesar at the river',  len: null,            holds: true },   // (the march's man: at the gates, _stageLabel)
    dictator:  { label: 'The Dictatorship',     len: 'dictatorTurns', holds: true },
    ides:      { label: 'The Ides of March',    len: null,            holds: true },
    civilwar:  { label: 'The civil war',        len: null,            holds: true },
    scattered: { label: 'The Senate scattered', len: null,            holds: true },
  };
  const _stageLabel = arc => arc === 'rubicon' && politics.rubiconStandIn() ? _name() + ' at the gates' : (_STAGE[arc] || {}).label || arc;
  /** The stage holding the Senate's sittings, as a phrase, or ''. */
  politics.caesarHolds = function () {
    const c = G && G.politics && G.politics.caesar;
    const st = c && _STAGE[c.arcStage];
    return st && st.holds ? _stageLabel(c.arcStage) : '';
  };
  const _STAGE_LIFE = 'Dictator for life';
  /** What Dictator for life adds on top of the consulship, while Caesar lives; else null. */
  politics.caesarLifeBundle = function () {
    const c = G && G.politics && G.politics.caesar;
    return c && c.arcStage === 'lifelong' ? (PC().caesar && PC().caesar.lifelongBundle) || null : null;
  };
  const _roma = () => (typeof provinceCapital === 'function'
    ? provinceCapital(typeof playerHomeProvinceKey === 'function' ? playerHomeProvinceKey() : 'rome') : null);
  const _romaHeld = () => { const cap = _roma(); return !cap || cap.owner === II.utils.playerKey(); };

  /** The Politics panel's story tab for Rome — the Rubicon, then the arc's stage — in politicsArcs.story()'s shape:
   *  where it stands (body, gen, rows, mods), what its next step needs (next.needs, button), how many stages lie sealed
   *  past it (later: the player finds them out), the blocs it hangs on (levers). Null in the Empire, and once restored. */
  politics.caesarPanel = function () {
    const p = G && G.politics;
    if (!p || p.mode === 'empire') return null;
    const C = PC().caesar || {}, thr = C.rubiconPopularesThreshold || 70, wins = C.rubiconWins || 5;
    const pop = Math.round((p.influence && p.influence.populares) || 0);
    const cz = politics.rubiconMan(), standIn = politics.rubiconStandIn(), who = _name();
    // what the next step needs, and no further (the stages after it are the player's to find)
    const help = 'When the Populares command the Senate (' + thr + ') and Caesar serves you with ' + wins + ' victories, he may cross the Rubicon. The Gallic Wars raise him. If he dies first, your most famous general (rank ' + levelToRoman(C.marchLevel || 5) + ', ' + (C.marchWins || 5) + ' victories) may march on Rome in his place.';
    const arc = p.caesar && p.caesar.arcStage;
    if (arc === 'restored') return null;   // it is over, and the Senate sits: nothing runs here now
    const base = { shape: 'path', rows: [], later: 0, levers: [] };
    if (arc === 'lifelong') {
      return Object.assign(base, { title: _STAGE_LIFE, help: 'The Senate sits, under him: these apply on top of the consulship while ' + who + ' lives.',
        body: who + ' rules for life.', gen: cz && cz.id, mods: politics.caesarLifeBundle() });
    }
    if (arc === 'civilwar' || arc === 'scattered') {
      const cap = _roma(), held = _romaHeld(), name = (cap && cap.name) || 'Roma';
      const income = Math.round(-100 * (PC().interregnumIncomePct || -0.05));
      const fallen = (p.caesar && p.caesar.manName) || 'Caesar';
      return arc === 'civilwar'
        ? Object.assign(base, { title: _STAGE.civilwar.label, help: 'Hold ' + name + ' until the war ends.', body: fallen + '’s veterans march on ' + name + '.',
            rows: [['Rebel hosts', (p.caesar.civilWarTurnsLeft || 0) + ' turns left', true], [name, held ? 'held' : 'lost', !held]], later: 1 })
        : Object.assign(base, { title: _STAGE.scattered.label, help: 'No sittings, and the empty chairs’ cost, until ' + name + ' is yours again.',
            body: 'The Senate is scattered.', rows: [[name, 'lost', true], ['Income', '−' + income + '%', true]] });
    }
    const title = standIn ? 'The March on Rome' : 'The Rubicon';
    if (arc) {
      const meta = _STAGE[arc] || { label: arc, len: null };
      const total = meta.len ? (C[meta.len] || 10) : null;
      const left = total ? Math.max(0, total - (p.caesar.turnsInStage || 0)) : null;
      return Object.assign(base, { title: title, help: help, body: 'The crisis of ' + who + ' is underway.', gen: cz && cz.id,
        rows: [[_stageLabel(arc), left != null ? left + ' turns left' : '', false]], later: arc === 'rubicon' ? 2 : 1 });
    }
    const fate = politics.caesarFate(), cond = politics.checkRubiconConditions(), pf = politics.factionTable().populares || {};
    const needs = [{ label: pf.label || 'Populares', glyph: pf.glyph, v: pop, at: thr }];
    if (!standIn) needs.push({ label: 'Caesar’s victories', glyph: 'laurus', v: Math.min(wins, _wins(cz)), at: wins, of: wins });
    // no Caesar yet: the man and the mission that brings him
    const by = !cz && fate === 'unborn' && window.politicsArcs && politicsArcs.raisedBy ? politicsArcs.raisedBy('isCaesar') : null;
    return Object.assign(base, {
      title: title, help: help, gen: cz && cz.id,
      body: !cz ? (fate === 'fallen' ? 'Caesar is dead. No other general has his fame yet.' : 'No Caesar has come forward yet.')
        : cond.eligible ? (standIn ? cz.name + ' waits at the gates.' : 'Caesar waits at the river.') : cz.name + ' serves you.',
      next: { needs: needs, checks: by ? [[by.name + (by.mission ? ' · ' + by.mission : ''), false]] : [] }, later: 2, levers: ['populares'],
      button: { act: 'rubicon', label: standIn ? 'March on Rome' : 'Cross the Rubicon', confirm: true, disabled: !cond.eligible, why: cond.why },
    });
  };

  /** o (the Scipios' king's road, politics-scipio.js): { n, line(t), why, names } — the words and the hosts' leaders
   *  of their own war; none: Caesar's. */
  function _civilWarSpawn(o) {
    o = o || {};
    // Reuse the rebellion grammar: flip up to N non-capital player regions and reinforce them
    // (legions "loyal to Caesar"). They belong to no people: each raises a host that marches on Roma.
    const n = o.n || (PC().caesar && PC().caesar.civilWarRebelStacks) || 2;
    const home = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : 'rome';
    const capId = (typeof provinceCapital === 'function' && provinceCapital(home))
      ? provinceCapital(home).id : 'roma_cap';
    const pool = (typeof playerRegions === 'function')
      ? playerRegions().filter(r => r.id !== capId) : [];
    const risen = [];
    for (let i = 0; i < n && pool.length; i++) {
      // Weighted by (100 - romanization), the same picker the unrest rebellion
      // uses — which this function's comment already claimed to mirror. Uniform
      // random meant a province Romanised over forty turns was as likely to
      // declare for Caesar as one taken last winter.
      const pick = (typeof pickRebellionTarget === 'function') ? pickRebellionTarget(pool) : null;
      const idx = pick ? pool.indexOf(pick) : Math.floor(Math.random() * pool.length);
      const t = pool.splice(idx < 0 ? 0 : idx, 1)[0];
      actions.captureRegion(t.id, 'neutral');
      t.troops = Math.max(t.troops || 0, 6);
      _raiseRebelHost(t, risen.length, o.names);
      risen.push(t.id);
      _log(o.line ? o.line(t) : 'CIVIL WAR! ' + t.name + ' rises for the fallen Dictator.', 'ba');
    }
    if (typeof syncTownOwnership === 'function') syncTownOwnership();
    II.events.townsRisen(risen, o.why || 'In the name of the fallen Dictator. Their hosts march on Roma.');
  }
  /** Towns rise and raise hosts that march on Roma (o as _civilWarSpawn's); they stand down with rebelsDisband. */
  politics.rebelsRise = function (o) { _civilWarSpawn(o); };
  politics.rebelsDisband = function () { _disbandRebels(); };

  /** A host of Caesar's veterans in a risen town, sized to the largest army you have to meet it. */
  function _raiseRebelHost(t, i, names) {
    const C = PC().caesar || {};
    const yours = Object.values(G.armies || {}).filter(a => a && (!a.faction || II.utils.isPlayerKey(a.faction)) && !(typeof isNavalArmy === 'function' && isNavalArmy(a)));
    const biggest = yours.reduce((m, a) => Math.max(m, _aiHostTotal(a)), 0);
    const n = Math.max(C.civilWarHostMin || 10, Math.min(C.civilWarHostMax || 30, Math.round(biggest * (C.civilWarHostShare || 0.6))));
    const gen = typeof createAiGeneralAt === 'function' ? createAiGeneralAt(t.id, 'neutral') : null;
    const nm = (names || C.civilWarGenerals || [])[i];
    if (gen && nm) gen.name = nm;
    const id = 'army_' + (_nextArmyId++);
    const host = G.armies[id] = {
      id, troops: 0, lightInf: 0, cavalry: 0, archers: 0, homeRegionId: t.id, locationId: t.id,
      generalId: gen ? gen.id : null, faction: 'neutral', owner: 'neutral',
      mercHiredThisTurn: false, units: [], _raisedOnTurn: G.turn || 1, acted: false, caesarRebel: true,
    };
    const cav = Math.round(n * 0.15), light = Math.round(n * 0.25);
    addUnitsToArmy(host, 'heavy', 1, n - cav - light);
    addUnitsToArmy(host, 'light', 1, light);
    addUnitsToArmy(host, 'cav', 1, cav);
    if (gen) gen.armyId = id;
  }

  /** The first step of the shortest road by land, or null. may(town): the towns it may pass (the goal always). */
  function _roadTo(fromId, toId, may) {
    if (fromId === toId) return null;
    const seen = new Set([fromId]), queue = [[fromId, null]];
    while (queue.length) {
      const [at, first] = queue.shift();
      for (const n of adj(at)) {
        const r = R(n);
        if (!r || r.isSea || seen.has(n)) continue;
        if (n === toId) return first || n;
        if (may && !may(r)) continue;
        seen.add(n);
        queue.push([n, first || n]);
      }
    }
    return null;
  }

  /** A host at a town in its way (yours, or a third's it may attack): it fights, or lays its siege and holds it until its works stand. */
  function _rebelStrike(host, T, fid) {
    fid = fid || 'neutral';
    if (fid !== 'neutral' && !canWage(fid, T)) return;   // a peace or a truce holds its story's army too (bug list C70)
    const siege = G.sieges && G.sieges[T.id];
    if (siege && siege.armyId !== host.id) return;
    // A host under a power's banner (Pyrrhus's, politics-pyrrhus.js) fights as that power's armies do: with its own
    // standing beside it, and short of what the town needs, those next door (armies-support.js), as one force. The rebels
    // of a civil war (no power's) fight alone.
    const own = fid !== 'neutral';
    let group = [host];
    if (own && typeof _aiHostsOf === 'function') {
      group = group.concat(_aiHostsOf(fid).filter(h => h !== host && h.locationId === host.locationId && _aiHostTotal(h) > 0));
    }
    const defHelp = own && II.support ? II.support.aiDefenders(T, fid) : [];
    const view = () => (group.length > 1 ? _aiCombinedHostView(group) : host);
    const enough = () => (Number(T.fort) > 0 && !siege ? _aiStormOdds(view(), T) >= 1
      : group.reduce((s, h) => s + _aiHostPower(h), 0) >= (_aiRegionDefPow(T) + defHelp.reduce((s, h) => s + _aiHostPower(h), 0)) * 1.2);
    if (own && II.support && !enough()) {
      for (const h of II.support.aiHelpers(fid, T, group, null, null)) { group = group.concat(h); if (enough()) break; }
    }
    let storm = null;
    if (siege) {
      storm = II.siege.ready(II.siege.ensure(siege)) && II.siege.stormOf(siege, T.id);
      if (!storm) return;
    } else if (Number(T.fort) > 0) {
      if (_aiStormOdds(view(), T) < 1) { _aiBesiege(fid, host, T); return; }
      storm = II.siege.stormOf(null, T.id);
    }
    const held = II.liveDefence ? II.liveDefence.claim(fid, host, group, T) : false;   // fought from the walls, in the replay
    if (held === 'busy') return;
    if (own && II.support) II.support.aiCommit(group, [host], defHelp);
    if (held) return;
    const eff = effectiveDefender(T, defHelp);
    _aiHostAttackOutcome(fid, host, group, T, eff, quickBattle(view(), eff, storm ? { storm } : undefined));
  }

  /** The AI's turn: each host a step on Roma by the shortest road, over its own side's towns and yours where one
   *  reaches. A town of yours in the way is fought; a third's, only on a road with no other, is fought for as its power
   *  would (a great power's only in a war with it) or waited at. Once they hold Roma, they hold it. A story's host with a goal of its own
   *  (`marchOn`, a town id: Armenia's for Mazaca, politics-ktistes.js) marches on that instead, Roma held or not. */
  politics.caesarRebelsAct = function () {
    const c = G && G.politics && G.politics.caesar, roma = _roma();
    const war = (c && c.arcStage === 'civilwar') || (politics.scipioRebelsMarch && politics.scipioRebelsMarch());   // or the Scipios' war
    // the civil war's hosts, and a story's own host (marchOnCapital: Pyrrhus, politics-pyrrhus.js) under its own banner
    Object.values(G.armies || {}).filter(a => a && _aiHostTotal(a) > 0 && ((war && a.caesarRebel) || a.marchOnCapital)).forEach(host => {
      const goal = host.marchOn ? R(host.marchOn) : roma;
      if (!goal || (!host.marchOn && !_romaHeld())) return;
      if ((host.holdUntil || 0) > G.turn) return;   // a story's host still on its way (Magas crossing the desert, politics-magas.js)
      const fid = host.faction || 'neutral';
      // by its own side's towns and yours, where such a road reaches: one through a third power's town left it standing
      // there, out of your battle for it (Pyrrhus by Sparta's Athenae, not Epirus's Dodona)
      const S = (G.diplomacy && G.diplomacy.subjects) || {};
      const ours = r => r.owner === fid || II.utils.isPlayerKey(r.owner)
        || (S[r.owner] && S[r.owner].liege === fid) || (S[fid] && S[fid].liege === r.owner);
      const next = _roadTo(host.locationId, goal.id, ours) || _roadTo(host.locationId, goal.id), t = next && R(next);
      if (!t) return;
      if (II.utils.isPlayerKey(t.owner)) { _rebelStrike(host, t, fid); return; }
      // a third's town: never stood in. Taken as any conquest is (its armies fight with the garrison, the beaten fall
      // back), by a power's host it may attack; a civil war's rebels, and a host at peace with a great power, wait.
      if (!ours(t)) {
        const may = fid !== 'neutral' && _aiCanTargetRegion(fid, t)
          && (!II.utils.aiDoctrineFor(t.owner) || diploFvFState(fid, t.owner) === 'war');
        if (may) _rebelStrike(host, t, fid);
        return;
      }
      const from = R(host.locationId);
      if (window._aiReplayQueue) window._aiReplayQueue.push({ type: 'march', fid: fid, fromId: host.locationId, fromName: from && from.name, toId: t.id, toName: t.name, fx: t.fx, fy: t.fy });
      host.locationId = t.id;
    });
    _aiPruneHosts('neutral');
  };

  /** The war over: its hosts stand down, their men into the town they hold; their sieges end with them. */
  function _disbandRebels() {
    Object.values(G.armies || {}).filter(a => a && a.caesarRebel).forEach(h => {
      const here = R(h.locationId);
      if (here && here.owner === 'neutral') {
        here.troops = (here.troops || 0) + (h.troops || 0);
        here.lightInf = (here.lightInf || 0) + (h.lightInf || 0);
        here.cavalry = (here.cavalry || 0) + (h.cavalry || 0);
      }
      Object.keys(G.sieges || {}).forEach(id => { if (G.sieges[id] && G.sieges[id].armyId === h.id) delete G.sieges[id]; });
      const gen = armyGeneral(h);
      if (gen) delete G.generals[gen.id];
      delete G.armies[h.id];
    });
  }

  /** The crisis over: restored if Roma is yours, scattered if not. */
  function _crisisEnds(noWar) {
    _disbandRebels();
    if (_romaHeld()) _restoreRepublic(noWar);
    else _scatterSenate();
  }

  /** The war over (or Caesar dead before the Ides: `noWar`) and Roma held: the Senate sits again. */
  function _restoreRepublic(noWar) {
    const c = G.politics.caesar;
    c.arcStage = 'restored';
    c.turnsInStage = 0;
    actions.shiftInfluence('optimates', 10, 'republic_restored');
    actions.shiftInfluence('populares', -10, 'republic_restored');
    _log('THE REPUBLIC IS RESTORED. Roma stands, and the Senate will sit again.', 'ev');
    if (typeof recordMilestone === 'function') recordMilestone('The Republic restored', 6);
    II.decisions.open('caesar_restored', { noWar: !!noWar }, { slot: true });
  }
  II.decisions.define('caesar_restored', { build: a => ({
    title: 'The Republic Restored',
    latin: 'Res Publica Restituta',
    type: 'good',
    theme: 'caesar',
    badgeLabel: _crisis(),
    body: a.noWar ? _name() + ' is dead, and no one had to draw a blade for it. The consuls take their chairs again, and the Senate will sit.'
      : 'The war is over, and Roma stands. The conspirators have their Republic. The Senate will sit again, warier than it was.',
    effects: [
      { type: 'influence_delta', params: { label: 'Optimates', amount: 10 } },
      { type: 'influence_delta', params: { label: 'Populares', amount: -10 } },
      { type: 'stat', params: { group: 'Council', glyph: 'sella', name: 'Sittings', value: 'resume', tone: 'good' } },
    ],
  }) });

  /** The war over and Roma lost: no Senate to convene until it is yours again. */
  function _scatterSenate() {
    const c = G.politics.caesar;
    c.arcStage = 'scattered';
    c.turnsInStage = 0;
    G.politics.consuls = null;
    if (politics.applyVacancy) politics.applyVacancy('senate_scattered');
    if (typeof markIncomeDirty === 'function') markIncomeDirty();   // the empty chairs' income
    _log('THE SENATE IS SCATTERED. There is no sitting until Roma is yours again.', 'ba');
    if (typeof recordMilestone === 'function') recordMilestone('The Senate scattered', 6);
    II.decisions.open('caesar_scattered', {}, { slot: true });
  }
  II.decisions.define('caesar_scattered', { build: () => ({
    title: 'The Senate Scattered',
    latin: 'Patres Dispersi',
    type: 'bad',
    theme: 'caesar',
    badgeLabel: _crisis(),
    body: 'The war is over, and Roma is lost. The senators have fled to their estates, with no one left to call them back. Until the city is yours again, the chairs stand empty.',
    effects: [
      ..._scatteredRows(),
    ],
  }) });

  /** Roma taken back: the scattered Senate comes home. */
  function _senateReturns() {
    const c = G.politics.caesar;
    c.arcStage = 'restored';
    c.turnsInStage = 0;
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
    _log('Roma is yours again. The senators come home, and the Senate will sit.', 'ev');
    if (typeof recordMilestone === 'function') recordMilestone('The Senate returned to Roma', 5);
    II.decisions.open('caesar_returned', {}, { slot: true });
  }
  II.decisions.define('caesar_returned', { build: () => ({
    title: 'The Senate Returns',
    latin: 'Patres Redeunt',
    type: 'good',
    theme: 'caesar',
    badgeLabel: _crisis(),
    body: 'Roma is yours again. The senators creep back from their estates and take their old seats, each with a story of where he was.',
    effects: [ { type: 'stat', params: { group: 'Council', glyph: 'sella', name: 'Sittings', value: 'resume', tone: 'good' } } ],
  }) });

  /** The Senate scattered, as rows: no sittings, the empty chairs' income, the blocs and unrest once (_vacancy). */
  function _scatteredRows() {
    return [
      { type: 'stat', params: { group: 'Council', glyph: 'sella', name: 'Sittings', value: 'none', tone: 'bad' } },
      { type: 'stat', params: { group: 'Realm', glyph: 'aureus', name: 'Income', value: '−' + Math.round(-100 * (PC().interregnumIncomePct || -0.05)) + '%', tone: 'bad' } },
      { type: 'unrest_delta', params: { amount: PC().interregnumUnrest || 1 } },
      { type: 'stat', params: { group: 'Council', glyph: 'libra', name: 'Every bloc', value: String(PC().influenceOnIgnore || -5).replace('-', '−'), tone: 'bad' } },
    ];
  }

  function _fireIdesEvent() {
    II.decisions.open('caesar_ides', {}, { slot: true });
  }
  II.decisions.define('caesar_ides', { build: function () {
    if (!politics.rubiconMan()) return null;
    const cost = (PC().caesar && PC().caesar.idesProtectGoldCost) || 200, who = _name();
    return {
      title: 'The Ides of March',
      latin: 'Idus Martiae',
      type: 'bad',
      theme: 'caesar',
      badgeLabel: _crisis(),
      body: 'Conspirators gather. The Dictator can be shielded — at a price in gold and senatorial goodwill — or left to fate.',
      choices: [
        {
          label: 'Protect the Dictator',
          effects: [
            { type: 'gold_flat',       params: { amount: -cost } },
            { type: 'influence_delta', params: { label: 'Optimates', amount: -10 } },
            { type: 'stat', params: { group: 'Council', glyph: 'fasces', name: who, value: 'Dictator for life' } },
            { type: 'stat', params: { group: 'Council', glyph: 'sella', name: 'Sittings', value: 'resume', tone: 'good' } },
            ...II.fx.timed(PC().caesar && PC().caesar.lifelongBundle, 'for life'),
          ],
          preview: '"The Dictator survives the Ides."',
          type: '',
          cost: cost,
          effect: function () {
            if (!actions.pay(cost, 'ides_protect')) return;
            actions.shiftInfluence('optimates', -10, 'ides_protect');
            G.politics.caesar.arcStage = 'lifelong';
            if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
            G.politics.caesar.turnsInStage = 0;
            _log('The Dictator survives the Ides. ' + who + ' is Dictator for life, and the Senate will sit under him.', 'wa');
            if (typeof recordMilestone === 'function') recordMilestone(who + ' made Dictator for life', 6);
          },
        },
        {
          label: 'Let it happen',
          effects: [
            { type: 'general_loss', params: { name: who, value: 'falls' } },
            { type: 'stat', params: { group: 'Realm', glyph: 'torch', name: 'Towns rise and march on Roma', value: 'up to ' + ((PC().caesar && PC().caesar.civilWarRebelStacks) || 2), tone: 'bad' } },
          ],
          // What the civil war decides when it ends (_crisisEnds): Roma held, or lost.
          promise: { turns: (PC().caesar && PC().caesar.civilWarTurns) || 5, goal: 'hold Roma', k1: 'Roma held', k2: 'Roma lost',
            done: [{ type: 'stat', params: { group: 'Council', glyph: 'sella', name: 'Sittings', value: 'resume', tone: 'good' } }, { type: 'influence_delta', params: { label: 'Optimates', amount: 10 } }, { type: 'influence_delta', params: { label: 'Populares', amount: -10 } }],
            fail: _scatteredRows() },
          preview: '"The conspirators have their Republic — for now."',
          type: 'bad',
          effect: function () {
            const cg = politics.rubiconMan();
            if (cg && G.generals[cg.id]) {
              const _armyId = cg.armyId;
              delete G.generals[cg.id];
              // Don't leave his legion leaderless — a veteran is raised from the
              // ranks to take command of the same army.
              const army = (_armyId && G.armies[_armyId]) ? G.armies[_armyId] : null;
              if (army && typeof createGeneral === 'function') {
                const successor = createGeneral(army.homeRegionId || army.locationId);
                G.generals[successor.id] = successor;
                army.generalId   = successor.id;
                successor.armyId = _armyId;
                if (army.homeRegionId) successor.homeRegionId = army.homeRegionId;
                _log(who + ' is dead — his veterans raise ' + successor.name + ' from the ranks to lead his legion.', 'ba');
              } else {
                _log(who + ' is dead. The conspirators have their Republic — for now.', 'ba');
              }
            }
            G.politics.caesar.arcStage = 'civilwar';
            if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
            G.politics.caesar.turnsInStage = 0;
            G.politics.caesar.civilWarTurnsLeft = (PC().caesar && PC().caesar.civilWarTurns) || 5;
            G.politics.consuls = null;
            if (typeof recordMilestone === 'function') recordMilestone('The Ides of March: ' + who + ' falls, and civil war', 6);
            _civilWarSpawn();
          },
        },
      ],
    };
  }, lapse: () => { _crisisEnds(true); return ''; } });   // he died before the day

  /** The Rubicon: from the panel (with Negotiate), or again when the stalemate runs out (the turn's slot). */
  function _fireRubiconEvent(allowNegotiate) {
    II.decisions.open('caesar_rubicon', { negotiate: !!allowNegotiate }, allowNegotiate ? {} : { slot: true });
  }
  II.decisions.define('caesar_rubicon', { build: function (a) {
    const allowNegotiate = a.negotiate;
    const sp = (PC().caesar && PC().caesar.influenceSupportPop) || 20;
    const so = (PC().caesar && PC().caesar.influenceSupportOpt) || -20;
    const standIn = politics.rubiconStandIn(), who = _name();
    const choices = [
      {
        label: 'Support ' + who,
        effects: [
          { type: 'influence_delta', params: { label: 'Populares', amount: sp } },
          { type: 'influence_delta', params: { label: 'Optimates', amount: so } },
          { type: 'stat', params: { group: 'Council', glyph: 'fasces', name: 'The Dictatorship', value: 'begins' } },
          { type: 'stat', params: { group: 'Council', glyph: 'sella', name: 'Sittings', value: 'stop', tone: 'bad' } },
        ],
        preview: standIn ? '"The gates are open."' : '"The die is cast."',
        type: '',
        effect: function () {
          actions.shiftInfluence('populares', sp, 'rubicon_support');
          actions.shiftInfluence('optimates', so, 'rubicon_support');
          G.politics.consuls = null;
          if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
          G.politics.caesar.arcStage = 'dictator';
          if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
          G.politics.caesar.turnsInStage = 0;
          _log(standIn ? 'The gates are open. ' + who + ' marches his army into Rome — the Dictatorship begins.'
            : 'The die is cast. Caesar marches on Rome — the Dictatorship begins.', 'ev');
        },
      },
    ];
    if (allowNegotiate) {
      choices.push({
        label: 'Negotiate',
        effects: [
          { type: 'influence_delta', params: { label: 'Populares', amount: -5 } },
          { type: 'influence_delta', params: { label: 'Optimates', amount: -5 } },
          { type: 'stat', params: { group: 'Council', glyph: 'hora', name: 'Stalemate', value: ((PC().caesar && PC().caesar.stalemateTurns) || 5) + ' turns' } },
        ],
        preview: '"The crisis is only postponed."',
        type: '',
        effect: function () {
          actions.shiftInfluence('populares', -5, 'rubicon_negotiate');
          actions.shiftInfluence('optimates', -5, 'rubicon_negotiate');
          G.politics.caesar.arcStage = 'rubicon';
          if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
          G.politics.caesar.stalemateTurnsLeft = (PC().caesar && PC().caesar.stalemateTurns) || 5;
          _log('A fragile compromise holds. The crisis is only postponed.', 'wa');
        },
      });
    }
    return standIn ? {
      title: 'The March on Rome',
      latin: 'Ad Urbem',
      type: 'bad',
      theme: 'caesar',
      badgeLabel: _crisis(),
      body: who + ' stands at the gates of Rome with his legions. No general before him has brought an army into the city: let him in, and he is its master; bar the gates, and his veterans will fight for them. The Republic holds its breath.',
      choices: choices,
    } : {
      title: 'Crossing the Rubicon',
      latin: 'Alea iacta est',
      type: 'bad',
      theme: 'caesar',
      badgeLabel: _crisis(),
      body: 'Caesar stands at the river with his legions. To cross is treason; to halt is to surrender everything. The Republic holds its breath.',
      choices: choices,
    };
  } });

  /** Player-triggered start of the Caesar arc (from the Politics modal). */
  actions.crossRubicon = function () {
    const cond = politics.checkRubiconConditions();
    if (!cond.eligible) return false;
    G.politics.caesar.arcStarted = true;
    G.politics.caesar.arcStage = 'rubicon';
    if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
    G.politics.caesar.generalId = cond.generalId;
    G.politics.caesar.manName = G.generals[cond.generalId].name;   // his name, for the words once he is gone
    G.politics.caesar.standIn = cond.standIn;
    G.politics.caesar.turnsInStage = 0;
    _fireRubiconEvent(true);
    return true;
  };

  /** End-turn: advance dictator → ides → the endings; resolve stalemate. */
  politics.checkCaesarStageAdvance = function () {
    if (!_hasSenate() || !G.politics) return;
    const c = G.politics.caesar;
    if (!c || !c.arcStarted || !c.arcStage) return;
    c.turnsInStage++;

    if (c.arcStage === 'rubicon') {
      if (c.stalemateTurnsLeft > 0) {
        c.stalemateTurnsLeft--;
        if (c.stalemateTurnsLeft <= 0) _fireRubiconEvent(false); // Negotiate removed
      }
      return;
    }
    if (c.arcStage === 'dictator') {
      if (!politics.rubiconMan()) { _crisisEnds(true); return; }
      const t = (PC().caesar && PC().caesar.dictatorTurns) || 10;
      if (c.turnsInStage >= t) { c.arcStage = 'ides'; c.turnsInStage = 0; _fireIdesEvent(); }
      if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
      return;
    }
    // A save from before decisions were saved can sit here with the question lost: ask it again.
    if (c.arcStage === 'ides') {
      II.decisions.open('caesar_ides', {}, { slot: true });
      return;
    }
    if (c.arcStage === 'lifelong') {
      if (!politics.rubiconMan()) {
        c.arcStage = 'restored';
        c.turnsInStage = 0;
        if (typeof markIncomeDirty === 'function') markIncomeDirty();
        _log(_name() + ' is dead. The Dictatorship dies with him, and the Republic goes on.', 'ev');
        if (typeof recordMilestone === 'function') recordMilestone('The Dictator for life is dead', 5);
      }
      return;
    }
    if (c.arcStage === 'civilwar') {
      if (c.civilWarTurnsLeft > 0) c.civilWarTurnsLeft--;
      if (c.civilWarTurnsLeft <= 0) _crisisEnds(false);
      return;
    }
    if (c.arcStage === 'scattered' && _romaHeld()) _senateReturns();
  };

  /** A save from before the arc ended at the Ides: its Tyranny, Empire or fall land on the endings. */
  politics.migrateCaesarEnding = function () {
    const p = G && G.politics;
    if (!p) return;
    if (p.mode === 'empire') { p.mode = 'republic'; p.consuls = null; }   // ensurePoliticsState re-keys the blocs at 50
    const c = p.caesar;
    if (!c) return;
    if (c.arcStage === 'tyranny' || c.arcStage === 'empire') c.arcStage = politics.rubiconMan() ? 'lifelong' : 'restored';
    else if (c.arcStage === 'fallen') c.arcStage = _romaHeld() ? 'restored' : 'scattered';
  };

  // ── Empire transition ──────────────────────────────────────────────────────
  // Dormant: the arc ends at the Ides, so nothing calls this until the Principate has its own design.

  politics.enterEmpireMode = function () {
    if (!G.politics || G.politics.mode === 'empire') return;
    G.politics.mode = 'empire';
    G.politics.consuls = null;
    if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
    G.politics.caesar.arcStage = 'empire';
    if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
    const keys = Object.keys(IMP());
    const inf = {};
    keys.forEach(k => { inf[k] = 50; });
    G.politics.influence = inf;
    const cd = {};
    keys.forEach(k => { cd[k] = 0; });
    G.politics.cooldowns = cd;
    const pat = {};
    keys.forEach(k => { pat[k] = 0; });
    G.politics.patronage = pat;
    G.politics.interregnumTurnsLeft = 0;
    if (typeof markIncomeDirty === 'function') markIncomeDirty();   // cityIncomeMult may change
    _sfx('transition');
    _log('THE REPUBLIC IS DEAD. Augustus reigns — Rome is an Empire.', 'ev');
  };
  actions.enterEmpireMode = function () { politics.enterEmpireMode(); };
})();

;
// js/politics-arcs.js
// ── POLITICS — the signature arcs ─────────────────────────────────────────────
//
// What the councils' stories share (event popups, the ledger, the rebellion spawn), and the Barcid Ascendancy,
// Carthage's own. The other six stories are politics-scipio.js, -pyrrhus, -principate, -magas, -ktistes and -arsaces,
// ticked from here. Each sits behind a module flag of the player's flavour (II.flavour.has), so a faction without the
// flag never touches its state:
//   barcid         Carthage  — the Barcid Ascendancy (Hannibal, the Elders, a crown)
//   druidsBan      Arverni   — a ban already standing in an old save
//   greekOrPersian Pontus    — the diadem or the tiara, in a save from before the Founder's Crown
// The councils' older recurring events — Parthia's jealous king, Carthage's court over beaten generals, Egypt's Thebaid,
// Macedon's army hailing another man — were taken out on 2026-12-20: the stories replaced them.
// State: G.politics.arcs.<name> (additive; created only under its flag).
// Mutations go through the actions.* funnels. No DOM: the Events panel's Story tab asks politicsArcs.story() for data
// and renders it itself.
// ─────────────────────────────────────────────────────────────────────────────

window.politicsArcs = window.politicsArcs || {};

(function () {
  function _log(msg, kind) { if (typeof log === 'function') log(msg, kind || ''); }

  // ── Shared pieces ─────────────────────────────────────────────────

  const _has = mod => II.flavour.has(mod) && II.startDates.allows('stories', mod);
  const _pk = () => II.utils.playerKey();
  const _turn = () => (G && G.turn) || 0;
  function _A(name) {
    const p = G.politics;
    if (!p.arcs || typeof p.arcs !== 'object') p.arcs = {};
    if (!p.arcs[name] || typeof p.arcs[name] !== 'object') p.arcs[name] = {};
    return p.arcs[name];
  }
  /** Read an arc's state without creating it (for panel / ledger reads). */
  function _peek(name) {
    return (G && G.politics && G.politics.arcs && G.politics.arcs[name]) || null;
  }
  const _since = (a, k) => _turn() - (typeof a[k] === 'number' ? a[k] : -99);
  const _inf = k => politics.influenceOf(k);
  const _lbl = k => ((politics.factionTable()[k] || {}).label) || k;
  const _shift = (k, d, why) => actions.shiftInfluence(k, d, why || 'arc');
  const _dirty = () => { if (typeof markIncomeDirty === 'function') markIncomeDirty(); };
  const _free = () => !G.eventFiredThisTurn;
  const _take = () => { G.eventFiredThisTurn = true; };
  const _inf$ = (k, n) => ({ type: 'influence_delta', params: { label: _lbl(k), amount: n } });
  const _gold$ = n => ({ type: 'gold_flat', params: { amount: n } });
  const _unrest$ = n => ({ type: 'unrest_delta', params: { amount: n } });
  /** A row of the ledger (II.fx 'stat'): the group it lands in, its glyph, what it moves, its value; `where` its tooltip. */
  const _stat$ = (group, glyph, name, value, tone, where) => ({ type: 'stat', params: { group, glyph, name, value: value || '', tone: tone || '', where } });
  const _gone$ = (g, value) => ({ type: 'general_loss', params: { name: g.name, value } });

  function _gens() {
    if (typeof playerGenerals === 'function') return playerGenerals();
    return Object.values((G && G.generals) || {}).filter(g => g && g.id && !g.faction);
  }
  function _bestGeneral() {
    return _gens().slice().sort((a, b) => (b.level || 1) - (a.level || 1))[0] || null;
  }
  function _perkPool(fid) {
    const f = politics.factionTable()[fid];
    return (f && f.eligibility && f.eligibility.perkAny) || [];
  }
  function _hasPerk(g, pool) {
    const sk = Array.isArray(g.skills) ? g.skills : [];
    return pool.some(id => sk.includes(id));
  }
  function _capital() {
    const home = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : null;
    return (home && typeof provinceCapital === 'function') ? provinceCapital(home) : null;
  }
  /** The story's man and the mission that brings him (the reward carrying his flag, isBarcid / isCaesar), or null. */
  politicsArcs.raisedBy = function (flag) {
    const t = typeof missionTree === 'function' ? missionTree() : null;
    for (const f of (t && t.fronts) || []) for (const c of f.chapters || []) {
      const r = (c.rewards || []).find(x => x.type === 'spawn_named_general' && x.params && x.params.flags && x.params.flags[flag]);
      if (r) return { name: r.params.name, mission: c.englishTitle || c.latinTitle || '' };
    }
    return null;
  };
  /** An arc's pop-up is a decision in the save (decisions.js), built from its record — a reload shows
   *  it again until it is answered. build(args) → the pop-up, or null when its man (or its city) is
   *  gone; then it lapses with lapse(args)'s line. */
  function _define(kind, build, lapse) {
    II.decisions.define(kind, {
      build: a => { const ev = build(a); return ev ? Object.assign({ theme: 'council' }, ev) : null; },
      lapse: lapse,
    });
  }
  function _open(kind, args, opts) {
    II.decisions.open(kind, args || {}, opts);
  }

  /** A commander leaves the roster (killed, exiled, given up). His army is not
   *  left leaderless: a veteran is raised from the ranks, as at the Ides. */
  function _removeCommander(g, line) {
    if (!g || !G.generals[g.id]) return;
    const _armyId = g.armyId;
    const army = (_armyId && G.armies[_armyId]) ? G.armies[_armyId] : null;
    // A successor only for the host he led — a general carried aboard a fleet leads nothing there, its admiral stays — and
    // of his kind: an admiral for a fleet (the regression review of C35, 2026-12-14). Named while he is still on the
    // rolls, so never by his name.
    const leads = !!army && army.generalId === g.id;
    const sea = leads && ((typeof isNavalArmy === 'function' && isNavalArmy(army)) || g.command === 'sea');
    const make = sea ? (typeof createAdmiral === 'function' ? createAdmiral : null) : (typeof createGeneral === 'function' ? createGeneral : null);
    const successor = leads && make ? make(army.homeRegionId || army.locationId) : null;
    if (army && !leads && Array.isArray(army.passengerGenerals)) army.passengerGenerals = army.passengerGenerals.filter(id => id !== g.id);
    delete G.generals[g.id];
    // A man in office leaves his seat empty; the office's strength follows who still sits.
    const seat = G.politics && G.politics.consuls;
    if (seat && (seat.military === g.id || seat.civil === g.id)) seat.gone = { name: g.name, seat: seat.military === g.id ? 'military' : 'civil', turn: G.turn || 1, died: false };
    if (seat && seat.military === g.id) seat.military = null;
    if (seat && seat.civil === g.id) seat.civil = null;
    _dirty();
    if (successor) {
      G.generals[successor.id] = successor;
      army.generalId   = successor.id;
      successor.armyId = _armyId;
      if (army.homeRegionId) successor.homeRegionId = army.homeRegionId;
      _log(line + ' ' + successor.name + (sea ? ' is given command of his fleet.' : ' is raised from the ranks to lead his army.'), 'ba');
    } else {
      _log(line, 'ba');
    }
  }
  politicsArcs.removeCommander = _removeCommander;   // (an event's Dismiss too: random-events.js)

  /** Regions declare against you: the rebellion grammar Caesar's civil war uses. */
  function _rebelRegions(list, lineFn, why) {
    list.forEach(t => {
      actions.captureRegion(t.id, rebelOwnerForRegion(t));
      t.troops = Math.max(t.troops || 0, 6);
      _log(lineFn(t), 'ba');
    });
    if (typeof syncTownOwnership === 'function') syncTownOwnership();
    II.events.townsRisen(list.map(t => t.id), why);
  }
  function _rebelN(n, lineFn, why) {
    const cap = _capital();
    const pool = (typeof playerRegions === 'function')
      ? playerRegions().filter(r => !cap || r.id !== cap.id) : [];
    const out = [];
    for (let i = 0; i < n && pool.length; i++) {
      const pick = (typeof pickRebellionTarget === 'function') ? pickRebellionTarget(pool) : null;
      const idx = pick ? pool.indexOf(pick) : Math.floor(Math.random() * pool.length);
      out.push(pool.splice(idx < 0 ? 0 : idx, 1)[0]);
    }
    _rebelRegions(out, lineFn, why);
  }
  /** Did the realm come through a civil war? Capital held and half the regions kept. */
  function _heldThrough(regionsAtStart) {
    const cap = _capital();
    const capHeld = !cap || cap.owner === _pk();
    const now = (typeof playerRegions === 'function') ? playerRegions().length : 0;
    return capHeld && (!regionsAtStart || now * 2 >= regionsAtStart);
  }

  /** A bundle on the shared ledger for N turns (the decree of Memphis, a crown …), with its words: what
   *  it does (`label`) and where it came from (`src`; by default the title of the pop-up being answered,
   *  decisions.js). One of the same id is replaced, never stacked (events-v2.md §7.1). */
  function _timed(id, mods, turns, label, src) {
    const t = _A('timed');
    if (!Array.isArray(t.list)) t.list = [];
    t.list = t.list.filter(b => b.id !== id);
    const from = II.decisions && II.decisions.answering && II.decisions.answering();
    t.list.push({ id: id, mods: mods, until: _turn() + turns, label: label || '',
      src: src || (from ? from.short || from.title || '' : '') });
    _dirty();
  }
  politicsArcs.timed = _timed;
  /** A bundle's rows on its card (one a modifier, II.fx.timed) and its making, from one set of numbers. */
  function _bundle(id, mods, turns, label) {
    return { rows: () => II.fx.timed(mods, turns), make: () => _timed(id, mods, turns, label) };
  }
  function _timedLeft(id) {
    const t = _peek('timed');
    const b = t && Array.isArray(t.list) && t.list.find(x => x.id === id);
    return b ? Math.max(0, b.until - _turn()) : 0;
  }

  // ── Carthage — The Barcid Ascendancy ───────────────────────────────────────
  // null → named (a Barcid serves; the War Party becomes the Barcid faction) →
  // suffete (10 turns, the council suspended) → letter → council (exile) |
  // civilwar (5 turns) → kingdom (the council turns to the favour style) | fled.
  // The Barcid gone before the crown (named, suffete, letter): his next brother takes up the cause — heir (his
  // card waits) → named, the Suffete's ten turns or the Elders' letter not passed on; with none left, as before.

  const _BARCID_SUFFETE = { cityIncomeMult: 1.08, recruitGoldMult: 0.90, battleMoraleBonus: 5 };
  const _BARCID_KINGDOM = { cityIncomeMult: 1.08, recruitGoldMult: 0.90, battleMoraleBonus: 8, endTurnReduceUnrestExtra: 2 };

  function _barcidGeneral() {
    return _gens().find(g => g.isBarcid) || null;
  }
  const _BC = () => POLITICS_CONSTANTS.barcid || {};
  /** A town of yours in Spain, or null. */
  function _spainTown() {
    const S = _BC().spain || [];
    return (typeof playerRegions === 'function' ? playerRegions() : []).find(r => S.indexOf(r.province) >= 0) || null;
  }

  /** The army a story's man comes with (F: { heavy: [n, tier], light, cav, special: n }, POLITICS_CONSTANTS), as his card
   *  says it: { F, sp, units, special } — sp your people's special unit. */
  function _force(F) {
    F = F || {};
    const sp = II.armies && II.armies.specialOf ? II.armies.specialOf(_pk()) : null;
    const units = ['heavy', 'light', 'cav'].reduce((s, k) => s + ((F[k] || [])[0] || 0), 0) + (sp ? F.special || 0 : 0);
    return { F, sp, units, special: sp ? F.special || 0 : 0 };
  }
  /** The card's row for it: "His army · 8 units · 2 triarii" (`name` another label: the volunteers). */
  politicsArcs.forceRow = function (F, name) {
    const f = _force(F);
    return { type: 'stat', params: { group: 'Army', glyph: 'vexillum', name: name || 'His army', tone: 'good',
      value: f.units + ' units' + (f.special ? ' · ' + f.special + ' ' + String(f.sp.name || 'specials').toLowerCase() : '') } };
  };
  /** His army: a new one where he stands, or what room his own has (an old save's man who leads one already). */
  politicsArcs.armyFor = function (h, F) {
    const { sp, special } = _force(F);
    F = F || {};
    let army = h.armyId && G.armies[h.armyId];
    if (!army && typeof createEmptyArmyForGeneral === 'function') {
      const id = createEmptyArmyForGeneral(h.id);
      army = id && G.armies[id];
      if (army) army._raisedOnTurn = _turn();
    }
    if (!army) return;
    ['heavy', 'light', 'cav'].forEach(k => { const [n, t] = F[k] || []; if (n) addUnitsToArmy(army, k, t || 1, n); });
    if (sp && special) addUnitsToArmy(army, sp.cls, 1, special, { special: sp.id, figureCount: sp.figures });
    if (typeof markMarkersDirty === 'function') markMarkersDirty();
  };

  /** Hannibal joins you at `at` (or the man of that name, if he serves you already), and the story begins: the War
   *  Party is the Barcid faction from now on. */
  function _hannibalComes(at) {
    const a = _A('barcid'), name = _BC().hannibal || 'Hannibal Barca';
    let h = _gens().find(x => x.name === name);
    if (!h && at) {
      h = createNamedGeneralAtRegion(name, at.id, 'attack');
      G.generals[h.id] = h;
      _log(name + ' enters service in ' + at.name + '.', 'ev');
    }
    if (!h) return;
    h.isBarcid = true;
    politicsArcs.armyFor(h, _BC().army);
    a.stage = 'named';
    a.hero = h.name; a.heroBorn = h.born; a.skills = (h.skills || []).slice();
    _dirty();
    _log('With ' + h.name + ' in your service, the War Party becomes the Barcid faction.', 'ev');
  }

  _define('arc_barcid_hannibal', function (args) {
    const a = _A('barcid');
    if (a.stage || _barcidGeneral()) return null;
    const name = _BC().hannibal || 'Hannibal Barca', first = name.split(' ')[0];
    const cap = _capital(), t = args.regionId ? R(args.regionId) : null;
    const spain = !!t && t.owner === _pk();
    const here = spain ? t : cap;
    const party = { type: 'stat', params: { group: 'Council', glyph: (politics.factionTable().warParty || {}).glyph || 'gladii', name: 'The War Party', value: 'becomes the Barcid faction', tone: 'good' } };
    const joins = where => ({ type: 'general_gain', params: { name: name, value: 'level 2', where: where ? where.name : '' } });
    const army = politicsArcs.forceRow(_BC().army);
    const oath = 'As a boy he swore at the altar of Baal Hammon never to be a friend of Rome.';
    const pic = spain ? 'arc_barcid_hannibal-carthage' : 'arc_barcid_hannibal_home-carthage';   // the painted banners
    return {
      eyebrow: 'The house of Barca', title: spain ? 'The Army in Spain Chooses' : 'Hamilcar’s Son', type: 'good',
      art: typeof EVENT_ART !== 'undefined' && EVENT_ART[pic] ? pic : null,
      body: spain
        ? 'The army that took ' + t.name + ' has raised ' + name + ', son of Hamilcar, on its shields. ' + oath + ' The War Party wants him confirmed; Hanno and the Landowners want him called home.'
        : name + ', son of Hamilcar, has come of age. ' + oath + ' Now he asks Carthage for a command. The War Party wants it given; Hanno and the Landowners want him kept close.',
      choices: [
        { label: spain ? 'Confirm him in Spain' : 'Give him a command', type: 'good',
          effects: [joins(here), army, party, _inf$('warParty', 10), _inf$('landowners', -5)],
          preview: '"Hamilcar raised his sons as lion’s whelps against Rome."',
          effect: function () { _hannibalComes(here); _shift('warParty', 10); _shift('landowners', -5); } },
        { label: spain ? 'Call him home to Carthage' : 'Keep him under the Elders’ eye', type: '',
          effects: [joins(cap), army, party, _inf$('landowners', 5)],
          preview: '"Under the Elders’ eye — for now."',
          effect: function () { _hannibalComes(cap); _shift('landowners', 5); } },
      ],
    };
  }, () => '');

  politicsArcs.labelOverrides = function () {
    if (!_has('barcid')) return null;
    const a = _peek('barcid');
    const st = a && a.stage;
    return (st === 'named' || st === 'heir' || st === 'suffete' || st === 'letter' || st === 'civilwar' || st === 'kingdom')
      ? { warParty: 'Barcid faction' } : null;
  };

  function _barcidTick() {
    const a = _A('barcid');
    const g = _barcidGeneral();
    // while he serves before the crown: his name, birth and skills, for the brother who would follow him
    if (g && (a.stage === 'named' || a.stage === 'suffete' || a.stage === 'letter')) { a.hero = g.name; a.heroBorn = g.born; a.skills = (g.skills || []).slice(); }
    if (a.stage === 'heir') return;   // his brother's card waits (arc_barcid_brother)
    if (!a.stage) {
      if (g) { a.stage = 'named'; _log('With ' + g.name + ' in your service, the War Party becomes the Barcid faction.', 'ev'); return; }
      // Hannibal's card: your first town in Spain, or by the turn (whatever road you took to Rome); once
      if (!a.hero && !a.hannibalAsked) {
        const t = _spainTown();
        if (t || _turn() >= (_BC().hannibalByTurn || 25)) {
          a.hannibalAsked = true;
          _open('arc_barcid_hannibal', { regionId: t ? t.id : null }, { slot: true });
        }
      }
      return;
    }
    if (a.stage === 'named') { if (!g && !_barcidBrother(a)) a.stage = null; return; }
    if (a.stage === 'suffete') {
      if (!G.generals[a.genId]) { if (!_barcidBrother(a)) _barcidFled('The Suffete of the People is gone; the Elders take the city back.'); return; }
      a.turnsLeft = (a.turnsLeft || 0) - 1;
      if (a.turnsLeft <= 0) a.stage = 'letter';
      return;
    }
    if (a.stage === 'letter') {
      const h = G.generals[a.genId];
      if (!h) { if (!_barcidBrother(a)) _barcidFled('The Suffete of the People is gone; the Elders take the city back.'); return; }
      if (!_free() || _since(a, 'sent') < 2) return;
      a.sent = _turn();
      _fireLetter(h);
      return;
    }
    if (a.stage === 'civilwar') {
      a.turnsLeft = (a.turnsLeft || 0) - 1;
      if (a.turnsLeft > 0) return;
      if (_heldThrough(a.regionsAtStart)) _barcidKingdom();
      else {
        const h = G.generals[a.genId];
        const name = h ? h.name : 'The Barcid';
        if (h) _removeCommander(h, h.name + ' flees the city; the Elders have won.');
        if (actions.addUnrest) actions.addUnrest(10, 'arc_barcid');
        a.stage = 'fled';
        _log('The house of Barca falls. The Council of Elders rules again.', 'ba');
        _open('arc_barcid_fall', { name: name }, { slot: true });
      }
    }
  }

  /** The Barcid gone before the crown: his next brother comes (POLITICS_CONSTANTS.barcid.brothers), on a card; the
   *  story waits at 'heir'. A Suffete's chair stands empty. False when no brother is left. */
  function _barcidBrother(a) {
    const used = a.brothersUsed || [], list = (POLITICS_CONSTANTS.barcid || {}).brothers || [];
    const name = a.hero && list.find(n => used.indexOf(n) < 0 && n !== a.hero && !(G.generals && Object.values(G.generals).some(x => x && x.name === n && x.isBarcid)));
    if (!name) return false;
    a.brothersUsed = used.concat(name);
    a.stage = 'heir';
    a.brother = name;
    a.genId = null;
    a.turnsLeft = 0;
    if (G.politics.consuls && G.politics.consuls.arc === 'barcid') G.politics.consuls = null;
    _dirty();
    _log(a.hero + ' is dead. His brother ' + name.split(' ')[0] + ' comes home to take up the cause of the house of Barca.', 'ev');
    _open('arc_barcid_brother', { name: name, hero: a.hero }, { slot: true });
    return true;
  }
  /** The brother takes his place: a Barcid at the capital (or the man of that name, if he serves you already), two
   *  years younger than the brother before him, with one of his skills (generals.js inheritFrom). */
  function _barcidBrotherComes(name) {
    const a = _A('barcid'), cap = _capital();
    let b = _gens().find(x => x.name === name);
    if (!b && cap) {
      b = createNamedGeneralAtRegion(name, cap.id, null);
      b.level = 1; b.xp = 0;
      if (typeof a.heroBorn === 'number') b.born = a.heroBorn - 2;
      G.generals[b.id] = b;
      actions.giveGeneralXp(b, generalXpToNext(1));
      _log(name + ' enters service in ' + cap.name + '.', 'ev');
    }
    a.brother = null;
    if (!b) { a.stage = null; return; }
    b.isBarcid = true;
    a.stage = 'named';
    _dirty();
    II.generals.inheritFrom(b, { name: a.hero, skills: a.skills || [], command: 'land' }, { kin: 'brother' });
  }
  _define('arc_barcid_brother', function (args) {
    const a = _A('barcid');
    if (a.stage !== 'heir' || a.brother !== args.name) return null;
    const cap = _capital(), first = args.name.split(' ')[0], hero = String(args.hero || 'The Barcid'), heroFirst = hero.split(' ')[0];
    return {
      eyebrow: 'The house of Barca', title: first + ' Takes Up the Cause', type: 'good',
      body: hero + ' is dead, and the house of Barca has not died with him. His brother ' + first + ' has come home from Spain to take up its cause, and the War Party is still the Barcid faction. What ' + heroFirst + ' had won in the city, ' + first + ' must win again.',
      choices: [
        { label: 'Give him his brother’s place', type: 'good',
          effects: [{ type: 'general_gain', params: { name: args.name, value: 'level 2' + (a.skills && a.skills.length ? ' · a skill of his brother’s' : ''), where: cap ? cap.name : '' } }],
          preview: '"The house of Barca does not die with one man."',
          effect: function () { _barcidBrotherComes(args.name); } },
      ],
    };
  }, () => '');

  function _barcidFled(line) {
    const a = _A('barcid');
    a.stage = 'fled';
    if (G.politics.consuls && G.politics.consuls.arc === 'barcid') G.politics.consuls = null;
    _dirty();
    _log(line, 'wa');
  }

  _define('arc_barcid_fall', args => ({
    eyebrow: 'The Council of Elders', title: 'The Barcids Fall', type: 'bad',
    body: args.name + ' takes ship by night, and the Elders rule again.',
    effects: [_gone$(args, 'gone'), _unrest$(10)],
  }));

  function _fireLetter(h) {
    _take();
    _open('arc_letter', { genId: h.id });
  }

  _define('arc_letter', function (args) {
    const a = _A('barcid');
    const h = G.generals[args.genId];
    if (!h || a.stage !== 'letter') return null;
    const B = _bundle('barcid_council', { tradePactGoldMult: 1.20, endTurnReduceUnrestExtra: 1 }, 10, 'trade pacts +20%, unrest −1 a turn');
    return {
      eyebrow: 'The house of Barca', title: 'The Elders’ Letter', type: 'bad',
      body: 'The Elders have written to your enemies that ' + h.name + ' is preparing a new war, and they ask for his head. The Barcid faction will not give it; the city waits to see what you will do.',
      choices: [
        { label: 'Send him into exile', type: '',
          effects: [_gone$(h, 'exiled'), _inf$('landowners', 20), _inf$('merchants', 20), _inf$('warParty', -30), ...B.rows()],
          preview: '"Carthage stays a republic."',
          effect: function () {
            _removeCommander(h, h.name + ' sails east into exile. The Council of Elders is triumphant.');
            _shift('landowners', 20); _shift('merchants', 20); _shift('warParty', -30);
            a.stage = 'council';
            B.make();
          } },
        { label: 'Crown the Barcids', type: 'bad',
          effects: [_stat$('Realm', 'torch', 'Towns rise for the Elders', '2', 'bad')],
          // What the war decides in 5 turns (_barcidTick): the capital and half the towns held, or not.
          promise: { turns: 5, goal: 'hold ' + ((_capital() || {}).name || 'the capital') + ' and half your towns', k1: 'Held', k2: 'Lost',
            done: [_stat$('Council', 'diadema', 'The house of Barca', 'rules', 'good')].concat(II.fx.timed(_BARCID_KINGDOM)),
            fail: [_gone$(h, 'flees'), _unrest$(10)] },
          preview: '"The die is cast — in Punic."',
          effect: function () {
            a.stage = 'civilwar';
            a.turnsLeft = 5;
            a.regionsAtStart = (typeof playerRegions === 'function') ? playerRegions().length : 0;
            _rebelN(2, t => 'CIVIL WAR! ' + t.name + ' rises for the Elders.', 'For the Elders of the city.');
            _log('The Barcids reach for the crown. The Elders raise the cities against them.', 'ba');
          } },
      ],
    };
  }, function () {
    if (_A('barcid').stage === 'letter') _barcidFled('The Suffete of the People is gone; the Elders take the city back.');
    return '';
  });

  function _barcidKingdom() {
    const a = _A('barcid');
    const p = G.politics;
    a.stage = 'kingdom';
    p.styleOverride = 'favour';
    p.consuls = null;
    p.kingAlone = false;
    p.interregnumTurnsLeft = 0;
    p.lastSenateTurnHandled = 0;
    _dirty();
    _log('THE HOUSE OF BARCA RULES CARTHAGE. The great families will court the king’s favour now.', 'ev');
    _open('arc_kingdom', {}, { slot: true });   // the turn's one pop-up, or the next turn's
  }

  _define('arc_kingdom', () => ({
    eyebrow: 'The house of Barca', title: 'The Barcid Kingdom', type: 'good',
    body: 'The cities that rose for the Elders have been brought to heel. The council will not elect again: from now on the great families court the favour of the house of Barca.',
    effects: [_stat$('Council', 'diadema', 'The king’s favour', 'yours to grant', 'good', 'Grant it from the Politics panel')].concat(II.fx.timed(_BARCID_KINGDOM)),
  }));

  // ── Arverni — The Druids' Ban ──────────────────────────────────────────────

  // Since 2026-11-17 the ban and the gathering are the first people of Gaul's (politics-principate.js): the gathering at
  // the Carnutes is its third step, and a ban falls only on the man who loses it. The recurring cards below no longer open;
  // a ban already standing (a.genId), its morale and its offering still work.
  function _banTick() {
    const a = _A('druidsBan');
    if (a.genId && !G.generals[a.genId]) {
      a.genId = null;
      _log('The banned man is gone; the druids let the matter rest.', 'ev');
    }
    if (window.politics && politics.principateTick) return;
    if (_free() && _inf('druids') >= 70 && politics.isGatheringTurn(_turn() + 1) && _since(a, 'gathered') >= 15) {
      const leader = _bestGeneral();
      if (leader) {
        a.gathered = _turn();
        _take();
        _open('arc_gathering', { genId: leader.id });
        return;
      }
    }
    if (a.genId || _since(a, 'last') < 15 || !_free()) return;
    const due = a.pendingBan || (_inf('druids') <= 20 && politics.isGatheringTurn(_turn() + 1));
    if (!due) return;
    const g = _bestGeneral();
    a.pendingBan = false;
    if (!g) return;
    a.last = _turn();
    _take();
    _open('arc_ban', { genId: g.id });
  }

  _define('arc_ban', function (args) {
    const a = _A('druidsBan');
    const g = G.generals[args.genId];
    if (!g) return null;
    return {
      eyebrow: 'The Druids', title: 'The Ban', type: 'bad',
      body: 'The druids have met in the forest of the Carnutes and barred ' + g.name + ' from the sacrifices. No warrior will stand beside him, and no oath sworn with him holds.',
      choices: [
        { label: 'Make the offering', type: 'good', cost: 150,
          effects: [_gold$(-150), _inf$('druids', 15)],
          preview: '"The gods are appeased — and paid."',
          effect: function () {
            if (!actions.pay(150, 'arc_druids_ban')) return;
            _shift('druids', 15);
            _log('The offering is made; the druids lift the ban on ' + g.name + '.', 'ev');
          } },
        { label: 'Give them the man', type: '',
          effects: [_gone$(g, 'leaves'), _inf$('druids', 10), _inf$('nobles', -5)],
          preview: '"The druids are satisfied. His friends are not."',
          effect: function () {
            _removeCommander(g, g.name + ' leaves your host, barred from the sacrifices.');
            _shift('druids', 10); _shift('nobles', -5);
          } },
        { label: 'Defy them', type: 'bad',
          effects: [_inf$('druids', -10), _unrest$(8), _stat$(g.name, 'vexillum', 'Morale', '−10 · under the ban', 'bad', 'Until the ban is lifted')],
          preview: '"A banned man leads your army."',
          effect: function () {
            a.genId = g.id;
            _shift('druids', -10);
            if (actions.addUnrest) actions.addUnrest(8, 'arc_druids_ban');
            _log(g.name + ' fights on under the ban.', 'wa');
          } },
      ],
    };
  }, () => 'The man the druids named is gone; the ban falls with him.');

  _define('arc_gathering', function (args) {
    const a = _A('druidsBan');
    const g = G.generals[args.genId];
    if (!g) return null;
    const B = _bundle('gathering', { recruitGoldMult: 0.90 }, 10, 'recruits −10%');
    return {
      eyebrow: 'The Druids', title: 'The Gathering of the Carnutes', type: 'good',
      body: 'In the sacred grove the druids name your ' + g.name + ' war-leader of all the tribes, if you will make the offering.',
      choices: [
        { label: 'Raise him on the shields', type: 'good', cost: 80,
          effects: [_gold$(-80), _stat$(g.name, 'vexillum', 'Morale', '+6 · 10 turns', 'good'), ...B.rows(), _inf$('druids', 5), _inf$('nobles', -5)],
          effect: function () {
            if (!actions.pay(80, 'arc_gathering')) return;
            a.warLeader = g.id; a.warLeaderUntil = _turn() + 10;
            B.make();
            _shift('druids', 5); _shift('nobles', -5);
            _log('The tribes raise ' + g.name + ' on their shields.', 'go');
          } },
        { label: 'Thank them, and go home', type: '',
          effects: [_inf$('druids', -5)],
          effect: function () { _shift('druids', -5); } },
      ],
    };
  }, () => 'The man the druids named is gone; the gathering breaks up.');

  politicsArcs.onDenounce = function (fid) {
    if (fid !== 'druids' || !_has('druidsBan') || !G.politics || (window.politics && politics.principateTick)) return;
    const a = _A('druidsBan');
    if (a.genId || _since(a, 'last') < 15 || _inf('druids') >= 30) return;
    a.pendingBan = true;   // pronounced at the end of the turn, not over the open panel
  };

  /** Battle morale for this commander's side: under the ban, raised on the shields. */
  politicsArcs.generalMorale = function (gen) {
    if (!gen) return 0;
    let m = 0;
    const d = _has('druidsBan') ? _peek('druidsBan') : null;
    if (d && d.genId === gen.id) m -= 10;
    if (d && d.warLeader === gen.id && (d.warLeaderUntil || 0) > _turn()) m += ((POLITICS_CONSTANTS.principate || {}).gather || {}).morale || 6;
    if (window.politics && politics.scipioMorale) m += politics.scipioMorale(gen);   // Rome: the man the army hailed
    return m;
  };

  // ── Pontus — Greek or Persian ──────────────────────────────────────────────

  function _crownTick() {
    if (window.politics && politics.ktistesRuns && politics.ktistesRuns()) return;   // the Founder's Crown chooses the crown once (politics-ktistes.js)
    const a = _A('crown');
    if (_since(a, 'last') < 15 || !_free()) return;
    const pe = _inf('persians'), gr = _inf('greeks');
    if ((pe >= 70 && gr <= 30) || (gr >= 70 && pe <= 30)) _fireCrown();
  }

  function _fireCrown() {
    const a = _A('crown');
    a.last = _turn();
    _take();
    _open('arc_crown', {});
  }

  _define('arc_crown', function () {
    const a = _A('crown');
    const TIARA = _bundle('crown', { battleMoraleBonus: 4, tradePactGoldMult: 0.85 }, 10, '+4 morale, trade pacts −15%');
    const DIADEM = _bundle('crown', { tradePactGoldMult: 1.15, recruitGoldMult: 1.10 }, 10, 'trade pacts +15%, recruits 10% dearer');
    return {
      eyebrow: 'The royal council', title: 'The Diadem or the Tiara', type: '',
      body: 'The Greek cities ask that their king wear the white diadem of Alexander’s heirs. The Persian houses ask that he wear the upright tiara of Darius’s line. Both are watching what you put on.',
      choices: [
        { label: 'The tiara', type: '',
          effects: [_inf$('persians', 15), _inf$('greeks', -15), ...TIARA.rows()],
          preview: '"A Persian king, of Darius’s line."',
          effect: function () {
            _shift('persians', 15); _shift('greeks', -15);
            a.choice = 'tiara';
            TIARA.make();
            _log('The king takes the tiara of Darius’s line.', 'ev');
          } },
        { label: 'The diadem', type: '',
          effects: [_inf$('greeks', 15), _inf$('persians', -15), ...DIADEM.rows()],
          preview: '"A Greek king, of Alexander’s heirs."',
          effect: function () {
            _shift('greeks', 15); _shift('persians', -15);
            a.choice = 'diadem';
            DIADEM.make();
            _log('The king takes the white diadem of Alexander’s heirs.', 'ev');
          } },
        { label: 'Both, as Mithridates did', type: 'bad', cost: 150,
          effects: [_gold$(-150), _inf$('persians', 5), _inf$('greeks', 5), _unrest$(6)],
          preview: '"A king of two peoples pays twice."',
          effect: function () {
            if (!actions.pay(150, 'arc_crown')) return;
            _shift('persians', 5); _shift('greeks', 5);
            if (actions.addUnrest) actions.addUnrest(6, 'arc_crown');
            a.choice = 'both';
            _log('The king wears both crowns, and pays for both.', 'wa');
          } },
      ],
    };
  });

  // ── The shared surface ─────────────────────────────────────────────────────

  /** End of turn, after the council's own ticks. Each arc runs only under its flag. */
  politicsArcs.tick = function () {
    if (typeof G === 'undefined' || !G || !G.politics) return;
    const t = _peek('timed');
    if (t && Array.isArray(t.list)) {
      const n = t.list.length;
      t.list = t.list.filter(b => b.until > _turn());
      if (t.list.length !== n) _dirty();
    }
    if (_has('barcid'))         _barcidTick();
    if (_has('druidsBan'))      _banTick();
    if (_has('greekOrPersian')) _crownTick();
    if (window.politics && politics.pyrrhusTick) politics.pyrrhusTick();   // Macedon: the Eagle of Epirus (politics-pyrrhus.js)
    if (window.politics && politics.principateTick) politics.principateTick();   // the Arverni: the first people of Gaul (politics-principate.js)
    if (window.politics && politics.magasTick) politics.magasTick();   // Egypt: the King in Cyrene (politics-magas.js)
    if (window.politics && politics.ktistesTick) politics.ktistesTick();   // Pontus: the Founder's Crown (politics-ktistes.js)
    if (window.politics && politics.arsacesTick) politics.arsacesTick();   // Parthia: the Day of Liberty (politics-arsaces.js)
  };

  /** Bundles the arcs add to the ledger: [{ mods, strength }]. Empty for Rome. */
  politicsArcs.bundles = function () {
    const out = [];
    if (typeof G === 'undefined' || !G || !G.politics) return out;
    if (window.politics && politics.scipioBundles) politics.scipioBundles().forEach(x => out.push(x));   // Rome: the Scipios' endings
    if (window.politics && politics.pyrrhusBundles) politics.pyrrhusBundles().forEach(x => out.push(x));   // Macedon: the Eagle's ending
    if (window.politics && politics.magasBundles) politics.magasBundles().forEach(x => out.push(x));   // Egypt: Cyrene's silphium
    if (window.politics && politics.ktistesBundles) politics.ktistesBundles().forEach(x => out.push(x));   // Pontus: the Founder's Crown
    if (window.politics && politics.arsacesBundles) politics.arsacesBundles().forEach(x => out.push(x));   // Parthia: the crown of Asaak
    if (!G.politics.arcs) return out;
    const b = _has('barcid') ? _peek('barcid') : null;
    if (b && b.stage === 'suffete') out.push({ mods: _BARCID_SUFFETE, strength: 1 });
    if (b && b.stage === 'kingdom') out.push({ mods: _BARCID_KINGDOM, strength: 1 });
    const t = _peek('timed');
    if (t && Array.isArray(t.list)) t.list.forEach(x => { if (x.until > _turn()) out.push({ mods: x.mods, strength: 1 }); });
    return out;
  };

  /** The timed bundles in force, fewest turns left first: [{ id, label, src, left, mods }]. An old save's
   *  bundle has no words of its own: its label is its mods in the Realm's words, its source ''. */
  politicsArcs.running = function () {
    const t = _peek('timed');
    if (!t || !Array.isArray(t.list)) return [];
    return t.list.filter(b => b.until > _turn())
      .map(b => ({ id: b.id, mods: b.mods, left: b.until - _turn(), src: b.src || '', label: b.label || politics.modsText(b.mods) }))
      .sort((x, y) => x.left - y.left);
  };

  /** True while an arc holds the council's sittings (the Barcid suffeteship, its civil war). */
  politicsArcs.suspendsCouncil = function () {
    if (!_has('barcid')) return false;
    const a = _peek('barcid');
    return !!(a && (a.stage === 'suffete' || a.stage === 'letter' || a.stage === 'civilwar'));
  };

  /** The arc holding the sittings, as a phrase, or ''. */
  politicsArcs.suspendedBy = function () {
    if (!politicsArcs.suspendsCouncil()) return '';
    const st = _peek('barcid').stage;
    return st === 'civilwar' ? 'The Barcid civil war' : st === 'letter' ? 'The Elders’ letter' : 'The Barcid suffeteship';
  };

  /** An extra end-screen line, if an arc earned one. */
  politicsArcs.endLine = function () {
    const a = _has('barcid') ? _peek('barcid') : null;
    return (a && a.stage === 'kingdom') ? 'The house of Barca rules the sea.' : '';
  };

  /** The Barcid story, in the shape every story's panel has. The player sees where it stands and what its next step needs;
   *  what lies past that is sealed, theirs to find out (the help, behind its ?, stops there too). { title, help, shape,
   *    body: where it stands, in a line · gen: a general shown with it · rows: [[label, value, warn]] state in a line each ·
   *    mods: a bundle in force now ·
   *    next: { needs: [{ label, glyph, v, at, of, below }], checks: [[label, ok]] } — the next step ·
   *    later: how many stages lie sealed past it ·
   *    button: { act, label, disabled, confirm, why } · levers: [bloc ids] the story hangs on }. */
  function _barcidStory() {
    const row = (k, v, warn) => [k, String(v), !!warn];
    const need = (k, at, o) => Object.assign({ label: _lbl(k), glyph: (politics.factionTable()[k] || {}).glyph, v: Math.round(_inf(k)), at: at }, o || {});
    const a = _peek('barcid') || {};
    const g = _barcidGeneral();
    const wp = Math.round(_inf('warParty')), pe = Math.round(_inf('people'));
    const T = 'The house of Barca';
    const by = _BC().hannibalByTurn || 25;
    const H = 'Hannibal, son of Hamilcar, comes to you with your first town in Spain, or by turn ' + by + ' whatever road you take. In your service he can be made Suffete of the People once the ' + _lbl('warParty') + ' stands at 70 and the People at 50. If he dies first, his brothers take up the cause in turn, Hasdrubal, then Mago.';
    const base = { title: T, help: H, shape: 'path', rows: [], later: 0, levers: [] };
    // no Barcid yet: what brings Hannibal (his card waiting: nothing), beside the two blocs
    const first = (_BC().hannibal || 'Hannibal Barca').split(' ')[0], asked = !!a.hannibalAsked && !g;
    const next = { needs: [need('warParty', 70), need('people', 50)], checks: !g && !asked ? [[first + ' · Spain, or turn ' + by, false]] : [] };
    const btn = { act: 'barcidSuffete', label: 'Make him Suffete', confirm: true,
      disabled: !(a.stage === 'named' && g && wp >= 70 && pe >= 50),
      why: !g ? first + ' needed' : wp < 70 ? _lbl('warParty') + ' 70 needed' : pe < 50 ? _lbl('people') + ' 50 needed' : '' };
    // (a Barcid who served and is gone, the story back at its start: his brothers are gone too, _barcidBrother)
    if (!a.stage) return a.hero ? Object.assign(base, { body: 'The sons of Hamilcar are all dead.' })
      : Object.assign(base, { body: asked ? first + ' waits for your word.' : 'No son of Hamilcar serves you yet.', next: next, later: 2, levers: ['warParty', 'people'], button: btn });
    if (a.stage === 'named') return Object.assign(base, { body: (g ? g.name : 'A Barcid') + ' serves you.', gen: g && g.id, next: next, later: 2, levers: ['warParty', 'people'], button: btn });
    if (a.stage === 'heir') return Object.assign(base, { body: (a.brother || 'His brother') + ' comes to take up the cause.', later: 3 });
    if (a.stage === 'suffete') return Object.assign(base, { body: 'The Suffete of the People rules with the crowd behind him.', gen: a.genId, mods: _BARCID_SUFFETE,
      rows: [row('Suffete of the People', (a.turnsLeft || 0) + ' turns left')], later: 2 });
    if (a.stage === 'letter') return Object.assign(base, { body: 'The Elders have written to your enemies. They want his head.', gen: a.genId, later: 1 });
    if (a.stage === 'civilwar') return Object.assign(base, { body: 'The cities rise for the Elders.', gen: a.genId, rows: [row('Civil war', (a.turnsLeft || 0) + ' turns left', true)], later: 1 });
    if (a.stage === 'kingdom') return Object.assign(base, { body: 'The house of Barca rules Carthage.', gen: a.genId, mods: _BARCID_KINGDOM });
    if (a.stage === 'council') return Object.assign(base, { body: 'The Barcids are gone. The Council of Elders is triumphant.',
      rows: _timedLeft('barcid_council') ? [row('The Council triumphant', _timedLeft('barcid_council') + ' turns left')] : [] });
    return Object.assign(base, { body: 'The Barcids are gone. The Council of Elders rules.' });
  }

  /** The council's story, for the Events panel's Story tab (events-story.js): before it begins, while it runs and once
   *  it has ended. Null: none for this council. */
  politicsArcs.story = function () {
    if (typeof G === 'undefined' || !G || !G.politics || !window.politics) return null;
    if (II.flavour.has('senate')) return !II.startDates.allows('stories', 'scipio') ? null : politics.senateStoryPanel ? politics.senateStoryPanel() : politics.caesarPanel ? politics.caesarPanel() : null;
    if (_has('barcid')) return _barcidStory();
    const fn = _has('jealousy') ? politics.arsacesPanel : _has('druidsBan') ? politics.principatePanel : _has('nativeRevolt') ? politics.magasPanel
      : _has('acclaim') ? politics.pyrrhusPanel : _has('greekOrPersian') ? politics.ktistesPanel : null;
    return fn ? fn() : null;
  };

  /** A third-column button. Returns true if something happened. */
  politicsArcs.act = function (id) {
    if (typeof G === 'undefined' || !G || !G.politics) return false;
    if (id === 'barcidSuffete' && _has('barcid')) {
      const a = _A('barcid');
      const g = _barcidGeneral();
      if (a.stage !== 'named' || !g || _inf('warParty') < 70 || _inf('people') < 50) return false;
      const p = G.politics;
      if (p.consuls && !p.consuls.arc) {
        p.history.unshift({ turn: G.turn, factionId: p.consuls.factionId, consuls: [p.consuls.military, p.consuls.civil] });
      }
      p.consuls = { factionId: 'warParty', military: g.id, civil: null, turnsLeft: 10, perkAligned: true, arc: 'barcid' };
      a.stage = 'suffete'; a.turnsLeft = 10; a.genId = g.id;
      _shift('landowners', -15); _shift('merchants', -15);
      _dirty();
      _log(g.name + ' is made Suffete of the People.', 'ev');
      return true;
    }
    if (id === 'druidsOffering' && _has('druidsBan')) {
      const a = _A('druidsBan');
      if (!a.genId || !actions.pay(150, 'arc_druids_ban')) return false;
      const g = G.generals[a.genId];
      _shift('druids', 15);
      a.genId = null;
      _log('The offering is made; the druids lift the ban' + (g ? ' on ' + g.name : '') + '.', 'ev');
      return true;
    }
    return false;
  };
})();

// ── Public II.* surface ─────────────────────────────────────────────────────
II.politicsArcs = window.politicsArcs;

;
// js/politics-scipio.js
// ── POLITICS — Rome's story: the Scipios ─────────────────────────────────────────
//
// docs/features/Implemented/signature-stories-pass.md §2. Rome's council's story since 2026-11-17, in the place of Caesar's
// (politics-caesar.js, set aside: nothing starts it in a new campaign; an old save's that has begun runs on, and the
// story tab stays his). Hannibal's contemporary, so Rome's story and Carthage's mirror each other.
//
// Slice 1, his arrival: The People's Choice (scipio_choice) with your first town in Spain, or by
// POLITICS_CONSTANTS.scipio.byTurn whatever road you took; he comes at the head of his army; his brother Lucius takes up
// the cause once if he falls (scipio_brother). The steps after (Hailed King, the Republic's road, the king's road)
// come in their slices.
//
// State G.politics.scipio (additive): { stage: null | 'named' | 'heir' | 'gone', asked, hero, heroBorn, skills,
// brother, brotherUsed }. Under the senate flavour module only. Mutations through actions.*.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const _has = () => II.flavour.has('senate') && II.startDates.allows('stories', 'scipio');
  const _pk = () => II.utils.playerKey();
  const _turn = () => (G && G.turn) || 0;
  const SC = () => POLITICS_CONSTANTS.scipio || {};
  const _log = (m, k) => { if (typeof log === 'function') log(m, k || ''); };
  const _gens = () => (typeof playerGenerals === 'function' ? playerGenerals() : []);
  const _lbl = k => ((politics.factionTable()[k] || {}).label) || k;
  const _inf$ = (k, n) => ({ type: 'influence_delta', params: { label: _lbl(k), amount: n } });
  function _S() {
    const p = G.politics;
    if (!p.scipio || typeof p.scipio !== 'object') p.scipio = {};
    return p.scipio;
  }
  const _peek = () => (G && G.politics && G.politics.scipio) || null;
  function _capital() {
    const home = typeof playerHomeProvinceKey === 'function' ? playerHomeProvinceKey() : null;
    return home && typeof provinceCapital === 'function' ? provinceCapital(home) : null;
  }
  /** A town of yours in Spain, or null. */
  function _spainTown() {
    const S = SC().spain || [];
    return (typeof playerRegions === 'function' ? playerRegions() : []).find(r => S.indexOf(r.province) >= 0) || null;
  }
  /** Caesar's story begun in an old save: it runs on, and the tab is his. */
  function _caesarRunning() {
    const c = G && G.politics && G.politics.caesar;
    return !!(c && c.arcStarted && c.arcStage && c.arcStage !== 'restored');
  }

  /** The man of the story: the Scipio in your service, or null. */
  politics.scipioGeneral = function () {
    return _gens().find(g => g && g.isScipio) || null;
  };

  /** He joins at `at` (or the man of that name, if he serves you already), at the head of his army. */
  function _comes(name, at) {
    let g = _gens().find(x => x.name === name);
    if (!g && at) {
      g = createNamedGeneralAtRegion(name, at.id, 'attack');
      G.generals[g.id] = g;
      _log(name + ' enters service in ' + at.name + '.', 'ev');
    }
    if (!g) return null;
    g.isScipio = true;
    if (window.politicsArcs && politicsArcs.armyFor) politicsArcs.armyFor(g, SC().army);
    const s = _S();
    s.stage = 'named';
    s.hero = g.name; s.heroBorn = g.born; s.skills = (g.skills || []).slice();
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
    return g;
  }

  /** End of turn (endturn.js, after the Senate's own ticks). */
  politics.scipioTick = function () {
    if (!_has() || !G.politics || _caesarRunning()) return;
    const s = _S(), g = politics.scipioGeneral();
    if (g && s.stage === 'named') { s.hero = g.name; s.heroBorn = g.born; s.skills = (g.skills || []).slice(); }
    if (s.stage === 'heir' || s.stage === 'gone') return;
    if (!s.stage) {
      if (g) { s.stage = 'named'; return; }
      if (s.hero || s.asked) return;
      const t = _spainTown();
      if (t || _turn() >= (SC().byTurn || 25)) {
        s.asked = true;
        II.decisions.open('scipio_choice', { regionId: t ? t.id : null }, { slot: true });
      }
      return;
    }
    if (s.stage === 'named' && !g && !_brother(s)) { s.stage = 'gone'; return; }
    // Hailed King: his victories since he came, a town he stormed counting two
    if (s.stage === 'named' && g && !s.hailAsked && (s.feats || 0) >= (SC().hailWins || 3)) {
      s.hailAsked = true;
      II.decisions.open('scipio_hailed', { genId: g.id }, { slot: true });
      return;
    }
    if (KING.indexOf(s.stage) >= 0) { _kingTick(s, g); return; }
    if (REPUBLIC.indexOf(s.stage) < 0) return;
    // ── the Republic's road ──
    if (!g) { s.stage = 'gone'; _log('Scipio is dead, and the Scipios with him. The Republic goes on.', 'ev'); return; }
    if (s.stage === 'africa') {
      if (_homelandTown()) { _africanus(s, g); return; }
      if (_turn() >= (s.africaUntil || 0) || !_carthageStands()) {
        s.stage = 'fabius'; s.stepTurn = _turn();
        actions.shiftInfluence('optimates', 10, 'scipio_africa'); actions.shiftInfluence('populares', -10, 'scipio_africa');
        _log('Africa is not taken. Fabius was right, say the Optimates.', 'wa');
      }
      return;
    }
    if (s.stage === 'imperator' && _atWarCarthage() && !s.africaAsked && (s.feats || 0) >= (SC().africaWins || 5)) {
      s.africaAsked = true;
      II.decisions.open('scipio_africa', { genId: g.id }, { slot: true });
      return;
    }
    if (_trialDue(s)) { s.trialAsked = _turn(); II.decisions.open('scipio_trials', { genId: g.id, again: s.stage === 'defiant' }, { slot: true }); }
  };

  // ── The Republic's road: Africa, Zama, the trials ────────────────────────────
  const REPUBLIC = ['imperator', 'africa', 'africanus', 'fabius', 'italy', 'defiant'];
  const _atWarCarthage = () => typeof diploAtWar === 'function' && diploAtWar(_pk(), 'carthage');
  const _carthageStands = () => (G.regions || []).some(r => r && r.owner === 'carthage');
  /** A town of yours in Carthage's homeland (its home province), or null. */
  function _homelandTown() {
    const home = typeof factionHomeProvinceKey === 'function' ? factionHomeProvinceKey('carthage') : 'carthage';
    return (typeof playerRegions === 'function' ? playerRegions() : []).find(r => r.province === home) || null;
  }
  /** The trials come when the Optimates stand high enough, some turns after the last step: after the crown refused while
   *  Africa can't be offered (no war with Carthage), after Africa, after Italy, after the accounts were torn up. */
  function _trialDue(s) {
    if (s.stage === 'africa' || s.stage === 'imperator' && _atWarCarthage() && !s.africaAsked) return false;
    if (s.stage === 'defiant' && s.trials >= 2) return false;
    const since = _turn() - (s.stepTurn || s.hailTurn || 0);
    return politics.influenceOf('optimates') >= (SC().trialAt || 60) && since >= (SC().trialWait || 8)
      && (!s.trialAsked || _turn() - s.trialAsked >= (SC().trialWait || 8));
  }

  /** Zama: Carthage recalls Hannibal to meet him, at the head of a strong host at its capital (the AI's own). */
  function _zama() {
    const Z = SC().zama || {}, at = typeof factionCapitalRegion === 'function' ? factionCapitalRegion('carthage') : null;
    if (!at || typeof createAiGeneralAt !== 'function') return null;
    const gen = createAiGeneralAt(at.id, 'carthage');
    gen.name = Z.general || 'Hannibal Barca'; gen.level = Z.level || 6; gen.isBarcid = true;
    const id = 'army_' + (_nextArmyId++);
    const host = G.armies[id] = { id, troops: 0, lightInf: 0, cavalry: 0, archers: 0, homeRegionId: at.id, locationId: at.id,
      generalId: gen.id, faction: 'carthage', owner: 'carthage', mercHiredThisTurn: false, units: [], ships: [],
      _raisedOnTurn: _turn(), acted: false, zama: true };
    gen.armyId = id;
    ['heavy', 'light', 'cav'].forEach(k => { const [n, t] = Z[k] || []; if (n) addUnitsToArmy(host, k, t || 1, n); });
    const sp = II.armies && II.armies.specialOf ? II.armies.specialOf('carthage') : null;
    if (sp && Z.special) addUnitsToArmy(host, sp.cls, 1, Z.special, { special: sp.id, figureCount: sp.figures });
    if (typeof markMarkersDirty === 'function') markMarkersDirty();
    _log('Carthage recalls Hannibal. He waits at ' + at.name + ' with the veterans of his wars and his elephants.', 'wa');
    return host;
  }

  function _africanus(s, g) {
    s.stage = 'africanus'; s.stepTurn = _turn(); s.africanus = true;
    actions.shiftInfluence('populares', 10, 'scipio_africanus');
    if (typeof upgradeNamedGeneral === 'function') upgradeNamedGeneral(g.name, 1);
    _log('Rome calls him Africanus: ' + g.name + ' has carried the war to Carthage’s own land.', 'go');
    II.decisions.open('scipio_africanus', { genId: g.id }, { slot: true });
  }

  /** What each ending leaves for good, on the ledger (politicsArcs.bundles): [{ mods, strength }]. */
  politics.scipioBundles = function () {
    const s = _peek();
    if (!s || !_has()) return [];
    const out = [];
    if (s.africanus) out.push({ mods: SC().africanus, strength: 1 });
    if (s.stage === 'princeps') out.push({ mods: SC().princeps, strength: 1 });
    if (s.stage === 'exile') out.push({ mods: SC().ingrata, strength: 1 });
    if (s.stage === 'kingdom') out.push({ mods: SC().kingdom, strength: 1 });
    if (s.saved) out.push({ mods: SC().saved, strength: 1 });
    return out.filter(b => b.mods);
  };

  // ── The king's road: the gates, the war for Rome, the knives ──────────────────────
  const KING = ['rex', 'kingship', 'kingwar', 'scattered'];
  function _roma() { return _capital(); }
  const _romaHeld = () => { const r = _roma(); return !r || r.owner === _pk(); };
  /** His army (or he) stands in Rome's home province. */
  function _atRome(g) {
    const a = g.armyId && G.armies[g.armyId], at = typeof R === 'function' ? R(a ? a.locationId : g.homeRegionId) : null;
    return !!at && at.province === (typeof playerHomeProvinceKey === 'function' ? playerHomeProvinceKey() : 'rome');
  }
  /** The hosts that march on Roma move while the war is on (politics-caesar.js caesarRebelsAct). */
  politics.scipioRebelsMarch = function () {
    const s = _peek();
    return !!s && _has() && ((s.stage === 'kingship' && s.warLeft > 0) || s.stage === 'kingwar');
  };
  /** What holds the Senate's sittings, as a phrase, or '' (politics.suspendedBy). */
  politics.scipioHolds = function () {
    const s = _peek();
    if (!s || !_has()) return '';
    return s.stage === 'kingship' ? 'The kingship' : s.stage === 'kingwar' ? 'The war for Rome' : s.stage === 'scattered' ? 'The Senate scattered' : '';
  };
  /** The kingship's bundle while it rules (politics.regimeBundle), or null. */
  politics.scipioRegime = function () {
    const s = _peek();
    return s && _has() && s.stage === 'kingship' ? SC().kingship || null : null;
  };
  /** The knives' price: a base and a share of the treasury, more with the Optimates' anger (their standing fallen). */
  function _knivesCost() {
    const K = SC().knives || {}, anger = Math.max(0, 100 - politics.influenceOf('optimates')) / 100;
    return Math.round(((K.base || 200) + (G.gold || 0) * (K.share || 0.25)) * (1 + anger) / 10) * 10;
  }

  function _kingTick(s, g) {
    if (s.stage === 'rex') {
      if (!g) { s.stage = 'gone'; _log('The man the army crowned is dead. The Republic breathes again.', 'ev'); return; }
      if (!s.gatesAsked && (_atRome(g) || _turn() - (s.hailTurn || 0) >= (SC().kingWait || 6))) {
        s.gatesAsked = true;
        II.decisions.open('scipio_gates', { genId: g.id }, { slot: true });
      }
      return;
    }
    if (s.stage === 'kingship') {
      if (!_romaHeld()) { _scatter(s, g); return; }
      if (s.warLeft > 0 && --s.warLeft <= 0) { politics.rebelsDisband(); _log('The Republic’s men are beaten. Rome is the king’s.', 'ev'); }
      if (!g) { _republic(s, 'The king is dead, and the kingship with him. The Senate will sit again.'); return; }
      if (s.kingLeft > 0) s.kingLeft--;
      if (s.kingLeft <= 0 && !(s.warLeft > 0) && !s.knivesAsked) {
        s.knivesAsked = true;
        II.decisions.open('scipio_knives', { genId: g.id }, { slot: true });
      }
      return;
    }
    if (s.stage === 'kingwar') {
      if (!_romaHeld()) { _scatter(s, null); return; }
      const hostLeft = Object.values(G.armies || {}).some(a => a && a.scipioKing && (a.units || []).length > 0);
      s.warLeft = (s.warLeft || 0) - 1;
      if (!hostLeft || s.warLeft <= 0) _saved(s);
      return;
    }
    if (s.stage === 'scattered' && _romaHeld()) {
      s.stage = 'republic';
      if (typeof markIncomeDirty === 'function') markIncomeDirty();
      _log('Roma is yours again. The senators come home, and the Senate will sit.', 'ev');
    }
  }
  /** The kingship over without a kingdom: the Senate sits again. */
  function _republic(s, line) {
    s.stage = 'republic';
    politics.rebelsDisband();
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
    _log(line, 'ev');
  }
  /** Roma lost in the war for it: no Senate until it is yours again; a king who ruled from it flees. */
  function _scatter(s, g) {
    s.stage = 'scattered';
    politics.rebelsDisband();
    if (g && G.generals[g.id]) _dismiss(g);
    G.politics.consuls = null;
    if (politics.applyVacancy) politics.applyVacancy('senate_scattered');
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
    _log('ROMA IS LOST. The Senate is scattered until the city is yours again.', 'ba');
  }
  /** The would-be king's legions beaten, or their time run out with Roma held: the Republic saved. */
  function _saved(s) {
    s.stage = 'saved'; s.saved = true;
    politics.rebelsDisband();
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
    _log('THE REPUBLIC IS SAVED. The king’s legions are broken, and Rome has no king.', 'go');
    II.decisions.open('scipio_saved', {}, { slot: true });
  }
  /** A man of yours leaves the roster; his army is not left leaderless. */
  function _dismiss(g) {
    const army = g.armyId && G.armies[g.armyId];
    delete G.generals[g.id];
    if (army) {
      const next = typeof createGeneral === 'function' ? createGeneral(army.homeRegionId || army.locationId) : null;
      if (next) { G.generals[next.id] = next; army.generalId = next.id; next.armyId = army.id; } else army.generalId = null;
    }
  }
  /** The knives turned aside: the Kingdom of Rome. The Senate turns to the favour style, the king's court. */
  function _kingdom(s, g) {
    const p = G.politics;
    s.stage = 'kingdom';
    p.styleOverride = 'favour';
    p.consuls = null; p.kingAlone = false; p.interregnumTurnsLeft = 0; p.lastSenateTurnHandled = 0;
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
    _log('THE KINGDOM OF ROME. ' + g.name + ' is king, and the great families will court his favour.', 'ev');
    II.decisions.open('scipio_kingdom', { genId: g.id }, {});   // straight from the answer, not the turn's slot
  }

  /** A battle recorded (war-record.js): his victories, a town he stormed counting two (New Carthage, taken in a day). */
  politics.scipioNoteBattle = function (rec) {
    if (!_has() || !rec || !rec.facts || !G || !G.politics) return;
    const s = _peek(), g = politics.scipioGeneral();
    if (!s || (s.stage !== 'named' && s.stage !== 'imperator') || !g || rec.facts.gen !== g.id) return;
    const won = II.utils.isPlayerKey(rec.att) ? rec.win === 'att' : II.utils.isPlayerKey(rec.def) && rec.win === 'def';
    if (won) s.feats = (s.feats || 0) + (rec.facts.storm ? 2 : 1);
  };

  /** Battle morale for the man the army hailed (politicsArcs.generalMorale): the honour he took. */
  politics.scipioMorale = function (gen) {
    const h = _peek() && _peek().honour;
    return gen && h && h.id === gen.id ? h.morale || 0 : 0;
  };

  // ── Hailed King ─────────────────────────────────────────────────────────────
  II.decisions.define('scipio_hailed', { build: function (a) {
    const s = _S(), g = politics.scipioGeneral();
    if (s.stage !== 'named' || !g || g.id !== a.genId) return null;
    const morale = (v, tone) => ({ type: 'stat', params: { group: g.name, glyph: 'vexillum', name: 'Morale', value: '+' + v + ' · for life', tone: tone } });
    return {
      eyebrow: 'The Scipios', title: 'Hailed King', latin: 'Rex Salutatus', type: '', theme: 'council',
      art: typeof EVENT_ART !== 'undefined' && EVENT_ART['scipio_hailed-rome'] ? 'scipio_hailed-rome' : null,
      body: 'After the battle the allies and his own men crowd round ' + g.name + ' and salute him as king. In Rome the word is a curse; here it is a crown held out to a young man who has won everything he has touched.',
      choices: [
        { label: 'Refuse: “Call me imperator”', type: 'good',
          effects: [morale(5, 'good'), _inf$('pontifices', 5), _inf$('populares', 5)],
          preview: '"The name of king, great elsewhere, is not to be borne in Rome."',
          effect: function () {
            s.stage = 'imperator'; s.honour = { id: g.id, morale: 5, title: 'Imperator' }; s.hailTurn = _turn();
            actions.shiftInfluence('pontifices', 5, 'scipio_hailed'); actions.shiftInfluence('populares', 5, 'scipio_hailed');
            _log(g.name + ' refuses the name of king. His army calls him imperator.', 'ev');
          } },
        { label: 'Take the crown', type: 'bad',
          effects: [morale(8, 'good'), _inf$('optimates', -15), _inf$('pontifices', -10),
            { type: 'stat', params: { group: 'Senate', glyph: 'sella', name: 'The Senate', value: 'will not forgive it', tone: 'bad' } }],
          preview: '"Rome had kings once."',
          effect: function () {
            s.stage = 'rex'; s.honour = { id: g.id, morale: 8, title: 'Rex' }; s.hailTurn = _turn();
            actions.shiftInfluence('optimates', -15, 'scipio_hailed'); actions.shiftInfluence('pontifices', -10, 'scipio_hailed');
            _log(g.name + ' lets the army crown him. In Rome the Senate meets behind closed doors.', 'wa');
          } },
      ],
    };
  }, lapse: () => '' });

  // ── The People's Choice ──────────────────────────────────────────────────────
  II.decisions.define('scipio_choice', { build: function (a) {
    const s = _S();
    if (s.stage || politics.scipioGeneral()) return null;
    const name = SC().name || 'Publius Cornelius Scipio', cap = _capital();
    const t = a.regionId && typeof R === 'function' ? R(a.regionId) : null, spain = !!t && t.owner === _pk();
    const here = spain ? t : cap;
    const joins = w => ({ type: 'general_gain', params: { name: name, value: 'level 2', where: w ? w.name : '' } });
    const army = politicsArcs.forceRow(SC().army);
    const who = ' The assembly votes it to ' + name + ', son of a consul who fell fighting Carthage: a young man who has held none of the offices the law requires. The Populares cheer him; Fabius and the Optimates call it a boy’s command.';
    return {
      eyebrow: 'The Scipios', title: 'The People’s Choice', latin: 'Iussu Populi', type: 'good', theme: 'council',
      art: typeof EVENT_ART !== 'undefined' && EVENT_ART['scipio_choice-rome'] ? 'scipio_choice-rome' : null,
      body: spain ? 'Rome has a foothold in Spain at ' + t.name + ', and no man of rank will stand for the command there.' + who
        : 'Rome needs a general the people trust, and no man of rank will stand.' + who,
      choices: [
        { label: spain ? 'Give him Spain' : 'Let the people have him', type: 'good',
          effects: [joins(here), army, _inf$('populares', 10), _inf$('optimates', -5)],
          preview: '"If all the people want me, I am old enough."',
          effect: function () {
            _comes(name, here);
            actions.shiftInfluence('populares', 10, 'scipio_choice'); actions.shiftInfluence('optimates', -5, 'scipio_choice');
          } },
        { label: 'Make him the consuls’ legate', type: '',
          effects: [joins(cap), army, _inf$('optimates', 5)],
          preview: '"The law first; the young man after."',
          effect: function () { _comes(name, cap); actions.shiftInfluence('optimates', 5, 'scipio_choice'); } },
      ],
    };
  }, lapse: () => '' });

  // ── Africa ──────────────────────────────────────────────────────────────────
  const _pic = id => (typeof EVENT_ART !== 'undefined' && EVENT_ART[id + '-rome'] ? id + '-rome' : null);
  const _keep = (mods, words) => II.fx.timed(mods, words || 'for good');
  II.decisions.define('scipio_africa', { build: function (a) {
    const s = _S(), g = politics.scipioGeneral();
    if (s.stage !== 'imperator' || !g || g.id !== a.genId || !_atWarCarthage()) return null;
    const turns = SC().africaTurns || 15, Z = SC().zama || {};
    const zama = { type: 'stat', params: { group: 'Abroad', glyph: 'gladii', name: 'Carthage recalls Hannibal', value: (Z.special || 0) + ' elephants with him', tone: 'bad' } };
    return {
      eyebrow: 'The Scipios', title: 'Africa', latin: 'In Africam', type: '', theme: 'council', art: _pic('scipio_africa'),
      body: 'Fabius rises in the Senate: a consul’s place is defending Italy, and the young man would gamble Rome’s armies on a crossing. ' + g.name + ' answers that the war will end where it began, at the gates of Carthage. The Senate is split.',
      choices: [
        { label: 'Give him Africa', type: 'good',
          effects: [politicsArcs.forceRow(SC().volunteers, 'Volunteers'), zama, _inf$('optimates', -10), _inf$('populares', 5)],
          promise: { turns: turns, goal: 'take a town in Carthage’s homeland', k1: 'Taken', k2: 'Not taken',
            done: [{ type: 'stat', params: { group: 'Army', glyph: 'laurus', name: 'Scipio Africanus', value: '+1 level', tone: 'good' } }, _inf$('populares', 10)].concat(_keep(SC().africanus)),
            fail: [_inf$('optimates', 10), _inf$('populares', -10)] },
          preview: '"Hannibal will leave Italy when Carthage burns."',
          effect: function () {
            s.stage = 'africa'; s.stepTurn = _turn(); s.africaUntil = _turn() + turns;
            politicsArcs.armyFor(g, SC().volunteers);
            actions.shiftInfluence('optimates', -10, 'scipio_africa'); actions.shiftInfluence('populares', 5, 'scipio_africa');
            if (!s.zama) { s.zama = true; _zama(); }
            _log(g.name + ' is given Africa. Volunteers come to his standard.', 'ev');
          } },
        { label: 'Keep the war in Italy', type: '',
          effects: [_inf$('optimates', 10)],
          preview: '"Fabius saved Rome by waiting."',
          effect: function () {
            s.stage = 'italy'; s.stepTurn = _turn();
            actions.shiftInfluence('optimates', 10, 'scipio_africa');
          } },
      ],
    };
  }, lapse: () => '' });

  II.decisions.define('scipio_africanus', { build: function () {
    const s = _S(), g = politics.scipioGeneral();
    if (!s.africanus || !g) return null;
    return {
      eyebrow: 'The Scipios', title: 'Africanus', latin: 'Africanus', type: 'good', theme: 'council', art: _pic('scipio_africanus'),
      body: 'Rome’s army stands in Carthage’s own land, and the city that sent Hannibal over the Alps sues for terms. The people give ' + g.name + ' the name of the land he conquered: Africanus.',
      effects: [{ type: 'stat', params: { group: 'Army', glyph: 'laurus', name: 'Scipio Africanus', value: '+1 level', tone: 'good' } }, _inf$('populares', 10)].concat(_keep(SC().africanus)),
    };
  }, lapse: () => '' });

  // ── The Trials of the Scipios ──────────────────────────────────────────────────
  II.decisions.define('scipio_trials', { build: function (a) {
    const s = _S(), g = politics.scipioGeneral();
    if (!g || g.id !== a.genId || REPUBLIC.indexOf(s.stage) < 0 || s.stage === 'africa') return null;
    const chance = Math.max(0, Math.min(100, politics.influenceOf('populares')));
    const gone = { type: 'general_loss', params: { name: g.name, value: 'to Liternum' } };
    const choices = [];
    if (!a.again) choices.push({ label: 'Tear up the accounts', type: 'bad',
      effects: [_inf$('populares', 10), _inf$('optimates', -15), { type: 'unrest_delta', params: { amount: 5 } },
        { type: 'stat', params: { group: 'Senate', glyph: 'libra', name: 'Cato', value: 'will be back', tone: 'bad' } }],
      preview: '"Shall I give account of a few talents, when I filled the treasury with millions?"',
      effect: function () {
        s.stage = 'defiant'; s.stepTurn = _turn(); s.trials = (s.trials || 0) + 1;
        actions.shiftInfluence('populares', 10, 'scipio_trials'); actions.shiftInfluence('optimates', -15, 'scipio_trials');
        if (actions.addUnrest) actions.addUnrest(5, 'scipio_trials');
        _log(g.name + ' tears up the account books in the Senate. Cato swears he will be back.', 'wa');
      } });
    choices.push({ label: 'Lead the people to the Capitol · ' + chance + '%', type: '',
      effects: [],
      promise: { k1: 'Carried', k2: 'Refused',
        done: [{ type: 'stat', params: { group: g.name, glyph: 'sella', name: 'Princeps Senatus', value: 'stays', tone: 'good' } }].concat(_keep(SC().princeps)),
        fail: [gone, _inf$('optimates', 15)].concat(_keep(SC().ingrata)) },
      preview: '"On this day I beat Hannibal at Zama. Come, let us thank the gods."',
      effect: function () {
        s.trials = (s.trials || 0) + 1;
        if (Math.random() * 100 < chance) { _ending(s, g, 'princeps'); return; }
        _ending(s, g, 'exile');
      } });
    choices.push({ label: 'Let him stand trial', type: 'bad',
      effects: [gone, _inf$('optimates', 15)].concat(_keep(SC().ingrata)),
      preview: '"Ungrateful fatherland, you shall not even have my bones."',
      effect: function () { s.trials = (s.trials || 0) + 1; _ending(s, g, 'exile'); } });
    return {
      eyebrow: 'The Scipios', title: 'The Trials of the Scipios', latin: 'Iudicium', type: 'bad', theme: 'council', art: _pic('scipio_trials'),
      body: a.again ? 'Cato is back, as he swore. This time the tribunes have the votes to make ' + g.name + ' answer before the people, and the account books are copied.'
        : 'Cato and two tribunes accuse ' + g.name + ' before the people: where did the money of the war go? The Optimates want the account books read aloud. The Populares want the man who won the war left alone.',
      choices: choices,
    };
  }, lapse: () => '' });

  /** The Republic's road ends: he stays as Princeps Senatus, or goes to Liternum and the Republic keeps its discipline. */
  function _ending(s, g, how) {
    s.stage = how; s.stepTurn = _turn();
    if (how === 'princeps') {
      _log('The people follow ' + g.name + ' up to the Capitol, and the charge is forgotten. He is first in the Senate.', 'go');
    } else {
      actions.shiftInfluence('optimates', 15, 'scipio_trials');
      const army = g.armyId && G.armies[g.armyId];
      delete G.generals[g.id];
      if (army) {
        const next = typeof createGeneral === 'function' ? createGeneral(army.homeRegionId || army.locationId) : null;
        if (next) { G.generals[next.id] = next; army.generalId = next.id; next.armyId = army.id; }
        else army.generalId = null;
      }
      _log(g.name + ' leaves Rome for Liternum, and does not come back.', 'wa');
    }
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
  }

  // ── The king at the gates ────────────────────────────────────────────────────
  const _scatteredRows = () => [
    { type: 'stat', params: { group: 'Senate', glyph: 'sella', name: 'Sittings', value: 'none', tone: 'bad' } },
    { type: 'stat', params: { group: 'Realm', glyph: 'aureus', name: 'Income', value: '−' + Math.round(-100 * ((POLITICS_CONSTANTS.interregnumIncomePct) || -0.05)) + '%', tone: 'bad' } },
  ];
  II.decisions.define('scipio_gates', { build: function (a) {
    const s = _S(), g = politics.scipioGeneral();
    if (s.stage !== 'rex' || !g || g.id !== a.genId) return null;
    const W = SC().warTurns || 5, K = SC().kingTurns || 10, cap = _roma(), roma = cap ? cap.name : 'Roma';
    return {
      eyebrow: 'The Scipios', title: 'The King at the Gates', latin: 'Rex ad Portas', type: 'bad', theme: 'council', art: _pic('scipio_gates'),
      body: g.name + ' has come with the army that crowned him, and asks the Senate to open the gates of ' + roma + ' and greet its king. The senators look to you: they will follow whoever holds the city.',
      choices: [
        { label: 'Open the gates', type: 'bad',
          effects: [{ type: 'stat', params: { group: 'Senate', glyph: 'sella', name: 'Sittings', value: 'stop', tone: 'bad' } },
            _inf$('populares', 10), _inf$('optimates', -20),
            { type: 'stat', params: { group: 'Realm', glyph: 'torch', name: 'Towns rise for the Republic', value: String(SC().loyalists || 2), tone: 'bad' } }]
            .concat(II.fx.timed(SC().kingship, K)),
          promise: { turns: W, goal: 'hold ' + roma, k1: roma + ' held', k2: roma + ' lost',
            done: [{ type: 'stat', params: { group: 'Senate', glyph: 'diadema', name: 'The kingship', value: 'holds', tone: 'good' } }], fail: _scatteredRows() },
          preview: '"Rome had kings once."',
          effect: function () {
            s.stage = 'kingship'; s.kingLeft = K; s.warLeft = W; s.stepTurn = _turn();
            G.politics.consuls = null;
            actions.shiftInfluence('populares', 10, 'scipio_gates'); actions.shiftInfluence('optimates', -20, 'scipio_gates');
            politics.rebelsRise({ n: SC().loyalists || 2, names: SC().loyalistNames,
              line: t => 'FOR THE REPUBLIC! ' + t.name + ' rises against the king.', why: 'For the Republic, against the king. Their hosts march on ' + roma + '.' });
            if (typeof markIncomeDirty === 'function') markIncomeDirty();
            _log('The gates open. ' + g.name + ' rides into ' + roma + ' as its king.', 'wa');
          } },
        { label: 'Stand with the Senate', type: 'good',
          effects: [{ type: 'general_loss', params: { name: g.name, value: 'turns on Rome' } },
            { type: 'stat', params: { group: 'Army', glyph: 'gladii', name: 'His legions', value: 'march on ' + roma, tone: 'bad' } },
            _inf$('optimates', 10), _inf$('pontifices', 10)],
          promise: { turns: W, goal: 'hold ' + roma, k1: roma + ' held', k2: roma + ' lost',
            done: [{ type: 'stat', params: { group: 'Senate', glyph: 'sella', name: 'The Republic', value: 'saved', tone: 'good' } }].concat(II.fx.timed(SC().saved, 'for good')),
            fail: _scatteredRows() },
          preview: '"The gates of Rome do not open for a king."',
          effect: function () {
            s.stage = 'kingwar'; s.warLeft = W; s.stepTurn = _turn();
            actions.shiftInfluence('optimates', 10, 'scipio_gates'); actions.shiftInfluence('pontifices', 10, 'scipio_gates');
            const army = g.armyId && G.armies[g.armyId];
            if (army) {
              army.faction = 'neutral'; army.owner = 'neutral'; army.caesarRebel = true; army.scipioKing = true;
              g.faction = 'neutral';
            } else {
              delete G.generals[g.id];
              politics.rebelsRise({ n: 1, names: [g.name], line: t => t.name + ' declares for the king.', why: 'For the king the army crowned.' });
              Object.values(G.armies || {}).forEach(x => { if (x && x.caesarRebel && x.faction === 'neutral') x.scipioKing = true; });
            }
            if (typeof markMarkersDirty === 'function') markMarkersDirty();
            _log('The Senate shuts the gates. ' + g.name + '’s legions turn on Rome.', 'ba');
          } },
      ],
    };
  }, lapse: () => '' });

  II.decisions.define('scipio_knives', { build: function (a) {
    const s = _S(), g = politics.scipioGeneral();
    if (s.stage !== 'kingship' || !g || g.id !== a.genId) return null;
    const cost = _knivesCost();
    return {
      eyebrow: 'The Scipios', title: 'The Senate’s Knives', latin: 'Pugiones', type: 'bad', theme: 'council', art: _pic('scipio_knives'),
      body: 'Romulus, they say, was torn apart by the senators he ruled. Now senators meet at night, and a dagger passes from hand to hand. The king can be guarded, at a price, or left to the Senate.',
      choices: [
        { label: 'Guard the king', type: 'good', cost: cost,
          effects: [{ type: 'gold_flat', params: { amount: -cost } }, _inf$('optimates', -10),
            { type: 'stat', params: { group: 'Senate', glyph: 'diadema', name: 'The Senate', value: 'becomes his court', tone: 'good' } }].concat(II.fx.timed(SC().kingdom, 'for good')),
          preview: '"A king who is guarded is a king who lasts."',
          effect: function () {
            if (!actions.pay(cost, 'scipio_knives')) return;
            actions.shiftInfluence('optimates', -10, 'scipio_knives');
            _kingdom(s, g);
          } },
        { label: 'Leave him to the Senate', type: 'bad',
          effects: [{ type: 'general_loss', params: { name: g.name, value: 'falls' } }, _inf$('optimates', 10), _inf$('populares', -10),
            { type: 'stat', params: { group: 'Senate', glyph: 'sella', name: 'Sittings', value: 'resume', tone: 'good' } }],
          preview: '"Sic semper tyrannis."',
          effect: function () {
            actions.shiftInfluence('optimates', 10, 'scipio_knives'); actions.shiftInfluence('populares', -10, 'scipio_knives');
            _dismiss(g);
            _republic(s, 'The senators strike in the Curia. The king is dead, and the Senate will sit again.');
          } },
      ],
    };
  }, lapse: () => '' });

  II.decisions.define('scipio_kingdom', { build: function () {
    const s = _S(), g = politics.scipioGeneral();
    if (s.stage !== 'kingdom') return null;
    return {
      eyebrow: 'The Scipios', title: 'The Kingdom of Rome', latin: 'Regnum', type: 'good', theme: 'council', art: _pic('scipio_kingdom'),
      body: 'The plot is broken and the plotters are gone. ' + (g ? g.name : 'The king') + ' rules Rome as its kings once did, and the great families will court his favour now.',
      effects: [{ type: 'stat', params: { group: 'Senate', glyph: 'diadema', name: 'The king’s favour', value: 'yours to grant', tone: 'good', where: 'Grant it from the Politics panel' } }].concat(II.fx.timed(SC().kingdom, 'for good')),
    };
  }, lapse: () => '' });

  II.decisions.define('scipio_saved', { build: function () {
    const s = _S();
    if (!s.saved) return null;
    return {
      eyebrow: 'The Scipios', title: 'The Republic Saved', latin: 'Res Publica Servata', type: 'good', theme: 'council', art: _pic('scipio_saved'),
      body: 'The legions that crowned a king are broken at the gates, and Rome stays a republic. The senators will tell their grandsons that they never wavered.',
      effects: II.fx.timed(SC().saved, 'for good'),
    };
  }, lapse: () => '' });

  // ── His brother, once ────────────────────────────────────────────────────────
  /** Scipio dead before his story is done: Lucius takes up the cause, on a card; the story waits at 'heir'. */
  function _brother(s) {
    const b = SC().brother;
    if (!b || s.brotherUsed || b === s.hero) return false;
    s.brotherUsed = true; s.stage = 'heir'; s.brother = b;
    _log(s.hero + ' is dead. His brother ' + b.split(' ')[0] + ' takes up the cause of the Scipios.', 'ev');
    II.decisions.open('scipio_brother', { name: b, hero: s.hero }, { slot: true });
    return true;
  }
  II.decisions.define('scipio_brother', { build: function (a) {
    const s = _S();
    if (s.stage !== 'heir' || s.brother !== a.name) return null;
    const cap = _capital(), hero = String(a.hero || 'Scipio'), first = a.name.split(' ')[0];
    return {
      eyebrow: 'The Scipios', title: first + ' Takes Up the Cause', latin: 'Frater', type: 'good', theme: 'council',
      body: hero + ' is dead, and the people who voted him his command have not forgotten his name. His brother ' + a.name + ' asks for it, and for the men who followed him.',
      choices: [
        { label: 'Give him his brother’s command', type: 'good',
          effects: [{ type: 'general_gain', params: { name: a.name, value: 'level 2' + (s.skills && s.skills.length ? ' · a skill of his brother’s' : ''), where: cap ? cap.name : '' } },
            politicsArcs.forceRow(SC().army)],
          preview: '"The Scipios do not leave a war half fought."',
          effect: function () {
            s.brother = null; s.feats = 0; s.hailAsked = false;   // his own victories, from now
            const g = _comes(a.name, cap);
            if (!g) { s.stage = 'gone'; return; }
            II.generals.inheritFrom(g, { name: hero, skills: s.skills || [], command: 'land' }, { kin: 'brother' });
          } },
      ],
    };
  }, lapse: () => '' });

  // ── The story tab ────────────────────────────────────────────────────────────
  /** politicsArcs.story()'s shape (politics-ui.js draws it): where the story stands and its next step's needs; the
   *  steps past it sealed. */
  politics.scipioPanel = function () {
    if (!G || !G.politics) return null;
    const s = _peek() || {}, g = politics.scipioGeneral(), by = SC().byTurn || 25, need = SC().hailWins || 3;
    const help = 'Publius Cornelius Scipio comes to you with your first town in Spain, or by turn ' + by + ' whatever road you take. After that, his victories will speak for him: ' + need + ' won, a town he storms counting two.';
    const base = { title: 'The Scipios', help, shape: 'path', rows: [], later: 2, levers: ['populares', 'optimates'] };
    if (s.stage === 'heir') return Object.assign(base, { body: (s.brother || 'His brother') + ' comes to take up the cause.', later: 3 });
    if (s.stage === 'gone' || (!s.stage && s.hero)) return Object.assign(base, { body: 'The Scipios are gone.', later: 0, levers: [] });
    if (!s.stage) {
      const asked = !!s.asked;
      return Object.assign(base, { body: asked ? 'Scipio waits for your word.' : 'No Scipio serves you yet.',
        next: { needs: [], checks: asked ? [] : [['Scipio · Spain, or turn ' + by, false]] } });
    }
    const nm = g ? g.name : 'Scipio', h = s.honour || {};
    const honour = h.morale ? [[h.title || (h.morale >= 8 ? 'Rex' : 'Imperator'), '+' + h.morale + ' morale · for life', false]] : [];
    const optNeed = { needs: [{ label: _lbl('optimates'), glyph: (politics.factionTable().optimates || {}).glyph, v: politics.influenceOf('optimates'), at: SC().trialAt || 60 }] };
    const roma = (_roma() || {}).name || 'Roma', held = _romaHeld();
    if (s.stage === 'rex') {
      const left = Math.max(0, (SC().kingWait || 6) - (_turn() - (s.hailTurn || 0)));
      return Object.assign(base, { help: 'The army crowned him. When he comes to Rome with it, or in ' + (SC().kingWait || 6) + ' turns, Rome must answer.',
        body: nm + ' wears the crown the army gave him.', gen: g && g.id, rows: honour, later: 2,
        next: { needs: [], checks: [['His army at ' + roma + ', or ' + left + ' turn' + (left === 1 ? '' : 's'), !!g && _atRome(g)]] }, levers: ['optimates', 'populares'] });
    }
    if (s.stage === 'kingship') {
      return Object.assign(base, { help: 'Hold ' + roma + ' while the Republic’s men march on it. The kingship’s turns end in the next step.',
        body: 'King ' + nm + ' rules ' + roma + '.', gen: g && g.id, mods: SC().kingship, later: 1, levers: ['optimates'],
        rows: [['The kingship', (s.kingLeft || 0) + ' turns left', false]].concat(s.warLeft > 0 ? [['The Republic’s men', s.warLeft + ' turns left', true], [roma, held ? 'held' : 'lost', !held]] : []) });
    }
    if (s.stage === 'kingwar') {
      return Object.assign(base, { help: 'Hold ' + roma + ' until his legions are broken or their turns run out.', body: (s.hero || 'The king') + '’s legions march on ' + roma + '.',
        rows: [['His legions', (s.warLeft || 0) + ' turns left', true], [roma, held ? 'held' : 'lost', !held]], later: 1, levers: [] });
    }
    if (s.stage === 'kingdom') {
      return Object.assign(base, { title: 'The Kingdom of Rome', help: 'Rome has a king again. The great families court his favour.', body: 'King ' + nm + ' rules, and the Senate is his court.',
        gen: g && g.id, rows: honour, mods: SC().kingdom, later: 0, levers: [] });
    }
    if (s.stage === 'saved') return Object.assign(base, { help: 'The Republic held against its king.', body: 'The Republic is saved. Rome has no king.', mods: SC().saved, later: 0, levers: [] });
    if (s.stage === 'republic') return Object.assign(base, { help: 'The kingship is over.', body: 'The king is dead. The Senate sits again.', mods: s.saved ? SC().saved : null, later: 0, levers: [] });
    if (s.stage === 'scattered') return Object.assign(base, { help: 'No sittings until ' + roma + ' is yours again.', body: roma + ' is lost. The Senate is scattered.', rows: [[roma, 'lost', true]], later: 0, levers: [] });
    if (s.stage === 'imperator') {
      const war = _atWarCarthage(), aw = SC().africaWins || 5;
      return Object.assign(base, { help: 'He refused the crown, and the army calls him imperator. ' + (war ? 'At war with Carthage, ' + aw + ' victories of his bring the next step.' : 'With the Optimates at ' + (SC().trialAt || 60) + ', the next step comes.'),
        body: nm + ' refused the crown. The army calls him imperator.', gen: g && g.id, rows: honour, later: war ? 2 : 1,
        next: war ? { needs: [{ label: 'His victories', glyph: 'laurus', v: Math.min(aw, s.feats || 0), at: aw, of: aw }] } : optNeed, levers: war ? ['populares', 'optimates'] : ['optimates'] });
    }
    if (s.stage === 'africa') {
      const left = Math.max(0, (s.africaUntil || 0) - _turn());
      return Object.assign(base, { help: 'Take a town in Carthage’s homeland before the turns run out.', body: nm + ' carries the war to Africa.', gen: g && g.id,
        rows: honour.concat([['Africa', left + ' turns left', left <= 3]]), next: { needs: [], checks: [['A town in Carthage’s homeland', !!_homelandTown()]] }, later: 1, levers: ['optimates'] });
    }
    if (s.stage === 'africanus' || s.stage === 'fabius' || s.stage === 'italy' || s.stage === 'defiant') {
      const said = { africanus: nm + ' is Africanus.', fabius: 'Africa was not taken. Fabius was right, say the Optimates.', italy: 'The war stays in Italy, as Fabius wanted.', defiant: nm + ' tore up the accounts. Cato will be back.' }[s.stage];
      return Object.assign(base, { help: 'The Optimates are watching. With them at ' + (SC().trialAt || 60) + ', the next step comes.', body: said, gen: g && g.id,
        rows: honour, mods: s.africanus ? SC().africanus : null, next: optNeed, later: 1, levers: ['optimates'] });
    }
    if (s.stage === 'princeps') {
      return Object.assign(base, { title: 'The Scipios', help: 'The Republic kept its hero.', body: nm + ' is first in the Senate: Princeps Senatus.', gen: g && g.id,
        rows: honour, mods: SC().princeps, later: 0, levers: [] });
    }
    if (s.stage === 'exile') {
      return Object.assign(base, { help: 'The Republic broke its hero, and is stronger for it.', body: (s.hero || 'Scipio') + ' is at Liternum. Ungrateful fatherland.',
        mods: SC().ingrata, later: 0, levers: [] });
    }
    return Object.assign(base, { body: (g ? g.name : 'Scipio') + ' serves you.', gen: g && g.id,
      next: { needs: [{ label: 'His victories', glyph: 'laurus', v: Math.min(need, s.feats || 0), at: need, of: need }] } });
  };

  /** Rome's story tab: Caesar's while an old save's crisis runs, else the Scipios'. */
  politics.senateStoryPanel = function () {
    if (_caesarRunning() && politics.caesarPanel) return politics.caesarPanel();
    return politics.scipioPanel();
  };
})();

;
// js/politics-promises.js
// ── POLITICS — promises, and what office gives a man ─────────────────────────
// docs/features/Implemented/politics-promises.md. When you put a group in power it asks one thing of you for its term (a favourite,
// every 5 turns it holds the favour): drawn from its stance's asks (data-politics-promises.js), never already done,
// counted from now, with a reward for keeping it and a cost for breaking it, both shown before you choose. Each group's
// promises come in a run of three (G.politics.ladder): each kept one moves it on, the next asks more and gives more,
// the third kept brings its great reward; a broken one starts the run again. A promise can be refused: no promise, the
// group's effects at half for the term (G.politics.refused).
// A promise is a charge (events-charges.js, a custom one): its chip on the alert rail, its line under Events › To do, its
// end at a turn's end, or at once when met in the turn. Its end is a Council card (decision 'promise_end'): the
// group's words, the benches' influence moving, what was asked and how it ended beside its reward or price.
// Office: each man seated when a term ends (a favourite's, every 5 turns he holds his seat) gains experience, more for a
// kept promise; after two terms for one group he is its own man, and lobbies for it at double (politics.protegeSupport).
// State, all additive: G.politics.promise (its record while it runs), ladder { fid: { n, last } }, drafts { turn, by },
// refused { fid, until }, terms { genId: { fid: n } }, own { genId: fid }, kept { fid: turn }.
// Mutations go through the actions.* funnels and the events' effects (II.events.apply). Loads after politics.js and
// events-charges.js.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const ASKS = () => (typeof POLITICS_PROMISE_ASKS !== 'undefined' ? POLITICS_PROMISE_ASKS : {});
  const REWARDS = () => (typeof POLITICS_PROMISE_REWARDS !== 'undefined' ? POLITICS_PROMISE_REWARDS : {});
  const COSTS = () => (typeof POLITICS_PROMISE_COSTS !== 'undefined' ? POLITICS_PROMISE_COSTS : {});
  const GROUPS = () => (typeof POLITICS_PROMISE_GROUPS !== 'undefined' ? POLITICS_PROMISE_GROUPS : {});
  const PC = () => POLITICS_CONSTANTS;
  const P = () => (typeof G !== 'undefined' && G && G.politics) || null;
  const _turn = () => (G && G.turn) || 1;
  const _mine = k => II.utils.isPlayerKey(k);
  const _tbl = () => politics.factionTable();
  const _label = fid => (_tbl()[fid] || {}).label || fid;
  const _pick = list => list[Math.floor(Math.random() * list.length)];
  const _cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const TERM = () => PC().consulshipLengthTurns || 5;
  const KEPT_GAIN = 10, BROKEN_LOSS = 15, RIVAL_GAIN = 5, TERM_XP = 2, KEPT_XP = 2, OWN_AFTER = 2;
  const _words = s => String(s).replace('{colony}', II.flavour.t('colony') || 'colony');

  // ── what can be asked now ──────────────────────────────────────────────────

  const _towns = () => (typeof playerRegions === 'function' ? playerRegions() : []).filter(r => r && !r.isSea);
  /** The levels of these buildings in your towns. */
  const _levels = kinds => _towns().reduce((s, r) => s + kinds.reduce((t, k) => t + (buildingLevel(r, k) || 0), 0), 0);
  /** How many more of them your towns have room for. */
  const _room = kinds => _towns().reduce((s, r) => s + kinds.reduce((t, k) => {
    const cat = BUILDING_CATALOG[k];
    if (!cat) return t;
    if (cat.prereq && cat.prereq.tier && (r.tier || 1) < cat.prereq.tier) return t;
    if (cat.prereq && cat.prereq.coastal && !(typeof regionIsCoastal === 'function' && regionIsCoastal(r))) return t;
    if (cat.prereq && cat.prereq.road && !r.road) return t;
    return t + Math.max(0, (cat.maxLevel || cat.tiers.length) - (buildingLevel(r, k) || 0));
  }, 0), 0);
  const _fleet = () => Object.values(G.armies || {}).some(a => a && (!a.faction || _mine(a.faction)) && typeof isNavalArmy === 'function' && isNavalArmy(a));
  const _met = () => Object.keys((G.diplomacy && G.diplomacy.factions) || {}).filter(f => { const x = G.diplomacy.factions[f]; return x && !x.fallen && !_mine(f); });
  /** Could a trade pact be signed with someone now: a power you have met, at peace, not trading with you. */
  const _tradeable = () => _met().some(f => { const x = G.diplomacy.factions[f]; return !x.trade && !(typeof diploAtWar === 'function' && diploAtWar(II.utils.playerKey(), f)); });
  function _can(a, n) {
    if (a.goal === 'build') return _room(a.kinds) >= n;
    if (a.goal === 'sea') return _fleet();
    if (a.goal === 'deeds' && a.deeds.indexOf('tradeSigned') >= 0) return _tradeable();
    if (a.goal === 'deeds') return _met().length > 0;
    return true;
  }
  /** One the draft may offer: what it needs is there, and every part of it would do something as things stand. */
  const _ok = r => (!r.needs || (r.needs === 'market' ? _towns().some(t => buildingLevel(t, 'market') > 0) : II.events.cities(r.needs).length > 0)) && !_parts(r.fx).some(x => !_lands(x));

  // ── the ladder: where each group stands in its run of three ────────────────

  function _ladder(fid) {
    const p = P();
    if (!p.ladder || typeof p.ladder !== 'object') p.ladder = {};
    if (!p.ladder[fid]) p.ladder[fid] = { n: 1, last: '' };
    return p.ladder[fid];
  }
  const step = fid => (P() && P().ladder && P().ladder[fid] ? P().ladder[fid].n : 1);

  /** A promise this group would make now: its ask (what, how many), its reward and its cost. Drawn once a turn and kept,
   *  so the sitting shows the same one however often it is drawn. Null when the council can make none. */
  function draft(fid) {
    const p = P(), f = _tbl()[fid], g = GROUPS()[fid];
    if (!p || !f || !g || !f.stance) return null;
    if (!p.drafts || p.drafts.turn !== _turn()) p.drafts = { turn: _turn(), by: {} };
    const n = _ladder(fid).n, st = f.stance, A = ASKS()[st] || {}, last = _ladder(fid).last, was = p.drafts.by[fid];
    if (was !== undefined && (!was || (was.n === n && was.ask.id !== last))) return was;   // drawn before its last one ended: anew
    // its own asks first, most of the time; then any of its stance's; never the same one twice in a row
    const ids = (g.own || g.asks || []).concat(Object.keys(A)).filter((x, i, L) => L.indexOf(x) === i && A[x] && x !== last);
    const can = ids.filter(x => _can(A[x], A[x].n[n - 1]));
    const own = can.filter(x => (g.asks || []).indexOf(x) >= 0);
    const askId = own.length && Math.random() < 0.7 ? _pick(own) : can.length ? _pick(can) : null;
    if (!askId) return (p.drafts.by[fid] = null);
    const a = A[askId], count = a.n[n - 1];
    const ask = { id: askId, glyph: a.glyph, goal: a.goal, count, kinds: a.kinds, deeds: a.deeds, under: a.under,
      words: a.goal === 'silver' || a.goal === 'calm' || a.goal === 'noLoss' ? a.one : count === 1 ? a.one : a.many.replace('{n}', count) };
    if (a.goal === 'silver') ask.amount = Math.round(a.turns[n - 1] * II.events.turnIncome() / 5) * 5;
    const pool = (defs, lean) => { const K = Object.keys(defs), can = K.filter(k => _ok(defs[k])), L = can.length ? can : K; const mine = L.filter(k => (lean || []).indexOf(k) >= 0);
      return mine.length && Math.random() < 0.7 ? _pick(mine) : _pick(L); };
    const R = REWARDS()[st] || {}, C = COSTS()[st] || {};
    let reward;
    if (n === 3 && g.great) reward = { great: true, title: g.great.title, words: _words(g.great.words), glyph: g.great.glyph, fx: g.great.fx };
    else { const k = pool(R, g.rewards), r = R[k]; reward = { id: k, words: _words(r.words), glyph: r.glyph, fx: n === 2 && r.more ? r.more : r.fx }; }
    const ck = pool(C, g.costs), c = C[ck];
    const out = { fid, n, ask, reward, cost: { id: ck, words: c.words, glyph: c.glyph, fx: c.fx }, inc: II.events.turnIncome() };
    return (p.drafts.by[fid] = out);
  }

  // ── making and ending it ───────────────────────────────────────────────────

  const _defOf = goal => goal === 'battles' ? 'promise_battles' : goal === 'towns' ? 'promise_towns' : goal === 'calm' ? 'promise_calm' : goal === 'noLoss' ? 'promise_noloss' : 'promise';
  /** Whether a council can make one now: a council of its own (not held by a story's regime), the group in office. */
  const _canMake = () => politics.hasCouncil() && P() && P().mode === 'republic' && !politics.suspendedBy();

  /** The group just put in power (nominateConsuls, grantFavour, putCourse carried; a favourite every 5 turns): its
   *  promise begins, or is refused (`refuse`): then none, and its effects at half for the term. */
  function begin(fid, refuse, turns) {
    const p = P();
    if (!p || !_canMake()) return false;
    cancel();
    const t = turns || TERM();
    if (refuse) { p.refused = { fid, until: _turn() + t }; politics.markDirty && politics.markDirty(); return false; }
    p.refused = null;
    const d = draft(fid);
    if (!d) return false;
    const a = d.ask, params = { fid, step: d.n, ask: a, reward: d.reward, cost: d.cost, inc: d.inc, start: _turn(), count: a.count, got: 0, n_: 0 };
    if (a.goal === 'build') params.from = _levels(a.kinds);
    if (a.goal === 'roads') params.from = G.roadsBuilt || 0;
    if (a.goal === 'silver') params.amount = Math.floor(G.gold || 0) + a.amount;
    if (a.goal === 'calm') { params.threshold = a.under; }
    if (a.goal === 'noLoss') { params.state = 'noLoss'; }
    if (a.goal === 'battles') { params.of = 'any'; params.n = null; }
    _ladder(fid).last = a.id;
    p.promise = { fid, def: _defOf(a.goal), start: _turn() };
    if (p.drafts && p.drafts.by) delete p.drafts.by[fid];
    return II.charges.start(_defOf(a.goal), null, Object.assign({ turns: t }, params), _label(fid) + ' · ' + d.ask.words);
  }
  const _charge = () => (Array.isArray(G.charges) ? G.charges : []).find(c => c && /^promise/.test(c.id)) || null;
  /** The promise running now, as the screen reads it: { fid, n, ask, reward, cost, got, left }. */
  function current() {
    const c = _charge();
    if (!c) return null;
    const p = c.goal.params;
    return { fid: p.fid, n: p.step, ask: p.ask, reward: p.reward, cost: p.cost, got: _progress(p, c), count: p.count, left: Math.max(0, c.until - _turn()) };
  }
  /** Ended with no word (the favour moved, the council suspended): it goes, nothing paid either way. */
  function cancel() {
    const L = Array.isArray(G.charges) ? G.charges : [];
    for (let i = L.length - 1; i >= 0; i--) if (L[i] && /^promise/.test(L[i].id)) L.splice(i, 1);
    if (P()) P().promise = null;
    if (II.alerts) II.alerts.refresh();
  }

  function _progress(p, c) {
    switch (p.ask.goal) {
      case 'battles': case 'towns': return c.got || 0;
      case 'calm': case 'noLoss': return c.streak || 0;
      case 'build': return Math.max(0, _levels(p.ask.kinds) - p.from);
      case 'roads': return Math.max(0, (G.roadsBuilt || 0) - p.from);
      case 'silver': return Math.floor(G.gold || 0) >= p.amount ? 1 : 0;
      default: return p.n_ || 0;
    }
  }
  /** Met: and how far it got, kept for its card (its charge is gone by then). */
  function _metOf(p, c) { p.got = _progress(p, c); return p.got >= (p.ask.goal === 'silver' ? 1 : p.count); }

  /** Its end: kept or broken. What it gives or costs, the group's standing, the run's next step, and its card. */
  function _end(p, ok) {
    const pol = P();
    if (!pol) return;
    pol.promise = null;
    const fid = p.fid, rival = politics.rivalOf(fid), lad = _ladder(fid), before = {};
    politics.factionKeys().forEach(k => { before[k] = politics.influenceOf(k); });
    const pay = ok ? p.reward : p.cost;
    const did = _apply(pay.fx, p, fid, ok);
    if (ok) {
      actions.shiftInfluence(fid, KEPT_GAIN, 'promise_kept');
      lad.n = lad.n >= 3 ? 1 : lad.n + 1;
      if (!pol.kept) pol.kept = {};
      pol.kept[fid] = _turn();
    } else {
      actions.shiftInfluence(fid, -BROKEN_LOSS, 'promise_broken');
      if (rival) actions.shiftInfluence(rival, RIVAL_GAIN, 'promise_broken');
      lad.n = 1;
    }
    const levels = {};
    politics.factionKeys().forEach(k => { const d = Math.round(politics.influenceOf(k)) - Math.round(before[k]); if (d) levels[k] = d; });
    if (typeof log === 'function') log('The promise to the ' + _label(fid) + (ok ? ' is kept: ' : ' is broken: ') + pay.words + (did.where ? ' (' + did.where + ')' : '') + (did.instead ? '; ' + did.instead + ' instead' : '') + '.', ok ? 'go' : 'wa');
    II.decisions.open('promise_end', { fid, ok, n: p.step, next: lad.n, ask: p.ask, count: p.count, got: ok ? p.count : p.got || 0,
      pay: { words: pay.words, glyph: pay.glyph, title: pay.title || '', where: did.where, instead: did.instead }, levels, turn: _turn() }, { key: fid + ':' + _turn() });
  }

  // ── what it gives or costs ─────────────────────────────────────────────────
  // A reward or a cost is the events' own effects (II.events.apply) and this file's two. An event picks its towns as its
  // card opens; a promise has no card then, so each part finds its town here, as it lands: the kind of town it names
  // (`at`) if it does something there, else the next richest where it does. A part no town can take is paid another way.

  const IN_TOWN = { troops: 1, income: 1, building: 1, resist: 1, colony: 1, hire: 1, general: 1 };
  const NO_ROOM = { gold: 0.25, unrest: 4 };   // a reward's part no town can take: a share of a turn's income; a cost's: unrest
  /** Its effects one by one: { k, v }. An effect for two towns (`largest2`) is two; a new general carries his place and name. */
  function _parts(fx) {
    const out = [];
    Object.keys(fx || {}).forEach(k => {
      if (k === 'at' || k === 'name') return;
      if (k === 'general') { out.push({ k, v: { at: fx.at || 'capital' }, as: fx.general, name: fx.name }); return; }
      [].concat(fx[k]).forEach(v => { for (let i = v && v.at === 'largest2' ? 2 : 1; i > 0; i--) out.push({ k, v }); });
    });
    return out;
  }
  const _args = (inc, r) => ({ inc, t: { here: r && r.id } });
  /** The part as an event's effect in its town. */
  const _fxOf = x => (x.k === 'general' ? Object.assign({ general: x.as, at: 'here' }, x.name ? { name: x.name } : null) : { [x.k]: IN_TOWN[x.k] ? Object.assign({}, x.v, { at: 'here' }) : x.v });
  /** The towns where it does something now, the best first. */
  function _sites(x) {
    const v = x.v, at = v.at || 'capital', seat = II.events.cities('capital')[0], named = II.events.cities(at);
    if (at === 'frontier') named.sort(() => Math.random() - 0.5);
    const rich = _towns().sort((a, b) => (b.income || 0) - (a.income || 0));
    const all = named.concat(rich.filter(r => named.indexOf(r) < 0));
    if (x.k === 'building') return all.filter(r => (v.n > 0 ? canBuildHere(r, v.id).ok : buildingLevel(r, v.id) > 0 && !II.province.buildingRepairing(r, v.id)));
    if (x.k === 'resist') return v.n < 0 ? all.filter(r => (r.resistance || 0) > 0).sort((a, b) => b.resistance - a.resistance) : all.filter(r => r !== seat && (r.resistance || 0) < 100);
    if (x.k === 'colony') return named.filter(r => !r._romzColoniaBonus);
    if (x.k === 'hire') return all.filter(r => II.events.rows(_fxOf(x), null, _args(0, r)).length > 0);
    return all;
  }
  /** Would this part do anything now? */
  function _lands(x) {
    if (IN_TOWN[x.k]) return _sites(x).length > 0;
    if (x.k === 'loyalty' || x.k === 'desert') return II.events.rows({ [x.k]: x.v }, null, {}).length > 0;
    if (x.k === 'unrest' || x.k === 'we') return x.v > 0 || (x.k === 'unrest' ? G.unrest : G.warExhaustion) > 0;
    if (x.k === 'gold' && x.v.per === 'road') return (G.roadsBuilt || 0) > 0;
    if (x.k === 'skill') return playerGenerals().some(g => !isAdmiral(g));
    if (x.k === 'resign') return (politics.officeHolders ? politics.officeHolders() : []).length > 0;
    return true;
  }

  /** Give the reward, or take the cost. Returns { where: the towns it reached, instead: what came for a part none could take }. */
  function _apply(fx, p, fid, ok) {
    const c = politics.officeHolders ? politics.officeHolders() : [], inc = p.inc || II.events.turnIncome(), used = [], where = [];
    let missed = 0;
    _parts(fx).forEach(x => {
      const k = x.k, v = x.v;
      if (!_lands(x)) { missed += k === 'hire' ? 3 : 1; return; }   // (a band no army has room for is worth more)
      if (k === 'skill') {
        const man = v === 'best' || !c[0] ? playerGenerals().filter(g => !isAdmiral(g)).sort((x1, y1) => (y1.wins || 0) - (x1.wins || 0))[0] : c[0];
        if (man && II.generals && II.generals.grantPick) II.generals.grantPick(man);
        return;
      }
      if (k === 'resign') {
        const man = c[c.length - 1];
        if (man && II.politicsArcs) II.politicsArcs.removeCommander(man, man.name + ' resigns, and leaves your service.');
        return;
      }
      if (k === 'loss') { const n = Math.round(v * inc); if (n > 0 && (G.gold || 0) > 0) actions.spendGold(Math.min(G.gold, n), 'promise_broken'); return; }
      if (!IN_TOWN[k]) { II.events.apply({ [k]: v }, { id: 'promise_' + fid }, { inc: p.inc }); return; }
      const can = _sites(x), r = can.find(q => used.indexOf(k + (v.id || '') + q.id) < 0) || can[0];   // its second town another, when there is one
      used.push(k + (v.id || '') + r.id);
      if (k === 'building' && v.n > 0) { for (let i = 0; i < v.n; i++) actions.giveBuilding(r.id, v.id); }
      else II.events.apply(_fxOf(x), { id: 'promise_' + fid }, _args(p.inc, r));
      if (where.indexOf(r.name) < 0) where.push(r.name);
    });
    let instead = '';
    if (missed && ok) { const n = Math.max(5, Math.round(NO_ROOM.gold * missed * inc / 5) * 5); actions.gainGold(n, 'promise_kept'); instead = '+' + n + ' Au'; }
    else if (missed) { actions.addUnrest(NO_ROOM.unrest * missed, 'promise_broken'); instead = 'unrest +' + NO_ROOM.unrest * missed; }
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
    return { where: where.join(', '), instead };
  }

  // ── what the game tells it ─────────────────────────────────────────────────

  /** A battle of yours (war-record.js): one won against a great power, or at sea. */
  function noteBattle(rec) {
    const c = _charge();
    if (!c || !rec) return;
    const pa = _mine(rec.att), won = pa ? rec.win === 'att' : _mine(rec.def) && rec.win === 'def';
    if (!won) return;
    const foe = pa ? rec.def : rec.att, at = R(rec.at), p = c.goal.params;
    if (p.ask.goal === 'great' && II.utils.aiGreatPowerKeys().indexOf(foe) >= 0) p.n_ = (p.n_ || 0) + 1;
    if (p.ask.goal === 'sea' && at && at.isSea) p.n_ = (p.n_ || 0) + 1;
    if (II.alerts) II.alerts.refresh();
  }
  /** Units raised (armies.js), deeds abroad (politics-deeds.js). */
  function note(what, v) {
    const c = _charge();
    if (!c) return;
    const p = c.goal.params;
    if (what === 'unit' && p.ask.goal === 'units') p.n_ = (p.n_ || 0) + (Number(v) || 1);
    if (what === 'deed' && p.ask.goal === 'deeds' && [].concat(v).some(k => (p.ask.deeds || []).indexOf(k) >= 0)) p.n_ = (p.n_ || 0) + 1;
    if (II.charges && II.charges.endMet) setTimeout(II.charges.endMet, 0);
  }

  // ── its charge: five records, one custom (events-charges.js) ───────────────

  const CUSTOM = {
    params: a => { const o = Object.assign({}, a); delete o.turns; return o; },
    turns: a => a.turns || TERM(),
    words: p => p.ask.words,
    met: (p, c) => _metOf(p, c),
    moot: () => '',
    end: (p, ok) => _end(p, ok),
    go: () => { if (window.politicsUi) politicsUi.openPoliticsModal(); },
    rows: (p, ok) => [{ type: 'stat', params: { group: _label(p.fid), glyph: ok ? p.reward.glyph : p.cost.glyph, name: ok ? p.reward.words : p.cost.words, value: '', tone: ok ? 'good' : 'bad' } }],
  };
  [['promise', 'promise'], ['promise_battles', 'battles_won_vs'], ['promise_towns', 'towns_taken'], ['promise_calm', 'unrest_below_for_turns'], ['promise_noloss', 'state_for_turns']]
    .forEach(([id, type]) => II.charges.defs.push({ id, title: 'A promise', goal: { type, of: 'any' }, custom: CUSTOM }));

  // ── its card ───────────────────────────────────────────────────────────────

  // a stand-in picture each, kept and broken, from the council's own events, for a people whose banners are not painted yet
  const ART = { rome: ['_cev_rome_grant', '_cev_rome_account'], carthage: ['_cev_carthage_gades', '_cev_carthage_hanno'], gaul: ['_cev_gaul_wine', '_cev_gaul_feud'],
    egypt: ['_cev_egypt_karnak', '_cev_egypt_flood'], macedon: ['_cev_macedon_table', '_cev_macedon_levy'], parthia: ['_cev_parthia_silk', '_cev_parthia_dahae'], pontic: ['_cev_pontic_ma', '_cev_pontic_home'] };
  II.decisions.define('promise_end', { prio: 4, build: a => {
    const g = GROUPS()[a.fid], f = _tbl()[a.fid];
    if (!g || !f) return null;
    // its people's own banner (scripts/event-art-painted/scenes/promise_*), else a council event's picture standing in
    const pk = II.utils.playerKey(), words = a.ok ? g.kept : g.broken, own = a.ok ? 'promise_kept' : 'promise_broken';
    const art = II.events.art && II.events.art(own + '-' + pk) ? own : (ART[pk] || [])[a.ok ? 0 : 1];
    const row = (glyph, name, value, tone) => ({ type: 'stat', params: { glyph, name, value: value || '', tone: tone || '' } });
    const great = a.ok && a.n === 3 && g.great;
    return {
      kind: 'council', theme: 'council', type: a.ok ? 'good' : 'bad', eyebrow: f.label,
      title: great ? g.great.title : words[0], body: words[1],
      latin: (great ? g.great.title : words[0]).toLowerCase() === g.title.toLowerCase() ? '' : g.title,   // its name, unless the title says it already
      art: art ? art + '-' + pk : null,
      levelsDone: a.levels,
      tollClass: 'pr-toll ' + (a.ok ? 'is-kept' : 'is-broken'),
      toll: [
        { when: 'Promise ' + a.n + ' of 3', title: a.ok ? 'Kept' : 'Broken',
          rows: [row(a.ask.glyph, _cap(a.ask.words), a.ask.goal === 'silver' ? '' : Math.min(a.got, a.count) + ' of ' + a.count),
            row('hora', a.ok ? 'Done on turn ' + a.turn : 'The time ran out')] },
        { when: '', title: a.ok ? 'Reward' : 'Price',
          // (beside its words, the towns it reached, and what came for a part none could take)
          rows: [row(a.pay.glyph, a.pay.words, [a.pay.where, a.pay.instead].filter(Boolean).join(' · '), a.ok ? 'good' : 'bad'), row(f.glyph || politics.glyph(), 'Their next promise', a.next + ' of 3')] },
      ],
      okLabel: 'Understood',
    };
  } });

  // ── office ─────────────────────────────────────────────────────────────────

  /** A term served (a term's end; a favourite's every 5 turns): each man seated gains experience, more for a kept promise,
   *  and counts the term; two for one group make him its own man. */
  function termServed(fid, men) {
    const pol = P();
    if (!pol || !fid) return;
    if (!pol.terms) pol.terms = {};
    if (!pol.own) pol.own = {};
    const kept = pol.kept && pol.kept[fid] && _turn() - pol.kept[fid] <= TERM();
    men.filter(Boolean).forEach(g => {
      if (actions.giveGeneralXp) actions.giveGeneralXp(g, TERM_XP + (kept ? KEPT_XP : 0));
      const t = pol.terms[g.id] || (pol.terms[g.id] = {});
      t[fid] = (t[fid] || 0) + 1;
      if (!pol.own[g.id] && t[fid] >= OWN_AFTER) {
        pol.own[g.id] = fid;
        if (typeof log === 'function') log(g.name + ' has served the ' + _label(fid) + ' twice, and is their own man.', 'ev');
      }
    });
    if (pol.kept) delete pol.kept[fid];
  }
  /** His terms in office, for his page: [{ fid, label, n }], and the group he is the man of, or ''. */
  function termsOf(genId) {
    const pol = P(), t = (pol && pol.terms && pol.terms[genId]) || {};
    return { terms: Object.keys(t).map(fid => ({ fid, label: _label(fid), n: t[fid] })), own: (pol && pol.own && pol.own[genId]) || '' };
  }
  const isOwnMan = (genId, fid) => !!(P() && P().own && P().own[genId] === fid);

  /** The end of a turn (politics.tickCooldowns' caller): a favourite's term served and a new promise, every 5 turns. */
  function tick() {
    const pol = P();
    if (!pol || !politics.hasCouncil()) return;
    if (pol.refused && pol.refused.until <= _turn()) pol.refused = null;
    if (pol.drafts && pol.drafts.turn !== _turn()) pol.drafts = null;
    const c = pol.consuls, run = _charge();
    // its group out of office (a story took the office, the favour went): it goes, nothing paid
    if (run && (!c || c.arc || c.factionId !== run.goal.params.fid)) cancel();
    if (politics.style() !== 'favour' || !c || !c.factionId || c.arc) return;
    const held = _turn() - (c.since || 0);
    if (held > 0 && held % TERM() === 0) {
      termServed(c.factionId, [G.generals[c.military], G.generals[c.civil]]);
      if (!_charge() && !(pol.refused && pol.refused.fid === c.factionId)) begin(c.factionId, false, TERM() + 1);
    }
  }
  /** One met in the turn (a building raised, the silver in, a road) ends now, not at the turn's end: asked on every
   *  refresh (politics-ui.js syncTopbar); events-charges.js endMet holds it while a battle or a city's choice is up. */
  let _nudged = false;
  function nudge() {
    const c = _charge();
    if (!c || _nudged || !_metOf(c.goal.params, c)) return;
    _nudged = true;
    setTimeout(() => { _nudged = false; if (II.charges && II.charges.endMet) II.charges.endMet(); }, 0);
  }
  /** A refused promise halves the group's effects for the term (politics.officeStrength). */
  function strength(fid) {
    const r = P() && P().refused;
    return r && r.fid === fid && r.until > _turn() ? 0.5 : 1;
  }

  politics.promise = { draft, begin, current, cancel, step, noteBattle, note, nudge, termServed, termsOf, isOwnMan, tick, strength };
})();

;
