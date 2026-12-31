// ── RANDOM EVENTS ────────────────────────────────────────────────────────────
//
// The events' engine (docs/features/events-v2.md). The events themselves are data: data-events.js,
// and each council's own (data-politics-events.js, joined by politics-events.js). One record drives
// both what its card shows and what it does: a choice's effects are read once for the card's ledger
// (_evRows) and once to apply (_evApply), so the two can't disagree.
//   • the gate        _evFails: the record's `when`, its people, the cities and the general it names
//   • the version     _evVersion: the player's people's own, over the plain base
//   • the words       _evWords: its tokens ({city}, {general}, {council} …) filled from the decision
//   • the targets     picked when it fires (_evResolve) and kept in the decision, so a reload shows the
//                     same city, the same man and the same power
//   • gold            Au, or a share of a turn's income (eventTurnIncome), fixed when it fires
//   • the roll        rollForEvent: 40% at the turn's end, a weighted pick among those that can fire
//   • the pop-up      showEventPopup, one on screen; the rest wait, and show in order of priority
//                     (`prio`: 1 crisis stages · 2 follow-ups · 3 reactions · 4 the roll and the
//                     councils · 5 notices), then the turn's dispatches
//
// External callers: endturn.js → insertTurnHeader, rollForEvent; decisions.js → the 'event' kind.
// Public: II.events.
// ─────────────────────────────────────────────────────────────────────────────

/** The PLAYER's generals. G.generals is the global roster — every AI host's
 *  commander lives in it too, so reading it raw let Roman events promote,
 *  reward or kill an ENEMY general (playtest BUG2/BUG5 root cause). */
function _pGens() {
  return (typeof playerGenerals === 'function')
    ? playerGenerals()
    : Object.values((typeof G !== 'undefined' && G && G.generals) || {}).filter(g => g && !g.faction);
}

/** The pool: the records of data-events.js, the crises' cards (data-events-crises.js), and each council's own
 *  (politics-events.js adds them). */
const EVENTS = EVENT_RECORDS.concat(typeof EVENT_CRISIS_RECORDS !== 'undefined' ? EVENT_CRISIS_RECORDS : [],
  typeof EVENT_HISTORY_RECORDS !== 'undefined' ? EVENT_HISTORY_RECORDS : [],
  typeof EVENT_SUBJECT_RECORDS !== 'undefined' ? EVENT_SUBJECT_RECORDS : [],
  typeof EVENT_218_RECORDS !== 'undefined' ? EVENT_218_RECORDS : []);
const _evRec = id => EVENTS.find(e => e.id === id) || null;

const _evOwned = () => (typeof playerRegions === 'function' ? playerRegions() : []).filter(r => r && !r.isSea);
const _evRand = a => a[Math.floor(Math.random() * a.length)];

// ── A turn's income: the scale of an event's gold ────────────────────────────

/** What a turn brings in, as the topbar shows it (income less the armies' pay), never under a
 *  third of the gross or 100 Au: so a share of it still means something on turn 60. */
function eventTurnIncome() {
  const gross = typeof calculateTotalIncome === 'function' ? calculateTotalIncome() : 0;
  const pay = typeof sumPlayerArmyUpkeepGold === 'function' ? sumPlayerArmyUpkeepGold() : 0;
  return Math.max(100, gross - pay, Math.round(gross * 0.3));
}

const _EV_PER = {
  road: () => (G && G.roadsBuilt) || 0,
  assimilated: () => _evOwned().filter(r => (r.romanization || 0) >= 25).length,
};

/** Gold in Au: a number, or { turns, per, each } against the income fixed when the event fired.
 *  Rounded to 5, never under 5. */
function _evAu(g, inc) {
  if (typeof g === 'number') return g;
  if (!g) return 0;
  const sign = (g.turns || 0) < 0 ? -1 : 1;
  const v = Math.abs((g.turns || 0) * inc) + (g.per && _EV_PER[g.per] ? (g.each || 0) * _EV_PER[g.per]() : 0);
  return sign * Math.max(5, Math.round(v / 5) * 5);
}

// ── The gate ────────────────────────────────────────────────────────────────

function _evHasFleet() {
  const pk = II.utils.playerKey();
  return Object.values((G && G.armies) || {}).some(a => a && (a.faction || pk) === pk && typeof isNavalArmy === 'function' && isNavalArmy(a)
      && Array.isArray(a.ships) && a.ships.length > 0)
    || _evOwned().some(r => Array.isArray(r.ships) && r.ships.length > 0);
}

/** A sea battle of yours won in the war record's turns (war-record.js: the last three), live or
 *  auto-resolved. */
function _evSeaWin() {
  const W = II.warRecord;   // its list is pruned only when the next battle comes in: read each one's age
  return W.battles().some(b => b.you && W.ageOf(b) <= W.SCAR_TURNS && isSeaZone(b.at) && (b.win === 'att') === II.utils.isPlayerKey(b.att));
}

function _evPoor() {
  const gross = typeof calculateTotalIncome === 'function' ? calculateTotalIncome() : 0;
  const net = gross - (typeof sumPlayerArmyUpkeepGold === 'function' ? sumPlayerArmyUpkeepGold() : 0);
  return net < 0 || (G.gold || 0) < 0.5 * Math.max(100, net);
}

/** The first of a `when`'s conditions that doesn't hold ('' when all do). The councils' events share it. */
function _evFails(w) {
  if (!w) return '';
  const turn = (G && G.turn) || 1;
  const facs = () => Object.values((G.diplomacy && G.diplomacy.factions) || {});
  if (w.any && !w.any.some(x => !_evFails(x))) return 'any';
  if (w.turnMin && turn < w.turnMin) return 'turnMin';
  if (w.war != null && facs().some(f => f && f.state === 'war') !== w.war) return 'war';
  if (w.tradePact && !facs().some(f => f && f.trade)) return 'tradePact';
  if (w.coastal && !_evOwned().some(r => regionIsCoastal(r))) return 'coastal';
  if (w.seasons && w.seasons.indexOf(SEASONS[(turn - 1) % 4]) < 0) return 'seasons';
  if (w.won && ((G.stats && G.stats.battlesWon) || 0) < w.won) return 'won';
  if (w.unrestMin && (G.unrest || 0) < w.unrestMin) return 'unrestMin';
  if (w.weMin && (G.warExhaustion || 0) < w.weMin) return 'weMin';
  const inf = k => politics.influenceOf(k);
  if (w.blocMin && Object.keys(w.blocMin).some(k => inf(k) < w.blocMin[k])) return 'blocMin';
  if (w.blocMax && Object.keys(w.blocMax).some(k => inf(k) > w.blocMax[k])) return 'blocMax';
  if (w.regionsMin && _evOwned().length < w.regionsMin) return 'regionsMin';
  if (w.provincesMin && countOwnedProvinces(II.utils.playerKey()) < w.provincesMin) return 'provincesMin';
  if (w.roadsMin && ((G.roadsBuilt || 0) < w.roadsMin)) return 'roadsMin';
  if (w.assimilated && !_evOwned().some(r => (r.romanization || 0) >= w.assimilated)) return 'assimilated';
  if (w.garrisonMin && !_evOwned().some(r => (r.troops || 0) >= w.garrisonMin)) return 'garrisonMin';
  if (w.generalsMax != null && _pGens().length > w.generalsMax) return 'generalsMax';
  if (w.seaWin && !_evSeaWin()) return 'seaWin';
  if (w.fleet && !_evHasFleet()) return 'fleet';
  if (w.poor && !_evPoor()) return 'poor';
  if (w.broke && (G.gold || 0) >= 0) return 'broke';
  return '';
}

/** Is the record for this people, at this start date (its `dates`: start-dates.js allows)? Its factions, not, cultures and module. */
function _evFor(rec, fid) {
  if (!II.startDates.allows('events', rec.id, rec.dates)) return false;
  if (rec.factions && rec.factions.indexOf(fid) < 0) return false;
  if (rec.not && rec.not.indexOf(fid) >= 0) return false;
  if (rec.cultures) {
    const fd = typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid];
    if (!fd || rec.cultures.indexOf(fd.culture) < 0) return false;
  }
  if (rec.module && !II.flavour.has(rec.module, fid)) return false;
  return true;
}

// ── The version a people reads ──────────────────────────────────────────────

const _EV_FX_KEYS = ['cost', 'gold', 'unrest', 'we', 'blocs', 'timed', 'troops', 'fort', 'income', 'resist', 'building', 'colony', 'xp', 'general', 'skill', 'ready', 'then', 'charge', 'desert', 'none'];
/** Effect keys another file adds (events-reactions.js: opinion, claim, loyalty, siege), each read for the
 *  ledger and to apply, as this file's own: { rows(v, ctx) → rows, apply(v, ctx), bar?(v, ctx) → why its answer
 *  can't be taken ('' when it can) }. */
const _EV_MORE = {};
const _evHasFx = c => !!c && (_EV_FX_KEYS.some(k => c[k] != null) || Object.keys(_EV_MORE).some(k => c[k] != null));

/** A people's version over the plain base. Its choices are its own when each has its own effects;
 *  else they are the base's, with the version's words. */
function _evVersion(rec, fid) {
  const b = rec.base || {}, v = rec.versions && rec.versions[fid];
  if (!v) return b;
  const out = Object.assign({}, b, v);
  if (Array.isArray(v.choices) && v.choices.length && v.choices.every(_evHasFx)) out.choices = v.choices;
  else if (b.choices) out.choices = b.choices.map((c, i) => {
    const o = (v.choices || [])[i] || {};
    return Object.assign({}, c, o.label ? { label: o.label } : null, o.preview ? { preview: o.preview } : null);
  });
  return out;
}

/** 'own' (its own words and effects) · 'words' (its own words, the base's effects) · 'missing' · 'n/a'.
 *  A record that only one people can draw (a council's, the Senate's) has the base as its own. */
function _evStatus(rec, fid, peoples) {
  if (!_evFor(rec, fid)) return 'n/a';
  const v = rec.versions && rec.versions[fid];
  if (!v) return (peoples || []).filter(f => _evFor(rec, f)).length === 1 ? 'own' : 'missing';
  if (rec.base && rec.base.choices) return Array.isArray(v.choices) && v.choices.length && v.choices.every(_evHasFx) ? 'own' : 'words';
  return v.fx ? 'own' : 'words';
}

// ── Targets: the city and the general it is about ───────────────────────────

