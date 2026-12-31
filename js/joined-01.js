// js/namespace.js
// ── II — Imperium Invictum public namespace ────────────────────────────────
// Single global root for module public surfaces. Each module attaches its
// public functions to II.<system> at the bottom of its file (Phase 5 of the
// 2026-05 cleanup). Existing window.X globals stay for now — this is purely
// additive, so old call sites keep working unchanged.
//
// Convention going forward: new call sites should prefer II.<system>.fn over
// the bare global, e.g. II.battle.start(...) instead of startBattle(...).
//
// Map of sub-namespaces and which file populates each is in architecture.md.
// ──────────────────────────────────────────────────────────────────────────

window.II = window.II || {};

window.II.ai             = window.II.ai             || {};
window.II.armies         = window.II.armies         || {};
window.II.armyUi         = window.II.armyUi         || {};
window.II.battle         = window.II.battle         || {};
window.II.data           = window.II.data           || {};
window.II.difficulty     = window.II.difficulty     || {};
window.II.diplomacy      = window.II.diplomacy      || {};
window.II.economy        = window.II.economy        || {};
window.II.endturn        = window.II.endturn        || {};
window.II.espionage      = window.II.espionage      || {};
window.II.events         = window.II.events         || {};
window.II.generals       = window.II.generals       || {};
window.II.intro          = window.II.intro          || {};
window.II.audio          = window.II.audio          || {};
window.II.map            = window.II.map            || {};
window.II.missions       = window.II.missions       || {};
window.II.modals         = window.II.modals         || {};
window.II.omens          = window.II.omens          || {};
window.II.opening        = window.II.opening        || {};
window.II.politics       = window.II.politics       || {};
window.II.politicsUi     = window.II.politicsUi     || {};
window.II.province       = window.II.province       || {};
window.II.romanization   = window.II.romanization   || {};
window.II.scene          = window.II.scene          || {};
window.II.sidebar        = window.II.sidebar        || {};
window.II.topbar         = window.II.topbar         || {};
window.II.treasuryStrain = window.II.treasuryStrain || {};
window.II.troopTrees     = window.II.troopTrees     || {};
window.II.ui             = window.II.ui             || {};  // {armyBar, unitStatPanel, …}
window.II.unitSprites    = window.II.unitSprites    || {};
window.II.utils          = window.II.utils          || {};
window.II.veterancy      = window.II.veterancy      || {};

;
// js/start-dates.js
// ── START DATES ──────────────────────────────────────────────────────────────
// docs/features/start-dates.md. The game's tables (the data-*.js files) are the world of 272 BCE. Another date is a record
// in START_DATES (data-starts.js) holding only what differs: `apply` lays it over the tables, and lifts off the one before.
// 272 has nothing to lay, so its data is never touched.
//
// A campaign's date is G.start (a save without one began in 272). The tables belong to one date at a time: whoever puts a
// world on the board applies its date first (front-door.js restoreFresh, endturn.js loadGame, campaign-sandbox.js).
//
// A record's parts, each named for its table (LAYERS). In a part that is merged, a value replaces the table's, an object
// goes into it key by key, and null takes the key away; a part that is replaced is the whole table for that date. In a list,
// { 1: { … } } changes its second entry. { $swap: [[from, to], …] } changes words where they stand, in every text of the
// thing it is put on (an event's version, a council), before its other keys.
//
// II.startDates: now, year, label, has, list, apply, world, allows, onChange.
// Load order: right after namespace.js, before every file that keeps something worked out from the tables (they register
// with onChange).

(function () {
  'use strict';
  const FIRST = '272';

  const byId = rows => { const o = {}; (rows || []).forEach(r => { o[r.id] = r; }); return o; };
  // part of the record → its table; whole: replaced, else merged
  const LAYERS = [
    { part: 'towns', of: () => byId(NODES) },                       // { id: { owner, name, capital, troops, …, fort } }
    { part: 'provinces', of: () => PROVINCE_GROUPS },
    { part: 'peoples', of: () => FACTION_DATA },
    { part: 'doctrines', of: () => AI_DOCTRINES },                  // (null: a great power of 272 that is a minor here)
    { part: 'natives', of: () => TRIBE_OWNER_BY_REGION_ID },        // whom a town rises to
    { part: 'townPeoples', of: () => TOWN_PEOPLES },
    { part: 'foreign', of: () => START_FOREIGN, whole: true },
    { part: 'tiers', of: () => STARTING_TIER_OVERRIDES },
    { part: 'harbours', of: () => START_HARBOURS, whole: true },
    { part: 'buildings', of: () => START_BUILDINGS, whole: true },
    { part: 'ties', of: () => HISTORICAL_TIES, whole: true },
    { part: 'starts', of: () => CAMPAIGN_STARTS, whole: true },
    { part: 'wars', of: () => CAMPAIGN_START_WARS, whole: true },
    { part: 'knownWorld', of: () => KNOWN_WORLD },
    { part: 'units', of: () => FACTION_UNITS },
    { part: 'specials', of: () => SPECIAL_UNITS },
    { part: 'flavour', of: () => FACTION_FLAVOUR },
    { part: 'missions', of: () => MISSION_TREES },
    { part: 'pages', of: () => byId(FACTION_TABS) },                // the faction screen's text (intro.js)
    { part: 'lore', of: () => FACTION_LORE },
    { part: 'councils', of: () => RULING_CLASSES },
    { part: 'voices', of: () => COUNCIL_VOICES },
    { part: 'promises', of: () => POLITICS_PROMISE_GROUPS },
    { part: 'charges', of: () => byId(EVENT_HISTORY_CHARGES) },
    { part: 'crises', of: () => byId(EVENT_CRISES) },
    { part: 'events', of: () => byId(II.events.pool) },              // { id: { versions: { people } } or { base } }: a card's words here
  ];

  let _now = FIRST;
  const _undo = [], _heard = [() => buildTroopTrees(), () => Object.keys(AI_DOCTRINES).forEach(k => { AI_DOCTRINES[k].identity._fid = k; })];
  const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);

  // A table's contents put in or put back key by key: an object's order is part of the game (the AI's turns go by it).
  function fill(o, from) {
    if (Array.isArray(o)) { o.splice(0, o.length, ...from); return; }
    Object.keys(o).forEach(k => { delete o[k]; });
    Object.assign(o, from);
  }
  function keep(o) { const was = Array.isArray(o) ? o.slice() : Object.assign({}, o); _undo.push(() => fill(o, was)); }
  /** Words changed where they stand, in every text under `o`. A pair that finds nothing is a mistake in the record. */
  function swap(o, pairs) {
    const hit = pairs.map(() => false);
    (function walk(x) {
      Object.keys(x).forEach(k => {
        const was = x[k];
        if (was && typeof was === 'object') { walk(was); return; }
        if (typeof was !== 'string') return;
        const now = pairs.reduce((s, [a, b], i) => { if (s.indexOf(a) < 0) return s; hit[i] = true; return s.split(a).join(b); }, was);
        if (now !== was) { _undo.push(() => { x[k] = was; }); x[k] = now; }
      });
    })(o);
    pairs.forEach((p, i) => { if (!hit[i]) console.warn('start-dates: "' + p[0] + '" is not in the text it should change'); });
  }
  function merge(o, patch) {
    if (patch.$swap) swap(o, patch.$swap);
    patch = Object.assign({}, patch);
    delete patch.$swap;
    const deeper = k => plain(patch[k]) && (plain(o[k]) || Array.isArray(o[k]));
    if (!Object.keys(patch).every(deeper)) keep(o);     // (only where keys change: a doctrine's row works its numbers out live)
    Object.keys(patch).forEach(k => {
      const v = patch[k];
      if (v === null) delete o[k]; else if (deeper(k)) merge(o[k], v); else o[k] = v;
    });
  }
  function replace(o, v) { keep(o); fill(o, v); }

  const has = id => !!START_DATES[id];
  /** The dates a player may choose, earliest first (the demo has 272 alone). */
  const list = () => (II.edition.demo() ? [FIRST] : Object.keys(START_DATES).sort((a, b) => START_DATES[b].year - START_DATES[a].year));
  const record = () => START_DATES[_now];
  const year = () => record().year;

  /** The tables made those of date `id`. False when they are already. */
  function apply(id) {
    if (!has(id)) throw new Error('No start date ' + id);
    if (id === _now) return false;
    while (_undo.length) _undo.pop()();
    _now = id;
    const rec = record();
    LAYERS.forEach(l => { if (rec[l.part]) (l.whole ? replace : merge)(l.of(), rec[l.part]); });
    _heard.forEach(f => f());
    return true;
  }

  /** The world of date `id` before anyone is seated, from the one the page began with (272's G, kept by the caller): its
   *  date applied, its state to put in G. */
  function world(first, id) {
    apply(id);
    const g = structuredClone(first), rec = record();
    g.start = id;
    if (id !== FIRST) {
      g.regions = NODES.map(n => Object.assign({}, n));
      delete g.missions;                               // (counted from 272's buildings as the page opened: missions-engine.js capital_built)
      ['aiGold', 'aiRel'].forEach(k => { if (rec[k]) g[k] = Object.assign({}, rec[k]); });
    }
    return g;
  }

  /** Does a piece of content belong to the date being played? `dates`: the piece's own list. One without a list was made
   *  for 272, and comes to another date only when that date's record takes it over (`keep`: { events: [ids], stories: [ids] };
   *  or { but: [ids] }, all of them except these). */
  function allows(kind, id, dates) {
    if (dates) return dates.indexOf(_now) >= 0;
    if (_now === FIRST) return true;
    const keep = record().keep && record().keep[kind];
    return !!keep && (keep.but ? keep.but.indexOf(id) < 0 : keep.indexOf(id) >= 0);
  }

  II.startDates = Object.assign(II.startDates || {}, {
    FIRST, now: () => _now, record, year, label: () => yearLabel(year()), has, list, apply, world, allows,
    onChange: f => { _heard.push(f); },     // f(): forget what was worked out from the tables
  });
})();

