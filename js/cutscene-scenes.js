// cutscene-scenes.js — Cutscenes v2: each kind of scene as the card plays it (js/cutscene.js): what it is built
// from, its words. The scenes themselves are js/cutscene-kit.js (the square: war, vassal, rebellion),
// -peace, -annex, -siege, -lost, -won(-<people>) and -yield. Every name comes from the toolkit's nameIn (the Arverni,
// the Senones, Rome), so any people can stand on either side; a people without its own scene borrows its culture's.
// Loaded last of the cutscene files.
(function () {
  'use strict';
  const K = II.cutsceneKit, reg = II.cutscene.register;
  const { nameIn, isMany, SET, ADJ, FOES } = K;
  const names = (you, them) => ({ Y: nameIn(you, true), y: nameIn(you), T: nameIn(them, true), t: nameIn(them), many: isMany(them),
    adj: ADJ[you] || SET(you).name, hall: SET(them).hall || 'temple' });
  const verb = (fid, one, many) => (isMany(fid) ? many : one);
  /** A people's own key, else the great people its culture leans on (the free peoples, a power with no scene). */
  const likeOf = fid => (K.PEOPLES[fid] ? fid : SET(fid).like || 'rome');
  const cultureOf = fid => ((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid]) || {}).culture || '';
  // The sound: each scene's plan is AUDIO_SCENES (data-audio.js), given to cutscene.js at the end of this file as
  // sounds(p, S) → [{ at (ms), cue | bed }].

  // ── War declared: by you (your square), or on you (theirs) ───────────────────────────────────────────────────
  // Each people's own call to war, naming whom it is with; the free peoples by their culture.
  const SPEECH = {
    rome: (T, b) => T + ' ' + verb(b, 'has', 'have') + ' broken faith with Rome. Let the gods be witness: we declare war!',
    carthage: (T, b) => T + ' ' + verb(b, 'reaches', 'reach') + ' for what is ours. The sea is ours, and we will keep it!',
    gaul: (T, b) => T + ' ' + verb(b, 'wants', 'want') + ' our fields and our freedom. We will not wait for them to come to us!',
    egypt: (T, b) => T + ' ' + verb(b, 'covets', 'covet') + ' what the gods gave the house of Ptolemy. Let them come!',
    macedon: (T, b) => T + ' ' + verb(b, 'holds', 'hold') + ' lands that Alexander won. We go to take them back!',
    parthia: (T, b) => T + ' ' + verb(b, 'has', 'have') + ' broken faith with the King of Kings. Beat the drums!',
    pontic: (T, b) => T + ' ' + verb(b, 'stands', 'stand') + ' between us and the East. We will not bow!',
    numidian: (T, b) => T + ' ' + verb(b, 'wants', 'want') + ' our pastures and our horses. Mount up!',
    greek: (T, b) => T + ' ' + verb(b, 'threatens', 'threaten') + ' the freedom of the Greeks. To arms!',
    eastern: (T, b) => T + ' ' + verb(b, 'has', 'have') + ' insulted our gods and our king. To war!',
    italic: (T, b) => T + ' ' + verb(b, 'has', 'have') + ' broken faith with us. To arms!',
    egyptian: (T, b) => T + ' ' + verb(b, 'sets', 'set') + ' a foreign foot on the Black Land. Amun is with us!',
  };
  const ANSWER = { rome: 'the Forum roars', carthage: 'the city roars', gaul: 'the warriors beat their shields', egypt: 'the city roars',
    macedon: 'the army clashes its spears', parthia: 'the drums answer', pontic: 'the city roars' };
  const speechOf = by => SPEECH[by] || SPEECH[cultureOf(by)] || SPEECH[likeOf(by)];
  reg('war', Object.assign({}, K.square, {
    build: p => K.square.build(p.by, 'war'),
    words(p) {
      const by = p.by, on = p.on, mine = II.utils.isPlayerKey(by), P = K.PEOPLES[by] || {};
      const said = '“' + speechOf(by)(nameIn(on, true), on) + '”';
      return { title: mine ? (P.title || 'War Declared') : nameIn(by, true) + verb(by, ' Declares War', ' Declare War'), latin: mine ? (P.latin || '') : '',
        s1: said, s2: said, s3: nameIn(by, true) + verb(by, ' declares', ' declare') + ' war on ' + nameIn(on) + ', and ' + (ANSWER[by] || (likeOf(by) === 'gaul' ? ANSWER.gaul : 'the crowd roars')) + '.' };
    } }));

  // ── A vassal sworn, at your platform; a rebellion, in their square ───────────────────────────────────────────
  reg('vassal', Object.assign({}, K.square, {
    build: p => K.square.build(p.you, 'vassal', p.them),
    words(p) { const n = names(p.you, p.them), V = K.square.VASSAL; return { title: V.title(n), latin: '', s1: V.s1(n), s2: V.s2(n), s3: V.s3(n) }; } }));
  reg('rebellion', Object.assign({}, K.square, {
    build: p => K.square.build(p.rebel, 'rebellion', p.liege),
    words(p) { const n = names(p.liege, p.rebel), R = K.square.REBEL; return { title: R.title(n), latin: '', s1: R.s1(n), s2: R.s2(n), s3: R.s3(n) }; } }));

  // ── Peace, by its terms: 'white', 'won-gold', 'won-town', 'lost-gold', 'lost-town' ─────────────────────────────
  reg('peace', Object.assign({}, K.peace, {
    build: p => K.peace.build(p.you, p.them, K.peace.TERMS[p.outcome] ? p.outcome : 'white'),
    camera: (S, t, cw, ch) => K.peace.camera(t, cw, ch),
    words(p, S) {
      const T = K.peace.TERMS[S.outcome] || K.peace.TERMS.white, v = (k, one, many) => verb(k === 'y' ? p.you : p.them, one, many);
      const a = [nameIn(p.you, true), nameIn(p.them, true), nameIn(p.you), nameIn(p.them), v];
      return { title: T.title, latin: '', s1: T.s1(...a), s2: T.s2(...a), s3: T.s3(...a) };
    } }));

  // ── A client annexed: the boundary stone ─────────────────────────────────────────────────────────────────────
  reg('annex', Object.assign({}, K.annex, {
    build: p => K.annex.build(p.you, p.them),
    words(p) { const n = names(p.you, p.them), W = K.annex.WORDS; return { title: W.title(n), latin: p.you === 'rome' ? 'Fines Prolati' : '', s1: W.s1(n), s2: W.s2(n), s3: W.s3(n) }; } }));

  // ── Siege begun: you before their town ───────────────────────────────────────────────────────────────────────
  reg('siege', Object.assign({}, K.siege, {
    build: p => K.siege.build(p.you, p.them, p.town),
    words(p, S) { const n = { Y: nameIn(p.you, true), y: nameIn(p.you), many: isMany(p.you), town: S.town }, W = K.siege.WORDS;
      return { title: W.title(n), latin: p.you === 'rome' ? 'Obsidio' : '', s1: W.s1(n), s2: W.s2(n), s3: W.s3(n) }; } }));

  // ── The campaign: won (each people's own victory), lost (the exodus) ─────────────────────────────────────────
  const wonOf = you => II.cutsceneWon[you] || II.cutsceneWon[likeOf(you)] || II.cutsceneWon.rome;
  // won: the scene differs by people, so the card's def is resolved per play (build keeps it on S)
  reg('won', {
    get SW() { return 1000; }, get SH() { return 562; },
    TL: { cut1: 3000, cut2: 6000, end: 10200, close: 10300, loop: 11500 },
    build(p) { const W = wonOf(p.you), S = W.build(p.you, p.foe || FOES[p.you] || FOES[likeOf(p.you)]); S._won = W; return S; },
    bake: S => S._won.bake(S),
    draw: (S, t) => S._won.draw(S, t),
    camera: (S, t, cw, ch) => S._won.camera(S, t, cw, ch),
    words(p, S) { const W = S._won, foe = p.foe || FOES[p.you] || FOES[likeOf(p.you)], n = { Y: nameIn(p.you, true), y: nameIn(p.you), many: isMany(p.you), T: nameIn(foe, true), t: nameIn(foe) };
      return { title: II.flavour.t('endWin', p.you), latin: W.latin || '', s1: W.s1(n), s2: W.s2(n), s3: II.flavour.t('endWinLine', p.you) }; } });
  const takerOf = p => p.them || FOES[p.you] || FOES[likeOf(p.you)];       // whoever took the capital, else the old rival
  reg('lost', Object.assign({}, K.lost, {
    build: p => K.lost.build(p.you, takerOf(p)),
    words(p, S) { const th = takerOf(p), n = { Y: nameIn(p.you, true), y: nameIn(p.you), T: nameIn(th, true), many: isMany(p.you), manyT: isMany(th), town: S.town }, W = K.lost.WORDS;
      return { title: II.flavour.t('endLose', p.you), latin: '', s1: W.s1(n), s2: W.s2(n), s3: W.s3(n) }; } }));

  // ── A great power falls by your hand: its last king yields ───────────────────────────────────────────────────
  const Yd = II.cutsceneYield;
  reg('yield', Object.assign({}, Yd, {
    build: p => Yd.build(p.you, p.fallen),
    words: (p, S) => S.words }));

  // ── Each scene's sounds (AUDIO_SCENES): a peace's by its terms, the war's horn its declaring people's own, a
  // victory's by whose scene plays (Rome's alone has its sounds yet) ─────────────────────────────────────────────
  const wonKey = S => Object.keys(II.cutsceneWon).find(k => II.cutsceneWon[k] === S._won);
  Object.keys(AUDIO_SCENES).forEach(kind => {
    const def = II.cutscene.def(kind);
    if (!def) return;
    def.sounds = (p, S) => ((kind === 'won' ? AUDIO_SCENES.won[wonKey(S)] : AUDIO_SCENES[kind]) || [])
      .filter(x => !x.terms || x.terms.indexOf(S.outcome) >= 0)
      .map(x => (x.horn ? { at: x.at, cue: II.audio.chargeCue(p[x.horn]) } : x));
  });
})();