const _evNb = r => adj(r.id).map(id => R(id)).filter(n => n && !n.isSea);
const _evFrontier = r => _evNb(r).some(n => !II.utils.isPlayerKey(n.owner));
const _evByTroops = a => a.slice().sort((x, y) => (y.troops || 0) - (x.troops || 0));
const _evByIncome = a => a.slice().sort((x, y) => (y.income || 0) - (x.income || 0));
/** Each kind's candidates, best first; a random kind picks among them. */
const _EV_CITIES = {
  random:    () => _evOwned(),
  border:    () => _evOwned().filter(r => _evNb(r).some(n => isIndependentOwner(n.owner))),
  frontier:  () => _evOwned().filter(_evFrontier),
  outlying:  () => { const seat = factionCapitalRegion(II.utils.playerKey()); return _evOwned().filter(r => r !== seat && _evFrontier(r)); },
  wallable:  () => _evOwned().filter(r => (r.fort || 0) < 3 && _evFrontier(r)),
  fortified: () => _evOwned().filter(r => (r.fort || 0) > 0),
  largest:   () => _evByTroops(_evOwned()).slice(0, 1),
  largest2:  () => _evByTroops(_evOwned()).slice(0, 2),
  richest:   () => _evByIncome(_evOwned()).slice(0, 1),
  poorest:   () => _evByIncome(_evOwned()).reverse().slice(0, 1),
  port:      () => _evByIncome(_evOwned().filter(r => regionIsCoastal(r))).slice(0, 1),
  built:     () => _evOwned().filter(r => Object.keys(r.buildings || {}).some(id => BUILDING_CATALOG[id] && buildingLevel(r, id) > 0 && !II.province.buildingRepairing(r, id))),
  all:       () => _evOwned(),
  capital:   () => { const c = provinceCapital(playerHomeProvinceKey()); return c && II.utils.isPlayerKey(c.owner) ? [c] : []; },
  // Cities not yours (events-v2.md §8.1). A rising's come in its args (a.risen); without them (a preview,
  // the debug panel), a town beside your land stands in.
  risen:     () => _evNotMine(),
  lost:      () => _evNotMine(),
  // A reaction's (events-reactions.js): the town of the moment, besieged or lost, in its args; without them
  // (a preview), a town beside your land stands in.
  moment:    () => _evNotMine(),
  // A crisis's (events-crises.js, events-v2.md §10.5): the most restless (the Revolt map mode's risk, the least
  // assimilated first) and the hungriest (besieged, then blockaded, then the most people with no granary at work),
  // never the capital; and the crisis's own town, in its args (else picked as the crisis picks it).
  restless:  () => _evNotSeat().sort((x, y) => (_evRisk(y) - _evRisk(x)) || ((x.romanization || 0) - (y.romanization || 0))),
  hungriest: () => _evNotSeat().sort((x, y) => _evHunger(y) - _evHunger(x) || (y.population || 0) - (x.population || 0)),
  crisis:    () => (II.crises ? II.crises.townCandidates() : _evOwned()),
  // Where veterans settle and a Colonia is founded (`colony`): a frontier town without one, else any town without one
  // but the capital, else a frontier town (the veterans go, no Colonia).
  settle:    () => { const o = _EV_CITIES.outlying(), free = o.filter(r => !r._romzColoniaBonus), any = _evNotSeat().filter(r => !r._romzColoniaBonus);
    return free.length ? free : any.length ? any : o; },
  // The Conquered Pay's (events-v2.md §11.1): the towns most taken to your ways (25 and over), the most first; the
  // Road Pays's: your towns a road runs through, the richest first.
  assimilated: () => _evOwned().filter(r => (r.romanization || 0) >= 25).sort((x, y) => (y.romanization || 0) - (x.romanization || 0)),
  road:      () => _evByIncome(_evOwned().filter(r => r.road)),
  // The Frontier Burns' (§11.1): a town beside a tribe, so the raiders have a name; else any frontier town
  raided:    () => {
    const tribal = n => isIndependentOwner(n.owner) && FACTION_DATA[n.owner] && EVENT_RAIDERS.tribal.indexOf(FACTION_DATA[n.owner].culture) >= 0;
    const t = _evOwned().filter(r => _evNb(r).some(tribal)), b = _EV_CITIES.border();
    return t.length ? t : b.length ? b : _EV_CITIES.frontier();
  },
};
const _evNotMine = () => G.regions.filter(r => r && !r.isSea && !II.utils.isPlayerKey(r.owner) && _evNb(r).some(n => II.utils.isPlayerKey(n.owner)));
const _evNotSeat = () => { const seat = factionCapitalRegion(II.utils.playerKey()); return _evOwned().filter(r => r !== seat); };
const _evRisk = r => (typeof regionRevoltRisk === 'function' ? regionRevoltRisk(r) : 0);
const _evHunger = r => (G.sieges && G.sieges[r.id] ? 4 : 0) + (typeof regionBlockaded === 'function' && regionBlockaded(r) ? 2 : 0)
  + (II.province.workingBuildings(r).granary ? 0 : 1);
const _EV_RANDOM = { random: 1, raided: 1, border: 1, frontier: 1, outlying: 1, wallable: 1, fortified: 1, built: 1, lost: 1, moment: 1, settle: 1 };
const _EV_MANY = { largest2: 1, all: 1, beside: 1, province: 1 };
/** Why a choice can't be taken when its city isn't there. */
const _EV_NO_CITY = { raided: 'no frontier', road: 'no road', assimilated: 'no town taken to your ways', settle: 'no frontier town', wallable: 'every frontier wall at its height', port: 'no port', border: 'no border', frontier: 'no frontier', outlying: 'no frontier town', fortified: 'no walls', built: 'no buildings', beside: 'no town of yours beside it' };

/** The power it is about (`neighbour`), by kind: a great power still on the map whose land touches
 *  yours ('border'), one you have met ('met'), or one you haven't ('unmet'). */
const _evAlive = () => II.utils.aiGreatPowerKeys().filter(f => G.regions.some(r => r && !r.isSea && r.owner === f));
const _evPowerMet = f => { const d = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[f]; return !d || d.contact !== false; };
const _EV_POWERS = {
  border: () => { const by = new Set(); _evOwned().forEach(r => _evNb(r).forEach(n => by.add(n.owner))); return _evAlive().filter(f => by.has(f)); },
  met:    () => _evAlive().filter(_evPowerMet),
  unmet:  () => _evAlive().filter(f => !_evPowerMet(f)),
  // Eyes in the Field's (events-v2.md §11.1): a power on your border, else one at war with you
  // (one with a land army out first: there is a host to report on)
  watch:  () => {
    const b = _EV_POWERS.border(), L = b.length ? b : _evAlive().filter(f => typeof diploAtWar === 'function' && diploAtWar(II.utils.playerKey(), f));
    const armed = L.filter(f => Object.values(G.armies || {}).some(x => x && x.faction === f && !(typeof isNavalArmy === 'function' && isNavalArmy(x))));
    return armed.length ? armed : L;
  },
  moment: () => _evAlive(),   // a reaction's power is in its args (any people that holds a town); this stands in
  crisis: () => [],           // a crisis's: the one its way out names, in its args, or none (events-crises.js)
  // Dominion of the Seas' (§11.1): the power you last beat at sea, in the war record's turns, while it holds a town
  beaten: () => {
    const W = II.warRecord, b = W.battles().filter(x => x.you && W.ageOf(x) <= W.SCAR_TURNS && isSeaZone(x.at)
      && (x.win === 'att') === II.utils.isPlayerKey(x.att)).pop();
    const f = b && (II.utils.isPlayerKey(b.att) ? b.def : b.att);
    return f && G.regions.some(r => r && !r.isSea && r.owner === f) ? [f] : [];
  },
};

const _EV_MEN = {
  senior: g => (g.level || 1) >= 2,
  proud:  g => (g.level || 1) >= 3 && (g.battles || 0) >= 5,
  moment: () => true,
  // The Hard March's (§11.1): a general whose army stands outside your land
  field:  g => { const a = g.armyId && G.armies[g.armyId], at = a && R(a.locationId); return !!at && !at.isSea && !II.utils.isPlayerKey(at.owner); },
  // a historical moment's: one with a land army (picked nearest the card's town: the army wintering in Capua)
  army:   g => { const a = g.armyId && G.armies[g.armyId]; return !!a && !(typeof isNavalArmy === 'function' && isNavalArmy(a)); },
  // the one Hannibal: Carthage's own, or Pontus's guest (data-events-218.js)
  hannibal: g => g.name === 'Hannibal Barca',
};
/** A reaction's man (events-reactions.js): the one in its args, alive, or the copy kept of one who died. */
const _evDead = a => (a && a.dead && a.dead.id === a.man ? a.dead : null);
/** Steps by land from one region to another (at most 12; farther, 99). */
function _evHops(from, to) {
  if (String(from) === String(to)) return 0;
  const seen = new Set([String(from)]); let ring = [from];
  for (let d = 1; d <= 12 && ring.length; d++) {
    const next = [];
    for (const id of ring) for (const n of adj(id)) {
      if (String(n) === String(to)) return d;
      const r = R(n); if (r && !r.isSea && !seen.has(String(n))) { seen.add(String(n)); next.push(n); }
    }
    ring = next;
  }
  return 99;
}
/** The man of that kind, the highest first; near a town (a historical moment's: the Guide's army at Edessa), the
 *  nearest to it first. */
function _evPickMan(kind, near) {
  const at = g => { const a = g.armyId && G.armies[g.armyId]; return a ? _evHops(a.locationId, near) : 99; };
  return _pGens().filter(g => g.command !== 'sea' && _EV_MEN[kind](g))
    .sort((x, y) => (near ? at(x) - at(y) : 0) || (y.level || 1) - (x.level || 1))[0] || null;
}

/** The kinds of city a version names: `need` (the record's place, a notice's) and `opt` (a choice's: a
 *  missing one bars that choice). `own`: only what the choice itself names — the record's province is picked
 *  for its effects and endings, never a bar (a risen town's province may hold no town of yours). */
function _evKinds(rec, ver, own) {
  const need = new Set(), opt = new Set();
  if (rec.place) need.add(rec.place);
  if (rec.place && !own) opt.add('province');   // its province's towns, for an effect or a goal's ending on every town of it
  const scan = (c, set) => {
    if (!c) return;
    [].concat(c.troops || []).forEach(t => set.add(t.at || rec.place || 'random'));
    ['fort', 'income', 'resist', 'building', 'colony', 'hire'].forEach(k => { if (c[k]) set.add(c[k].at || rec.place || 'random'); });
    if (c.general === 'new' || c.general === 'new2') set.add(c.at || 'random');
    if (c.general === 'son') set.add('capital');
  };
  scan(ver.fx, need);
  (ver.choices || []).forEach(c => scan(c, opt));
  scan(ver.fxWay, opt);                      // a crisis's relieved card, when its way out ended it
  if (ver.noMan) scan(ver.noMan.fx, opt);    // a card whose man is optional, with none
  return { need, opt };
}

/** Pick (or keep) the event's cities, its man, its power and its income into the decision's args: each
 *  kept while it still stands, picked again when it doesn't. What it lacks to stand ('' when nothing):
 *  a city, a man or a power it needs isn't there. `dry` only asks: no pick, no roll of the dice.
 *  A follow-up's (a.keep, events-v2.md §7.2) are its parent's: kept, or gone — never picked again. */
function _evLack(rec, ver, a, dry) {
  a.t = a.t || {};
  rec = _evAs(rec, a.as || II.utils.playerKey());
  const kept = k => Array.isArray(a.keep) && a.keep.indexOf(k) >= 0;
  const mine = id => [].concat(id).every(x => { const r = R(x); return r && II.utils.isPlayerKey(r.owner); });
  // A city still stands for its kind: yours; a risen town while it isn't; a charge's lost city, a moment's and a
  // crisis's town whoever holds it (a crisis's ending tells of the town that rose).
  const stands = (kind, id) => kind === 'risen' ? !!R(id) && !mine(id) : kind === 'lost' || kind === 'moment' || kind === 'crisis' ? !!R(id) : mine(id);
  const pick = kind => {
    if (kind === 'province') {   // follows the place, taken anew: every town of yours in its province (it among them)
      if (dry) return true;
      const at = rec.place && a.t[rec.place] && R([].concat(a.t[rec.place])[0]);
      return (a.t.province = at ? _evOwned().filter(r => r.province === at.province).map(r => r.id) : []);
    }
    if (kind === 'beside') {   // follows the place, taken anew: your cities beside it (there may be none)
      if (dry) return true;
      const at = rec.place && a.t[rec.place] && R([].concat(a.t[rec.place])[0]);
      return (a.t.beside = at ? _evNb(at).filter(n => II.utils.isPlayerKey(n.owner)).map(n => n.id) : []);
    }
    if (a.t[kind] && stands(kind, a.t[kind])) return a.t[kind];
    if (kept(kind)) { if (!dry) a.t[kind] = null; return null; }
    // The turn's risen towns, the one that mattered most first (events-charges.js ranks them).
    // (a kind may be a town's id — the historical moments' Athens — that town while it is yours)
    const byId = !_EV_CITIES[kind] && R(kind) && !R(kind).isSea ? R(kind) : null;
    // (or 'in:<province>' — the historical moments' "a town in Lusitania": your richest town there)
    const inProv = /^in:/.test(kind) ? kind.slice(3) : null;
    const c = kind === 'risen' && Array.isArray(a.risen) ? a.risen.map(id => R(id)).filter(r => r && !mine(r.id))
      : byId ? (mine(byId.id) ? [byId] : []) : inProv ? _evByIncome(_evOwned().filter(r => r.province === inProv))
      : (_EV_CITIES[kind] || _EV_CITIES.random)();
    if (dry) return c.length > 0;
    a.t[kind] = !c.length ? null : _EV_MANY[kind] ? c.map(r => r.id) : _EV_RANDOM[kind] ? _evRand(c).id : c[0].id;
    return a.t[kind];
  };
  let lack = '';   // the first thing missing; the rest is still picked (a preview shows all it can)
  const k = _evKinds(rec, ver);
  for (const kind of k.need) if (!pick(kind)) lack = lack || 'no city for it';
  k.opt.forEach(pick);
  if (rec.man === 'moment') {
    // A reaction's man is the moment's, or none (an army without a general): never another picked; one who
    // has died since stands only as the copy a death keeps.
    const g = a.man && G.generals[a.man];
    if (a.man && !(g && (!g.faction || II.utils.isPlayerKey(g.faction))) && !_evDead(a)) lack = lack || 'no general for it';
  } else if (rec.man) {
    const g = a.man && G.generals[a.man];
    if (!(g && !g.faction && _EV_MEN[rec.man](g))) {
      const m = !kept('man') && _evPickMan(rec.man, rec.beat && rec.place && a.t[rec.place] ? [].concat(a.t[rec.place])[0] : null);
      if (m) a.man = m.id; else if (!rec.manOptional) lack = lack || 'no general for it';
    }
  }
  if (rec.neighbour === 'crisis') {
    // a crisis's power: the one in its args, or none — it never holds a card back
  } else if (rec.neighbour === 'moment' && a.n) {
    // A reaction's power: whoever it was (a minor that took yours as well; one beaten out of its last town is
    // still named, and what would reach it reaches nothing).
    if (typeof FACTION_DATA === 'undefined' || !FACTION_DATA[a.n]) lack = lack || 'no power for it';
  } else if (rec.neighbour) {
    const c = (_EV_POWERS[rec.neighbour] || _EV_POWERS.met)();
    if (!(a.n && c.indexOf(a.n) >= 0)) {
      if (!c.length || kept('n')) lack = lack || 'no power for it';
      else if (!dry) a.n = _evRand(c);
    }
  }
  if (rec.on === 'siege' && II.reactions && II.reactions.siegeOn && !II.reactions.siegeOn(a)) lack = lack || 'the siege is over';
  // a lost town's card held a turn (decisions.js) lapses once you have it back, as a moment waiting does (events-reactions.js _stands)
  if (rec.on === 'lost' && a.t.moment && mine(a.t.moment)) lack = lack || 'the town is yours again';
  if (rec.subject && II.subjectEvents) lack = lack || II.subjectEvents.lack(rec, a, dry);   // a subject's (events-subjects.js)
  if (!(a.inc > 0)) a.inc = eventTurnIncome();
  return lack;
}
const _evResolve = (rec, ver, a, dry) => !_evLack(rec, ver, a, dry);
/** The record as a people reads it: its version's own gate and place (`when`, `place`: Egypt's thaw in Autumn,
 *  Parthia's trade by caravan, events-v2.md §11.9 8) over the record's; with `manFor`, a people not named has no man
 *  on the card (no pick, no bust). */