;
// js/audio-synth.js
// ── Synthesised sound: the voices and the recipes (docs/features/audio-v2.md) ──
// Every recipe draws on a voice context { ctx, out, air }: the AudioContext, the node it plays into
// and the shared reverb's input. So one recipe plays live in the game (audio.js) or renders offline.
// II.audio.synth.
(function () {
  'use strict';

  function noise(ctx, sec) {
    const len = Math.max(1, Math.ceil(ctx.sampleRate * sec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // The rooms' noise (the reverb's and the hall's impulses), rolled once a launch for a rate and length and shared by
  // every context: each rendered sound rolled its own (~12–30 ms of script apiece, half of what a sound cost before
  // its rendering), and a fresh roll sounds no different. An AudioBuffer belongs to no context.
  const _rooms = {};
  function room(key, rate, len, fill) {
    if (_rooms[key]) return _rooms[key];
    const buf = new AudioBuffer({ numberOfChannels: 2, length: len, sampleRate: rate });
    for (let ch = 0; ch < 2; ch++) fill(buf.getChannelData(ch));
    return (_rooms[key] = buf);
  }

  // The reverb: ONE convolver per context, every sound sending into it. A ConvolverNode is the
  // heaviest node there is; one per sound — three per province click — overloaded the audio thread.
  function reverb(ctx, out) {
    const rate = ctx.sampleRate, len = Math.max(1, Math.ceil(rate * 1.5));
    const buf = room('reverb|' + rate, rate, len, d => {
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.5);
    });
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    const pre = ctx.createDelay();
    pre.delayTime.value = 0.022;
    const input = ctx.createGain();
    input.connect(pre);
    pre.connect(conv);
    conv.connect(out);
    return input;
  }

  function send(v, node, amount) {
    if (!v.air || amount <= 0) return;
    const s = v.ctx.createGain();
    s.gain.value = amount;
    node.connect(s);
    s.connect(v.air);
  }

  // ── Voices ────────────────────────────────────────────────────

  // A hit: filtered noise with a quick rise and an exponential fall.
  function impact(v, filterHz, filterType, t, dur, gain, peak) {
    const ctx = v.ctx;
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx, dur);
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = filterHz;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + peak);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(v.out);
    src.start(t);
  }

  // The drums the councils strike — f: the skin's pitch; modes: its partials [ratio, level]; ring: s it
  // sounds; slap: the hand or stick on it [Hz, Q, level]; drop: how far the pitch falls as it is struck;
  // level: a drum played softer.
  const DRUMS = {
    tympanum: { f: 150, modes: [[1, 1], [1.59, 0.5], [2.14, 0.35], [2.65, 0.2]],  ring: 0.32, slap: [1900, 0.9, 0.55], drop: 0.12 },
    tympanon: { f: 165, modes: [[1, 1], [1.59, 0.45], [2.14, 0.3], [2.92, 0.18]], ring: 0.30, slap: [2200, 0.9, 0.5],  drop: 0.10 },
    frame:    { f: 185, modes: [[1, 1], [1.59, 0.5], [2.30, 0.3]],                ring: 0.25, slap: [2600, 1.0, 0.65], drop: 0.08 },
    bigFrame: { f: 98,  modes: [[1, 1], [1.59, 0.6], [2.14, 0.4], [2.65, 0.25]],  ring: 0.50, slap: [1500, 0.8, 0.45], drop: 0.15 },
    skin:     { f: 110, modes: [[1, 1], [1.59, 0.55], [2.14, 0.35], [2.30, 0.3]], ring: 0.42, slap: [1300, 0.7, 0.5],  drop: 0.20 },
    kettle:   { f: 140, modes: [[1, 1], [1.5, 0.7], [1.98, 0.5], [2.44, 0.3]],    ring: 0.60, slap: [3200, 1.2, 0.7],  drop: 0.04, level: 0.6 },
  };

  // The people a sound belongs to: its own summons, else its culture's people's (AUDIO_KIN), else Rome's.
  function kin(fid) {
    if (!fid) try { fid = II.utils.playerKey(); } catch (e) { fid = 'rome'; }
    if (SUMMONS[fid]) return fid;
    const fd = typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid], k = fd && AUDIO_KIN[fd.culture];
    return (k && SUMMONS[k]) ? k : 'rome';
  }

  // A struck skin: the membrane's partials, falling onto their pitch, the higher dying first; the slap
  // of the hand or stick, where a phone's speaker hears the drum.
  function skin(v, out, t, d, gain) {
    const ctx = v.ctx;
    gain *= d.level || 1;
    d.modes.forEach(([r, a], i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(d.f * r * (1 + d.drop), t);
      o.frequency.exponentialRampToValueAtTime(d.f * r, t + 0.05);
      const ring = d.ring / (1 + i * 0.7);
      g.gain.setValueAtTime(gain * a * 0.6, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + ring);
      o.connect(g);
      g.connect(out);
      if (!i) send(v, g, 0.3);
      o.start(t);
      o.stop(t + ring + 0.05);
    });
    const n = ctx.createBufferSource();
    n.buffer = noise(ctx, 0.08);
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = d.slap[0];
    nf.Q.value = d.slap[1];
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(gain * d.slap[2], t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    n.connect(nf);
    nf.connect(ng);
    ng.connect(out);
    send(v, ng, 0.25);
    n.start(t);
  }

  // ── The fuller voices: the pop-ups' jingles, war and peace (audio-v2.md §10.9) ──
  // Played from a buffer rendered once (render, below), so their cost is paid once, not as they play.

  // A hall: longer and darker than the reverb. A few early reflections, then a tail whose highs die
  // first. One per rendering, made when a recipe first asks for it; its noise rolled once a launch (room).
  function hall(v, sec) {
    if (v.hall) return v.hall;
    const ctx = v.ctx, rate = ctx.sampleRate, len = Math.ceil(rate * sec);
    const buf = room('hall|' + rate + '|' + sec, rate, len, d => {
      let lp = 0, a = 0, k = 0;
      for (let i = 0; i < len; i++) {
        if (!(i & 63)) {   // the cut-off, 7 kHz falling to 900 Hz, and the level, set a block at a time
          const x = i / len;
          a = 1 - Math.exp(-2 * Math.PI * 7000 * Math.pow(0.13, x) / rate);
          k = Math.pow(a / (2 - a), -0.25) * Math.exp(-6.9 * x);
        }
        lp += a * (Math.random() * 2 - 1 - lp);
        d[i] = lp * k * Math.min(1, i / (rate * 0.03));
      }
      for (let k = 0; k < 9; k++) {
        d[Math.floor(rate * (0.007 + Math.random() * 0.075))] += (Math.random() < 0.5 ? -6 : 6) * Math.sqrt(rate / 48000) * (1 - k / 12);
      }
    });
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    const pre = ctx.createDelay();
    pre.delayTime.value = 0.028;
    v.hall = ctx.createGain();
    v.hall.connect(pre);
    pre.connect(conv);
    conv.connect(v.out);
    return v.hall;
  }

  function wet(v, node, room, amount) {
    const s = v.ctx.createGain();
    s.gain.value = amount;
    node.connect(s);
    s.connect(room);
  }

  // A string (Karplus-Strong), its length fractional so it is true in pitch however high, plucked as a
  // finger does: rounded, a little noise. ring: s to fall 60 dB; bright 0–1; pos: where along it is
  // plucked (an eighth: a harp; nearer the bridge, a lute's nasal edge).
  function string(d, rate, f, ring, bright, pos) {
    const N = rate / f, s = 0.5 + 0.4 * bright, D = N - (1 - s), g = Math.pow(10, -3 / (ring * f));
    const P = Math.ceil(N), e = new Float32Array(P), a = 0.2 + 0.6 * bright;
    let lp = 0, mean = 0;
    for (let i = 0; i < P; i++) {
      lp += a * (Math.random() * 2 - 1 - lp);
      e[i] = 0.8 * (1 - 2 * Math.abs(2 * i / P - 1)) + lp;
    }
    const k = Math.max(1, Math.round(P * (pos || 0.125)));
    for (let i = P - 1; i >= k; i--) e[i] -= e[i - k];
    for (let i = 0; i < P; i++) mean += e[i] / P;
    for (let n = 0; n < d.length; n++) {
      const x = n - D;
      let y = n < P ? e[n] - mean : 0;
      if (x >= 1) {
        const i0 = Math.floor(x), fr = x - i0;
        y += g * (s * (d[i0] + fr * (d[i0 + 1] - d[i0])) + (1 - s) * (d[i0 - 1] + fr * (d[i0] - d[i0 - 1])));
      }
      d[n] = y;
    }
  }

  // A harp note: two strings a hair apart, one each side, so it has width and moves; the soundboard's
  // warmth under it, the pluck's edge taken off above. o: { ring, bright, pos, pan, room, wet, out }.
  function harp(v, f, t, gain, o) {
    const ctx = v.ctx, rate = ctx.sampleRate, ring = o.ring || 3;
    const buf = ctx.createBuffer(2, Math.ceil(rate * Math.min(7, ring * 1.05)), rate);
    let peak = 0;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      string(d, rate, f * (ch ? 1.0003 : 0.9997), ring, o.bright == null ? 0.5 : o.bright, o.pos);
      for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 210;
    body.Q.value = 1.1;
    body.gain.value = 4;
    const top = ctx.createBiquadFilter();
    top.type = 'highshelf';
    top.frequency.value = 4200;
    top.gain.value = -6;
    const pan = ctx.createStereoPanner();
    pan.pan.value = o.pan || 0;
    const g = ctx.createGain();
    g.gain.value = gain / (peak || 1);
    src.connect(body);
    body.connect(top);
    top.connect(pan);
    pan.connect(g);
    g.connect(o.out || v.out);
    if (o.room) wet(v, g, o.room, o.wet == null ? 0.45 : o.wet);
    src.start(t);
  }

  // A swell under the strings: each note two saws a few cents apart, spread across the field, through
  // a low-pass that opens as it rises. dur ≥ attack + release. o: { attack, release, cut, room, wet }.
  function pad(v, notes, t, dur, gain, o) {
    const ctx = v.ctx, atk = o.attack || 0.6, rel = o.release || 1.4, cut = o.cut || 1100, end = t + dur;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(cut * 0.35, t);
    lp.frequency.linearRampToValueAtTime(cut, t + atk);
    lp.frequency.setTargetAtTime(cut * 0.5, end - rel, rel / 3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + atk);
    g.gain.setValueAtTime(gain, end - rel);
    g.gain.linearRampToValueAtTime(0.0001, end);
    lp.connect(g);
    g.connect(v.out);
    if (o.room) wet(v, g, o.room, o.wet == null ? 0.7 : o.wet);
    notes.forEach((f, i) => [-1, 1].forEach((side) => {
      const osc = ctx.createOscillator(), og = ctx.createGain(), pan = ctx.createStereoPanner();
      osc.type = 'sawtooth';
      osc.frequency.value = f * (1 + side * 0.003);
      og.gain.value = 0.5 / notes.length;
      pan.pan.value = side * (0.25 + 0.5 * i / Math.max(1, notes.length - 1));
      osc.connect(og);
      og.connect(pan);
      pan.connect(lp);
      osc.start(t);
      osc.stop(end + 0.05);
    }));
  }

  // A soft clip: louder in, brighter out, as brass is.
  const CLIP = (() => {
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = Math.tanh(3 * (i / (n - 1) * 2 - 1)) / Math.tanh(3);
    return c;
  })();

  // A horn: the lips' buzz scooping onto the note, through a filter that opens as it swells into the
  // soft clip, so the swell is heard as brightness; the bell's formant, the chest of it underneath.
  // o: { swell (where the note peaks, 0–1), bright, fall, bell: [Hz, Q], growl (the carnyx's rattling
  // tongue, 0–1), scoop: [from × the note, s], breath (the air under it, 0–1; default 1), vib (a slow
  // waver late in a long note; default on), sub, attack (s: a swell from silence, where it is given) }.
  function horn(v, out, f, t, dur, gain, o) {
    const ctx = v.ctx, end = t + dur, atk = o.attack || Math.min(0.08, dur * 0.3);
    const top = Math.max(t + atk + 0.005, t + dur * (o.swell || 0.55)), rel = Math.max(top + 0.005, end - 0.1);
    const scoop = o.scoop || [0.94, 0.09];
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f * scoop[0], t);
    osc.frequency.exponentialRampToValueAtTime(f, t + Math.min(scoop[1], dur * 0.5));
    if (o.fall) {
      osc.frequency.setValueAtTime(f, Math.max(top, end - 0.4));
      osc.frequency.exponentialRampToValueAtTime(f * (1 - o.fall), end + 0.15);
    }
    const vib = ctx.createOscillator(), vg = ctx.createGain();
    vib.frequency.value = 4.4 + Math.random() * 0.5;
    vg.gain.setValueAtTime(0, t);
    if (o.vib !== false && dur > 0.8) {
      vg.gain.setValueAtTime(0, t + dur * 0.5);
      vg.gain.linearRampToValueAtTime(f * 0.004, end);
    }
    vib.connect(vg);
    vg.connect(osc.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.3;
    lp.frequency.setValueAtTime(f * 1.6, t);
    lp.frequency.linearRampToValueAtTime(f * (o.bright || 8), top);
    lp.frequency.linearRampToValueAtTime(f * 2.5, end + 0.15);
    const drive = ctx.createGain();
    drive.gain.setValueAtTime(0.0001, t);
    drive.gain.linearRampToValueAtTime(0.35, t + atk);
    drive.gain.linearRampToValueAtTime(0.95, top);
    drive.gain.linearRampToValueAtTime(0.6, rel);
    drive.gain.linearRampToValueAtTime(0.0001, end + 0.15);
    const clip = ctx.createWaveShaper();
    clip.curve = CLIP;
    clip.oversample = '2x';
    const tame = ctx.createBiquadFilter();
    tame.type = 'lowpass';
    tame.frequency.value = Math.min(9000, f * 30);
    tame.Q.value = 0.5;
    const bell = ctx.createBiquadFilter();
    bell.type = 'peaking';
    bell.frequency.value = o.bell ? o.bell[0] : 480;
    bell.Q.value = o.bell ? o.bell[1] : 1.0;
    bell.gain.value = 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(o.attack ? 0.0001 : gain * 0.6, t);
    g.gain.linearRampToValueAtTime(gain, top);
    g.gain.linearRampToValueAtTime(gain * 0.75, end);
    osc.connect(lp);
    lp.connect(drive);
    drive.connect(clip);
    clip.connect(tame);
    tame.connect(bell);
    let tail = bell;
    if (o.growl) {
      const am = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      am.gain.value = 1 - o.growl * 0.5;
      lfo.frequency.value = 27 + Math.random() * 6;
      lg.gain.value = o.growl * 0.5;
      lfo.connect(lg);
      lg.connect(am.gain);
      bell.connect(am);
      tail = am;
      lfo.start(t);
      lfo.stop(end + 0.4);
    }
    tail.connect(g);
    g.connect(out);
    const air = o.breath == null ? 1 : o.breath;
    if (air) {
      const n = ctx.createBufferSource();
      n.buffer = noise(ctx, dur + 0.3);
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 1400;
      nf.Q.value = 0.9;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0, t);
      ng.gain.linearRampToValueAtTime(gain * 0.12 * air, t + Math.min(0.03, atk));
      ng.gain.linearRampToValueAtTime(gain * 0.05 * air, top);
      ng.gain.linearRampToValueAtTime(0, end + 0.1);
      n.connect(nf);
      nf.connect(ng);
      ng.connect(out);
      n.start(t);
    }
    const sub = ctx.createOscillator(), sg = ctx.createGain();
    sub.frequency.value = f;
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(gain * (o.sub == null ? 0.35 : o.sub), top);
    sg.gain.linearRampToValueAtTime(0.0001, end + 0.15);
    sub.connect(sg);
    sg.connect(out);
    [osc, vib, sub].forEach((x) => { x.start(t); x.stop(end + 0.4); });
  }

  // The bad news's knell: a kettle drum, low.
  const TIMPANI = { f: 73.42, modes: [[1, 1], [1.5, 0.55], [1.98, 0.4], [2.44, 0.22], [2.94, 0.12]], ring: 1.8, slap: [700, 0.8, 0.35], drop: 0.04 };

  // The pop-ups' three notes (the old event's, D–G–D): news as they were; good a fifth up over a major
  // swell, a high note to lift it; bad a fourth down, slower and darker, over a minor swell, a low drum.
  const JINGLES = {
    news: { notes: [146.83, 196.00, 293.66], gains: [0.20, 0.17, 0.16], step: 0.16, ring: 2.6, bright: 0.5,
            pad: [146.83, 220.00], padGain: 0.05, cut: 1100 },
    good: { notes: [220.00, 293.66, 440.00, 739.99], gains: [0.20, 0.17, 0.16, 0.07], step: 0.15, ring: 2.6, bright: 0.62,
            pad: [146.83, 185.00, 220.00], padGain: 0.05, cut: 1500 },
    bad:  { notes: [110.00, 146.83, 220.00], gains: [0.21, 0.18, 0.16], step: 0.19, ring: 3.0, bright: 0.38,
            pad: [73.42, 110.00, 174.61], padGain: 0.06, cut: 850, drum: 0.22 },
  };

  // A place to sound in: a bus into the output, and as much of a hall of sec seconds as wet.
  function space(v, sec, amount) {
    const bus = v.ctx.createGain();
    bus.connect(v.out);
    wet(v, bus, hall(v, sec), amount);
    return bus;
  }

  // Out in the open: the far hills answer, fainter and duller (taps: [delay s, level], twice by default).
  function hills(v, node, taps) {
    (taps || [[0.34, 0.22], [0.68, 0.08]]).forEach(([at, lvl]) => {
      const dl = v.ctx.createDelay(1), lp = v.ctx.createBiquadFilter(), g = v.ctx.createGain();
      dl.delayTime.value = at;
      lp.type = 'lowpass';
      lp.frequency.value = 1200;
      g.gain.value = lvl;
      node.connect(dl);
      dl.connect(lp);
      lp.connect(g);
      g.connect(v.out);
    });
  }

  // Bronze struck: its partials [ratio, level, decay s] ring and die, each (pairs) with a twin a hair
  // apart that it beats against, as cast metal does; click: the strike's tick (0 for a padded mallet).
  function bronze(v, out, f, t, gain, partials, click, pairs) {
    const ctx = v.ctx;
    partials.forEach(([r, a, d], i) => (pairs === false ? [[1, 1]] : [[1, 1], [1 + 0.0012 * (i + 1), 0.6]]).forEach(([dr, da]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * r * dr;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain * a * da, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + d + 0.02);
    }));
    if (!click) return;
    const n = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), ng = ctx.createGain();
    n.buffer = noise(ctx, 0.015);
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    ng.gain.setValueAtTime(gain * click, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(out);
    n.start(t);
  }

  // A sistrum shaken once: its loose rods clinking on the frame, n clinks over span s, a swish under.
  function sistrum(v, out, t, n, span) {
    const ctx = v.ctx;
    for (let i = 0; i < n; i++) {
      bronze(v, out, 2600 + Math.random() * 1800, t + span * Math.pow(i / n, 0.8) + Math.random() * 0.012,
        0.035 * (0.6 + Math.random() * 0.4), [[1, 1, 0.16], [2.71, 0.4, 0.08]], 0.5, false);
    }
    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(ctx, span + 0.1);
    bp.type = 'bandpass';
    bp.frequency.value = 6000;
    bp.Q.value = 1.5;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.02, t + 0.01);
    g.gain.linearRampToValueAtTime(0, t + span + 0.08);
    s.connect(bp);
    bp.connect(g);
    g.connect(out);
    s.start(t);
  }

  // A dry knock — wood or stone struck: a short band of noise at hz, and a low thump under it.
  function knock(v, out, t, gain, hz) {
    const ctx = v.ctx, n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
    n.buffer = noise(ctx, 0.06);
    bp.type = 'bandpass';
    bp.frequency.value = hz;
    bp.Q.value = 1.2;
    ng.gain.setValueAtTime(gain, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    n.start(t);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(130, t + 0.06);
    g.gain.setValueAtTime(gain * 0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + 0.1);
  }

  // A tap of wood on wood — a game piece set on a board, a peg on the wheel: two short modes of the
  // wood at hz and the touch's tick above them.
  function tap(v, out, t, gain, hz) {
    const ctx = v.ctx;
    [[1, 1, 0.025], [2.1, 0.45, 0.012]].forEach(([r, a, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz * r;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain * a, t + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d * 4);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + d * 4 + 0.01);
    });
    const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
    n.buffer = noise(ctx, 0.012);
    bp.type = 'bandpass';
    bp.frequency.value = hz * 2.4;
    bp.Q.value = 1.5;
    ng.gain.setValueAtTime(gain * 0.6, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.008);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    n.start(t);
  }

  // A slow wandering curve for an AudioParam, sec long: a new aim between lo and hi every `every` s,
  // eased into (100 points a second).
  function wander(sec, every, lo, hi) {
    const n = Math.ceil(sec * 100), c = new Float32Array(n), knots = [];
    for (let k = 0; k <= Math.ceil(sec / every) + 1; k++) knots.push(lo + Math.random() * (hi - lo));
    for (let i = 0; i < n; i++) {
      const x = i / 100 / every, k = Math.floor(x), s = (1 - Math.cos((x - k) * Math.PI)) / 2;
      c[i] = knots[k] + (knots[k + 1] - knots[k]) * s;
    }
    return c;
  }

  // The council sitting (politics-ui-appoint.js): each people's own summons, one instrument and its
  // own shape each (user, 2026-11-14: cleaner, each its own, not one tune varied), in D like the rest.
  const SUMMONS = {
    // The Senate: two cornua in unison, up a fourth, in a stone hall.
    rome(v, t) {
      const bus = space(v, 2.4, 0.45);
      [0.9991, 1.0009].forEach((det, i) => {
        const o = { bright: 7, bell: [750, 1.1], breath: 0.4, vib: false };
        horn(v, bus, 220.00 * det, t + i * 0.02, 0.42, 0.14, Object.assign({ swell: 0.4 }, o));
        horn(v, bus, 293.66 * det, t + 0.44 + i * 0.02, 1.15, 0.14, Object.assign({ swell: 0.3, fall: 0.012 }, o));
      });
    },
    // The Elders: a frame drum's stroke, then finger cymbals struck and left to ring.
    carthage(v, t) {
      const bus = space(v, 1.6, 0.3);
      skin(v, bus, t, DRUMS.bigFrame, 0.25);
      [[0.02, 1760.0, 0.9], [0.24, 1975.5, 0.7], [0.36, 1760.0, 0.6], [0.6, 1975.5, 1]].forEach(([at, f, lvl]) =>
        bronze(v, bus, f, t + at, 0.05 * lvl, [[1, 1, 1.4], [2.32, 0.5, 0.8], [4.25, 0.25, 0.4]], 0.4));
    },
    // The chiefs, out in the open, the hills answering: the bard's lyre on its open strings alone — the
    // two low drone strings, then one slow strum down, all left to ring (user, 2026-11-14: the carnyx
    // out; the drone, no tune over it, and simple).
    gaul(v, t) {
      const bus = space(v, 1.4, 0.15);
      hills(v, bus);
      const L = (f, at, g, ring, pan) => harp(v, f, t + at, g, { ring, bright: 0.5, pos: 1 / 7, pan, out: bus });
      L(73.42, 0, 0.13, 3.4, -0.15);
      L(110.00, 0.015, 0.1, 3.0, 0.15);
      [146.83, 220.00, 293.66].forEach((f, i) => L(f, 0.35 + i * 0.05, 0.14, 2.4, -0.3 + i * 0.3));
    },
    // The King's Friends: the sistrum shaken — twice short, once long — and the harp's falling half step.
    egypt(v, t) {
      const bus = space(v, 2.6, 0.5), room = hall(v);
      [[0, 9, 0.06], [0.2, 9, 0.06], [0.42, 22, 0.32]].forEach(([at, n, span]) => sistrum(v, bus, t + at, n, span));
      harp(v, 311.13, t + 0.85, 0.12, { ring: 1.2, bright: 0.5, room, wet: 0.5 });
      harp(v, 293.66, t + 1.1, 0.14, { ring: 2.4, bright: 0.5, room, wet: 0.5 });
    },
    // The Army Assembly, out in the open: the salpinx sounds the call — short, short, long.
    macedon(v, t) {
      const bus = space(v, 1.2, 0.12), o = { bright: 12, bell: [1500, 1.6], breath: 0.3, vib: false };
      hills(v, bus);
      horn(v, bus, 293.66, t, 0.16, 0.13, Object.assign({ swell: 0.5 }, o));
      horn(v, bus, 293.66, t + 0.2, 0.16, 0.13, Object.assign({ swell: 0.5 }, o));
      horn(v, bus, 440.00, t + 0.4, 0.95, 0.14, Object.assign({ swell: 0.3, fall: 0.01 }, o));
    },
    // The Megistanes: the small kettle drums in a pair, low and high — dum, ta-ta, DUM.
    parthia(v, t) {
      const bus = space(v, 1.8, 0.3);
      const lo = Object.assign({}, DRUMS.kettle, { f: 146.83, level: 1 }), hi = Object.assign({}, DRUMS.kettle, { f: 220, level: 1, ring: 0.4 });
      [[0, lo, 0.45], [0.18, hi, 0.28], [0.3, hi, 0.24], [0.48, lo, 0.55]].forEach(([at, d, g]) => skin(v, bus, t + at, d, g));
    },
    // The Royal Council: the barbat in the Lydian — three notes up, the last one trembled.
    pontic(v, t) {
      const room = hall(v, 1.6);
      const L = (f, at, g) => harp(v, f, t + at, g, { ring: 1.3, bright: 0.75, pos: 1 / 10, room, wet: 0.3 });
      L(293.66, 0, 0.16);
      L(369.99, 0.15, 0.15);
      L(415.30, 0.3, 0.15);
      for (let i = 0; i < 7; i++) L(440.00, 0.45 + i * 0.055, 0.13 * (1 - i * 0.06));
    },
  };

  // ── Recipes ───────────────────────────────────────────────────

  const RECIPES = {
    // A pop-up's jingle. a: { mood: 'good' | 'news' | 'bad' }, and anything of JINGLES' to try instead.
    jingle(v, t, a) {
      const m = Object.assign({}, JINGLES[a.mood] || JINGLES.news, a), room = hall(v, 2.6);
      m.notes.forEach((f, i) => harp(v, f, t + i * m.step + (Math.random() - 0.5) * 0.012, m.gains[i] * (0.94 + Math.random() * 0.12),
        { room, wet: 0.42, ring: m.ring, bright: m.bright, pan: (i - 1) * 0.3 }));
      pad(v, m.pad, t + 0.05, 2.2, m.padGain, { attack: 0.35, release: 1.2, cut: m.cut, room });
      if (m.drum) skin(v, v.out, t, TIMPANI, m.drum);
    },
    // War declared: one low horn far off, for the dread of it — war has come to you (user, 2026-11-14):
    // across a valley, rising out of silence, muffled by the distance; the hills answer once.
    war(v, t) {
      const ctx = v.ctx, bus = space(v, 1.8, 0.4), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1000;
      lp.connect(bus);
      hills(v, bus, [[0.3, 0.18]]);
      [0.9993, 1.0007].forEach((det, i) => horn(v, lp, 73.42 * det, t + i * 0.04, 1.3, 0.22,
        { attack: 0.35, swell: 0.6, bright: 9, bell: [520, 1.0], breath: 0, vib: false, fall: 0.02, scoop: [0.98, 0.175] }));
    },
    // Peace: the harp — a rolled chord held on its fourth, which settles onto the third, a high note
    // over it, the strings' swell under.
    peace(v, t) {
      const room = hall(v, 3.2);
      const H = (f, at, gain, o) => harp(v, f, t + at + (Math.random() - 0.5) * 0.01, gain, Object.assign({ room, wet: 0.5, ring: 3.6 }, o));
      H(73.42, 0, 0.12, { bright: 0.3, ring: 4.5 });
      [146.83, 220.00, 293.66].forEach((f, i) => H(f, 0.02 + i * 0.075, 0.17 - i * 0.01, { bright: 0.45, pan: -0.45 + i * 0.3 }));
      H(392.00, 0.245, 0.15, { bright: 0.5, pan: 0.45, ring: 1.0 });
      H(369.99, 0.78, 0.17, { bright: 0.55, pan: 0.3 });
      H(587.33, 1.18, 0.11, { bright: 0.6, pan: 0.15 });
      pad(v, [146.83, 220.00, 369.99], t + 0.6, 3.4, 0.05, { attack: 1.0, release: 1.8, cut: 1400, room });
    },
    // The turn ended: a bronze bowl struck with a padded mallet, its tones beating as they ring down —
    // time passing (user, 2026-11-14).
    endTurn(v, t) {
      const bus = space(v, 1.8, 0.3);
      bronze(v, bus, 220.00, t, 0.12, [[1, 1, 2.6], [2.76, 0.65, 1.6], [5.40, 0.32, 0.9], [8.93, 0.12, 0.45]], 0.08);
      impact(v, 300, 'lowpass', t, 0.12, 0.08, 0.004);
    },
    // ── Effects made in code (audio-v2.md §10.10) ──
    // Building (the build and road cues): a mason's hammer on the chisel, three strokes into stone —
    // the steel's short ring and the stone's dry knock (user, 2026-11-14: good, without the chips).
    mason(v, t) {
      const bus = space(v, 1.2, 0.15);
      [[0, 1], [0.3, 0.8], [0.44, 0.95]].forEach(([at, g]) => {
        bronze(v, bus, 2950 + Math.random() * 200, t + at, 0.06 * g, [[1, 1, 0.16], [2.71, 0.5, 0.09], [5.2, 0.25, 0.05]], 1.0, false);
        knock(v, bus, t + at, 0.22 * g, 1500);
      });
    },
    // Wind, a loop (a blizzard, a sandstorm): on each side low rushing air, a band that climbs as each
    // gust comes, and a faint grit in the strongest. a.sec: the loop's length.
    wind(v, t, a) {
      const ctx = v.ctx, sec = a.sec || 14;
      [-0.6, 0.6].forEach((side) => {
        const gust = wander(sec, 1.8, 0.25, 1), p = ctx.createStereoPanner(), n = ctx.createBufferSource();
        p.pan.value = side;
        p.connect(v.out);
        n.buffer = noise(ctx, sec + 0.1);
        [['lowpass', null, 0.5, (g) => 700, 1], ['bandpass', 1.6, 0.6, (g) => 250 + 700 * g, 2], ['highpass', null, 0.05, (g) => 4000, 3]]
          .forEach(([type, q, lvl, hz, pow]) => {
            const f = ctx.createBiquadFilter(), g = ctx.createGain();
            f.type = type;
            if (q) f.Q.value = q;
            f.frequency.setValueCurveAtTime(gust.map(hz), t, sec);
            g.gain.setValueCurveAtTime(gust.map((x) => lvl * Math.pow(x, pow)), t, sec);
            n.connect(f);
            f.connect(g);
            g.connect(p);
          });
        n.start(t);
      });
    },
    // The council sits (politics-ui-appoint.js): its people's summons (SUMMONS). a.fid: whose.
    council(v, t, a) {
      (SUMMONS[kin(a.fid)] || SUMMONS.rome)(v, t);
    },
    // ── The first synthesised sounds, made over (the fuller pass, audio-v2.md §10.11; approved
    // 2026-11-14), each at its old one's loudness ──
    // A button: a game piece set down on a wooden board.
    click(v, t) {
      tap(v, space(v, 0.6, 0.06), t, 0.3, 850);
    },
    // An army or a town picked on the map: two strings of the harp, a fifth apart, touched almost together.
    mapSelect(v, t) {
      const bus = space(v, 0.8, 0.15);
      harp(v, 293.66, t, 0.14, { ring: 0.9, bright: 0.5, pan: -0.15, out: bus });
      harp(v, 440.00, t + 0.025, 0.11, { ring: 0.8, bright: 0.5, pan: 0.15, out: bus });
    },
    // Into the campaign from the front door: a run up the harp, as a curtain rises.
    transition(v, t) {
      const room = hall(v, 2.0);
      [146.83, 220.00, 293.66, 369.99, 440.00].forEach((f, i) => harp(v, f, t + i * 0.06, 0.15 - i * 0.012,
        { ring: 2.4, bright: 0.45 + i * 0.04, pan: -0.4 + i * 0.2, room, wet: 0.4 }));
    },
    // An attack ordered: two strokes on a war drum, the second the harder — da-DUM.
    attack(v, t) {
      const bus = space(v, 1.2, 0.2), d = { f: 98, modes: [[1, 1], [1.59, 0.6], [2.14, 0.5], [2.65, 0.4], [3.2, 0.3], [3.9, 0.2]], ring: 0.6, slap: [1000, 0.8, 1.6], drop: 0.15 };
      skin(v, bus, t, d, 0.25);
      skin(v, bus, t + 0.16, d, 0.5);
    },
    // A battle won, the campaign won: the harp's run up into D major, and two horns arriving under it.
    victory(v, t) {
      const ctx = v.ctx, room = hall(v, 2.6), bus = ctx.createGain();
      bus.connect(v.out);
      wet(v, bus, room, 0.35);
      [146.83, 185.00, 220.00, 293.66, 369.99, 440.00, 587.33].forEach((f, i) => harp(v, f, t + i * 0.07, 0.15 - i * 0.008,
        { ring: 2.6, bright: 0.45 + i * 0.04, pan: -0.45 + i * 0.15, room, wet: 0.4 }));
      [[220.00, -0.2], [293.66, 0.2]].forEach(([f, side]) => {
        const p = ctx.createStereoPanner();
        p.pan.value = side;
        p.connect(bus);
        horn(v, p, f, t + 0.45, 1.6, 0.1, { attack: 0.25, swell: 0.45, bright: 7, bell: [750, 1.1], breath: 0, vib: false, fall: 0.01 });
      });
    },
    // A battle lost, a town lost, the campaign lost: the harp falling down D minor, slowing, and a low
    // horn far off under its last notes.
    defeat(v, t) {
      const ctx = v.ctx, room = hall(v, 2.6), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      lp.connect(v.out);
      wet(v, lp, room, 0.4);
      let at = 0;
      [440.00, 349.23, 293.66, 220.00, 174.61, 146.83].forEach((f, i) => {
        harp(v, f, t + at, 0.15 - i * 0.008, { ring: 2.8, bright: 0.45 - i * 0.03, pan: 0.4 - i * 0.16, room, wet: 0.45 });
        at += 0.1 + i * 0.025;
      });
      horn(v, lp, 73.42, t + 0.6, 1.6, 0.16, { attack: 0.5, swell: 0.5, bright: 8, bell: [520, 1.0], breath: 0, vib: false, fall: 0.02 });
    },
    // A spy's work done, the court bought: two muted strings of the harp, the half step down — a whisper.
    spy(v, t) {
      const bus = space(v, 0.6, 0.1);
      harp(v, 349.23, t, 0.14, { ring: 0.35, bright: 0.35, pos: 1 / 6, pan: -0.1, out: bus });
      harp(v, 329.63, t + 0.14, 0.15, { ring: 0.45, bright: 0.35, pos: 1 / 6, pan: 0.1, out: bus });
    },
    // The omen wheel: a peg ticking past the pointer; the wheel coming to rest, a wooden knock and the
    // harp's note of the augury.
    wheelTick(v, t) {
      tap(v, v.out, t, 0.2, 1300);
    },
    wheelLand(v, t) {
      const bus = space(v, 1.2, 0.2);
      knock(v, bus, t, 0.3, 700);
      tap(v, bus, t, 0.2, 500);
      harp(v, 293.66, t + 0.02, 0.1, { ring: 1.8, bright: 0.5, out: bus });
    },
  };

  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

  // Loudness, near enough LUFS: K-weighted (the lowest bass cut, a shelf up above 1.5 kHz), the mean
  // power of 400 ms blocks with the quiet ones gated out.
  function loudness(buf) {
    const off = new OAC(2, buf.length, buf.sampleRate), src = off.createBufferSource();
    const hp = off.createBiquadFilter(), sh = off.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 38;
    hp.Q.value = 0.5;
    sh.type = 'highshelf';
    sh.frequency.value = 1500;
    sh.gain.value = 4;
    src.buffer = buf;
    src.connect(hp);
    hp.connect(sh);
    sh.connect(off.destination);
    src.start();
    return off.startRendering().then((k) => {
      const blk = Math.floor(k.sampleRate * 0.4), hop = Math.floor(k.sampleRate * 0.1), L = k.getChannelData(0), R = k.getChannelData(1), z = [];
      for (let i = 0; i + blk <= k.length; i += hop) {
        let s = 0;
        for (let j = i; j < i + blk; j++) s += L[j] * L[j] + R[j] * R[j];
        z.push(s / blk);
      }
      const mean = (xs) => xs.reduce((p, x) => p + x, 0) / Math.max(1, xs.length);
      const heard = z.filter((x) => x > 1e-7);
      return -0.691 + 10 * Math.log10(mean(heard.filter((x) => x > mean(heard) / 10)) || 1e-12);
    });
  }

  function scale(buf, k) {
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] *= k;
    }
  }

  // A limiter: where a peak would pass the ceiling, the gain eases down a few ms ahead of it and comes
  // back up over ~80 ms, so a drum can be as loud as a horn without its strokes clipping.
  function limit(buf, ceil) {
    const n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(1), rate = buf.sampleRate;
    const att = Math.exp(-1 / (rate * 0.002)), rel = Math.exp(-1 / (rate * 0.08)), g = new Float32Array(n);
    for (let i = n - 1, h = 1; i >= 0; i--) {
      const m = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      h = Math.min(m > ceil ? ceil / m : 1, 1 - (1 - h) * att);
      g[i] = h;
    }
    for (let i = 0, c = 1; i < n; i++) {
      c = Math.min(g[i], 1 - (1 - c) * rel);
      L[i] *= c;
      R[i] *= c;
    }
  }

  // A loop's seam: the last x samples laid over the first n's start, the one fading out as the other
  // fades in, so the n samples run round without a join.
  function seam(ctx, raw, n, x) {
    const buf = ctx.createBuffer(2, n, raw.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const a = raw.getChannelData(ch), d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = a[i];
      for (let i = 0; i < x; i++) d[i] = a[i] * Math.sin(i / x * Math.PI / 2) + a[n + i] * Math.cos(i / x * Math.PI / 2);
    }
    return buf;
  }

  // A recipe rendered once into a buffer (an OfflineAudioContext): however rich, it costs nothing as it
  // plays. sec: its length, the hall's tail with it. o: { loud } brings it to that loudness (≈ LUFS) —
  // twice, as the limiter takes a little off — so every take and every people's version sounds as loud;
  // else { peak } to that dBFS. Never over −1 dBFS. o.loop: a loop, its seam that many seconds (the
  // recipe is told the whole length it plays for, a.sec).
  function render(name, args, sec, rate, o) {
    o = o || {};
    const x = o.loop ? Math.ceil(rate * o.loop) : 0, n = Math.ceil(rate * sec);
    const off = new OAC(2, n + x, rate), out = off.createGain();
    out.connect(off.destination);
    RECIPES[name]({ ctx: off, out, air: reverb(off, out) }, 0.01, Object.assign({}, args, x ? { sec: sec + o.loop } : null));
    // (a sound shorter than loudness's 400 ms block has none: brought to −6 dBFS instead)
    const level = (buf) => loudness(buf).then((l) => {
      let max = 0;
      buf.getChannelData(0).forEach((v) => { max = Math.max(max, Math.abs(v)); });
      scale(buf, isFinite(l) ? Math.pow(10, (o.loud - l) / 20) : max ? 0.5 / max : 1);
      limit(buf, 0.89);
      return buf;
    });
    return off.startRendering().then((raw) => {
      const buf = x ? seam(off, raw, n, x) : raw;
      if (o.loud != null) return level(buf).then(level);
      let max = 0;
      for (let ch = 0; ch < 2; ch++) buf.getChannelData(ch).forEach((v) => { max = Math.max(max, Math.abs(v)); });
      if (max) scale(buf, Math.min(Math.pow(10, (o.peak == null ? -6 : o.peak) / 20), 0.89) / max);
      return buf;
    }).then((buf) => {
      if (x) return buf;
      const fade = Math.ceil(Math.min(rate * 0.3, n / 4));   // (a short sound's own fade, not the room's)
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = n - fade; i < n; i++) d[i] *= (n - i) / fade;
      }
      return buf;
    });
  }

  window.II = window.II || {};
  II.audio = Object.assign(II.audio || {}, {
    synth: { recipes: RECIPES, reverb, render },
  });
})();

