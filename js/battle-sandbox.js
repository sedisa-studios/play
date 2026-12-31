// ── 13. BATTLE SANDBOX ─────────────────────────────────────────────────────
// Standalone test harness for ad-hoc battles. Loaded only by battle-sandbox.html,
// before battle-sandbox-ui.js.
// Runs entirely in its own page — never touches the campaign save.
//
// Sections:
//   §1  Stub G + missing-function stubs
//   §2  Default config + localStorage persistence
//   §3–4  The config screen lives in battle-sandbox-ui.js; the siege-state
//         battle context stays here, beside the battle start
//   §5  Pseudo-region / fake army / fake general builders
//   §6  Start battle handler
//   §7  Result card + battle-end intercept
//   §8  Auto-resolve batch; realtime batches and the comparison (§8a)
//   §9  Preset save / load / delete
//   §10 Shared surface (II.battleSandbox) for battle-sandbox-ui.js

(function () {
  if (!window._sandboxMode) return;
  const SBX = {};
  function _figScale() {
    return (typeof UNIT_FIGURE_SCALE !== 'undefined' && Number(UNIT_FIGURE_SCALE) > 0)
      ? Number(UNIT_FIGURE_SCALE)
      : 10;
  }

  // ── §1  Stub G + no-op stubs for campaign-only callbacks ───────────────
  //
  // state.js already declared a 'let G = {...}' with full campaign defaults
  // (regions cloned from NODES, etc.). We blow it away with a minimal shape
  // that's just enough for battle.js to read what it needs.
  G = {
    turn: 1,
    phase: 'campaign',
    gold: 99999,
    playerCampaignFaction: 'rome',
    regions: [],
    towns: {},
    townData: {},
    armies: {},
    generals: {},
    sieges: {},
    aiRel: { carthage:0, gaul:0, egypt:0, macedon:0, epirus:0, parthia:0, pontic:0, bithynia:0, attalid:0, galatia:0, cappadocia:0, seleucid:0, armenia:0 },
    aiPacts: {},
    pendingDipEvents: [],
    aiGold: { carthage:0, gaul:0, egypt:0, macedon:0, epirus:0, parthia:0, pontic:0, bithynia:0, attalid:0, galatia:0, cappadocia:0, seleucid:0, armenia:0 },
    troopProgress: {},
    unrest: 0,
    warExhaustion: 0,
    roadsBuilt: 0,
    capitalLost: false,
    townLastPublicWorks: {},
    missions: { version:1, byFaction:{}, buffs:{}, rewardHistory:[] },
    spied: new Set(),
    townActions: {},
    intel: {},
    buildings: {},
    selected: null,
    selectedArmy: null,
    stats: { battlesWon:0, battlesLost:0, regionsConquered:0, turnCount:1 },
    eventLog: [],
  };

  // Lightweight no-op stubs for callbacks defined in files we don't load.
  // battle.js calls these unconditionally on certain paths; cheaper to stub
  // than to dirty battle.js with typeof guards.
  if (typeof window.refresh             !== 'function') window.refresh             = function () {};
  if (typeof window.updateTopbar        !== 'function') window.updateTopbar        = function () {};
  if (typeof window.updateFactionList   !== 'function') window.updateFactionList   = function () {};
  if (typeof window.checkWinCondition   !== 'function') window.checkWinCondition   = function () {};
  if (typeof window.setTownOwner        !== 'function') window.setTownOwner        = function () {};
  if (typeof window.log                 !== 'function') window.log                 = function (m) { console.log('[sbx]', m); };
  if (typeof window.actions             !== 'object')   window.actions             = {};
  if (typeof window.actions.captureRegion !== 'function') window.actions.captureRegion = function () {};
  if (typeof window.actions.addUnrest     !== 'function') window.actions.addUnrest     = function () {};
  // The campaign's post-battle flow stays out: a battle decided shows its result card with the sandbox's own buttons
  // (_over), nothing for a batch's.
  window.showBattleResultCard = function (card) { if (!SBX.batch) _over(card); };
  window.returnToCampaign     = function () {};
  window.hideBattleResultCard = function () {};

  // ── §2  Config — defaults + localStorage ───────────────────────────────
  const STORAGE_CFG     = 'imperium_sandbox_cfg';
  const STORAGE_PRESETS = 'imperium_sandbox_presets';

  function _defaultSideCfg(faction) {
    return {
      faction: faction,
      composition: {
        heavy: { t1:6, t2:0, t3:0 },
        light: { t1:4, t2:0, t3:0 },
        cav:   { t1:2, t2:0, t3:0 },
        arc:   { t1:2, t2:0, t3:0 },
      },
      general: { level:0, skillId:'' },     // level 0 = no general
      hired:   {},   // 'band:class' → { t1, t2, t3 }: a band's line as a unit of its own (custom-battle-v2.md §7)
    };
  }
  function _defaultFleetCfg(faction) {
    return { faction: faction, assault: { t1: 3, t2: 4, t3: 2 }, missile: { t1: 1, t2: 1, t3: 1 }, marines: 0 };   // ships by type and size (t1 bireme … t3 quinquereme)
  }

  const _touch = !!(document.body && document.body.classList.contains('is-touch-build'));
  const DEFAULT_CFG = {
    attacker: _defaultSideCfg('rome'),
    defender: _defaultSideCfg('gaul'),
    terrain:  'plain',
    cover:    'auto',  // the ground's look (campaign-terrain.md §6): auto = the terrain's own
    weather:  'clear', // battle-weather.md: the land battle's weather, and the sea battle's (navWeather)
    navWeather: 'clear',
    navWind:  'random',  // the sea battle's wind (naval-v2.md §20), as you have it: random — as it falls; calm, with, against, across
    navView:  _touch ? '2d' : '3d',   // the sea battle's view (naval-v3.md): the same battle in either
    season:   'Summer',
    timeOfDay: 'random',
    fieldLook: 'new',  // an Advanced battle's plain: new (its obstacles, meadow and fuller land) or before (without them)
    land:     'auto',  // the land a grass field lies in (battle-rts-land.js): auto (whose land it is), or one of them
    country:  'auto',  // whose country lies round an Advanced battle's field: auto (the defender's people), off, or a town style
    omen:     'none',
    navOmen:  'none',
    navTimeOfDay: 'random',
    seed:     '',
    kind:     'field', // field | siege | sea: the battle the screen sets up
    youAre:   'attacker', // attacker | defender: whom you command
    character: '',        // an Advanced battle's enemy general: '' (his people's), steady | bold | cautious | cunning (docs/features/battle-ai-brain.md §20)
    difficulty: 'normal', // the AI side as a campaign at this level has it (difficulty.js)
    fort:     2,       // a siege's walls, 1–3
    siege:    'intact',   // intact | besieging (battered) | crumbling | breached
    // a storm's (siege-v2.md §12–13): the land round the town (SIEGE_LANDS kind; water none | coast |
    // river), and the works the siege built (SIEGE_WORKS: the gate's, each wall's, the battery)
    siegeLand: { kind: 'plain', water: 'none' },
    works:    { gate: 'ram', left: 'tower', right: 'ladders', catapults: 2, ballistae: 1 },
    // Which battle a field battle is: 'simple' (engine v2) or 'advanced' (Battle V3), the campaign's two modes
    // (battle-mode.js) and, as there, Advanced to start with on PC, in 3D with its 30 men a unit; the phone's
    // own start is the lighter one. Then an Advanced battle's Lab settings.
    battleMode: _touch ? 'simple' : 'advanced',
    rtsMen: _touch ? 10 : 30, rtsView: _touch ? '2d' : '3d',
    // (the men's art: today's or unit sprites v2's, docs/features/unit-sprites-v2.md)
    unitArt: 'new', ways: 'mixed',
    nav: { atk: _defaultFleetCfg('rome'), def: _defaultFleetCfg('carthage'), terrain: 'deep' },
  };

  // Defaults under a saved config, one level into the nested groups, so fields
  // added since it was saved still have values. A config from the tabbed screen
  // takes its kind from its tab and its walls.
  function _withDefaults(saved) {
    const d = JSON.parse(JSON.stringify(DEFAULT_CFG));
    const cfg = Object.assign({}, d, saved || {});
    cfg.nav = Object.assign({}, d.nav, cfg.nav);
    cfg.nav.atk = Object.assign({}, d.nav.atk, cfg.nav.atk);
    cfg.nav.def = Object.assign({}, d.nav.def, cfg.nav.def);
    // A fleet from when it was all of one size: so many of a type, at its size.
    ['atk', 'def'].forEach(k => {
      const f = cfg.nav[k], t = 't' + Math.max(1, Math.min(3, Number(f.tier) || 1));
      ['assault', 'missile'].forEach(type => { f[type] = typeof f[type] === 'number' ? { [t]: f[type] } : Object.assign({}, f[type]); });
      delete f.tier;
    });
    if (saved && !saved.kind) {
      cfg.kind = saved.tab === 'naval' ? 'sea' : (saved.fort > 0 && saved.siege && saved.siege !== 'off') ? 'siege' : 'field';
    }
    delete cfg.tab;
    // A setup from before the modes had their names: its engine, men and view were that time's defaults.
    if (saved && !saved.battleMode) { cfg.rtsMen = d.rtsMen; cfg.rtsView = d.rtsView; }
    ['engine', 'rtsCap', 'rtsDepth', 'rtsRoad', 'rtsHorse', 'lightFront'].forEach(k => { delete cfg[k]; });
    // A setup that hired whole bands: their lines' units at tier I, the army it was.
    ['attacker', 'defender'].forEach(sk => {
      const side = cfg[sk], old = side.mercs || [];
      delete side.mercs;
      side.hired = side.hired || {};
      old.forEach(id => ((mercBand(id) || {}).units || []).forEach(l => {
        if (l.n > 0) { const c = side.hired[id + ':' + l.cls] = side.hired[id + ':' + l.cls] || {}; c.t1 = (c.t1 || 0) + l.n; }
      }));
    });
    if (!(cfg.fort > 0)) cfg.fort = d.fort;
    if (!cfg.siege || cfg.siege === 'off') cfg.siege = d.siege;
    return cfg;
  }
  function loadCfg() {
    try { return _withDefaults(JSON.parse(localStorage.getItem(STORAGE_CFG) || 'null')); }
    catch (e) { return _withDefaults(null); }
  }
  function saveCfg() { try { localStorage.setItem(STORAGE_CFG, JSON.stringify(SBX.cfg)); } catch (e) {} }
  function loadPresets() {
    try { return JSON.parse(localStorage.getItem(STORAGE_PRESETS) || '[]'); }
    catch (e) { return []; }
  }
  function savePresets(arr) { try { localStorage.setItem(STORAGE_PRESETS, JSON.stringify(arr)); } catch (e) {} }

  SBX.cfg = loadCfg();
  // (a 3D battle's programs compiling from the moment the page is up, as the game's are from its launch: battle-mode.js
  // warmAtLaunch — the first battle had stood still ~20 s on them)
  const _warm3d = () => { if (SBX.cfg.battleMode === 'advanced' && SBX.cfg.rtsView === '3d' && II.rts && II.rts.view3d) II.rts.view3d.warm(); };
  const _warmSea = () => { if (SBX.cfg.navView === '3d' && II.seaBattle && II.seaBattle.warm) II.seaBattle.warm(); };
  // (what the setup shows first, the other once the page has settled)
  const _warmBoth = () => { if (II.firstBattle) { _warm3d(); return; }   // (no sea battle there, and its programs held the field's up)
    const sea = SBX.cfg.kind === 'sea'; (sea ? _warmSea : _warm3d)(); setTimeout(sea ? _warm3d : _warmSea, 5000); };
  if (document.readyState === 'complete') setTimeout(_warmBoth, 0); else window.addEventListener('load', () => setTimeout(_warmBoth, 50));

  // The four troop classes, in the order the composition grid and tiers use.
  const CLASS_ROW = [
    { key: 'heavy', label: 'Heavy Inf' },
    { key: 'light', label: 'Light Inf' },
    { key: 'cav',   label: 'Cavalry' },
    { key: 'arc',   label: 'Archers' },
  ];

  // The works as the storm's scene reads them: this screen counts the barricades, the scene wants the
  // ways they bar.
  function _stormWorks() {
    const W = SBX.cfg.works || {};
    return Object.assign({}, W, { barricades: ['gate', 'left', 'right'].slice(0, W.barricades | 0) });
  }
  // Whom you command.
  function _you() { return SBX.cfg.youAre === 'defender' ? 'defender' : 'attacker'; }

  // The defender's walls: a siege's, none in a field battle.
  function _fort() {
    return SBX.cfg.kind === 'siege' ? (parseInt(SBX.cfg.fort, 10) || 0) : 0;
  }

  // The siege's state → a battle context battle.js reads via
  // window._sandboxBattleContext: the storm of Siege v2.0. A field battle has none.
  function _buildSandboxSiegeContext() {
    const base = _fort();
    const state = SBX.cfg.siege || 'intact';
    if (base <= 0) return null;
    let effectiveFort = base, breachProgress = 0, breached = false, defenderMoralePenalty = 0, active = false;
    if (state === 'besieging') {
      effectiveFort = Math.max(0, base - 1); breachProgress = 35; active = true; defenderMoralePenalty = 6;
    } else if (state === 'crumbling') {
      effectiveFort = Math.max(0, base - 1); breachProgress = 70; active = true; defenderMoralePenalty = 9;
    } else if (state === 'breached') {
      effectiveFort = Math.max(0, base - 2); breachProgress = 100; breached = true; active = true; defenderMoralePenalty = 12;
    }
    // the storm (siege-battle.js): its land, its works, how far the battery has battered the walls;
    // back to this screen when it ends
    const L = SBX.cfg.siegeLand || {};
    const storm = {
      land: { kind: L.kind || 'plain', coast: L.water === 'coast', river: L.water === 'river' },
      pressure: defenderMoralePenalty, works: _stormWorks(), breach: { intact: 0, besieging: 35, crumbling: 70, breached: 100 }[state] || 0, breached,
      onExit: showConfigDom };
    return {
      type: 'land_siege',
      siege: { baseFort: base, effectiveFort, wallFireFort: breached ? effectiveFort : base,
               breachProgress, breached, defenderMoralePenalty, active },
      storm,
    };
  }

  // ── §5  Pseudo-region / fake army / fake general builders ──────────────
  function buildPseudoRegion(sideKey, ownerKey, fort, leftSeat = true) {
    const cfg = SBX.cfg[sideKey];
    const c = cfg.composition;
    // Sum across tiers for the region's headline counts, with its hired units and specials (the right
    // seat has none of its own: its men stand in its host, buildFakeDefenderGeneral).
    if (!leftSeat) return { id: 'sbx_' + sideKey, name: 'Sandbox ' + sideKey, owner: ownerKey, province: 'sandbox_prov', troops: 0, lightInf: 0, cavalry: 0, archers: 0, fort: fort || 0, income: 0, road: false, romanization: 0, _romzNative: false };
    const hired = _hiredUnits(sideKey).concat(_specialUnits(sideKey));
    const sumCls = (cls) => (c[cls].t1 || 0) + (c[cls].t2 || 0) + (c[cls].t3 || 0) + hired.filter(u => u.cls === cls).length;
    return {
      id: 'sbx_' + sideKey,
      name: 'Sandbox ' + sideKey,
      owner: ownerKey,
      province: 'sandbox_prov',
      troops:   sumCls('heavy'),
      lightInf: sumCls('light'),
      cavalry:  sumCls('cav'),
      archers:  sumCls('arc'),
      fort: fort || 0,
      income: 0,
      road: false,
      romanization: 0,
      _romzNative: false,
    };
  }

  // Each side's general: a name from his people's pool, the same each time for that
  // people and side (the setup screen shows him; his bust is drawn from the id).
  function _general(sideKey) {
    const cfg = SBX.cfg[sideKey], fid = cfg.faction;
    const pools = (typeof GENERAL_NAME_POOLS !== 'undefined') ? GENERAL_NAME_POOLS : null;
    const pool = pools && (pools[fid] || pools[II.flavour.of(fid).namePool] || pools.default);
    const h = II.battleFort.hashSeed('general:' + fid + ':' + sideKey);
    return {
      id: 'sbx_gen_sbx_' + sideKey,
      name: pool ? pool.first[h % pool.first.length] + ' ' + pool.last[(h >>> 8) % pool.last.length] : 'General',
      faction: fid,
      level: (cfg.general && cfg.general.level) || 0,
    };
  }

  // A skill and the skills before it in its path (a third-row skill that brings an ability needs its two).
  function _chain(id) {
    const tree = typeof GENERAL_SKILL_TREE !== 'undefined' ? GENERAL_SKILL_TREE : [], out = [];
    for (let n = id && tree.find(s => s.id === id); n; n = n.req && tree.find(s => s.id === n.req)) out.unshift(n.id);
    return out;
  }
  function buildFakeGeneral(cfg, homeRegionId) {
    if (!cfg.general || !cfg.general.level || cfg.general.level < 1) return null;
    const look = _general(homeRegionId === 'sbx_defender' ? 'defender' : 'attacker');
    const gen = {
      id: look.id,
      name: look.name,
      faction: look.faction,
      level: cfg.general.level,
      xp: 0,
      skills: _chain(cfg.general.skillId),
      pendingSkillPick: false,
      homeRegionId: homeRegionId,
      armyId: null,
    };
    G.generals[gen.id] = gen;
    return gen;
  }

  // A side's hired units (mercenaries-v2.md), at the tiers the setup asks: their band's kit, its edge
  // in their stats, as the campaign's.
  function _hiredUnits(sideKey) {
    const out = [], hired = SBX.cfg[sideKey].hired || {};
    Object.keys(hired).forEach(key => {
      const [bandId, cls] = key.split(':'), b = mercBand(bandId);
      if (b) [1, 2, 3].forEach(t => {
        for (let i = 0; i < (hired[key]['t' + t] || 0); i++) {
          out.push({ id: 'sbx_m' + sideKey.charAt(0) + out.length, cls, tier: t, xp: 0, figureCount: _figScale(), name: null,
            isMerc: true, spriteFaction: b.spriteFaction, look: b.look || null, band: b.id });
        }
      });
    });
    return out;
  }

  // A side's special (its people's own, docs/features/Implemented/unique-units.md) as units, at the tiers
  // the setup asks (composition.special); none for a people without one.
  function _specialUnits(sideKey) {
    const cfg = SBX.cfg[sideKey], sp = II.armies.specialOf(cfg.faction), c = cfg.composition.special || {};
    const out = [];
    if (sp) [1, 2, 3].forEach(t => {
      for (let i = 0; i < (c['t' + t] || 0); i++) {
        out.push({ id: 'sbx_s' + sideKey.charAt(0) + out.length, cls: sp.cls, tier: t, xp: 0, figureCount: sp.figures, name: null, isMerc: false, special: sp.id });
      }
    });
    return out;
  }

  // Build a fake army entry so battle.js can resolve general/perk/mercs: its own units by the
  // composition, its specials, then its hired ones; the battle walks them through the campaign's
  // figure list.
  // A side's units by its setup: its lines at their tiers, its specials, its hired units.
  function _unitsOf(sideKey) {
    const cfg = SBX.cfg[sideKey], units = [];
    CLASS_ROW.forEach(c => [1, 2, 3].forEach(t => {
      for (let i = 0; i < (cfg.composition[c.key]['t' + t] || 0); i++) {
        units.push({ id: 'sbx_u' + sideKey.charAt(0) + units.length, cls: c.key, tier: t, xp: 0, figureCount: _figScale(), name: null, isMerc: false });
      }
    }));
    return units.concat(_specialUnits(sideKey), _hiredUnits(sideKey));
  }
  function buildFakeAttackerArmy(atkRegion, sideKey) {
    const cfg = SBX.cfg[sideKey];
    const gen = buildFakeGeneral(cfg, atkRegion.id);
    const army = {
      id: 'sbx_army',
      generalId: gen ? gen.id : null,
      homeRegionId: atkRegion.id,
      locationId: atkRegion.id,
      units: _unitsOf(sideKey),
      acted: false,
    };
    rebuildLegacyShadowsFromUnits(army);
    if (gen) gen.armyId = army.id;
    G.armies[army.id] = army;
    const figs = buildAttackerFigureList([army]);
    atkRegion._unitFigureList = figs ? figs.list : null;
    return army;
  }

  // The right seat is an army on its tile, its general with it: every unit at its tier, as a host's defend.
  function buildFakeDefenderGeneral(defRegion, sideKey) {
    const gen = buildFakeGeneral(SBX.cfg[sideKey], defRegion.id);
    const units = _unitsOf(sideKey);
    if (!gen && !units.length) return;
    if (gen) {
      gen.faction = defRegion.owner;
      gen.armyId = 'sbx_def_army';
    }
    const host = G.armies.sbx_def_army = {
      id: 'sbx_def_army', faction: defRegion.owner, generalId: gen ? gen.id : null,
      homeRegionId: defRegion.id, locationId: defRegion.id,
      troops: 0, lightInf: 0, cavalry: 0, archers: 0, units,
    };
    if (units.length) rebuildLegacyShadowsFromUnits(host);
  }

  // Mirror tier progression so getUnitStats reads the right tiers.
  function syncTroopProgress(sideKey) {
    const cfg = SBX.cfg[sideKey];
    const tp = {};
    CLASS_ROW.forEach(c => {
      let max = 1;
      [1,2,3].forEach(t => { if ((cfg.composition[c.key]['t' + t] || 0) > 0) max = Math.max(max, t); });
      tp[c.key] = max;
    });
    tp.battleWins = 0;
    return tp;
  }

  // ── §6  Start battle handler ───────────────────────────────────────────
  // `run` (batches only): { seed, mode? } for one battle; its mode is Simple unless it asks for 'advanced'.
  // The plain with what docs/features/Implemented/battle-obstacles.md gave it, or as it was before (Lab › Plain), to compare.
  let _look = null;
  function _fieldLook(on) {
    const B = window.BATTLE_RTS, V = B.view3d;
    if (!_look) _look = { meadow: V.gfx.meadow, wild: V.country.wild };
    B.terrain.obstacles.on = on; V.gfx.meadow = on ? _look.meadow : null; V.country.wild = on ? _look.wild : null;
  }
  function startSandboxBattle(run) {
    II.difficulty.apply(SBX.cfg.difficulty);
    run = (run && typeof run === 'object' && !(run instanceof Event)) ? run : null;
    // Whom you command (a batch: the attacker). On a field you have the left seat, so a defence there swaps the
    // seats, as the campaign's does; a storm's sides stay true, you on the walls (live-defence.js).
    const you = run ? 'attacker' : _you(), swap = you === 'defender' && !_fort();
    const seats = SBX.seats = { you, a: swap ? 'defender' : 'attacker', d: swap ? 'attacker' : 'defender' };
    const atkCfg = SBX.cfg[seats.a];
    const defCfg = SBX.cfg[seats.d];

    // Reset transient state
    G.armies = {};
    G.generals = {};
    window._pendingArmyBattleId = null;
    window._sandboxBattleResult = null;

    // You are the player, under your own faction key (as in the campaign). A mirror match puts
    // both sides under that key, so the other side fights as the player's too.
    G.playerCampaignFaction = SBX.cfg[you].faction;

    // Mirror tier unlocks per faction so getUnitStats returns proper tier-scaled stats.
    G.troopProgress[atkCfg.faction] = syncTroopProgress(seats.a);
    G.troopProgress[defCfg.faction] = syncTroopProgress(seats.d);

    // Pseudo-regions, each side under its own faction key.
    const atkRegion = buildPseudoRegion(seats.a, atkCfg.faction, 0, true);
    const defRegion = buildPseudoRegion(seats.d, defCfg.faction, _fort(), false);

    // Fake army + general — gives battle.js the army-path so the general perk applies.
    buildFakeAttackerArmy(atkRegion, seats.a);
    window._pendingArmyBattleId = 'sbx_army';
    buildFakeDefenderGeneral(defRegion, seats.d);

    // Override resolveArmyBattle so we receive the battle-end callback cleanly.
    window.resolveArmyBattle = function (armyId, survInf, survCav, won) {
      onBattleEnd({ armyId: armyId, survInf: survInf, survCav: survCav, won: won });
    };

    // Seed RNG if user set one (a batch passes its own).
    if (run)                 window._seedBattleRng(run.seed);
    else if (SBX.cfg.seed)   window._seedBattleRng(SBX.cfg.seed);
    else                     window._seedBattleRng(null);

    // Terrain override, and the scene's seed: the run's seed when one is set, else a
    // fresh one, so each sandbox battle gets its own field.
    window._sandboxTerrain = SBX.cfg.terrain;
    window._sandboxCover = SBX.cfg.cover && SBX.cfg.cover !== 'auto' ? SBX.cfg.cover : null;
    window._sandboxWeather = SBX.cfg.weather || 'clear';
    const _sceneSeedSrc = run ? run.seed : SBX.cfg.seed;
    window._sandboxSceneSeed = _sceneSeedSrc
      ? II.battleFort.hashSeed('scene:' + _sceneSeedSrc)
      : Math.floor(Math.random() * 0x7fffffff);
    window._sandboxSeason = SBX.cfg.season || 'Summer';
    window._sandboxTimeOfDay = (SBX.cfg.timeOfDay && SBX.cfg.timeOfDay !== 'random') ? SBX.cfg.timeOfDay : null;
    _fieldLook(SBX.cfg.fieldLook !== 'before');
    window._sandboxLand = SBX.cfg.land && SBX.cfg.land !== 'auto' ? SBX.cfg.land : null;
    window._sandboxCountry = SBX.cfg.country && SBX.cfg.country !== 'auto' ? SBX.cfg.country : null;

    // Omen handling: 'none', 'random', or a specific OMENS id, so each omen can be
    // checked one by one. A single run plays the real augury (the wheel forced to
    // the chosen omen; 'none' shows the no-augury card) so the ceremony can be seen;
    // a batch resolves at once.
    window.showOmenWheel = function (opts) {
      const sel = SBX.cfg.omen;
      const none = { id: 'none', mods: {}, starting: {}, oneShot: {} };
      if (sel === 'bare' && opts.stage && opts.stage.rite3d) return opts.stage.rite3d.take(null, SBX.bare || true).then(() => none);   // (no camp: first-battle.js)
      // (…nor the flight down, with motion reduced: straight onto the field, once it and what waits behind are made)
      if (sel === 'bare' && SBX.bare) {
        const ready = opts.stage && opts.stage.ready;
        return new Promise(done => { (function ask() { if ((!ready || ready(true)) && !SBX.bare.wait()) done(none); else setTimeout(ask, 60); })(); });
      }
      if (sel === 'none' || sel === 'bare') return run ? Promise.resolve(none) : II.omens.showNoAuguryModal(null, opts).then(() => none);
      const OM = (typeof OMENS !== 'undefined') ? OMENS : window.OMENS;
      if (!OM) return Promise.resolve(none);
      if (sel === 'random') {
        if (!run) return II.omens.showWheel(opts);
        const ks = Object.keys(OM);
        return Promise.resolve(OM[ks[Math.floor(Math.random() * ks.length)]] || none);
      }
      if (!OM[sel]) return Promise.resolve(none);
      return run ? Promise.resolve(OM[sel]) : II.omens.showWheel(Object.assign({}, opts, { forced: sel }));
    };

    showBattleDom();

    // Track baseline so result card can compute casualties.
    const scale = _figScale();
    SBX.startTotals = {
      atkFig: (atkRegion.troops + atkRegion.lightInf + atkRegion.cavalry + atkRegion.archers) * scale,
      defFig: (defRegion.troops + defRegion.lightInf + defRegion.cavalry + defRegion.archers) * scale,
      atkStacks: atkRegion.troops + atkRegion.lightInf + atkRegion.cavalry + atkRegion.archers,
      defStacks: defRegion.troops + defRegion.lightInf + defRegion.cavalry + defRegion.archers,
    };

    // The Siege tab's storm (its context, as armyAttack gives one), else a field battle.
    // L6: the 'shore' terrain also flags a naval invasion so the shore backdrop
    // (sea + offshore ships) + the shore landing-penalty terrain can be tested.
    let _sbxCtx = _buildSandboxSiegeContext();
    if (SBX.cfg.terrain === 'shore' && !(you === 'defender' && _sbxCtx)) {   // (a storm you hold has the land and water of its own)
      _sbxCtx = _sbxCtx || { type: 'field' };
      _sbxCtx.navalInvasion = true;
      _sbxCtx.terrain = 'shore';
    }
    if (you === 'defender') {
      _sbxCtx = _sbxCtx || { type: 'field' };
      _sbxCtx.defence = { id: 'sbx', storm: !!_sbxCtx.storm };
    }
    window._sandboxBattleContext = _sbxCtx;

    // Battle V3 (battle-rts-view.js) takes an Advanced field battle once its men are spawned; a batch's runs
    // stay Simple unless they ask (run.mode).
    // Its difficulty there is how well the enemy thinks, with the same men at every level (docs/features/battle-ai-brain.md
    // §16): no boost but Normal's while he fights with his brain. A batch measures a campaign as it is.
    if (!run && SBX.cfg.battleMode === 'advanced' && II.rts && II.rts.aiMind) II.difficulty.apply('normal');
    if (window.UnitSprites) { UnitSprites.v2 = SBX.cfg.unitArt !== 'today'; const n = { four: 4, eight: 8, sixteen: 16, thirtytwo: 32 }[SBX.cfg.ways]; UnitSprites.ways = n || 16; UnitSprites.waysRidden = n || 32; }   // (before the battle's sheet is made)
    if (II.rtsView) Object.assign(II.rtsView.options, {
      enabled: (run ? run.mode : SBX.cfg.battleMode) === 'advanced',
      aiLevel: SBX.cfg.difficulty || 'normal', aiMan: SBX.cfg.character || '',
      men: Number(SBX.cfg.rtsMen) || 10, ky: 1, onLeave: SBX.onLeave || showConfigDom,
      view: SBX.cfg.rtsView === '3d' ? '3d' : '2d', onOver: run ? null : (card => _over(card, () => II.rtsView.stop())),
    });
    if (II.rtsView && II.rtsView.options.enabled) _warm3d();

    // Fire battle. battle.js is async (awaits showOmenWheel).
    startBattle(atkRegion, defRegion).catch(err => {
      console.error('[sandbox] startBattle threw:', err);
      if (SBX.onFail) SBX.onFail();                         // (a new player's first battle: on to the title)
    });
  }

  // The result card hides the HUD with this class; each battle's II.battle.hud.open()
  // restores everything else.
  function _resetBattleHudVisibility() {
    document.body.classList.remove('battle-result-visible');
  }
  // The config screen hides with [hidden]; #battlearea is shown by startBattle /
  // startNavalBattle themselves (style.display, as in the campaign).
  function showBattleDom() {
    const cfg = document.getElementById('sandbox-config-root');
    if (cfg) cfg.hidden = true;
    _resetBattleHudVisibility();
  }
  function showConfigDom() {
    const cfg = document.getElementById('sandbox-config-root');
    const bar = document.getElementById('battlearea');
    if (cfg) cfg.hidden = false;
    if (bar) bar.style.display = 'none';
    if (II.battleRender) II.battleRender.release();
    _resetBattleHudVisibility();
  }

  // ── §7  Result card + battle-end intercept ─────────────────────────────
  function onBattleEnd(info) {
    if (SBX.batch) SBX.batch.onEnd(info);   // (a battle of yours: its card, _over)
  }

  // A battle decided, Simple or Advanced: the campaign's result card (battle-hud.js; its window global is the one above),
  // the field still under it, with the same battle again or the setup.
  function _over(card, stop) {
    const leave = then => () => { if (stop) stop(); then(); };
    const mine = !!stop || SBX.seats.a === (SBX.cfg.youAre || 'attacker');   // (yours the left seat: always in Advanced, a field you hold too)
    II.battle.showResult(Object.assign(card, {
      playerIsAttacker: mine,
      contextLine: String(card.contextLine || '').replace(/\s*·\s*Sandbox \w+/, ''),   // (its town is made up)
      subtitle: card.attackerWon === mine ? 'The field is yours.' : 'Our forces retreat in disarray.',
      onContinue: leave(() => startSandboxBattle()), continueLabel: 'Fight again',
      other: { label: 'Change setup', go: leave(showConfigDom) },
    }, SBX.ending && SBX.ending(leave(() => startSandboxBattle()))));   // (the first battle's own way on: first-battle.js)
  }

  // ── §8  Auto-resolve batch (quickBattle, ai-battle.js) ─────────────────
  // The auto-resolve fights on the sandbox's own field — its terrain and weather, as the realtime
  // battle does (battle-weather.md §11).
  function _sbxField() {
    if (!(II.weather && II.weather.mods)) return null;
    const t = SBX.cfg.terrain || 'plain', w = SBX.cfg.weather || 'clear';
    return Object.assign(II.weather.mods(w, t), { terrain: t, weather: w });
  }
  // … or, walls stormed, the storm's: its works, the walls' arrows as it has them, the sandbox's weather. (And its
  // numbers the mode's, Simple's or Advanced's — ai-battle.js _qbQ.)
  function _sbxQbOpts() {
    G.battleMode = SBX.cfg.battleMode;
    const ctx = _buildSandboxSiegeContext();
    return ctx && ctx.storm ? { storm: Object.assign({ wallFire: II.siegeSim.wallFire(ctx.siege), lvl: ctx.siege.baseFort, weather: SBX.cfg.weather || 'clear' }, ctx.storm) } : { field: _sbxField() };
  }

  function runHeadlessBatch(n) {
    const results = [];
    for (let i = 0; i < n; i++) {
      // Each run gets a fresh seed-derived from the user seed (so a single named
      // run is still reproducible) but distinct between runs to vary outcomes.
      const baseSeed = SBX.cfg.seed ? parseInt(SBX.cfg.seed, 10) : null;
      if (baseSeed != null && !Number.isNaN(baseSeed)) window._seedBattleRng(baseSeed + i * 7919);
      else window._seedBattleRng(null);
      const { atkRegion, defRegion } = _qbSides();
      const r = quickBattle(atkRegion, defRegion, _sbxQbOpts());
      results.push(r);
    }
    renderBatchResults(results);
  }

  // ── §8a  Realtime batches, and realtime vs auto-resolve ────────────────────
  // Two different combat models decide battles in the campaign:
  //   realtime     — the figure-by-figure battle (battle.js), fought only when the
  //                  player attacks;
  //   auto-resolve — quickBattle (ai-battle.js), a power-ratio formula, for every
  //                  battle the AI starts, the AI attacking the player's cities too.
  // Nothing ties them together, so the comparison runs both on the same seeds and
  // armies: a gap between the columns is the two models disagreeing. Realtime
  // battles play out at a time-warp (the same fixed sim steps, more per frame —
  // outcomes unchanged) with the configured orders and the charge at a fixed tick.
  const _RT_WARP = 10;
  const _RT_CHARGE_TICK = 150;      // 3 s of deployment at 50 Hz
  function _batchSeeds(n) {
    const parsed = parseInt(SBX.cfg.seed, 10);
    const base = Number.isNaN(parsed) ? 1000 : parsed;
    return Array.from({ length: n }, (x, i) => base + i * 7919);
  }
  // Plays `jobs` ({ seed }) one after another; `done` gets each battle's
  // job, outcome and _battleStats summary.
  function _runRealtimeJobs(jobs, label, done) {
    if (SBX.batch || _fort() > 0) return;   // (field battles: a storm waits for its order)
    const queue = jobs.slice(), results = [], total = jobs.length;
    const root = document.getElementById('sbx-batch-results');
    II.battle.timeWarp = _RT_WARP;
    II.battle.autoChargeTick = _RT_CHARGE_TICK;
    SBX.batch = { onEnd: null };
    const next = () => {
      const job = queue.shift();
      if (!job) {
        SBX.batch = null;
        II.battle.timeWarp = 1;
        II.battle.autoChargeTick = 0;
        showConfigDom();
        done(results);
        return;
      }
      if (root) root.innerHTML = '<h3>' + label + ' · battle ' + (total - queue.length) + ' / ' + total + '</h3>';
      SBX.batch.onEnd = info => {
        results.push(Object.assign({ job, won: !!info.won }, _abStats()));
        setTimeout(next, 50);
      };
      startSandboxBattle(job);
    };
    next();
  }
  // Auto-resolve reads a side's specials as unit records (ai-battle.js _qbAggregateSide), at their
  // own stats and tiers. The attacker's are in its counts already; the defender's stand in its host
  // in a realtime battle (buildFakeDefenderGeneral), so they join its counts here.
  // The two sides as the auto-resolve reads them: their specials and bands, the attacker's general by its id,
  // the defender's in a host on its tile (as a fought battle's: §5).
  function _qbSides() {
    G.armies = {};
    G.generals = {};
    const atkRegion = buildPseudoRegion('attacker', SBX.cfg.attacker.faction, 0);
    atkRegion.units = _unitsOf('attacker');
    const defRegion = buildPseudoRegion('defender', SBX.cfg.defender.faction, _fort());
    defRegion.units = _unitsOf('defender');
    G.playerCampaignFaction = SBX.cfg.attacker.faction;
    G.troopProgress[SBX.cfg.attacker.faction] = syncTroopProgress('attacker');
    G.troopProgress[SBX.cfg.defender.faction] = syncTroopProgress('defender');
    const gen = buildFakeGeneral(SBX.cfg.attacker, atkRegion.id);
    if (gen) atkRegion.generalId = gen.id;
    buildFakeDefenderGeneral(defRegion, 'defender');
    return { atkRegion, defRegion };
  }
  // One auto-resolve on a seed, losses as shares of each side's infantry + cavalry
  // (quickBattle reports no archer losses).
  function _autoResolve(seed) {
    II.difficulty.apply(SBX.cfg.difficulty);
    window._seedBattleRng(seed);
    const { atkRegion, defRegion } = _qbSides();
    const r = quickBattle(atkRegion, defRegion, _sbxQbOpts());
    const aMen = (atkRegion.troops || 0) + (atkRegion.lightInf || 0) + (atkRegion.cavalry || 0);
    const dInf = (defRegion.troops || 0) + (defRegion.lightInf || 0);
    return {
      won: !!r.win,
      aLost: ((r.attackerInfantryLost || 0) + (r.attackerCavalryLost || 0)) / Math.max(1, aMen),
      dLost: (r.defenderInfantryLost || 0) / Math.max(1, dInf),
      ratio: r.ratio,
    };
  }
  function runRealtimeBatch(n) {
    _runRealtimeJobs(_batchSeeds(n).map(seed => ({ seed })), 'Realtime ×' + n, rt => renderCompare(rt, null));
  }
  function runCompare(n) {
    const seeds = _batchSeeds(n);
    const auto = seeds.map(_autoResolve);
    _runRealtimeJobs(seeds.map(seed => ({ seed })), 'Realtime vs auto-resolve', rt => renderCompare(rt, auto));
  }
  function renderCompare(rt, auto) {
    const root = document.getElementById('sbx-batch-results');
    if (!root) return;
    const avg = (rs, f) => rs.length ? rs.reduce((s, r) => s + f(r), 0) / rs.length : 0;
    const pct = v => Math.round(v * 100) + '%';
    const lost = sd => {
      let n = 0, gone = 0;
      Object.values(sd).forEach(c => { n += c.n; gone += c.dead + c.routed; });
      return n ? gone / n : 0;
    };
    const rows = [
      ['Attacker wins', rs => rs.filter(r => r.won).length + ' / ' + rs.length,
        as => as.filter(r => r.won).length + ' / ' + as.length],
      ['Attacker losses (dead + fled)', rs => pct(avg(rs, r => lost(r.a))), as => pct(avg(as, r => r.aLost))],
      ['Defender losses (dead + fled)', rs => pct(avg(rs, r => lost(r.d))), as => pct(avg(as, r => r.dLost))],
      ['Battle length (s, from the charge)', rs => avg(rs, r => r.seconds).toFixed(1), () => '—'],
      ['Ended by morale collapse', rs => rs.filter(r => r.endReason === 'morale collapse').length + ' / ' + rs.length, () => '—'],
      ['Ended with a side wiped out', rs => rs.filter(r => r.endReason === 'wiped out').length + ' / ' + rs.length, () => '—'],
      ['Army morale at the end (atk / def)', rs => {
        const m = rs.filter(r => r.endMorale);
        return m.length ? Math.round(avg(m, r => r.endMorale.a)) + ' / ' + Math.round(avg(m, r => r.endMorale.d)) : '—';
      }, () => '—'],
      // battle-morale.js telemetry: strength weighted cav 1.5 / arc 0.8 / inf 1.
      ['Strength lost at the end, weighted (atk / def)', rs => {
        const m = rs.filter(r => r.morale);
        return m.length ? pct(avg(m, r => r.morale.lossShare.a)) + ' / ' + pct(avg(m, r => r.morale.lossShare.d)) : '—';
      }, () => '—'],
      ['Breaking side\'s strength lost at the break', rs => {
        const m = rs.filter(r => r.morale && r.endReason === 'morale collapse');
        return m.length ? pct(avg(m, r => r.morale.lossShare[r.won ? 'd' : 'a'])) : '—';
      }, () => '—'],
      ['Seconds of fighting to the break', rs => {
        const m = rs.filter(r => r.morale && r.endReason === 'morale collapse');
        return m.length ? avg(m, r => r.morale.seconds).toFixed(1) : '—';
      }, () => '—'],
      ['Cohorts broken (atk / def)', rs => {
        const m = rs.filter(r => r.morale && r.morale.breaking);
        return m.length ? avg(m, r => r.morale.cohortsBroken.a).toFixed(1) + ' / ' + avg(m, r => r.morale.cohortsBroken.d).toFixed(1) : '—';
      }, () => '—'],
      ['Rallies (atk / def)', rs => {
        const m = rs.filter(r => r.morale && r.morale.rallies);
        return m.length ? avg(m, r => r.morale.rallies.a).toFixed(1) + ' / ' + avg(m, r => r.morale.rallies.d).toFixed(1) : '—';
      }, () => '—'],
      ['Seconds of fighting to the first cohort break', rs => {
        const f = rs.map(r => r.morale && r.morale.breaking ? [r.morale.firstBreak.a, r.morale.firstBreak.d].filter(t => t != null) : [])
          .filter(t => t.length).map(t => Math.min(...t));
        return f.length ? (f.reduce((s, t) => s + t, 0) / f.length).toFixed(1) + ' (' + f.length + ' / ' + rs.length + ' battles)' : '—';
      }, () => '—'],
    ];
    const cols = auto ? ['Realtime', 'Auto-resolve'] : ['Realtime'];
    let html = '<h3>' + (auto ? 'Realtime vs auto-resolve' : 'Realtime batch') + ' · ' + rt.length + ' battles (same seeds)</h3>';
    html += '<table class="sbx-ab-table"><thead><tr><th></th>' + cols.map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>';
    rows.forEach(([label, fr, fa]) => {
      html += '<tr><td>' + label + '</td><td>' + fr(rt) + '</td>' + (auto ? '<td>' + fa(auto) + '</td>' : '') + '</tr>';
    });
    html += '</tbody></table>';
    root.innerHTML = html;
  }

  function renderBatchResults(results) {
    const root = document.getElementById('sbx-batch-results');
    if (!root) return;
    const wins = results.filter(r => r.win).length;
    const avgSurv = results.reduce((s, r) => s + (r.attackerInfantryLeft || 0), 0) / results.length;
    const survRange = results.reduce((acc, r) => {
      const v = r.attackerInfantryLeft || 0;
      return { lo: Math.min(acc.lo, v), hi: Math.max(acc.hi, v) };
    }, { lo: Infinity, hi: -Infinity });
    const avgLost = results.reduce((s, r) => s + (r.attackerInfantryLost || 0), 0) / results.length;

    let html = '<h3>Auto-resolve batch · ' + results.length + ' run' + (results.length === 1 ? '' : 's') + '</h3>';
    html += '<div class="sbx-batch-line"><span class="sbx-k">Attacker wins</span><span class="sbx-v">'
      + wins + ' / ' + results.length + ' (' + Math.round(wins / results.length * 100) + '%)</span></div>';
    html += '<div class="sbx-batch-line"><span class="sbx-k">Avg surviving attacker stacks</span><span class="sbx-v">'
      + avgSurv.toFixed(1) + ' (range ' + survRange.lo + '–' + survRange.hi + ')</span></div>';
    html += '<div class="sbx-batch-line"><span class="sbx-k">Avg attacker losses</span><span class="sbx-v">'
      + avgLost.toFixed(1) + ' stacks</span></div>';
    root.innerHTML = html;
  }

  // One finished battle: per side and class, how many started, died and routed;
  // melee exchanges by class; battle length (sim ticks from the charge, 50 Hz).
  function _abStats() {
    const st = window._battleStats || {};
    const side = list => {
      const out = {};
      ['heavy', 'light', 'cav', 'arc'].forEach(t => { out[t] = { n: 0, dead: 0, routed: 0 }; });
      list.forEach(u => {
        const o = out[u.type];
        if (!o) return;
        o.n++;
        if (!u.alive) o.dead++;
        else if (u.routed) o.routed++;
      });
      return out;
    };
    return {
      seconds: (st.framesElapsed || 0) / (window.BATTLE_SIM_HZ || 50),
      a: side([...(window.attackerInfantry || []), ...(window.attackerCavalry || []), ...(window.attackerArchers || [])]),
      d: side([...(window.defenderInfantry || []), ...(window.defenderCavalry || []), ...(window.defenderArchers || [])]),
      melee: st.melee || null,
      firstHeavy: st.firstHeavyTick || { a: null, d: null },
      endReason: st.endReason || null,
      endMorale: st.endMorale || null,
      morale: st.morale || null,
    };
  }

  // ── §9  Preset save / load / delete ────────────────────────────────────
  function presetSave() {
    const name = (document.getElementById('sbx-preset-name').value || '').trim();
    if (!name) { alert('Name the preset before saving.'); return; }
    const presets = loadPresets();
    const existingIdx = presets.findIndex(p => p.name === name);
    const entry = { name: name, config: JSON.parse(JSON.stringify(SBX.cfg)) };
    if (existingIdx >= 0) presets[existingIdx] = entry;
    else                  presets.push(entry);
    savePresets(presets);
    II.battleSandbox.ui.renderPresets();
  }
  // `i`: the preset's place in the saved list (the top row's Presets).
  function presetLoad(i) {
    const presets = loadPresets();
    if (!presets[i]) return;
    SBX.cfg = _withDefaults(presets[i].config);
    saveCfg();
    II.battleSandbox.ui.renderAll();
  }
  function presetDelete(i) {
    const presets = loadPresets();
    if (!presets[i]) return;
    presets.splice(i, 1);
    savePresets(presets);
    II.battleSandbox.ui.renderPresets();
  }

  // ── §9b  Naval sandbox (naval-combat) ─────────────────────────────────────
  function _navalFleet(key, locId) {
    const f = SBX.cfg.nav[key];
    const ships = [];
    let sid = 1;
    const push = (type, tier) => {
      const node = II.navies.stats(type, tier, f.faction);
      ships.push({ id: key + '_s' + (sid++), type: type, tier: tier, hp: node.hull, maxHp: node.hull, name: node.name });
    };
    ['assault', 'missile'].forEach(type => [1, 2, 3].forEach(t => { for (let i = 0; i < (f[type]['t' + t] || 0); i++) push(type, t); }));
    return {
      id: 'sbx_navy_' + key, faction: f.faction, naval: true,
      locationId: locId, homeRegionId: locId, generalId: null,
      units: [], ships: ships,
      troops: f.marines || 0, lightInf: 0, cavalry: 0, archers: 0,
    };
  }

  function startSandboxNavalBattle() {
    II.difficulty.apply(SBX.cfg.difficulty);
    if (typeof startNavalBattle !== 'function') { window.alert('Naval battle module not loaded.'); return; }
    G.armies = {};
    const youDefend = _you() === 'defender';
    G.playerCampaignFaction = SBX.cfg.nav[youDefend ? 'def' : 'atk'].faction;
    const atk = _navalFleet('atk', 'sbx_sea_a');
    const def = _navalFleet('def', 'sbx_sea_b');
    if (!atk.ships.length || !def.ships.length) { window.alert('Add at least one warship to each side.'); return; }
    G.armies[atk.id] = atk; G.armies[def.id] = def;
    showBattleDom();
    const tod = SBX.cfg.navTimeOfDay, wind = SBX.cfg.navWind && SBX.cfg.navWind !== 'random' ? SBX.cfg.navWind : null;
    startNavalBattle(atk, def, {
      zoneId: 'sbx_sea_a', terrain: SBX.cfg.nav.terrain, weather: SBX.cfg.navWeather || 'clear',
      wind: youDefend ? { with: 'against', against: 'with' }[wind] || wind : wind,   // (the battle has it as the attackers do)
      side: youDefend ? 'def' : 'atk', view: SBX.cfg.navView, level: SBX.cfg.difficulty,
      omen: SBX.cfg.navOmen || 'none', omenCeremony: true,
      light: (tod && tod !== 'random') ? tod : null, onExit: showConfigDom, onAgain: startSandboxNavalBattle,
    });
  }

  // ── §10  Shared surface (battle-sandbox-ui.js renders the config screen) ──
  II.battleSandbox = Object.assign(II.battleSandbox || {}, {
    SBX, CLASS_ROW, defaults: () => _withDefaults(null), figScale: _figScale, saveCfg, loadPresets, general: _general, you: _you, stormWorks: _stormWorks,
    startLand: startSandboxBattle, startNaval: startSandboxNavalBattle,
    runHeadlessBatch, runRealtimeBatch, runCompare, presetSave, presetLoad, presetDelete,
    autoResolve: _autoResolve,   // one auto-resolve on a seed (headless fits)
  });
})();