function _evAs(rec, fid) {
  const v = rec.versions && rec.versions[fid];
  let out = v && (v.when || v.place) ? Object.assign({}, rec, v.when ? { when: v.when } : null, v.place ? { place: v.place } : null) : rec;
  if (out.manFor && out.manFor.indexOf(fid) < 0) out = Object.assign({}, out, { man: null });
  return out;
}

/** A follow-up's args from its parent's (events-v2.md §7.2): the parent's city as its own place, the
 *  parent's man and power, each kept or gone (a.keep). Not the income: it is taken anew when it fires. */
function _evCarry(parent, a, fu) {
  const out = { t: {}, keep: [] };
  const city = parent.place && a.t && a.t[parent.place];
  if (fu.place && city && !_EV_MANY[fu.place]) { out.t[fu.place] = city; out.keep.push(fu.place); }
  if (fu.man && a.man) { out.man = a.man; out.keep.push('man'); }
  if ((fu.neighbour || fu.power) && a.n) { out.n = a.n; out.keep.push('n'); }   // (a historical moment's follow-up: its parent's power)
  if (a.raiders) out.raiders = a.raiders;   // the raiders' name, as the parent gave it (events-catalogue.js)
  return out;
}

const _evCities = (kind, a) => [].concat((a.t && a.t[kind]) || []).map(id => R(id)).filter(Boolean);
/** The cities an effect is about, as words: "Capua", "Capua and Neapolis", "Ancona, Capua and Neapolis". */
const _evWhere = (kind, a) => {
  if (kind === 'all') return 'Every city you hold';
  if (kind === 'province') { const c = _evCities(kind, a); return c.length > 1 ? 'Every town of yours in ' + _evProvince(c[0]) : c.length ? c[0].name : ''; }
  const n = _evCities(kind, a).map(r => r.name);
  return n.length > 2 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n.join(' and ');
};
const _evProvince = r => (r && typeof PROVINCE_GROUPS !== 'undefined' && PROVINCE_GROUPS[r.province] && PROVINCE_GROUPS[r.province].name) || '';

// ── Words: the tokens (events-v2.md §6.1) ───────────────────────────────────
// Any text of a record or a version may hold {city} (its place), {province} (the place's), {capital},
// {general} (its man), {neighbour} (its power), {people}, {adj}, and any word of the people's flavour
// by its key ({council}, {army}, {seers}, {assimilation.noun} …). A capital first letter capitalises
// the word: {Council} 'The Senate'. Filled from the decision's args, so a reload reads the same.

const _EV_TOKEN = /\{([A-Za-z][\w.]*)\}/g;
const _EV_TEXT = ['eyebrow', 'title', 'latin', 'short', 'body', 'byWay'];
/** What a token says when it can't be filled: the card never shows a brace (the gap check lists it). */
const _EV_TOKEN_ELSE = { city: 'one of your cities', province: 'one of your provinces', general: 'your general', neighbour: 'a neighbouring power' };

/** Tokens another file adds (events-catalogue.js: {raiders}): { fits(rec, fid), word(rec, a, fid, at) }. */
const _EV_TOKENS_MORE = {};
/** Can this record fill this token for this people? The gap check's question, asked of the record. */
function _evTokenFits(key, rec, fid) {
  if (_EV_TOKENS_MORE[key]) return _EV_TOKENS_MORE[key].fits(rec, fid);
  if (key === 'city' || key === 'province') return !!rec.place;
  if (key === 'count') return rec.place === 'risen';
  if (key === 'general') return !!rec.man;
  if (key === 'neighbour') return !!rec.neighbour;
  if (key === 'capital' || key === 'people' || key === 'adj') return true;
  return typeof II.flavour.t(key, fid) === 'string';
}

/** A token's words for this event and people, or null. */
function _evToken(key, rec, a, fid) {
  if (!_evTokenFits(key, rec, fid)) return null;
  const at = rec.place && _evCities(rec.place, a)[0];
  const man = (a.man && G.generals[a.man]) || _evDead(a);
  if (_EV_TOKENS_MORE[key]) return _EV_TOKENS_MORE[key].word(rec, a, fid, at || null);
  switch (key) {
    case 'city':      return at ? at.name : null;
    case 'province':  return _evProvince(at) || null;
    case 'capital':   return II.flavour.playerCapitalName();
    case 'general':   return man ? man.name : null;
    case 'neighbour': return a.n && FACTION_DATA[a.n] ? FACTION_DATA[a.n].name : null;
    case 'people':    return (FACTION_DATA[fid] && FACTION_DATA[fid].name) || null;
    case 'adj':       return II.flavour.adj('', fid);
    case 'count':     { const n = _evRisenNow(a).length; return n > 1 ? _EV_COUNT[n] || String(n) : null; }
  }
  return II.flavour.t(key, fid);
}
const _EV_COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
/** A rising's towns still not yours (a.risen, events-charges.js). */
const _evRisenNow = a => (a.risen || []).map(id => R(id)).filter(r => r && !II.utils.isPlayerKey(r.owner));

