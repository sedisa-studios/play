// ── MAP MODES ───────────────────────────────────────────────────────────────
//
// Overlay colour schemes for the campaign map. Instead of always painting each
// territory by its owner's faction colour, the active map mode decides the
// per-region fill. `drawTerritoryLayer()` in map.js calls into the resolvers
// here (mapModeRegionStyle / mapModeOwnerFill) instead of reading
// fac(region.owner).fill directly.
//
// State (window.mapMode) is UI-only and NOT persisted in G — SAVE_VERSION is
// untouched and old saves load unchanged. The default 'political' mode
// reproduces the legacy owner-coloured render byte-for-byte.
//
// Each MAP_MODES entry:
//   id      — key stored in window.mapMode
//   label   — short label for the picker / legend
//   merge   — true:  same-owner territories fuse into one union shape at far
//                    zoom (the EU4 "country view"). Use for owner-keyed modes
//                    (political, diplomacy) where every province of an owner
//                    shares one colour.
//             false: per-region fills at every zoom. Use for heatmaps and
//                    categorical modes where each province carries its own
//                    value (unrest, romanization, economy, …).
//   style       — (region) => fill colour string. Resolves one region's fill.
//   ownerStyle  — (owner)  => fill colour string. Only consulted by the union
//                    (merge) path; defaults to the owner's faction fill.
//   alpha       — optional fixed fill alpha (0..1). null/omitted means the
//                    caller keeps its selection/hover-driven alpha.

window.mapMode = window.mapMode || 'political';

// ── Diplomacy stance palette ──────────────────────────────────────────────────
// The player's relationship to a territory's owner, bucketed into a handful of
// readable categories. One table drives the fills, the key and its ? lines (docs/mockups/map-key/):
// one red (war), your subjects a light shade of your own blue.
const DIPLO_STANCES = {
  self:        { label: 'Your realm',    color: '#1f6bff', help: 'Your own cities.' },
  subject:     { label: 'Your subjects', color: '#8fb8ee', help: 'Clients and vassals sworn to you.' },
  alliance:    { label: 'Allies',        color: '#2e9e4f', help: 'Bound to fight beside you.' },
  pact:        { label: 'Pact or truce', color: '#36b7b4', help: 'A truce, a non-aggression pact or a trade pact.' },
  peace:       { label: 'At peace',      color: '#e2dccd', help: 'No pact and no war.' },
  cold_war:    { label: 'Cold war',      color: '#e8871a', help: 'At peace, but hostile to you.' },
  war:         { label: 'At war',        color: '#cc2020', help: 'At war with you.' },
  independent: { label: 'Independent',   color: '#77716a', help: 'A people under no great power.' },
};
const DIPLO_ALPHA = 0.60;   // over Political's 0.40 (map-regions.js FILL_ALPHA): the stances hold over the ground

/** Bucket an owner into a DIPLO_STANCES key from the player's perspective. */
function diploStanceForOwner(owner) {
  if (owner === II.utils.playerKey()) return 'self';
  // diplomacy-subjugation §8: subjects tint as an extension of your sphere
  // (vassals AND client minors — checked before the independent bucket).
  if (G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[owner]
      && G.diplomacy.subjects[owner].liege === II.utils.playerKey()) return 'subject';
  if (isIndependentOwner(owner)) return 'independent';
  const f = (G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions[owner] : null;
  switch (f && f.state) {
    case 'war':                       return 'war';
    case 'cold_war':                  return 'cold_war';
    case 'truce': case 'nap': case 'trade': return 'pact';
    case 'alliance':                  return 'alliance';
    default:                          return 'peace';   // peace / neutral / no contact
  }
}

/** Diplomacy fill colour for an owner: its stance toward you. Another power's subject too — never its
 *  liege's colour, which no key could hold and which hid a war behind a sphere's tint. */
function diploOwnerColor(owner) {
  return DIPLO_STANCES[diploStanceForOwner(owner)].color;
}

// ── Gradient ramps (heatmap modes) ────────────────────────────────────────────
// A ramp is an ascending list of { at: 0..1, c: [r,g,b] } stops. rampColor()
// interpolates a value's colour; the key's bar is built from the same stops (renderMapModeLegend),
// so bar and map never drift apart.
function rampColor(t, stops) {
  t = clamp(t, 0, 1);
  let lo = stops[0], hi = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i].at && t <= stops[i + 1].at) { lo = stops[i]; hi = stops[i + 1]; break; }
  }
  const span = (hi.at - lo.at) || 1;
  const k = (t - lo.at) / span;
  const r = Math.round(lerp(lo.c[0], hi.c[0], k));
  const g = Math.round(lerp(lo.c[1], hi.c[1], k));
  const b = Math.round(lerp(lo.c[2], hi.c[2], k));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

