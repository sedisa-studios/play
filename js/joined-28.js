// js/splash-scene.js
// ─────────────────────────────────────────────────────────────────────────────
// splash-scene.js — the scene behind the studio card (docs/features/Implemented/studio-splash-scenes.md):
// a battlefield or a sea, painted by the game's own battle painters. II.splashScene.
//
// One scene a launch, rolled from data: on most launches the faction's home ground (its seat's
// cover) in the save's season and a battle's hour; on about one in four, the sea with its fleet
// rowing past — calm, golden, or now and then a storm. splash.js draws it on the card's one
// canvas, the battle's way: the scene, the army, the ground in front of their feet, the hour's
// light over all. Drawn in design px (960 × 540 on the card's short side): the caller sets the
// transform. The land bakes in idle time (II.scene.prebake) and is shown once it is ready; the
// sea bakes once and then costs a fraction of a ms a frame.
// Loads just before splash.js.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const SEA_ODDS = 0.25, STORM_ODDS = 0.2, COAST_ODDS = 2 / 3, GOLDEN_SEA_ODDS = 0.4;
  const FIELD = 210;                 // design px of field under the horizon (the horizon at 330 of 540)
  const LIGHT_SKY = 0.4;             // the sky's mean luminance from which the ink turns dark
  const SHIP_PX = 2;                 // design px per ship art px
  // The fleet, back to front: depth (design px from the bottom to its waterline), place in the
  // line (design px behind the flagship), the swell's phase.
  const FLEET = [
    { tier: 1, type: 'missile', up: 108, back: 330, sb: 0.4 },
    { tier: 2, type: 'assault', up: 82, back: 170, sb: 1.7 },
    { tier: 3, type: 'assault', up: 54, back: 0, sb: 2.9 },
  ];
  // The seasons by the month (no save): northern Mediterranean.
  const MONTH_SEASON = [3, 3, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3];

  // The faction's home ground: its seat's cover, through the battle's own mapping (diplo-fx.js).
  function homeGround(fid) {
    const seat = typeof factionCapitalRegion === 'function' ? factionCapitalRegion(fid) : null;
    return seat ? II.terrain.themeOf(II.terrain.of(seat).cover) : 'med';
  }

  /** The launch's scene: { kind: 'land' | 'sea', light, seed, … }. turn: the newest save's, or null. */
  function roll(fid, turn) {
    const seed = 1 + Math.floor(Math.random() * 9999);
    if (Math.random() < SEA_ODDS) {
      const storm = Math.random() < STORM_ODDS, golden = !storm && Math.random() < GOLDEN_SEA_ODDS;
      return {
        kind: 'sea', seed, storm,
        terrain: storm || Math.random() >= COAST_ODDS ? 'open' : 'coast',
        mood: storm ? 'storm' : golden ? 'golden' : 'none',
        light: golden ? 'golden' : 'day',
        kit: NAVAL.kitFor(fid),
      };
    }
    const ground = homeGround(fid);
    const season = turn > 0 ? SEASONS[(turn - 1) % 4] : SEASONS[MONTH_SEASON[new Date().getMonth()]];
    return { kind: 'land', seed, ground, season, light: II.scene.timeOfDay(Math.random()) };
  }

  /**
   * A painter for the scene at a design size (w × h): start() bakes it, ready() says when it may
   * be shown; back(ctx, t), front(ctx, t) and light(ctx, t) draw it in design px around the army
   * or the fleet (t: ms of the card); fleet(ctx, t, from, to) rows the fleet across between those
   * ms. sky(…) samples it for the ink.
   */
  function painter(scene, w, h) {
    return scene.kind === 'sea' ? seaPainter(scene, w, h) : landPainter(scene, w, h);
  }

  function landPainter(s, w, h) {
    const hz = h - FIELD;
    const opts = {
      width: w, height: h, terrainType: s.ground === 'med' ? 'plain' : s.ground, sceneTerrain: s.ground,
      season: s.season, light: s.light, seed: s.seed, horizonY: hz, fieldTop: hz + 16, fieldBottom: h - 10,
    };
    return {
      scene: s,
      start: () => II.scene.prebake(opts),
      ready: () => II.scene.sceneReady(opts),
      back: ctx => { II.scene.drawBackdrop(ctx, opts); },
      front: ctx => { II.scene.drawForeground(ctx, opts); },
      // the hour's washes over everything already drawn (never on a transparent layer: they
      // multiply, and would fill it with their tint)
      light: ctx => { if (s.light !== 'day') II.scene.paintLight(ctx, s.light, w, h, hz); },
      fleet: () => {},
    };
  }

  function seaPainter(s, w, h) {
    const o = t => ({ W: w, H: h, terrain: s.terrain, mood: s.mood, frame: Math.round(t * 0.06), px: 3, seed: s.seed, rs: 1, light: s.light });
    const bob = s.storm ? 2.2 : 1.2, hull = NAVAL.hullFor(s.kit);
    let baked = false;
    return {
      scene: s,
      // the sea's one bake (~80 ms) off the card's first frames
      start: () => {
        const bake = () => {
          const c = document.createElement('canvas');
          c.width = 1; c.height = 1;
          NAVAL_SCENE.draw(c.getContext('2d'), o(0));
          baked = true;
        };
        if (typeof requestIdleCallback === 'function') requestIdleCallback(bake, { timeout: 600 }); else setTimeout(bake, 0);
      },
      ready: () => baked,
      back: (ctx, t) => { NAVAL_SCENE.draw(ctx, o(t)); },
      front: () => {},
      light: (ctx, t) => {
        NAVAL_SCENE.drawLight(ctx, { W: w, H: h, light: s.light });
        if (s.storm) NAVAL_SCENE.drawForeground(ctx, { W: w, H: h, mood: 'storm', frame: Math.round(t * 0.06) });
      },
      // The three hulls row across, each seated in the water (naval-ship-solid.js):
      // shadow and reflection, its wake, the hull, the water cutting its keel and the foam.
      fleet: (ctx, t, from, to) => {
        const p = (t - from) / (to - from);
        if (p < -0.05 || p > 1.05) return;
        const frame = Math.round(t * 0.06), lead = -110 + (w + 570) * Math.max(0, Math.min(1, p));
        const moving = p > 0 && p < 1;
        ctx.imageSmoothingEnabled = false;
        FLEET.forEach(f => {
          const x = lead - f.back, y = h - f.up;
          if (x < -260 || x > w + 260) return;
          II.naval.seatUnder(ctx, x, y, SHIP_PX, 'atk');
          if (moving) {
            const bobY = Math.round(Math.sin(frame * 0.035 + f.sb) * bob);
            II.naval.wakeTrail(ctx, {
              stern: x + hull.refl[0] * SHIP_PX, bow: x + (hull.refl[0] + hull.refl[2]) * SHIP_PX,
              wl: y + (3 + bobY) * SHIP_PX, dir: 1, k: 0.9, px: SHIP_PX, frame, seed: f.sb,
            });
          }
          NAVAL.ship(ctx, x, y, SHIP_PX, true, s.kit, { tier: f.tier, type: f.type, frame, sb: f.sb, bob });
          II.naval.seatOver(ctx, x, y, SHIP_PX, frame, f.sb, bob, s.terrain);
        });
      },
    };
  }

  // The scene's sky behind the name: drawn small (the backdrop and its light, at t) at once, which
  // bakes the scene if it isn't; its mean colour and luminance read back a few frames on, once the
  // GPU has drawn it (read at once, it waited on the GPU's first work at launch: 0.2–1 s with the
  // page held, 2026-12-04). → a promise of { rgb, light }. box: the name's box in design px.
  const SKY_FRAMES = 3;
  function sky(paint, w, h, box, t) {
    const k = 64 / w, c = document.createElement('canvas');
    c.width = 64; c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    paint.back(g, t);
    paint.light(g, t);
    // (a box measured mid-resize can come out NaN or endless: then the whole sky — bug list X12, it threw)
    const ok = [box.x, box.y, box.w, box.h].every(Number.isFinite);
    const x0 = ok ? Math.min(c.width - 1, Math.max(0, Math.floor(box.x * k))) : 0, y0 = ok ? Math.min(c.height - 1, Math.max(0, Math.floor(box.y * k))) : 0;
    const bw = ok ? Math.max(1, Math.min(c.width - x0, Math.ceil(box.w * k))) : c.width, bh = ok ? Math.max(1, Math.min(c.height - y0, Math.ceil(box.h * k))) : c.height;
    return new Promise(res => {
      let n = 0;
      const read = () => {
        if (++n < SKY_FRAMES) { requestAnimationFrame(read); return; }
        const d = g.getImageData(x0, y0, bw, bh).data;
        const sum = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; }
        const px = d.length / 4, rgb = sum.map(v => v / px);
        res({ rgb, light: luminance(rgb) > LIGHT_SKY });
      };
      requestAnimationFrame(read);
    });
  }

  function luminance(c) {
    const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const contrast = (a, b) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

  II.splashScene = Object.assign(II.splashScene || {}, { roll, painter, sky, luminance, contrast });
})();

