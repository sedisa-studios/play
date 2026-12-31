// ─────────────────────────────────────────────────────────────────────────────
// armies-aboard.js — whose men are whose aboard a fleet (bug list S5). II.aboard.
//
// A fleet is one hold (army.units), but each unit sails with the general it boarded with: unit.sailsWith
// is his id, or 'none' for men who came without one. His men and he are a party. A landing — ashore on your
// own coast, or an assault from the sea — is made by parties: each lands as its own army under its own
// general, and those not sent stay aboard (armies-naval.js disembarkFleet, armies.js armyAttack).
//
// passengerGenerals is the order they stand in: the first with men leads an assault (generals.js
// battleCommander). A unit with no mark (an older save, an AI's fleet) is the first general's; one whose
// general is gone is nobody's.
//
// An assault by some of them sets the others aside (setOut), so the battle, its odds and its losses see only the
// men who land; back() returns them to the hold when it is over, however it ended.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const NONE = 'none';
  const menOf = units => units.reduce((s, u) => s + (Number(u.figureCount) || 0), 0);
  const generalsOf = fleet => (fleet.passengerGenerals || []).map(id => G.generals && G.generals[id]).filter(Boolean);
  function keyOf(fleet, u, gens) {
    const k = u.sailsWith === undefined ? (gens[0] ? gens[0].id : NONE) : u.sailsWith;
    return gens.some(g => g.id === k) ? k : NONE;
  }

  /** The parties aboard, the generals in their order, then the men without one: [{ id, gen, units, men }]. */
  function parties(fleet) {
    if (!fleet) return [];
    const gens = generalsOf(fleet), units = (fleet.units || []).filter(Boolean);
    const of = id => units.filter(u => keyOf(fleet, u, gens) === id);
    const out = gens.map(g => ({ id: g.id, gen: g, units: of(g.id) }));
    const rest = of(NONE);
    if (rest.length) out.push({ id: NONE, gen: null, units: rest });
    return out.map(p => Object.assign(p, { men: menOf(p.units) }));
  }
  /** The parties with men, and of them those named (ids; none named, or none of them aboard: all). */
  const ashore = fleet => parties(fleet).filter(p => p.units.length);
  function chosen(fleet, ids) {
    const all = ashore(fleet), some = all.filter(p => (ids || []).indexOf(p.id) >= 0);
    return some.length ? some : all;
  }
  /** Who leads the landing: the first general aboard with men (none with men: the first). */
  function leader(fleet) {
    const p = ashore(fleet).find(q => q.gen);
    return p ? p.gen : generalsOf(fleet)[0] || null;
  }
  /** He leads the landing from now on. */
  function setLead(fleet, genId) {
    const l = (fleet && fleet.passengerGenerals) || [];
    if (l.indexOf(genId) < 0) return false;
    fleet.passengerGenerals = [genId].concat(l.filter(id => id !== genId));
    return true;
  }

  /** Mark the units that carry no mark yet, before another general comes aboard or two fleets join. */
  function mark(fleet) {
    const gens = generalsOf(fleet);
    (fleet.units || []).forEach(u => { if (u && u.sailsWith === undefined) u.sailsWith = keyOf(fleet, u, gens); });
  }
  /** Units come aboard with a general (null: without one). */
  const board = (units, gen) => units.forEach(u => { u.sailsWith = gen ? gen.id : NONE; });
  /** Units step ashore: the mark goes. */
  const land = units => { units.forEach(u => { delete u.sailsWith; }); return units; };

  /** The fleet as an assault by those named would have it (the odds count it): a copy, its men only theirs. */
  function landing(fleet, ids) {
    const ps = chosen(fleet, ids), v = Object.assign({}, fleet, { units: [].concat(...ps.map(p => p.units)), passengerGenerals: ps.filter(p => p.gen).map(p => p.id) });
    rebuildLegacyShadowsFromUnits(v);
    return v;
  }
  /** An assault by those named: the others are set aside until back(). */
  function setOut(fleet, ids) {
    mark(fleet);
    const ps = chosen(fleet, ids), units = [].concat(...ps.map(p => p.units)), gens = ps.filter(p => p.gen).map(p => p.id);
    fleet._aside = { units: (fleet.units || []).filter(u => u && units.indexOf(u) < 0), generals: (fleet.passengerGenerals || []).slice() };
    fleet.units = units;
    fleet.passengerGenerals = gens;
    rebuildLegacyShadowsFromUnits(fleet);
  }
  /** The assault over: those set aside are in the hold again, beside whoever came back to it. */
  function back(fleet) {
    const a = fleet && fleet._aside;
    if (!a) return;
    delete fleet._aside;
    const here = fleet.passengerGenerals || [];
    fleet.units = a.units.concat(fleet.units || []);
    // (as they stood; the fallen are gone from G.generals, those now ashore lead armies of their own)
    fleet.passengerGenerals = a.generals.filter(id => here.indexOf(id) >= 0 || (G.generals[id] && G.generals[id].armyId === fleet.id));
    rebuildLegacyShadowsFromUnits(fleet);
  }

  II.aboard = Object.assign(II.aboard || {}, { NONE, parties, ashore, chosen, leader, setLead, mark, board, land, landing, setOut, back });
})();