const _evLow = k => k.charAt(0).toLowerCase() + k.slice(1);
function _evFill(s, rec, a, fid) {
  if (typeof s !== 'string' || s.indexOf('{') < 0) return s;
  return s.replace(_EV_TOKEN, (m, k, off) => {
    const low = _evLow(k);
    let v = String(_evToken(low, rec, a, fid) || _EV_TOKEN_ELSE[low] || low.replace(/\./g, ' '));
    // a power's name takes its article in a sentence (the Seleucid Empire, the Bosporan Kingdom), a capital where one begins
    if (low === 'neighbour' && a.n) {
      v = _diploThe(v, a.n);
      if (/(^|[.!?:]["”]?\s+|["“])$/.test(s.slice(0, off))) v = v.charAt(0).toUpperCase() + v.slice(1);
    }
    return low === k ? v : v.charAt(0).toUpperCase() + v.slice(1);
  }).replace(/(\bthe [A-Z]\w*ans)(['’])s\b/gi, '$1$2');   // (the Colchians' herds)
}

/** A version's words with their tokens filled for this event, its choices' labels and previews too. */
function _evWords(ver, rec, a, fid) {
  const out = Object.assign({}, ver);
  if (rec.place === 'risen' && _evRisenNow(a).length > 1) {   // several towns: the title (and subtitle) for them
    if (ver.titleMany) out.title = ver.titleMany;
    if (ver.latinMany) out.latin = ver.latinMany;
  }
  if (a.capital && ver.capital) Object.assign(out, ver.capital);   // the town lost is your capital (events-reactions.js)
  if (a.ofAge && ver.ofAge) Object.assign(out, ver.ofAge);         // the man died of his years, not in battle (generals.js)
  if (ver.noMan) out.noMan = Object.assign({}, ver.noMan, ver.noMan.body ? { body: _evFill(ver.noMan.body, rec, a, fid) } : null,
    ver.noMan.title ? { title: _evFill(ver.noMan.title, rec, a, fid) } : null);
  _EV_TEXT.forEach(k => { if (out[k]) out[k] = _evFill(out[k], rec, a, fid); });
  if (ver.choices) out.choices = ver.choices.map(c => Object.assign({}, c, { label: _evFill(c.label, rec, a, fid), preview: _evFill(c.preview, rec, a, fid) }));
  return out;
}

/** The tokens a people's version holds that its record can't fill (the gap check's). */
function _evTokenGaps(rec, fid) {
  const ver = _evVersion(rec, fid), bad = new Set();
  const texts = _EV_TEXT.map(k => ver[k]).concat(ver.titleMany || [], ver.latinMany || []);
  (ver.choices || []).forEach(c => texts.push(c.label, c.preview));
  texts.forEach(s => String(s || '').replace(_EV_TOKEN, (m, k) => { if (!_evTokenFits(_evLow(k), rec, fid)) bad.add(m); return m; }));
  return [...bad];
}

// ── Its picture (events-v2.md §6.4) ─────────────────────────────────────────

/** The picture a people sees: a version's own (`pic`), else by the record's level — level 1 is
 *  `<event>`, levels 2 and 3 `<event>-<people>`. Null with no level. */
function _evArtId(rec, fid) {
  const v = rec.versions && rec.versions[fid];
  if (v && v.pic) return v.pic;
  const lv = rec.art && rec.art.level, base = (rec.art && rec.art.of) || rec.id;   // `of`: another record's pictures
  const own = !lv ? null : lv === 1 ? base : base + '-' + fid;
  return rec.art && rec.art.stand && !_evArt(own) ? rec.art.stand : own;   // `stand`: another card's picture until its own is made
}
/** The baked picture (data-event-art.js), or null. */
const _evArt = id => (id && typeof EVENT_ART !== 'undefined' && EVENT_ART[id]) || null;
/** A baked picture's file, and whether it is painted (drawn smooth) or pixel (drawn pixelated): the table says which
 *  (event-art-painted.md §2). */
const _evArtPainted = id => _evArt(id) === 'webp';
const _evArtSrc = id => 'img/events/' + id + (_evArtPainted(id) ? '.webp' : '.png');

// ── Effects: one table, read for the ledger and to apply ────────────────────

function _evBlocLabel(k) {
  const t = window.politics && politics.factionTable ? politics.factionTable() : {};
  return (t[k] && t[k].label) || k;
}

const _evBldTop = id => BUILDING_CATALOG[id].maxLevel || BUILDING_CATALOG[id].tiers.length;
/** The building a `building` effect moves in a city: the one it names (when built and at work), else its
 *  best — the most built into, or for a gain the most that can still rise. Null when there is none. */
function _evBuilding(r, t) {
  const lv = id => buildingLevel(r, id);
  const fits = id => BUILDING_CATALOG[id] && lv(id) > 0 && (t.n < 0 ? !II.province.buildingRepairing(r, id) : lv(id) < _evBldTop(id));
  if (t.id) return fits(t.id) ? t.id : null;
  const worth = id => BUILDING_CATALOG[id].tiers.slice(0, lv(id)).reduce((s, x) => s + (x.cost || 0), 0);
  return Object.keys(BUILDING_CATALOG).filter(fits).sort((x, y) => worth(y) - worth(x))[0] || null;   // a tie: the catalog's order
}
/** What a `building` effect does in a city, as actions.shiftBuilding will: its building, the change in level
 *  (never under 1, never over the top), and whether the fall puts it out for repair for the turn instead. */
function _evBldHit(r, t) {
  const id = _evBuilding(r, t);
  if (!id) return null;
  const lv = buildingLevel(r, id), to = Math.max(1, Math.min(_evBldTop(id), lv + t.n));
  return { id, n: to - lv, out: lv + t.n < 1 };
}

/** What a garrison, walls, income, resistance or building change does to these cities, after its floors
 *  and caps (a garrison keeps 1 man, walls 0–3, income 5 Au, resistance 0–100, a building 1 to its top):
 *  the card says what will happen, not what was asked. */
/** Units by the realm's size (the historical events, historical-events.md §4.1): one per `each` towns held, within
 *  min–max; else `n`. A town's income by a share of a turn's (`share`), else `n` Au. */
const _evTroopsN = t => (t.each ? Math.max(t.min || 1, Math.min(t.max || 99, Math.round(_evOwned().length / t.each))) : t.n);
const _evIncomeN = t => (t.share != null ? Math.sign(t.share) * Math.max(1, Math.round(Math.abs(t.share) * eventTurnIncome())) : t.n);
const _EV_STEP = {
  troops:  (r, t) => _evTroopsN(t) > 0 && t.each ? _evTroopsN(t)
    : t.unit === 'cavalry' ? Math.max(0, (r.cavalry || 0) + t.n) - (r.cavalry || 0)
    : t.unit === 'light foot' ? Math.max(0, (r.lightInf || 0) + t.n) - (r.lightInf || 0)
    // a loss leaves one man, but never adds one (bug list C36: a town with none gained a man)
    : t.n < 0 ? Math.max(Math.min(r.troops || 0, 1), (r.troops || 0) + t.n) - (r.troops || 0)
    : t.cap ? Math.max(0, Math.min((r.troops || 0) + t.n, r.troopCap || 12) - (r.troops || 0)) : t.n,
  fort:    (r, t) => Math.max(0, Math.min(3, (r.fort || 0) + t.n)) - (r.fort || 0),
  // a cut stops at 5 Au, and a town already under 5 is not raised by it (C36), nor a gain topped up to 5
  income:  (r, t) => Math.max(Math.min(r.income || 0, 5), (r.income || 0) + _evIncomeN(t)) - (r.income || 0),
  resist:  (r, t) => Math.max(0, Math.min(100, (r.resistance || 0) + (t.n || 0))) - (r.resistance || 0),
  building: (r, t) => { const h = _evBldHit(r, t); return h ? h.n : 0; },
};
const _evStep = (kind, t, cities) => cities.reduce((s, r) => s + _EV_STEP[kind](r, t), 0);

/** A choice's blocs: `port` and `inland` are the blocs moved when the record's town is a port, or isn't
 *  (events-v2-e4-words.md: Carthage's and Pontus's towns); the rest always. */
function _evBlocs(b, ctx) {
  if (!b || !(b.port || b.inland)) return b || {};
  const r = _evCities(ctx.rec.place || 'random', ctx.a)[0], out = Object.assign({}, b);
  delete out.port; delete out.inland;
  return Object.assign(out, (r && regionIsCoastal(r) ? b.port : b.inland) || {});
}

/** The ledger rows of a choice's (or a notice's) effects. */
function _evRows(c, ctx) {
  const { rec, a } = ctx, rows = [];
  if (!c) return rows;
  const man = a.man && G.generals[a.man];
  const at = x => x || rec.place || 'random';
  if (c.none) rows.push({ type: 'none', params: {} });
  if (c.gold) rows.push({ type: 'gold_flat', params: { amount: _evAu(c.gold, a.inc) } });
  if (c.unrest) rows.push({ type: 'unrest_delta', params: { amount: c.unrest } });
  if (c.we) rows.push({ type: 'war_exhaustion_delta', params: { amount: c.we } });
  const blocs = _evBlocs(c.blocs, ctx);
  Object.keys(blocs).forEach(k => rows.push({ type: 'influence_delta', params: { label: _evBlocLabel(k), amount: blocs[k] } }));
  const city = (kind, t, type, extra) => {
    const n = _evStep(kind, t, _evCities(at(t.at), a));
    if (n) rows.push({ type, params: Object.assign({ amount: n, where: _evWhere(at(t.at), a) + (extra || '') }, kind === 'troops' ? { unit: t.unit } : null) });
  };
  [].concat(c.troops || []).forEach(t => city('troops', t, 'troops_delta'));
  if (c.fort) city('fort', c.fort, 'fort_delta');
  if (c.income) city('income', c.income, 'income_delta', ' — for good');
  if (c.resist) city('resist', c.resist, 'resist_delta');
  if (c.resist && c.resist.lasting) rows.push({ type: 'stat', params: { group: _evWhere(at(c.resist.at), a), glyph: 'hora',   // resistance v2: for good
    name: 'Lasting resistance', value: (c.resist.lasting > 0 ? '+' : '−') + Math.abs(c.resist.lasting) + ' · for good', tone: c.resist.lasting > 0 ? 'bad' : 'good' } });
  if (c.building) {   // its row names the building when it is one city's
    const t = c.building, cs = _evCities(at(t.at), a), hits = cs.map(r => _evBldHit(r, t)).filter(Boolean);
    const n = hits.reduce((x, h) => x + h.n, 0), out = hits.filter(h => h.out).length, one = cs.length === 1 && hits[0] ? hits[0].id : null;
    if (n || out) rows.push({ type: 'building_delta', params: { amount: n, out, tone: out ? 'bad' : '', where: _evWhere(at(t.at), a),
      id: one || '', label: one ? II.flavour.building(one).name : 'Buildings' } });
  }
  if (c.colony) _evCities(at(c.colony.at), a).filter(r => !r._romzColoniaBonus).forEach(r =>   // a town that has one already: nothing
    rows.push({ type: 'stat', params: { group: r.name, glyph: 'colonia', name: II.flavour.t('colony'), value: 'founded', tone: 'good' } }));
  if (c.xp) rows.push({ type: 'general_xp', params: { amount: c.xp, where: man ? man.name : '' } });
  // a son comes at the capital, or to his father's army when the old man died of his years and it stands; with one
  // of his father's skills when he had any (generals.js inheritFrom)
  const sonArmy = c.general === 'son' && a.ofAge && a.armyId && G.armies[a.armyId], father = c.general === 'son' && _evDead(a);
  if (c.general === 'new' || c.general === 'new2' || c.general === 'son') rows.push({ type: 'general_gain', params: { name: c.general === 'son' ? _evSonName(a) : c.name || '',
    value: c.general === 'new' ? 'level 1' : father && father.skills && father.skills.length ? 'level 2 · a skill of his father’s' : 'level 2',
    where: sonArmy && R(sonArmy.locationId) ? R(sonArmy.locationId).name : _evWhere(at(c.general === 'son' ? 'capital' : c.at), a) } });
  if (c.general === 'dismiss') rows.push({ type: 'general_loss', params: { where: man ? man.name : '' } });
  if (c.skill) rows.push({ type: 'grant_general_perk_slot', params: { where: man ? man.name : '' } });
  if (c.ready) rows.push({ type: 'army_reactivate', params: { where: man ? man.name : '' } });
  if (c.timed) rows.push(...II.fx.timed(c.timed.mods, c.timed.turns, c.timed.label, c.timed.tone));
  if (c.desert) {   // as many as can go: an army keeps its last stack (armies.js)
    const n = actions.desertStacks(c.desert.n, true);
    if (n) rows.push({ type: 'stat', params: { group: 'Army', glyph: 'cohors', name: 'Desertion', value: n + (n === 1 ? ' stack' : ' stacks'), tone: 'bad' } });
  }
  Object.keys(_EV_MORE).forEach(k => { if (c[k] != null) rows.push(..._EV_MORE[k].rows(c[k], ctx)); });
  // an answer that brings a later card says so, and when (events-followups.js), never what comes
  if (c.then) {
    const span = [].concat(c.then.in != null ? c.then.in : [2, 4]), lo = span[0], hi = span[1] != null ? span[1] : lo;
    const when = c.then.on === 'peace' ? 'at the next peace' : c.then.on ? 'later' : 'in ' + lo + (hi > lo ? '–' + hi : '') + (hi === 1 ? ' turn' : ' turns');
    rows.push({ type: 'stat', params: { glyph: 'hora', name: c.then.or ? 'A gamble' : 'This comes back', value: when, tone: '', followUp: true } });
  }
  return rows;
}

/** A choice with its gold, price, unrest and blocs times k (a lost town's weight, events-reactions.js): a
 *  record's `scale`. */
function _evScaled(c, k) {
  if (!c || k === 1) return c;
  const x = v => (typeof v === 'number' ? v * k : v && typeof v === 'object' ? Object.assign({}, v, { turns: (v.turns || 0) * k }) : v);
  const out = Object.assign({}, c);
  ['gold', 'cost'].forEach(f => { if (c[f]) out[f] = x(c[f]); });
  if (c.unrest) out.unrest = c.unrest * k;
  const times = o => Object.fromEntries(Object.keys(o).map(b => [b, o[b] && typeof o[b] === 'object' ? times(o[b]) : o[b] * k]));
  if (c.blocs) out.blocs = times(c.blocs);
  return out;
}


/** What the empty treasury does while it lasts (treasury-strain.js, by how deep the debt runs): the card's
 *  `standing: 'strain'`, its rows with their numbers. */
function _evStrainRows() {
  const st = typeof treasuryStrain === 'function' ? treasuryStrain(G.gold || 0) : null;
  if (!st || !st.tier) return [];
  const row = (glyph, name, value) => ({ type: 'stat', params: { glyph, name, value, tone: 'bad' } });
  const pct = m => '−' + Math.round((1 - m) * 100) + '%';
  return [row('vexillum', 'Battle morale', pct(st.moraleMult))]
    .concat(st.attackMult < 1 ? [row('gladii', 'Attack', pct(st.attackMult))] : [])
    .concat([row('torch', 'Unrest', '+' + st.unrestPerTurn + ' a turn')])
    .concat(!st.canRecruit ? [row('barracks', 'Recruiting', 'stopped')] : [])
    .concat(st.disbandChance ? [row('cohors', 'Desertion', Math.round(st.disbandChance * 100) + '% an army a turn')] : []);
}

/** A charge's ending as the card that starts it promises it (events-charges.js promise): its own effects,
 *  about the parent's city, man and power as it would be carried (_evCarry). `retaken`: the ending reads the
 *  city as yours again at a retaken town's resistance (OCCUPATION.retaken), so the promise is what it pays;
 *  the city is put back as it was at once. */
function _evEndingRows(id, parent, a, retaken) {
  const rec = _evRec(id), pk = II.utils.playerKey();
  if (!rec) return [];
  const ver = _evVersion(rec, pk), args = _evCarry(parent, a, rec), city = rec.place && args.t[rec.place];
  const r = city && R([].concat(city)[0]);
  if (r) args.t.beside = _evNb(r).filter(n => II.utils.isPlayerKey(n.owner) && n.id !== r.id).map(n => n.id);
  args.inc = a.inc;
  const was = retaken && r ? { owner: r.owner, resistance: r.resistance } : null;
  try {
    if (was) { r.owner = pk; r.resistance = (typeof OCCUPATION !== 'undefined' && OCCUPATION.retaken) || 10; }
    return _evRows(ver.fx || {}, { rec, a: args });
  } finally {
    if (was) { r.owner = was.owner; r.resistance = was.resistance; }
  }
}

/** The new man an effect makes, at a town: level 1 ('new') or 2 ('new2', 'son'; events-v2.md §9.14 4); his name given
 *  (a named man, `name`; a son's), else one from your people's pool. A son comes young (GENERAL_ENTRY_AGES). */
function _evNewGeneral(r, level, nm, son) {
  const name = nm || (typeof pickRandomGeneralName === 'function' ? pickRandomGeneralName() : 'A Veteran');
  const gen = createNamedGeneralAtRegion(name, r.id, null);   // a named man comes at level 2: from 1, up as asked
  if (son) II.generals.setAge(gen, II.generals.entryAge(gen, 'son'));
  gen.level = 1;
  gen.xp = 0;
  G.generals[gen.id] = gen;
  if (level >= 2) actions.giveGeneralXp(gen, generalXpToNext(1));
  log(name + ' enters service in ' + r.name + '.', 'ev');
  return gen;
}
/** A son's name: a first name of his own from your people's pool and his father's family name (Marcus Fabius's son
 *  is Quintus Fabius); a father of one name, "Mago, son of Hanno". Kept in the args, so the card and the deed agree. */
function _evSonName(a) {
  if (a.son) return a.son;
  const father = (a.man && G.generals[a.man]) || _evDead(a), fn = father ? String(father.name) : '';
  const parts = fn.split(' '), family = parts.slice(1).join(' ');
  const P = typeof GENERAL_NAME_POOLS !== 'undefined' ? (GENERAL_NAME_POOLS[II.utils.playerKey()] || GENERAL_NAME_POOLS[II.flavour.of().namePool] || GENERAL_NAME_POOLS.default) : null;
  const firsts = P && Array.isArray(P.first) ? P.first.filter(x => x !== parts[0]) : [];
  const taken = n => Object.values(G.generals || {}).some(g => g && g.name === n);
  let name = null;
  for (let i = 0; i < 12 && firsts.length && fn; i++) {
    const first = firsts[Math.floor(Math.random() * firsts.length)];
    name = family ? first + ' ' + family : first + ', son of ' + fn;
    if (!taken(name)) break;
  }
  return (a.son = name || (typeof pickRandomGeneralName === 'function' ? pickRandomGeneralName() : 'His son'));
}

/** Apply a choice's (or a notice's) effects. False when its price can't be paid (nothing applied). */
function _evApply(c, ctx) {
  const { rec, a } = ctx, why = 'event_' + rec.id;
  if (c.cost && !actions.pay(_evAu(c.cost, a.inc), why)) return false;
  const at = x => _evCities(x || rec.place || 'random', a);
  if (c.gold) {
    const v = _evAu(c.gold, a.inc);
    if (v > 0) actions.gainGold(v, why);
    else if ((G.gold || 0) > 0) actions.spendGold(Math.min(G.gold, -v), why);
  }
  if (c.unrest > 0) actions.addUnrest(c.unrest, 'event');
  else if (c.unrest < 0) actions.reduceUnrest(-c.unrest, 'event');
  if (c.we) G.warExhaustion = Math.max(0, Math.min(50, (G.warExhaustion || 0) + c.we));
  const blocs = _evBlocs(c.blocs, ctx);
  Object.keys(blocs).forEach(k => actions.shiftInfluence(k, blocs[k], 'event'));
  // (a bundle may name its id: Macedon's acclamation is the arc's `acclaimed`, its panel's row)
  if (c.timed && window.politicsArcs && politicsArcs.timed) politicsArcs.timed(c.timed.id || rec.id, c.timed.mods, c.timed.turns, c.timed.label);
  [].concat(c.troops || []).forEach(t => at(t.at).forEach(r => {
    const n = _EV_STEP.troops(r, t);
    if (t.unit === 'cavalry') r.cavalry = (r.cavalry || 0) + n; else if (t.unit === 'archers') r.archers = (r.archers || 0) + n;
    else if (t.unit === 'light foot') r.lightInf = (r.lightInf || 0) + n; else r.troops = (r.troops || 0) + n;
  }));
  if (c.fort) at(c.fort.at).forEach(r => { r.fort = (r.fort || 0) + _EV_STEP.fort(r, c.fort); });
  if (c.income) at(c.income.at).forEach(r => { r.income = (r.income || 0) + _EV_STEP.income(r, c.income); });
  if (c.resist) at(c.resist.at).forEach(r => actions.shiftResistance(r.id, c.resist.n || 0, c.resist.lasting || 0));
  if (c.building) at(c.building.at).forEach(r => { const id = _evBuilding(r, c.building); if (id) actions.shiftBuilding(r.id, id, c.building.n); });
  if (c.colony) at(c.colony.at).forEach(r => actions.grantColonia(r.id, why));
  const man = a.man && G.generals[a.man];
  if (c.xp && man) actions.giveGeneralXp(man, c.xp);
  if (c.skill && man) II.generals.grantPick(man);
  if (c.ready && man && man.armyId && G.armies[man.armyId]) G.armies[man.armyId].acted = false;
  // the council's own removal (politics-arcs.js): his seat in office emptied, a successor raised for his army (C35)
  if (c.general === 'dismiss' && man) II.politicsArcs.removeCommander(man, man.name + ' leaves your service.');
  if (c.general === 'new' || c.general === 'new2') { const r = at(c.at)[0]; if (r) _evNewGeneral(r, c.general === 'new2' ? 2 : 1, c.name); }
  // a son: his father's army, if he died of his years and it stands, and one of his father's skills (generals.js)
  if (c.general === 'son') { const r = at('capital')[0]; if (r) II.generals.inheritFrom(_evNewGeneral(r, 2, _evSonName(a), true), _evDead(a), a); }
  if (c.desert) actions.desertStacks(c.desert.n);
  Object.keys(_EV_MORE).forEach(k => { if (c[k] != null) _EV_MORE[k].apply(c[k], ctx); });
  return true;
}

/** An answer: what it did, applied, and its line in the chronicle. */
function _evAnswer(ver, c, ctx) {
  const rows = _evRows(c, ctx);   // read before it applies (a dismissed man is gone after)
  if (!_evApply(c, ctx)) return;
  const said = rows.filter(r => r.type !== 'none' && !(r.params || {}).followUp).map(r => II.fx.text(r) + (r.params.where ? ' (' + r.params.where + ')' : '')).join(', ');
  const tone = c.tone || (c.label ? '' : ctx.rec.tone);
  log((ver.short || ver.title) + (c.label ? ': ' + c.label : '') + (said ? ' — ' + said : '') + '.', tone === 'good' ? 'go' : tone === 'bad' ? 'wa' : 'ev');
  if (c.then && II.followUps) II.followUps.promise(c.then, ctx.rec, ctx.a, c.label || '');
  if (c.charge && II.charges) II.charges.start(c.charge, ctx.rec, ctx.a, c.label || '');
}

// ── The card ────────────────────────────────────────────────────────────────

/** The pop-up of a record for the decision's args (args.as: another people's version, shown and not
 *  applied — the debug panel's preview). Null when it can't stand. */
/** The rows a card goes from (events-v2.md §6.2): its city (its province, its garrison) and its man
 *  (his rank, where he is, his army's strength), each to go and look. */
/** What a town lost was (events-v2.md §9.14 8): your capital, a province's capital, one of your chief towns (a lost
 *  town's weight 2, events-reactions.js), or a town of its province. */
function _evRank(r, a) {
  const prov = _evProvince(r), pc = typeof provinceCapital === 'function' ? provinceCapital(r.province) : null;
  if (a.capital) return 'Your capital';
  if (pc && pc.id === r.id) return 'Capital of ' + prov;
  return (a.weight > 1 ? 'Chief town of ' : 'Town of ') + prov;
}
function _evPlaceRows(rec, a) {
  const rows = [];
  // A rising names every town still risen (events-v2.md §8.2); a city not yours says who holds it.
  const cities = rec.place === 'risen' && a.risen ? _evRisenNow(a) : [rec.place && _evCities(rec.place, a)[0]].filter(Boolean);
  cities.forEach(r => {
    const holder = !II.utils.isPlayerKey(r.owner) && FACTION_DATA[r.owner] ? FACTION_DATA[r.owner].name : '', prov = rec.scale ? _evRank(r, a) : _evProvince(r);
    rows.push({ label: r.name, sub: holder && prov ? holder + ' · ' + prov : holder || prov, glyph: 'gladii', value: II.settlement.units(r, true),
      go: () => II.alerts.focus(r.id) });
  });
  const g = rec.man && a.man && G.generals[a.man];
  if (g) {
    const army = g.armyId && G.armies[g.armyId], at = R(army ? army.locationId : g.homeRegionId);
    rows.push({ label: g.name, sub: generalRank(g) + (at ? ' · ' + at.name : ''), glyph: army ? 'gladii' : '', value: army ? countArmyUnitStacks(army) : null,
      go: () => { if (army) II.alerts.focusArmy(army.id); else if (at) II.alerts.focus(at.id); } });
  }
  return rows;
}

function _evSpec(rec, a) {
  const pk = II.utils.playerKey(), fid = a.as || pk, preview = !II.utils.isPlayerKey(fid);
  rec = _evAs(rec, fid);
  if (!_evResolve(rec, _evVersion(rec, fid), a) && !preview) return null;
  const ver = _evWords(_evVersion(rec, fid), rec, a, fid);
  const ctx = { rec, a };
  const fd = typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid];
  const man = rec.man && ((a.man && G.generals[a.man]) || _evDead(a));
  const k = rec.scale && a.weight > 1 ? a.weight : 1;   // a lost town's weight (events-reactions.js)
  const pic = _evArtId(rec, fid);
  // A crisis's relieved card, when its way out ended it (events-crises.js): a sentence more, and its way's rows. A
  // record whose man is optional, with none: its version's `noMan` words and effects stand in.
  const noMan = rec.manOptional && !man && ver.noMan ? ver.noMan : null;
  const body = ((noMan && noMan.body) || ver.body || '') + (a.byWay && ver.byWay ? ' ' + ver.byWay : '');
  const spec = { id: rec.id, dkind: preview ? 'preview' : 'event', title: (noMan && noMan.title) || ver.title, latin: (noMan && noMan.title ? noMan.latin : ver.latin) || '', short: ver.short, type: rec.tone || '', body,
    theme: rec.theme, eyebrow: preview ? 'Preview · ' + ((fd && fd.name) || fid) : ver.eyebrow,
    fid: rec.subject && a.s ? a.s : undefined, rows: rec.subject && II.subjectEvents ? II.subjectEvents.rows(a).concat(_evPlaceRows(rec, a)) : _evPlaceRows(rec, a), bust: man ? II.portraits.src(man) : null, art: _evArt(pic) ? pic : null, history: rec.history || '',
    // for the journal (events-journal.js): the man, to draw his bust when he is gone; a follow-up's parent
    who: man ? { id: man.id, faction: man.faction || pk, level: man.level || 1, name: man.name, born: man.born } : null, after: a.after || null };
  const nothing = () => log('DEBUG: a preview — nothing applied.', 'ev');
  if (ver.choices && ver.choices.length) {
    // What holds while it is up (the treasury's strain; what the capital's fall cost, in its args), in a box of
    // its own under the story: not an effect.
    const standing = a.hold || ver.standing;
    if (a.hold && a.holdLabel) spec.holdLabel = a.holdLabel;
    if (standing === 'strain') spec.holdLabel = 'While the treasury is empty';
    if (standing) spec.hold = standing === 'strain' ? _evStrainRows()
      : standing.map(s => ({ type: 'stat', params: { glyph: s.glyph || 'hora', name: s.label, value: s.value || '', tone: s.tone || '' } }));
    const has = kd => { const v = a.t && a.t[kd]; return Array.isArray(v) ? v.length > 0 : !!v; };
    spec.choices = ver.choices.map(c0 => {
      const c = _evScaled(c0, k), lack = _evKinds(rec, { choices: [c] }, true).opt;
      const miss = [...lack].find(k => !has(k));
      return { label: c.label, preview: c.preview, type: c.tone || '', cost: c.cost ? _evAu(c.cost, a.inc) : 0,
        barred: miss ? (_EV_NO_CITY[miss] || 'no city for it')
          : Object.keys(_EV_MORE).map(x => (c[x] != null && _EV_MORE[x].bar ? _EV_MORE[x].bar(c[x], ctx) : '')).find(Boolean)
            || (c.charge && II.charges && II.charges.bar ? II.charges.bar(c.charge, rec, a) : '') || '',
        effects: _evRows(c, ctx), promise: c.charge ? _evPromise(c.charge, rec, a) : null,
        effect: preview ? nothing : () => _evAnswer(ver, c, ctx) };
    });
  } else {
    const fx = _evScaled(noMan && noMan.fx ? noMan.fx : a.byWay && ver.fxWay ? ver.fxWay : ver.fx, k);
    spec.effects = _evRows(fx, ctx);
    spec.effect = preview ? nothing : () => _evAnswer(ver, fx || {}, ctx);
  }
  if (rec.scale && a.weight > 1) {
    const r = rec.place && _evCities(rec.place, a)[0];
    if (r) spec.hold = [{ type: 'stat', params: { glyph: 'urbs', name: _evRank(r, a), value: a.weight >= 3 ? 'counts triple' : 'counts double', tone: 'bad' } }].concat(spec.hold || []);
    if (r && !spec.holdLabel) spec.holdLabel = 'What its loss weighs';   // a capital's box is "What its fall cost"
  }
  if (rec.prio) spec.prio = rec.prio;
  if (rec.crisis && II.crises) II.crises.dress(spec, rec, a);
  // a moment on the map before the card (map-fx-moments.js): the earth shaking under its town
  const mr = rec.moment && !preview && rec.place && _evCities(rec.place, a)[0];
  if (mr) spec.moment = { kind: rec.moment, at: mr.id };
  return spec;
}

/** An answer that takes on a goal (events-charges.js): its clock, its sum when the answer's words don't say
 *  it, and its two endings' effects as they would pay (the card's table: In time, Too late) — a crisis's way
 *  out and the treasury's (which opens the Mutiny) bring their own rows. */
function _evPromise(id, rec, a) {
  const p = II.charges && II.charges.promise ? II.charges.promise(id, rec, a) : null;
  return p ? { turns: p.turns, goal: p.goal, done: p.doneRows || _evEndingRows(p.done, rec, a, p.retaken),
    fail: p.failRows || _evEndingRows(p.failed, rec, a, false) } : null;
}

/** Why a record can't fire now, or '' when it can. */
function eventBlockedBy(rec) {
  const pk = II.utils.playerKey();
  if (!_evFor(rec, pk)) return 'not for your people';
  if (rec.of) return 'a follow-up: it comes when promised';
  if (rec.subject) return 'a subject’s: it comes at your turn’s start';   // events-subjects.js
  if ((G.followUps || []).some(p => p.from && p.from.id === rec.id)) return 'its promise is pending';
  if ((G.recentEventIds || []).includes(rec.id)) return 'fired lately';
  const f = _evFails(_evAs(rec, pk).when);
  if (f) return 'gate: ' + f;
  return _evLack(rec, _evVersion(rec, pk), { id: rec.id, inc: 1 }, true);
}

let pendingEvent = null;

// "Events" button — brings back a card that stepped aside to show its city, still to be answered;
// else opens the journal (events-journal.js, events-v2.md §7.3).
document.getElementById('btn-events').addEventListener('click', () => {
  // one of the topbar's panels at a time (campaign-ui-rework.md 8d): the journal's opening closes the others itself
  // (nav-input.js registerLayer), and the journal, open already, stays (closed and opened again, its scroll sounded twice)
  if (II.decisions.reshow('event')) { if (II.nav) II.nav.closeGroup('panel'); return; }
  if (II.eventJournal) II.eventJournal.open();
});

/** Closes the pop-up, and hands on to the next — not after one of your own acts (`own`: a broken truce goes on
 *  into its attack, and no dispatch should land on that); the next comes as it would have. */
function _evClosed(own) {
  if (typeof markIncomeDirty === 'function') markIncomeDirty();   // events can change income
  refresh();
  if (!own) drainDeferredEvents();   // a turn can stack several — show the next
}
function _evHide() {
  II.fx.hoverHide();
  document.getElementById('eventscreen').style.display = 'none';
  document.getElementById('btn-endturn').disabled = false;
  if (II.nav) II.nav.unregisterLayer('ev-confirm');
}
/** "Understood": applies a notice's effect, if it carries one (The Barcid Kingdom doesn't: calling it
 *  threw and left the turn's events stuck). */
function _evUnderstood() {
  _evHide();
  const ev = pendingEvent;
  pendingEvent = null;
  if (ev && typeof ev.effect === 'function') ev.effect();
}

// ── §8.4 EVENT UI & EVENT POOL — popup, turn header, event roller ────────

// Displays a single event in the modal popup
// ── Event deferral across the AI turn ────────────────────────────────────────
// An event opened inside the end-turn pipeline lands ON TOP of the AI replay,
// so the player reads a modal while enemy moves play out underneath and misses
// them. Everything the AI did is information the player is owed BEFORE being
// asked to make a decision.
//
// So: while the pipeline runs, showEventPopup QUEUES instead of showing, and
// endturn.js drains the queue in _afterAiTurnSequence — after the replay. This
// is deliberately at the single choke point every event goes through (random,
// scripted, politics, bankruptcy, opening beats) rather than per call site, so
// a new event source cannot reintroduce the bug by forgetting to opt in.
window._eventQueue = window._eventQueue || [];
window._eventsDeferred = false;

/** Called by endturn.js around the AI turn. */
function setEventsDeferred(on) { window._eventsDeferred = !!on; }

/** Show the next queued event, if any; with none queued, the turn's dispatches still to come
 *  (after a load they wait behind the events). Returns true if one was shown. */
function drainDeferredEvents() {
  if (window._eventsDeferred || (G && G.phase === 'battle')) return false;   // (a battle: once back on the map, drainAfterBattle)
  if (II.cutscene && II.cutscene.isPlaying()) { II.cutscene.whenDone(drainDeferredEvents); return false; }   // after the scene
  const up = document.getElementById('eventscreen');
  if (up && up.style.display === 'flex') return false;
  const q = window._eventQueue || [];
  if (!q.length) return typeof diploShowNextEvent === 'function' ? diploShowNextEvent() : false;
  // The most pressing first (events-v2.md §2.1): the lowest `prio`, in the order they came on a tie.
  let i = 0;
  q.forEach((e, j) => { if ((e.prio || 4) < (q[i].prio || 4)) i = j; });
  const next = q.splice(i, 1)[0];
  if (next.stands && !next.stands()) { II.decisions.lapse(next.decId); return drainDeferredEvents(); }
  showEventPopup(next);
  return true;
}

/** Back from a battle: what came during it, once the screen is clear (its result, the town's choice). */
function drainAfterBattle() {
  if (!(window._eventQueue || []).length) return;
  const b = document.body.classList;
  if (b.contains('battle-result-visible') || b.contains('battle-fullscreen') || (G && G.pendingSettlement) || (II.dialog && II.dialog.isOpen('settlement-modal'))) { setTimeout(drainAfterBattle, 400); return; }
  drainDeferredEvents();
}

/** Pop-ups by kind, a turn at a time (G.eventStats: { turn: { kind: n } }, the last 200 turns), for
 *  the debug panel's counts. */
function countEventPopup(kind) {
  if (typeof G === 'undefined' || !G) return;
  const S = G.eventStats || (G.eventStats = {});
  const row = S[G.turn || 1] || (S[G.turn || 1] = {});
  row[kind] = (row[kind] || 0) + 1;
  const turns = Object.keys(S);
  if (turns.length > 200) delete S[turns[0]];
}

/** The jingle a pop-up opens with, the first time it shows (audio-v2.md §10): its own, else a crisis's,
 *  a council's, its tone's. */
function _evSound(event) {
  if (event.sound) return event.sound;
  if (event.crisisStrip) return 'crisis';
  if (event.theme) return 'council';
  return event.type === 'good' ? 'eventGood' : event.type === 'bad' ? 'eventBad' : 'eventChoice';
}

/** A pop-up's seal: its own glyph, else its council's, else its tone's. The journal's rows use it too. */
function _evGlyph(event) {
  return event.glyph || (event.theme === 'caesar' ? 'laurus' : event.theme === 'council' && window.politics ? politics.glyph()
    : event.type === 'good' ? 'laurus' : event.type === 'bad' ? 'torch' : 'volumen');
}

/** The quote of an answer without its marks: the words on the phone's answer button. */
const _evUnquote = s => String(s || '').trim().replace(/^["“'‘]+|["”'’]+$/g, '').trim();

/** The pop-up (events-v2.md §8.12–8.13). A in a tall window: the plate (the speaker's seal, a power's medal
 *  or a general's bust; the speaker; the title engraved; in its corner what the card is about when no picture
 *  holds it, and a sender's page), the banner in a bronze frame, the story, what holds while it is up, then the
 *  answers: on a PC, bars of their words and price, each one's card beside the event as you point at it; on the
 *  phone, a column each, all it does in view (docs/features/Implemented/event-answer-effects.md). B
 *  under 900 px tall (screens.css), for a card with a picture or one too long for one column (measured as it
 *  opens, _evFit): the same plate across the top, the story beside the answers.
 *  `event.past`: a journal entry shown as it was (events-journal.js), read-only — { when, took (the answer you
 *  gave, or null), after: { title, label, go } (a follow-up's parent), back } — over the journal, past the
 *  queue, its answers shut and yours marked, its turn and the way back to the card it follows in a strip at
 *  the plate's foot, and Back.
 *  `event.confirm`: one of your own acts asked before it is done (the war's cards, diplomacy-cards.js): shown at
 *  once, never queued nor counted; an answer with `quiet` is the way out (no effects; Escape takes it). */
function showEventPopup(event) {
  const past = event.past || null, own = past || event.confirm;
  // Queue rather than display while the AI turn / replay is in flight, or while another pop-up is
  // up — one on screen at a time, never one over another (diplomacy-politics-v2.md §5.1).
  const evUp = () => { const el = document.getElementById('eventscreen'); return !!(el && el.style.display === 'flex'); };
  // ...nor while a cutscene plays (cutscene.js): held, sound and all, and shown when its card has closed
  const scene = !!(II.cutscene && II.cutscene.isPlaying());
  // ...nor while the camera shows a moment on the map (map-fx-moments.js)
  const moment = !!(II.mapFx && II.mapFx.moments && II.mapFx.moments.playing());
  // (now: a card the replay itself shows — a power's peace before its attack, live-defence.js — past the turn's deferral)
  // ...nor over a battle: back on the map
  if (!own && ((window._eventsDeferred && !event.now) || evUp() || scene || moment || G.phase === 'battle')) {
    (window._eventQueue = window._eventQueue || []).push(event);
    if (scene) II.cutscene.whenDone(drainDeferredEvents);
    return;
  }
  // Counted once, when first seen: a decision shown again after a load is not a new pop-up.
  const rec = event.decId && Array.isArray(G.decisions) ? G.decisions.find(d => d && d.id === event.decId) : null;
  // Its moment on the map first, the first time it shows (map-fx-moments.js): the camera to its town, the moment, the card.
  if (!own && event.moment && !event.momentShown && !(rec && rec.seen) && II.mapFx && II.mapFx.moments
      && II.mapFx.moments.before(event, () => showEventPopup(Object.assign(event, { momentShown: true })))) return;
  if (!own && event.dkind !== 'preview' && (rec ? !rec.seen : !event.badgeLabel)) {
    countEventPopup(event.dkind || 'other');
    II.audio.play(_evSound(event));
  }
  if (rec) rec.seen = true;
  const politicsRoot = document.getElementById('politics-modal-root');
  if (politicsRoot && !own) politicsRoot.innerHTML = '';
  if (typeof window !== 'undefined' && !own) window._polModalLocked = false;
  const esc = t => escapeHtml(String(t == null ? '' : t));
  const pk = II.utils.playerKey();

  const box = document.getElementById('eventbox');
  const interactive = !!(event.choices && event.choices.length);
  const art = event.art ? String(event.art) : '';
  box.className = 'ii-modal__card ii-modal__card--dialog dlg-accented ev-card' + (interactive ? '' : ' ev-card--one')
    + (art ? '' : ' ev-card--noart') + (art && interactive ? ' ev-card--spread' : '') + (past ? ' ev-past' : '');
  // What it is about (events-kinds.js): its band, its look and what that kind alone shows; none for your own acts.
  const kind = II.eventKinds.of(event);
  if (kind) { box.dataset.source = kind; box.className += II.eventKinds.classes(event, kind, past); } else delete box.dataset.source;
  box.dataset.kind = event.dkind || '';   // an event's, a notice's… (the tutorial's first-time cards read it)
  const fd = id => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[id]) || null;
  II.dialog.accent(box, kind ? null : event.accent || (event.fid && fd(event.fid) && fd(event.fid).light) || (event.theme && fd(pk) && fd(pk).light) || null);
  const medal = event.fid && II.heraldry ? II.heraldry.medal(event.fid, '') : '';
  const glyph = (kind === 'story' && II.eventKinds.seal(event)) || _evGlyph(event);
  const eyebrow = event.eyebrow || event.badgeLabel || (event.theme ? event.latin : event.type === 'good' ? 'Fortune' : event.type === 'bad' ? 'Adversity' : 'An event');
  // The subtitle under the title (Rome's English under its Latin, "{city} Is Ours Again"), unless it says
  // what the eyebrow or the title already does.
  const sub = event.latin && event.latin !== eyebrow && event.latin !== event.title ? event.latin : '';
  // The general it is about takes the emblem's place (events-v2.md §6.2); a power's medal stays; a glyph is
  // a seal, round in the sender's colour (§6.5).
  const emblem = event.bust ? '<img class="ev-emblem__bust" alt="" src="' + esc(event.bust) + '">' : medal || II.dialog.ico(glyph);
  const look = event.bust ? ' ev-emblem--bust' : medal ? '' : ' ev-emblem--seal';

  // What it is about (its town, its man), each a way to go and look: one or two as plates — on the picture's
  // corner, or in the plate's when there is no picture — a longer list (the towns risen) under the story. A
  // notice is done with once you go; a card with answers steps aside, and the Events button or End Turn
  // brings it back. A past card's are names, not ways to go.
  // (a subject with its loyalty is in the head: events-kinds.js)
  const all = event.rows || [], rows = all.filter(r => kind !== 'subject' || past || r.loyalty == null), few = rows.length <= 2;
  const tagName = past ? 'span' : 'button';
  const tags = few && rows.length ? '<span class="ev-tags">' + rows.map(r => '<' + tagName + (past ? '' : ' type="button"') + ' class="ev-tag" data-row="' + all.indexOf(r) + '"><span>'
    + esc(r.label) + '</span>' + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</' + tagName + '>').join('') + '</span>' : '';
  const list = few ? '' : '<div class="ev-rows">' + rows.map(r => '<' + tagName + (past ? '' : ' type="button"') + ' class="ev-row" data-row="' + all.indexOf(r) + '">'
    + '<span class="ev-row__t"><b>' + esc(r.label) + '</b>' + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</span>'
    + (r.value != null ? '<span class="ev-row__v">' + (r.glyph && II.dialog ? II.dialog.ico(r.glyph) : '') + esc(r.value) + '</span>' : '')
    + '</' + tagName + '>').join('') + '</div>';
  // The plate's corner: those plates when no picture holds them, and a sender's page (a dispatch can be left
  // for its panel; End Turn brings it back). A journal copy: its turn and the way back, at the plate's foot.
  const corner = '<div class="ev-corner">' + (art ? '' : tags)
    + (event.link && !past ? '<button type="button" class="btn ii-modal__btn ii-modal__btn--quiet ev-link">' + esc(event.link.label) + '</button>' : '') + '</div>';
  const backTag = past && past.after && past.after.go ? 'button' : 'span';
  const strip = past ? '<div class="ev-journal"><span>' + esc(past.when) + '</span>' + (past.after ? '<' + backTag + (backTag === 'button' ? ' type="button"' : '')
    + ' class="ev-back">‹ ' + esc(past.after.title) + '</' + backTag + '>' : '') + '</div>' : '';
  const seal = '<span class="notice__emblem ev-emblem' + look + '">' + emblem + '</span>';
  const head = kind ? II.eventKinds.head(event, kind, { emblem: seal, eyebrow, sub, tags: art ? '' : tags, strip, past })
    : '<header class="ev-plate">' + seal + '<div class="ev-ident"><div class="ev-eyebrow">' + esc(eyebrow) + '</div><h2 class="ev-title">' + esc(event.title) + '</h2>'
      + (sub ? '<div class="ev-sub">' + esc(sub) + '</div>' : '') + '</div>' + corner + strip + '</header>';
  const toll = event.toll && !past ? event.toll : null;   // a crisis's: what it costs now and next, in place of the box of what holds
  box.innerHTML = head
    + (art ? '<figure class="ev-pic' + (_evArtPainted(art) ? ' ev-pic--painted' : '') + '"><img alt="" src="' + esc(_evArtSrc(art)) + '">' + tags + '</figure>' : '')
    + (event.body ? '<p class="ev-text">' + esc(event.body) + '</p>' : '') + list
    + (toll ? II.eventKinds.toll(event) : (event.hold || []).length ? '<div class="ev-hold"><span class="ev-hold__k">' + esc(event.holdLabel || (past ? 'While it lasted' : 'While it lasts')) + '</span><span class="fx-rows"></span></div>' : '')
    + (interactive && event.effects ? '<span class="fx-ledger ev-also"></span>' : '')
    + '<div class="ev-answers"></div>' + (past ? '<div class="ii-modal__actions"></div>' : '');

  II.eventKinds.show(box, null);
  if (event.levelsDone && !past) II.eventKinds.moved(box, event.levelsDone);

  // What it does (II.fx): the spec may be an array or a function evaluated now, so computed values and
  // gold-conditional branches show the branch the player will actually get; II.fx swallows a throwing spec
  // rather than taking the pop-up down with it.
  const ledger = (spec, el, o) => (el && II.fx && II.fx.ledger ? II.fx.ledger(spec, el, o) : 0);
  if (toll) box.querySelectorAll('.ek-toll .fx-rows').forEach((el, i) => II.fx.render(toll[i].rows, el));
  else if ((event.hold || []).length) II.fx.render(event.hold, box.querySelector('.ev-hold .fx-rows'));
  if (interactive && event.effects) ledger(event.effects, box.querySelector('.ev-also'));
  if (!past) box.querySelectorAll('[data-row]').forEach(el => {
    const r = all[Number(el.getAttribute('data-row'))];
    if (r) el.addEventListener('click', () => {
      if (interactive) _evHide(); else { _evUnderstood(); _evClosed(); }
      if (typeof r.go === 'function') r.go();
    });
  });
  const back = box.querySelector('button.ev-back');
  if (back) back.addEventListener('click', () => past.after.go());
  const link = box.querySelector('.ev-link');
  if (link) link.addEventListener('click', () => { if (interactive) _evHide(); else _evUnderstood(); event.link.go(); });
  // to the crisis's page: a card with answers steps aside (the Events button or End Turn brings it back)
  const toCrisis = box.querySelector('.ev-stage__go');
  if (toCrisis) toCrisis.addEventListener('click', () => { if (interactive) _evHide(); else { _evUnderstood(); _evClosed(); } II.eventJournal.open(); });

  // The answers (docs/features/Implemented/event-answer-effects.md; before, events-v2.md §8.18–8.19). On a PC (`II.fx.layout`
  // 'hover', A): bars of their words and price (or what they need, or a goal's clock); pointing at one opens its card
  // beside the event (`II.fx.hoverCard`), and a click answers. Elsewhere ('cols', C): every answer a column — its words
  // and price, its gains, then its costs, a goal's line and two endings — the first you can take picked as the card
  // opens, and one button across the card answering for the one picked, its words the answer's quote (or "Confirm ·
  // …"). A barred answer can be looked at, never taken. A journal copy: yours marked, nothing to answer. Either way
  // the way out of an act you asked for (quiet: Cancel, Stand down) acts at once. A notice: one bar, its own words or
  // Understood, carrying what it does; a past notice, what it did.
  const answers = box.querySelector('.ev-answers');
  const bar = (cls, html) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ev-answer' + cls;
    b.innerHTML = html;
    answers.appendChild(b);
    return b;
  };
  if (interactive) {
    const hover = II.fx.layout() === 'hover';
    box.classList.toggle('ev-card--cols', !hover);
    const open = [], quiet = [];
    const act = ch => () => {
      _evHide();
      if (typeof ch.effect === 'function') ch.effect();
      _evClosed(event.confirm);
    };
    // What it does: its effects (the price is on its head, not a row as well).
    const fxOf = ch => (Array.isArray(ch.effects) && ch.cost > 0
      ? ch.effects.filter(e => !(e && e.type === 'gold_flat' && e.params && e.params.amount === -ch.cost)) : ch.effects);
    const bars = event.choices.map(ch => past ? '' : ch.barred || (ch.cost > 0 && (G.gold || 0) < ch.cost ? 'need ' + ch.cost + ' Au' : ''));
    // Never a card with no way out: when every answer is barred, the last free one (an event's "let it go") opens.
    if (!past && bars.length && bars.every(Boolean)) {
      let j = bars.length - 1;
      for (let x = bars.length - 1; x >= 0; x--) if (!(event.choices[x].cost > 0)) { j = x; break; }
      console.warn('Event card "' + (event.id || event.title) + '": every answer barred (' + bars.join('; ') + ') — opening "' + event.choices[j].label + '".');
      bars[j] = '';
    }
    event.choices.forEach((ch, i) => {
      const barred = bars[i];
      const took = !!past && past.took === i, p = ch.promise;
      const hd = '<span class="ev-answer__hd"><b>' + esc(ch.label) + '</b>'
        + (barred ? '<em class="ev-need">' + esc(barred) + '</em>' : ch.cost > 0 ? '<em>' + ch.cost + ' Au</em>' : '')
        + (p && p.turns ? '<span class="ev-clock">' + II.dialog.ico('hora') + p.turns + ' turns</span>' : '')
        + (took ? '<span class="ev-took">' + II.dialog.ico('check') + 'Your choice</span>' : '') + '</span>';
      (ch.quiet ? quiet : open).push({ ch, i, barred, took, hd });
    });
    if (hover) {
      open.forEach(o => {
        const b = bar((o.ch.type === 'bad' ? ' ev-answer--danger' : '') + (o.took ? ' is-taken' : '') + (o.barred || past ? ' is-shut' : ''), o.hd);
        if (o.barred || past) b.setAttribute('aria-disabled', 'true');
        else b.addEventListener('click', act(o.ch));
        const p = o.ch.promise;
        const look = () => II.fx.hoverCard(box, b, { title: o.ch.label, need: o.barred, cost: o.ch.cost, rows: fxOf(o.ch), quote: o.ch.preview, past: !!past,
          goal: p && p.goal ? p.goal.charAt(0).toUpperCase() + p.goal.slice(1) + (p.turns ? ' · ' + p.turns + ' turns' : '') : '',
          two: p ? { done: p.done, fail: p.fail, k1: p.k1 || 'In time', k2: p.k2 || 'Too late' } : null });
        // the head's levels as this answer would make them, with its card (events-kinds.js)
        b._levels = past ? null : II.eventKinds.deltas(o.ch);
        const off = () => { II.fx.hoverHide(); II.eventKinds.show(box, null); };
        ['mouseenter', 'focus'].forEach(t => b.addEventListener(t, () => { look(); II.eventKinds.show(box, b); }));
        ['mouseleave', 'blur'].forEach(t => b.addEventListener(t, off));
      });
    } else {
      const one = open.length === 1;
      const cols = document.createElement('div');
      cols.className = 'ev-cols';
      answers.appendChild(cols);
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'btn ii-modal__btn ii-modal__btn--go ev-go ev-confirm';
      let picked = null;
      const pick = o => {
        picked = o;
        cols.querySelectorAll('.ev-col').forEach(c => { const on = c._o === o; c.classList.toggle('is-picked', on); c.setAttribute('aria-pressed', String(on)); if (on) II.eventKinds.show(box, c); });
        go.disabled = !!o.barred;
        go.textContent = o.barred ? o.barred.charAt(0).toUpperCase() + o.barred.slice(1) : _evUnquote(o.ch.preview) || 'Confirm · ' + o.ch.label;
      };
      open.forEach(o => {
        const p = o.ch.promise;
        const c = document.createElement('div');
        c.className = 'ev-col' + (o.ch.type === 'bad' ? ' ev-col--danger' : '') + (p && !one ? ' ev-col--goal' : '') + (o.took ? ' is-taken' : '');
        c.setAttribute('role', 'button');
        c.tabIndex = 0;
        c._o = o;
        c._levels = past ? null : II.eventKinds.deltas(o.ch);
        // one answer (an act you asked for: break the truce) has no head: its words are on the button under it
        c.innerHTML = (one ? '' : '<div class="ev-col__hd">' + o.hd + '</div>') + '<div class="ev-col__bd">'
          + (p && p.goal ? '<div class="ev-goal">' + II.dialog.ico('hora') + esc(p.goal.charAt(0).toUpperCase() + p.goal.slice(1)) + '</div>' : '')
          + '<span class="fx-ledger"></span>' + (p ? '<span class="fx-oc"></span>' : '') + '</div>';
        const n = ledger(fxOf(o.ch), c.querySelector('.fx-ledger'), { mode: 'tone', detail: 'tip', now: !past });
        if (p && II.fx.outcomes) II.fx.outcomes(p.done, p.fail, p.k1 || 'In time', p.k2 || 'Too late', c.querySelector('.fx-oc'));
        if (!n && !p) c.querySelector('.ev-col__bd').insertAdjacentHTML('beforeend', '<span class="ev-col__none">' + (o.ch.cost > 0 ? 'Nothing else' : 'No effect') + '</span>');
        if (!past) {
          c.addEventListener('click', () => pick(o));
          c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(o); } });
        }
        cols.appendChild(c);
      });
      if (!past && open.length) {
        answers.appendChild(go);
        go.addEventListener('click', () => { if (picked && !picked.barred) act(picked.ch)(); });
        pick(open.find(o => !o.barred) || open[0]);
      }
    }
    quiet.forEach(({ ch, hd, barred }) => {
      const b = bar(' ev-answer--quiet', hd);
      b.disabled = !!(barred || past);
      if (b.disabled) return;
      b.addEventListener('click', act(ch));
      if (event.confirm && II.nav) II.nav.registerLayer('ev-confirm', { priority: II.nav.NAV_PRI.EVENT,
        isOpen: () => b.isConnected && document.getElementById('eventscreen').style.display === 'flex', close: () => b.click() });
    });
  } else if (past) {
    const did = document.createElement('div');
    did.className = 'ev-did';
    answers.appendChild(did);
    ledger(event.effects, did);
  } else {
    pendingEvent = event;
    const b = bar(' ev-answer--ok', '<span class="ev-answer__hd"><b>' + esc(event.okLabel || 'Understood') + '</b></span><span class="fx-ledger"></span>');
    ledger(event.effects, b.querySelector('.fx-ledger'));
    // A few effects (one or two groups) sit beside the word, on one line; more go under it.
    const groups = b.querySelectorAll('.fx-grp').length;
    if (groups && groups <= 2) b.classList.add('ev-answer--inline');
    b.addEventListener('click', () => { _evUnderstood(); _evClosed(event.confirm); });
  }
  if (past) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ii-modal__btn ii-modal__btn--go';
    b.textContent = 'Back';
    b.addEventListener('click', () => { document.getElementById('eventscreen').style.display = 'none'; past.back(); });
    box.querySelector('.ii-modal__actions').appendChild(b);
  }
  document.getElementById('eventscreen').style.display = 'flex';
  _evFit();
  if (!past) document.getElementById('btn-endturn').disabled = true; // block turn end until event resolved
}