;
// js/splash.js
// ─────────────────────────────────────────────────────────────────────────────
// splash.js — the studio card at launch: "SedIsa Studios" over the loading screen, before the
// title (docs/features/Implemented/studio-splash.md). II.splash.
//
// The card is static markup (#studio-splash in index.html and mobile.html) whose ground paints
// over the loading screen before any script runs. This file starts its 9.6 s timeline at parse
// time (the wordmark's moves are in splash.css), so it plays while the map loads under it;
// front-door.js hands lift() to whenDone(), and the title comes in once the card has faded. A
// click, a tap, Esc, Enter, Space or the Skip button skips to the fade.
// Under the name, the faction's army marches by in two ranks: its own battle figures (UnitSprites)
// — horse, foot, its special, the general with his standard. Behind it all, a battlefield or a sea
// painted by the game's own battle painters (splash-scene.js; docs/features/Implemented/studio-splash-scenes.md),
// on the card's one canvas the battle's way: the scene, the army (or the fleet), the ground in front
// of their feet, the hour's light over all; the name's ink follows the sky. Until the scene is
// baked (or if it isn't by SCENE_BY), the card's own dark ground.
// The sound: a jingle where every note is something moving, then the army's cheer under the
// march, through the game's own effects bus (II.audio). Only where the sound may start without a
// gesture (the desktop and phone apps); a plain browser shows the card silent.
// Settings › Display › Studio intro turns it off (localStorage ii_splash_off). With reduced motion
// the finished card stands still for a moment and fades: no march, no sound.
// Loads just before the front door.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const RUN_MS = 9600, FADE_AT_MS = 8830, SKIP_MS = 600, FONT_WAIT_MS = 1500;
  const STILL_MS = 1500;                     // reduced motion: how long the still card holds before its fade
  const OFF_KEY = 'ii_splash_off';
  // The full stop is the card's only colour: the faction's own where the design tuned it, else
  // its shield lightened until it reads on the ground (3:1).
  const ACCENT = { rome: '#d93a22', carthage: '#4a6cf0', macedon: '#b04cc0' };
  const SKIP_KEYS = ['Escape', 'Enter', ' '];
  const FACTION_KEY = 'ii_front_faction';   // front-door.js: the faction last picked
  // The march, in ms of the timeline: the figures are rastered in the hold, then the column
  // crosses from fully off the left edge to fully off the right, at an even pace, cheering.
  const PREP_AT = 3000, MARCH_FROM = 4200, MARCH_TO = 8500;
  const DESIGN_W = 960, DESIGN_H = 540;      // splash.css's design size (--ss-u: one design px)
  const ART_PX = 2;                          // design px per art px (3 stood too big before a landscape)
  const GROUND = 32;                         // design px: the ground line over the card's bottom (splash.css)
  const RANK_UP = 18, RANK_BACK = 24;        // design px: the rear rank walks this much higher and further back
  const MARCH_HEAD = 60;                     // art px over the rear rank's feet the march may reach (a beast's
                                             // back, the general's standard, a sprite's overhang)
  const SCENE_BY = 3600, SCENE_FADE = 400;   // ms: the latest the scene may come in (else the dark ground), so it is in before the march; its fade
  const SCENE_WAIT_MS = 1500;                // the longest the card waits for its scene to start on it
  const PITCH = { cav: 30, elephant: 60, bellybow: 26 };    // art px between figures; a man 20
  const CYCLE = { foot: 0.52, horse: 0.44, beast: 0.9 };    // s for the four steps; a beast has the horse's
  const WALK = ['walk0', 'walk1', 'walk2', 'walk3'], GALLOP = ['gal0', 'gal1', 'gal2', 'gal3'];
  const SFX_GAIN = 0.55;                     // the jingle under the effects level

  function isEnabled() {
    try { return localStorage.getItem(OFF_KEY) !== '1'; } catch (e) { return true; }   // storage off: on
  }
  // From the next launch.
  function setEnabled(on) {
    try { if (on) localStorage.removeItem(OFF_KEY); else localStorage.setItem(OFF_KEY, '1'); } catch (e) { /* not kept */ }
  }

  // Back from the custom battle (html.fd-return, set in the entry point's head from ?title=1): no
  // card, and the front door skips its opening too.
  const backToTitle = document.documentElement.classList.contains('fd-return');

  // Turned off, the card leaves at once and the loading screen lifts as it always has.
  const card = document.getElementById('studio-splash');
  const stage = isEnabled() && !backToTitle ? card : null;
  if (card && !stage) card.remove();
  const still = !!stage && II.utils.prefersReducedMotion();
  let state = stage ? 'idle' : 'done';      // idle (the first frame, the font) → on → fading → done
  let t0 = 0, cues = [], march = null, sfx = null, view = null;
  const waiting = [];

  // The faction the card wears: the newest save's, else the one last picked, else Rome's; and
  // that save's turn (its season), if there is one.
  function shown() {
    const pick = typeof pickNewestCompatibleSave === 'function' ? pickNewestCompatibleSave() : null;
    if (pick && pick.info.faction) return { fid: pick.info.faction, turn: pick.info.turn };
    let last = null;
    try { last = localStorage.getItem(FACTION_KEY); } catch (e) { /* storage off */ }
    return { fid: PLAYABLE_START_FACTIONS.indexOf(last) >= 0 ? last : 'rome', turn: null };
  }
  const { fid, turn } = stage ? shown() : { fid: null, turn: null };

  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const luminance = c => {
    const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  function accentFor() {
    if (ACCENT[fid]) return rgb(ACCENT[fid]);
    const ground = luminance(rgb(getComputedStyle(stage).getPropertyValue('--splash-ground').trim()));
    let c = rgb(UnitSprites.paletteFor(fid).shield);
    while ((luminance(c) + 0.05) / (ground + 0.05) < 3) c = c.map(v => v + (255 - v) * 0.1);
    return c.map(Math.round);
  }
  const accentRgb = stage ? accentFor() : null;

  // ── The view: the card's one canvas ────────────────────────────────────────────────────
  // At the device's own pixels. The scene is drawn in design px (q device px each, `cover` over a
  // window resized since); the figures in device px, whole device px per art px, so they stay crisp.
  // Opened as this file loads, so the scene bakes while the card waits for it; drawn from start().
  function openView() {
    const cv = stage.querySelector('.ss__scene');
    view = { cv, ctx: cv.getContext('2d'), raf: 0, paint: null, shownAt: -1, still: false };
    layoutView();
    view.w = Math.round(view.cv.width / view.q);           // the scene's design size, kept for the card
    view.h = Math.round(view.cv.height / view.q);
    view.ground = getComputedStyle(stage).getPropertyValue('--splash-ground').trim();
    const scene = II.splashScene.roll(fid, turn);
    view.paint = II.splashScene.painter(scene, view.w, view.h);
    view.paint.start();
    window.addEventListener('resize', layoutView);
  }

  function layoutView() {
    // At the pixels the screen shows: a phone shrinks the 1,800-px layout to fit it (utils.js).
    const cv = view.cv, dpr = II.utils.screenDpr(), r = cv.getBoundingClientRect();
    const u = Math.min(stage.clientWidth / DESIGN_W, stage.clientHeight / DESIGN_H);
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
    view.dpr = dpr;
    view.q = u * dpr;
    view.k = Math.max(1, Math.round(ART_PX * u * dpr));
    view.ground0 = cv.height - Math.round((GROUND * u + 1) * dpr);   // the front rank's feet
    view.up = Math.round(RANK_UP * u * dpr);
    view.back = Math.round(RANK_BACK * u * dpr);
    view.still = false;
  }

  // The scene's transform: its design size over the canvas, `cover`, standing on the bottom edge.
  function sceneTransform() {
    const { cv, w, h } = view, s = Math.max(cv.width / w, cv.height / h);
    return [s, 0, 0, s, (cv.width - w * s) / 2, cv.height - h * s];
  }

  // The scene comes in when it is baked: the name's ink set from its sky (already, if it was baked
  // before the card started), then a short fade from the dark ground. Not baked by SCENE_BY, it is
  // let go and the card stays on its own ground.
  function admitScene(t) {
    const paint = view.paint;
    if (paint.ready()) {
      if (!view.inked) {                                   // (the ink first: it is read a few frames on)
        if (!view.inking) { view.inking = true; setInk(paint, t).then(() => { if (view) view.inked = true; }); }
        return;
      }
      view.shownAt = t;
      stage.classList.add('has-scene');
      if (paint.scene.storm && sfx) II.audio.bed('storm', null, true);
    } else if (t > SCENE_BY) view.paint = null;
  }

  // Dark ink on a bright sky, cream on a dark one; the full stop kept in the faction's hue, deepened
  // on a bright sky (lightened on a dark one) until it reads on it (3:1). → a promise, kept once the
  // sky has been read (splash-scene.js sky: a few frames on).
  function setInk(paint, t) {
    const sr = stage.getBoundingClientRect(), mr = stage.querySelector('.ss__mark').getBoundingClientRect();
    const dpr = view.dpr, [s, , , , ox, oy] = sceneTransform();
    const box = { x: ((mr.left - sr.left) * dpr - ox) / s, y: ((mr.top - sr.top) * dpr - oy) / s, w: mr.width * dpr / s, h: mr.height * dpr / s };
    const S = II.splashScene;
    return S.sky(paint, view.w, view.h, box, t).then(sky => {
      stage.classList.toggle('is-light-sky', sky.light);
      let c = accentRgb.slice();
      for (let i = 0; i < 24 && S.contrast(c, sky.rgb) < 3; i++) c = c.map(v => sky.light ? v * 0.9 : v + (255 - v) * 0.12);
      stage.style.setProperty('--ss-accent', 'rgb(' + c.map(Math.round).join(', ') + ')');
    });
  }

  function drawView(now) {
    const { cv, ctx } = view, t = now - t0;
    if (view.paint && view.shownAt < 0) admitScene(t);
    const paint = view.shownAt >= 0 ? view.paint : null;
    const marching = !!march && t >= MARCH_FROM && t <= MARCH_TO + 400;
    const fading = paint && t - view.shownAt < SCENE_FADE;
    // Nothing moves on the land between the scene's fade and the march: leave the frame as it is.
    if (!(paint && paint.scene.kind === 'sea') && !marching && !fading && view.still) { view.raf = requestAnimationFrame(drawView); return; }
    // On the land the march moves only in its band, from over the rear rank's heads to the bottom:
    // the band alone is laid again, the same way (the scene, the ranks, the ground before them, the
    // light), and the sky and the field above it stay as the last whole frame left them.
    if (paint && paint.scene.kind !== 'sea' && marching && !fading && view.still) {
      const y0 = Math.max(0, view.ground0 - view.up - MARCH_HEAD * view.k), st = sceneTransform();
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath(); ctx.rect(0, y0, cv.width, cv.height - y0); ctx.clip();
      ctx.clearRect(0, y0, cv.width, cv.height - y0);
      ctx.setTransform(...st);
      ctx.imageSmoothingEnabled = true;
      paint.back(ctx, t);
      drawRanks(t);
      ctx.setTransform(...st);
      ctx.imageSmoothingEnabled = true;
      paint.front(ctx, t);
      paint.light(ctx, t);
      ctx.restore();
      view.raf = requestAnimationFrame(drawView);
      return;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (paint) {
      const st = sceneTransform();
      ctx.setTransform(...st);
      ctx.imageSmoothingEnabled = true;
      paint.back(ctx, t);
      if (paint.scene.kind === 'sea') paint.fleet(ctx, t, MARCH_FROM, MARCH_TO);
      else if (marching) { drawRanks(t); ctx.setTransform(...st); ctx.imageSmoothingEnabled = true; }
      paint.front(ctx, t);
      paint.light(ctx, t);
      if (fading) {                                       // in from the card's own ground
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1 - (t - view.shownAt) / SCENE_FADE;
        ctx.fillStyle = view.ground;
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.globalAlpha = 1;
      }
    } else if (marching) drawRanks(t);
    view.still = !fading;
    view.raf = requestAnimationFrame(drawView);
  }

  function closeView() {
    if (!view) return;
    cancelAnimationFrame(view.raf);
    window.removeEventListener('resize', layoutView);
    view.cv.width = view.cv.height = 0;
    view = null;
  }

  // ── The march ──────────────────────────────────────────────────────────────────────────
  // The front rank, rear (left) to front (right): two horse, six foot, the people's special (two
  // if it is a beast), the general on his white horse with the command standard; the rear rank a
  // horseman and nine foot — from data, so every faction marches with its own men.
  function ranks() {
    const US = UnitSprites, n = (f, k) => Array(k).fill(f);
    const sp = II.armies.specialOf(fid), spKey = sp && US.specialDrawClass(sp);
    const horse = US.cardFigure(fid, 'cav', 3), foot = US.cardFigure(fid, 'inf', 3);
    return {
      rear: [].concat(n(horse, 1), n(foot, 9)),
      front: [].concat(
        n(horse, 2),
        n(foot, 6),
        sp ? n({ drawKey: spKey, variant: { tier: 3, look: sp.look || null } }, spKey === 'elephant' ? 2 : 3) : [],
        [{ drawKey: 'cav', variant: { tier: 3, look: 'general' }, standard: true }]),
    };
  }

  // Every figure's steps rastered now, in the hold, so the first steps don't hitch; each figure
  // placed in its rank (art px from the rank's rear edge) and given its own phase, out of step.
  function prepareMarch() {
    const US = UnitSprites, frames = {}, pad = 8;   // pad: a sprite's overhang past its cell (weapons, shadow)
    let n = 0;
    const place = list => {
      const figs = list.map(f => {
        const beast = f.drawKey === 'elephant', hooves = beast || f.drawKey === 'cav';
        const key = f.drawKey + '|' + (f.variant.look || '');
        frames[key] = frames[key] || (hooves ? GALLOP : WALK).map(frame => US.getBattleSprite(fid, f.drawKey,
          { shadows: true, rasterScale: 1, variant: { tier: f.variant.tier, look: f.variant.look, frame } }));
        return {
          drawKey: f.drawKey, standard: !!f.standard, frames: frames[key],
          cell: US.cellFor(f.drawKey),
          foot: beast ? US.BASELINE.elephant - 1 : hooves ? 22 : US.FOOT_INF,   // its feet's last row
          cycle: beast ? CYCLE.beast : hooves ? CYCLE.horse : CYCLE.foot,
          phase: (n++ * 0.618) % 1,
          pitch: PITCH[f.drawKey] || 20,
        };
      });
      let x = 0;
      figs.forEach((f, i) => { if (i) x += (figs[i - 1].pitch + f.pitch) / 2; f.x = x; });
      const rear = figs[0].x - figs[0].cell.w / 2 - pad, last = figs[figs.length - 1];
      figs.forEach(f => { f.x -= rear; });
      return { figs, w: last.x + last.cell.w / 2 + pad };
    };
    const r = ranks(), front = place(r.front), rear = place(r.rear);
    march = { fac: US.mergeFaction(fid), front, rear, w: Math.max(front.w, rear.w + RANK_BACK / ART_PX) };
  }

  // Both ranks at t, the rear first (higher and further back), each figure standing on its feet.
  function drawRanks(t) {
    const { cv, ctx, k } = view;
    const p = (t - MARCH_FROM) / (MARCH_TO - MARCH_FROM);
    const x0 = (p * (cv.width + march.w * k)) - march.w * k;        // the column's rear edge
    ctx.imageSmoothingEnabled = false;
    [[march.rear, -view.back, view.ground0 - view.up], [march.front, 0, view.ground0]].forEach(([rank, dx, gy]) => {
      rank.figs.forEach(f => {
        const e = f.frames[Math.floor((t / 1000 / f.cycle + f.phase) * 4) & 3];
        ctx.setTransform(k, 0, 0, k, Math.round(x0 + dx + f.x * k), gy);
        ctx.translate(-f.cell.w / 2, -(f.foot + 1));
        ctx.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, e.dx, e.dy, e.dw, e.dh);
        if (f.standard) UnitSprites.paintStandard(ctx, march.fac, f.drawKey, true);
      });
    });
  }

  // The column sets off (or the fleet), cheering.
  function beginMarch() {
    if (sfx) II.audio.bed('cheer', null, true);
  }

  // ── The sound ──────────────────────────────────────────────────────────────────────────
  // The game's context is woken now. Where the sound may start without a gesture it is soon
  // running, and the jingle is laid on the card's own clock (what it has already passed is
  // left out); in a plain browser it stays asleep, and the card is silent.
  function startSound() {
    if (II.audio.settings.get().muted) return;
    const ac = II.audio.ctx();
    if (!ac) return;
    const go = () => {
      if (ac.state !== 'running' || state !== 'on') return;
      const out = ac.createGain();
      out.gain.value = SFX_GAIN;
      out.connect(II.audio.sfxBus());
      sfx = { ac, out };
      scheduleJingle(ac, out, ac.currentTime + 0.02 - (performance.now() - t0) / 1000);
      if (view && view.shownAt >= 0 && view.paint.scene.storm) II.audio.bed('storm', null, true);   // the storm already in
    };
    if (ac.state === 'running') go(); else ac.addEventListener('statechange', go, { once: true });
  }

  // A skip: the jingle let go at once (a short release, not a click), the cheer and a storm faded.
  function hushSound() {
    if (sfx) sfx.out.gain.setTargetAtTime(0, sfx.ac.currentTime, 0.04);
    II.audio.sfx.stopArmyCheer();
    II.audio.stopBed('storm');
  }

  function endSound() {
    if (!sfx) return;
    sfx.out.disconnect();
    sfx = null;
  }

  // "A jingle that isn't one": every note is caused by something moving, all in C major — soft
  // sine mallets, triangle slides with a little vibrato, a short room (docs §Sound, Appendix B).
  // `at0` is the card's start on the audio clock; a sound it has already passed is left out.
  function scheduleJingle(ac, out, at0) {
    const due = at => at0 + at >= ac.currentTime;
    // The room: a generated impulse (decaying noise, 1.6 s), 30 % wet.
    const len = Math.floor(ac.sampleRate * 1.6), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    const bus = ac.createGain(), verb = ac.createConvolver(), wet = ac.createGain();
    verb.buffer = ir; wet.gain.value = 0.3;
    bus.connect(out); bus.connect(verb); verb.connect(wet); wet.connect(out);

    const env = (t, a, peak, dec) => {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
      g.connect(bus);
      return g;
    };
    const mallet = (at, f, vol, dec) => {             // soft sine mallet: 1st + quiet 2nd/3rd partials
      if (!due(at)) return;
      const t = at0 + at;
      [[1, 1], [2, 0.12], [3.01, 0.04]].forEach(([m, v]) => {
        const o = ac.createOscillator();
        o.type = 'sine'; o.frequency.value = f * m;
        o.connect(env(t, 0.006, vol * v, dec / m)); o.start(t); o.stop(t + dec + 0.1);
      });
    };
    const glide = (at, dur, f1, f2, vol) => {         // triangle slide with 5.5 Hz vibrato, low-passed
      if (!due(at)) return;
      const t = at0 + at;
      const o = ac.createOscillator(), lfo = ac.createOscillator(), depth = ac.createGain();
      const lp = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      lfo.frequency.value = 5.5; depth.gain.value = f1 * 0.01; lfo.connect(depth); depth.connect(o.frequency);
      lp.type = 'lowpass'; lp.frequency.value = 2400;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.3));
      g.gain.setValueAtTime(vol, t + dur * 0.75);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
      o.connect(lp); lp.connect(g); g.connect(bus);
      o.start(t); lfo.start(t); o.stop(t + dur + 0.12); lfo.stop(t + dur + 0.12);
    };
    const pad = (at, freqs, vol, dur) => {            // slow triangle pad
      if (!due(at)) return;
      const t = at0 + at;
      freqs.forEach((f) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.1);
      });
    };

    glide(0.06, 0.34, 1568, 880, 0.05);                                  // the fall
    mallet(0.42, 392, 0.4, 1.0); mallet(0.42, 784, 0.12, 0.6);          // lands: G4 (+G5)
    mallet(0.78, 493.88, 0.18, 0.7);                                     // settles: B4
    glide(0.84, 0.72, 523.25, 659.25, 0.1);                              // across Sed: C5 → E5
    glide(1.56, 0.16, 659.25, 880, 0.07);                                // hop up: E5 → A5
    mallet(1.86, 783.99, 0.24, 0.9);                                     // hop lands: G5
    glide(1.92, 0.72, 783.99, 1046.5, 0.1);                              // across Isa: G5 → C6
    mallet(2.66, 523.25, 0.22, 1.6); mallet(2.695, 659.25, 0.18, 1.5);   // the button: C major, strummed
    mallet(2.73, 783.99, 0.16, 1.4); mallet(2.765, 1046.5, 0.14, 1.8);
    mallet(2.8, 2637, 0.03, 0.8);                                        // sparkle: E7
    pad(2.66, [261.63, 392], 0.05, 2.2);                                 // C4 + G4 under the button
    pad(2.88, [65.41, 130.81, 196], 0.06, 2.4);                          // "studios": C2 + C3 + G3
  }

  // ── The timeline ───────────────────────────────────────────────────────────────────────
  function start() {
    if (state !== 'idle') return;
    state = 'on';
    t0 = performance.now();
    stage.classList.add('is-on');
    view.raf = requestAnimationFrame(drawView);
    if (still) { cues = [setTimeout(skip, STILL_MS)]; return; }   // held (the scene still, no march), then the fade (splash.css)
    cues = [[PREP_AT, prepareMarch], [MARCH_FROM, beginMarch], [MARCH_TO, () => II.audio.sfx.stopArmyCheer()],
      [FADE_AT_MS, () => stage.classList.add('is-fading')], [RUN_MS, finish]]
      .map(([at, fn]) => setTimeout(fn, at));
    startSound();
  }

  // To the fade (0.6 s), not a cut; once the card's own fade has begun, it runs on. A column
  // already on the march keeps walking under the fade.
  function skip() {
    if (state === 'fading' || state === 'done') return;
    if (state === 'on' && performance.now() - t0 >= FADE_AT_MS) return;
    state = 'fading';
    cues.forEach(clearTimeout);
    hushSound();
    stage.classList.add('is-skipped');
    cues = [setTimeout(finish, SKIP_MS)];
  }

  function finish() {
    if (state === 'done') return;
    state = 'done';
    cues.forEach(clearTimeout);
    closeView();
    march = null;
    II.audio.stopBed('storm');
    endSound();
    window.removeEventListener('pointerdown', skip, true);
    window.removeEventListener('keydown', onKey, true);
    stage.remove();
    waiting.splice(0).forEach(fn => fn());
  }

  // Ahead of the front door's own key guard (it loads after this file). The pointer goes on to
  // the sound's first-gesture unlock (audio.js).
  function onKey(e) {
    if (SKIP_KEYS.indexOf(e.key) < 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    skip();
  }

  /** Calls fn once the card is gone: at once if it is off, already done, or never started. */
  function whenDone(fn) {
    if (state === 'done') fn(); else waiting.push(fn);
  }
  /** Whether a long task would show on the card now (docs/features/loading-and-transitions.md T4: the world is made
   *  under it then): not while it starts or its scene fades in, nor while the march (or a fleet) crosses, nor on a sea
   *  whose waves never stop; the name's own moves are the compositor's. Gone or off: calm. */
  function calm() {
    if (state === 'done') return true;
    if (state !== 'on' || still) return false;
    const t = performance.now() - t0;
    if (!view || (view.paint && (view.shownAt < 0 || t < view.shownAt + SCENE_FADE))) return false;   // (no scene in time: the ground)
    if (view.paint && view.paint.scene.kind === 'sea') return false;
    return t < MARCH_FROM - 300 || t > MARCH_TO + 400;
  }
  /** How long it stays calm from now, ms: 0 if it isn't; up to the march, or for good once the march is by (the card's
   *  own fade and what follows are the compositor's). */
  function calmFor() {
    if (!calm()) return 0;
    if (state === 'done') return Infinity;
    const t = performance.now() - t0;
    return t < MARCH_FROM - 300 ? MARCH_FROM - 300 - t : Infinity;
  }

  if (stage) {
    stage.style.setProperty('--ss-accent', 'rgb(' + accentRgb.join(', ') + ')');
    window.addEventListener('pointerdown', skip, true);
    window.addEventListener('keydown', onKey, true);
    stage.querySelector('.ss__skip').addEventListener('click', skip);
    // The card starts on screen: once its first frame has been painted, so the sound never runs
    // ahead of the picture. A window still opening, a tab in the background and the scripts after
    // this one all hold that frame back. It also waits for the name's own face (bundled, so quick),
    // and for its scene, so it never starts on its bare ground (SCENE_WAIT_MS at most). Once the
    // page has painted, the screen dark and the scripts done, the name's ink is taken from the
    // scene: drawing it bakes it there and then (not in the idle time's small steps), its colour
    // read a few frames on; and the sound's context is made, in a task of its own, so none of it
    // lands on the card's first frame, nor all of it in one.
    openView();
    const painted = new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const font = Promise.race([document.fonts.load('800 1em Manrope'), new Promise(r => setTimeout(r, FONT_WAIT_MS))]);
    const scene = painted.then(() => new Promise(r => {
      if (!view) { r(); return; }   // skipped already
      const inked = setInk(view.paint, 0);
      if (!still && !II.audio.settings.get().muted) setTimeout(() => II.audio.ctx(), 0);
      inked.then(() => {
        if (!view) { r(); return; }
        view.inked = true;
        const from = performance.now();
        (function wait() {   // the sea's bake is its own (an idle moment's)
          if (!view || view.paint.ready() || performance.now() - from > SCENE_WAIT_MS) r(); else requestAnimationFrame(wait);
        })();
      });
    }));
    Promise.all([font, scene]).then(start, start);
  }

  II.splash = Object.assign(II.splash || {}, {
    whenDone,
    skip,
    isOn: () => state !== 'done',
    /** On its way out (a tap): only its fade is left, the compositor's. */
    leaving: () => state === 'fading',
    calm,
    calmFor,
    backToTitle,
    isEnabled,
    setEnabled,
  });
})();