;
// js/audio.js
// ── Audio — the engine (docs/features/audio-v2.md) ────────────────────────────
// Levels master × music / ambience / sfx. One-shot cues from the catalog (data-audio.js): recipes
// (audio-synth.js) or short files decoded once, through the Web Audio graph. Long files — the music,
// the beds, the battle's cheer — stream through <audio> elements and are never decoded whole: a
// decoded track is ~100 MB, and decoding every track on the first tap held ~590 MB. Music by mood;
// settings; the button policy; silence while the app is in the background. II.audio, and
// window.SFX for older callers.
(function () {
  'use strict';

  const SETTINGS_KEY = 'ii_audio_settings';
  const FADE_SEC = 1.1;
  const LOOP_XFADE_SEC = 1.5;   // a looping stream crossfades into its own start: an element's loop leaves a gap

  let ctx = null;
  let masterGain = null, sfxGain = null;
  let voice = null;             // the synth's voice context { ctx, out, air }
  let unlocked = false;

  let settings = { master: 0.5, music: 0.65, ambience: 0.7, sfx: 1.0, muted: false };

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      const j = JSON.parse(raw);
      if (typeof j.master === 'number') settings.master = clamp01(j.master);
      else if (typeof j.vol === 'number') settings.master = clamp01(j.vol);
      if (typeof j.music === 'number') settings.music = clamp01(j.music);
      if (typeof j.ambience === 'number') settings.ambience = clamp01(j.ambience);
      if (typeof j.sfx === 'number') settings.sfx = clamp01(j.sfx);
      if (typeof j.muted === 'boolean') settings.muted = j.muted;
    } catch (e) { /* ignore */ }
  }

  function persistSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) { /* ignore quota */ }
  }

  // The master is squared — a loudness taper — and each bus linear: the levels the sliders have always
  // given (the master used to be applied twice, on the buses and again after them).
  function masterLevel() {
    return settings.muted ? 0 : settings.master * settings.master;
  }

  function applyBusLevels() {
    _voices.forEach(_applyVolume);
    if (!ctx) return;
    const t = ctx.currentTime;
    [[masterGain, masterLevel()], [sfxGain, settings.sfx]].forEach(([node, level]) => {
      node.gain.cancelScheduledValues(t);
      node.gain.setValueAtTime(level, t);
    });
  }

  function boot() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    masterGain = ctx.createGain();
    sfxGain    = ctx.createGain();
    masterGain.connect(ctx.destination);
    sfxGain.connect(masterGain);
    voice = { ctx, out: sfxGain, air: II.audio.synth.reverb(ctx, sfxGain) };
    applyBusLevels();
    _bakeAhead(false);   // (each in a calm moment: _pumpAhead)
  }

  // Sound may start on the first input that counts as user activation, or where the context already
  // runs without one (the desktop and phone apps); what was asked for before it (the title theme, a
  // bed) waits for it.
  function activated() {
    return !navigator.userActivation || navigator.userActivation.hasBeenActive || !!(ctx && ctx.state === 'running');
  }

  function unlock() {
    boot();
    if (!ctx) return;
    // Where the sound may start by itself (the apps), a new context runs a moment after it is
    // made: what was asked for (the title theme) starts then.
    if (!activated()) { if (ctx.state === 'suspended') ctx.addEventListener('statechange', unlock, { once: true }); return; }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
    if (unlocked) return;
    unlocked = true;
    if (_mood) _nextTrack(FADE_SEC);
    const beds = [..._pendingBeds];
    _pendingBeds.clear();
    beds.forEach(([id, part]) => bed(id, part));
  }

  // ── Cues ──────────────────────────────────────────────────────

  const _lastCueAt = {};
  // The charge's horn for a people (the buttons' data-audio): by its culture, AUDIO_CHARGE in data-audio.js.
  function chargeCue(fid) {
    const fd = typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid];
    return (fd && AUDIO_CHARGE[fd.culture]) || 'orderCharge';
  }

  // An order answered (AUDIO_ORDER_LINES): slot, the line ('attack', 'testudo'…); fid, the people giving it — its
  // General Voice; queued, a waypoint on a route (silent: the route's first order spoke). A line always plays out:
  // an order given while one plays says nothing. The same order given again and again is answered L.repeats times,
  // then not, until another order or L.rest ms without it (user, 2026-12-06). A version other than the last heard.
  const _order = { busy: 0, slot: null, at: 0, streak: 0, last: {} };
  function order(slot, fid, queued) {
    const L = typeof AUDIO_ORDER_LINES !== 'undefined' && AUDIO_ORDER_LINES, count = L && L.slots[slot];
    if (settings.muted || !count) return;
    const now = performance.now();
    _order.streak = slot === _order.slot && now - _order.at < L.rest ? _order.streak + 1 : 1;
    _order.slot = slot; _order.at = now;
    if (queued || _order.streak > L.repeats || _order.busy > now) return;
    const fd = typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid];
    const v = L.voiceByFaction[fid] || (fd && L.voiceByCulture[fd.culture]) || 1;
    let n = 1 + Math.floor(Math.random() * count);
    if (count > 1 && n === _order.last[slot]) n = n % count + 1;
    _order.last[slot] = n;
    unlock();
    if (!ctx) return;
    _order.busy = now + 3000;   // (busy while it loads too; freed when it ends, or by this if it never plays)
    const done = () => { _order.busy = 0; };
    // the line played out: the unit answers after a breath (L.reply), and only then is the General free again
    const reply = () => {
      const cue = L.reply && AUDIO_CUES[L.reply];
      if (!cue || settings.muted) { done(); return; }
      _order.busy = performance.now() + 3000;
      const rUrl = _srcOf(L.reply, cue), gain = cue.gain != null ? cue.gain : 1;
      setTimeout(() => decodeFile(rUrl).then((buf) => {
        if (buf ? !_playBuffer(buf, gain, done) : !_playElement(rUrl, gain, done)) done();
      }), L.replyDelay || 0);
    };
    const url = L.src.replace('{voice}', v).replace('{slot}', slot).replace('{n}', n);
    decodeFile(url).then((buf) => {
      if (buf ? !_playBuffer(buf, L.gain, reply) : !_playElement(url, L.gain, reply)) done();
    });
  }

  // One man in the fight (AUDIO_FIELD_VOICES): kind 'pain' or 'death'; level 0–1, how close he is; pan −1…1, where on
  // the screen. A clip other than the last of its kind; never more than L.max at once (a shout over it says nothing).
  const _shout = { on: 0, last: {} };
  // always: heard whatever else is playing (a unit breaking's "Retreat!" — rare, and it must not be lost under grunts).
  function shout(kind, level, pan, always) {
    const L = typeof AUDIO_FIELD_VOICES !== 'undefined' && AUDIO_FIELD_VOICES, count = L && L.count[kind];
    if (settings.muted || !count || !(level > 0.02) || (_shout.on >= L.max && !always)) return;
    let n = 1 + Math.floor(Math.random() * count);
    if (count > 1 && n === _shout.last[kind]) n = n % count + 1;
    _shout.last[kind] = n;
    unlock();
    if (!ctx) return;
    _shout.on++;
    let ended = false;
    const done = () => { if (!ended) { ended = true; _shout.on--; } };
    const url = L.src.replace('{kind}', kind).replace('{n}', n), gain = L.gain * level;
    decodeFile(url).then((buf) => {
      if (!buf) { if (!_playElement(url, gain, done)) done(); return; }
      if (settings.muted) { done(); return; }
      const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      src.buffer = buf; g.gain.value = gain;
      src.connect(g);
      if (p) { p.pan.value = Math.max(-1, Math.min(1, pan || 0)); g.connect(p); p.connect(sfxGain); } else g.connect(sfxGain);
      src.onended = done;
      src.start();
    });
  }

  // A cue's file: its src, or of a list of takes one at random, never the same twice running.
  const _take = {};
  function _srcOf(id, cue) {
    if (!Array.isArray(cue.src)) return cue.src;
    const n = cue.src.length;
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === _take[id]) i = (i + 1) % n;
    _take[id] = i;
    return cue.src[i];
  }

  // A cue's file placed in the field: level 0–1 (how close), pan −1…1 (where on the screen) — the charge's cry
  // (battle-rts-voices.js). Plays over other sounds, as a shout does; on file:// in Chrome, unplaced.
  // rate: played a little faster or slower, its pitch with it (one recording heard as many: the volley's arrows)
  function playAt(id, level, pan, rate) {
    const cue = AUDIO_CUES[id];
    if (settings.muted || !cue || !cue.src || !(level > 0.02)) return;
    unlock();
    if (!ctx) return;
    const gain = (cue.gain != null ? cue.gain : 0.85) * level, url = _srcOf(id, cue);
    decodeFile(url).then((buf) => {
      if (!buf) { _playElement(url, gain); return; }
      if (settings.muted) return;
      const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      src.buffer = buf; g.gain.value = gain;
      if (rate) src.playbackRate.value = rate;
      src.connect(g);
      if (p) { p.pan.value = Math.max(-1, Math.min(1, pan || 0)); g.connect(p); p.connect(sfxGain); } else g.connect(sfxGain);
      src.start();
    });
  }

  // A battle's moment from a table of parts (AUDIO_SEA, AUDIO_SIEGE): its parts together, each a take picked anew at
  // its own rate (a part's rate, if it has one, times the table's random one).
  function _layers(T, kind) {
    const parts = T[kind], R = T.rate;
    if (!parts) return;
    parts.forEach((p) => {
      const go = () => playAt(p.cue, p.level != null ? p.level : 1, 0, (p.rate || 1) * (R[0] + Math.random() * (R[1] - R[0])));
      if (p.at) setTimeout(go, p.at * 1000); else go();
    });
  }
  const sea = (kind) => _layers(AUDIO_SEA, kind);
  const siege = (kind) => _layers(AUDIO_SIEGE, kind);

  // The campaign map's sound follows the view (AUDIO_MAP_SEA): the land's bed and the waves, by the sea in view. It stops
  // with the campaign's bed (a battle, the title) and starts again with it.
  const _mapSeaNow = { timer: null, k: null, want: 0, looked: 0 };
  function _mapSea(on) {
    const C = AUDIO_MAP_SEA, M = _mapSeaNow;
    if (!on) { clearInterval(M.timer); M.timer = null; stopBed(C.bed); return; }
    if (M.timer) return;
    M.k = null; M.looked = 0;
    bed(C.bed, 1 + Math.floor(Math.random() * 2));
    M.timer = setInterval(() => {
      const land = _beds[C.land];
      if (!land || land.stopped) { _mapSea(false); return; }
      const now = performance.now();
      if (now - M.looked >= C.look) {
        M.looked = now;
        const s = II.map && II.map.seaShare ? II.map.seaShare() : null;
        if (s != null) M.want = s;
      }
      M.k = M.k == null ? M.want : M.k + (M.want - M.k) * Math.min(1, C.every / 1000 / C.ease);
      bedLevel(C.land, Math.cos(M.k * Math.PI / 2));
      bedLevel(C.bed, Math.sin(M.k * Math.PI / 2));
    }, C.every);
  }

  // The boarding fights (AUDIO_SEA_BOARD), each frame of a sea battle: fights, the ships locked together now; dt, the
  // real seconds since the last call.
  const _board = { k: 0, idle: 0, next: 0 };
  function seaBoard(fights, dt) {
    const B = AUDIO_SEA_BOARD, cur = _beds[B.bed], on = cur && !cur.stopped;
    _board.idle = fights ? 0 : _board.idle + dt;
    if (fights && !on) { _board.k = 0; bed(B.bed); }
    const want = fights ? Math.min(1, B.level + B.perFight * (fights - 1)) : 0;
    _board.k += (want - _board.k) * Math.min(1, dt / B.ease);
    bedLevel(B.bed, _board.k);
    if (on && _board.idle > B.idle) stopBed(B.bed);
    if (!fights) return;
    _board.next -= dt;
    if (_board.next > 0) return;
    const W = B.swords, rnd = (r) => r[0] + Math.random() * (r[1] - r[0]);
    playAt(W.cue, rnd(W.level), (Math.random() * 2 - 1) * W.pan, rnd(AUDIO_SEA.rate));
    _board.next = rnd(W.every) / Math.sqrt(fights);
  }

  // opts: what the recipe takes, over the cue's own args (a call's fid: whose horn).
  function play(id, opts) {
    if (settings.muted) return;
    const cue = AUDIO_CUES[id];
    if (!cue) return;
    if (cue.gap) {
      const now = performance.now();
      if (_lastCueAt[id] && now - _lastCueAt[id] < cue.gap) return;
      _lastCueAt[id] = now;
    }
    if (!cue.src && !cue.synth) return;   // a moment wired before its sound is chosen
    unlock();
    if (!ctx) return;
    const m = _claimMoment(cue.rank || 0);
    if (!m) return;
    if (cue.duck != null) _duckMusic(cue.duck, cue.bake || 3);
    const url = cue.src && _srcOf(id, cue);
    const start = (buf, gain) => { if (!m.cut) m.src = buf ? _playBuffer(buf, gain) : url ? _playElement(url, gain) : null; };
    if (url) decodeFile(url).then((buf) => start(buf, cue.gain != null ? cue.gain : 0.85));
    else if (cue.bake) {
      // (a click's own sound that comes late — its file still on the way — isn't played: it would be nobody's click)
      const asked = performance.now();
      _baked(cue, _bakeArgs(cue, opts)).then((buf) => { if (cue.bake > 1.6 || performance.now() - asked < 400) start(buf, cue.gain != null ? cue.gain : 1); });
    }
    else II.audio.synth.recipes[cue.synth](voice, ctx.currentTime, Object.assign({}, cue.args, opts));
  }

  // One sound to a moment (a cue's rank: 1 the pop-ups' jingles, 2 war, peace, a battle's or the
  // campaign's end): within MOMENT_MS of each other, a bigger sound takes the moment from a smaller one —
  // stopped, or never started — and a smaller one keeps out of a bigger one's. A peace answered on its
  // card sounded the card's "accepted" and the peace's harp at once. Unranked cues (clicks, the field's
  // sounds) never meet this.
  const MOMENT_MS = 400;
  let _moments = [];
  function _claimMoment(rank) {
    const m = { rank, at: performance.now(), src: null, cut: false };
    if (!rank) return m;
    _moments = _moments.filter((x) => m.at - x.at < MOMENT_MS);
    if (_moments.some((x) => x.rank > rank)) return null;
    _moments.forEach((x) => {
      if (x.rank >= rank) return;
      x.cut = true;
      if (x.src) try { x.src.stop(); } catch (e) {}
    });
    _moments.push(m);
    return m;
  }

  // The music bows out under a big sound (a cue's duck: the level it falls to, for the sound's length)
  // and comes back after it: down in a quarter second, up over a second and a half.
  let _duck = 1, _duckPlan = null, _duckTimer = null;
  function _duckMusic(to, holdSec) {
    const now = performance.now(), until = now + 250 + holdSec * 1000;
    _duckPlan = { from: _duck, to: Math.min(to, _duckPlan ? _duckPlan.to : 1), t0: now, until: Math.max(until, _duckPlan ? _duckPlan.until : 0) };
    if (!_duckTimer) _duckTimer = setInterval(_duckTick, 30);
  }
  /** The music back up now, from a duck held longer than its moment (a cutscene skipped: cutscene.js). */
  function unduck() { if (_duckPlan) _duckPlan.until = Math.min(_duckPlan.until, performance.now()); }
  function _duckTick() {
    const p = _duckPlan, now = performance.now();
    if (now < p.t0 + 250) _duck = p.from + (p.to - p.from) * (now - p.t0) / 250;
    else if (now < p.until) _duck = p.to;
    else if (now < p.until + 1500) _duck = p.to + (1 - p.to) * (now - p.until) / 1500;
    else { _duck = 1; clearInterval(_duckTimer); _duckTimer = null; _duckPlan = null; }
    _voices.forEach((v) => { if (v.s.o.bus === 'music') _applyVolume(v); });
  }

  // A rendered cue (bake: its seconds), read from the recorded ones (_made) or rendered once, and kept by its recipe and args, so the pop-ups
  // that sound alike share one. They are rendered a while after the sound starts, so the first card
  // doesn't wait; a people's own (faction: true, the council's summons) once the campaign's map is up.
  const _bakes = {};
  function _bakeArgs(cue, opts) {
    return Object.assign(cue.faction ? { fid: II.utils.playerKey() } : {}, cue.args, opts);
  }
  function _baked(cue, args) {
    const key = [cue.synth, JSON.stringify(args), cue.bake, cue.loud, cue.peak].join('|');
    if (!_bakes[key]) _bakes[key] = _madeBytes(key).then((b) => ctx.decodeAudioData(b.buffer))
      .catch(() => II.audio.synth.render(cue.synth, args, cue.bake, ctx.sampleRate, cue)).catch(() => null);
    return _bakes[key];
  }
  // The same renderings, recorded (audio/made.js, scripts/bake-sounds.js): made here, each had held the page 0.15–0.3 s on
  // a slow processor, mostly while the player clicked (2026-12-25). A script, so a page opened from its folder can read it
  // too; fetched once the sound is awake. One it hasn't, or a browser that can't decode it: rendered as before.
  let _madeFile = null;
  function _made() {
    return _madeFile || (_madeFile = new Promise((ok) => {
      const s = document.createElement('script');
      s.src = 'audio/made.js';
      s.async = true;
      s.onload = () => ok((II.audioMade && II.audioMade.sounds) || {});
      s.onerror = () => ok({});
      document.head.appendChild(s);
    }));
  }
  function _madeBytes(key) {
    return _made().then((sounds) => {
      if (!sounds[key]) throw new Error('not recorded');
      const t = atob(sounds[key]), b = new Uint8Array(t.length);
      for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
      delete sounds[key];   // (asked for once: _bakes and _bedUrls keep what comes of it)
      return b;
    });
  }
  // Rendered ahead one at a time, each in a calm moment: not while the studio card or the opening is up, the camera
  // moves, a battle or the AI's turn plays, or a cutscene runs — the script before each rendering (20–100 ms on a
  // desktop) showed as a hitch there (it came 4 s after the sound woke: the studio card's march). The made beds
  // (the wind's) with them, so a battle in a blizzard doesn't make it as it opens. A cue played before its turn
  // renders at once, as it always did (play).
  const _aheadQueue = [];
  let _aheadRunning = false, _aheadFid = null;
  // (nor on the front door's title or its dive, whose camera never stops: each rendering cut its drift — the user,
  // 2026-12-12; nor on the faction stage, where a pick's flight can start at any moment: one there held its first
  // frames, 2026-12-21; the game has still moments)
  const _calm = () => !((II.splash && II.splash.isOn && II.splash.isOn()) || document.getElementById('loading-screen')
    || (II.frontDoor && II.frontDoor.stage && /^(loading|title|select|dive|leaving)$/.test(II.frontDoor.stage()))
    || (II.map && II.map.moving && II.map.moving()) || (typeof G !== 'undefined' && G && G.phase === 'battle')
    || (II.aiReplay && II.aiReplay.active && II.aiReplay.active()) || (II.cutscene && II.cutscene.isPlaying && II.cutscene.isPlaying()));
  function _pumpAhead() {
    if (_aheadRunning || !_aheadQueue.length) return;
    _aheadRunning = true;
    const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 200));
    const next = () => {
      if (!_aheadQueue.length) { _aheadRunning = false; return; }
      if (!_calm()) { setTimeout(() => idle(next), 500); return; }
      Promise.resolve(_aheadQueue.shift()()).then(() => idle(next), () => idle(next));
    };
    idle(next);
  }
  function _bakeAhead(faction) {
    if (!ctx) return;
    if (faction) { const fid = II.utils.playerKey(); if (fid === _aheadFid) return; _aheadFid = fid; }
    Object.values(AUDIO_CUES).filter((c) => c.bake && !c.faction === !faction)
      .forEach((c) => _aheadQueue.push(() => _baked(c, _bakeArgs(c))));
    if (!faction) Object.keys(AUDIO_BEDS).filter((id) => AUDIO_BEDS[id].synth).forEach((id) => _aheadQueue.push(() => _bedUrl(id, AUDIO_BEDS[id])));
    _pumpAhead();
  }

  // ── Short files: decoded once and kept by file; a missing one is kept as missing (null) ──

  const _decoded = {};
  const _decoding = {};

  // fetch, then XHR: a browser on file:// may refuse the one and allow the other.
  function _fetchBytes(url) {
    return fetch(url)
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .catch(() => new Promise((resolve, reject) => {
        const req = new XMLHttpRequest();
        req.open('GET', url, true);
        req.responseType = 'arraybuffer';
        req.onload = () => {
          if ((req.status === 0 || (req.status >= 200 && req.status < 300)) && req.response) resolve(req.response);
          else reject(new Error('XHR ' + req.status));
        };
        req.onerror = () => reject(new Error('XHR failed'));
        req.send();
      }));
  }

  function decodeFile(url) {
    if (url in _decoded) return Promise.resolve(_decoded[url]);
    if (!_decoding[url]) {
      _decoding[url] = _fetchBytes(url)
        .then((arr) => ctx.decodeAudioData(arr))
        .catch(() => null)
        .then((buf) => { _decoded[url] = buf; delete _decoding[url]; return buf; });
    }
    return _decoding[url];
  }

  // A short file the page couldn't read into a buffer — Chrome, the game opened from its folder (file://), refuses
  // fetch and XMLHttpRequest — played by an <audio> element instead, at the level the buffer would have had. What it
  // returns stops it, as _playBuffer's does; onEnd: called when it has played out (or couldn't play).
  function _playElement(url, gain, onEnd) {
    if (settings.muted) return null;
    const el = new Audio(url);
    el.volume = clamp01(masterLevel() * settings.sfx * gain);
    if (onEnd) { el.onended = onEnd; el.onerror = onEnd; }
    el.play().catch(() => { if (onEnd) onEnd(); });
    return { stop: () => el.pause() };
  }

  function _playBuffer(buf, gain, onEnd) {
    if (!buf || settings.muted) return null;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = buf;
    g.gain.value = gain;
    src.connect(g);
    g.connect(sfxGain);
    if (onEnd) src.onended = onEnd;
    src.start();
    return src;
  }

  // ── Streams: a long file through an <audio> element ───────────
  // The element plays it itself, NOT through the Web Audio graph: on a page opened from file:// a
  // MediaElementAudioSource outputs zeroes (the browser counts the game's own files as another
  // origin). So the element's volume carries it all — master × bus × the stream's gain × its fade.
  // One element per play; a looping stream starts a fresh element of itself LOOP_XFADE_SEC before
  // its end.

  const _streams = new Set();   // the streams playing
  const _voices = new Set();    // their elements, the fading ones too — paused with the app
  let _streamsHeld = false;     // a paused battle's (holdStreams): they wait with it
  let _loopTimer = null;

  // o: { bus ('music' | 'ambience' | 'sfx'), gain, loop, fadeIn, randomStart, onEnd, fallback }
  // fallback: a file to play instead when src cannot be played (missing).
  function stream(src, o) {
    const s = { src, o, v: null, stopped: false };
    _streams.add(s);
    _voice(s, o.fadeIn || 0, !!o.randomStart);
    if (o.loop && !_loopTimer) _loopTimer = setInterval(_loopTick, 100);
    return s;
  }

  function _applyVolume(v) {
    v.el.volume = clamp01(masterLevel() * settings[v.s.o.bus] * v.s.o.gain * v.fade * (v.s.o.bus === 'music' ? _duck : 1) * (v.s.o.level != null ? v.s.o.level : 1));
  }

  // Fades run on a timer of their own, equal-power so a crossfade does not dip.
  const _fading = new Set();
  let _fadeTimer = null;

  function _fadeTo(v, to, sec, then) {
    Object.assign(v, { from: v.fade, to, t0: performance.now(), dur: sec * 1000, then: then || null });
    if (!(sec > 0)) {
      _fading.delete(v);
      v.fade = to;
      _applyVolume(v);
      if (then) then();
      return;
    }
    _fading.add(v);
    if (!_fadeTimer) _fadeTimer = setInterval(_fadeTick, 30);
  }

  function _fadeTick() {
    const now = performance.now();
    _fading.forEach((v) => {
      const p = Math.min(1, (now - v.t0) / v.dur);
      const k = v.to > v.from ? Math.sin(p * Math.PI / 2) : 1 - Math.cos(p * Math.PI / 2);
      v.fade = v.from + (v.to - v.from) * k;
      _applyVolume(v);
      if (p < 1) return;
      _fading.delete(v);
      if (v.then) v.then();
    });
    if (!_fading.size) { clearInterval(_fadeTimer); _fadeTimer = null; }
  }

  function _voice(s, fadeIn, randomStart) {
    const el = new Audio(s.src);
    el.preload = 'auto';
    const v = { el, s, fade: 0, held: false, retired: false };
    s.v = v;
    _voices.add(v);
    _applyVolume(v);
    el.addEventListener('ended', () => {
      if (s.v !== v) return;
      _retire(v, 0);
      if (s.o.loop) { _voice(s, 0, false); return; }   // the crossfade was missed (a throttled timer)
      _end(s);
      if (s.o.onEnd) s.o.onEnd();
    });
    el.addEventListener('error', () => {
      if (s.v !== v) return;
      _retire(v, 0);
      if (s.o.fallback && s.src !== s.o.fallback) {
        s.src = s.o.fallback;
        _voice(s, fadeIn, randomStart);
        return;
      }
      _end(s);
    });
    // Entered anywhere: the seek lands once the length is known, under the fade-in.
    if (randomStart) el.addEventListener('loadedmetadata', () => {
      el.currentTime = Math.random() * Math.max(0, el.duration - 2 * LOOP_XFADE_SEC);
    }, { once: true });
    _fadeTo(v, 1, fadeIn);
    if (document.hidden || _streamsHeld) v.held = true;
    else el.play().catch(() => {});
  }

  // Fade a voice out and let it go: the element emptied, so its decoder's buffers go with it.
  function _retire(v, sec) {
    if (v.retired) return;
    v.retired = true;
    _fadeTo(v, 0, sec, () => {
      v.el.pause();
      v.el.removeAttribute('src');
      v.el.load();
      _voices.delete(v);
    });
  }

  function _end(s) {
    s.stopped = true;
    s.v = null;
    _streams.delete(s);
  }

  function stopStream(s, sec) {
    if (!s || s.stopped) return;
    if (s.v) _retire(s.v, sec);
    _end(s);
  }

  function _loopTick() {
    let looping = 0;
    _streams.forEach((s) => {
      if (!s.o.loop || !s.v) return;
      looping++;
      const el = s.v.el;
      const xf = s.o.xfade != null ? s.o.xfade : LOOP_XFADE_SEC;   // (a loop cut on its beat wants a short one: gallop)
      if (el.paused || !isFinite(el.duration) || el.duration - el.currentTime > xf) return;
      _retire(s.v, xf);
      _voice(s, xf, false);
    });
    if (!looping) { clearInterval(_loopTimer); _loopTimer = null; }
  }

  // ── Beds: long sounds under a scene (AUDIO_BEDS) ──────────────
  // A bed's file may name {faction} (the player's) or {part} (what the caller passes: the camp's
  // scene); a file not there gives way to the bed's fallback.

  const _beds = {};                 // id → its stream
  const _pendingBeds = new Map();   // id → part, asked for before the first gesture

  // `now`: a bed that belongs to its moment (the studio card's cheer, splash.js) never waits for
  // the first gesture: it plays at once if the sound already runs (the desktop and phone apps
  // allow it at launch), else not at all. Nor does it unlock: that would start the title music
  // under the card.
  function bed(id, part, now) {
    const b = AUDIO_BEDS[id];
    if (!b) return;
    if (!unlocked && !now) unlock();
    if (!unlocked) {
      if (!now) { _pendingBeds.set(id, part); return; }
      if (!ctx || ctx.state !== 'running') return;
    }
    if (b.synth) { _synthBed(id, b); return; }
    const want = b.src.replace('{faction}', () => II.utils.playerKey()).replace('{part}', part || '');
    const cur = _beds[id];
    if (cur && !cur.stopped) {
      if (cur.want === want && !b.restart) return;
      stopStream(cur, 0);
    }
    _beds[id] = Object.assign(stream(want, {
      bus: b.bus || 'ambience', fallback: b.fallback,
      gain: b.gain, loop: b.loop !== false, fadeIn: b.fadeIn, randomStart: b.randomStart, xfade: b.xfade,
    }), { want });
  }

  // A bed made in code (synth): rendered once, the first time it is asked for, to a seamless loop, kept
  // as a WAV in memory and streamed as the files are — its fades, its pauses, the ambience slider. A
  // stand-in holds its place while it renders, so a stopBed in the meantime keeps it from starting.
  const _bedUrls = {};
  // its WAV's URL, rendered the first time it is asked for (or ahead: _bakeAhead)
  function _bedUrl(id, b) {
    if (!_bedUrls[id]) {
      const key = 'bed|' + [b.synth, JSON.stringify(b.args || {}), b.bake, b.loud, b.loop].join('|');
      const plays = new Audio().canPlayType('audio/ogg; codecs=opus');
      _bedUrls[id] = (plays ? _madeBytes(key) : Promise.reject()).then((bytes) => URL.createObjectURL(new Blob([bytes], { type: 'audio/ogg' })))
        .catch(() => II.audio.synth.render(b.synth, b.args, b.bake, ctx.sampleRate, { loud: b.loud, loop: b.loop }).then((buf) => URL.createObjectURL(_wav(buf)))).catch(() => null);
    }
    return _bedUrls[id];
  }
  function _synthBed(id, b) {
    const cur = _beds[id];
    if (cur && !cur.stopped) return;
    if (!ctx) return;
    const held = _beds[id] = { stopped: false };
    _bedUrl(id, b).then((url) => {
      if (_beds[id] !== held || !url) return;
      _beds[id] = Object.assign(stream(url, { bus: b.bus || 'ambience', gain: b.gain, loop: true, fadeIn: b.fadeIn, randomStart: b.randomStart }), { want: url });
    });
  }

  // A buffer as a 16-bit stereo WAV file.
  function _wav(buf) {
    const n = buf.length, d = new DataView(new ArrayBuffer(44 + n * 4)), L = buf.getChannelData(0), R = buf.getChannelData(1);
    const text = (at, s) => { for (let i = 0; i < s.length; i++) d.setUint8(at + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); text(8, 'WAVE'); text(12, 'fmt ');
    d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, buf.sampleRate, true);
    d.setUint32(28, buf.sampleRate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true);
    text(36, 'data'); d.setUint32(40, n * 4, true);
    for (let i = 0, at = 44; i < n; i++, at += 4) {
      d.setInt16(at, Math.max(-1, Math.min(1, L[i])) * 0x7fff, true);
      d.setInt16(at + 2, Math.max(-1, Math.min(1, R[i])) * 0x7fff, true);
    }
    return new Blob([d], { type: 'audio/wav' });
  }

  // The weather a battle is fought in: its bed (AUDIO_WEATHER), any other weather's stopped; none to
  // stop them all (leaving the battle).
  function weather(kind) {
    const want = kind && AUDIO_WEATHER[kind];
    new Set(Object.values(AUDIO_WEATHER)).forEach((id) => { if (id !== want) stopBed(id); });
    if (want) bed(want);
  }

  // A bed for a moment: its first `sec` seconds, unless something has started it again since.
  function bedFor(id, sec) {
    bed(id);
    const s = _beds[id];
    setTimeout(() => { if (_beds[id] === s) stopBed(id); }, sec * 1000);
  }

  // A playing bed's level now, 0…1 on top of its gain and fades (the battle's, by the camera's zoom: battle-rts-voices.js).
  function bedLevel(id, k) {
    const s = _beds[id];
    if (!s || !s.o || !s.v) return;
    k = clamp01(k);
    if (s.o.level != null && Math.abs(s.o.level - k) < 0.005) return;
    s.o.level = k;
    _applyVolume(s.v);
  }

  function stopBed(id, sec) {
    _pendingBeds.delete(id);
    const s = _beds[id];
    if (!s) return;
    delete _beds[id];
    stopStream(s, sec != null ? sec : AUDIO_BEDS[id].fadeOut);
  }

  // ── Music by mood (AUDIO_MUSIC) ───────────────────────────────

  let _mood = null;      // what should be playing — kept from before the first gesture
  let _music = null;     // the stream playing it
  const _queues = {};    // mood → the tracks still to come this round, kept across a battle
  let _lastTrack = null;
  let _restTimer = 0;    // between two tracks of a mood with a rest: the map's own sound alone

  function _shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function setMood(mood) {
    if (mood && !AUDIO_MUSIC[mood]) mood = null;
    if (mood === 'campaign') _bakeAhead(true);   // the player's people is known now (in a calm moment: _pumpAhead)
    const playing = !!(_music && !_music.stopped);
    if (mood === _mood && (playing || !mood)) return;
    clearTimeout(_restTimer);   // asked for again in a rest (back from a battle): it plays now
    _mood = mood;
    if (!unlocked) { unlock(); return; }   // the first gesture starts it
    if (playing) stopStream(_music, FADE_SEC);
    _music = null;
    if (mood) _nextTrack(FADE_SEC);
  }

  function _nextTrack(fadeIn) {
    const m = AUDIO_MUSIC[_mood];
    let q = _queues[_mood];
    if (!q || !q.length) {
      q = _queues[_mood] = _shuffled(m.tracks);
      if (q.length > 1 && q[0] === _lastTrack) q.push(q.shift());
    }
    const track = q.shift();
    _lastTrack = track;
    const s = stream(track.src || track, {
      bus: 'music', gain: track.gain || 1, loop: !!m.loop, fadeIn: m.fadeIn != null ? m.fadeIn : fadeIn,
      onEnd: () => {
        if (_music !== s) return;
        _music = null;
        if (!m.rest) { _nextTrack(0); return; }
        const sec = m.rest[0] + Math.random() * (m.rest[1] - m.rest[0]);
        _restTimer = setTimeout(() => { if (_mood && !_music) _nextTrack(FADE_SEC); }, sec * 1000);
      },
    });
    _music = s;
  }

  const music = {
    mood: setMood,
    playIntro:    () => setMood('title'),
    playCampaign: () => { setMood('campaign'); bed('campaign'); _mapSea(true); },
    stop:         () => { setMood(null); stopBed('campaign'); _mapSea(false); },
    getCurrent:   () => _mood,
  };

  // ── Settings UI ───────────────────────────────────────────────
  // The Main Menu's Sound page (main-menu.js) wires its sliders and switch; this keeps them
  // where the levels are (the M key mutes from anywhere).

  function syncUi() {
    const mmMaster   = document.getElementById('main-menu-vol');
    const mmMusic    = document.getElementById('main-menu-vol-music');
    const mmAmbience = document.getElementById('main-menu-vol-ambience');
    const mmSfx      = document.getElementById('main-menu-vol-sfx');
    const mmMute     = document.getElementById('main-menu-mute');
    if (mmMaster)   mmMaster.value   = Math.round(settings.master * 100);
    if (mmMusic)    mmMusic.value    = Math.round(settings.music * 100);
    if (mmAmbience) mmAmbience.value = Math.round(settings.ambience * 100);
    if (mmSfx)      mmSfx.value      = Math.round(settings.sfx * 100);
    if (mmMute)     mmMute.setAttribute('aria-checked', String(settings.muted));
  }

  function setLevel(key, v) {
    settings[key] = clamp01(v);
    applyBusLevels();
    persistSettings();
    syncUi();
  }

  const setMasterVolume = (v) => setLevel('master', v);

  function toggleMute() {
    settings.muted = !settings.muted;
    applyBusLevels();
    persistSettings();
    syncUi();
  }

  function isMuted() {
    return settings.muted;
  }

  // ── Button click policy ───────────────────────────────────────

  function resolveButtonCue(el) {
    const explicit = el.getAttribute('data-audio');
    if (explicit === 'none' || el.getAttribute('data-sfx') === 'none') return null;
    if (explicit && AUDIO_CUES[explicit]) return explicit;
    return 'click';
  }

  function wireUi() {
    document.addEventListener('keydown', (e) => {
      if ((e.key === 'm' || e.key === 'M') && document.activeElement?.tagName !== 'INPUT') toggleMute();
    });

    document.addEventListener('click', (e) => {
      const el = e.target.closest('button');
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
      const cue = resolveButtonCue(el);
      if (cue) play(cue);
    }, true);

    const gestures = ['pointerdown', 'keydown', 'click'];
    const onGesture = () => {
      unlock();
      if (unlocked) gestures.forEach((evt) => document.removeEventListener(evt, onGesture, true));
    };
    gestures.forEach((evt) => document.addEventListener(evt, onGesture, true));
  }

  // Silence ALL audio while the app is backgrounded or minimised (visibilitychange fires on a mobile
  // app switch and on minimise in Electron): the context suspended and the streams paused; both
  // resumed on return.
  function handleAppVisibility() {
    if (!ctx) return;
    if (document.hidden) {
      _voices.forEach((v) => { if (!v.el.paused) { v.el.pause(); v.held = true; } });
      if (ctx.state === 'running') ctx.suspend();
    } else if (unlocked) {
      ctx.resume();
      if (!_streamsHeld) _releaseVoices();
    }
  }
  function _releaseVoices() {
    _voices.forEach((v) => { if (v.held) { v.held = false; v.el.play().catch(() => {}); } });
  }
  /** A paused battle: every stream (music, ambience) waits where it is, then goes on. Cues aren't
   *  touched: the buttons still sound, and the battle plays none while it stands still. */
  function holdStreams(on) {
    if (on === _streamsHeld) return;
    _streamsHeld = on;
    if (on) _voices.forEach((v) => { if (!v.el.paused) { v.el.pause(); v.held = true; } });
    else if (!document.hidden) _releaseVoices();
  }

  // ── Public surfaces ───────────────────────────────────────────

  const SFX = {
    armyCheer:               () => bed('cheer'),
    rallyCheer:              () => bedFor('cheer', 2.5),
    stopArmyCheer:           () => stopBed('cheer'),
    playPreBattleAmbience:   () => bed('preBattle'),
    stopPreBattleAmbience:   () => stopBed('preBattle'),
    playBattleAmbience:      () => bed('battle'),
    stopBattleAmbience:      () => stopBed('battle'),
    playRainThunderAmbience: () => bed('storm'),
    stopRainThunderAmbience: () => stopBed('storm'),
    setVolume: setMasterVolume,
    toggleMute,
    isMuted,
    syncUi,
  };
  Object.keys(AUDIO_CUES).forEach((id) => { SFX[id] = () => play(id); });
  window.SFX = SFX;

  II.audio = Object.assign(II.audio || {}, {
    // The context and the effects bus, for a scene that builds its own sounds (the studio card,
    // splash.js), so the levels and mute reach them.
    ctx: () => { boot(); return ctx; },
    sfxBus: () => { boot(); return sfxGain; },
    play,
    chargeCue,
    order,
    shout,
    playAt,
    sea,
    seaBoard,
    siege,
    unlock,
    bed,
    stopBed,
    bedLevel,
    // the music down under a scene for its length (to: its level, 0–1), and back up when it ends early
    duck: (to, sec) => _duckMusic(to, sec),
    unduck,
    weather,
    holdStreams,
    toggleMute,
    syncUi,
    music,
    settings: {
      get: () => ({ ...settings }),
      setMaster:   setMasterVolume,
      setMusic:    (v) => setLevel('music', v),
      setAmbience: (v) => setLevel('ambience', v),
      setSfx:      (v) => setLevel('sfx', v),
    },
    sfx: SFX,
  });

  document.addEventListener('visibilitychange', handleAppVisibility);

  loadSettings();
  // Opened by Claude (the desktop app's browser pane, "Claude/" in its agent) or by a driven or
  // headless Chrome: silent from the start, whatever was saved (user, 2026-12-14). M still unmutes.
  if (/\bClaude\/|HeadlessChrome/.test(navigator.userAgent) || navigator.webdriver) settings.muted = true;
  // index.html opens on the front door (body.at-title-screen): the title theme, started by the first
  // gesture. The other entry points have no front door and stay quiet until the game asks.
  if (document.body.classList.contains('at-title-screen')) _mood = 'title';
  wireUi();
  setTimeout(syncUi, 0);
})();

;
