// ── DIFFICULTY — Easy / Normal / Hard ──────────────────────────────────────
// Chosen once on the faction screen, stored as G.difficulty, locked for the run.
//
// The whole AI economy/aggression profile lives in one object (window.AI_BALANCE,
// defined in ai.js) that every AI consumer reads LIVE at call time. So difficulty
// is applied by BAKING the chosen level's overrides onto that one object — no AI
// read-site is touched. The two player-side dials (income, unrest) are read from
// difficultyPlayer() at their respective funnels (utils.js, romanization.js).
//
// Data table: DIFFICULTY_CONSTANTS (data-game.js §23). Design/plan doc:
// docs/features/Implemented/difficulty-settings.md.
// ──────────────────────────────────────────────────────────────────────────

/**
 * Bake a difficulty level onto window.AI_BALANCE. Called at campaign start
 * (intro.js startCampaign) and on load (endturn.js loadGame — a fresh page load
 * reset AI_BALANCE to its defaults, so the save's level must be re-baked).
 *
 * A pristine snapshot of AI_BALANCE is captured lazily on first apply, and every
 * apply resets from it before layering the level's overrides — so switching
 * campaigns within one session never compounds a prior bake.
 */
function applyDifficulty(level) {
  const table = (typeof window !== 'undefined' && window.DIFFICULTY_CONSTANTS) || null;
  const lv = (table && table[level]) || (table && table.normal) || { ai: {}, player: {} };
  const BAL = (typeof window !== 'undefined' && window.AI_BALANCE) || null;
  if (BAL) {
    if (!window._AI_BALANCE_BASE) window._AI_BALANCE_BASE = Object.assign({}, BAL);
    Object.assign(BAL, window._AI_BALANCE_BASE, lv.ai || {});
  }
  return lv;
}

/**
 * The current campaign's player-side dials { incomeMult, unrestMult }.
 * Guarded for old saves / pre-campaign state → Normal (all 1.0).
 */
function difficultyPlayer() {
  const table = (typeof window !== 'undefined' && window.DIFFICULTY_CONSTANTS) || null;
  const level = (typeof G !== 'undefined' && G && G.difficulty) || 'normal';
  const lv = (table && table[level]) || (table && table.normal) || null;
  return (lv && lv.player) || { incomeMult: 1, unrestMult: 1 };
}

if (typeof window !== 'undefined') {
  window.applyDifficulty  = applyDifficulty;
  window.difficultyPlayer = difficultyPlayer;
}
II.difficulty = Object.assign(II.difficulty || {}, {
  apply:  applyDifficulty,
  player: difficultyPlayer,
});