// Foreign (brick, apart from Not yours' near-black) → partly assimilated (bronze) → fully yours (gold).
const ROMZ_RAMP = [
  { at: 0,    c: [150, 72, 48]  },
  { at: 0.5,  c: [170, 130, 60] },
  { at: 1,    c: [232, 200, 98] },
];

// Calm (green) → tension (amber) → revolt (red): your own cities.
const REVOLT_RAMP = [
  { at: 0,    c: [70, 120, 70]  },
  { at: 0.5,  c: [200, 150, 50] },
  { at: 1,    c: [180, 50, 40]  },
];
// The disquiet your agents stirred abroad: its own scale (it is good for you, not the red of your revolt).
const STIR_RAMP = [
  { at: 0,    c: [95, 105, 115] },
  { at: 1,    c: [70, 175, 230] },
];
const NEUTRAL_COLOR = 'rgb(40,38,34)';   // not yours, or not known: muted under the heatmaps
const PACIFY_COLOR  = '#6f57a6';         // recently conquered, still settling

// Heatmap fills sit at a fixed alpha so values read consistently regardless of
// selection/hover (selection is still shown by the separate outline pass).
const HEATMAP_ALPHA = 0.62;

/**
 * Per-region revolt danger in 0..1, from the player's perspective.
 * Fragility = how un-romanized a province is, AMPLIFIED by how close the global
 * unrest is to the rebellion threshold (revolts only roll above G.unrest 70, so
 * the empire reads calm until unrest climbs). Non-player land has no risk.
 */
function regionRevoltRisk(region) {
  if (!region || region.owner !== II.utils.playerKey()) return 0;
  // A city of yours whose resistance your men don't hold (settlement.js, resistance v2): by how much (its pressure);
  // from where it may rise, near revolt.
  const occ = II.settlement && II.settlement.view ? II.settlement.view(region) : null;
  if (occ && occ.rise > 0) return Math.min(1, 0.5 + occ.rise * 2);
  if (occ && occ.pressure > 0) return Math.min(0.45, 0.15 + occ.pressure / 60);
  const fragility = clamp(1 - (region.romanization || 0) / 100, 0, 1);
  const globalPush = clamp(((G.unrest || 0) - 45) / 30, 0, 1);  // 0 at ≤45 → 1 at ≥75
  return fragility * globalPush;
}

/** The disquiet your agents stirred in someone else's city, 0..1 (1 = it revolts) — only while
 *  you know the city (espionage.js). */
function regionKnownDisquiet(region) {
  if (!region || II.utils.isPlayerKey(region.owner) || !II.espionage.knows(region)) return 0;
  return clamp((region.disquiet || 0) / ESPIONAGE_CONSTANTS.disquietRevolt, 0, 1);
}

// ── Intelligence: what you know of each city (espionage.js) ───────────────────
// Counted (an agent's report, your client), an agent on the way, a city a free agent could go to,
// in sight, charted. Worked out once a frame (prepare) — "could go" asks every city whether an
// agent may be posted there. (Your envoys' courts are diplomacy's: their mark on the town.)
const INTEL_CATEGORIES = {
  yours:   { label: 'Your land',         color: '#1f6bff', help: 'Your own cities.' },
  counted: { label: 'Garrison known',    color: '#f2b705', help: 'An agent of yours reports it, or it is your subject’s.' },
  coming:  { label: 'Agent arriving',    color: '#a456d8', help: 'Your agent gets there next turn.' },
  open:    { label: 'Agent can be sent', color: '#45b35e', help: 'Beside your land or an army of yours, and an agent is free.' },
  sight:   { label: 'Seen',              color: '#c2b8a3', help: 'In sight now; its garrison unknown.' },
  charted: { label: 'Out of sight',      color: '#4a4640', help: 'Mapped once, not seen now.' },
};
let _intelCat = new Map();
function intelCategory(region, freeAgent) {
  if (II.utils.isPlayerKey(region.owner)) return 'yours';
  const E = II.espionage, k = E.knowledge(region);
  if (k === 'intel' || k === 'full') return 'counted';
  const a = E.agentAt(region.id);
  if (a && E.status(a) === 'travelling') return 'coming';
  if (freeAgent && E.postable(region).ok) return 'open';
  return k === 'observed' ? 'sight' : 'charted';
}