/** A card without a picture is one column; too long for that in this window, it spreads (B, screens.css: under
 *  900 px tall). Asked as it opens, and again when the window changes. */
function _evFit() {
  const box = document.getElementById('eventbox'), scr = document.getElementById('eventscreen');
  if (!box || !scr || scr.style.display !== 'flex') return;
  box.style.removeProperty('--panel-zoom');
  if (box.classList.contains('ev-card--noart') && !box.classList.contains('ev-card--one')) {
    box.classList.remove('ev-card--spread');
    if (box.scrollHeight > box.clientHeight + 1) box.classList.add('ev-card--spread');
  }
  // still too tall (a short window under the rail's rows): it zooms down until it fits, as a nav panel does
  // (panel-fit.js; screens.css --ev-z)
  if (II.panelFit) II.panelFit.fit(box, [box]);
}
let _evFitQueued = false;
window.addEventListener('resize', () => {
  if (_evFitQueued) return;
  _evFitQueued = true;
  requestAnimationFrame(() => { _evFitQueued = false; _evFit(); });
});

/** The turn's end in the chronicle (js/chronicle.js): its income. */
function insertTurnHeader(report) {
  II.chronicle.report(report);
}

/** An event fires: its cities, its man and its income fixed, its line in the chronicle, and its
 *  decision opened (decisions.js: a reload shows it again until it is answered). It takes the turn's
 *  one story slot. `args`: a follow-up's, carried from its parent (_evCarry). False when it can't stand.
 *  opts: { slot: held for the next turn when the slot is taken (decisions.js), key: one open per key
 *  (default its id) } — the stories the turn's state brings (events-charges.js). */
