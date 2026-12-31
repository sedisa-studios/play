// ── CAMPAIGN STARTS ──────────────────────────────────────────────────────────
// docs/features/Implemented/faction-starts.md. Puts each great power's start on the board from data-starts.js: its
// clients, its host, its ships at sea and in port, its treasury, and the wars already being fought. The player's
// faction gets what its AI would. One step for the game (intro.js startCampaign) and the campaign sandbox
// (campaign-sandbox.js), run after the towns' buildings so a dock has its Harbor. Rome's opening (opening.js) adds only
// its story.
//
// Load order: after diplomacy*.js, armies*.js and generals.js (used at runtime only).

const _START_SCALE = { easy: 0.6, normal: 1, hard: 1.3 };   // an AI's host and fleet, by difficulty

const _startScaled = (n, k) => (n > 0 ? Math.max(1, Math.round(n * k)) : 0);
const _startOwns = (fid, id) => { const r = R(id); return !!(r && !r.isSea && r.owner === fid); };

function _startArmy(id, fid, at, home, player) {
  const a = G.armies[id] = {
    id, faction: fid, homeRegionId: home, locationId: at, generalId: null,
    troops: 0, lightInf: 0, cavalry: 0, archers: 0, mercHiredThisTurn: false, units: [], ships: [],
    acted: false, _raisedOnTurn: (G && G.turn) || 1,
  };
  if (!player) a.owner = fid;
  return a;
}

/** A man of the time at its head: { general: his name, age, level } — a level past the first, a skill each. */
function _startNamed(gen, h, player) {
  if (!gen || !h.general) return;
  gen.name = h.general;
  if (h.age) setGeneralAge(gen, h.age);
  for (let n = 1; n < (h.level || 1); n++) { gen.level++; if (player) grantSkillPick(gen); else if (!h.assault && !h.missile) _aiPickSkill(gen); }
}

function _startHost(fid, h, k, player, n) {
  const id = h.id || 'army_start_' + fid + (n ? '_' + (n + 1) : '');
  if (!_startOwns(fid, h.at) || G.armies[id]) return;
  const a = _startArmy(id, fid, h.at, h.at, player);
  if (h.holds && !player) a._startHold = true;
  const gen = player ? createGeneral(h.at) : createAiGeneralAt(h.at, fid);
  if (gen) { if (player) G.generals[gen.id] = gen; gen.armyId = id; a.generalId = gen.id; _startNamed(gen, h, player); }
  [['heavy', h.heavy], ['light', h.light], ['cav', h.cav], ['arc', h.arc]]
    .forEach(([cls, n]) => addUnitsToArmy(a, cls, 1, _startScaled(n || 0, k)));
  const sp = h.special && SPECIAL_UNITS[fid];
  if (sp) addUnitsToArmy(a, sp.cls, 1, Math.min(h.special, sp.recruit.perArmy), { special: sp.id, figureCount: sp.figures });
}

function _startFleet(fid, fl, k, player, n) {
  const id = fl.id || 'army_fleet_' + fid + (n ? '_' + (n + 1) : '');
  if (G.armies[id] || (window.WATER_SHAPES && !window.WATER_SHAPES[fl.at])) return;
  // Its home port: a town of its power's on that sea, else its seat.
  const shore = adj(fl.at).map(R).find(r => r && !r.isSea && r.owner === fid) || factionCapitalRegion(fid);
  if (!shore) return;
  const a = _startArmy(id, fid, fl.at, shore.id, player);
  a.naval = true;
  ['assault', 'missile'].forEach(ty => {
    for (let i = 0; i < _startScaled(fl[ty] || 0, k); i++) {
      const node = warshipStatsFor(ty, 1, fid);
      a.ships.push({ id: 'ship_' + (_nextShipId++), type: ty, tier: node.tier, hp: node.hull, maxHp: node.hull, name: node.name });
    }
  });
  if (player) { if (II.fog) II.fog.reveal(fl.at); return; }
  const adm = createAiGeneralAt(shore.id, fid);
  if (adm) { adm.command = 'sea'; adm.armyId = id; a.generalId = adm.id; _startNamed(adm, fl, false); }
}

/** A new campaign's start, for every great power (and Sinope's ships). opts.tutorial: the player's own host and clients wait, as the tour
 *  was made: it raises the first army itself, and its first battle may be one of those peoples. */
function seedStarts(opts) {
  if (typeof CAMPAIGN_STARTS === 'undefined' || typeof G === 'undefined' || !G) return;
  const pk = II.utils.playerKey(), k = _START_SCALE[G.difficulty] || 1, list = x => (x ? [].concat(x) : []);
  for (const fid in CAMPAIGN_STARTS) {
    if (!G.regions.some(r => r && r.owner === fid)) continue;
    const s = CAMPAIGN_STARTS[fid], player = fid === pk, tour = player && !!(opts && opts.tutorial);
    if (!tour) (s.clients || []).forEach(sid => diploSeedClient(sid, fid));
    if (!tour) list(s.host).forEach((h, n) => _startHost(fid, h, player ? 1 : k, player, n));
    list(s.fleet).forEach((f, n) => _startFleet(fid, f, player ? 1 : k, player, n));
    list(s.dock).forEach(d => { if (_startOwns(fid, d.at)) seedHarbourShips(R(d.at), d); });
    if (s.treasury) {
      if (player) actions.gainGold(s.treasury, 'start_treasury');
      else G.aiGold[fid] = (G.aiGold[fid] || 0) + s.treasury;
    }
  }
  (typeof CAMPAIGN_START_WARS !== 'undefined' ? CAMPAIGN_START_WARS : []).forEach(([a, b, name]) => diploSeedWar(a, b, name));
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
}

/** A start host that keeps its post (holds: Carthage's Sicilian garrison) does so until its power is at war with a
 *  great power, then campaigns like any other (ai.js, armies-support.js). In a Rome campaign that is the Punic war.
 *  (_openingHold: the same host in a save from before 2026-11-17, placed by opening.js.) */
function startHostHolds(host) {
  if (!host || !(host._startHold || host._openingHold)) return false;
  const fid = host.faction, pk = II.utils.playerKey();
  const parties = sd => [sd.leader].concat(sd.members || []);
  const great = x => x === pk || !!II.utils.aiDoctrineFor(x);
  const atWar = diploWarsOf(fid).some(w => parties(parties(w.a).indexOf(fid) >= 0 ? w.b : w.a).some(great));
  if (atWar) { delete host._startHold; delete host._openingHold; }
  return !atWar;
}

II.starts = Object.assign(II.starts || {}, {
  seed:  seedStarts,
  holds: startHostHolds,
});
