// ─────────────────────────────────────────────────────────────────────────────
// map-fog.js — fog of war: RTW-style explored/unexplored shroud.
// Design note: docs/features/Implemented/fogofwar.md.
//
// Model: G.fog = { explored: Set } of region ids + sea-zone ids, monotonic.
// G.fog === null/undefined ⇒ fog is OFF and the whole map renders lit — this
// covers old saves, the title screen, and battle-sandbox without migration.
// II.intro.startCampaign() activates fog for a fresh campaign via II.fog.seedCampaignStart().
//
// Hoisted render-state mirrors (read by map.js draw gates each frame):
//   _fogEnabled    — bool, fog active this campaign
//   _fogVisCache   — the live explored Set (same reference as G.fog.explored)
//   _fogRev        — version counter folded into fog-dependent cache keys
//   _fogVisibleSet — computed AI-marker visibility set (never saved)
//
// The shroud is drawn on the art grid (campaign map v2 Phase 2): map-regions.js works out
// which pixels are lit and bakes the dithered shroud; this file supplies its colour.
//
// Load order: after map.js / map-modes.js (uses II.mapRegions and II.mapTerrain
// at runtime).
// ─────────────────────────────────────────────────────────────────────────────

window._fogEnabled    = false;
window._fogVisCache   = null;
window._fogRev        = 0;
window._fogVisibleSet = null;

function fogActive() {
  return !!(typeof G !== 'undefined' && G && G.fog && G.fog.explored instanceof Set);
}

function fogIsExplored(id) {
  if (!fogActive()) return true;
  return G.fog.explored.has(id);
}

/** Invalidate fog-derived caches after any reveal / intel change / load. */
function markFogDirty() {
  window._fogRev++;
  window._fogVisibleSet = null;
  window._fogEnabled  = fogActive();
  window._fogVisCache = fogActive() ? G.fog.explored : null;
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
}
window.markFogDirty = markFogDirty;

/**
 * REVEAL FUNNEL — the only writer of G.fog.explored.
 * Adds a region + its 1-ring adj() neighbours (ring includes adjacent sea
 * zones and coasts automatically — adj() folds WATER_SHAPES into one graph).
 * Returns true if anything new was charted.
 */
function fogReveal(regionId, opts) {
  if (!fogActive() || regionId == null) return false;
  const ring = !opts || opts.ring !== false;
  const ex = G.fog.explored;
  let grew = false;
  const add = id => { if (id != null && !ex.has(id)) { ex.add(id); grew = true; } };
  add(regionId);
  if (ring && typeof adj === 'function') adj(regionId).forEach(add);
  if (grew) { markFogDirty(); if (window.II && II.map && II.map.newLand) II.map.newLand(); }
  return grew;
}

/**
 * Fresh campaign: chart every player-owned region + its 1-ring, plus — for a
 * Rome start — the wider world the Republic already knew in 272 BCE
 * (KNOWN_WORLD_272BCE, data-world.js §5b). See docs/features/Implemented/punic-opening.md.
 *
 * Terrain only: army markers stay gated by fogVisibleSet, so a charted coast
 * never leaks enemy troop movements.
 */
function fogSeedCampaignStart() {
  G.fog = { explored: new Set() };
  markFogDirty();
  (G.regions || []).forEach(r => {
    if (r && r.owner === II.utils.playerKey()) fogReveal(r.id);
  });
  // The coasts the player's people knew in 272 BCE (FACTION_FLAVOUR knownWorld); a
  // faction without a map of its own starts with its land and one ring.
  const KW = KNOWN_WORLD[II.flavour.of().knownWorld];
  if (KW) {
    // Charted directly (no 1-ring): the Republic knows these coasts, not the
    // hinterland behind them — that is what keeps exploration meaningful.
    (KW.regions || []).forEach(id => { if (R(id)) G.fog.explored.add(id); });
    const WS = (typeof window !== 'undefined' && window.WATER_SHAPES) ? window.WATER_SHAPES : null;
    (KW.seas || []).forEach(id => { if (!WS || WS[id]) G.fog.explored.add(id); });
    markFogDirty();
  }
}

/** Dev/debug only — chart the whole map (land + sea zones). */
function fogRevealAll() {
  if (!fogActive()) return;
  (G.regions || []).forEach(r => { if (r) G.fog.explored.add(r.id); });
  const WS = (typeof window !== 'undefined' && window.WATER_SHAPES) ? window.WATER_SHAPES : null;
  if (WS) for (const id in WS) G.fog.explored.add(id);
  markFogDirty();
  if (typeof drawMap === 'function') drawMap();
}