/** A city's income on the Economy map: yours as the treasury counts it, someone else's its land's —
 *  what you would collect, as the city's card says. */
function economyValue(region) {
  return II.utils.isPlayerKey(region.owner) ? regionNetIncome(region) : (region.income || 0);
}
/** The richest city's gold a turn (at least 1): the top of the Economy scale. */
function economyMax() {
  let m = 1;
  G.regions.forEach(function (r) { if (r) { const v = economyValue(r); if (v > m) m = v; } });
  return m;
}

/** A category table's rows for the key: { swatch, label, help }. */
function keyRows(T) {
  return Object.keys(T).map(function (k) { return { swatch: T[k].color, label: T[k].label, help: T[k].help }; });
}

// ── Categorical palettes ──────────────────────────────────────────────────────
// Province special traits (REGION_TRAITS) grouped by what they grant. One table
// drives both fills and legend; provinces without a trait read muted.
const TRAIT_CATEGORIES = {
  income_bonus:     { label: 'Trade / income',  color: '#d8b441', help: 'Gold a turn, once for the province.' },
  inf_per_turn:     { label: 'Infantry',        color: '#c46a2c', help: 'One infantry a turn, in one city.' },
  cav_per_turn:     { label: 'Cavalry',         color: '#9a5fb0', help: 'One cavalry a turn, in one city.' },
  fort_discount:    { label: 'Fortifications',  color: '#5f8ab0', help: 'Forts cost less in the province.' },
  recruit_discount: { label: 'Recruitment',     color: '#3a9b8c', help: 'Recruiting costs less in the province.' },
  unrest_reduction: { label: 'Stability',       color: '#5fa85f', help: 'Less unrest a turn, in one city.' },
};
const TRAIT_NONE_COLOR = 'rgb(48,45,40)';

/** Trait type for a region: its own city trait, else its province trait, else null. */
function regionTraitType(region) {
  if (!region || typeof REGION_TRAITS === 'undefined') return null;
  const here = REGION_TRAITS[region.id];
  if (here && here.type) return here.type;
  const prov = REGION_TRAITS[region.province];
  return (prov && prov.type) || null;
}

// Gameplay terrain (battle-relevant), keyed to data-game.js regionTerrainKey().
const TERRAIN_CATEGORIES = {
  med:    { label: 'Open plain', color: '#9ec76e' },   // light green
  forest: { label: 'Forest',     color: '#2f5530' },   // dark green
  hill:   { label: 'Hill',       color: '#8c6a48' },   // earth brown (between the greens and the sand)
  desert: { label: 'Desert',     color: '#d8a64e' },   // sandy (distinct from greens)
};

// Sea-terrain categories (naval-combat) — colour sea zones in the Terrain map mode
// by their WATER_ZONE_TERRAIN tag. Blue family so they still read as water.
const SEA_TERRAIN_CATEGORIES = {
  deep:    { label: 'Deep Sea',    color: '#16456b' },  // dark navy
  coastal: { label: 'Coastal Sea', color: '#2d7a93' },  // teal-blue
  strait:  { label: 'Strait',      color: '#5fb0cf' },  // bright cyan — narrows pop
};
window.SEA_TERRAIN_CATEGORIES = SEA_TERRAIN_CATEGORIES;

// Categorical modes share the heatmap overlay alpha for consistent readability.
const CATEGORY_ALPHA = HEATMAP_ALPHA;

// ── Value ramp (Economy): poor (cold) → rich (gold) ───────────────────────────
// (The Military mode — every garrison's men — went with the agents, 2026-10-25: a garrison is
// known only where an agent counts it, espionage.js.)
const ECON_RAMP = [
  { at: 0,   c: [60, 70, 90]   },
  { at: 0.5, c: [150, 130, 60] },
  { at: 1,   c: [240, 205, 90] },
];

