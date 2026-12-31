// cutscene-won.js — Cutscenes v2: what the victories share, the horse and the chariot at the townsfolk's scale.
// Ported from docs/mockups/cutscenes-v2/mock-won.js (the mock-up, kept as the record); played by js/cutscene.js,
// which loads this file on first need. Edit here from now on.
(function () {
  'use strict';
  const Q = II.cutsceneKit, { SW, SH, canvas, px, rng, shade, INK } = Q;
  const TL = { cut1: 3000, cut2: 6000, end: 10200, close: 10300, loop: 11500 };
  const LANE = 258, PACE = 9;                                    // the procession's feet; its pace (px a second)
  const SHOT_W = { 1: 193, 2: 241, 3: 482 };

  // ── the horses and the chariot, at the townsfolk's scale (a man 30 px), drawn facing right, inked round ────────
  function grid(W, H) {
    const G = Array.from({ length: H }, () => Array(W).fill(null));
    const set = (c, r, col) => { c = Math.round(c); r = Math.round(r); if (c >= 0 && c < W && r >= 0 && r < H && col) G[r][c] = col; };
    const ell = (cx, cy, rx, ry, col, colLo) => { for (let r = Math.floor(cy - ry); r <= cy + ry; r++) for (let c = Math.floor(cx - rx); c <= cx + rx; c++) if (((c + 0.5 - cx) / rx) ** 2 + ((r + 0.5 - cy) / ry) ** 2 <= 1) set(c, r, colLo && r > cy + ry * 0.3 ? colLo : col); };
    const poly = (pts, col) => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); for (let r = Math.floor(Math.min(...ys)); r <= Math.max(...ys); r++) for (let c = Math.floor(Math.min(...xs)); c <= Math.max(...xs); c++) { let pos = 0, neg = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], cr = (b[0] - a[0]) * (r + 0.5 - a[1]) - (b[1] - a[1]) * (c + 0.5 - a[0]); if (cr > 0) pos++; else if (cr < 0) neg++; } if (!pos || !neg) set(c, r, col); } };
    const line = (a, b, col, w) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))); for (let i = 0; i <= n; i++) for (let k = 0; k < (w || 1); k++) set(a[0] + (b[0] - a[0]) * i / n + k, a[1] + (b[1] - a[1]) * i / n, col); };
    const done = () => {
      const O = G.map(row => row.slice());
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (!G[r][c] && ((r > 0 && G[r - 1][c]) || (r < H - 1 && G[r + 1][c]) || (c > 0 && G[r][c - 1]) || (c < W - 1 && G[r][c + 1]))) O[r][c] = INK;
      const cv = canvas(W, H), g = cv.getContext('2d'); O.forEach((row, r) => row.forEach((col, c) => { if (col) px(g, c, r, 1, 1, col); })); return cv;
    };
    return { set, ell, poly, line, done };
  }
  const _sp = new Map();
  /** A horse in harness, side on, facing right, 48 × 42 (its hooves on row 40): far legs, tail, the rump, barrel and
   *  chest (its belly in shade), the neck and head, mane, near legs; a trot in two frames (the diagonal pairs); a
   *  plume, the bridle and the yoke-collar of a triumph. */
  function horse(coat, frame) {
    const key = 'h' + coat + frame; if (_sp.has(key)) return _sp.get(key);
    const D = grid(48, 42), lo = shade(coat, 0.84), lit = shade(coat, 1.04), mane = shade(coat, 0.72), far = shade(coat, 0.7), hoof = '#4a4038';
    const leg = (hx, dx, col) => { D.line([hx, 25], [hx + dx * 0.4, 32], col, 2); D.line([hx + dx * 0.4, 32], [hx + dx, 39], col, 2); D.set(hx + dx, 40, hoof); D.set(hx + dx + 1, 40, hoof); };
    const f = frame ? -1 : 1;
    leg(11, -2 * f, far); leg(29, -3 * f, far);                        // the far legs
    D.line([8, 17], [6, 22], mane, 3); D.line([6, 22], [5, 31], mane, 2);   // the tail
    D.ell(11, 20, 5.5, 6, coat, lo); D.ell(21, 21, 12.5, 6.5, coat, lo); D.ell(31, 20, 5, 6.2, coat, lo);
    D.poly([[26, 15], [34, 23], [40, 13], [38, 6], [33, 5]], coat);     // the neck, thick and arched
    D.poly([[35, 5], [38, 3], [44, 9], [44, 12], [40, 12], [37, 9]], coat);   // the head, carried high
    D.set(37, 3, coat); D.set(38, 3, lit);                              // the ears
    for (let i = 0; i <= 9; i++) { D.set(35 - i * 0.95, 5 + i * 0.95, mane); D.set(34.4 - i * 0.95, 5.5 + i * 0.95, mane); }   // the mane, along the crest
    for (let c = 12; c <= 30; c++) D.set(c, 15, lit);                   // the back, lit
    leg(14, 2 * f, coat); leg(31, 3 * f, coat);                         // the near legs
    D.line([31, 12], [34, 20], '#c8a040', 2); D.line([40, 7], [43, 11], '#8a2a24');   // the yoke-collar, the bridle
    D.line([38, 3], [38, 0], '#c83a2a', 2); D.set(40, 8, INK); D.set(43, 11, '#5a4a40');   // the plume, the eye, the nostril
    const cv = D.done(); _sp.set(key, cv); return cv;
  }
  /** The triumphal chariot, side on, facing right, 34 × 30 (its wheel on row 29): the wheel (gilded rim, spokes, the
   *  hub), the car gilded, its high rounded front, a red band; its floor on row 20. */
  function chariot() {
    if (_sp.has('ch')) return _sp.get('ch');
    const D = grid(34, 30), gold = '#d8b048', gD = '#a8822c', gL = '#f0d070', red = '#a8302a';
    D.poly([[4, 11], [24, 11], [24, 21], [4, 21]], gold);
    D.poly([[22, 5], [27, 7], [28, 21], [22, 21]], gold); D.set(27, 6, gL); D.set(26, 5, gL);
    for (let c = 4; c <= 27; c++) { D.set(c, 15, red); D.set(c, 16, red); } for (let c = 4; c <= 24; c++) D.set(c, 11, gL);
    for (let r = 12; r <= 20; r++) D.set(23, r, gD);
    for (let a = 0; a < 6.283; a += 0.06) { D.set(12 + Math.cos(a) * 7, 22 + Math.sin(a) * 7, gD); D.set(12 + Math.cos(a) * 6.4, 22 + Math.sin(a) * 6.4, gold); }
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; D.line([12, 22], [12 + Math.cos(a) * 6, 22 + Math.sin(a) * 6], '#8a6038'); }
    D.set(12, 22, gL); D.set(11, 22, gold);
    const cv = D.done(); _sp.set('ch', cv); return cv;
  }
  /** A sprite drawn at its foot (fx: its ground point's column in the sprite; fy: its ground row), facing ±1. */
  function at(g, cv, x, foot, face, fx, fy) {
    g.save(); g.translate(Math.round(x), Math.round(foot)); if (face < 0) g.scale(-1, 1); g.drawImage(cv, -fx, -fy); g.restore();
  }

  II.cutsceneWon = Object.assign(II.cutsceneWon || {}, { kit: { grid, horse, chariot, at } });
})();
