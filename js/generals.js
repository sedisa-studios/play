// ── GENERALS ─────────────────────────────────────────────────────────────────
//
// Everything about generals lives here:
//   • Lifecycle      — create, name, skill tree, level/XP, wins, dismissal
//   • Skill tree     — grantSkillPick, pickSkill, prereq validation, AI auto-pick
//   • Combat hooks   — battle-time stat modifiers
//   • Modal UI       — appoint, launch fleet (the profile itself is generals-ui.js)
//   • Formatters     — level numerals, rank titles (land and sea), initials, the bust
//   • ID counters    — _nextGenId (and _nextArmyId, paired via sync helper)
//
// External callers:
//   intro.js / save-load        > createGeneral, syncGeneralAndArmyIdCounters
//   battle.js                   > getGeneralForBattle, generalBattleMods*, awardGeneralXP
//   missions / events / debug   > grantSkillPick
//   generals-ui.js              > pickSkill, canPickSkill, skillTreeForGen, dismissGeneral, generalRank
//
// Dependencies (resolved at runtime):
//   data.js  : GENERAL_SKILL_TREE, GENERAL_NAME_POOLS, GENERAL_XP_TABLE, ROMAN_FIRST/CLAN
//   utils.js : R, adj, fac, playerCampaignFactionId
//   state.js : G
//   armies.js  : recallArmy, ensureArmyTierComposition, armyActiveSiegeCityId
//   sidebar/topbar   : refresh, log
// ─────────────────────────────────────────────────────────────────────────────

// ── Lifecycle, XP, battle hooks, modals ──────────────────────────────────────
let _nextArmyId = 1;
let _nextGenId  = 0;

/**
 * Re-align global ID counters with G after load. Counters are not in save data; if
 * they stay at 0 while G.generals has gen_0..gen_2, the next appoint overwrites gen_0.
 */
function syncGeneralAndArmyIdCounters() {
  let maxGen = -1;
  for (const k of Object.keys(G.generals || {})) {
    const m = /^gen_(\d+)$/.exec(k);
    if (m) maxGen = Math.max(maxGen, parseInt(m[1], 10));
  }
  _nextGenId = maxGen + 1;

  let maxArmy = 0;
  for (const k of Object.keys(G.armies || {})) {
    const m = /^army_(\d+)$/.exec(k);
    if (m) maxArmy = Math.max(maxArmy, parseInt(m[1], 10));
  }
  _nextArmyId = maxArmy + 1;
  // the save's counters (endturn.js saveGame): past every id ever given, not only those still alive (bug list W8)
  const saved = G._idCounters;
  if (saved) {
    _nextGenId = Math.max(_nextGenId, Number(saved.gen) || 0);
    _nextArmyId = Math.max(_nextArmyId, Number(saved.army) || 0);
    delete G._idCounters;
  }
}
window.syncGeneralAndArmyIdCounters = syncGeneralAndArmyIdCounters;

// ── §8.1 GENERALS — XP, traits, lifecycle, battle modifiers ────────────────


const GENERAL_MAX_LEVEL = 8;

function generalXpToNext(level) {
  return GENERAL_XP_TABLE[Math.min(level, GENERAL_XP_TABLE.length - 1)] || 20;
}

function pickRandomGeneralName() {
  const fid = II.utils.playerKey();
  const pool = GENERAL_NAME_POOLS[fid] || GENERAL_NAME_POOLS[II.flavour.of(fid).namePool] || GENERAL_NAME_POOLS.default;
  const firstA = pool.first;
  const lastA = pool.last;
  let name = '';
  for (let tries = 0; tries < 48; tries++) {
    const first = firstA[Math.floor(Math.random() * firstA.length)];
    const last = lastA[Math.floor(Math.random() * lastA.length)];
    name = first + ' ' + last;
    if (!Object.values(G.generals || {}).some(g => g && g.name === name)) break;
  }
  return name;
}

// ── Age (docs/features/generals-and-late-game.md §3) ─────────────────────────
// gen.born: the year (BCE) he was born. Each man's age as he enters service is drawn from the man
// himself (his id and name), not the dice, so the seeded campaign sims run as before.