// Value modes normalize against the current max across all regions, recomputed
// once per frame by their prepare() hook (mapModePrepare → mode.prepare()).
let _econMax = 1;

const MAP_MODES = {
  political: {
    id: 'political',
    label: 'Political',
    merge: true,
    style: function (region) { return fac(region.owner).fill; },
  },
  diplomacy: {
    id: 'diplomacy',
    label: 'Diplomacy',
    merge: true,
    alpha: DIPLO_ALPHA,
    style:      function (region) { return diploOwnerColor(region.owner); },
    ownerStyle: function (owner)  { return diploOwnerColor(owner); },
    legend: function () {
      // your envoys' courts: the envoy's own mark on the town (map-towns.js), not a fill
      return keyRows(DIPLO_STANCES).concat([{ mark: 'envoy', label: 'Your envoy', help: 'Your envoy sits at this court.' }]);
    },
  },
  // What you know of each city — the agents' map (espionage.js).
  intelligence: {
    id: 'intelligence',
    label: 'Intelligence',
    merge: false,
    alpha: CATEGORY_ALPHA,
    prepare: function () {
      const free = II.espionage.free().length > 0;
      _intelCat = new Map();
      G.regions.forEach(function (r) { if (r) _intelCat.set(r.id, intelCategory(r, free)); });
    },
    style: function (region) {
      return INTEL_CATEGORIES[_intelCat.get(region.id) || 'charted'].color;
    },
    legend: function () { return keyRows(INTEL_CATEGORIES); },
  },
  // Your cities' assimilation; others' muted (it is yours that counts).
  romanization: {
    id: 'romanization',
    get label() { return II.flavour.t('assimilation.noun'); },
    merge: false,
    alpha: HEATMAP_ALPHA,
    style: function (region) {
      if (!II.utils.isPlayerKey(region.owner)) return NEUTRAL_COLOR;
      return rampColor((region.romanization || 0) / 100, ROMZ_RAMP);
    },
    legend: function () {
      return [{ ramp: ROMZ_RAMP, title: 'Your cities', lo: 'Foreign', hi: II.flavour.t('assimilation.adj'),
                help: 'How far each of your cities has taken to your ways.' },
        { swatch: NEUTRAL_COLOR, label: 'Not yours', help: 'Someone else’s city.' }];
    },
  },
  // Unrest: your cities' revolt risk, and the disquiet your agents stirred abroad, each on its own ramp.
  unrest: {
    id: 'unrest',
    label: 'Unrest',
    merge: false,
    alpha: HEATMAP_ALPHA,
    style: function (region) {
      if (!region) return NEUTRAL_COLOR;
      if (!II.utils.isPlayerKey(region.owner)) {
        const d = regionKnownDisquiet(region);
        return d > 0 ? rampColor(d, STIR_RAMP) : NEUTRAL_COLOR;
      }
      const risk = regionRevoltRisk(region);
      // held, but still foreign: its own colour (resistance v2), until assimilation wears its lasting part away
      const res = II.settlement && II.settlement.view ? II.settlement.view(region) : null;
      if (res && res.lasting > 0 && !(res.pressure > 0) && !(risk >= 0.25)) return PACIFY_COLOR;
      return rampColor(risk, REVOLT_RAMP);
    },
    legend: function () {
      return [
        { ramp: REVOLT_RAMP, title: 'Your cities', lo: 'Calm', hi: 'Revolt', help: 'How near each of your cities is to revolt: how much of its resistance your men don\'t hold, and the realm\'s unrest.' },
        { swatch: PACIFY_COLOR, label: 'Held, still foreign', help: 'Held for now, but not yet yours: its lasting resistance only ' + romanizationLabels().noun.toLowerCase() + ' wears away.' },
        { ramp: STIR_RAMP, title: 'Stirred by your agents', lo: 'A little', hi: 'Ready to rise', help: 'Cities abroad your agents have stirred.' },
        { swatch: NEUTRAL_COLOR, label: 'Others', help: 'Not yours, and not stirred.' },
      ];
    },
  },
  traits: {
    id: 'traits',
    label: 'Traits',
    merge: false,
    alpha: CATEGORY_ALPHA,
    style: function (region) {
      const t = regionTraitType(region);
      return (t && TRAIT_CATEGORIES[t]) ? TRAIT_CATEGORIES[t].color : TRAIT_NONE_COLOR;
    },
    legend: function () {
      return keyRows(TRAIT_CATEGORIES).concat([{ swatch: TRAIT_NONE_COLOR, label: 'No trait', help: 'Nothing special.' }]);
    },
  },
  terrain: {
    id: 'terrain',
    label: 'Terrain',
    merge: false,
    alpha: CATEGORY_ALPHA,
    style: function (region) {
      const k = (typeof regionTerrainKey === 'function') ? regionTerrainKey(region) : 'med';
      return (TERRAIN_CATEGORIES[k] || TERRAIN_CATEGORIES.med).color;
    },
    legend: function () {
      return keyRows(TERRAIN_CATEGORIES).concat(keyRows(SEA_TERRAIN_CATEGORIES).map(function (r) { r.sea = true; return r; }));
    },
  },
  // Your cities' income as the treasury counts it; others' their land's (economyValue). On a square-root
  // scale: one rich capital doesn't push every other city to the poor end.
  economy: {
    id: 'economy',
    label: 'Economy',
    merge: false,
    alpha: HEATMAP_ALPHA,
    prepare: function () {
      const was = _econMax;
      _econMax = economyMax();
      if (_econMax !== was) renderMapModeLegend();          // the key's top figure follows the richest city
    },
    style: function (region) {
      return rampColor(Math.sqrt(Math.max(0, economyValue(region)) / _econMax), ECON_RAMP);
    },
    legend: function () {
      return [{ ramp: ECON_RAMP, title: 'Gold a turn', lo: '0 Au', hi: economyMax() + ' Au',
                help: 'Yours as your treasury counts it; others’ from their land.' }];
    },
  },
};