function _fireEvent(rec, args, opts) {
  opts = opts || {};
  const pk = II.utils.playerKey();
  const a = Object.assign({}, args, { id: rec.id });
  if (!_evResolve(rec, _evVersion(rec, pk), a)) return false;
  const ver = _evWords(_evVersion(rec, pk), rec, a, pk);
  // One open per key: refused, nothing is kept as fired — no chronicle line, no log, no cooldown (bug list C39).
  if (!II.decisions.open('event', a, { key: opts.key || rec.id, slot: !!opts.slot })) return false;
  if (!opts.slot) G.eventFiredThisTurn = true;   // with `slot`, decisions.open took it or holds the card
  // The last six can't come again yet.
  if (!G.recentEventIds) G.recentEventIds = [];
  G.recentEventIds.unshift(rec.id);
  if (G.recentEventIds.length > 6) G.recentEventIds.pop();
  // Lightweight log entry (no functions — safe to serialise), the last 100.
  G.eventLog.push({ id: rec.id, title: ver.title, turn: G.turn, type: rec.tone || '' });
  if (G.eventLog.length > 100) G.eventLog.splice(0, G.eventLog.length - 100);
  // (the message bar only: the chronicle has its answer's line, _evAnswer)
  II.topbar.hint('EVENT: ' + ver.title + (ver.choices && ver.choices.length ? ' — choose your response.' : ''), rec.tone !== 'good');
  document.getElementById('btn-events').dataset.event = rec.tone === 'good' ? 'good' : 'bad';   // topbar.css
  return true;
}

