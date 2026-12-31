// ── MISSIONS — the pixel scenes ──────────────────────────────────────────────
// Each mission's picture, 370 × 247, a scene of its own with the game's own men in it. Drawn in
// scripts/mission-art-v2/gpu/ and baked to img/missions/<id>.png (scripts/mission-art-v2/bake.js);
// js/data-mission-art.js lists the ids that have one. II.missionArt. Design: docs/features/Implemented/mission-art-v2.md.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const _has = new Set(typeof MISSION_ART !== 'undefined' ? MISSION_ART : []);

  II.missionArt = Object.assign(II.missionArt || {}, {
    has: id => _has.has(id),
    /** A mission's picture, or '' when it has none. */
    url: id => (_has.has(id) ? 'img/missions/' + id + '.png' : ''),
    /** Keep the large pictures in `root` (img[data-sharp]) crisp at any zoom of the panel: each is drawn with whole
     *  px at the next size up, and the browser brings that down, so no art px comes out wider than its neighbour. */
    sharpen(root) {
      root.querySelectorAll('img[data-sharp]').forEach(img => {
        const go = () => {
          const w = img.getBoundingClientRect().width * (window.devicePixelRatio || 1);
          if (!w || !img.naturalWidth) return;
          const k = Math.max(1, Math.ceil(w / img.naturalWidth - 0.02)), cv = document.createElement('canvas');
          cv.className = img.className;
          cv.width = img.naturalWidth * k; cv.height = img.naturalHeight * k;
          const g = cv.getContext('2d');
          g.imageSmoothingEnabled = false;
          g.drawImage(img, 0, 0, cv.width, cv.height);
          img.replaceWith(cv);
        };
        if (img.complete) go(); else img.addEventListener('load', go, { once: true });
      });
    },
    /** …of a mission as a tree has it: its own (pic, where its id's shows another date's story), else the one it borrows till
     *  its own is drawn (art; missions-data-218.js). */
    of: n => { const id = [n.pic, n.id, n.art].find(i => i && _has.has(i)); return id ? 'img/missions/' + id + '.png' : ''; },
  });
})();