/** Active mode object, always defined (falls back to political). */
function activeMapMode() {
  return MAP_MODES[window.mapMode] || MAP_MODES.political;
}

/** True when the active mode wants same-owner territories merged at far zoom. */
function mapModeMerges() {
  return activeMapMode().merge !== false;
}

/** Per-frame precompute hook for value modes (called once before per-region fills). */
function mapModePrepare() {
  const m = activeMapMode();
  if (typeof m.prepare === 'function') m.prepare();
}

/**
 * Per-region fill under the active mode.
 * Returns { fill, alpha } — alpha null means "use the caller's own alpha".
 */
function mapModeRegionStyle(region) {
  const mode = activeMapMode();
  return {
    fill: mode.style(region),
    alpha: (typeof mode.alpha === 'number') ? mode.alpha : null,
  };
}

/** Union fill colour for an owner (merge modes only). */
function mapModeOwnerFill(owner) {
  const mode = activeMapMode();
  if (typeof mode.ownerStyle === 'function') return mode.ownerStyle(owner);
  return fac(owner).fill;
}

/** Switch modes and repaint. No-op for an unknown id. */
/** Whether a mode is on offer: Intelligence only under fog of war (with none, every city is known and
 *  its map is one colour — the debug panel's switch, or a game saved while it was off). */
function mapModeOffered(id) {
  return id !== 'intelligence' || !!(II.fog && II.fog.active());
}

function setMapMode(id) {
  if (!MAP_MODES[id] || !mapModeOffered(id)) return;
  window.mapMode = id;
  syncMapModeMenu();
  if (typeof drawMap === 'function') drawMap();
}

/** Step to the next registered mode (handy for a keyboard toggle). */
function cycleMapMode() {
  const ids = Object.keys(MAP_MODES).filter(mapModeOffered);
  const i = ids.indexOf(window.mapMode);
  setMapMode(ids[(i + 1) % ids.length]);
}

// ── Picker UI ────────────────────────────────────────────────────────────────
// A 'Map' button in the topbar (#btn-mapmode) toggles a dropdown (#map-mode-menu, markup in the entry
// points): the modes as tiles, each with its glyph, the active one lit. The active mode's key stands on
// the map, bottom-left, while any mode but Political is on (#map-mode-key, made here), with a ✕ back to
// Political — so its colours keep their key once the menu closes. (Campaign UI rework, nav-panels slice.)

const MAP_MODE_GLYPH = {
  political: 'vexillum', diplomacy: 'caduceus', intelligence: 'oculus', romanization: 'capitolium',
  unrest: 'torch', traits: 'sol', terrain: 'charta', economy: 'aureus',
};

