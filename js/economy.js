// ── ECONOMY ──────────────────────────────────────────────────────────────────
//
// Single funnel for every mutation of the player treasury (G.gold).
// All code in the project goes through actions.spendGold / actions.gainGold
// instead of poking G.gold directly. This gives us one place to:
//   • log/audit gold flows
//   • enforce "insufficient funds" rules
//   • emit events for UI/analytics
//   • add cheats / debug overrides
//
// The `reason` string is free-form ('tribute', 'recruit_tier', 'turn_income', …)
// and is currently unused — kept for future audit/analytics work.
//
// Convention going forward: the `actions.*` namespace is for one-door funnels
// that mutate G in a controlled way. Add new funnels here (or in sibling
// actions-*.js files) as the game grows.
//
// Note: AI faction treasuries (G.aiGold[fid]) are NOT funneled through here.
// They are internal AI bookkeeping; player-facing gold flows are (payPower: yours into theirs).
// ─────────────────────────────────────────────────────────────────────────────

window.actions = window.actions || {};

/** Subtract `amount` from the player treasury. `reason` is a free-form label. */
actions.spendGold = function (amount, reason) {
  G.gold -= amount;
  if (G.stats && amount > 0) G.stats.goldSpent = (G.stats.goldSpent || 0) + amount;   // L3 stat
};

/** Add `amount` to the player treasury. `reason` is a free-form label. */
actions.gainGold = function (amount, reason) {
  G.gold += amount;
  if (G.stats && amount > 0) G.stats.goldEarned = (G.stats.goldEarned || 0) + amount;   // L3 stat
};

/** A choice's price (a council's, an event's, a dispatch's): paid if the treasury holds it, else
 *  refused — false, nothing spent. No choice puts the treasury into debt; upkeep still may. */
actions.pay = function (amount, reason) {
  if (!(amount > 0)) return true;
  if ((G.gold || 0) < amount) return false;
  actions.spendGold(amount, reason);
  return true;
};

/** A price paid to another power (tribute, a demand met, an indemnity, a gift returned, a strike bought): as pay, and
 *  the gold goes into that power's treasury (G.aiGold), which its AI spends (diplomacy-v3.md §12.8). */
actions.payPower = function (fid, amount, reason) {
  if (!actions.pay(amount, reason)) return false;
  if (G.aiGold && fid && amount > 0) G.aiGold[fid] = (G.aiGold[fid] || 0) + amount;
  return true;
};

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.economy = Object.assign(II.economy || {}, {
  spendGold: actions.spendGold,
  gainGold:  actions.gainGold,
  pay:       actions.pay,
  payPower:  actions.payPower,
});