/** A number that is his alone (his id and name; `salt`: for what), always the same: no dice, nothing to save. */
function _ofTheMan(gen, salt) {
  const s = String(gen.id) + '|' + String(gen.name) + (salt || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** An age for him from his kind's range (GENERAL_ENTRY_AGES); an old save's man is older the higher his rank. */
function generalEntryAge(gen, kind) {
  const r = GENERAL_ENTRY_AGES[kind] || GENERAL_ENTRY_AGES.appointed;
  return r[0] + (_ofTheMan(gen) % (r[1] - r[0] + 1)) + (kind === 'old' ? 3 * ((gen.level || 1) - 1) : 0);
}
/** He is `age` this year. */
function setGeneralAge(gen, age) {
  gen.born = II.utils.yearOf(G.turn) + Math.round(age);
  return gen;
}
/** His age this year (he is a year older each Spring); one with no birth year is given one. */
function generalAge(gen) {
  if (!gen) return null;
  if (typeof gen.born !== 'number') setGeneralAge(gen, generalEntryAge(gen, 'old'));
  return gen.born - II.utils.yearOf(G.turn);
}

/** How an enemy general judges a battle (docs/features/battle-ai-brain.md §22): 'steady' | 'bold' | 'cautious' | 'cunning',
 *  a famous man's his own, any other's by his people's odds. Null for yours, and for an admiral. */
function generalCharacter(gen) {
  if (!gen || !gen.faction || isAdmiral(gen)) return null;
  if (NAMED_GENERAL_CHARACTERS[gen.name]) return NAMED_GENERAL_CHARACTERS[gen.name];
  const fd = FACTION_DATA[gen.faction], O = GENERAL_CHARACTER_ODDS;
  const odds = O[gen.faction] || O[fd && fd.culture] || O.default, kinds = Object.keys(GENERAL_CHARACTERS);
  let x = _ofTheMan(gen, '|character') % odds.reduce((a, b) => a + b, 0), i = 0;
  while (x >= odds[i]) x -= odds[i++];
  return kinds[i];
}

function createGeneral(regionId) {
  const name  = pickRandomGeneralName();
  const genId = 'gen_' + (_nextGenId++);
  const gen = { id: genId, name, level: 1, xp: 0, battles: 0, wins: 0,
                skills: [], pendingSkillPick: 0, homeRegionId: regionId, armyId: null,
                command: 'land' };   // 'land' general (legate) or 'sea' admiral; missing → land
  return setGeneralAge(gen, generalEntryAge(gen, 'appointed'));
}

// naval-combat P2: an admiral is the sea-command counterpart of a general — same
// record + appoint flow, tagged command:'sea', and uses the naval skill tree.
function createAdmiral(regionId) {
  const a = createGeneral(regionId);
  a.command = 'sea';
  return a;
}
window.createAdmiral = createAdmiral;

/** True for a sea-command commander (admiral). Missing command defaults to land. */
function isAdmiral(gen) { return !!gen && gen.command === 'sea'; }
window.isAdmiral = isAdmiral;

// improved-ai Phase 1: an AI faction's field host gets a named commander from
// that faction's own name pool, registered in G.generals (faction-tagged so
// the player can't command it). Mirrors createGeneral's shape.
function createAiGeneralAt(regionId, factionId) {
  // its faction's pool, else its culture's (a minor names its commanders from its own people — culture-rosters.md)
  const pool = (typeof GENERAL_NAME_POOLS !== 'undefined' && (GENERAL_NAME_POOLS[factionId] ||
    (II.flavour && GENERAL_NAME_POOLS[II.flavour.of(factionId).namePool]))) || null;
  let name = (FACTION_DATA[factionId] && FACTION_DATA[factionId].name || factionId) + ' Commander';
  if (pool && pool.first && pool.last) {
    for (let t = 0; t < 32; t++) {
      const n = pool.first[Math.floor(Math.random() * pool.first.length)] + ' ' +
                pool.last[Math.floor(Math.random() * pool.last.length)];
      if (!Object.values(G.generals || {}).some(g => g && g.name === n)) { name = n; break; }
      name = n;
    }
  }
  const genId = 'gen_' + (_nextGenId++);
  const gen = { id: genId, name, level: 1, xp: 0, battles: 0, wins: 0,
                skills: [], pendingSkillPick: 0,
                homeRegionId: regionId, armyId: null, faction: factionId };
  setGeneralAge(gen, generalEntryAge(gen, 'ai'));
  G.generals[genId] = gen;
  return gen;
}

// Legacy perk IDs from missions-data (e.g. 'attack') map to their T1 skill equivalent.
const _PERK_MIGRATION_MAP = {
  attack: 'warrior_t1', defense: 'cmdr_t1', morale: 'cmdr_t2a', resilience: 'cmdr_t2b',
  cavalry: 'warrior_t2a', income: 'state_t1', logistics: 'state_t2a', fortify: 'state_t1',
};

function createNamedGeneralAtRegion(name, regionId, forcedPerk) {
  const genId = 'gen_' + (_nextGenId++);
  const skills = [];
  if (forcedPerk) {
    const mapped = _PERK_MIGRATION_MAP[forcedPerk] || forcedPerk;
    const skill = GENERAL_SKILL_TREE.find(s => s.id === mapped);
    if (skill) {
      // Ensure prereq is also added (e.g. warrior_t2a needs warrior_t1 first)
      if (skill.req) {
        const parent = GENERAL_SKILL_TREE.find(s => s.id === skill.req);
        if (parent) skills.push(parent.id);
      }
      skills.push(skill.id);
    }
  }
  const gen = { id: genId, name, level: 2, xp: 0, battles: 0, wins: 0,
                skills, pendingSkillPick: 0, homeRegionId: regionId, armyId: null };
  return setGeneralAge(gen, NAMED_GENERAL_AGES[name] || generalEntryAge(gen, 'event'));
}

// `flags` come from the mission reward and are copied onto the general — e.g. Rome's
// `isCaesar`, which the Senate's Caesar arc keys off.
window.createNamedGeneral = function(name, provinceId, forcedPerk, flags) {
  const cap = (typeof provinceCapital === 'function') ? provinceCapital(provinceId) : null;
  if (!cap || cap.owner !== II.utils.playerKey()) return false;
  const exists = Object.values(G.generals || {}).find(g => g.name === name);
  // A man of that name already yours (an old save's, named from the pool before it lost "Barca"): he is the one meant.
  if (exists && flags && isPlayerGeneral(exists) && Object.keys(flags).some(k => !exists[k])) {
    Object.assign(exists, flags);
    if (exists.isCaesar && G.politics && G.politics.caesar) G.politics.caesar.everSpawned = true;
    return true;
  }
  if (exists) return false;
  const gen = createNamedGeneralAtRegion(name, cap.id, forcedPerk);
  if (flags) Object.assign(gen, flags);
  if (gen.isCaesar && G.politics && G.politics.caesar) G.politics.caesar.everSpawned = true;
  G.generals[gen.id] = gen;
  log(name + ' enters service in ' + cap.name + '.', 'ev');
  return true;
};

window.upgradeNamedGeneral = function(name, addLevels) {
  const gen = Object.values(G.generals || {}).find(g => g.name === name);
  if (!gen) return false;
  const levelsGained = Math.max(1, addLevels || 1);
  gen.level = Math.min(GENERAL_MAX_LEVEL, (gen.level || 1) + levelsGained);
  gen.xp = 0;
  if (!gen.faction) grantSkillPick(gen); // one pick per upgrade call
  updateTroopTreeUnlocks(playerCampaignFactionId(), gen);
  log(name + ' is elevated to elite command.', 'go');
  return true;
};

function getGeneralForBattle(regionId) {
  const atRegion = getGeneralAtRegion(regionId);
  if (atRegion) return atRegion;
  const armyHere = getArmyInRegion(regionId);
  return armyHere ? armyGeneral(armyHere) : null;
}

// (skillsOnly: without the player's mission buffs, which go by region and are folded in here: an AI general's)
function generalBattleModsForBattle(gen, missionRegionId, skillsOnly) {
  const base = { dealMult: 1, takeMult: 1, moraleBonus: 0, defMoraleHit: 0, inspiring: false, skillDeal: 0,
                 moraleFloor: 0,
                 recoveryMult: 1, recoveryPerSec: 0, cohortRallies: 0, rallyCharges: 0,
                 dealWhileRouting: false, cavInstantRoutMoraleDump: false,
                 statsGainPerRound: false,
                 flankBonus: 0, flankDisrupts: false,
                 terrainPenaltyCancel: false, mountainBonus: false };
  const rid = missionRegionId || 'roma_cap';
  const _mission = (!skillsOnly && typeof getMissionBattleBuffs === 'function')
    ? getMissionBattleBuffs(rid)
    : { attackMult: 1, takeMult: 1, moraleBonus: 0 };
  base.dealMult *= _mission.attackMult || 1;
  base.takeMult *= _mission.takeMult || 1;
  base.moraleBonus += _mission.moraleBonus || 0;
  if (!gen) return base;
  const sk = gen.skills || [];
  base.rallyCharges += 1;   // every army led by a general can Rally once (battle-morale.js)

  // Warrior path
  // (his damage skills add: skillDeal, into dealMult once the tree is read — Battle V3 adds his other blows to it, capped)
  if (sk.includes('warrior_t1'))  base.skillDeal += 0.15;
  // warrior_t2a (Cavalry Master) is read where the charge is rolled (battle.js)
  if (sk.includes('warrior_t2b')) base.defMoraleHit += 15;
  if (sk.includes('warrior_t2c')) base.dealWhileRouting = true;
  if (sk.includes('warrior_t3a')) base.cavInstantRoutMoraleDump = true;
  if (sk.includes('warrior_t3b')) base.skillDeal += 0.25;
  if (sk.includes('warrior_t3c')) base.cohortRallies += 1;   // the first cohort to break rallies

  // Commander path
  if (sk.includes('cmdr_t1'))     base.takeMult  *= 0.85;
  if (sk.includes('cmdr_t2a'))  { base.moraleBonus += 25; base.rallyCharges += 1; base.inspiring = true; }
  if (sk.includes('cmdr_t2b'))    base.moraleFloor = Math.max(base.moraleFloor, 20);
  if (sk.includes('cmdr_t2c'))    base.recoveryMult *= MORALE.recovery.disciplinarianMult;
  if (sk.includes('cmdr_t3a'))    base.recoveryPerSec += MORALE.recovery.livingLegendPerSec;
  if (sk.includes('cmdr_t3b'))    base.moraleFloor = Math.max(base.moraleFloor, 999); // effectively no-rout
  if (sk.includes('cmdr_t3c'))    base.statsGainPerRound = true;

  // Tactician path (tact_t1 handled in armies.js)
  if (sk.includes('tact_t2a'))    base.flankBonus = 0.25;
  if (sk.includes('tact_t2c'))    base.terrainPenaltyCancel = true;
  if (sk.includes('tact_t3a'))  { base.flankBonus = 0.45; base.flankDisrupts = true; }
  if (sk.includes('tact_t3c'))    base.mountainBonus = true;

  base.dealMult *= 1 + base.skillDeal;
  return base;
}
window.generalBattleModsForBattle = generalBattleModsForBattle;

function generalBattleMods(regionId) {
  const gen = getGeneralForBattle(regionId);
  return generalBattleModsForBattle(gen, regionId);
}

/**
 * @param {boolean} [subordinate] combined-stack-attack: this general JOINED an
 *   assault rather than commanding it — he earns a reduced share
 *   (COMBAT_CONSTANTS.combinedSubordinateXpMult) so stacking armies doesn't
 *   level a whole roster at full speed. The battle still counts for him.
 */
// A battle's armies are settled one after another in one go (battle.js, armies-autoresolve.js, live-defence.js): its
// win counts once in that go (C57).
let _troopWinCounted = false;
function _troopWinOnce() {
  if (_troopWinCounted) return;
  _troopWinCounted = true;
  Promise.resolve().then(() => { _troopWinCounted = false; });
  recordFactionTroopBattleWin(playerCampaignFactionId(), 1);
}

function awardGeneralXP(regionOrGen, won, subordinate) {
  let gen = null;
  if (regionOrGen && typeof regionOrGen === 'object') gen = regionOrGen;
  else if (typeof regionOrGen === 'string') {
    gen = G.generals[regionOrGen];
    if (!gen) gen = getGeneralAtRegion(regionOrGen);
  }
  if (!gen) return false;
  let _xpGain = won ? 2 : 1;
  if (subordinate) {
    const _m = (typeof COMBAT_CONSTANTS !== 'undefined' && COMBAT_CONSTANTS.combinedSubordinateXpMult != null)
      ? Number(COMBAT_CONSTANTS.combinedSubordinateXpMult) : 0.5;
    _xpGain = Math.max(0, _xpGain * _m);
  }
  gen.xp += _xpGain;
  gen.battles++;
  if (won) gen.wins = (gen.wins || 0) + 1;
  // Your troop tiers count your generals' battles only (an AI general's win, or an AI storm that took your town, counted
  // as yours: bug list C28), each battle won once, whichever army of yours led it — if a general of yours fought in it
  // (the user, 2026-12-14: C57; a combined attack led by an army with no general counted none, a defence one an army).
  // Land battles only: an admiral's win at sea opens no tier of the land's (the user, 2026-12-14: C7).
  const mine = !gen.faction;
  if (won && mine && !isAdmiral(gen)) _troopWinOnce();
  const needed = generalXpToNext(gen.level);
  if (gen.xp >= needed && gen.level < GENERAL_MAX_LEVEL) {
    gen.level++;
    gen.xp = 0;
    if (mine) {
      grantSkillPick(gen);
      if (typeof drawMap === 'function') drawMap(); // refresh marker immediately
    } else {
      _aiPickSkill(gen);
    }
    if (mine) updateTroopTreeUnlocks(playerCampaignFactionId(), gen);
    return true;
  }
  if (mine) updateTroopTreeUnlocks(playerCampaignFactionId(), gen, { log: false });
  return false;
}

// naval-combat: admirals gain XP/levels from naval battles, INDEPENDENT of the land
// troop tree — only the admiral's own level (→ navalAdmiralBattleMods) and a NAVAL
// skill pick advance. (awardGeneralXP credits recordFactionTroopBattleWin +
// updateTroopTreeUnlocks, which wrongly upgraded land troops after a sea battle.)
function _aiAutoPickNavalSkill(adm) {
  if (!adm) return;
  if (!Array.isArray(adm.skills)) adm.skills = [];
  const tree = (typeof skillTreeForGen === 'function') ? skillTreeForGen(adm) : null;
  if (!Array.isArray(tree)) return;
  const owned = adm.skills;
  const learnable = tree.filter(n => n && owned.indexOf(n.id) < 0 && (!n.req || owned.indexOf(n.req) >= 0));
  if (!learnable.length) return;
  learnable.sort((a, b) => (a.tier || 1) - (b.tier || 1));     // fill prereqs first
  adm.skills.push(learnable[0].id);
}
function awardAdmiralXP(adm, won) {
  if (!isAdmiral(adm)) return false;
  adm.xp = (adm.xp || 0) + (won ? 2 : 1);
  adm.battles = (adm.battles || 0) + 1;
  if (won) adm.wins = (adm.wins || 0) + 1;
  const needed = (typeof generalXpToNext === 'function') ? generalXpToNext(adm.level || 1) : 20;
  if ((adm.xp || 0) >= needed && (adm.level || 1) < GENERAL_MAX_LEVEL) {
    adm.level = (adm.level || 1) + 1;
    adm.xp = 0;
    if (!adm.faction) {
      grantSkillPick(adm);                         // player admiral picks a NAVAL skill
      if (typeof drawMap === 'function') drawMap();
    } else {
      _aiAutoPickNavalSkill(adm);                  // AI admiral auto-picks from the naval tree
    }
    return true;
  }
  return false;
}
window.awardAdmiralXP = awardAdmiralXP;

// improved-ai Phase 3 (Lead): AI generals gain XP from quickBattle so they
// feed the SAME generalBattleModsForBattle power curve the player's do. The
// Rome troop-tree-unlock + faction-stat side of awardGeneralXP is player-only
// by design, so this is the bounded core (xp/battles/level) without it.
function _aiAwardGeneralXP(gen, won) {
  if (!gen) return false;
  gen.xp = (gen.xp || 0) + (won ? 2 : 1);
  gen.battles = (gen.battles || 0) + 1;
  if (won) gen.wins = (gen.wins || 0) + 1;
  const needed = (typeof generalXpToNext === 'function') ? generalXpToNext(gen.level || 1) : 20;
  if (gen.xp >= needed && (gen.level || 1) < GENERAL_MAX_LEVEL) {
    gen.level = (gen.level || 1) + 1;
    gen.xp = 0;
    _aiPickSkill(gen);
    return true;
  }
  return false;
}
if (typeof window !== 'undefined') window._aiAwardGeneralXP = _aiAwardGeneralXP;

// ── Skill tree — pick, validate, AI auto-pick ─────────────────────────────

/** The skill tree a commander draws from — naval for admirals, land otherwise. */
function skillTreeForGen(gen) {
  return (typeof isAdmiral === 'function' && isAdmiral(gen) && window.NAVAL_SKILL_TREE)
    ? window.NAVAL_SKILL_TREE : GENERAL_SKILL_TREE;
}
window.skillTreeForGen = skillTreeForGen;

/** True if gen may pick this skillId (prereq met, not already owned). */
function canPickSkill(gen, skillId) {
  if (!gen || !skillId) return false;
  const sk = gen.skills || [];
  if (sk.includes(skillId)) return false;
  const node = skillTreeForGen(gen).find(s => s.id === skillId);
  if (!node) return false;
  if (node.req && !sk.includes(node.req)) return false;
  return true;
}
window.canPickSkill = canPickSkill;

/** One more skill to choose. `pendingSkillPick` counts them: a level-up, a mission's or an event's
 *  pick that lands while another waits adds to it (it was a flag, and the second was lost). */
function grantSkillPick(gen) {
  if (!gen) return;
  gen.pendingSkillPick = (+gen.pendingSkillPick || 0) + 1;
}
window.grantSkillPick = grantSkillPick;

/** Player picks a skill for their general, spending one of his waiting picks. */
function pickSkill(genId, skillId) {
  const gen = G.generals && G.generals[genId];
  if (!gen) { II.topbar.hint('General not found.'); return false; }
  if (!(+gen.pendingSkillPick > 0)) { II.topbar.hint('No pending skill pick for ' + gen.name + '.'); return false; }
  if (!canPickSkill(gen, skillId)) { II.topbar.hint('Cannot pick that skill.'); return false; }
  if (!Array.isArray(gen.skills)) gen.skills = [];
  gen.skills.push(skillId);
  gen.pendingSkillPick = +gen.pendingSkillPick - 1;
  const node = skillTreeForGen(gen).find(s => s.id === skillId);
  log(gen.name + ' learned ' + (node ? node.name : skillId) + '.', 'go');
  refresh();
  if (II.generalsUi) II.generalsUi.refresh();
  return true;
}
window.pickSkill = pickSkill;

/** AI generals auto-pick: a land general first takes the skills on the way to the ability his character makes
 *  for (AI_GENERAL_ABILITY), then as before — offensive AI biases Warrior, defensive biases Commander, else random. */
function _aiPickSkill(gen) {
  if (!gen) return;
  if (!Array.isArray(gen.skills)) gen.skills = [];
  const fid = gen.faction || II.utils.playerKey();
  const fdata = (typeof FACTION_DATA !== 'undefined') ? FACTION_DATA[fid] : null;
  const tree = skillTreeForGen(gen);
  const A = window.AI_GENERAL_ABILITY;
  // (his own character; an admiral's his people's: engine v2's thresholds on the doctrine's aggression; none — Steady)
  const doc = (typeof AI_DOCTRINES !== 'undefined') ? AI_DOCTRINES[fid] : null, P = window.BATTLE_SIM_V2 && BATTLE_SIM_V2.ai.personas;
  const ag = doc ? (doc.identity || doc).aggression : null;   // (its identity's: the doctrine exposes only the legacy keys)
  const persona = generalCharacter(gen) || (ag == null || !P ? 'steady' : ag >= P.boldFrom ? 'bold' : ag < P.cautiousTo ? 'cautious' : 'steady');
  if (A && !(typeof isAdmiral === 'function' && isAdmiral(gen))) {
    const want = fdata && A.horseCultures.includes(fdata.culture) && persona !== 'cautious' ? A.horse : A[persona];
    const goal = tree.find(s => s.ability === want);
    if (goal && !gen.skills.includes(goal.id)) {
      const chain = [];
      for (let n = goal; n; n = n.req ? tree.find(s => s.id === n.req) : null) chain.unshift(n);
      const next = chain.find(s => canPickSkill(gen, s.id));
      if (next) { gen.skills.push(next.id); return; }
    }
  }
  // a Bold man's (an admiral's: people's) the aggressive order, after the ability's chain and for an admiral (bug list C8: it read
  // FACTION_DATA[fid].ai.doctrine, which is only true or false, so every general went the cautious way)
  const aggressive = persona === 'bold';
  const preferPaths = (typeof isAdmiral === 'function' && isAdmiral(gen))
    ? (aggressive ? ['navarch', 'pilot', 'helmsman', 'quartermaster'] : ['helmsman', 'navarch', 'quartermaster', 'pilot'])
    : (aggressive ? ['warrior', 'tactician', 'commander', 'statesman'] : ['commander', 'warrior', 'statesman', 'tactician']);
  for (const path of preferPaths) {
    const available = tree.filter(s => s.path === path && canPickSkill(gen, s.id));
    if (available.length) {
      available.sort((a, b) => a.tier - b.tier);
      gen.skills.push(available[0].id);
      return;
    }
  }
  // Fallback: any available
  const any = tree.filter(s => canPickSkill(gen, s.id));
  if (any.length) gen.skills.push(any[0].id);
}
window._aiPickSkill = _aiPickSkill;

// ── The profile (generals-ui.js draws it) ────────────────────────────────────

/** Open a commander's profile: yours, or an enemy's while his host is scouted. */
window.openGeneralProfile = function (genId) {
  if (II.generalsUi) II.generalsUi.open(genId);
};
window.closeSkillPicker = function () {
  if (II.generalsUi) II.generalsUi.close();
};

// ── Army helpers ─────────────────────────────────────────────────
// ── §8.2 ARMIES — deploy, recall, move, attack, recruit-into-army ─────────


function getArmyInRegion(regionId) {
  return Object.values(G.armies).find(a => a.locationId === regionId) || null;
}

/** Armies whose homeRegionId is this region (muster/origin — metadata only; many allowed). */
function getArmiesFromRegion(regionId) {
  if (!regionId) return [];
  return Object.values(G.armies || {}).filter(a => a && a.homeRegionId === regionId);
}
window.getArmiesFromRegion = getArmiesFromRegion;

function armyGeneral(army) {
  if (!army || !army.generalId) return null;
  return G.generals[army.generalId] || null;
}

/** Who leads an army's battle on land: its general — or, for a fleet putting its troops ashore,
 *  the general aboard who leads it (armies-aboard.js; none aboard: the landing is leaderless). The
 *  admiral commands at sea: ashore his naval skills mean nothing, and his XP is the sea's. */
function battleCommander(army) {
  if (!army) return null;
  if (typeof isNavalArmy === 'function' && isNavalArmy(army)) return II.aboard.leader(army);
  return armyGeneral(army);
}

// ── Wounds (battle engine v2's Lead, battle-engine-v2.md §16b) ──────────────
// A general wounded leading the line heals for some turns (gen.wounded, the turns left — an
// additive field: an old save has none); while he heals, the army he leads holds where it
// stands — it neither marches nor attacks (armies.js moveArmy, the AI's hosts), but fights if
// attacked. The count runs down at each end of turn after the one he was wounded in, so his army
// holds that many whole turns.
function woundTurns(gen) { return (gen && gen.wounded) || 0; }
function armyHeals(army) { return woundTurns(armyGeneral(army)) > 0; }
window.actions = window.actions || {};
actions.woundGeneral = function (genId, turns) {
  const g = G.generals && G.generals[genId];
  if (!g) return;
  g.wounded = Math.max(woundTurns(g), turns);
  g.woundFresh = true;   // the turn he was wounded in doesn't count
};
/** XP from outside a battle (an event, a reward): exactly `n`, no battle or win counted. A player's
 *  general who levels gets his skill pick, as from a battle. */
actions.giveGeneralXp = function (gen, n) {
  if (!gen || !(n > 0)) return;
  gen.xp = (gen.xp || 0) + n;
  while (gen.level < GENERAL_MAX_LEVEL && gen.xp >= generalXpToNext(gen.level)) {
    gen.xp -= generalXpToNext(gen.level);
    gen.level++;
    if (!gen.faction) grantSkillPick(gen); else _aiPickSkill(gen);
  }
  if (!gen.faction) updateTroopTreeUnlocks(playerCampaignFactionId(), gen, { log: false });
};
/** End of turn: each healing general a turn nearer whole. Returns those healed now. */
actions.healGenerals = function () {
  const healed = [];
  Object.values(G.generals || {}).forEach(g => {
    if (!woundTurns(g)) return;
    if (g.woundFresh) { delete g.woundFresh; return; }
    g.wounded--;
    if (!g.wounded) { delete g.wounded; healed.push(g); }
  });
  return healed;
};

// ── Death of his years (docs/features/generals-and-late-game.md §4–5) ──────
/** The chance he dies this season: GENERAL_AGE_DEATH's yearly chance at his age, a season's share. */
function ageDeathChance(age) {
  const T = GENERAL_AGE_DEATH;
  if (!(age >= T[0][0])) return 0;
  let r = T[T.length - 1][1];
  for (let i = 1; i < T.length; i++) {
    if (age < T[i][0]) { const [a0, r0] = T[i - 1], [a1, r1] = T[i]; r = r0 + (r1 - r0) * (age - a0) / (a1 - a0); break; }
  }
  return 1 - Math.pow(1 - r, 0.25);
}
/** End of turn: those who die of their years. Returns them. */
actions.ageDeaths = function () {
  const dead = Object.values(G.generals || {}).filter(g => { const p = ageDeathChance(generalAge(g)); return p > 0 && Math.random() < p; });
  dead.forEach(g => _dieOfAge(g));
  return dead;
};
/** He dies. A seat he held stands empty. A land army keeps a leader: a man of his staff, raised from the ranks
 *  (yours until his card is answered: his son may take it, generals.js inheritFrom); a fleet waits for an
 *  admiral. Yours: his card (events-reactions.js). An AI power's: a great one is named in the chronicle.
 *  opts.now: his card told at once, as a battle's (the debug panel's). */
function _dieOfAge(g, opts) {
  const age = generalAge(g), mine = !g.faction, army = g.armyId && G.armies[g.armyId];
  const seat = G.politics && G.politics.consuls;
  // (the Politics screen names him by his empty seat, till it is filled)
  if (seat && (seat.military === g.id || seat.civil === g.id)) seat.gone = { name: g.name, seat: seat.military === g.id ? 'military' : 'civil', turn: G.turn || 1, died: true };
  if (seat && seat.military === g.id) seat.military = null;
  if (seat && seat.civil === g.id) seat.civil = null;
  let raised = null;
  if (army && Array.isArray(army.passengerGenerals) && army.passengerGenerals.indexOf(g.id) >= 0) {
    army.passengerGenerals = army.passengerGenerals.filter(id => id !== g.id);
  } else if (army && army.generalId === g.id) {
    army.generalId = null;
    if (!isAdmiral(g)) {
      raised = mine ? createGeneral(army.homeRegionId || army.locationId) : createAiGeneralAt(army.locationId, g.faction);
      G.generals[raised.id] = raised;
      raised.armyId = army.id;
      army.generalId = raised.id;
      if (mine && army.homeRegionId) raised.homeRegionId = army.homeRegionId;
    }
  }
  if (mine) {
    log(g.name + ' has died of his years, at ' + age + '.' + (raised ? ' ' + raised.name + ' is raised from the ranks to lead his army.' : ''), 'ba');
    if (II.reactions) II.reactions.died(g, army ? army.locationId : g.homeRegionId, { age: true, armyId: army ? army.id : null, raised: raised ? raised.id : null,
      now: !!(opts && opts.now) });
  } else if ((g.level || 1) >= 5 && II.diplomacy.met(g.faction)) {
    const fd = FACTION_DATA[g.faction];
    log(g.name + ', ' + generalRank(g) + ' of ' + ((fd && fd.name) || g.faction) + ', has died of his years.', 'ev', 'world');
  }
  delete G.generals[g.id];
}
/** His son takes his place (the general dies card, random-events.js): his father's command — at sea, an admiral —
 *  his father's army when he died of his years and it stands, the man from the ranks stepping down; and one of his
 *  father's skills, three drawn for you to choose, a gift outside the tree (gen.gift). a.kin: 'brother' for a
 *  brother's (the Barcids, politics-arcs.js), kept as gen.giftKin. */
function inheritFrom(son, father, a) {
  if (!son || !father) return;
  const kin = (a && a.kin) || 'father';
  if (father.command === 'sea') son.command = 'sea';
  const army = a && a.armyId && G.armies[a.armyId];
  const acting = army && army.generalId ? G.generals[army.generalId] : null;
  if (army && (!acting || acting.id === a.raised) && (!army.faction || II.utils.isPlayerKey(army.faction))) {
    if (acting) delete G.generals[acting.id];
    army.generalId = son.id;
    son.armyId = army.id;
    if (army.homeRegionId) son.homeRegionId = army.homeRegionId;
    log(son.name + ' takes command of his father\'s ' + (isAdmiral(son) ? 'fleet' : 'army') + '.', 'go');
  }
  const tree = skillTreeForGen(son);
  const pool = (father.skills || []).filter(id => tree.some(s => s.id === id)), drawn = [];
  while (drawn.length < 3 && pool.length) drawn.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  if (!drawn.length) return;
  let taken = false;
  const take = id => {
    if (taken) return;
    taken = true;
    if (!son.skills.includes(id)) son.skills.push(id);
    son.gift = id;
    if (kin !== 'father') son.giftKin = kin;
    log(son.name + ' learned ' + tree.find(s => s.id === id).name + ' from his ' + kin + '.', 'go');
    refresh();
  };
  if (drawn.length === 1) { take(drawn[0]); return; }
  II.dialog.pick('appoint-general-modal', {
    title: 'His ' + kin.charAt(0).toUpperCase() + kin.slice(1) + '\'s Lesson', glyph: 'sol', cost: 0,
    lede: escapeHtml(son.name) + ' takes one of ' + escapeHtml(father.name) + '\'s skills.',
    rows: drawn.map(id => { const n = tree.find(s => s.id === id); return { id, tile: { glyph: n.glyph }, name: n.name, sub: escapeHtml(n.desc || ''), go: 'Take' }; }),
    onPick: id => { take(id); II.dialog.close('appoint-general-modal'); },
    onClose: () => take(drawn[0]),
  });
}

// ── Ownership ─────────────────────────────────────────────────────
// G.generals is the GLOBAL roster: AI hosts mint commanders through
// createAiGeneralAt, which stamps `faction`. The player's own generals never
// carry that field, so `!g.faction` is the ownership test.
//
// Player-facing code MUST filter through these — reading G.generals raw leaks
// enemy commanders into Roman UI and picks them for Roman events/rewards.
/** True when this general record belongs to the player. */
function isPlayerGeneral(g) { return !!(g && g.id && !g.faction); }
/** Every general the player owns (land + sea). */
function playerGenerals() {
  return Object.values((typeof G !== 'undefined' && G && G.generals) || {}).filter(isPlayerGeneral);
}
window.isPlayerGeneral = isPlayerGeneral;
window.playerGenerals  = playerGenerals;

// Find unassigned PLAYER general stationed at a region (used by deploy + sidebar).
// Must exclude AI generals: a captured region can still host an enemy commander,
// which would otherwise show up as one of yours awaiting deployment. And admirals:
// one waiting at a harbour is not the land general there (getAdmiralAtRegion is his).
function getGeneralAtRegion(regionId) {
  return playerGenerals().find(g => !g.armyId && !isAdmiral(g) && g.homeRegionId === regionId) || null;
}

/** Your generals and admirals waiting in a city no longer yours leave it for one that is: a general for a
 *  neighbour of yours, else your nearest city; an admiral for your nearest harbour, else your nearest city.
 *  actions.captureRegion runs it when a city of yours falls, the end of the turn and a load (quiet) after. */
function rehomeStrandedGenerals(quiet) {
  const pk = II.utils.playerKey();
  const mine = G.regions.filter(r => r.owner === pk);
  if (!mine.length) return;
  const nearest = (from, list) => {
    let best = null, bd = Infinity;
    list.forEach(r => {
      const d = from ? (r.fx - from.fx) ** 2 + (r.fy - from.fy) ** 2 : 0;
      if (d < bd) { bd = d; best = r; }
    });
    return best;
  };
  let moved = false;
  // an admiral at the head of a land army (deployed as its general before getGeneralAtRegion left admirals out)
  // steps down and waits at the harbour of yours nearest it
  playerGenerals().forEach(g => {
    const army = g.armyId && G.armies[g.armyId];
    if (!army || !isAdmiral(g) || isNavalArmy(army)) return;
    if (army.generalId === g.id) army.generalId = null;
    g.armyId = null;
    const to = nearest(R(army.locationId), mine.filter(r => buildingLevel(r, 'harbor') > 0)) || nearest(R(army.locationId), mine);
    if (to) g.homeRegionId = to.id;
    moved = true;
    if (!quiet) log(g.name + ' leaves the army for the fleet and waits at ' + (to ? to.name : 'port') + '.', 'wa');
  });
  playerGenerals().forEach(g => {
    if (g.armyId) return;
    const at = R(g.homeRegionId);
    if (at && at.owner === pk) return;
    const to = isAdmiral(g)
      ? nearest(at, mine.filter(r => buildingLevel(r, 'harbor') > 0)) || nearest(at, mine)
      : (at && adj(at.id).map(R).find(r => r && r.owner === pk)) || nearest(at, mine);
    if (!to) return;
    g.homeRegionId = to.id;
    moved = true;
    if (!quiet) log(g.name + (at ? ' leaves ' + at.name + ' and' : '') + ' waits at ' + to.name + '.', 'wa');
  });
  if (moved && typeof markMarkersDirty === 'function') markMarkersDirty();
}

/** Where a waiting general of yours may ride this turn: a town of yours next door, by land, as an army marches —
 *  one a turn, none while he heals. */
function generalRideTargets(g) {
  if (!isPlayerGeneral(g) || g.armyId || g.rodeTurn === (G.turn || 1) || woundTurns(g) > 0) return [];
  const pk = II.utils.playerKey();
  return adj(g.homeRegionId).map(String).filter(id => { const r = R(id); return r && !r.isSea && !isSeaZone(id) && r.owner === pk; });
}
/** A waiting general rides to a town of yours next door and waits there: its garrison is the one he raises. */
actions.rideGeneral = function (genId, toId) {
  const g = G.generals && G.generals[genId], to = R(toId), from = g && R(g.homeRegionId);
  if (!to || generalRideTargets(g).indexOf(String(toId)) < 0) return false;
  g.homeRegionId = to.id;
  g.rodeTurn = G.turn || 1;
  log(g.name + ' rides from ' + (from ? from.name : '?') + ' to ' + to.name + '.', 'go');
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  return true;
};

// ── Actions ──────────────────────────────────────────────────────

// ── The appoint picker (#appoint-general-modal) ──────────────────────────────
// A dialog (II.dialog.pick): one row per city — the map's own town in the dock's
// frame, its province and income, the garrison as the tray's cards, the verb.
// The same dialog is the Appoint Admiral picker and army-ui.js's Board a Fleet.

/** "Italia · 18 Au/turn" — a city row's second line. */
function _appointCitySub(r) {
  const prov = (PROVINCE_GROUPS[r.province] || {}).name || r.province;
  const inc = (typeof regionNetIncome === 'function') ? regionNetIncome(r) : (r.income || 0);
  return escapeHtml(prov) + ' · ' + II.dialog.ico('aureus') + inc + ' Au/turn';
}

/** What appointing a general costs: 80 gold, nothing for Tutorial mode's first (tutorial.js). */
function generalAppointCost() {
  return II.tutorial && II.tutorial.freeGeneral && II.tutorial.freeGeneral() ? 0 : 80;
}

// Open the city-picker for appointing a general.
// Called from the province header's Appoint button (not tied to a specific region).
window.openAppointModal = function() {
  const cost = generalAppointCost();
  if (G.gold < cost) { II.topbar.hint('Need ' + cost + ' Au to appoint a general.'); return; }
  const mine = G.regions.filter(r => r.owner === II.utils.playerKey());
  const eligible = mine.filter(r => II.modals.garrisonMen(r) >= 3 && !getGeneralAtRegion(r.id));
  if (!eligible.length) {
    II.topbar.hint('No eligible cities — need ≥3 troops and no current general.'); return;
  }
  // The cities you can't use this turn stay on the list, saying why.
  const off = mine.filter(r => eligible.indexOf(r) < 0).map(r => {
    const g = getGeneralAtRegion(r.id), n = II.modals.garrisonMen(r);
    return { id: r.id, tile: { town: r.id }, name: r.name, sub: _appointCitySub(r),
      off: g ? g.name + ' holds the city' : n + (n === 1 ? ' troop' : ' troops') + ' · needs 3' };
  });
  II.dialog.pick('appoint-general-modal', {
    title: 'Appoint General', glyph: 'gladii', cost,
    lede: 'Choose a city to station your general. A city needs three troops to raise one, and holds one general at a time.',
    rows: eligible.map(r => ({ id: r.id, tile: { town: r.id }, name: r.name, sub: _appointCitySub(r),
      cards: II.dialog.garrisonCards(r), go: 'Appoint' })).concat(off),
    offLabel: 'Not this turn',
    onPick: id => window.doAppointGeneral(id),
  });
};

// The men appointed a moment ago, by id: the maps bring such a one out of his town to his place (map3d-life.js comeOut,
// map-fx-moves.js) instead of having him simply there.
const _appointedAt = new Map();
const ARRIVING_MS = 3000;
const _genArriving = id => performance.now() - (_appointedAt.get(String(id)) || -Infinity) < ARRIVING_MS;

// Returns false when it refuses, so the picker stays open over the log line.
window.doAppointGeneral = function(regionId) {
  syncGeneralAndArmyIdCounters();
  const cost = generalAppointCost();
  if (G.gold < cost) { II.topbar.hint('Not enough gold.'); return false; }
  const region = R(regionId);
  if (!region) return false;
  if (getGeneralAtRegion(regionId)) {
    II.topbar.hint('A general is already stationed in ' + region.name + '.'); return false;
  }
  const gen = createGeneral(regionId);
  G.generals[gen.id] = gen;
  _appointedAt.set(String(gen.id), performance.now());
  if (cost) actions.spendGold(cost, 'appoint_general');
  log(gen.name + ' appointed in ' + region.name + '. Assign a skill when they level up.', 'go');
  II.dialog.close('appoint-general-modal');
  if (typeof jumpToGeneral === 'function') jumpToGeneral(gen.id);
  else if (typeof showGeneralDeployBar === 'function') showGeneralDeployBar(gen.id);
  refresh();
};

window.closeAppointModal = function() {
  II.dialog.close('appoint-general-modal');
};

/** The player's admiral homed (stationed) at a region, if any. */
function getAdmiralAtRegion(regionId) {
  return Object.values(G.generals || {}).find(g =>
    g && g.command === 'sea' && !g.faction && String(g.homeRegionId) === String(regionId)) || null;
}
window.getAdmiralAtRegion = getAdmiralAtRegion;

// naval-combat P2 (reworked), naval-v2.md §19: Appoint Admiral — a city-picker (the appoint-general modal) listing
// every harbour of yours. The admiral waits there, beside it, and puts to sea with the ships laid up there (built
// there, or put in) — none there yet, he waits for them. Several admirals may wait at one harbour.
window.openAppointAdmiral = function () {
  if (G.phase !== 'campaign') return;
  if ((G.gold || 0) < 80) { II.topbar.hint('Need 80 Au to appoint an admiral.'); return; }
  const eligible = G.regions.filter(r =>
    (typeof regionOwnedByPlayer === 'function' && regionOwnedByPlayer(r)) &&
    ((typeof buildingLevel === 'function') ? buildingLevel(r, 'harbor') : 0) > 0);
  const harbourName = II.flavour.building('harbor').name;
  if (!eligible.length) { II.topbar.hint('No ' + harbourName + ' of yours to post an admiral at — build one first.'); return; }
  II.dialog.pick('appoint-general-modal', {
    title: 'Appoint Admiral', glyph: 'navis', cost: 80,
    lede: 'Choose the ' + escapeHtml(harbourName) + ' your admiral waits at. He puts to sea with the warships laid up there.',
    rows: eligible.map(r => ({ id: r.id, tile: { town: r.id }, name: r.name, sub: _appointCitySub(r),
      ships: harborShipCounts(r), go: 'Appoint' })),
    onPick: id => window.doAppointAdmiral(id),
  });
};

window.doAppointAdmiral = function (regionId) {
  syncGeneralAndArmyIdCounters();
  if ((G.gold || 0) < 80) { II.topbar.hint('Not enough gold.'); return false; }
  const region = R(regionId);
  if (!region) return false;
  const adm = createAdmiral(regionId);
  G.generals[adm.id] = adm;
  _appointedAt.set(String(adm.id), performance.now());
  actions.spendGold(80, 'appoint_admiral');
  II.dialog.close('appoint-general-modal');
  const ready = (typeof harborShipCounts === 'function') ? harborShipCounts(region).total : 0;
  log(adm.name + ' appointed admiral at ' + region.name + (ready ? '. Launch a fleet to put to sea.' : '. He waits there for warships.'), 'go');
  if (ready && typeof openFleetLaunchModal === 'function') openFleetLaunchModal(regionId, adm.id);
  refresh();
};

// ── Launch Fleet modal (the admiral's "deploy from garrison") ─────────────────
window.openFleetLaunchModal = function (harborRegionId, admiralId) {
  const region = R(harborRegionId);
  if (!region) return;
  const c = (typeof harborShipCounts === 'function') ? harborShipCounts(region) : { assault: 0, missile: 0, total: 0 };
  if (c.total <= 0) { II.topbar.hint(c.mending ? 'The ships at ' + region.name + ' mend this turn; they sail from the next.' : 'No ships docked at ' + region.name + ' to launch.'); return; }
  window._launchHarborId = harborRegionId;
  window._launchAdmiralId = admiralId || ((getAdmiralAtRegion(harborRegionId) || {}).id) || null;
  const aS = document.getElementById('launch-assault'); if (aS) { aS.max = c.assault; aS.value = c.assault; }
  const mS = document.getElementById('launch-missile'); if (mS) { mS.max = c.missile; mS.value = c.missile; }
  const modal = document.getElementById('fleet-launch-modal');
  const adm = window._launchAdmiralId && G.generals[window._launchAdmiralId];
  const route = modal.querySelector('[data-dlg-route]');
  if (route) route.innerHTML = II.dialog.routeHtml(
    { k: 'From the harbour', name: region.name, tile: { town: region.id } },
    { k: 'To sea under', name: adm ? adm.name : 'no admiral', tile: adm ? { gen: adm.id } : { glyph: 'navis' } });
  const aRow = document.getElementById('launch-assault-row'); if (aRow) aRow.hidden = c.assault <= 0;
  const mRow = document.getElementById('launch-missile-row'); if (mRow) mRow.hidden = c.missile <= 0;
  II.dialog.open(modal, { label: 'Launch fleet' });
  updateFleetLaunchUI();
};
window.updateFleetLaunchUI = function () {
  const region = R(window._launchHarborId); if (!region) return;
  const c = (typeof harborShipCounts === 'function') ? harborShipCounts(region) : { assault: 0, missile: 0 };
  const a = Math.min(c.assault, parseInt(document.getElementById('launch-assault').value, 10) || 0);
  const m = Math.min(c.missile, parseInt(document.getElementById('launch-missile').value, 10) || 0);
  document.getElementById('lv-assault').textContent = a;
  document.getElementById('lv-missile').textContent = m;
  document.getElementById('lr-assault').textContent = (c.assault - a);
  document.getElementById('lr-missile').textContent = (c.missile - m);
  const b = document.getElementById('launch-confirm-btn'); if (b) b.disabled = (a + m === 0);
};
window.confirmFleetLaunch = function () {
  const a = parseInt(document.getElementById('launch-assault').value, 10) || 0;
  const m = parseInt(document.getElementById('launch-missile').value, 10) || 0;
  const harbour = window._launchHarborId, admiral = window._launchAdmiralId;
  const seas = adj(harbour).filter(isSeaZone);
  closeFleetLaunchModal();
  if (seas.length < 2) { launchFleet(harbour, admiral, a, m); return; }
  // A harbour on two seas: the fleet puts out into the one the player picks.
  II.dialog.pick('appoint-general-modal', {
    title: 'Put to Sea', glyph: 'navis', cost: 0,
    lede: 'Choose the sea the fleet sails into.',
    rows: seas.map(z => ({ id: z, tile: { glyph: 'navis' }, name: R(z).name, sub: _launchSeaSub(z), go: 'Sail' })),
    onPick: z => { launchFleet(harbour, admiral, a, m, z); },
  });
};
// Who is on that sea already: the player's fleets (a launch joins its admiral's) and the enemy's.
function _launchSeaSub(zone) {
  const pk = II.utils.playerKey();
  const here = Object.values(G.armies || {}).filter(f => f && isNavalArmy(f) && String(f.locationId) === String(zone));
  const mine = here.filter(f => f.faction === pk).length;
  const foes = here.filter(f => f.faction !== pk && typeof diploAtWar === 'function' && diploAtWar(pk, f.faction)).length;
  return [mine ? (mine === 1 ? 'your fleet' : mine + ' of your fleets') : '',
    foes ? (foes === 1 ? 'an enemy fleet' : foes + ' enemy fleets') : ''].filter(Boolean).join(' · ');
}
window.closeFleetLaunchModal = function () {
  II.dialog.close('fleet-launch-modal');
};

// Admiral battle bonus: a small level baseline + the naval skill-tree node effects,
// mapped onto the keys the naval sim reads. Quartermaster (campaign income/upkeep/
// unrest/build) is handled outside the battle. Some exotic Navarch/Pilot nodes are
// approximated as damage/enemy-morale until their bespoke mechanics land (P6).
function navalAdmiralBattleMods(adm) {
  const base = { dealMult: 1, takeMult: 1, moraleBonus: 0, enemyMorale: 0,
                 moraleFloor: 0, moraleGainPerRound: 0, statsGainPerRound: false };
  if (!isAdmiral(adm)) return base;
  const lv = adm.level || 1;
  base.dealMult *= 1 + lv * 0.015;   // small level baseline
  base.moraleBonus += lv * 2;
  const sk = adm.skills || [];
  // NAVARCH — offence. nav_t2a Boarding Master, nav_t2c Fight-to-the-Waterline and
  // nav_t3a Sink-on-Impact are real behaviours in the animated sim, not flat mults.
  if (sk.includes('nav_t1'))  base.dealMult *= 1.15;
  if (sk.includes('nav_t2b')) base.enemyMorale -= 15;
  if (sk.includes('nav_t3b')) base.dealMult *= 1.25;
  if (sk.includes('nav_t3c')) base.moraleFloor = Math.max(base.moraleFloor, 20);
  // HELMSMAN — defence / morale
  if (sk.includes('helm_t1'))  base.takeMult *= 0.85;
  if (sk.includes('helm_t2a')) base.moraleBonus += 25;
  if (sk.includes('helm_t2b')) base.moraleFloor = Math.max(base.moraleFloor, 20);
  if (sk.includes('helm_t2c')) base.moraleGainPerRound += 1;
  if (sk.includes('helm_t3a')) base.moraleGainPerRound += 2;
  if (sk.includes('helm_t3b')) base.moraleFloor = Math.max(base.moraleFloor, 100); // won't rout
  if (sk.includes('helm_t3c')) base.statsGainPerRound = true;
  // PILOT — manoeuvre. pilot_t1 is campaign movement, implemented in armies.js
  // alongside its land twin Quick March (tact_t1). The rest (Crossing the T,
  // Headland Ambush, Weather Eye, Encirclement, Ghost Fleet, Master of the Strait)
  // are behaviours of the battle itself (battle-sea-sim.js).
  return base;
}
window.navalAdmiralBattleMods = navalAdmiralBattleMods;

// Keep legacy alias for any stale HTML onclick calls
window.appointGeneral = window.openAppointModal;;

/** Why this commander can't be dismissed now, or '' — the profile's Dismiss says it too.
 *  A seated man leaves his seat to a general who no longer exists; an army locked in a
 *  siege can't be recalled (recallArmy refuses), so it would march on without him. */
function dismissBlocked(gen) {
  const c = G.politics && G.politics.consuls;
  if (c && (c.military === gen.id || c.civil === gen.id)) return 'in office';
  const army = gen.armyId && G.armies[gen.armyId];
  if (army && army.generalId === gen.id && !isAdmiral(gen)
      && typeof armyActiveSiegeCityId === 'function' && armyActiveSiegeCityId(army.id)) return 'in a siege';
  // Dismissing him disbands his army home: from land not yours that was an escape, not a march.
  if (army && army.generalId === gen.id && !isAdmiral(gen) && !regionOwnedByPlayer(R(army.locationId))) {
    return 'his ' + String(II.flavour.t('army') || 'army').toLowerCase() + ' is beyond your land';
  }
  return '';
}
window.dismissBlocked = dismissBlocked;

window.dismissGeneral = function(genId) {
  const gen = G.generals[genId];
  if (!gen) return;
  const why = dismissBlocked(gen);
  if (why) { II.topbar.hint(gen.name + ' cannot be dismissed while ' + why + '.'); return; }
  if (gen.armyId) {
    const _ar = G.armies[gen.armyId];
    if (_ar && Array.isArray(_ar.passengerGenerals) && _ar.passengerGenerals.indexOf(genId) >= 0) {
      // A passenger aboard a fleet — remove him; the fleet (and its admiral) stay.
      _ar.passengerGenerals = _ar.passengerGenerals.filter(id => id !== genId);
    } else if (isAdmiral(gen)) {
      // Dismissing an admiral leaves the fleet afloat — just vacate the command.
      if (_ar && _ar.generalId === genId) _ar.generalId = null;
    } else {
      // Dissolve army first — troops return home
      recallArmy(gen.armyId);
    }
  }
  log(gen.name + ' dismissed.', 'wa');
  delete G.generals[genId];
  refresh();
};;

// ── Formatters (level, title, initials, bust) ─────────────────────────────────

function levelToRoman(lv) {
  const n = Math.max(1, Math.min(GENERAL_MAX_LEVEL, Number(lv) || 1));
  return ['I','II','III','IV','V','VI','VII','VIII'][n - 1];
}

/** A commander's title by level band (1–2, 3–4, 5–6, 7–8): their faction's flavour `ranks`, or
 *  `seaRanks` for an admiral (default: the player's). */
function generalCommandTitle(level, fid, sea) {
  const lv = Math.max(1, Math.min(GENERAL_MAX_LEVEL, Number(level) || 1));
  return II.flavour.t(sea ? 'seaRanks' : 'ranks', fid)[Math.min(3, Math.floor((lv - 1) / 2))];
}

/** This commander's title: his faction's words, an admiral's at sea. */
function generalRank(gen) {
  return gen ? generalCommandTitle(gen.level, gen.faction, isAdmiral(gen)) : '';
}
window.generalRank = generalRank;

function initialsFromGeneralName(name) {
  if (!name || typeof name !== 'string') return 'RA';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

/** A general's portrait — a pixel bust in their faction's culture and colours, as a data
 *  URL (general-portraits.js) — or null if no general. */
function generalPortraitImageSrc(gen) {
  return II.portraits.src(gen);
}
window.generalPortraitImageSrc = generalPortraitImageSrc;

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.generals = Object.assign(II.generals || {}, {
  arriving:           _genArriving,
  character:          generalCharacter,
  createNamed:        window.createNamedGeneral,
  upgradeNamed:       window.upgradeNamedGeneral,
  appoint:            window.openAppointModal,
  doAppoint:          window.doAppointGeneral,
  appointCost:        generalAppointCost,
  closeAppointModal:  window.closeAppointModal,
  dismiss:            window.dismissGeneral,
  battleMods:         window.generalBattleModsForBattle,
  portraitImageSrc:   window.generalPortraitImageSrc,
  fromRegion:         window.getArmiesFromRegion,
  battleCommander,
  rehomeStranded:     rehomeStrandedGenerals,
  rideTargets:        generalRideTargets,
  ride:               actions.rideGeneral,
  woundTurns,
  armyHeals,
  grantPick:          grantSkillPick,
  pickSkill:          window.pickSkill,
  canPickSkill:       window.canPickSkill,
  openGeneralProfile: window.openGeneralProfile,
  closeSkillPicker:   window.closeSkillPicker,
  rank:               generalRank,
  age:                generalAge,
  entryAge:           generalEntryAge,
  setAge:             setGeneralAge,
  ageDeathChance,
  dieOfAge:           _dieOfAge,
  inheritFrom,
});