function buildMapModeMenu() {
  const list = document.getElementById('map-mode-menu-list');
  if (!list) return;
  list.innerHTML = Object.keys(MAP_MODES).map(function (id) {
    return '<button type="button" class="map-mode-tile" data-mode="' + id + '" role="menuitemradio">'
      + '<span class="roman-ico roman-ico--' + (MAP_MODE_GLYPH[id] || 'charta') + '" aria-hidden="true"></span>'
      + '<span>' + escapeHtml(MAP_MODES[id].label) + '</span></button>';
  }).join('');
  // Keep the menu open after picking — lets you compare modes without reopening.
  Array.prototype.forEach.call(list.children, function (b) {
    b.addEventListener('click', function () { setMapMode(b.dataset.mode); });
  });
  syncMapModeMenu();
}

/** Reflect the active mode in the tiles and on the map's key. */
function syncMapModeMenu() {
  const off = !mapModeOffered(window.mapMode);      // the fog lifted while its mode was on
  if (off) window.mapMode = 'political';
  const list = document.getElementById('map-mode-menu-list');
  if (list) {
    Array.prototype.forEach.call(list.children, function (b) {
      const on = b.dataset.mode === window.mapMode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.hidden = !mapModeOffered(b.dataset.mode);
    });
  }
  renderMapModeLegend();
  if (off && typeof drawMap === 'function') drawMap();
}

// ── Dropdown open/close ──────────────────────────────────────────────────────
function isMapModeMenuOpen() {
  const m = document.getElementById('map-mode-menu');
  return !!m && m.classList.contains('is-open');
}

function openMapModeMenu() {
  const menu = document.getElementById('map-mode-menu');
  const btn  = document.getElementById('btn-mapmode');
  if (!menu || !btn) return;
  // Right-align the menu to the button and drop it just below the topbar.
  const r = btn.getBoundingClientRect();
  menu.style.top   = (r.bottom + 6) + 'px';
  menu.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
  menu.classList.add('is-open');
  menu.setAttribute('aria-hidden', 'false');
  btn.setAttribute('aria-expanded', 'true');
  syncMapModeMenu();
  // One of the topbar's panels: opening it closes the one open, and Esc closes it (II.nav).
  if (II.nav) II.nav.registerLayer('map:mode-menu', {
    priority: II.nav.NAV_PRI.NESTED_POPOVER,
    group: 'panel',
    isOpen: isMapModeMenuOpen,
    close: closeMapModeMenu,
    label: 'Map',
  });
}

function closeMapModeMenu() {
  const menu = document.getElementById('map-mode-menu');
  const btn  = document.getElementById('btn-mapmode');
  if (menu) { menu.classList.remove('is-open'); menu.setAttribute('aria-hidden', 'true'); }
  if (btn)  btn.setAttribute('aria-expanded', 'false');
  if (II.nav) II.nav.unregisterLayer('map:mode-menu');
}

/** Reset to the default mode (UI state, not saved in G) — called on new game / load. */
function resetMapMode() {
  window.mapMode = 'political';
  buildMapModeMenu();          // labels read the player's flavour (Romanization / Persianization …)
  syncMapModeMenu();
}

function toggleMapModeMenu() {
  if (isMapModeMenuOpen()) closeMapModeMenu(); else openMapModeMenu();
}

function initMapModePicker() {
  const btn = document.getElementById('btn-mapmode');
  if (!btn) return;                       // mobile / no topbar button
  buildMapModeMenu();
  btn.addEventListener('click', function (e) { e.stopPropagation(); toggleMapModeMenu(); });
  // Dismiss on outside click (Esc: its layer, II.nav).
  document.addEventListener('click', function (e) {
    if (!isMapModeMenuOpen()) return;
    const menu = document.getElementById('map-mode-menu');
    if (menu && !menu.contains(e.target) && e.target !== btn) closeMapModeMenu();
  });
}

