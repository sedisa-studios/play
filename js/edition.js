// ── The edition: the full game, or the demo ──────────────────────────────────
// docs/features/demo.md §4.3. One small table says which game this is; the few places that differ in the demo ask it.
// The full game's is below: no cap, every people. The demo's build (desktop/build-demo.js) writes the demo's over
// this one line, so the game itself never carries two settings.
//   cap      the last turn (0: none)            peoples  who the player may play (null: all)
//   page     where Follow and feedback lead      roll     the random event's chance, times this
//   card     (the demo's) the title's card: the latest devlog, the road to release, where to follow (build-demo.js CARD)
//   once     the reactions told only once a campaign (the battle's own: victory, defeat, siege, a general's death)
// Loads after utils.js. II.edition.
// ─────────────────────────────────────────────────────────────────────────────
const EDITION = { id: 'demo', cap: 20, peoples: ["rome"], page: 'https://sedisa.itch.io/imperium-invictum', roll: 0.5, once: ['victory', 'defeat', 'siege', 'death'], card: {"devlog":{"title":"Bringing naval battles to 3D","url":"https://sedisa.itch.io/imperium-invictum/devlog","pic":"img/title/devlog.webp"},"road":[{"name":"Demo","when":"Out now","what":"Rome, 20 turns. PC and phone.","at":"done"},{"name":"Steam page","when":"Next","at":"next"},{"name":"Demo on Steam"},{"name":"Full game","when":"2027","what":"Seven peoples, no turn limit."}],"youtube":"https://www.youtube.com/@SedIsaStudios"} };

(function () {
  'use strict';
  const demo = () => EDITION.id === 'demo';
  /** May the player play this people? */
  const plays = fid => !EDITION.peoples || EDITION.peoples.includes(fid);
  /** The campaign has gone past the last turn (the demo's 20 seasons played). */
  const over = () => !!EDITION.cap && typeof G !== 'undefined' && !!G && G.turn > EDITION.cap;
  /** The turn as the topbar shows it: "12 / 20" in the demo. */
  const turnLabel = turn => (EDITION.cap ? Math.min(turn, EDITION.cap) + ' / ' + EDITION.cap : String(turn));
  /** Open the demo's page (Follow, feedback) outside the game: the desktop opens https in the browser (main.js). */
  function openPage(hash) {
    if (!EDITION.page) return;
    openUrl(EDITION.page + (hash || ''));
  }
  function openUrl(url) { try { window.open(url, '_blank', 'noopener'); } catch (e) { /* the window refused it */ } }
  II.edition = Object.assign(II.edition || {}, {
    get id() { return EDITION.id; }, get cap() { return EDITION.cap; }, get page() { return EDITION.page; }, get card() { return EDITION.card || null; },
    get roll() { return EDITION.roll; }, get once() { return EDITION.once; },
    demo, plays, over, turnLabel, openPage, openUrl,
  });
})();
