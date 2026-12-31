// Campaign army dock (#campaign-army-dock): the selected army or fleet, campaign docks v2
// (docs/features/Implemented/campaign-docks-v2.md). On the left the general's head and card (#cab-head, #cab-general:
// army-bar-card.js), his orders at its foot; on the right the line (#cab-tabs: a picked offer, the banner's
// choices, the rest of the orders) and one row of cards (#cab-tray-cards) — no tabs: + opens the offers
// in the row. One height, 204 px. Marching and fighting are ordered on the map (army-orders.js). The
// army list, where each army's facts are, is #army-nav-sidebar (renderArmyNavigator).

(function () {

  // ── Build unit card DOM element ──────────────────────────────────────────
  // individual-units PR 5a: render one card per Unit record from army.units.
  // Delegates most of the card-building logic to buildCard (which already
  // handles the visual side); this wrapper supplies unit-specific data
  // (figureCount as strength, unitId on the click target, XP-derived ring).
  function _cabFigureScale() {
    return (typeof unitFigureScale === 'function')
      ? unitFigureScale()
      : ((typeof UNIT_FIGURE_SCALE !== 'undefined' && Number(UNIT_FIGURE_SCALE) > 0) ? Number(UNIT_FIGURE_SCALE) : 10);
  }
  function _cabUnitFigures(unit) {
    const n = Number(unit && unit.figureCount);
    return Number.isFinite(n) ? Math.max(0, n) : _cabFigureScale();
  }

  function buildUnitCard(unit, spriteKey, facData, troopName, factionId, armyId) {
    const fc = _cabUnitFigures(unit);
    // a people's special (armies-special.js): its own card, its own full strength
    const full = unit.special && II.armies.unitFullFigures ? II.armies.unitFullFigures(unit) : _cabFigureScale();
    const card = buildCard(unit.cls, unit.tier, fc, spriteKey, facData, troopName, factionId, armyId, null, fc, full, null, false, unit.special || null);
    card.setAttribute('data-cab-unitid', unit.id);
    // Re-wire click: pass unitId so the stat panel reads the SPECIFIC unit's
    // XP and tier, not the band-average that the legacy card produced.
    card.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (card.classList.contains('selected')) { if (typeof window.closeUnitStatPanel === 'function') window.closeUnitStatPanel(); return; }   // picked again: its sheet closes
      const tray = document.getElementById('cab-tray-cards');
      if (tray) tray.querySelectorAll('.cab-card').forEach(function (c) { c.classList.remove('selected'); });
      card.classList.add('selected');
      // Track selected unit for the upgrade-slot tooltip and other surfaces.
      window._cabTraySelectedStack = {
        fid: factionId,
        cls: unit.cls,
        tier: unit.tier,
        count: fc,
        armyId: armyId || null,
        unitId: unit.id,
      };
      if (typeof window.openCabUnitDetailPanel === 'function') {
        window.openCabUnitDetailPanel({
          fid: factionId,
          cls: unit.cls,
          tier: unit.tier,
          count: fc,
          name: troopName,
          armyId: armyId || null,
          unitId: unit.id,
        });
      }
    };
    return card;
  }

  // `factionId` keys stats (detail panel); `artFid` is the faction identity the
  // figure is drawn as — they differ only for an AI host owned by a swapped slot, or a hired
  // unit (its band's kit); `hired`: a hired unit's iron frame (mercenaries-v2.md).
  function buildCard(cls, tier, count, spriteKey, facData, troopName, factionId, armyId, logicalCount, healthCount, healthMax, artFid, hired, special, band) {
    const US = window.UnitSprites;
    const fid = factionId || II.utils.playerKey();
    const drawFid = artFid || fid;
    const detailCount = Math.max(0, Number(logicalCount == null ? count : logicalCount) || 0);

    const card = document.createElement('div');
    card.className = 'cab-card cab-card--art' + (hired ? ' cab-card--hired' : '') + (special ? ' cab-card--special' : '');
    card.setAttribute('data-cab-cls', cls);
    card.setAttribute('data-cab-tier', String(tier));
    card.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (card.classList.contains('selected')) { if (typeof window.closeUnitStatPanel === 'function') window.closeUnitStatPanel(); return; }
      var tray = document.getElementById('cab-tray-cards');
      if (tray) tray.querySelectorAll('.cab-card').forEach(function (c) { c.classList.remove('selected'); });
      card.classList.add('selected');
      if (typeof window.openCabUnitDetailPanel === 'function') {
        window.openCabUnitDetailPanel({
          fid: fid,
          cls: cls,
          tier: tier,
          count: detailCount,
          name: troopName,
          armyId: armyId || null,
          unitId: card.getAttribute('data-cab-unitid') || null,
        });
      }
    };

    const inner = document.createElement('div');
    inner.className = 'cab-card-inner';

    // The picture (unit-sprites-card.js, unit-cards-v2 D): the people's ground, the men by tier
    // (the battle's own figure, its tier dressing and the faction's signature look), the plate
    // with the tier's numeral, the frame in the tier's metal. The tier is the rank: XP lives in
    // the stat panel.
    const art = document.createElement('canvas');
    art.className = 'cab-card-art';
    art.width = US.CARD_W; art.height = US.CARD_H;
    US.paintCard(art.getContext('2d'), { fid, art: drawFid, cls, tier, dot: facData.dot, light: facData.light, hired: !!hired, special: special || null, band: band || null });
    inner.appendChild(art);

    const hpMax = Math.max(0, Number(healthMax) || 0);
    const hpNow = Math.max(0, Math.min(hpMax, Number(healthCount) || 0));
    if (hpMax > 0) {
      const hpBand = document.createElement('div');
      hpBand.className = 'cab-card-health';
      const hpFill = document.createElement('div');
      hpFill.className = 'cab-card-health__fill';
      const share = hpNow / hpMax * 10;   // (out of ten: three elephants are a full unit)
      if (share <= 3) hpFill.classList.add('cab-card-health__fill--red');
      else if (share <= 7) hpFill.classList.add('cab-card-health__fill--orange');
      else hpFill.classList.add('cab-card-health__fill--green');
      hpFill.style.width = Math.max(0, Math.min(100, (hpNow / hpMax) * 100)) + '%';
      hpBand.appendChild(hpFill);
      inner.appendChild(hpBand);
    }

    const strip = document.createElement('div');
    strip.className = 'cab-card-strip';
    const strEl = document.createElement('div');
    strEl.className = 'cab-card-strength';
    strEl.textContent = count;
    strip.appendChild(strEl);
    inner.appendChild(strip);

    card.appendChild(inner);
    return card;
  }

  // The tray's card for other surfaces (the dialogs' garrison and class cards): the
  // same painting, no tray click. dialogs.css draws it at half size.
  window.II.ui = window.II.ui || {};
  window.II.ui.armyBar = Object.assign(window.II.ui.armyBar || {}, {
    // opts: { look, hired, band } — a hired unit, drawn in its band's kit (and its line's own figure,
    // MERC_POOL units[].figure) with its iron frame; { special } — a people's special (SPECIAL_UNITS
    // id), its own figure in the porphyry frame
    unitCard: function (cls, tier, count, fid, opts) {
      const f = fid || II.utils.playerKey(), o = opts || {};
      const fd = o.look ? mercCardColours(o.look) : ((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[f]) || {});
      const card = buildCard(cls, tier || 1, count, null, fd, '', f, null, null, 0, 0, o.look || null, !!o.hired, o.special || null, o.band || null);
      card.onclick = null;
      return card;
    },
    // a band for hire as one hired card (the battle sandbox's shelf): its main line's men, the band's in all
    mercBandCard: function (band) {
      const lines = (band.units || []).filter(l => l.n > 0);
      const main = lines.reduce((a, l) => (l.n > a.n ? l : a), lines[0] || { cls: 'light', n: 0 });
      const men = lines.reduce((s, l) => s + l.n, 0) * _cabFigureScale();
      const sf = band.spriteFaction || 'neutral';
      const look = (typeof mercBandLook === 'function' && mercBandLook(band.id)) || sf;
      return II.ui.armyBar.unitCard(main.cls, 1, men, sf, { look, hired: true, band: band.id });
    },
  });

  /** One tray card per warship in a fleet's army.ships[] (naval-combat), in the unit card's
   *  language (unit-cards-v2.md §8): its bow on the sea in its navy's colours, its hull's tier in
   *  the metal and the numeral, its hull's points on the plate, a hull band when it's damaged and a
   *  marines band when its company is short. Its veterancy is in the stat panel. `group`: the ships
   *  of one kind it stands for (a city's docked ships, campaign docks v2) — "×n" on the plate, the
   *  bands their hulls and marines together. */
  function buildShipCard(sh, army, group) {
    const US = window.UnitSprites;
    const owner = (army && army.faction) || II.utils.playerKey(), stats = II.navies.shipStats(sh, owner);
    const all = group && group.length > 1 ? group : null;
    const maxOf = s => s.maxHp || stats.hull || 140, hpOf = s => Math.round((s.hp != null) ? s.hp : maxOf(s));
    const maxHp = all ? all.reduce((t, s) => t + maxOf(s), 0) : maxOf(sh);
    const hp = all ? all.reduce((t, s) => t + hpOf(s), 0) : hpOf(sh);
    const tier = Math.max(1, Math.min(3, Number(sh.tier) || 1));
    const card = document.createElement('div');
    const q = II.navies.squadronOf(sh);   // hired: its squadron's iron frame and coin (naval-v2.md §23)
    card.className = 'cab-card cab-card--art cab-ship-card' + (q ? ' cab-card--hired' : '');
    const men = all ? all.reduce((t, s) => t + shipMarines(s, owner), 0) : shipMarines(sh, owner), menMax = stats.marines * (all ? all.length : 1);
    card.title = (all ? all.length + ' × ' : '') + (q ? q.name + ' · ' : '') + (stats.name || 'Warship') + ' · hull ' + hp + ' / ' + maxHp + ' · marines ' + men + ' / ' + menMax;
    const inner = document.createElement('div');
    inner.className = 'cab-card-inner';
    const art = document.createElement('canvas');
    art.className = 'cab-card-art';
    art.width = US.CARD_W; art.height = US.CARD_H;
    US.paintShipCard(art.getContext('2d'), { fid: (army && army.faction) || II.utils.playerKey(), builder: sh.builder, type: sh.type, tier, hired: !!q });
    inner.appendChild(art);
    if (hp < maxHp) {
      const frac = Math.max(0, hp / maxHp);
      const hpBand = document.createElement('div');
      hpBand.className = 'cab-card-health';
      const hpFill = document.createElement('div');
      hpFill.className = 'cab-card-health__fill cab-card-health__fill--' + (frac <= 0.3 ? 'red' : frac <= 0.7 ? 'orange' : 'green');
      hpFill.style.width = Math.round(frac * 100) + '%';
      hpBand.appendChild(hpFill);
      inner.appendChild(hpBand);
    }
    if (men < menMax) {
      const band = document.createElement('div');
      band.className = 'cab-card-health' + (hp < maxHp ? ' cab-card-health--second' : '');
      const fill = document.createElement('div');
      fill.className = 'cab-card-health__fill cab-card-health__fill--marines';
      fill.style.width = Math.round(men / menMax * 100) + '%';
      band.appendChild(fill);
      inner.appendChild(band);
    }
    const strip = document.createElement('div');
    strip.className = 'cab-card-strip';
    const strEl = document.createElement('div');
    strEl.className = 'cab-card-strength';
    strEl.textContent = all ? '×' + all.length : hp;
    strip.appendChild(strEl);
    inner.appendChild(strip);
    card.appendChild(inner);
    card.onclick = function (e) {
      e.preventDefault(); e.stopPropagation();
      if (card.classList.contains('selected')) { if (typeof window.closeUnitStatPanel === 'function') window.closeUnitStatPanel(); return; }
      document.querySelectorAll('.cab-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      if (typeof window.showShipStatPanel === 'function') window.showShipStatPanel(sh, army);
    };
    return card;
  }

  /** The card colours of a hired band's kit (a faction's map colours; a culture kit's palette). */
  function mercCardColours(look) {
    const US = window.UnitSprites;
    if (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[look]) return FACTION_DATA[look];
    const pal = US && US.paletteFor ? US.paletteFor(look, look) : null;
    return pal ? { dot: pal.tunic, light: pal.accent } : { dot: '#776655', light: '#ccbb99' };
  }

  const _isFleet = a => (typeof isNavalArmy === 'function') && isNavalArmy(a);
  const _esc = s => (typeof escapeHtml === 'function') ? escapeHtml(String(s)) : String(s);
  const _ico = g => '<span class="roman-ico roman-ico--' + g + '" aria-hidden="true"></span>';

  // ── The general's head and card (army-bar-card.js); his orders at its foot ──
  // What is this army's alone: its general, his orders and his state. Its place, men, strength and
  // upkeep are in the army list, and its men are the cards.
  const _gen = army => (typeof armyGeneral === 'function' ? armyGeneral(army) : null);
  function _stateOf(army, gen) {
    const heal = II.generals.woundTurns(gen);   // a wounded general heals: his army holds (generals.js)
    if (heal) return { word: 'Wounded', key: 'wounded', tip: 'His wound heals in ' + heal + (heal === 1 ? ' turn' : ' turns') + '; the army holds till then' };
    const m = II.marches.of(army);   // on a march over several turns (army-marches.js)
    if (m) return { word: '→ ' + m.name + ' · ' + m.turns + ' t', key: 'march', tip: 'Goes on by itself as each turn ends' };
    return army.acted ? { word: 'Acted', key: 'acted', tip: 'Has acted this turn' } : { word: 'Ready', key: 'ready', tip: 'Free to act this turn' };
  }

  // The orders, at his foot: what the army does besides marching and fighting, which are ordered on
  // the map. Two stand in the row (one, when two don't fit beside his state); past them, ⋯ turns the row
  // to the rest, a ‹ to come back — where you pressed it, nothing opens elsewhere.
  function _cmdsOf(army) {
    const items = [];
    const fleet = _isFleet(army);
    // besieging: its siege works in the row (siege-ui.js), a toggle
    if (II.siege && II.siege.ui.tabOf(army)) {
      const s = II.siege.ui.tabLabel(army);
      items.push({ cmd: 'siege', glyph: s.glyph, word: s.word, pressed: _view === 'siege', tip: 'The siege\'s works, its city, the storm' + (s.n ? ' · ' + s.n : '') });
    }
    const far = II.marches.cmd(army);   // a march over several turns, or its halt
    if (far) items.push(far);
    // the garrison of a city of yours (not an ally's the army is passing through)
    if (!fleet && regionOwnedByPlayer(R(army.locationId))) {
      items.push({ cmd: 'garrison', glyph: 'urbs', word: 'Garrison ⇄', off: !!army.acted,
        tip: 'Send troops to the garrison here, or take troops from it.' });
    }
    const other = (typeof playerArmiesAtRegion === 'function')
      ? playerArmiesAtRegion(army.locationId).find(a => a.id !== army.id) : null;
    if (other) items.push({ cmd: 'reorganize', arg: other.id, glyph: 'vexillum', word: 'Reorganize', tip: 'Move units between the armies here.' });
    const full = u => (u.special && II.armies.unitFullFigures) ? II.armies.unitFullFigures(u) : _cabFigureScale();
    if (Array.isArray(army.units) && army.units.some(u => u && !u.isMerc && (u.figureCount || 0) > 0 && (u.figureCount || 0) < full(u))) {
      items.push({ cmd: 'consolidate', glyph: 'cohors', word: 'Consolidate', tip: 'Merge damaged units of the same kind to free places.' });
    }
    if (fleet) {
      items.push({ cmd: 'disband', glyph: 'navis', word: 'Disband fleet',
        tip: 'Lay up the ships at an adjacent harbour (scuttled if none) and free the admiral.' });
    }
    return items;
  }
  function _cmdBtn(it) {
    return '<button type="button" class="cab-btn' + (it.go ? ' cab-btn--go' : '') + '"'
      + ' data-cmd="' + it.cmd + '"' + (it.arg ? ' data-arg="' + _esc(it.arg) + '"' : '') + (it.pressed != null ? ' aria-pressed="' + !!it.pressed + '"' : '')
      + (it.off ? ' disabled' : '') + (it.tip ? ' title="' + _esc(it.tip) + '"' : '') + '>'
      + (it.glyph ? _ico(it.glyph) : '') + _esc(it.word) + '</button>';
  }
  let _cmdPage = 0;   // ⋯ pressed: the row shows the rest
  function _renderCmds(items, note, room) {
    const el = document.getElementById('cab-cmds');
    if (!el) return;
    room = room || 2;
    const rest = items.length > room ? items.slice(room) : [];
    if (!rest.length) _cmdPage = 0;
    el.innerHTML = (_cmdPage && rest.length
      ? '<button type="button" class="cab-btn cab-btn--more" data-cmd="less" title="Back">‹</button>' + rest.map(_cmdBtn).join('')
      : items.slice(0, room).map(_cmdBtn).join('') + (rest.length ? '<button type="button" class="cab-btn cab-btn--more" data-cmd="more" title="More orders: ' + _esc(rest.map(i => i.word).join(', ')) + '">⋯</button>' : ''))
      + (note ? '<span class="cab-cmds__note">' + _esc(note) + '</span>' : '');
    if (!note && room > 1 && el.scrollWidth > el.clientWidth + 1) _renderCmds(items, note, room - 1);
  }

  let _deployGen = null;   // the general awaiting troops (showGeneralDeployBar)
  // An order pressed (his foot, the line's rest under ⋯); the banner and its choices; a levy or a hire
  // on the line; Scout on a host's line. One handler for the dock, while an army has it.
  function _onDock(ev) {
    const b = document.body.classList;
    if (!b.contains('show-army-bar') || !ev.target.closest) return;
    const t = ev.target;
    const sc = t.closest('[data-scout]');
    if (sc) { if (!sc.disabled && typeof scoutHost === 'function') { ev.stopPropagation(); scoutHost(sc.getAttribute('data-scout')); } return; }
    const army = G.selectedArmy && G.armies ? G.armies[G.selectedArmy] : null;
    const gen = _deployGen && G.generals ? G.generals[_deployGen] : null;
    const std = t.closest('[data-std-dev],[data-std-dye]');
    if (std) {
      ev.stopPropagation();
      const g = army && _gen(army);
      if (!g || std.disabled) return;
      const cur = II.standards.of(g), dev = std.getAttribute('data-std-dev'), dye = std.getAttribute('data-std-dye');
      if (II.generals.setStandard(g.id, { device: dev || cur.device, dye: dye || cur.dye })) {
        window.showArmyBar(army.id);
        if (typeof renderArmyNavigator === 'function') renderArmyNavigator(army.id);
        if (typeof drawMap === 'function') drawMap();
      }
      return;
    }
    if (t.closest('[data-mark]')) { ev.stopPropagation(); if (army) { _rail = _rail === 'banner' ? null : 'banner'; window.showArmyBar(army.id); } return; }
    const sg = t.closest('#cab-tabs [data-siege-set]');   // a siege work picked on the line (siege-ui.js)
    if (sg) { if (army && !sg.disabled) II.siege.ui.click(ev, army); return; }
    const la = t.closest('#cab-tabs [data-lead-ashore]');   // another general leads the landing (armies-aboard.js)
    if (la) {
      ev.stopPropagation();
      if (army && II.aboard.setLead(army, la.getAttribute('data-lead-ashore'))) { window.showArmyBar(army.id); if (typeof drawMap === 'function') drawMap(); }
      return;
    }
    const lv = t.closest('#cab-tabs [data-levy], #cab-tabs [data-hire]');
    if (lv) { if (!lv.disabled && army) { ev.stopPropagation(); _levyOrHire(ev, lv, army); } return; }
    const c = t.closest('[data-cmd]');
    if (!c || c.disabled) return;
    ev.stopPropagation();
    const cmd = c.getAttribute('data-cmd'), arg = c.getAttribute('data-arg');
    if (cmd === 'deploy') { if (gen && typeof deployArmy === 'function') deployArmy(gen.homeRegionId); return; }
    if (cmd === 'launch') { if (gen && typeof openFleetLaunchModal === 'function') openFleetLaunchModal(gen.homeRegionId, gen.id); return; }
    if (cmd === 'takeover') { if (gen && typeof _deployBarReorg === 'function') _deployBarReorg(gen.id, arg); return; }
    if (!army) return;
    if (cmd === 'more' || cmd === 'less') { _cmdPage = cmd === 'more' ? 1 : 0; window.showArmyBar(army.id); return; }
    if (cmd === 'siege') { _view = _view === 'siege' ? 'army' : 'siege'; _offer = null; _page = 0; _rail = null; window.showArmyBar(army.id); return; }
    _cmdPage = 0;
    if (cmd === 'marchto') { II.marches.choose(army); return; }
    if (cmd === 'halt') { II.marches.drop(army); window.showArmyBar(army.id); drawMap(); return; }
    if (cmd === 'garrison' && typeof openGarrisonExchange === 'function') openGarrisonExchange(army.id);
    else if (cmd === 'reorganize' && typeof openArmyReorganizeModal === 'function') openArmyReorganizeModal(army.id, arg);
    else if (cmd === 'consolidate' && typeof consolidateArmy === 'function') consolidateArmy(army.id);
    else if (cmd === 'disband' && typeof disbandFleet === 'function') {
      disbandFleet(army.id);
      if (typeof hideArmyBar === 'function') hideArmyBar();
    }
  }

  // ── The force: one row of cards, no tabs (campaign docks v2) ───────────────
  // An army: its cards, each with its name under it, then a + card for the room left ("n free"). A
  // fleet: its warships, then the men aboard under their bracket, and a + beside a harbour of yours.
  // A + turns the row into the offers — a card back, then the levies (your people's men) and the
  // bands for hire (a fleet's: the squadrons) — the picked one's line and its button on the line over
  // the cards. Besieging, the Siege order shows its works instead. The view holds while the same army
  // stays selected.
  const CARD_W = 68, CARD_GAP = 6;
  let _view = 'army', _viewFor = null, _offer = null, _offers = {}, _rail = null, _page = 0;
  const RULE = '<span class="cd-rule" aria-hidden="true"></span>';
  function _resetView(armyId) {
    if (_viewFor === armyId) return;
    _viewFor = armyId; _view = 'army'; _offer = null; _rail = null; _page = 0; _cmdPage = 0;
  }
  // a card with its name under it
  function _named(card, name) {
    const w = document.createElement('span');
    w.className = 'dk-named';
    w.appendChild(card);
    const n = document.createElement('span');
    n.className = 'dk-named__n';
    n.textContent = name || '';
    w.appendChild(n);
    return w;
  }
  // the room left, as one card: a +, how many places are free — "full" when none are (the offers still
  // open, each saying why it can't be raised)
  function _plusHtml(n, tip) {
    return '<span class="dk-named"><button type="button" class="cab-slot dk-plus' + (n < 1 ? ' is-full' : '') + '" data-offers title="' + _esc(tip) + '">+'
      + '<i>' + (n < 1 ? 'full' : n + ' free') + '</i></button><span class="dk-named__n"></span></span>';
  }
  // Every unit has its card, hired or your own (mercenaries-v2.md).
  function _unitCards(army) {
    return Array.isArray(army.units) ? army.units.filter(Boolean).length : 0;
  }

  function _buildForce(army) {
    _resetView(army.id);
    const fleet = _isFleet(army);
    if (_view === 'siege' && !(II.siege && II.siege.ui.tabOf(army))) _view = 'army';
    if (_view === 'offers' && fleet && !(II.navalHired && II.navalHired.here(army))) _view = 'army';
    const tabsEl = document.getElementById('cab-tabs');
    const tray = document.getElementById('cab-tray-cards');
    if (!tabsEl || !tray) return;
    tabsEl.innerHTML = '<div class="cd-rail" hidden></div>';
    tray.setAttribute('data-tab', _view === 'army' ? (fleet ? 'fleet' : 'army') : _view);
    const b = document.body.classList;
    b.remove('cab-rows-2', 'cab-rows-3', 'cab-rows-4', 'cab-has-shelf');
    b.toggle('cab-siege', _view === 'siege');
    tray.innerHTML = '';
    if (_view === 'siege') {
      tray.innerHTML = II.siege.ui.html(army);
      II.siege.ui.paint(tray);
      _page = fitRow(tray, _page);
    } else if (_view === 'offers') {
      _offersInto(tray, army);
    } else if (fleet) {
      window._cabTraySelectedStack = null;
      const ships = Array.isArray(army.ships) ? army.ships : [];
      const row = document.createElement('div');
      row.className = 'cd-grp';
      row.innerHTML = '<div class="cd-grp__cards"></div>';
      ships.forEach(sh => row.firstChild.appendChild(_named(buildShipCard(sh, army), (II.navies.shipStats(sh, army.faction) || {}).name)));
      if (II.navalHired && II.navalHired.here(army)) row.firstChild.insertAdjacentHTML('beforeend', _plusHtml(1, 'Hire a squadron (beside a harbour of yours)'));
      tray.appendChild(row);
      // the men under the general they sail with (armies-aboard.js); one party alone: aboard
      const ps = II.aboard.ashore(army);
      ps.forEach(p => {
        tray.insertAdjacentHTML('beforeend', RULE + '<div class="cd-grp"><span class="cd-grp__brk">' + (ps.length < 2 ? 'aboard' : p.gen ? '<span>' + _esc(p.units.length < 3 ? p.gen.name.split(' ').pop() : p.gen.name) + '</span>' : '<span>no general</span>') + '</span><div class="cd-grp__cards"></div></div>');
        _fillUnits(army, tray.lastElementChild.querySelector('.cd-grp__cards'), p.units);
      });
    } else {
      _fillUnits(army, tray);
      const room = (typeof armyUnitStackCapacityRemaining === 'function') ? armyUnitStackCapacityRemaining(army) : 0;
      tray.insertAdjacentHTML('beforeend', _plusHtml(room, room > 0 ? 'Levy or hire: ' + room + (room === 1 ? ' place' : ' places') + ' left' : 'The army is full: no levy or band fits'));
    }
    if (_view === 'offers') _page = fitRow(tray, _page);
    else if (_view === 'army') _fitArmyRow(tray);
    _renderRail(army);
  }

  // The offers in the row: the shelf's own offers (army-ui.js, armies-naval-hired.js), each card with
  // its name under it; its price and its why go to the line when it is picked.
  function _offersInto(tray, army) {
    const fleet = _isFleet(army);
    const levy = fleet ? '' : (typeof renderArmyRecruitTabHtml === 'function' ? renderArmyRecruitTabHtml(army) : '');
    const hire = fleet ? II.navalHired.marketHtml(army) : (typeof renderArmyMercTabHtml === 'function' ? renderArmyMercTabHtml(army) : '');
    tray.innerHTML = '<button type="button" class="cd-card dk-back" data-offers-back>' + _ico(fleet ? 'navis' : 'cohors').replace('roman-ico ', 'roman-ico cd-card__g ')
      + '<span class="cd-card__name">‹ ' + (fleet ? 'Fleet' : II.flavour.t('army')) + '</span></button>' + RULE
      + (levy ? '<div class="cd-grp"><span class="cd-grp__brk">levy</span><div class="cd-grp__cards dk-offers">' + levy + '</div></div>' + RULE : '')
      + '<div class="cd-grp"><span class="cd-grp__brk">hire</span><div class="cd-grp__cards dk-offers">' + hire + '</div></div>';
    if (fleet) _paintSquadrons(tray, army);
    else { _paintOffers(tray); _paintBands(tray); }
    _offers = {};
    tray.querySelectorAll('.cab-shelf__offer').forEach((o, i) => {
      const b = o.querySelector('.cab-btn'), why = o.querySelector('.cab-shelf__why');
      const levyAt = b && b.getAttribute('data-levy'), hireAt = b && b.getAttribute('data-hire');
      const lines = [...o.querySelectorAll('.cab-band__unit')];
      const ships = lines.filter(l => l.hasAttribute('data-ship-type')).reduce((s, l) => s + (+l.getAttribute('data-n') || 0), 0);
      const units = lines.filter(l => !l.hasAttribute('data-ship-type')).reduce((s, l) => s + (+l.getAttribute('data-n') || 0), 0);
      const str = o.querySelector('.cab-card-strength');
      const key = 'o' + i;
      _offers[key] = {
        name: (o.querySelector('.cab-shelf__name') || {}).textContent || '',
        verb: o.hasAttribute('data-recruit-cls') || levyAt ? 'Levy' : 'Hire',
        glyph: hireAt || units || ships ? 'nummi' : 'miles',
        fact: ships ? '+' + ships + (ships === 1 ? ' ship' : ' ships') : units && !o.hasAttribute('data-recruit-cls') && !levyAt ? '+' + units + (units === 1 ? ' unit' : ' units')
          : (str ? str.textContent : _cabFigureScale()) + ' men',
        attr: levyAt ? 'data-levy="' + _esc(levyAt) + '"' : hireAt ? 'data-hire="' + _esc(hireAt) + '"' : '',
        price: b ? b.textContent : '', poor: !!(b && b.disabled), poorTip: b ? b.getAttribute('title') || '' : '',
        why: why ? why.textContent : '',
      };
      if (b) b.remove();
      if (why) why.remove();
      o.setAttribute('data-dkoffer', key);
      if (key === _offer) o.classList.add('is-sel');
    });
    if (_offer && !_offers[_offer]) _offer = null;
  }

  // The line over the cards: the banner's choices, a picked siege tile's works, or the picked offer —
  // its name, what it adds, and its button (its price, or why it can't).
  function _renderRail(army) {
    const el = document.querySelector('#cab-tabs .cd-rail');
    if (!el) return;
    const gen = army && _gen(army);
    let html = '';
    if (_rail === 'banner' && gen && II.ui.armyCard) html = II.ui.armyCard.bannerHtml(gen);
    else if (_view === 'siege' && II.siege && II.siege.ui.pickHtml) html = II.siege.ui.pickHtml(army);
    else if (_view === 'offers' && _offer && _offers[_offer]) {
      const o = _offers[_offer];
      const btn = o.why ? '<button type="button" class="cab-btn" disabled>' + _esc(o.why) + '</button>'
        : '<button type="button" class="cab-btn' + (o.poor ? '' : ' cab-btn--go') + '" ' + o.attr + (o.poor ? ' disabled title="' + _esc(o.poorTip) + '"' : '')
          + (o.verb === 'Levy' && !o.poor ? ' title="Shift+click: up to five tries"' : '') + '>' + _esc(o.verb + ' · ' + o.price) + '</button>';
      html = '<span class="cd-rail__well">' + _ico(o.glyph).replace('roman-ico ', 'roman-ico cd-rail__g ') + '<span class="cd-rail__name">' + _esc(o.name) + '</span>'
        + '<span class="cd-rail__facts"><span class="cd-fact">' + _ico(_isFleet(army) ? 'navis' : 'cohors') + _esc(o.fact) + '</span></span>' + btn + '</span>';
    }
    else if (_view === 'army' && army && _isFleet(army) && II.ui.armyCard) html = II.ui.armyCard.aboardHtml(army);
    el.innerHTML = html;
    el.hidden = !html;
    // several generals on a narrow line: their last names, then fewer words
    const ab = el.querySelector('.dk-aboard');
    const cut = () => ab.scrollWidth > ab.clientWidth + 1 || [...ab.querySelectorAll('.dk-aboard__name')].some(n => n.scrollWidth > n.clientWidth + 1);
    ['is-tight', 'is-tighter'].forEach(k => { if (ab && cut()) ab.classList.add(k); });
    if (_rail === 'banner' && gen && html) II.ui.armyCard.paintBanner(el, gen);
    // a siege tile's works on a narrow line: their glyphs go first, then the tile's name (the tile is lit)
    const sg = el.querySelector('.sg-rail');
    if (sg && sg.scrollWidth > sg.clientWidth + 1) sg.classList.add('is-tight');
    if (sg && sg.scrollWidth > sg.clientWidth + 1) sg.classList.add('is-tighter');
  }

  /** After a rebuild (a refresh after a levy, say), keep the same unit selected. */
  function _reapplyCabTraySelection(army, container, preserved) {
    if (!preserved || !army || !container) return;
    // individual-units PR 5a: prefer unit-id reselection. Falls back to
    // (cls, tier) for legacy preserved-selection records.
    if (preserved.unitId && Array.isArray(army.units)) {
      const unit = army.units.find(u => u && u.id === preserved.unitId);
      if (!unit) return;
      window._cabTraySelectedStack = {
        fid: preserved.fid || II.utils.playerKey(),
        cls: unit.cls,
        tier: unit.tier,
        count: _cabUnitFigures(unit),
        armyId: army.id,
        unitId: unit.id,
      };
      const card = container.querySelector('.cab-card[data-cab-unitid="' + unit.id + '"]');
      if (card) card.classList.add('selected');
      return;
    }
    if (!preserved.cls) return;
    const tier = Math.max(1, Math.min(3, Number(preserved.tier) || 1));
    const line = army.comp && army.comp[preserved.cls];
    if (!line) return;
    const cnt = Math.round(Number(line['t' + tier] || 0));
    if (cnt <= 0) return;
    window._cabTraySelectedStack = {
      fid: preserved.fid || II.utils.playerKey(),
      cls: preserved.cls,
      tier: tier,
      count: cnt,
      armyId: army.id
    };
    const card = container.querySelector(
      '.cab-card[data-cab-cls="' + preserved.cls + '"][data-cab-tier="' + tier + '"]'
    );
    if (card) card.classList.add('selected');
  }

  /** The army's cards (or, for a fleet, the troops aboard): one a unit, best first — tier, then
   *  experience, then heavy / light / cavalry / archers — then the hired; each with its name under
   *  it, so each unit's own strength shows. only: these of its units (a fleet's party). */
  function _fillUnits(army, tray, only) {
    const sel = window._cabTraySelectedStack;
    const preserved = (sel && sel.armyId === army.id && (sel.unitId || sel.cls))
      ? { fid: sel.fid, cls: sel.cls, tier: sel.tier, unitId: sel.unitId || null, armyId: army.id } : null;
    window._cabTraySelectedStack = null;

    const fid = II.utils.playerKey();
    const spriteKey = (typeof resolveBattleSpriteId === 'function') ? resolveBattleSpriteId(fid) : fid;
    const facData = (typeof fac === 'function') ? fac(spriteKey) : { dot: '#cc1100', border: '#ff5533', light: '#ff9977' };
    const tree = (typeof getTroopTree === 'function') ? getTroopTree(fid)
      : ((typeof TROOP_TREES !== 'undefined') ? TROOP_TREES[fid] : null);
    const nameOf = (cls, tier) => (tree && tree[cls] && tree[cls][tier - 1])
      ? tree[cls][tier - 1].name : cls.charAt(0).toUpperCase() + cls.slice(1);
    if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(army);

    let n = 0;
    const order = { heavy: 1, light: 2, cav: 3, arc: 4 };
    const units = only || (Array.isArray(army.units) ? army.units : []);
    units.filter(u => u && !u.isMerc)
      .sort((a, b) => (b.tier - a.tier) || ((b.xp || 0) - (a.xp || 0)) || ((order[a.cls] || 9) - (order[b.cls] || 9)))
      .forEach(u => {
        const sp = u.special && II.armies.specialById ? II.armies.specialById(u.special) : null;
        const name = sp ? sp.name : nameOf(u.cls, u.tier);
        tray.appendChild(_named(buildUnitCard(u, spriteKey, facData, name, fid, army.id), name));
        n++;
      });
    // the hired units, a card each: their band's men in its kit, its line's name
    const looks = (typeof mercUnitLooks === 'function') ? mercUnitLooks(army) : {};
    units.filter(u => u && u.isMerc).forEach(u => {
      const sf = u.spriteFaction || 'neutral', look = looks[u.id] || sf, fc = _cabUnitFigures(u);
      const line = typeof mercLine === 'function' ? mercLine(u.band, u.cls) : null;
      const name = u.name || (line && line.name) || nameOf(u.cls, u.tier || 1);
      const card = buildCard(u.cls, u.tier || 1, fc, sf, mercCardColours(look), name,
        sf, army.id, null, fc, _cabFigureScale(), look, true, null, u.band || null);
      card.setAttribute('data-cab-unitid', u.id);
      tray.appendChild(_named(card, name));
      n++;
    });
    _reapplyCabTraySelection(army, tray, preserved);
    return n;
  }

  // The levies' offers carry the unit's own card (army-ui.js leaves a [data-offer] place).
  function _paintOffers(tray) {
    const fid = II.utils.playerKey();
    tray.querySelectorAll('[data-offer]').forEach(ph => {
      ph.appendChild(II.ui.armyBar.unitCard(ph.getAttribute('data-offer'), 1, _cabFigureScale(), fid));
    });
    // the people's special (army-ui.js _specialOfferHtml): its card, at its own strength
    tray.querySelectorAll('[data-offer-special]').forEach(ph => {
      const sp = II.armies.specialById(ph.getAttribute('data-offer-special'));
      if (sp) ph.appendChild(II.ui.armyBar.unitCard(sp.cls, 1, sp.figures, fid, { special: sp.id }));
    });
  }

  // A levy or a hire, from the line's button.
  function _levyOrHire(ev, b, army) {
    if (b.hasAttribute('data-levy')) {
      if (typeof recruitArmyTierUnitUi === 'function') recruitArmyTierUnitUi(ev, army.id, b.getAttribute('data-levy'), 1);
      return;
    }
    // a squadron hired: back to the fleet, where its ships now stand
    if (_isFleet(army)) {
      if (II.navalHired.hire(army.id, b.getAttribute('data-hire'))) { _view = 'army'; _offer = null; window.showArmyBar(army.id); }
      return;
    }
    // a band hired: back to the army, where its card now stands
    const had = !!army.mercHiredThisTurn;
    if (typeof hireMercenaries === 'function') hireMercenaries(army.id, b.getAttribute('data-hire'));
    if (!had && army.mercHiredThisTurn) { _view = 'army'; _offer = null; window.showArmyBar(army.id); }
  }
  function _onTrayClick(ev) {
    if (!ev.target.closest) return;
    const army = G.selectedArmy && G.armies ? G.armies[G.selectedArmy] : null;
    if (_view === 'siege') {
      if (army && II.siege.ui.click(ev, army)) return;
    }
    if (!army || !document.body.classList.contains('show-army-bar')) return;
    const t = ev.target;
    const pg = t.closest('[data-dkpage]');
    if (pg) {
      ev.stopPropagation();
      _page += +pg.getAttribute('data-dkpage');
      const tray = document.getElementById('cab-tray-cards');
      if (_view === 'army') _fitArmyRow(tray, true); else _page = fitRow(tray, _page);
      return;
    }
    if (t.closest('[data-offers]')) { ev.stopPropagation(); _view = 'offers'; _offer = null; _rail = null; _page = 0; window.showArmyBar(army.id); return; }
    if (t.closest('[data-offers-back]')) { ev.stopPropagation(); _view = 'army'; _offer = null; _page = 0; window.showArmyBar(army.id); return; }
    const o = t.closest('[data-dkoffer]');
    if (o) {
      ev.stopPropagation();
      const k = o.getAttribute('data-dkoffer');
      _offer = _offer === k ? null : k;
      if (_offer && _rail) { _rail = null; window.showArmyBar(army.id); return; }   // the banner's choices or the rest of the orders give way
      document.querySelectorAll('#cab-tray-cards [data-dkoffer]').forEach(x => x.classList.toggle('is-sel', x.getAttribute('data-dkoffer') === _offer));
      _renderRail(army);
    }
  }
  /** Open a view of the dock's army: 'siege' its works, 'recruit' / 'merc' the offers, else its cards
   *  (the merc market's entry point, modals.js openMercPicker; a siege begun, armies.js). */
  function _openTab(k) {
    const a = G.selectedArmy && G.armies ? G.armies[G.selectedArmy] : null;
    if (!a) return;
    _resetView(a.id);
    _view = k === 'siege' ? 'siege' : (k === 'recruit' || k === 'merc') ? 'offers' : 'army';
    _offer = null; _page = 0;
    window.showArmyBar(a.id);
  }

  // ── Public API ────────────────────────────────────────────────────────────

  function _closePvAndCityNav() {
    if (typeof closeProvinceView === 'function') closeProvinceView();
    var _cnSidebar = document.getElementById('city-nav-sidebar');
    if (_cnSidebar) _cnSidebar.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('show-popup-overview');
    document.body.classList.remove('city-nav-hidden');
  }

  // what the dock holds, till a town opens in it: it goes down as it stood (army-bar.css)
  function _holdsArmy() {
    document.body.classList.remove('dock-town');
    document.body.classList.add('dock-army');
    document.getElementById('cab-tabs').classList.remove('is-tight');   // (a town on its way down leaves it)
  }

  function _closeArmyNav() {
    const sidebar = document.getElementById('army-nav-sidebar');
    if (sidebar) sidebar.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('show-army-nav');
    if (II.nav) II.nav.unregisterLayer('cab:army-nav');
    G.selectedArmy = null;
    document.body.classList.remove('show-army-bar', 'mode-army', 'cab-siege');   // (its other modes stay as it goes down: the next to open sets its own)
    _rail = null;
    if (typeof closeCabUnitDetailPanel === 'function') closeCabUnitDetailPanel();
    window._cabTraySelectedStack = null;
    if (typeof updateSidebar === 'function') updateSidebar();
    if (typeof drawMap === 'function') drawMap();
  }

  function _anForcePower(army) {
    if (!army) return 0;
    if (Array.isArray(army.units) && army.units.length) {
      var pow = 0;
      army.units.forEach(function(u) {
        var tier = u.tier || 1;
        var figs = u.figureCount || 0;
        var mult = u.cls === 'cav' ? 2.2 : u.cls === 'arc' ? 1.4 : u.cls === 'light' ? 0.8 : 1.0;
        pow += figs * tier * mult;
      });
      return Math.round(pow);
    }
    var heavy = Number(army.troops || 0);
    var light = Number(army.lightInf || 0);
    var cav   = Number(army.cavalry  || 0);
    var arc   = Number(army.archers  || 0);
    return Math.round(heavy * 1.0 + light * 0.8 + cav * 2.2 + arc * 1.4);
  }

  // ── The army list: each army's facts, for comparing them ──────────────────
  // Its general, place, men by kind, whether it can still act, its strength and its upkeep.
  // The dock doesn't repeat them.
  function _anComp(army) {
    const units = Array.isArray(army.units) ? army.units : [];
    if (_isFleet(army)) {
      const ships = Array.isArray(army.ships) ? army.ships : [];
      const m = ships.filter(s => s && s.type === 'missile').length;
      const aboard = units.reduce((s, u) => s + (u.figureCount || 0), 0);
      return _ico('navis') + (ships.length - m) + (m ? _ico('arcus') + m : '') + (aboard ? _ico('cohors') + aboard : '');
    }
    let inf = 0, cav = 0, arc = 0;
    units.forEach(u => {
      const f = u.figureCount || 0;
      if (u.cls === 'cav') cav += f; else if (u.cls === 'arc') arc += f; else inf += f;
    });
    return _ico('cohors') + inf + _ico('equites') + cav + _ico('sagittarii') + arc;
  }
  function _anPlace(army) {
    const loc = (typeof R === 'function') ? R(army.locationId) : null;
    if (!loc) return '';
    const pg = (typeof PROVINCE_GROUPS !== 'undefined' && loc.province && PROVINCE_GROUPS[loc.province]) || null;
    return loc.name + (pg && pg.name && pg.name !== loc.name ? ' · ' + pg.name : '');
  }

  let _anSort = 'strength', _anSelected = null;
  function renderArmyNavigator(selectedArmyId) {
    const sidebar = document.getElementById('army-nav-sidebar');
    const list = document.getElementById('army-navigator-list');
    if (!sidebar || !list) return;
    _anSelected = selectedArmyId;

    sidebar.setAttribute('aria-hidden', 'false');
    document.body.classList.add('show-army-nav');
    if (II.nav) II.nav.registerLayer('cab:army-nav', {
      priority: II.nav.NAV_PRI.CAB_NAV,
      // Hidden under an open chronicle (style.css): Esc closes the chronicle first.
      isOpen: () => document.body.classList.contains('show-army-nav')
        && !document.body.classList.contains('show-popup-chronicle'),
      close: _closeArmyNav,
      label: 'Army navigator',
    });

    const armies = Object.values((G && G.armies) || {}).filter(a => a && (!a.faction || II.utils.isPlayerKey(a.faction)));
    // Free to act this turn: not spent, and its general not healing a wound (it holds — generals.js).
    const ready = a => !a.acted && !II.generals.armyHeals(a);
    armies.sort((a, b) => {
      if (_anSort === 'location') return _anPlace(a).localeCompare(_anPlace(b));
      if (_anSort === 'ready' && ready(a) !== ready(b)) return ready(a) ? -1 : 1;
      return _anForcePower(b) - _anForcePower(a);
    });
    const count = document.getElementById('army-navigator-count');
    if (count) count.textContent = armies.length ? '· ' + armies.length : '';
    document.querySelectorAll('#army-nav-sort [data-sort]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-sort') === _anSort));
    });

    const row = army => {
      const gen = (typeof armyGeneral === 'function') ? armyGeneral(army) : null;
      const src = (gen && typeof generalPortraitImageSrc === 'function') ? generalPortraitImageSrc(gen) : null;
      const up = (typeof computeArmyUpkeepGold === 'function') ? computeArmyUpkeepGold(army) : 0;
      // its state: Ready, Spent, or Wounded — its general heals and it holds (the turns are in the dock)
      const st = II.generals.armyHeals(army) ? 'wounded' : army.acted ? 'spent' : 'ready', far = st !== 'wounded' && II.marches.of(army);
      const name = gen ? gen.name : II.flavour.adj('Cap') + (_isFleet(army) ? ' Fleet' : ' Army');
      return '<div class="an-row' + (army.id === selectedArmyId ? ' an-selected' : '') + '" data-anid="' + _esc(army.id) + '">'
        + '<span class="an-row__who"><span class="an-row__bust">' + (src ? '<img src="' + _esc(src) + '" alt="" decoding="async">' : _ico(_isFleet(army) ? 'navis' : 'vexillum')) + '</span>'
        + (gen ? '<span class="an-row__mark" data-gen="' + _esc(gen.id) + '"></span>' : '') + '</span>'
        + '<span class="an-row__txt"><span class="an-row__name">' + _esc(name) + '</span>'
        + '<span class="an-row__place">' + _esc(far ? R(army.locationId).name + ' → ' + far.name : _anPlace(army)) + '</span>'
        + '<span class="an-row__comp">' + _anComp(army) + '</span></span>'
        + '<span class="an-row__side"><span class="an-row__status an-row__status--' + (far ? 'busy' : st) + '">'
        + (far ? far.turns + (far.turns === 1 ? ' turn' : ' turns') : st.charAt(0).toUpperCase() + st.slice(1)) + '</span>'
        + '<span class="an-row__pow">' + _anForcePower(army) + ' pw</span>'
        + (up ? '<span class="an-row__up">−' + up + ' Au</span>' : '') + '</span>'
        + '</div>';
    };
    fitList(list, document.getElementById('army-nav-pages'), armies, row, _anPaging,
      armies.findIndex(a => a.id === selectedArmyId), selectedArmyId, '<div class="an-empty">No armies in the field.</div>');
    if (II.ui.armyCard) list.querySelectorAll('.an-row__mark[data-gen]').forEach(m => {
      const g = G.generals && G.generals[m.getAttribute('data-gen')], cv = g && II.ui.armyCard.listMark(g);
      if (cv) m.appendChild(cv);
    });
  }

  // A side list that never scrolls (the army list, the city list — province-ui.js): its rows in
  // full while they all fit, one line each (.is-compact) when they don't, and past that in pages,
  // ‹ 1 / 2 › in its head, the page holding the open row shown. paging: { page, pageFor }, the
  // caller's; open: the open row's index and key. → true when the rows went to one line.
  const _anPaging = { page: 0, pageFor: null };
  function fitList(listEl, pager, items, row, paging, openIdx, openKey, empty) {
    if (pager) pager.hidden = true;
    listEl.classList.remove('is-compact');
    listEl.innerHTML = items.length ? items.map(row).join('') : empty;
    const over = () => listEl.scrollHeight > listEl.clientHeight + 1;
    if (!items.length || !listEl.clientHeight || !over()) return false;
    listEl.classList.add('is-compact');
    if (over()) {
      const per = Math.max(1, Math.floor(listEl.clientHeight / listEl.firstElementChild.offsetHeight));
      const pages = Math.ceil(items.length / per);
      if (openKey && openKey !== paging.pageFor && openIdx >= 0) paging.page = Math.floor(openIdx / per);
      paging.pageFor = openKey;
      paging.page = Math.max(0, Math.min(pages - 1, paging.page));
      listEl.innerHTML = items.slice(paging.page * per, (paging.page + 1) * per).map(row).join('');
      if (pager) {
        pager.hidden = false;
        pager.querySelector('i').textContent = (paging.page + 1) + ' / ' + pages;
        pager.querySelector('[data-page="-1"]').disabled = paging.page === 0;
        pager.querySelector('[data-page="1"]').disabled = paging.page === pages - 1;
      }
    }
    return true;
  }
  // a pager's ‹ ›, and a list refitted when its room changes (the dock grew, the window shrank)
  function wirePager(pagerId, paging, redraw) {
    const p = document.getElementById(pagerId);
    if (p) p.addEventListener('click', function (ev) {
      const b = ev.target.closest && ev.target.closest('[data-page]');
      if (!b || b.disabled) return;
      paging.page += Number(b.getAttribute('data-page'));
      redraw();
    });
  }
  function watchList(listEl, redraw) {
    let queued = false;
    new ResizeObserver(function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        if (listEl.clientHeight && listEl.scrollHeight > listEl.clientHeight + 1) redraw();
      });
    }).observe(listEl);
  }

  function _onArmyRowClick(ev) {
    const row = ev.target.closest && ev.target.closest('.an-row');
    const aid = row && row.getAttribute('data-anid');
    if (!aid || !G.armies || !G.armies[aid]) return;
    const a = G.armies[aid];
    G.selectedArmy = aid;
    G.selected = a.locationId;
    window.showArmyBar(aid);
    const locR = (typeof R === 'function' && a.locationId) ? R(a.locationId) : null;
    if (locR && II.map && II.map.centreOn) II.map.centreOn(locR);
    if (typeof updateSidebar === 'function') updateSidebar();
  }
  function _onArmySort(ev) {
    const b = ev.target.closest && ev.target.closest('[data-sort]');
    if (!b) return;
    _anSort = b.getAttribute('data-sort');
    renderArmyNavigator(_anSelected);
  }

  window.renderArmyNavigator = renderArmyNavigator;
  window.closeArmyNav = _closeArmyNav;

  // ── A general awaiting troops: the general's half alone ───────────────────
  // jumpToGeneral shows it when the general has no army: raise one from the garrison, or
  // reorganize with the army beside him; an admiral launches a fleet from the docked ships.
  window.showGeneralDeployBar = function (generalId) {
    const gen = G && G.generals && G.generals[generalId];
    if (!gen) return;
    _closePvAndCityNav();
    _deployGen = gen.id;
    const region = (typeof R === 'function' && gen.homeRegionId) ? R(gen.homeRegionId) : null;
    const where = region ? region.name : '';
    const items = [];
    let note = '';
    if (typeof isAdmiral === 'function' && isAdmiral(gen)) {
      const c = (typeof harborShipCounts === 'function' && region) ? harborShipCounts(region) : { total: 0, assault: 0, missile: 0, mending: 0 };
      items.push({ cmd: 'launch', glyph: 'navis', word: 'Launch fleet', go: true, off: !c.total,
        tip: c.total ? c.assault + ' assault and ' + c.missile + ' missile ships ready.' : '' });
      if (!c.total) note = c.mending ? 'The ships at ' + where + ' mend this turn; they sail from the next.' : 'No warships at ' + where + ' — build them at its harbour.';
      if (II.ui.armyCard) II.ui.armyCard.render(gen, { fleet: true, line: (typeof generalRank === 'function' ? generalRank(gen) + ' · ' : '') + 'awaiting a fleet at ' + where });
    } else {
      const spare = region ? II.modals.garrisonSpare(region) : 0;
      items.push({ cmd: 'deploy', glyph: 'cohors', word: 'Deploy from the garrison', go: true, off: spare < 1 });
      if (spare < 1) note = 'No troops to spare at ' + where + ' to raise an army from.';
      const other = (typeof playerArmiesAtRegion === 'function') ? playerArmiesAtRegion(gen.homeRegionId)[0] : null;
      if (other) {
        const og = (typeof armyGeneral === 'function') ? armyGeneral(other) : null;
        items.push({ cmd: 'takeover', arg: other.id, glyph: 'vexillum',
          word: 'Reorganize with ' + (og ? og.name.split(' ').pop() : 'the army here') });
      }
      if (II.ui.armyCard) II.ui.armyCard.render(gen, { line: (typeof generalRank === 'function' ? generalRank(gen) + ' · ' : '') + 'awaiting troops at ' + where });
    }
    _rail = null;
    _renderCmds(items, note);
    window._cabTraySelectedStack = null;
    document.body.classList.remove('cab-scout-mode', 'cab-enemy-readonly', 'cab-rows-2', 'cab-rows-3', 'cab-rows-4', 'cab-has-shelf', 'cab-siege', 'cd-alone');
    document.body.classList.add('cab-deploy-mode', 'show-army-bar', 'mode-army');
    _holdsArmy();
  };

  window.showArmyBar = function (armyId) {
    const army = G && G.armies && G.armies[armyId];
    if (!army) return;
    _closePvAndCityNav();
    _deployGen = null;
    if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(army);
    // the dock's shape first: the tray's width decides how many cards a row holds
    document.body.classList.remove('cab-scout-mode', 'cab-enemy-readonly', 'cab-deploy-mode', 'cd-alone');   // (a sea's card that slid away, city-dock.css)
    document.body.classList.add('show-army-bar', 'mode-army');
    _holdsArmy();
    _fitLanes();
    _resetView(army.id);
    const gen = _gen(army);
    if (II.ui.armyCard) II.ui.armyCard.render(gen, { fleet: _isFleet(army), state: _stateOf(army, gen), mark: _rail === 'banner' });
    _renderCmds(_cmdsOf(army));
    _buildForce(army);
    if (!army.faction || II.utils.isPlayerKey(army.faction)) renderArmyNavigator(armyId);
  };

  // ── Scout view: tray-only, fogged composition of an enemy AI host ─────────
  function _scoutFacData(fid) {
    const sk = (typeof resolveBattleSpriteId === 'function') ? resolveBattleSpriteId(fid) : fid;
    const fd = (typeof fac === 'function') ? fac(sk) : { dot: '#7a2a1a', border: '#b05030', light: '#d88860' };
    return { spriteKey: sk, facData: fd };
  }
  // A unit or a ship you haven't counted: the card face down, its back in its owner's colours
  // (unit-cards-v2.md §8).
  function _buildMysteryCard(facData) {
    const US = window.UnitSprites;
    const card = document.createElement('div');
    card.className = 'cab-card cab-card--art cab-card--mystery';
    card.onclick = function (e) { e.preventDefault(); e.stopPropagation(); };
    const inner = document.createElement('div');
    inner.className = 'cab-card-inner';
    const art = document.createElement('canvas');
    art.className = 'cab-card-art';
    art.width = US.CARD_W; art.height = US.CARD_H;
    US.paintBack(art.getContext('2d'), { dot: facData.dot, light: facData.light });
    inner.appendChild(art);
    card.appendChild(inner);
    return card;
  }

  window.showScoutBar = function (armyId) {
    const army = G && G.armies && G.armies[armyId];
    if (!army || !army.faction || army.faction === II.utils.playerKey()) return;
    _closePvAndCityNav();
    _deployGen = null;
    if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(army);

    const scouted = (typeof window.isHostScouted === 'function') && window.isHostScouted(army);
    const fleet = _isFleet(army);
    const fid = army.faction;
    const fName = (typeof fac === 'function') ? (fac(fid).name || fid) : fid;
    const band = (typeof _aiArmySizeBand === 'function') ? _aiArmySizeBand(army) : 'War host';
    const { spriteKey, facData } = _scoutFacData(fid);
    const tree = (typeof getTroopTree === 'function') ? getTroopTree(fid)
      : ((typeof TROOP_TREES !== 'undefined') ? TROOP_TREES[fid] : null);

    if (typeof closeCabUnitDetailPanel === 'function') closeCabUnitDetailPanel();
    window._cabTraySelectedStack = null;
    // Scouted → the army's own layout, read-only (no commands); unscouted → the fogged tray alone.
    document.body.classList.remove('cab-deploy-mode', 'cab-has-shelf', 'cab-siege', 'cd-alone', scouted ? 'cab-scout-mode' : 'cab-enemy-readonly');
    _viewFor = null; _rail = null;
    document.body.classList.add('show-army-bar', scouted ? 'cab-enemy-readonly' : 'cab-scout-mode');
    _holdsArmy();
    _fitLanes();

    // the tab strip names the host; scouting it is the thing to do
    const tabs = document.getElementById('cab-tabs');
    if (tabs) {
      let end;
      const doing = II.subjects ? II.subjects.doing(army) : '';   // your subject's: its order
      if (doing) end = '<span class="cab-scout-status">' + _esc(doing) + '</span>';
      else if (scouted) {
        const h = G.intel && G.intel['host:' + army.id];
        const tl = (h && typeof h === 'object' && h.turnsLeft) ? h.turnsLeft : null;
        end = '<span class="cab-scout-status">Scouted' + (tl ? ' · ' + tl + (tl === 1 ? ' turn' : ' turns') : '') + '</span>';
      } else {
        const poor = G.gold < 50;
        end = '<button type="button" class="cab-btn" data-scout="' + _esc(army.id) + '"' + (poor ? ' disabled' : '')
          + ' title="' + (poor ? 'Need 50 Au' : 'Send scouts to reveal this host') + '">Scout · 50 Au</button>';
      }
      const kind = fleet ? 'fleet' : (scouted ? 'army' : 'host');
      tabs.innerHTML = '<span class="cab-tabs__title">' + _ico(fleet ? 'navis' : 'gladii') + _esc(fName) + ' ' + kind
        + (scouted ? '' : ' <i>' + _esc(band) + '</i>') + '</span>' + end;
    }

    const tray = document.getElementById('cab-tray-cards');
    if (tray) {
      tray.innerHTML = '';
      tray.setAttribute('data-tab', 'scout');
      let n = 0;
      if (fleet) {
        // fleets are small: nothing of one shows until it's scouted
        (Array.isArray(army.ships) ? army.ships : []).forEach(sh => {
          tray.appendChild(scouted ? _named(buildShipCard(sh, army), (II.navies.shipStats(sh, army.faction) || {}).name) : _buildMysteryCard(facData));
          n++;
        });
        if (!n) tray.innerHTML = '<div class="cab-tray__note">No ships sighted</div>';
      } else {
        const order = { heavy: 1, light: 2, cav: 3, arc: 4 };
        const units = (Array.isArray(army.units) ? army.units.filter(u => u && !u.isMerc) : [])
          .sort((a, b) => (b.tier - a.tier) || ((b.xp || 0) - (a.xp || 0)) || ((order[a.cls] || 9) - (order[b.cls] || 9)));
        const reveal = scouted ? units.length : Math.min(2, units.length);
        units.forEach((unit, i) => {
          n++;
          if (i >= reveal) { tray.appendChild(_buildMysteryCard(facData)); return; }
          const nm = (tree && tree[unit.cls] && tree[unit.cls][unit.tier - 1])
            ? tree[unit.cls][unit.tier - 1].name : unit.cls.charAt(0).toUpperCase() + unit.cls.slice(1);
          const fc = _cabUnitFigures(unit);
          const card = buildCard(unit.cls, unit.tier, fc, spriteKey, facData, nm, fid, null, fc, fc, _cabFigureScale(), fid);
          tray.appendChild(_named(card, nm));
          card.onclick = function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (card.classList.contains('selected')) { if (typeof window.closeUnitStatPanel === 'function') window.closeUnitStatPanel(); return; }
            tray.querySelectorAll('.cab-card').forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
            if (typeof window.showUnitStatPanel === 'function') {
              window.showUnitStatPanel({ fid: fid, cls: unit.cls, tier: unit.tier, mode: 'scout' });
            }
          };
        });
        if (!n) tray.innerHTML = '<div class="cab-tray__note">No forces sighted</div>';
      }
      fitRow(tray, 0);
    }

    if (scouted) {
      try { if (II.ui.armyCard) II.ui.armyCard.render(_gen(army), { fleet }); }
      catch (e) { /* the enemy's general is best-effort — the cards still show */ }
    }
    _renderCmds([]);
  };

  window.hideArmyBar = function () {
    _deployGen = null;
    _closeArmyNav();
  };

  // The market's bands (army-ui.js renderArmyMercTabHtml): a hired card per line, at the offer's tier.
  function _paintBands(host) {
    if (!host) return;
    host.querySelectorAll('.cab-band__unit').forEach(ph => {
      const d = ph.dataset;
      ph.appendChild(II.ui.armyBar.unitCard(d.cls, Number(d.tier) || 1, '×' + d.n, d.sf, { look: d.look, hired: true, band: d.band }));
    });
  }
  // The sea's market (armies-naval-hired.js): each squadron's ships as cards (×n), its people's hull in your colours, hired.
  function _paintSquadrons(host, fleet) {
    if (!host) return;
    const US = window.UnitSprites;
    host.querySelectorAll('.cab-band__unit[data-ship-type]').forEach(ph => {
      const d = ph.dataset, card = document.createElement('div');
      card.className = 'cab-card cab-card--art cab-card--hired cab-ship-card';
      card.innerHTML = '<div class="cab-card-inner"><canvas class="cab-card-art" width="' + US.CARD_W + '" height="' + US.CARD_H + '"></canvas>'
        + '<div class="cab-card-strip"><div class="cab-card-strength">×' + _esc(d.n) + '</div></div></div>';
      US.paintShipCard(card.querySelector('canvas').getContext('2d'),
        { fid: fleet.faction, builder: d.base === fleet.faction ? null : d.base, type: d.shipType, tier: Number(d.tier) || 1, hired: true });
      ph.appendChild(card);
    });
  }

  // The dock between the right lane (the army list, the city list) and the window's left edge when a
  // full row of its cards fits there (army-bar.css body.dock-between): the lane then runs to the
  // window's foot instead of ending above it. The room must hold a city's ten building cards beside
  // its card, an army's fourteen.
  const DOCK_ROW_W = { city: 1320, army: 1362 };
  let _lanes = '';                       // the window, the scale and the dock it was last worked out for
  function _fitLanes() {
    const now = [innerWidth, innerHeight, document.documentElement.style.cssText, document.body.classList.contains('show-city-dock')].join('/');
    if (now === _lanes) return;
    _lanes = now;
    const cs = getComputedStyle(document.documentElement);
    const num = (k, d) => parseFloat(cs.getPropertyValue(k)) || d;
    const scale = num('--ui-scale', 1), fit = num('--ui-fit', 1);
    const b = document.body.classList, city = b.contains('show-city-dock');
    const lane = (num('--right-nav-width', 278) + num('--right-nav-right', 16) + 8) * scale;
    const room = window.innerWidth - lane - 16;
    b.toggle('dock-between', room >= DOCK_ROW_W[city ? 'city' : 'army'] * scale * fit);
  }

  // ── A big army (campaign docks v2): its cards overlap just enough to keep one row, each card's left
  // edge under the one before it, so every unit's count and strength still show; the one pointed at or
  // picked comes forward with its name. No card goes more than half under the one before; past that (a
  // narrow window) the row pages (fitRow). ──
  const FAN_STEP_MIN = 34;
  const _leavesOf = tray => [...tray.querySelectorAll(LEAF)].filter(x => { const p = x.parentElement.closest(LEAF); return !p || !tray.contains(p); });
  function _fitArmyRow(tray, keepPage) {
    const want = keepPage ? _page : 0;
    tray.classList.remove('dk-fan');
    tray.style.removeProperty('--fan-pull');
    tray.querySelectorAll('.dk-first').forEach(x => x.classList.remove('dk-first'));
    _page = fitRow(tray, 0);
    if (!tray.querySelector('.dk-pager')) { _page = 0; return; }
    fitRow(tray, -1);   // (all shown again, to measure)
    tray.querySelectorAll('.dk-pager').forEach(p => p.remove());
    const leaves = _leavesOf(tray), box = tray.getBoundingClientRect(), cs = getComputedStyle(tray);
    const zoom = (box.width / tray.offsetWidth) || 1;
    const x1 = box.right - parseFloat(cs.paddingRight) * zoom;
    const pulled = leaves.filter(x => x.previousElementSibling && x.previousElementSibling.classList.contains('dk-named'));
    const over = (leaves[leaves.length - 1].getBoundingClientRect().right - x1) / zoom;
    const pull = pulled.length ? Math.ceil(over / pulled.length) : Infinity;
    leaves.forEach((x, i) => x.style.setProperty('--i', String(i)));
    tray.style.setProperty('--fan-pull', (-Math.min(pull, CARD_W + CARD_GAP - FAN_STEP_MIN)) + 'px');
    tray.classList.add('dk-fan');
    if (CARD_W + CARD_GAP - pull >= FAN_STEP_MIN) { _page = 0; return; }
    // a narrow window: as far under as allowed, and the rest on a page past it
    _page = fitRow(tray, want);
    const first = leaves.find(x => !x.hidden);
    if (first) first.classList.add('dk-first');
  }

  // ── One row of cards (campaign docks v2, docs/features/Implemented/campaign-docks-v2.md) ──
  // The dock never takes a second row: what doesn't fit goes to a further page, a › card at the
  // row's end and a ‹ at the start of a later one, each with its "p / n". The leaves are the cards (a
  // card with its name under it is one); a group left with none shown goes, and a rule with nothing
  // on one side. → the page shown (0-based, within the pages there are).
  const PAGER_W = 52;
  const LEAF = '.cd-card, .dk-named, .cab-shelf__offer, .cab-card, .cab-slot, .cd-unit, .dk-border, .sg-tile, .sg-city';
  function fitRow(tray, page) {
    tray.querySelectorAll('.dk-pager').forEach(p => p.remove());
    tray.querySelectorAll('[data-pg]').forEach(x => { x.hidden = false; x.removeAttribute('data-pg'); });
    const leaves = [...tray.querySelectorAll(LEAF)].filter(x => { const p = x.parentElement.closest(LEAF); return !p || !tray.contains(p); });
    if (!leaves.length) return 0;
    const box = tray.getBoundingClientRect(), cs = getComputedStyle(tray);
    const zoom = (box.width / tray.offsetWidth) || 1;
    const x0 = box.left + parseFloat(cs.paddingLeft) * zoom, x1 = box.right - parseFloat(cs.paddingRight) * zoom;
    const rects = leaves.map(x => x.getBoundingClientRect());
    if (rects[rects.length - 1].right <= x1 + 1) return 0;
    const pw = (PAGER_W + CARD_GAP) * zoom, avail = x1 - x0, pages = [];
    for (let a = 0; a < leaves.length;) {
      const from = rects[a].left, room = avail - (pages.length ? pw : 0);
      if (rects[leaves.length - 1].right - from <= room) { pages.push([a, leaves.length]); break; }
      let b = a;
      while (b < leaves.length && rects[b].right - from <= room - pw) b++;
      b = Math.max(b, a + 1);
      pages.push([a, b]);
      a = b;
    }
    if (page < 0) return 0;   // (measuring: everything shown)
    page = Math.max(0, Math.min(pages.length - 1, page || 0));
    const hide = x => { x.hidden = true; x.setAttribute('data-pg', ''); };
    leaves.forEach((x, i) => { if (i < pages[page][0] || i >= pages[page][1]) hide(x); });
    const shown = x => !x.hidden;
    tray.querySelectorAll('.cd-grp, .cab-shelf').forEach(g => { if (![...g.querySelectorAll(LEAF)].some(x => !x.closest('[data-pg]'))) hide(g); });
    tray.querySelectorAll('.cd-rule').forEach(r => {
      let p = r.previousElementSibling, n = r.nextElementSibling;
      while (p && !shown(p)) p = p.previousElementSibling;
      while (n && !shown(n)) n = n.nextElementSibling;
      if (!p || !n || n.classList.contains('cd-rule')) hide(r);
    });
    const pager = (d, glyph) => '<button type="button" class="dk-pager" data-dkpage="' + d + '" title="' + (d > 0 ? 'More' : 'Back') + '">'
      + glyph + '<i>' + (page + 1) + ' / ' + pages.length + '</i></button>';
    if (page > 0) tray.insertAdjacentHTML('afterbegin', pager(-1, '‹'));
    if (page < pages.length - 1) tray.insertAdjacentHTML('beforeend', pager(1, '›'));
    return page;
  }

  // A resize changes how many cards a row holds.
  let _resizeT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(_resizeT);
    _resizeT = setTimeout(function () {
      _fitLanes();
      const b = document.body.classList;
      if (!b.contains('show-army-bar') || b.contains('cab-scout-mode') || b.contains('cab-enemy-readonly') || b.contains('cab-deploy-mode')) return;
      const a = G && G.selectedArmy && G.armies ? G.armies[G.selectedArmy] : null;
      if (a) _buildForce(a);
    }, 150);
  });

  document.addEventListener('DOMContentLoaded', function () {
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    on('cab-tray-cards', _onTrayClick);
    on('campaign-army-dock', _onDock);   // the orders, the banner, the line's buttons, Scout
    on('army-nav-close', function () { _closeArmyNav(); });
    on('army-nav-sort', _onArmySort);
    on('army-navigator-list', _onArmyRowClick);
    wirePager('army-nav-pages', _anPaging, () => renderArmyNavigator(_anSelected));
    const anList = document.getElementById('army-navigator-list');
    if (anList) watchList(anList, () => renderArmyNavigator(_anSelected));
  });

  window.II.ui.armyBar = Object.assign(window.II.ui.armyBar || {}, {
    // the waiting general whose panel shows (army-orders.js: he rides as an army marches)
    deployGeneral: () => (_deployGen && document.body.classList.contains('show-army-bar') && document.body.classList.contains('cab-deploy-mode') && G.generals && G.generals[_deployGen]) || null,
    tab: _openTab,
    paintBands: _paintBands,
    fitLanes: _fitLanes,
    fitRow,
    // the side lists' fitting (province-ui.js's city list uses them too)
    fitList,
    wirePager,
    watchList,
    // a warship's tray card for other surfaces (the city dock's garrison and shipyard): no click
    shipCard: function (sh, fid, group) {
      const card = buildShipCard(sh, { faction: fid }, group);
      card.onclick = null;
      return card;
    },
    // the card of men you haven't counted, in fid's colours (the city dock's unscouted garrison)
    mysteryCard: fid => _buildMysteryCard(_scoutFacData(fid).facData),
  });

}());

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
window.II = window.II || {}; window.II.ui = window.II.ui || {};
window.II.ui.armyBar = Object.assign(window.II.ui.armyBar || {}, {
  show:            window.showArmyBar,
  hide:            window.hideArmyBar,
  showScout:       window.showScoutBar,
  showDeployBar:   window.showGeneralDeployBar,
});