// The key (docs/mockups/map-key/): one row per colour, the swatches and marks first and the scales at its
// foot, in every mode. Each swatch is the colour at the map's own strength (the mode's alpha) over a mid
// tone of the ground (--map-key-ground), as the map paints it. A ? beside the name puts each row's line
// beside it; with no room under the top bars, the rows go to two columns.
// Legend data contract (per mode, optional `legend()` returning an array):
//   swatch: { swatch: css colour, label, help?, sea? }  (sea: at full strength, as the sea zones are painted)
//   mark:   { mark: 'envoy', label, help? }             (a mark on the town, not a fill)
//   scale:  { ramp: [{ at, c: [r,g,b] }], title, lo, hi, help? }
// The key shows for every mode but Political (whose faction names already label the map); a mode
// with no legend shows its name and the ✕ alone.
let _keyHelp = false;
function mapModeKeyEl() {
  let el = document.getElementById('map-mode-key');
  if (el || !document.getElementById('btn-mapmode')) return el;
  el = document.createElement('div');
  el.id = 'map-mode-key';
  el.className = 'map-mode-key';
  el.hidden = true;
  el.addEventListener('click', function (e) {
    if (e.target.closest('[data-key-close]')) setMapMode('political');
    else if (e.target.closest('[data-key-help]')) { _keyHelp = !_keyHelp; renderMapModeLegend(); }
  });
  document.body.appendChild(el);
  // the room above it changes with the window and with the dock under it
  window.addEventListener('resize', fitMapModeKey);
  new MutationObserver(fitMapModeKey).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-alert-rows'] });
  return el;
}

/** A css colour (#rrggbb, rgb(), or [r,g,b]) at alpha a. */
function keyRgba(c, a) {
  if (Array.isArray(c)) return 'rgba(' + c.join(',') + ',' + a + ')';
  if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  return c.replace(/^rgb\(/, 'rgba(').replace(/\)$/, ',' + a + ')');
}

function keyRowHtml(it, alpha) {
  const help = it.help ? '<span class="map-mode-key__help">' + escapeHtml(it.help) + '</span>' : '';
  if (it.ramp) {
    const g = 'linear-gradient(90deg,' + it.ramp.map(function (s) { return keyRgba(s.c, alpha) + ' ' + Math.round(s.at * 100) + '%'; }).join(',') + ')';
    return '<div class="map-mode-key__row map-mode-key__row--ramp"><span></span><span class="map-mode-key__ramp">'
      + (it.title ? '<span class="map-mode-key__ramp-t">' + escapeHtml(it.title) + '</span>' : '')
      + '<i class="map-mode-key__bar" style="--ramp:' + g + '"></i><span class="map-mode-key__ends"><span>' + escapeHtml(it.lo || '')
      + '</span><span>' + escapeHtml(it.hi || '') + '</span></span></span>' + help + '</div>';
  }
  const sw = it.mark ? '<canvas class="map-mode-key__mark" data-mark="' + it.mark + '" aria-hidden="true"></canvas>'
    : '<i class="map-mode-key__sw' + (it.sea ? ' map-mode-key__sw--sea' : '') + '" style="--fill:' + keyRgba(it.swatch, it.sea ? 1 : alpha) + '"></i>';
  return '<div class="map-mode-key__row">' + sw + '<span>' + escapeHtml(it.label) + '</span>' + help + '</div>';
}

/** The envoy as the map draws it beside a court (map-towns.js): the legatus under a vexillum in your
 *  colours, ink round both, at a whole number of device px per art px. */