/** The turn's end, after the council has had its say: when the story slot is still free, a 40% roll
 *  and a weighted pick among the events that can fire. Bad luck weighs the bad ones up. */
function rollForEvent() {
  if (G.eventFiredThisTurn) { delete document.getElementById('btn-events').dataset.event; return; }
  if (Math.random() < 0.40 * II.edition.roll) { // [TWEAK] event probability per turn (the demo's is lower: edition.js)
    const eligible = EVENTS.filter(e => !eventBlockedBy(e));
    const weighted = [];
    eligible.forEach(e => {
      let w = e.weight || 0;
      if (e.tone === 'bad' && G.unrest > 40) w = Math.ceil(w * 1.5);
      if (e.tone === 'bad' && G.gold  < 80)  w = Math.ceil(w * 1.3);
      for (let i = 0; i < w; i++) weighted.push(e);
    });
    if (weighted.length) _fireEvent(weighted[Math.floor(Math.random() * weighted.length)]);
  } else {
    delete document.getElementById('btn-events').dataset.event;
  }
}

/** Fire one named event (an id or a record), past the roll, the turn's slot, the cooldown and the
 *  gate (it still needs its city and its man). opts.as: another people's version, shown as a preview
 *  that applies nothing. The debug panel's way in: many gates can't be arranged to order. */
