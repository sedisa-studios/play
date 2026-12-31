// ── Faction flavour ──────────────────────────────────────────────────────────
// docs/features/Implemented/faction-flavour.md. Reads FACTION_FLAVOUR (data-flavour.js): a
// faction's flavour is the neutral default, then its culture's entry, then its own,
// merged once per faction and cached. No lookup falls back to Rome.
//
// Shared code asks here instead of naming Rome: II.flavour.t('assimilation.noun'),
// II.flavour.playerName(). Strings are concatenated at the call site, as everywhere
// else in the codebase — there is no templating.

const _flavourCache = {};

II.startDates.onChange(() => { Object.keys(_flavourCache).forEach(k => { delete _flavourCache[k]; }); });

function _flavourMerge(into, from) {
  for (const k of Object.keys(from)) {
    const v = from[k];
    into[k] = (v && typeof v === 'object' && !Array.isArray(v)) ? _flavourMerge(Object.assign({}, into[k]), v) : v;
  }
  return into;
}

/** The merged flavour entry of a faction (default: the player's). */
function flavourOf(fid) {
  const id = fid || II.utils.playerKey();
  if (_flavourCache[id]) return _flavourCache[id];
  const F = FACTION_FLAVOUR, fd = FACTION_DATA[id];
  const out = _flavourMerge({}, F.default);
  if (fd && fd.culture && F.cultures[fd.culture]) _flavourMerge(out, F.cultures[fd.culture]);
  if (F.factions[id]) _flavourMerge(out, F.factions[id]);
  return (_flavourCache[id] = out);
}

/** A term by dotted key — t('assimilation.noun'), t('ranks') — for a faction (default: the player). */
function flavourTerm(key, fid) {
  return key.split('.').reduce((o, k) => (o == null ? o : o[k]), flavourOf(fid).terms);
}

/** A term with its first letter capitalised — tCap('seer') 'The haruspex'. */
function flavourTermCap(key, fid) {
  const s = String(flavourTerm(key, fid));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The player's people as an adjective, in the form the sentence needs:
 *  adj() 'Roman', adj('Cap') 'Roman', adj('a') 'a Roman', adj('A') 'A Roman' (an before a vowel).
 *  A faction with no adjective of its own reads 'your' / 'Your' in every form. */
function flavourAdj(form, fid) {
  const a = flavourTerm('adj', fid);
  if (!a) return (form === 'Cap' || form === 'A') ? 'Your' : 'your';
  if (form === 'a' || form === 'A') return form + (/^[AEIOU]/.test(a) ? 'n ' : ' ') + a;
  return a;
}

/** A building's display name and per-tier flavour lines: BUILDING_CATALOG under the faction's overrides. */
function flavourBuilding(id, fid) {
  const def = BUILDING_CATALOG[id] || { tiers: [] };
  const o = flavourOf(fid).buildings[id] || {};
  return {
    name: o.name || def.name || String(id).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
    flavour: def.tiers.map((t, i) => (o.flavour && o.flavour[i]) || t.flavour || ''),
  };
}

/** True when a faction (default: the player) runs a faction-only system — has('senate'). */
function flavourHas(module, fid) {
  return flavourOf(fid).modules.includes(module);
}

/** The formations a faction's side may order — Line, Wedge and its signature (default: the player). */
function flavourFormations(fid) {
  return flavourOf(fid).formations;
}

/** An omen table (OMENS / NAVAL_OMENS) in a faction's words: each entry with its flavour's
 *  label / flavour override laid over it; the mechanics are the entry's own. */
function flavourOmens(table, fid) {
  const ov = flavourOf(fid).omens;
  const out = {};
  Object.keys(table).forEach(id => { out[id] = ov[id] ? Object.assign({}, table[id], ov[id]) : table[id]; });
  return out;
}

/** 'a' or 'an' before a word — article('Amicus') 'an Amicus'. */
function flavourArticle(word) {
  return (/^[AEIOU]/i.test(word) ? 'an ' : 'a ') + word;
}

/** The player's realm, by name. */
function flavourPlayerName() {
  return fac(II.utils.playerKey()).name;
}

/** The player's seat — the city holding their capital today — else the realm's name. */
function flavourPlayerCapitalName() {
  const seat = factionCapitalRegion(II.utils.playerKey());
  return seat ? seat.name : flavourPlayerName();
}

II.flavour = Object.assign(II.flavour || {}, {
  of:                flavourOf,
  t:                 flavourTerm,
  has:               flavourHas,
  tCap:              flavourTermCap,
  adj:               flavourAdj,
  building:          flavourBuilding,
  formations:        flavourFormations,
  omens:             flavourOmens,
  article:           flavourArticle,
  playerName:        flavourPlayerName,
  playerCapitalName: flavourPlayerCapitalName,
});