function paintKeyEnvoy(cv) {
  const MK = II.mapTowns && II.mapTowns.MK;
  if (!MK) return;
  const f = fac(II.utils.playerKey());
  const man = { g: 'rgb(240,200,80)', k: 'rgb(150,110,50)', h: 'rgb(58,36,20)', s: 'rgb(232,184,144)', w: 'rgb(250,246,236)', r: 'rgb(170,30,60)', f: 'rgb(58,36,20)' };
  const vex = { p: 'rgb(90,60,32)', v: f.dot || f.border, y: 'rgb(240,200,80)' };
  // the vexillum at the left, the man 2 px to its right, both standing on the bottom row (inside a 1 px ink rim)
  const parts = [{ rows: MK.vexillum, cols: vex, x: 1 }, { rows: MK.legatus, cols: man, x: 1 + MK.vexillum[0].length + 1 }];
  const W = parts[1].x + MK.legatus[0].length + 1, H = Math.max(MK.vexillum.length, MK.legatus.length) + 2;
  const on = new Map();
  parts.forEach(function (p) {
    const y0 = H - 1 - p.rows.length;
    p.rows.forEach(function (row, j) { for (let i = 0; i < row.length; i++) if (row[i] !== '.') on.set((p.x + i) + ',' + (y0 + j), p.cols[row[i]]); });
  });
  const dpr = window.devicePixelRatio || 1, ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;
  const k = Math.max(1, Math.round(2 * dpr * ui));                    // device px per art px
  cv.width = W * k; cv.height = H * k;
  cv.style.width = (W * k / (dpr * ui)) + 'px'; cv.style.height = (H * k / (dpr * ui)) + 'px';
  const g = cv.getContext('2d');
  const ink = 'rgb(' + (II.mapTowns.INKC || [38, 24, 14]).join(',') + ')';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = on.get(x + ',' + y);
    if (!c && (on.has((x - 1) + ',' + y) || on.has((x + 1) + ',' + y) || on.has(x + ',' + (y - 1)) || on.has(x + ',' + (y + 1)))) c = ink;
    if (c) { g.fillStyle = c; g.fillRect(x * k, y * k, k, k); }
  }
}

function renderMapModeLegend() {
  const el = mapModeKeyEl();
  if (!el) return;
  const mode = activeMapMode();
  if (mode.id === 'political') { el.hidden = true; el.innerHTML = ''; return; }
  const items = (typeof mode.legend === 'function') ? (mode.legend() || []) : [];
  const alpha = typeof mode.alpha === 'number' ? mode.alpha : HEATMAP_ALPHA;
  const ordered = items.filter(function (it) { return !it.ramp; }).concat(items.filter(function (it) { return it.ramp; }));
  const hasHelp = items.some(function (it) { return it.help; });
  el.hidden = false;
  el.classList.toggle('is-help', hasHelp && _keyHelp);
  el.innerHTML = '<div class="map-mode-key__hd"><span class="roman-ico roman-ico--' + (MAP_MODE_GLYPH[mode.id] || 'charta') + '" aria-hidden="true"></span>'
    + '<b>' + escapeHtml(mode.label) + '</b>'
    + (hasHelp ? '<button type="button" class="map-mode-key__q" data-key-help aria-pressed="' + _keyHelp + '" title="What the colours mean" aria-label="What the colours mean">?</button>' : '')
    + '<button type="button" class="map-mode-key__x" data-key-close title="Back to Political" aria-label="Back to Political">✕</button></div>'
    + (ordered.length ? '<div class="map-mode-key__list">' + ordered.map(function (it) { return keyRowHtml(it, alpha); }).join('') + '</div>' : '');
  el.querySelectorAll('canvas[data-mark="envoy"]').forEach(paintKeyEnvoy);
  fitMapModeKey();
}

/** More columns (up to three) while the key would reach up into the top bars (or the alert rail under them). */
function fitMapModeKey() {
  const el = document.getElementById('map-mode-key'), list = el && el.querySelector('.map-mode-key__list');
  if (!el || el.hidden || !list) return;
  el.classList.remove('is-cols');
  list.style.removeProperty('--rows');
  let top = 0;
  ['topbar', 'alert-rail'].forEach(function (id) {
    const b = document.getElementById(id);
    if (b && !b.hidden && b.offsetParent !== null) top = Math.max(top, b.getBoundingClientRect().bottom);
  });
  const n = list.children.length;
  for (let cols = 2; cols <= 3 && el.getBoundingClientRect().top < top + 8 && n >= cols; cols++) {
    list.style.setProperty('--rows', Math.ceil(n / cols));
    el.classList.add('is-cols');
  }
}

II.mapModes = Object.assign(II.mapModes || {}, {
  set:      setMapMode,
  get:      function () { return window.mapMode; },
  cycle:    cycleMapMode,
  list:     function () { return Object.keys(MAP_MODES); },
  registry: MAP_MODES,
  rebuild:  buildMapModeMenu,
  open:     openMapModeMenu,
  close:    closeMapModeMenu,
  reset:    resetMapMode,
});

// Scripts load after the markup, so the topbar button exists by now; guard anyway.
if (document.getElementById('btn-mapmode')) {
  initMapModePicker();
} else {
  document.addEventListener('DOMContentLoaded', initMapModePicker, { once: true });
}