;
// js/front-door-camera.js
// ─────────────────────────────────────────────────────────────────────────────
// front-door-camera.js — the front door's camera (docs/features/Implemented/title-faction-v2.md §9–16).
// II.frontDoor.camera: the title, the faction stage and the dive move the campaign map's view
// with it; front-door.js says where to.
//
// It never repaints the map step by step (the jitter of the first rounds):
//   • a move between two views is one smooth path (van Wijk & Nuij 2003, "Smooth and efficient
//     zooming and panning", as d3's interpolateZoom), drawn from pictures — the frame it leaves,
//     the frame it goes to (rendered offscreen, crisp) and the whole table under both — scaled
//     and placed each frame, the living map's overlay drawn live over them at its own size; it
//     ends on the map's own frame.
//   • the drift slides one large picture, rendered once at a zoom where an art px is a whole
//     number of device px, by whole device px, the leftover fraction moved by the browser (a
//     translate on #map-zoom-layer, composited without repainting).
//   • a change of the world under the map (a save in or out, the fog settling) fades the frame
//     before over the new one (dissolve).
// While the camera moves, the map's own repaints are held (II.map.hold): one crisp native frame
// among a move's smoothed ones read as a jitter.
// Loads after map-table.js; front-door.js uses it.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const AW = MAP_ART_W;                              // the map's art grid, art px across
  const RIM = 0.9;                              // how far onto the table a view may go (map-table.js margin)
  const TITLE_Z = 1.6;                          // the title's framing of the world (the 1× map's; map-fx.js shows the extras from here at the front door)

  const zoomLayer = () => document.getElementById('map-zoom-layer');
  const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // ── views: { z, px, py } — the map's zoom and pan ─────────────────────────────────────────
  const view = () => ({ z: mapZoom, px: mapPanX, py: mapPanY });
  function setView(v) { mapZoom = v.z; mapPanX = v.px; mapPanY = v.py; }
  const artS = () => imgDrawW / AW;             // map units per art px
  /** The table round the map, in map units (f: the share of its margin shown, 1 = all of it). Its
   *  margin is in table px, MAP_ART_SCALE art px each (map-table.js): without the scale the camera
   *  saw half the table, and a realm at the map's edge (Parthia) was framed under the sheet. */
  function tableBox(f) {
    const T = typeof TABLE_ART !== 'undefined' ? TABLE_ART : { mapX: 0, mapY: 0 }, s = artS() * MAP_ART_SCALE, k = f == null ? 1 : f;
    return { x0: imgOffsetX - T.mapX * s * k, y0: imgOffsetY - T.mapY * s * k, x1: imgOffsetX + imgDrawW + T.mapX * s * k, y1: imgOffsetY + imgDrawH + T.mapY * s * k };
  }
  const mapBox = () => ({ x0: imgOffsetX, y0: imgOffsetY, x1: imgOffsetX + imgDrawW, y1: imgOffsetY + imgDrawH });
  /** One axis: the content [lo, hi] (map units) covers the screen band [a, b]; centred if it can't. */
  function clampAxis(pan, lo, hi, a, b, z) {
    const most = a - lo * z, least = b - hi * z;
    return least > most ? (most + least) / 2 : Math.min(most, Math.max(least, pan));
  }
  /** The view putting map point (x, y) at screen point (ax, ay), at zoom z, clamped so `box` (map
   *  units; the table but its rim) covers `room` (screen px; the whole map area). */
  function viewAt(x, y, z, ax, ay, box, room) {
    const b = box || tableBox(RIM), r = room || { l: 0, r: mapW, t: 0, b: mapH };
    return { z, px: clampAxis(ax - x * z, b.x0, b.x1, r.l, r.r, z), py: clampAxis(ay - y * z, b.y0, b.y1, r.t, r.b, z) };
  }
  /** The title's zoom: the first at or past TITLE_Z where an art px is a whole number of device px
   *  (pixel art at an even size). */
  function titleZ() {
    const per = artS() * mapDPR;
    for (let k = 1; k <= 8; k++) { const z = k / per; if (z >= TITLE_Z) return z; }
    return TITLE_Z;
  }
  /** The whole table in view. */
  function wideView() {
    const b = tableBox(), z = Math.max(mapW / (b.x1 - b.x0), mapH / (b.y1 - b.y0)) * 1.04;
    return viewAt((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, z, mapW / 2, mapH / 2);
  }

  // ── after each frame: the pins follow (front-door.js) ──────────────────────────────────────
  const _afterView = [];
  const afterView = () => _afterView.forEach(fn => fn());

  // ── holding the map's own repaints ─────────────────────────────────────────────────────────
  let _glide = 0, _drift = 0, _holdStage = false;
  const syncHold = () => { if (II.map && II.map.hold) II.map.hold(_holdStage || !!_glide || !!_drift); };

  // ── pictures of the map ───────────────────────────────────────────────────────────────────
  function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  // A move's two pictures are kept and reused: two new full-screen canvases a move were a garbage
  // collector's pause waiting to happen mid-glide.
  const _pool = {};
  function pooled(key) {
    const w = Math.max(1, Math.floor(mapW * mapDPR)), h = Math.max(1, Math.floor(mapH * mapDPR));
    let c = _pool[key];
    if (!c) c = _pool[key] = document.createElement('canvas');
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    else c.getContext('2d').clearRect(0, 0, w, h);
    return c;
  }
  /** The map's own content (the table under it) at view v, offscreen — its own draw, redirected as
   *  its kept squares are. w, h: the picture's size (the screen's if none); ox, oy: its origin. */
  function renderView(v, w, h, ox, oy, into) {
    const c = into || newCanvas(w || mapW * mapDPR, h || mapH * mapDPR), ctx = c.getContext('2d');
    const keep = { v: view(), ctx: window.mapCtx };
    setView(v);
    window.mapCtx = ctx;
    try {
      ctx.setTransform(mapDPR * v.z, 0, 0, mapDPR * v.z, mapDPR * (v.px - (ox || 0)), mapDPR * (v.py - (oy || 0)));
      _drawMapContent();
    } finally { setView(keep.v); window.mapCtx = keep.ctx; }
    return { c, v };
  }
  /** The frame as it stands (without the living map's overlay: baked into a move's pictures, its
   *  waves grew with the picture through a zoom; it is drawn live over each frame instead). */
  function capture(into) {
    const c = into || newCanvas(mapCanvas.width, mapCanvas.height);
    c.getContext('2d').drawImage(mapCanvas, 0, 0);
    return { c, v: view() };
  }
  function placed(pic, v) {
    const s = v.z / pic.v.z;
    return { x: mapDPR * (v.px - pic.v.px * s), y: mapDPR * (v.py - pic.v.py * s), w: pic.c.width * s, h: pic.c.height * s, s };
  }
  const covers = (r, W, H) => r.x <= 0.5 && r.y <= 0.5 && r.x + r.w >= W - 0.5 && r.y + r.h >= H - 0.5;
  function drawAt(ctx, pic, v, alpha) {
    if (!pic || alpha <= 0) return;
    const r = placed(pic, v);
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingQuality = r.s < 1 ? 'medium' : 'low';   // shrinking wants the better filter; growing doesn't
    ctx.drawImage(pic.c, r.x, r.y, r.w, r.h);
    ctx.globalAlpha = 1;
  }
  /** One frame of a move: the pictures [[pic, alpha]…], smoothed, at view v (one wholly covered by
   *  an opaque one over it isn't drawn); the living map's overlay live at v. */
  function frameFrom(pics, v) {
    const ctx = mapCtx, W = mapCanvas.width, H = mapCanvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    let from = 0;
    for (let i = pics.length - 1; i >= 0; i--) {
      const [p, a] = pics[i];
      if (p && a >= 0.999 && covers(placed(p, v), W, H)) { from = i; break; }
    }
    if (from === 0) ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    pics.slice(from).forEach(([p, a]) => drawAt(ctx, p, v, a));
    ctx.setTransform(mapDPR, 0, 0, mapDPR, 0, 0);
    setView(v);
    if (II.mapFx && II.mapFx.afterPaint) II.mapFx.afterPaint();
    afterView();
  }
  /** The map's own frame at v (or where it is). */
  function paint(v) {
    if (v) setView(v);
    _drawMapCore();
    afterView();
  }
  let _world = null;   // the whole table at the wide view: what shows where nothing nearer does
  function refreshWorld() { _world = renderView(wideView()); }

  // ── a move: the camera's path (van Wijk & Nuij; d3-interpolate's interpolateZoom) ─────────
  const RHO = Math.SQRT2;
  const cosh = x => (Math.exp(x) + Math.exp(-x)) / 2, sinh = x => (Math.exp(x) - Math.exp(-x)) / 2, tanh = x => { const e = Math.exp(2 * x); return (e - 1) / (e + 1); };
  function zoomPath(p0, p1) {   // p = [ux, uy, w]: the map point at the screen's centre and the width shown
    const [ux0, uy0, w0] = p0, [ux1, uy1, w1] = p1, dx = ux1 - ux0, dy = uy1 - uy0, d2 = dx * dx + dy * dy;
    let f, S;
    if (d2 < 1e-12) {
      S = Math.log(w1 / w0) / RHO;
      f = t => [ux0 + t * dx, uy0 + t * dy, w0 * Math.exp(RHO * t * S)];
    } else {
      const d1 = Math.sqrt(d2);
      const b0 = (w1 * w1 - w0 * w0 + 4 * d2) / (2 * w0 * 2 * d1), b1 = (w1 * w1 - w0 * w0 - 4 * d2) / (2 * w1 * 2 * d1);
      const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
      S = (r1 - r0) / RHO;
      f = t => {
        const s = t * S, c0 = cosh(r0), u = w0 / (2 * d1) * (c0 * tanh(RHO * s + r0) - sinh(r0));
        return [ux0 + u * dx, uy0 + u * dy, w0 * c0 / cosh(RHO * s + r0)];
      };
    }
    f.duration = Math.abs(S) * 1000 * RHO / Math.SQRT2;
    return f;
  }
  const toP = v => [(mapW / 2 - v.px) / v.z, (mapH / 2 - v.py) / v.z, mapW / v.z];
  const fromP = p => { const z = mapW / p[2]; return { z, px: mapW / 2 - p[0] * z, py: mapH / 2 - p[1] * z }; };

  let _preB = null;   // a destination rendered ahead (the opening move's, under the loading screen)
  function prepare(to) { _preB = renderView(to, 0, 0, 0, 0, pooled('B')); }
  function stopGlide() { if (_glide) { cancelAnimationFrame(_glide); _glide = 0; syncHold(); } }
  /** View v on whole device px, where every drag leaves the map (map-view.js clampPan): off them the squares the map keeps
   *  (map-near.js) can't be used, and all it painted from the dive to the first drag, the first End Turn too, was painted whole. */
  function onPx(v) {
    const on = (p, o) => Math.round((p + o * v.z) * mapDPR) / mapDPR - o * v.z;
    return { z: v.z, px: on(v.px, imgOffsetX), py: on(v.py, imgOffsetY) };
  }
  /** Move to view `to`: ms a length, or null for the path's own (bounded); done() once landed. */
  function glide(to, ms, done) {
    if (!_preB) to = onPx(to);
    stopGlide();
    stopDrift();
    if (typeof cancelMapZoomAnimation === 'function') cancelMapZoomAnimation();
    const A = capture(pooled('A'));
    const B = _preB && _preB.v.z === to.z && _preB.v.px === to.px && _preB.v.py === to.py ? _preB : renderView(to, 0, 0, 0, 0, pooled('B'));
    _preB = null;
    const path = zoomPath(toP(view()), toP(to));
    const len = ms || Math.max(1400, Math.min(3600, path.duration * 1.15));
    // The clock starts on the move's first frame: a frame stamped before the pictures were ready
    // would run the path backwards for a frame.
    let t0 = 0;
    const step = now => {
      if (!t0) t0 = now;
      const t = Math.max(0, Math.min(1, (now - t0) / len));
      if (t >= 1) {
        _glide = 0;
        syncHold();
        paint(to);                                // land on the map's own frame, crisp
        warmSoon();                               // the faction stage: its pan picture, for a drag
        if (done) done();
        return;
      }
      const e = ease(t);
      frameFrom([[_world, 1], [A, 1], [B, smoothstep(0.18, 0.9, e)]], fromP(path(e)));
      _glide = requestAnimationFrame(step);
    };
    _glide = requestAnimationFrame(step);
    syncHold();
  }

  /** A change of the world under the map: the frame before held over it and faded while the new
   *  one paints beneath. */
  function dissolve(change, ms) {
    const cv = newCanvas(mapCanvas.width, mapCanvas.height);
    cv.className = 'fd-dissolve';
    cv.getContext('2d').drawImage(mapCanvas, 0, 0);
    zoomLayer().appendChild(cv);
    try { change(); } finally {
      cv.style.setProperty('--fd-dissolve', (ms || 900) + 'ms');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        cv.classList.add('is-gone');
        setTimeout(() => cv.remove(), (ms || 900) + 60);
      }));
    }
  }

  /** A change that empties the map's canvas (resizeMap sets its size) but is shown only frames later: the picture stands meanwhile. */
  function keepPicture(change) {
    const cv = newCanvas(mapCanvas.width, mapCanvas.height);
    cv.getContext('2d').drawImage(mapCanvas, 0, 0);
    try { change(); } finally { mapCtx.drawImage(cv, 0, 0, mapCanvas.width, mapCanvas.height); }
  }

  // ── the drift: one picture slid by sub-pixel steps ─────────────────────────────────────────
  // viewOf(s) → the view s map units along the drift's path; it loops at `total`.
  const drift = { viewOf: null, total: 0, speed: 0, s: 0, stage: null };
  function stopDrift() {
    if (_drift) { cancelAnimationFrame(_drift); _drift = 0; syncHold(); }
    const L = zoomLayer();
    if (L) { L.style.transform = ''; L.style.willChange = ''; }
  }
  /** The drift's picture: everything its path will show, rendered once at its zoom. */
  function buildDrift(viewOf, total, speed) {
    Object.assign(drift, { viewOf, total, speed, s: 0, stage: null });
    const z = viewOf(0).z;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let s = 0; s < total; s += (mapW / z) / 12) {
      const v = viewOf(s);
      x0 = Math.min(x0, -v.px / v.z); y0 = Math.min(y0, -v.py / v.z);
      x1 = Math.max(x1, (mapW - v.px) / v.z); y1 = Math.max(y1, (mapH - v.py) / v.z);
    }
    const pad = 8 / z;
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const w = (x1 - x0) * z * mapDPR, h = (y1 - y0) * z * mapDPR;
    if (w * h > 42e6) return false;                // too large to hold: the title stands still
    drift.stage = renderView({ z, px: -x0 * z, py: -y0 * z }, w, h);
    drift.stage.x0 = x0; drift.stage.y0 = y0;
    return true;
  }
  // A drift frame: the picture and the living map's overlay drawn together on whole device px, so
  // nothing slides against anything else; the map layer moved by the fraction left over.
  function driftFrame(v) {
    const S = drift.stage, ox = mapDPR * (v.px + S.x0 * v.z), oy = mapDPR * (v.py + S.y0 * v.z);
    const sx = Math.round(ox), sy = Math.round(oy);
    const vs = { z: v.z, px: sx / mapDPR - S.x0 * v.z, py: sy / mapDPR - S.y0 * v.z };
    if (vs.px !== mapPanX || vs.py !== mapPanY || vs.z !== mapZoom) {
      mapCtx.setTransform(1, 0, 0, 1, 0, 0);
      mapCtx.imageSmoothingEnabled = false;
      mapCtx.drawImage(S.c, sx, sy);
      mapCtx.setTransform(mapDPR, 0, 0, mapDPR, 0, 0);
      setView(vs);
      if (II.mapFx && II.mapFx.afterPaint) II.mapFx.afterPaint();
    }
    zoomLayer().style.transform = 'translate3d(' + ((ox - sx) / mapDPR).toFixed(3) + 'px,' + ((oy - sy) / mapDPR).toFixed(3) + 'px,0)';
  }
  function startDrift() {
    stopDrift();
    if (!drift.stage || (II.utils && II.utils.prefersReducedMotion && II.utils.prefersReducedMotion())) return;
    let last = 0;
    zoomLayer().style.willChange = 'transform';
    const step = now => {
      drift.s += drift.speed * Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      driftFrame(drift.viewOf(((drift.s % drift.total) + drift.total) % drift.total));
      _drift = requestAnimationFrame(step);
    };
    _drift = requestAnimationFrame(step);
    syncHold();
  }
  const driftView = () => drift.viewOf(((drift.s % drift.total) + drift.total) % drift.total);

  // ── the hand: the faction stage's map dragged and zoomed by the player (front-door.js) ──────
  // The map's own gestures (map-view.js), its repaints still held: a drag frame is a copy of the
  // squares it keeps, a zoom its preview frames easing to a native one; the pins follow each frame. A glide
  // (a faction picked) takes the camera back.
  const HAND_Z = [MAP_MIN_ZOOM, 2.6];           // the whole world … short of the towns (names only, front-door.js)
  let _hand = false, _handRaf = 0, _follow = 0, _wheel = 0, _warmT = 0;
  function warmSoon() {
    clearTimeout(_warmT);
    if (!_hand) return;
    _warmT = setTimeout(() => II.map.warmPan(() => _hand && !_glide && !_mapZoomAnimRAF && !_handRaf), 280);
  }
  function panBy(dx, dy) {
    stopGlide();
    cancelMapZoomAnimation();
    mapPanX += dx; mapPanY += dy;
    clampPan();
    syncMapViewTargets();
    if (!_handRaf) _handRaf = requestAnimationFrame(() => { _handRaf = 0; II.map.panFrame(); afterView(); });
  }
  /** A drag's end. */
  function panEnd() {
    if (_mapZoomAnimRAF) return;                  // a pinch's zoom lands on its own frame
    if (_handRaf) { cancelAnimationFrame(_handRaf); _handRaf = 0; II.map.panFrame(); }
    afterView();
    warmSoon();
  }
  /** Zoom by a wheel's delta (+ out) round screen point (sx, sy), a step of the map's ladder at a time. */
  function zoomAt(sx, sy, delta) {
    stopGlide();
    if (!_mapZoomAnimRAF) syncMapViewTargets();   // a glide moved the view, not the targets
    _wheel += delta;
    const steps = Math.trunc(_wheel / MAP_WHEEL_STEP_THRESHOLD);
    if (!steps) return;
    _wheel -= steps * MAP_WHEEL_STEP_THRESHOLD;
    const z = Math.max(HAND_Z[0], Math.min(HAND_Z[1], stepZoomFromLevel(mapZoomTarget, -steps)));
    if (Math.abs(z - mapZoomTarget) < 1e-6) return;
    const mx = (sx - mapPanX) / mapZoom, my = (sy - mapPanY) / mapZoom;
    _mapZoomFocalX = sx; _mapZoomFocalY = sy;
    mapZoomTarget = z;
    mapPanXTarget = sx - mx * z; mapPanYTarget = sy - my * z;
    clampPanTargets();
    ensureMapZoomAnimation();
    // the pins after the zoom's own frame (its tick asked for its frame first), until it lands
    if (!_follow) {
      const step = () => {
        afterView();
        _follow = _mapZoomAnimRAF ? requestAnimationFrame(step) : 0;
        if (!_follow) warmSoon();
      };
      _follow = requestAnimationFrame(step);
    }
  }
  function hand(on) {
    _hand = !!on;
    _wheel = 0;
    if (!_hand) clearTimeout(_warmT);
  }

  /** The game has the map: the title's pictures go — the drift's alone may be 42 Mpx of GPU memory,
   *  held behind every battle. A canvas sized to nothing gives its memory back at once. */
  function release() {
    stopDrift();
    hand(false);
    const free = c => { if (c) { c.width = 0; c.height = 0; } };
    if (drift.stage) free(drift.stage.c);
    drift.stage = null;
    if (_world) free(_world.c);
    _world = null;
    _preB = null;
    Object.keys(_pool).forEach(k => { free(_pool[k]); delete _pool[k]; });
  }

  II.frontDoor = Object.assign(II.frontDoor || {}, {
    camera: {
      view, setView, viewAt, wideView, titleZ, tableBox, mapBox, RIM,
      paint, refreshWorld, prepare, glide, stopGlide, dissolve, keepPicture,
      buildDrift, startDrift, stopDrift, driftView, release,
      hand, panBy, panEnd, zoomAt,
      moving: () => !!_glide,
      holdStage(on) { _holdStage = !!on; syncHold(); },
      onView(fn) { _afterView.push(fn); },
    },
  });
})();

;