/**
 * AI-marker visibility: player territory + ring, player armies + ring, and
 * regions with live recon intel. Lazily rebuilt; invalidated by markFogDirty().
 */
function fogVisibleSet() {
  if (window._fogVisibleSet) return window._fogVisibleSet;
  const vis = new Set();
  const addRing = id => {
    vis.add(id);
    if (typeof adj === 'function') adj(id).forEach(n => vis.add(n));
  };
  (G.regions || []).forEach(r => { if (r && r.owner === II.utils.playerKey()) addRing(r.id); });
  Object.values(G.armies || {}).forEach(a => {
    if (a && (!a.faction || a.faction === II.utils.playerKey()) && a.locationId != null) addRing(a.locationId);
  });
  for (const key in (G.intel || {})) {
    if (key.indexOf('host:') === 0) continue;        // host intel is army-keyed
    const e = G.intel[key];
    if (e && (typeof e !== 'object' || e.turnsLeft > 0)) vis.add(key);
  }
  window._fogVisibleSet = vis;
  return vis;
}

/** True when an AI army marker in this region should render. */
function fogIsVisible(id) {
  if (!fogActive()) return true;
  if (!fogIsExplored(id)) return false;
  return fogVisibleSet().has(id);
}

// ── Shroud colour (tokens.css → canvas; read once, hardcoded fallback) ──────
// The shroud is baked with the token's alpha per pixel (lighter on its dithered edge),
// so the token's rgba() is split into its rgb and alpha parts here.
let _fogShroudRGB = null;
let _fogShroudAlpha = 0.88;
function _fogEnsureTokens() {
  if (_fogShroudRGB) return;
  let raw = '';
  try {
    raw = getComputedStyle(document.documentElement)
      .getPropertyValue('--fog-shroud-fill').trim();
  } catch (e) { /* canvas-only context */ }
  const m = String(raw).match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*(?:,\s*([0-9.]+)\s*)?\)/i);
  if (m) {
    _fogShroudRGB = m[1] + ',' + m[2] + ',' + m[3];
    _fogShroudAlpha = m[4] !== undefined ? Math.max(0, Math.min(1, Number(m[4]))) : 1;
  } else {
    _fogShroudRGB = '10,6,4';
    _fogShroudAlpha = 0.88;
  }
}

// ── The shroud ───────────────────────────────────────────────────────────────
// Over everything unlit: unexplored regions, and impassable land more than a short walk
// (84 art px) from an explored region — the near side of the Alps lights with north Italy,
// not the whole Sahara with one coastal city. The sea is always lit. The edge is dithered
// over 3 art px. Baked per fog revision by map-regions.js (II.mapRegions.shroud).
let _fogShroudEmpty = false;   // true when every region is charted (no veil left)
let _fogShroudRev = -1;

function _fogShroudCanvas() {
  if (!II.mapRegions) return null;
  _fogEnsureTokens();
  if (_fogShroudRev !== window._fogRev) {
    _fogShroudEmpty = G.regions.every(r => !r || G.fog.explored.has(r.id));
    _fogShroudRev = window._fogRev;
  }
  if (_fogShroudEmpty) return null;   // fully charted (revealAll, late campaign) — skip the blit
  return II.mapRegions.shroud(_fogShroudRGB.split(',').map(Number), _fogShroudAlpha);
}

/**
 * Shroud pass — painted after drawTerritoryLayer() so anything straddling the lit/dark
 * boundary (e.g. a faction name) is covered. Base terrain ghosts through, matching RTW.
 */
function drawFogShroud() {
  if (!fogActive()) return;
  const shroud = _fogShroudCanvas();   // as tiles (II.mapTiles)
  if (shroud) II.mapTiles.draw(mapCtx, shroud, 'shroud');
}

// ── Public II.* surface ──────────────────────────────────────────────────────
II.fog = Object.assign(II.fog || {}, {
  active:            fogActive,
  isExplored:        fogIsExplored,
  isVisible:         fogIsVisible,
  reveal:            fogReveal,
  seedCampaignStart: fogSeedCampaignStart,
  revealAll:         fogRevealAll,
  markDirty:         markFogDirty,
});
