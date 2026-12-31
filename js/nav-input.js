// ── 13. NAVIGATION & INPUT ─────────────────────────────────────────────────
//
// Single-owner for campaign input: one Escape stack, one hotkey registry.
// Loaded after map.js, before map-picking.js and the late UI/screen files.
//
// Public surface: II.nav  (see bottom of file)

// ── Priority tiers ──────────────────────────────────────────────────────────
const NAV_PRI = {
  MAIN_MENU:      100,
  OVERLAY:         95,
  EVENT:           90,
  MODAL:           85,
  NESTED_MODAL:    80,
  NESTED_POPOVER:  75,
  PROVINCE_VIEW:   70,
  CAB_POPUP:       65,
  CAB_NAV:         60,
  UTILITY_RAIL:    55,
  MAP_SELECTION:   10,
};

// ── Layer registry ───────────────────────────────────────────────────────────
// Each layer: { id, priority, isOpen?, close, label?, seq }
// seq is a monotonic counter used for LIFO tie-breaking within the same priority.
const _layers = new Map();
let _layerSeq = 0;
let _closingInProgress = false;

// Register a layer. Idempotent — re-registering an existing id updates spec but
// preserves seq so it doesn't jump to the front of the priority queue.
// Call this when the layer opens so the LIFO tie-break reflects open order.
// spec.group: one layer of a group open at a time — a layer opening in a group closes the others
// in it ('panel': the topbar's panels and the Map menu, campaign-ui-rework.md 8d).
// The topbar's panels sound as they open and close (AUDIO_PANEL: a scroll unrolled, rolled up); one opening in place
// of another sounds its opening alone.
let _panelHush = false;
const _panelSound = (cue) => { if (!_panelHush && II.audio) II.audio.play(cue); };
function registerLayer(id, spec) {
  const existing = _layers.get(id);
  if (spec.group && !existing) { _panelHush = true; try { closeGroup(spec.group, id); } finally { _panelHush = false; } }
  if (spec.group === 'panel' && !existing) _panelSound(AUDIO_PANEL.open);
  _layers.set(id, Object.assign({}, spec, {
    id,
    seq: existing ? existing.seq : ++_layerSeq,
  }));
  if (!existing && II.mapFx && II.mapFx.look) II.mapFx.look();   // (it may cover the map: what moves there stands still)
}

// Closes every open layer of a group but `except` (an id, or none).
function closeGroup(group, except) {
  for (const layer of Array.from(_layers.values())) {
    if (layer.group !== group || layer.id === except) continue;
    unregisterLayer(layer.id);
    if ((typeof layer.isOpen !== 'function' || layer.isOpen()) && typeof layer.close === 'function') layer.close();
  }
}

// No-op if the layer is not registered.
function unregisterLayer(id) {
  const layer = _layers.get(id);
  _layers.delete(id);
  if (layer && layer.group === 'panel') _panelSound(AUDIO_PANEL.close);
  if (layer && II.mapFx && II.mapFx.look) II.mapFx.look();
}

// Returns layer ids in close-first order (highest priority → lowest; LIFO within tier).
function layerStack() {
  const all = Array.from(_layers.values());
  all.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.seq - a.seq;
  });
  return all.map(l => l.id);
}

// ── isTypingTarget ───────────────────────────────────────────────────────────
// Returns true when el (or an ancestor) is a text-input field.
// Esc bypasses this check — it must always reach the layer stack.
const _INPUT_PASSTHROUGH = new Set(['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'image', 'file']);

function isTypingTarget(el) {
  let cur = el;
  while (cur && cur !== document.body) {
    const tag = (cur.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'select') return true;
    if (tag === 'input') {
      const t = (cur.type || 'text').toLowerCase();
      if (!_INPUT_PASSTHROUGH.has(t)) return true;
    }
    const ce = cur.getAttribute ? cur.getAttribute('contenteditable') : null;
    if (ce === '' || ce === 'true') return true;
    if (cur.getAttribute && cur.getAttribute('role') === 'textbox') return true;
    cur = cur.parentElement;
  }
  return false;
}

// ── closeTopmost ─────────────────────────────────────────────────────────────
// Closes the highest-priority open layer. Re-entrancy guard ensures a single
// Esc keystroke closes at most one layer even if close() triggers another call.
function closeTopmost() {
  if (_closingInProgress) return;

  const stack = layerStack();
  for (const id of stack) {
    const layer = _layers.get(id);
    if (!layer) continue;
    if (typeof layer.isOpen === 'function' && !layer.isOpen()) continue;

    _closingInProgress = true;
    try {
      unregisterLayer(id);
      if (typeof layer.close === 'function') layer.close();
    } finally {
      _closingInProgress = false;
    }
    return;
  }

  // Fallback: nothing registered → deselect region, army, and clear diplo panel.
  if (typeof G !== 'undefined' && G.phase === 'campaign') _deselect();
}

function _deselect() {
  G.selected = null;
  G.selectedArmy = null;
  window._scoutedEnemyArmyId = null;
  if (typeof hideArmyBar === 'function') hideArmyBar();
  if (typeof updateSidebar === 'function') updateSidebar();
  if (typeof drawMap === 'function') drawMap();
}

// ── clearScreen ──────────────────────────────────────────────────────────────
// End Turn hands back a clean map: the topbar's panels, the city and army docks, an order on the
// map and the selection all go. A pop-up waiting on an answer (above the province view) stays.
function clearScreen() {
  for (const id of layerStack()) {
    const layer = _layers.get(id);
    if (!layer || (layer.group !== 'panel' && layer.priority > NAV_PRI.PROVINCE_VIEW)) continue;
    if (typeof layer.isOpen === 'function' && !layer.isOpen()) continue;
    unregisterLayer(id);
    if (typeof layer.close === 'function') layer.close();
  }
  _deselect();
}

// ── handleKeydown ─────────────────────────────────────────────────────────────
// Single document keydown entry point for campaign navigation.
// Battle keys are handled by intro.js's own battle-phase listener; bail early.
function handleKeydown(e) {
  if (typeof G !== 'undefined' && G.phase === 'battle') return;

  if (e.key === 'Escape') {
    e.preventDefault();
    closeTopmost();
    return;
  }

  // Phase 3 will migrate the remaining hotkeys here.
  // For now, bail on typing targets so existing intro.js handlers still work.
  if (isTypingTarget(e.target)) return;
}

document.addEventListener('keydown', handleKeydown);

// ── Phase 5: restore persisted hint-dismissed preference ────────────────────
(function() {
  try { if (localStorage.getItem('ii_nav_hints_off') === '1') document.body.classList.add('hint-dismissed'); } catch (e) {}
})();

// ── Public II.nav surface ────────────────────────────────────────────────────
II.nav = Object.assign(II.nav || {}, {
  handleKeydown,
  closeTopmost,
  clearScreen,
  registerLayer,
  unregisterLayer,
  closeGroup,
  layerStack,
  isTypingTarget,
  NAV_PRI,
});
