// ─────────────────────────────────────────────────
// data-politics-events.js — each council's own voices (diplomacy-politics-v2.md, slice 7;
// the user's choices are in diplomacy-politics-v2/slice7-draft.md); Rome's since E6 (events-v2.md §11.2).
//   words    the patron's three answers
//   patrons  a bloc's offer: its title and story (its gift is the bloc's, data-politics.js)
//   harass   a bloc's harassment, in one of three shapes with one set of numbers (politics.js):
//            A withhold · B a public attack · C letters abroad. Shape A's cost is what "let them" costs
//            for 3 turns: morale · trade · land · mercenaries.
//   events   three council events, in the random pool (politics-events.js). A choice: gold (a gain),
//            cost (a price, barred below it), blocs, unrest, we, timed { turns, mods, label, tone }.
//            when: turnMin, war, tradePact, coastal, seasons, won, unrestMin, weMin, blocMin, blocMax, any: [...]
//            An event may carry latin (Rome's, its English under its Latin title); a choice then (a follow-up,
//            data-events.js), and arc.
// Loads after data-politics.js. Pure data.
// ─────────────────────────────────────────────────

const COUNCIL_VOICES = {
  // Rome's (events-v2.md §11.2, E6c): its patrons and its opposition, one per bloc, and the Senate's three events
  rome: {
    words: { accept: 'Make him your legate', gifts: 'Send his patron a gift instead', decline: 'Decline politely' },
    patrons: {
      optimates: { title: 'A Son of the Old Houses', body: 'A patrician house sends you a son. Six of his ancestors were consuls, and he means to be the seventh.' },
      populares: { title: 'A Centurion of the Plebs', body: 'The tribunes put forward a plebeian who rose from the ranks to first centurion of the triarii. The Aventine vouches for him.' },
      equites: { title: 'A Knight of the Centuries', body: 'The Equites send a knight of the eighteen centuries, who has ridden with the cavalry since he was seventeen.' },
      pontifices: { title: 'The Flamen’s Son', body: 'The pontiffs recommend the son of the flamen of Jupiter. His father may not ride a horse or look on an army; the son has done both.' },
    },
    harass: {
      optimates: { shape: 'A', cost: 'morale', title: 'The Senate Holds Back the Pay', body: 'At every sitting the Optimates find a reason to put off the soldiers’ pay, and the camps have noticed.', c: ['Win their votes with gifts', 'Denounce them before the people', 'Let the pay wait'] },
      populares: { shape: 'A', cost: 'land', title: 'A Tribune Forbids the Levy', body: 'A tribune of the plebs forbids the levy, and the young men go home. No one may lay a hand on him.', c: ['Send gifts to the tribunes', 'Denounce him in the Senate', 'Let the levy wait'] },
      equites: { shape: 'C', title: 'Letters to Carthage', body: 'Your agents have taken letters from a company of the Equites to a merchant house in Carthage, telling it what grain your army will buy, and when.', c: ['Read them out in the Senate', 'Settle it quietly with the company', 'Pretend you never saw them'] },
      pontifices: { shape: 'B', title: 'The Fetials Were Not Asked', body: 'The pontiffs say in the Forum that your wars are begun without the fetials’ rite, and that the gods are never asked.', c: ['Pay for the rites', 'Answer them in the Curia', 'Ignore it'] },
    },
    events: [
      { id: '_cev_rome_grant', art: { level: 2 }, eyebrow: 'The Equites', title: 'Dona Senatus', latin: 'The Senate Awards a Grant', type: 'good', body: 'Silver from the treasury in the temple of Saturn, for your campaigns. The Equites moved the vote: their companies have been feeding your army on credit.', when: { won: 2, blocMin: { equites: 40 } },
        choices: [
          { label: 'Into the war chest', gold: 150 },
          { label: 'Pay the contractors', gold: 50, blocs: { equites: 6 }, timed: { turns: 5, mods: { recruitGoldMult: 0.9 }, label: 'recruits 10% cheaper', tone: 'good' } },
          { label: 'Build an aqueduct from the Anio', gold: 40, unrest: -10, blocs: { populares: 4 } },
        ] },
      { id: '_cev_rome_ambition', art: { level: 2 }, eyebrow: 'The Optimates', title: 'Ambitio', latin: 'Ambition Stirs', type: 'bad', body: 'Quintus Fabius Gurges, twice consul, asks the Senate why your armies are commanded by men whose fathers never sat among them. A man of his house, he says, would have done better. He means himself.', when: { turnMin: 6, blocMin: { optimates: 40 } },
        choices: [
          { label: 'Buy his clients’ votes', cost: 80, blocs: { optimates: 4 } },
          { label: 'Answer him in the Senate', blocs: { optimates: -8, populares: 4 }, unrest: 6 },
          { label: 'Let him talk', unrest: 4, then: { id: '_ev_rome_motion', in: [2, 4] } },
        ] },
      { id: '_cev_rome_account', art: { level: 2 }, eyebrow: 'The Populares', title: 'Senatus Populusque', latin: 'Called to Account', type: 'bad', body: 'The Populares have carried their motion: you are to account for the spoils of your wars, to the last coin, before the people in the Forum. Camillus went into exile over less.', when: { turnMin: 8, won: 3, blocMin: { populares: 40 } },
        choices: [
          { label: 'Render the account and settle', cost: 100, unrest: -10, blocs: { populares: 4 } },
          { label: 'Build a temple from the spoils', cost: 80, unrest: -4, blocs: { pontifices: 6, populares: -4 } },
          { label: 'Ignore the summons', unrest: 12, we: 5, blocs: { populares: -8 } },
        ] },
    ],
  },
};
window.COUNCIL_VOICES = COUNCIL_VOICES;