function fireEventById(idOrRec, opts) {
  const rec = typeof idOrRec === 'string' ? _evRec(idOrRec) : idOrRec;
  if (!rec) return false;
  if (opts && opts.as && !II.utils.isPlayerKey(opts.as)) {
    const spec = _evSpec(rec, { id: rec.id, as: opts.as });
    if (spec) showEventPopup(spec);
    return !!spec;
  }
  G.eventFiredThisTurn = false;   // the once-per-turn guard is the point of bypassing
  return _fireEvent(rec);
}

II.decisions.define('event', {
  prio: 4,
  build: a => {
    const rec = _evRec(a.id);
    if (rec && rec.recheck && _evFails(_evAs(rec, II.utils.playerKey()).when)) return null;   // held a turn, and what brought it has passed
    return rec ? _evSpec(rec, a) : null;
  },
  lapse: a => _evLapseLine(a),
});

/** The chronicle's line when an event can't stand any more (its city, man or power gone). */
function _evLapseLine(a) {
  const rec = _evRec(a.id), pk = II.utils.playerKey();
  return rec ? 'The moment passes: ' + _evFill(_evVersion(rec, pk).title, rec, a, pk) + '.' : '';
}

/** A load: the pop-up and what it held belong to the campaign before it (decisions.js clearScreen). */
function clearEventScreen() {
  const el = document.getElementById('eventscreen');
  if (el) el.style.display = 'none';
  const b = document.getElementById('btn-endturn');
  if (b) b.disabled = false;
  pendingEvent = null;
}

window.showEventPopup = showEventPopup;
window.setEventsDeferred = setEventsDeferred;
window.drainDeferredEvents = drainDeferredEvents;

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
// ── Towns that rose: which, whose now, what holds them, and the way to go and look ───────────
II.decisions.define('towns_risen', {
  prio: 5,   // a notice: after the turn's story
  build: a => {
    const towns = (a.ids || []).map(id => R(id)).filter(Boolean);
    if (!towns.length) return null;
    const WORD = ['', 'One', 'Two', 'Three', 'Four', 'Five'];
    return {
      title: towns.length === 1 ? towns[0].name + ' Rises' : (WORD[towns.length] || towns.length) + ' Towns Rise',
      eyebrow: 'A rising',
      type: 'bad',
      body: a.why || '',
      rows: towns.map(r => {
        const holder = r.owner && !II.utils.isPlayerKey(r.owner) && typeof FACTION_DATA !== 'undefined' && FACTION_DATA[r.owner] ? FACTION_DATA[r.owner].name : '';
        const prov = (typeof PROVINCE_GROUPS !== 'undefined' && PROVINCE_GROUPS[r.province] && PROVINCE_GROUPS[r.province].name) || '';
        return { label: r.name, sub: holder && prov ? holder + ' · ' + prov : holder || prov,
          glyph: 'gladii', value: (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0),
          go: () => { if (II.alerts && II.alerts.focus) II.alerts.focus(r.id); } };
      }),
    };
  },
});
/** Towns have risen against the player: say which. Each rising is its own notice. */
function townsRisen(ids, why) {
  if (!ids || !ids.length) return;
  II.decisions.open('towns_risen', { ids: ids.slice(), why: why || '' }, { key: ((G && G.turn) || 0) + ':' + ids.join(',') });
}

II.events = Object.assign(II.events || {}, {
  townsRisen,
  showPopup: showEventPopup,
  glyph:     _evGlyph,
  clear:     clearEventScreen,
  roll:      rollForEvent,
  pool:      EVENTS,        // the records: the debug panel's tools and the councils' (politics-events.js)
  fire:      fireEventById,
  get:       _evRec,
  // A follow-up's (events-followups.js): its args from the parent's, whether it stands now (asked dry),
  // its firing with them, its lapse line.
  carry:     _evCarry,
  stands:    (rec, a) => _evResolve(rec, _evVersion(rec, II.utils.playerKey()), a, true),
  fireWith:  _fireEvent,
  lapseLine: _evLapseLine,
  holds:     w => !_evFails(w),
  fails:     _evFails,
  blockedBy: eventBlockedBy,
  version:   _evVersion,
  as:        _evAs,   // the record as a people has it: its own when and place (the follow-ups', the beats')
  status:    _evStatus,
  tokenGaps: _evTokenGaps,
  artId:     _evArtId,
  art:       _evArt,
  artSrc:    _evArtSrc,
  artPainted: _evArtPainted,
  spec:      _evSpec,
  forPeople: _evFor,
  turnIncome: eventTurnIncome,
  count:     countEventPopup,
  addFx:     (key, def) => { _EV_MORE[key] = def; },   // an effect key of another file's (events-reactions.js)
  addToken:  (key, def) => { _EV_TOKENS_MORE[key] = def; },   // a token of another file's (events-catalogue.js)
  // The crises' (events-crises.js): an effect's rows and its applying for a record and its args; a kind's cities,
  // best first, and an event's; whether the treasury runs short.
  rows:      (c, rec, a) => _evRows(c || {}, { rec: rec || {}, a: a || {} }),
  apply:     (c, rec, a) => _evApply(c || {}, { rec: rec || { id: 'crisis' }, a: a || {} }),
  cities:    kind => (_EV_CITIES[kind] || _EV_CITIES.random)(),
  citiesOf:  (kind, a) => _evCities(kind, a || {}),
  poor:      _evPoor,
});
