// ── TREASURY STRAIN (player deficit tiers) ───────────────────────────────────
// Pure helper: severity from G.gold. Used by battle, AI quickBattle, end-turn,
// recruitment gates, and topbar UI. See docs/features/Implemented/economy-bankruptcy.md.

function treasuryStrain(gold) {
  const g = Number(gold) || 0;
  if (g >= 0) {
    return {
      tier: 0, label: 'Solvent', moraleMult: 1.0, attackMult: 1.0, unrestPerTurn: 0,
      canRecruit: true, disbandChance: 0,
    };
  }
  if (g > -200) {
    return {
      tier: 1, label: 'Strained', moraleMult: 0.9, attackMult: 1.0, unrestPerTurn: 5,
      canRecruit: true, disbandChance: 0,
    };
  }
  if (g > -500) {
    return {
      tier: 2, label: 'Deficit', moraleMult: 0.9, attackMult: 0.9, unrestPerTurn: 10,
      canRecruit: false, disbandChance: 0,
    };
  }
  return {
    tier: 3, label: 'Collapse', moraleMult: 0.8, attackMult: 0.85, unrestPerTurn: 15,
    canRecruit: false, disbandChance: 0.05,
  };
}
window.treasuryStrain = treasuryStrain;

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.treasuryStrain = Object.assign(II.treasuryStrain || {}, {
  evaluate: treasuryStrain,
});
