// ─────────────────────────────────────────────────
// data-event-kinds.js — the eight kinds of event card (docs/features/Implemented/event-kinds.md): what a card is about, shown
// by its band and its look (css/event-kinds.css, events-kinds.js). Pure data.
//   word   its band's word            glyph  its band's mark (a council's is its own, a crisis's its own)
//   cards  the decisions (II.decisions' kinds) that are of this kind, by the start of their name; the longest wins
//   on     the moments whose reactions are (a record's `on`, data-events.js)
// A record says its own with `kind` when neither its crisis, its beat, its subject, its council, its moment nor its
// parent (`of`) says it; what is left is the realm's (II.eventKinds.of).
// ─────────────────────────────────────────────────

const EVENT_KINDS = {
  story:   { word: 'Story',         glyph: 'volumen', cards: ['scipio_', 'caesar_', 'arc_barcid', 'arc_letter', 'arc_kingdom', 'pyrrhus_', 'magas_', 'gaul_', 'arsaces_', 'ktistes_', 'opening_'] },
  history: { word: 'History',       glyph: 'stella' },
  crisis:  { word: 'Crisis',        glyph: 'warn' },
  council: { word: 'Council',       glyph: 'capitolium', cards: ['patron', 'opposition', 'arc_', 'promise_'] },
  subject: { word: 'Your subjects', glyph: 'signum' },
  abroad:  { word: 'Abroad',        glyph: 'caduceus', cards: ['dip_notice'], on: ['contact'] },
  army:    { word: 'The army',      glyph: 'gladii', cards: ['capital_fallen', 'towns_risen'], on: ['victory', 'defeat', 'siege', 'death', 'war', 'lost'] },
  realm:   { word: 'The realm',     glyph: 'urbs' },
};

/** How two powers stand, between them on a card from abroad: a state's mark and word. */
const EVENT_STANDING = {
  peace: ['caduceus', 'At peace'], war: ['gladii', 'At war'], cold_war: ['gladii', 'Cold war'], truce: ['hora', 'Truce'],
  nap: ['caduceus', 'Pact'], trade: ['nummi', 'Trade'], alliance: ['signum', 'Allied'],
};
