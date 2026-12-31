// ─────────────────────────────────────────────────────────────────────────────
// data-world.js — world setup tables (§1-§6, extracted from data.js in the
// 2026-05 cleanup, Phase 6). See data.js for the full section map.
//   §1 visuals · §2 factions · §3 region traits · §4 AI doctrines
//   §5 NODES + REGION_EDGES + SEA_ROUTES + LAND_LINKS · §6 provinces
// Pure data. Load first among the data-*.js files.
// ─────────────────────────────────────────────────────────────────────────────

// ── §1  WORLD VISUALS ────────────────────────────────────────────────────────

// The old painted map (assets/maps/map-272-bce-wide.png) is no longer loaded by
// the game — the ground is baked from data (map-terrain.js) since campaign map
// v2, and the last two readers (the minimap, the faction-select mini-map) went
// in Phase 7. The asset stays on disk for province-map-builder.html.

// Season names — cycle every 4 turns
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
// The calendar: turn 1 is Spring of this year BCE, four turns a year, BCE for every people
// (docs/features/generals-and-late-game.md §2; II.utils.dateOf).
const CALENDAR_START_BCE = 272;


// ── §2  FACTIONS ─────────────────────────────────────────────────────────────
// Faction visual data — fill, border, light text colour, dot colour, ai flag
// To add a new faction: copy a row, give it a unique key, add regions in NODES
const FACTION_DATA = {
  // battleSprite: draw kit (UNIT_DRAW_KITS, data-units-combat.js §7b).
  // culture: the people a faction belongs to — italic, punic, greek, celtic, eastern, iberian,
  //   numidian, germanic, illyrian, dacian, steppe, caucasian, arab, egyptian. Keys its flavour (FACTION_FLAVOUR.cultures), fort /
  //   town / naval / formation families, and a minor's draw kit (dyed in the row's dot/border).
  // homeProvince: the province whose capital is the faction's seat (factionHomeProvinceKey).
  // raids: false — a free people that keeps behind its walls and sends no raids out (ai.js _aiTribeBrain).
  // homeCapital: that seat is a Tier-5 Capital and starts with a level-1 fort (province.js).
  rome:    { name:'Rome',     fill:'rgba(180,40,30,0.88)',  border:'#ff5533', light:'#ff9977', dot:'#cc1100', ai:false, battleSprite:'rome', culture:'italic', homeProvince:'rome', homeCapital:true },
  carthage:{ name:'Carthage', fill:'rgba(30,50,170,0.88)',  border:'#4488ff', light:'#88aaff', dot:'#1133cc', ai:true,  battleSprite:'carthage', culture:'punic', homeProvince:'carthage', homeCapital:true },
  gaul:    { name:'Arverni',  fill:'rgba(40,120,30,0.88)',  border:'#44cc33', light:'#77ee66', dot:'#228811', ai:true,  battleSprite:'gaul', culture:'celtic', homeProvince:'gaul', homeCapital:true },
  egypt:   { name:'Egypt',    fill:'rgba(180,140,20,0.88)', border:'#ffcc22', light:'#ffdd66', dot:'#bb9900', ai:true,  battleSprite:'egypt', culture:'greek', homeProvince:'egypt', homeCapital:true },
  macedon: { name:'Macedon',  fill:'rgba(140,40,140,0.88)', border:'#cc55cc', light:'#ee88ee', dot:'#881188', ai:true,  battleSprite:'macedon', culture:'greek', homeProvince:'macedonia', homeCapital:true },
  epirus:  { name:'Epirus',   fill:'rgba(55,95,130,0.88)',  border:'#58a8e8', light:'#a8d8ff', dot:'#2868a0', ai:true,  battleSprite:'epirus', culture:'greek', homeProvince:'epirus' },
  parthia: { name:'Parthia',  fill:'rgba(20,120,110,0.88)', border:'#33ddcc', light:'#66eedd', dot:'#009988', ai:true,  battleSprite:'parthia', culture:'eastern', homeProvince:'parthia', homeCapital:true },
  pontic:  { name:'Pontus',   fill:'rgba(10,70,140,0.88)',  border:'#2299dd', light:'#55bbee', dot:'#0077bb', ai:true,  battleSprite:'pontic', culture:'greek', homeProvince:'pontus', homeCapital:true },
  bithynia:{ name:'Kingdom of Bithynia', fill:'rgba(45,130,120,0.88)', border:'#44ddcc', light:'#88ffee', dot:'#209988', ai:true, battleSprite:'bithynia', culture:'greek', homeProvince:'bithynia' },
  attalid: { name:'Kingdom of Pergamon', fill:'rgba(92,28,48,0.88)', border:'#a84058', light:'#c87890', dot:'#601028', ai:true, battleSprite:'attalid', culture:'greek', homeProvince:'asia' },
  galatia: { name:'Galatia',  fill:'rgba(30,62,26,0.88)', border:'#3a7840', light:'#689860', dot:'#1a4018', ai:true, battleSprite:'galatia', culture:'celtic', homeProvince:'galatia' },
  cappadocia:{ name:'Cappadocia', fill:'rgba(130,85,55,0.88)', border:'#c89858', light:'#e8d0a8', dot:'#8a5020', ai:true, battleSprite:'cappadocia', culture:'greek', homeProvince:'cappadocia' },
  seleucid:{ name:'Seleucid Empire', fill:'rgba(105,75,165,0.88)', border:'#a888ff', light:'#d0c0ff', dot:'#7048cc', ai:true, battleSprite:'seleucid', culture:'greek', homeProvince:'syria' },
  armenia: { name:'Kingdom of Armenia', fill:'rgba(90,115,45,0.88)', border:'#b8d868', light:'#e0f2a0', dot:'#5f7d28', ai:true, battleSprite:'armenia', culture:'eastern', homeProvince:'armenia' },
  // Minor independent polities (one FACTION_DATA row per city-node; not playable)
  tribe_catuvellauni:    { name:'Catuvellauni',     fill:'rgba(38,115,78,0.90)',  border:'#44d090', light:'#a8f0c8', dot:'#1a7048', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_trinovantes:     { name:'Trinovantes',      fill:'rgba(55,75,125,0.90)',  border:'#7090e8', light:'#c0d4ff', dot:'#304888', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_turdetani:       { name:'Turdetani',        fill:'rgba(185,95,40,0.90)', border:'#f8a050', light:'#ffd8b0', dot:'#a05018', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_lusitani:        { name:'Lusitani',         fill:'rgba(155,80,45,0.90)', border:'#f0a060', light:'#ffd8b8', dot:'#884020', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_bracari:         { name:'Bracari',          fill:'rgba(115,45,95,0.90)', border:'#e060b0', light:'#f8b8e0', dot:'#702060', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_astures:         { name:'Astures',          fill:'rgba(125,70,105,0.90)', border:'#d080c8', light:'#f0c8ec', dot:'#704060', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_edetani:         { name:'Edetani',          fill:'rgba(210,120,35,0.90)', border:'#ffb040', light:'#ffe8b8', dot:'#c06010', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_mastieni:        { name:'Mastieni',         fill:'rgba(190,85,55,0.90)', border:'#ff8068', light:'#ffd0c8', dot:'#a84028', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_vettones:        { name:'Vettones',         fill:'rgba(35,110,95,0.90)', border:'#40d8c0', light:'#b0fff0', dot:'#186858', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_sedetani:        { name:'Sedetani',         fill:'rgba(185,80,65,0.90)', border:'#ff8878', light:'#ffd8d0', dot:'#a04030', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_ilergetes:       { name:'Ilergetes',        fill:'rgba(165,55,45,0.90)', border:'#ff6860', light:'#ffc8c0', dot:'#982820', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_ubii:            { name:'Ubii',             fill:'rgba(40,95,130,0.90)', border:'#58b0f0', light:'#c0e8ff', dot:'#206898', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_chatti:          { name:'Chatti',           fill:'rgba(95,125,40,0.90)', border:'#b0e040', light:'#e8ffb8', dot:'#587018', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_insubres_cis:    { name:'Insubres',         fill:'rgba(130,75,160,0.90)', border:'#d890f8', light:'#f0d0ff', dot:'#7840a0', ai:false, independent:true, playable:false, culture:'celtic' },
  // the Ligurian hill-tribes of the coast between Massilia and Etruria (the user, 2026-11-17)
  tribe_ligures:         { name:'Ligures',          fill:'rgba(176,184,208,0.90)', border:'#e4ecff', light:'#f2f6ff', dot:'#7a86a8', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_carni:           { name:'Carni',            fill:'rgba(75,145,70,0.90)', border:'#88f078', light:'#d8ffd4', dot:'#408838', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_senones:         { name:'Senones',          fill:'rgba(170,135,35,0.90)', border:'#f0d858', light:'#fff0a8', dot:'#987818', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_picentes:        { name:'Picentes',         fill:'rgba(190,100,35,0.90)', border:'#ffb850', light:'#ffe8c8', dot:'#a86018', ai:false, independent:true, playable:false, culture:'italic' },
  tribe_delmati:         { name:'Delmatae',         fill:'rgba(35,85,175,0.90)', border:'#5090ff', light:'#c0d8ff', dot:'#1848a8', ai:false, independent:true, playable:false, culture:'illyrian' },
  tribe_breuci:          { name:'Breuci',           fill:'rgba(45,145,155,0.90)', border:'#50e0f0', light:'#c0fcff', dot:'#208898', ai:false, independent:true, playable:false, culture:'illyrian' },
  tribe_quadi:           { name:'Quadi',            fill:'rgba(145,55,130,0.90)', border:'#f070d8', light:'#ffc8f8', dot:'#902070', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_boii_pannonia:   { name:'Boii',             fill:'rgba(175,75,45,0.90)', border:'#ffa060', light:'#ffd8c0', dot:'#a04020', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_tingitan_maures: { name:'Tingitan Mauri',   fill:'rgba(210,165,45,0.90)', border:'#ffe060', light:'#fff8c0', dot:'#b89010', ai:false, independent:true, playable:false, culture:'numidian' },
  tribe_iol_maures:      { name:'Mauri of Iol',     fill:'rgba(95,70,130,0.90)', border:'#b898f0', light:'#e8e0ff', dot:'#584878', ai:false, independent:true, playable:false, culture:'numidian' },
  tribe_volubilis_maures:{ name:'Mauri of Volubilis', fill:'rgba(185,140,55,0.90)', border:'#f0cc70', light:'#fff0c0', dot:'#987020', ai:false, independent:true, playable:false, culture:'numidian' },
  tribe_massylii:        { name:'Massylii',         fill:'rgba(105,85,155,0.90)', border:'#b8a0f0', light:'#e8dcff', dot:'#584090', ai:false, independent:true, playable:false, culture:'numidian' },
  tribe_masaesyli:       { name:'Masaesyli',        fill:'rgba(125,80,135,0.90)', border:'#c890e0', light:'#f0d0ff', dot:'#704080', ai:false, independent:true, playable:false, culture:'numidian' },
  kingdom_cyrene:        { name:'Cyrenaica',        fill:'rgba(190,155,55,0.90)', border:'#ffd870', light:'#fff4c8', dot:'#a88020', ai:false, independent:true, playable:false, culture:'greek' },
  tribe_chaonians:       { name:'Chaonians',        fill:'rgba(55,105,145,0.90)', border:'#68b8f8', light:'#d0ecff', dot:'#2868a0', ai:false, independent:true, playable:false, culture:'greek' },
  tribe_molossians:      { name:'Molossians',       fill:'rgba(125,95,75,0.90)', border:'#d8b898', light:'#fff0e8', dot:'#786048', ai:false, independent:true, playable:false, culture:'greek' },
  tribe_taulantii:       { name:'Taulantii',        fill:'rgba(95,80,150,0.90)', border:'#a890e8', light:'#e0d8ff', dot:'#4c3c88', ai:false, independent:true, playable:false, culture:'illyrian' },
  tribe_dacian_orastie:  { name:'Orastie Dacians',  fill:'rgba(175,45,55,0.90)', border:'#ff7088', light:'#ffd0d8', dot:'#a01828', ai:false, independent:true, playable:false, culture:'dacian' },
  tribe_dacian_apulum:   { name:'Apulum Dacians',   fill:'rgba(140,75,35,0.90)', border:'#f89858', light:'#ffe0c8', dot:'#884818', ai:false, independent:true, playable:false, culture:'dacian' },
  tribe_orontes_league:  { name:'Orontes',          fill:'rgba(200,140,50,0.90)', border:'#ffd850', light:'#fff8d0', dot:'#c09018', ai:false, independent:true, playable:false, culture:'eastern' },
  tribe_damascene_elders:{ name:'Damascus',         fill:'rgba(85,145,75,0.90)', border:'#98e888', light:'#e8ffe0', dot:'#488838', ai:false, independent:true, playable:false, culture:'eastern' },
  tribe_palmyrene_clans: { name:'Palmyra',          fill:'rgba(195,75,120,0.90)', border:'#ff88c0', light:'#ffe0f0', dot:'#b03068', ai:false, independent:true, playable:false, culture:'arab' },   // Aramaean-Arab caravan people (culture-rosters.md)
  tribe_dumnonii:        { name:'Dumnonii',         fill:'rgba(85,115,55,0.90)',  border:'#a8d870', light:'#dfffc0', dot:'#4a6a28', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_brigantes:       { name:'Brigantes',        fill:'rgba(70,95,130,0.90)',  border:'#88b8e8', light:'#d0e8ff', dot:'#3a5878', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_caledonians:     { name:'Caledonians',      fill:'rgba(45,80,60,0.90)',   border:'#60c890', light:'#c0f0d8', dot:'#285040', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_ordovices:       { name:'Ordovices',        fill:'rgba(65,100,95,0.90)',  border:'#80d8cc', light:'#d0fff8', dot:'#386860', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_votadini:        { name:'Votadini',         fill:'rgba(75,95,125,0.90)',  border:'#90b8e8', light:'#d8ecff', dot:'#405878', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_veneti:          { name:'Veneti',           fill:'rgba(70,125,105,0.90)', border:'#80e0c0', light:'#d8fff0', dot:'#407860', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_bituriges:       { name:'Bituriges',        fill:'rgba(85,125,45,0.90)',  border:'#a0dc60', light:'#e0ffc8', dot:'#486c24', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_tencteri:        { name:'Tencteri',         fill:'rgba(165,100,35,0.90)', border:'#f0b850', light:'#ffe8b0', dot:'#8a5010', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_cherusci:        { name:'Cherusci',         fill:'rgba(50,100,45,0.90)',  border:'#70d060', light:'#c8f8c0', dot:'#285020', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_eravisci:        { name:'Eravisci',         fill:'rgba(130,145,50,0.90)', border:'#d8d860', light:'#f8f8b0', dot:'#706820', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_marcomanni:      { name:'Boii',             fill:'rgba(60,80,120,0.90)',  border:'#8898e0', light:'#d0d8ff', dot:'#303860', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_volcae:          { name:'Volcae',           fill:'rgba(155,130,40,0.90)', border:'#d8b840', light:'#f8e8a0', dot:'#806010', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_mandubii:        { name:'Mandubii',         fill:'rgba(120,75,45,0.90)',  border:'#c87848', light:'#ffd8c0', dot:'#804020', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_bituriges_vivisci:{ name:'Bituriges Vivisci', fill:'rgba(100,55,90,0.90)', border:'#d070a8', light:'#ffd0ec', dot:'#702050', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_nervii:          { name:'Nervii',           fill:'rgba(70,100,150,0.90)', border:'#5090e0', light:'#c0d8ff', dot:'#284878', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_atrebates:       { name:'Atrebates',        fill:'rgba(55,120,110,0.90)', border:'#50c8b0', light:'#c8fff0', dot:'#286858', ai:false, independent:true, playable:false, culture:'celtic' },
  polis_massilia:         { name:'Massilia',         fill:'rgba(45,105,170,0.90)', border:'#70b8ff', light:'#d8ecff', dot:'#2868a8', ai:false, independent:true, playable:false, culture:'greek' },
  polis_syracuse:         { name:'Syracuse',         fill:'rgba(65,135,160,0.90)', border:'#70d8f0', light:'#d4f8ff', dot:'#2c7f98', ai:false, independent:true, playable:false, culture:'greek' },
  polis_athens:          { name:'Athens',           fill:'rgba(40,85,165,0.90)',  border:'#6090ee', light:'#c0d4ff', dot:'#1845a0', ai:false, independent:true, playable:false, culture:'greek' },
  polis_corinth:         { name:'Corinth',          fill:'rgba(165,120,40,0.90)', border:'#e8c060', light:'#fff0c0', dot:'#906010', ai:false, independent:true, playable:false, culture:'greek' },
  polis_sparta:          { name:'Sparta',           fill:'rgba(150,30,40,0.90)',  border:'#e06070', light:'#ffc0c8', dot:'#8a1020', ai:false, independent:true, playable:false, culture:'greek' },
  polis_byzantium:       { name:'Byzantium',        fill:'rgba(175,130,45,0.90)', border:'#e8c058', light:'#fff0b8', dot:'#907018', ai:false, independent:true, playable:false, culture:'greek' },
  tribe_odrysians:       { name:'Odrysae',          fill:'rgba(115,50,42,0.90)',  border:'#d87058', light:'#ffc8b8', dot:'#802818', ai:false, independent:true, playable:false, culture:'dacian' },
  // Campaign map v3's peoples (docs/features/Implemented/new-peoples.md; colours from its review page, peoples.js)
  tribe_ulaid:           { name:'Ulaid', fill:'rgba(150,40,55,0.90)', border:'#e95468', light:'#e2c3c7', dot:'#78202c', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_connachta:       { name:'Connachta', fill:'rgba(190,150,55,0.90)', border:'#ffe968', light:'#ede2c7', dot:'#98782c', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_laigin:          { name:'Laigin', fill:'rgba(40,125,100,0.90)', border:'#54c7a5', light:'#c3dbd4', dot:'#206450', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_cimbri:          { name:'Cimbri', fill:'rgba(165,105,40,0.90)', border:'#fdac54', light:'#e6d5c3', dot:'#845420', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_teutones:        { name:'Teutones', fill:'rgba(70,95,140,0.90)', border:'#7d9edb', light:'#cbd2df', dot:'#384c70', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_scandii:         { name:'Scandii', fill:'rgba(165,75,60,0.90)', border:'#fd836f', light:'#e6cdc8', dot:'#843c30', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_gautae:          { name:'Gautae', fill:'rgba(60,115,160,0.90)', border:'#6fb9f6', light:'#c8d8e4', dot:'#305c80', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_chaedini:        { name:'Chaedini', fill:'rgba(115,135,70,0.90)', border:'#b9d47d', light:'#d8ddcb', dot:'#5c6c38', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_suiones:         { name:'Suiones', fill:'rgba(45,70,125,0.90)', border:'#5b7dc7', light:'#c4cbdb', dot:'#243864', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_gutar:           { name:'Gutar', fill:'rgba(180,160,95,0.90)', border:'#fff69e', light:'#eae4d2', dot:'#90804c', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_semnones:        { name:'Semnones', fill:'rgba(125,50,65,0.90)', border:'#c76276', light:'#dbc6ca', dot:'#642834', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_rugii:           { name:'Rugii', fill:'rgba(55,135,135,0.90)', border:'#68d4d4', light:'#c7dddd', dot:'#2c6c6c', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_lugii:           { name:'Lugii', fill:'rgba(190,120,40,0.90)', border:'#ffc054', light:'#edd9c3', dot:'#986020', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_gutones:         { name:'Gutones', fill:'rgba(110,60,160,0.90)', border:'#b36ff6', light:'#d6c8e4', dot:'#583080', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_vandili:         { name:'Vandili', fill:'rgba(170,85,80,0.90)', border:'#ff918a', light:'#e7cfce', dot:'#884440', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_bastarnae:       { name:'Bastarnae', fill:'rgba(85,115,90,0.90)', border:'#91b998', light:'#cfd8d1', dot:'#445c48', ai:false, independent:true, playable:false, culture:'germanic' },
  polis_tyras:           { name:'Tyras', fill:'rgba(185,110,150,0.90)', border:'#ffb3e9', light:'#ebd6e2', dot:'#945878', ai:false, independent:true, playable:false, culture:'greek' },
  polis_olbia:           { name:'Olbia', fill:'rgba(35,120,150,0.90)', border:'#4dc0e9', light:'#c1d9e2', dot:'#1c6078', ai:false, independent:true, playable:false, culture:'greek' },
  tribe_scythae:         { name:'Scythians', fill:'rgba(200,155,40,0.90)', border:'#ffef54', light:'#f0e3c3', dot:'#a07c20', ai:false, independent:true, playable:false, culture:'steppe' },
  polis_chersonesus:     { name:'Chersonesus', fill:'rgba(180,95,65,0.90)', border:'#ff9e76', light:'#ead2ca', dot:'#904c34', ai:false, independent:true, playable:false, culture:'greek' },
  tribe_maeotae:         { name:'Maeotae', fill:'rgba(90,135,115,0.90)', border:'#98d4b9', light:'#d1ddd8', dot:'#486c5c', ai:false, independent:true, playable:false, culture:'steppe' },
  tribe_siraces:         { name:'Siraces', fill:'rgba(145,40,60,0.90)', border:'#e2546f', light:'#e0c3c8', dot:'#742030', ai:false, independent:true, playable:false, culture:'steppe' },
  tribe_aorsi:           { name:'Aorsi', fill:'rgba(215,170,70,0.90)', border:'#ffff7d', light:'#f4e7cb', dot:'#ac8838', ai:false, independent:true, playable:false, culture:'steppe' },
  polis_tanais:          { name:'Tanais', fill:'rgba(70,110,175,0.90)', border:'#7db3ff', light:'#cbd6e9', dot:'#38588c', ai:false, independent:true, playable:false, culture:'greek' },
  polis_dioscurias:      { name:'Dioscurias', fill:'rgba(215,120,50,0.90)', border:'#ffc062', light:'#f4d9c6', dot:'#ac6028', ai:false, independent:true, playable:false, culture:'greek' },
  polis_trapezus:        { name:'Trapezus', fill:'rgba(225,195,120,0.90)', border:'#ffffc0', light:'#f7eed9', dot:'#b49c60', ai:false, independent:true, playable:false, culture:'greek' },
  // the three free peoples round Pontus in 272 (docs/features/start-dates-pontus.md)
  polis_sinope:          { name:'Sinope', fill:'rgba(178,48,42,0.90)', border:'#ff4d45', light:'#ecccca', dot:'#8e2622', ai:false, independent:true, raids:false, playable:false, culture:'greek' },
  kingdom_bosporus:      { name:'Bosporan Kingdom', fill:'rgba(118,62,120,0.90)', border:'#af61b2', light:'#ddcfdd', dot:'#5e3260', ai:false, independent:true, playable:false, culture:'greek' },
  tribe_colchi:          { name:'Colchians', fill:'rgba(30,98,78,0.90)', border:'#349377', light:'#c7d8d3', dot:'#184e3e', ai:false, independent:true, raids:false, playable:false, culture:'caucasian' },
  // no town of its own at the start: who the Nile's towns rise to (docs/features/egyptian-culture.md)
  native_egypt:          { name:'Native Egypt', fill:'rgba(26,132,152,0.90)', border:'#2ec3df', light:'#c6e0e5', dot:'#156a7a', ai:false, independent:true, playable:false, culture:'egyptian' },
  tribe_kartli:          { name:'Kartli', fill:'rgba(110,60,130,0.90)', border:'#b36fce', light:'#d6c8dc', dot:'#583068', ai:false, independent:true, playable:false, culture:'caucasian' },
  tribe_albani:          { name:'Albani', fill:'rgba(175,75,55,0.90)', border:'#ff8368', light:'#e9cdc7', dot:'#8c3c2c', ai:false, independent:true, playable:false, culture:'caucasian' },
  tribe_nabataei:        { name:'Nabataeans', fill:'rgba(150,95,60,0.90)', border:'#e99e6f', light:'#e2d2c8', dot:'#784c30', ai:false, independent:true, playable:false, culture:'arab' },
  polis_gadir:           { name:'Gadir', fill:'rgba(110,60,140,0.90)', border:'#b36fdb', light:'#d6c8df', dot:'#583070', ai:false, independent:true, playable:false, culture:'punic' },
  tribe_arevaci:         { name:'Arevaci', fill:'rgba(70,90,135,0.90)', border:'#7d98d4', light:'#cbd1dd', dot:'#38486c', ai:false, independent:true, playable:false, culture:'iberian' },
  tribe_aedui:           { name:'Aedui', fill:'rgba(175,145,60,0.90)', border:'#ffe26f', light:'#e9e0c8', dot:'#8c7430', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_tylis:           { name:'Tylis', fill:'rgba(120,125,55,0.90)', border:'#c0c768', light:'#d9dbc7', dot:'#60642c', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_dardani:         { name:'Dardani', fill:'rgba(170,100,130,0.90)', border:'#ffa5ce', light:'#e7d4dc', dot:'#885068', ai:false, independent:true, playable:false, culture:'illyrian' },
  tribe_vindelici:       { name:'Vindelici', fill:'rgba(175,125,155,0.90)', border:'#ffc7ef', light:'#e9dbe3', dot:'#8c647c', ai:false, independent:true, playable:false, culture:'celtic' },
  tribe_hermunduri:      { name:'Hermunduri', fill:'rgba(115,145,60,0.90)', border:'#b9e26f', light:'#d8e0c8', dot:'#5c7430', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_langobardi:      { name:'Langobardi', fill:'rgba(155,115,70,0.90)', border:'#efb97d', light:'#e3d8cb', dot:'#7c5c38', ai:false, independent:true, playable:false, culture:'germanic' },
  tribe_getae:           { name:'Getae', fill:'rgba(110,70,140,0.90)', border:'#b37ddb', light:'#d6cbdf', dot:'#583870', ai:false, independent:true, playable:false, culture:'dacian' },
  neutral: { name:'Rebels',   fill:'rgba(90,80,60,0.88)',   border:'#aa9977', light:'#ccbb99', dot:'#776655', ai:false, independent:true, playable:false }
};

/** A town whose people are not its holder's, whoever holds it on turn 1: how foreign it is to a conqueror (settlement.js
 *  resistanceBase) and whom it rises to. Only where the two differ and it is looked into (218 fills the rest). */
const TOWN_PEOPLES = {
  memphis:   'native_egypt',
  thebes_eg: 'native_egypt',
  pelusium:  'native_egypt',
};

/** Canonical tribal owner per region id (rebellion, migration). One entry per independent city. */
const TRIBE_OWNER_BY_REGION_ID = {
  ...TOWN_PEOPLES,
  camulodunum:   'tribe_catuvellauni',
  londinium:     'tribe_trinovantes',
  isca:          'tribe_dumnonii',
  eboracum:      'tribe_brigantes',
  mons_graupius: 'tribe_caledonians',
  ordovices:     'tribe_ordovices',
  votadini:      'tribe_votadini',
  vetera:        'tribe_tencteri',
  teutoburg:     'tribe_cherusci',
  massilia:      'polis_massilia',
  narbo:         'tribe_volcae',
  savaria:       'tribe_eravisci',
  maroboduum:    'tribe_marcomanni',
  olisipo: 'tribe_lusitani',
  bracara: 'tribe_bracari',
  lancia: 'tribe_astures',
  carthago_nova: 'tribe_mastieni',
  emerita: 'tribe_vettones',
  caesaraugusta: 'tribe_sedetani',
  arse: 'tribe_edetani',
  darioritum: 'tribe_veneti',
  gergovia: 'gaul',
  lugdunum: 'gaul',
  alesia: 'tribe_mandubii',
  avaricum: 'tribe_bituriges',
  burdigala: 'tribe_bituriges_vivisci',
  nervii: 'tribe_nervii',
  atrebates: 'tribe_atrebates',
  mogontiacum: 'tribe_ubii',
  aquae_gr: 'tribe_chatti',
  mediolanum: 'tribe_insubres_cis',
  genua: 'tribe_ligures',
  aquileia: 'tribe_carni',
  ariminum: 'tribe_senones',
  syracusae: 'polis_syracuse',
  salonae: 'tribe_delmati',
  arduba: 'tribe_breuci',
  carnuntum: 'tribe_quadi',
  vindobona: 'tribe_boii_pannonia',
  tingis: 'tribe_tingitan_maures',
  caesarea_m: 'tribe_iol_maures',
  volubilis: 'tribe_volubilis_maures',
  cirta: 'tribe_massylii',
  cartena: 'tribe_masaesyli',
  cyrene: 'kingdom_cyrene',
  berenice: 'kingdom_cyrene',
  nicopolis: 'epirus',
  dodona: 'epirus',
  athenae:   'polis_athens',
  sparta_t:   'polis_sparta',
  byzantium: 'polis_byzantium',
  philippopolis: 'tribe_odrysians',
  sarmizegetusa: 'tribe_dacian_orastie',
  apulum: 'tribe_dacian_apulum',
  antiochia: 'tribe_orontes_league',
  damascus: 'tribe_damascene_elders',
  palmyra: 'tribe_palmyrene_clans',
  // campaign map v3
  petra:        'tribe_nabataei',
  gades:        'polis_gadir',
  numantia:     'tribe_arevaci',
  bibracte:     'tribe_aedui',
  tylis:        'tribe_tylis',
  dardania:     'tribe_dardani',
  manching:     'tribe_vindelici',
  hermunduri:   'tribe_hermunduri',
  langobardi:   'tribe_langobardi',
  helis:        'tribe_getae',
  trapezus:     'polis_trapezus',
  sinope:       'polis_sinope',
  panticapaeum: 'kingdom_bosporus',
  phanagoria:   'kingdom_bosporus',
  phasis:       'tribe_colchi',
  neapolis_sc:  'tribe_scythae',
  eravisci:     'tribe_eravisci',
  emain_macha:  'tribe_ulaid',
  cruachan:     'tribe_connachta',
  dun_ailinne:  'tribe_laigin',
  cimbri:       'tribe_cimbri',
  teutones:     'tribe_teutones',
  scandia:      'tribe_scandii',
  gautae:       'tribe_gautae',
  suiones:      'tribe_suiones',
  gutar:        'tribe_gutar',
  chaedini:     'tribe_chaedini',
  semnones:     'tribe_semnones',
  rugii:        'tribe_rugii',
  lugii:        'tribe_lugii',
  gutones:      'tribe_gutones',
  vandili:      'tribe_vandili',
  bastarnae:    'tribe_bastarnae',
  tyras:        'polis_tyras',
  olbia:        'polis_olbia',
  gerrhus:      'tribe_scythae',
  tanais:       'polis_tanais',
  maeotae:      'tribe_maeotae',
  siraces:      'tribe_siraces',
  chersonesus:  'polis_chersonesus',
  dioscurias:   'polis_dioscurias',
  aorsi:        'tribe_aorsi',
  kabalaka:     'tribe_albani',
  armazi:       'tribe_kartli',
};

/** Fallback when a region id is missing from TRIBE_OWNER_BY_REGION_ID (authoring safety). */
const TRIBE_OWNER_BY_PROVINCE = {
  britannia:  'tribe_catuvellauni',
  brigantia:  'tribe_brigantes',
  caledonia:   'tribe_caledonians',
  cheruscia:   'tribe_cherusci',
  marcomannia: 'tribe_marcomanni',
  lusitania: 'tribe_turdetani',
  hispania: 'tribe_edetani',
  germania: 'tribe_ubii',
  cisalpina: 'tribe_insubres_cis',
  liguria: 'tribe_ligures',
  rome: 'rome',
  illyria: 'tribe_delmati',
  pannonia: 'tribe_quadi',
  mauretania: 'tribe_tingitan_maures',
  numidia: 'tribe_massylii',
  cyrenaica: 'kingdom_cyrene',
  epirus:       'epirus',
  narbonensis:  'tribe_volcae',
  belgica: 'tribe_nervii',
  greece: 'polis_athens',
  dacia: 'tribe_dacian_orastie',
  syria: 'tribe_orontes_league',
};

// The campaign map's art grid, in art px: the size its assets were baked at (assets/map-ground-v4.js,
// region-shapesv9.js, water-shapesv4.js — scripts/map-bake/bake-2x.js, from the 1× map of bake-v3.js; road-routes-v4.js — scripts/road-routes.js). Every map layer is drawn
// on it, and NODES' fx/fy are fractions of it. MAP_ART_SCALE: its width against the first grid's, 1672 art px, which
// the zoom ladder and the name chips were tuned on (docs/features/bigger-map.md). A node tool that runs the map's
// files gives them these two as globals.
const MAP_ART_W = 3344, MAP_ART_H = 1882, MAP_ART_SCALE = MAP_ART_W / 1672;

// Map regions — fx/fy are fractions (0–1) of the art grid (MAP_ART_W × MAP_ART_H)
// To add a region: copy a row, give it a unique id, adjust fx/fy to match the
// map. Land connections are AUTOMATIC (touching REGION_SHAPES polygons) — only
// add a SEA_ROUTES entry if it needs a water crossing (see the adjacency model
// note above REGION_EDGES below).


// ── §3  REGION TRAITS ────────────────────────────────────────────────────────
// Per-city / per-province passive bonuses (income, attrition, troop generation).
// Strategic city traits (reduced + focused).
// Only key regions provide bonuses; most regions are now neutral.

const REGION_TRAITS = {

  // ── CAPITALS / MAJOR HUBS ────────────────────────────────────────────────
  rome:       { name:'Senate of Rome',     desc:'+20 Au/turn (province, once)',   type:'income_bonus',     value:20 },
  carthage:   { name:'Trade Empire',       desc:'+25 Au/turn (province, once)',   type:'income_bonus',     value:25 },
  egypt:      { name:'Nile Breadbasket',   desc:'+20 Au/turn (province, once)',   type:'income_bonus',     value:20 },
  greece:     { name:'Hellenic Cities',    desc:'+15 Au/turn (province, once)',   type:'income_bonus',     value:15 },
  macedonia:  { name:'Companion Cavalry',  desc:'+1 cavalry/turn (one city)',      type:'cav_per_turn',     value:1  },
  parthia:    { name:'Cataphract Homeland',desc:'+1 cavalry/turn (one city)',      type:'cav_per_turn',     value:1  },

  // ── ECONOMIC / RESOURCE REGIONS ──────────────────────────────────────────
  sicilia:    { name:'Grain Basket',       desc:'+12 Au/turn (province, once)',   type:'income_bonus',     value:12 },
  hispania:   { name:'Silver Mines',       desc:'+12 Au/turn (province, once)',   type:'income_bonus',     value:12 },
  mesopotamia:{ name:'Fertile Crescent',   desc:'+15 Au/turn (province, once)',   type:'income_bonus',     value:15 },
  syria:      { name:'Eastern Trade',      desc:'+15 Au/turn (province, once)',   type:'income_bonus',     value:15 },
  bithynia:   { name:'Bosphorus Trade',    desc:'+10 Au/turn (province, once)',   type:'income_bonus',     value:10 },
  pontus:     { name:'Euxine Gateway',     desc:'+15 Au/turn (province, once)',   type:'income_bonus',     value:15 },
  bosporus:   { name:'Cimmerian Grain',    desc:'+12 Au/turn (province, once)',   type:'income_bonus',     value:12 },
  colchis:    { name:'Colchian Trade',     desc:'+10 Au/turn (province, once)',   type:'income_bonus',     value:10 },
  cappadocia: { name:'Cappadocian Plateau', desc:'+12 Au/turn (province, once)',   type:'income_bonus',     value:12 },

  // ── MILITARY / FRONTIER REGIONS ──────────────────────────────────────────
  gaul:       { name:'Warlike Tribes',     desc:'+1 infantry/turn (one city)',     type:'inf_per_turn',     value:1  },
  germania:   { name:'Iron Forests',       desc:'+1 infantry/turn (one city)',     type:'inf_per_turn',     value:1  },
  cheruscia:  { name:'Forest Ambushers',   desc:'+1 infantry/turn (one city)',     type:'inf_per_turn',     value:1  },
  marcomannia:  { name:'Bohemian Horsemen', desc:'+1 cavalry/turn (one city)',   type:'cav_per_turn',     value:1  },
  narbonensis:  { name:'Mediterranean Trade',   desc:'+10 Au/turn (province, once)', type:'income_bonus',     value:10 },
  thrace:     { name:'Thracian Warriors',  desc:'+1 infantry/turn (one city)',     type:'inf_per_turn',     value:1  },
  numidia:    { name:'Numidian Riders',    desc:'+1 cavalry/turn (one city)',      type:'cav_per_turn',     value:1  },
  armenia:    { name:'Mountain Horsemen',  desc:'+1 cavalry/turn (one city)',      type:'cav_per_turn',     value:1  },

  // ── INFRASTRUCTURE / DEFENSIVE ───────────────────────────────────────────
  illyria:    { name:'Mountain Passes',    desc:'Forts −30 Au in province',       type:'fort_discount',    value:30 },
  belgica:    { name:'Frontier Forts',     desc:'Forts −30 Au in province',       type:'fort_discount',    value:30 },
  epirus:     { name:'Oracle Shrine',      desc:'Recruitment −10% in province',   type:'recruit_discount', value:0.10 },
  judaea:     { name:'Stable Province',    desc:'−5 unrest/turn (one city)',      type:'unrest_reduction', value:5  }

};


// ── §4  AI DOCTRINES (reactive 3-layer — Phase 0) ───────────────────────────
// docs/features/Implemented/improved-ai.md §3.5 + ai-diplomacy-implementation-plan.md P0.2.
//
// Layer 1 — identity: the faction's static soul (the old flat scalars, value-
//   for-value unchanged) PLUS new military fields (aggression/expansionFocus/
//   garrisonFloor) and diplomacy-owned fields (warThreshold/
//   peaceAcceptThreshold, consumed by diplomacy-rework §7 in Phase 4).
// Layer 2 — postureMods: situational multipliers (expand/defend/consolidate/
//   opportunist). Layer 3 (reactive triggers) is brain logic, not data.
//
// PHASE 0 CONTRACT: zero behaviour change. Every legacy `doc.X` read still
// works via a back-compat getter; the posture multiplier is hard-stubbed to
// 1 (no posture engine until improved-ai PR2 / plan Phase 2), so every number
// is byte-identical to the old flat table. The new identity/posture fields are
// inert until Phases 2/4 consume them.

const _DEFAULT_POSTURE_MODS = {
  expand:       { aggression: 1.3, garrisonFloor: 0.8, buildInvest: 1.0, diploSeek: 0.7 },
  defend:       { aggression: 0.4, garrisonFloor: 1.6, buildInvest: 0.7, diploSeek: 1.2 },
  consolidate:  { aggression: 0.2, garrisonFloor: 1.3, buildInvest: 1.4, diploSeek: 1.0 },
  opportunist:  { aggression: 1.6, garrisonFloor: 0.9, buildInvest: 0.8, diploSeek: 0.6 },
};
// Which legacy numeric knob is scaled by which posture axis (used from Phase 2).
// Only "higher = more" knobs are posture-scaled by a (≥1 in expand) multiplier.
// attackRatio and goldReserve are INVERTED ("lower = more aggressive/spendy"),
// so scaling them up in expand made the AI hoard harder + attack less — i.e.
// do nothing. They stay at their identity values; posture drives behaviour via
// the brain's explicit branch logic + recruit/build scaling instead.
const _DOCTRINE_SCALE_AXIS = {
  recruitInf: 'aggression', recruitCav: 'aggression', buildFort: 'buildInvest',
};
// Phase 2: scale a legacy knob by the faction's CURRENT posture. Posture is
// written by aiAssessPosture() into G.aiStrategy each turn; with no posture
// (no aiStrategy yet / non-AI read) this returns 1 → identical to Phase 0.
function _doctrinePostureMult(d, key) {
  const axis = _DOCTRINE_SCALE_AXIS[key];
  if (!axis || !d || !d.identity) return 1;
  const fid = d.identity._fid;
  const strat = (typeof G !== 'undefined' && G && G.aiStrategy && G.aiStrategy.factions)
    ? G.aiStrategy.factions[fid] : null;
  const posture = strat && strat.posture;
  const mods = posture && d.postureMods && d.postureMods[posture];
  const m = mods && mods[axis];
  return (typeof m === 'number' && m > 0) ? m : 1;
}

const _DOCTRINE_LEGACY_KEYS = ['label', 'recruitInf', 'recruitCav', 'buildFort',
  'attackRatio', 'goldReserve', 'preferRich', 'counterOnly', 'relationDecay',
  'combatIdentity'];

function _mkDoctrine(identity, postureMods) {
  const d = { identity: identity, postureMods: postureMods || _DEFAULT_POSTURE_MODS };
  _DOCTRINE_LEGACY_KEYS.forEach(function (k) {
    Object.defineProperty(d, k, {
      enumerable: true,
      configurable: false,
      get: function () {
        const v = identity[k];
        if (typeof v === 'number' && _DOCTRINE_SCALE_AXIS[k]) {
          return v * _doctrinePostureMult(d, k);   // Phase 0 → × 1
        }
        return v;
      },
    });
  });
  return d;
}

const AI_DOCTRINES = {
  // AI Rome — drives Rome only when the player chose another faction (the player's own
  // faction never reads its doctrine). docs/features/Implemented/faction-identity.md §11.
  rome: _mkDoctrine({
    label: 'Res Publica',
    recruitInf: 0.60, recruitCav: 0.20, buildFort: 0.50, attackRatio: 1.30,
    goldReserve: 200, preferRich: false, counterOnly: false, relationDecay: 3,
    combatIdentity: "Roman Discipline — the legions hold long after lesser armies break. Rome loses battles and still wins wars.",
    aggression: 0.65, expansionFocus: 'weak',  garrisonFloor: 6,
    warThreshold: -48, peaceAcceptThreshold: 0.30,
    agenda: { desc: 'Finish Italy, then the islands, Hispania, Gaul, Illyria and Greece',
      provinces: ['rome', 'magna_graecia', 'cisalpina', 'sicilia', 'sardinia', 'illyria',
                  'hispania', 'greece', 'macedonia', 'gaul', 'narbonensis'] },
  }),
  carthage: _mkDoctrine({
    label: 'Merchant Empire',
    recruitInf: 0.30, recruitCav: 0.25, buildFort: 0.55, attackRatio: 1.50,
    goldReserve: 350, preferRich: true, counterOnly: false, relationDecay: 3,
    combatIdentity: "Silver Swords — gold buys more than walls and ships. Your mercenary bands hit harder than conscripts and hold no grudges. Beware: loyalty purchased can always be outbid by a richer patron.",
    aggression: 0.50, expansionFocus: 'rich',  garrisonFloor: 6,
    warThreshold: -55, peaceAcceptThreshold: 0.55,
    agenda: { desc: 'Reclaim Sicilia, Africa, Hispania, and the western sea',
      provinces: ['sicilia', 'sardinia', 'carthage', 'numidia', 'mauretania', 'hispania'] },
  }),
  gaul: _mkDoctrine({
    label: 'Warband Horde',
    recruitInf: 0.90, recruitCav: 0.15, buildFort: 0.00, attackRatio: 1.10,
    goldReserve: 0, preferRich: false, counterOnly: false, relationDecay: 8,
    combatIdentity: "Berserker Fury — your warriors crash into the enemy line like a wave, dealing more damage and taking more in return. The Arverni win through momentum. Let the charge die, and you lose everything.",
    aggression: 0.90, expansionFocus: 'weak',  garrisonFloor: 3,
    warThreshold: -35, peaceAcceptThreshold: 0.50,
    agenda: { desc: 'Unite the Gallic and Germanic tribes',
      provinces: ['narbonensis', 'belgica', 'germania', 'cisalpina'] },
  }),
  egypt: _mkDoctrine({
    label: "Pharaoh's Treasury",
    recruitInf: 0.45, recruitCav: 0.30, buildFort: 0.65, attackRatio: 1.45,
    goldReserve: 450, preferRich: true, counterOnly: false, relationDecay: 2,
    combatIdentity: "Fortified Will — Egypt does not break easily when defending its own soil. Your soldiers hold their ground with quiet tenacity, bleeding the attacker dry while the Nile fills your treasury for the next campaign.",
    aggression: 0.35, expansionFocus: 'rich',  garrisonFloor: 8,
    warThreshold: -70, peaceAcceptThreshold: 0.30,
    agenda: { desc: 'Hold the Nile, dominate the eastern Mediterranean',
      provinces: ['egypt', 'cyrenaica', 'judaea', 'syria', 'crete'] },
  }),
  macedon: _mkDoctrine({
    label: 'Antigonid Hegemony',
    recruitInf: 0.45, recruitCav: 0.70, buildFort: 0.35, attackRatio: 1.27,
    goldReserve: 140, preferRich: false, counterOnly: false, relationDecay: 4,
    combatIdentity: "Hammer and Anvil — the Antigonid phalanx still pins the line while Companion cavalry strikes the flank. In 272 BCE you hold Pella, Thessalonica, and the Corinth garrison — Greece and Thrace must be won, not inherited.",
    aggression: 0.62, expansionFocus: 'weak',  garrisonFloor: 5,
    warThreshold: -48, peaceAcceptThreshold: 0.42,
    agenda: { desc: 'Restore the Hellenic hegemony',
      provinces: ['macedonia', 'greece', 'epirus', 'illyria', 'thrace'] },
  }),
  epirus: _mkDoctrine({
    label: 'Epirote Kingdom',
    recruitInf: 0.40, recruitCav: 0.55, buildFort: 0.40, attackRatio: 1.33,
    goldReserve: 120, preferRich: false, counterOnly: true, relationDecay: 3,
    combatIdentity: "Pyrrhic Legacy — Epirus is diminished after Pyrrhus's death in 272 BCE, but its mountains and oracle still draw allies. Hold the western passes and rebuild before Macedon or Illyria turn westward.",
    aggression: 0.42, expansionFocus: 'weak', garrisonFloor: 5,
    warThreshold: -58, peaceAcceptThreshold: 0.45,
    agenda: { desc: 'Hold the Epirote kingdom',
      provinces: ['epirus', 'illyria', 'macedonia'] },
  }),
  parthia: _mkDoctrine({
    label: 'Arsacid Breakout',
    recruitInf: 0.12, recruitCav: 0.90, buildFort: 0.45, attackRatio: 1.27,
    goldReserve: 120, preferRich: false, counterOnly: false, relationDecay: 3,
    combatIdentity: "Cataphract Supremacy — your armoured horsemen are lethal on any ground. Plains, hills, dust — terrain changes nothing for the Cataphract. The Arsacid court begins small, but every western road points toward Seleucid satrapies.",
    aggression: 0.72, expansionFocus: 'weak',  garrisonFloor: 5,
    warThreshold: -45, peaceAcceptThreshold: 0.35,
    agenda: { desc: 'Break out from Nisa and seize the Seleucid east',
      provinces: ['parthia', 'mesopotamia', 'syria', 'armenia', 'cappadocia', 'asia'] },
  }),
  pontic: _mkDoctrine({
    label: 'Black Sea Kingdom',
    recruitInf: 0.50, recruitCav: 0.50, buildFort: 0.40, attackRatio: 1.33,
    goldReserve: 120, preferRich: true, counterOnly: false, relationDecay: 4,
    combatIdentity: "Iron Crescent — the Pontic kings blend Greek cities and Anatolian levies into a compact Black Sea power. Amisus is your anchor; Sinope, the Crimean shore, Bithynia and the Anatolian interior are prizes for a patient predator.",
    aggression: 0.68, expansionFocus: 'rich',  garrisonFloor: 4,
    warThreshold: -48, peaceAcceptThreshold: 0.48,
    agenda: { desc: 'Master the Euxine and push westward',
      provinces: ['pontus', 'bosporus', 'colchis', 'bithynia', 'asia', 'cappadocia', 'galatia', 'thrace'] },
  }),
  bithynia: _mkDoctrine({
    label: 'Propontic Kingdom',
    recruitInf: 0.45, recruitCav: 0.40, buildFort: 0.50, attackRatio: 1.40,
    goldReserve: 200, preferRich: true, counterOnly: true, relationDecay: 3,
    combatIdentity: "Bosporus Gate — Bithynia guards the Propontis crossing and grows fat on Black Sea trade. Hold Nicomedia and Nicaea; let Pontus and Macedon exhaust each other.",
    aggression: 0.40, expansionFocus: 'rich',  garrisonFloor: 6,
    warThreshold: -60, peaceAcceptThreshold: 0.40,
    agenda: { desc: 'Defend the Propontis kingdom',
      provinces: ['bithynia', 'thrace'] },
  }),
  attalid: _mkDoctrine({
    label: 'Attalid Treasury',
    recruitInf: 0.42, recruitCav: 0.35, buildFort: 0.55, attackRatio: 1.43,
    goldReserve: 250, preferRich: true, counterOnly: true, relationDecay: 2,
    combatIdentity: "Pergamene Splendour — Attalus built a wealthy Hellenistic court on a mountain citadel. Your treasury buys mercenaries and alliances; your walls deter the Successor kings.",
    aggression: 0.38, expansionFocus: 'rich',  garrisonFloor: 7,
    warThreshold: -65, peaceAcceptThreshold: 0.35,
    agenda: { desc: 'Hold Pergamon and the Aegean coast',
      provinces: ['asia', 'greece', 'bithynia'] },
  }),
  galatia: _mkDoctrine({
    label: 'Galatian Tetrarchs',
    recruitInf: 0.55, recruitCav: 0.70, buildFort: 0.15, attackRatio: 1.20,
    goldReserve: 80, preferRich: false, counterOnly: false, relationDecay: 6,
    combatIdentity: "Celtic Fury — Galatian tetrarchs hired themselves out to every king in Asia, then kept the land they conquered. Ancyra is their hill-fort; their cavalry terrifies satraps and phalanxes alike.",
    aggression: 0.72, expansionFocus: 'weak',  garrisonFloor: 4,
    warThreshold: -42, peaceAcceptThreshold: 0.52,
    agenda: { desc: 'Raid and settle the Anatolian plateau',
      provinces: ['galatia', 'asia', 'bithynia', 'pontus'] },
  }),
  cappadocia: _mkDoctrine({
    label: 'Ariarathid Kingdom',
    recruitInf: 0.40, recruitCav: 0.45, buildFort: 0.55, attackRatio: 1.37,
    goldReserve: 160, preferRich: false, counterOnly: true, relationDecay: 2,
    combatIdentity: "Plateau Crown — Cappadocia guards the passes between Syria, Armenia, and the Euxine. Its kings are few in cities but strong in forts and horse-country.",
    aggression: 0.38, expansionFocus: 'weak', garrisonFloor: 6,
    warThreshold: -62, peaceAcceptThreshold: 0.40,
    agenda: { desc: 'Hold the Cappadocian plateau',
      provinces: ['cappadocia', 'galatia', 'armenia', 'syria'] },
  }),
  seleucid: _mkDoctrine({
    label: 'Hellenistic Satrapal Empire',
    recruitInf: 0.55, recruitCav: 0.50, buildFort: 0.45, attackRatio: 1.27,
    goldReserve: 180, preferRich: true, counterOnly: false, relationDecay: 3,
    combatIdentity: "Successor Host — the Seleucid army binds Macedonian drill, eastern cavalry, and royal cities into one immense machine. Hold the river roads and strike before the satrapies drift apart.",
    aggression: 0.55, expansionFocus: 'rich', garrisonFloor: 6,
    warThreshold: -52, peaceAcceptThreshold: 0.42,
    agenda: { desc: 'Hold Syria and Mesopotamia, restore the eastern satrapies',
      provinces: ['syria', 'mesopotamia', 'judaea', 'armenia', 'cappadocia', 'asia', 'parthia'] },
  }),
  armenia: _mkDoctrine({
    label: 'Mountain Kingdom',
    recruitInf: 0.35, recruitCav: 0.65, buildFort: 0.65, attackRatio: 1.37,
    goldReserve: 170, preferRich: false, counterOnly: true, relationDecay: 2,
    combatIdentity: "Highland Crown — Armenian nobles fight from mountain roads and fortified valleys. Their kingdom is not an empire yet, but it is difficult to dislodge and dangerous to ignore.",
    aggression: 0.35, expansionFocus: 'weak', garrisonFloor: 7,
    warThreshold: -68, peaceAcceptThreshold: 0.48,
    agenda: { desc: 'Guard the Armenian highlands',
      provinces: ['armenia', 'cappadocia', 'galatia', 'asia', 'parthia', 'mesopotamia'] },
  }),
};
// Tag each identity with its faction id so _doctrinePostureMult can resolve
// the faction's current G.aiStrategy posture from just the doctrine object.
for (const _fid in AI_DOCTRINES) {
  if (AI_DOCTRINES[_fid] && AI_DOCTRINES[_fid].identity) AI_DOCTRINES[_fid].identity._fid = _fid;
}

// A minor's host, reinforced (ai.js _aiReinforceHost): the men it buys a round, by class, where its culture fights
// otherwise than the rest — the steppe rides, the Caucasus stands in the line, the desert comes on camels
// (new-cultures.md; a starting point, measured). Unlisted: 4 heavy, 2 horse, 2 light, as every tribe before.
const TRIBE_RECRUIT_MIX = {
  steppe:    { heavy: 2, light: 1, cav: 3, arc: 2 },
  caucasian: { heavy: 5, light: 2, cav: 1 },
  arab:      { heavy: 2, light: 2, cav: 3, arc: 1 },
  egyptian:  { heavy: 5, light: 2, arc: 1 },
};

// ── §4b  HISTORICAL TIES ─────────────────────────────────────────────────────
// docs/features/Implemented/diplomacy-v3.md §7: old rivalries and friendships between two great powers, both ways.
// [a, b, value, its words]. A power meets the player with its row as a standing opinion reason, whoever
// the player is (a pair with no row: Strangers, DIPLOMACY_CONSTANTS.strangersOpinion), and between two AI
// powers the row steers whom they attack and how soon they make peace (DIPLOMACY_CONSTANTS.historyAi).
const HISTORICAL_TIES = [
  ['rome',     'gaul',       -30, 'The sack of Rome'],
  ['rome',     'epirus',     -25, 'Pyrrhus’s war'],
  ['rome',     'carthage',   -20, 'Rivals for Sicily'],
  ['rome',     'egypt',       15, 'Sworn friendship'],
  ['carthage', 'epirus',     -20, 'Pyrrhus in Sicily'],
  ['carthage', 'egypt',       10, 'Friends across the sea'],
  ['macedon',  'epirus',     -25, 'The throne of Macedon'],
  ['macedon',  'egypt',      -20, 'Rivals for Greece'],
  ['macedon',  'galatia',    -20, 'The Gauls’ invasion'],
  ['macedon',  'seleucid',    15, 'Allied by marriage'],
  ['egypt',    'seleucid',   -30, 'The Syrian Wars'],
  ['seleucid', 'parthia',    -25, 'The Parthian revolt'],
  ['seleucid', 'galatia',    -20, 'The Elephant Victory'],
  ['seleucid', 'attalid',    -20, 'Pergamon breaks free'],
  ['seleucid', 'armenia',    -15, 'Overlord and subject'],
  ['seleucid', 'bithynia',   -15, 'Bithynia defies Antiochus'],
  ['attalid',  'galatia',    -25, 'The Galatians’ tribute'],
  ['pontic',   'cappadocia', -15, 'Pontus covets Cappadocia'],
  ['bithynia', 'galatia',     10, 'Brought into Asia'],
  ['gaul',     'galatia',     15, 'Celtic kin'],
];

// ── §4c  WHOSE CONQUEST A PEOPLE TAKES TO HEART ──────────────────────────────
// docs/features/Implemented/diplomacy-v3.md §12.3. Your aggressive expansion is kept by the culture of the people you take
// from; a great power weighs each culture's share by its own culture's row here (unlisted: DIPLOMACY_CONSTANTS.ae.
// other). A Gallic tribe's fall stirs Gaul and Galatia, and Egypt hardly at all. Broken oaths weigh with everyone.
const CULTURE_CONCERN = {
  // (the Egyptians weigh as the Greeks do: their towns are the Ptolemies')
  italic:  { italic: 1, greek: 0.5, egyptian: 0.5, celtic: 0.5 },    // Rome (when the AI plays it): Italy, Magna Graecia, the Cisalpine Gauls
  punic:   { punic: 1, numidian: 0.5, iberian: 0.5 },                // Carthage: Africa and Iberia
  celtic:  { celtic: 1, germanic: 0.5, iberian: 0.5 },               // Gaul and Galatia: the Celts and their neighbours
  greek:   { greek: 1, egyptian: 1, eastern: 0.5, illyrian: 0.5, dacian: 0.5,     // the Hellenistic kingdoms (Pontus: the steppe and
    steppe: 0.25, caucasian: 0.25, arab: 0.25 },                    //   the Caucasus at its door; the Arabs at Egypt's and Syria's)
  eastern: { eastern: 1, greek: 0.5, egyptian: 0.5, steppe: 0.5, caucasian: 0.5, arab: 0.25 },   // Parthia (steppe-born) and Armenia
};

// ── §5  MAP ──────────────────────────────────────────────────────────────────
// Region (city) nodes and the edges between them. Each node's fx/fy are
// fractions (0–1) of the source map image — see assets/maps/map-272-bce-wide.png.
//
// Map lab (Testcases/voronoi-test.html): DEFAULT_NODES id/fx/fy must stay in sync with NODES below.
const NODES = [
  // ── Britannia ──────────────────────────────────────────────────────────────
  { id:'camulodunum',   name:'Camulodunon',   province:'britannia', fx:0.2644, fy:0.1977, income:14, owner:'tribe_catuvellauni',    troops:3, cavalry:0, archers:1, lightInf:4, fort:0, road:false },
  { id:'londinium',   name:'Tamesis',   province:'britannia', fx:0.2482, fy:0.2051, income:16, owner:'tribe_trinovantes',     troops:4, cavalry:0, archers:1, lightInf:3, fort:0, road:false, capital:true },
  { id:'isca',   name:'Dumnonii',   province:'britannia', fx:0.1956, fy:0.2157, income:12, owner:'tribe_dumnonii',        troops:2, cavalry:0, archers:0, lightInf:5, fort:0, road:false },
  { id:'ordovices',   name:'Ordovices',   province:'britannia', fx:0.2093, fy:0.1647, income:11, owner:'tribe_ordovices',        troops:4, cavalry:0, archers:1, lightInf:3, fort:0, road:false },
  { id:'eboracum',   name:'Brigantes',   province:'brigantia', fx:0.2524, fy:0.1456, income:14, owner:'tribe_brigantes',       troops:4, cavalry:1, archers:1, lightInf:3, fort:0, road:false, capital:true },
  { id:'votadini',   name:'Votadini',   province:'brigantia', fx:0.2458, fy:0.101, income:11, owner:'tribe_votadini',       troops:4, cavalry:1, archers:1, lightInf:3, fort:0, road:false },
  { id:'mons_graupius',   name:'Caledonii',   province:'caledonia', fx:0.25, fy:0.0744, income:10, owner:'tribe_caledonians',     troops:3, cavalry:0, archers:2, lightInf:5, fort:0, road:false, capital:true },

  // ── Gaul / Belgica / Germania ─────────────────────────────────────────────
  { id:'gergovia',   name:'Gergovia',   province:'gaul', fx:0.2578, fy:0.3539, income:27, owner:'gaul',                troops:7, cavalry:2, archers:1, lightInf:3, fort:1, road:false, capital:true },
  { id:'alesia',   name:'Alesia',   province:'gaul', fx:0.2895, fy:0.3092, income:20, owner:'tribe_mandubii',        troops:6, cavalry:1, archers:1, lightInf:3, fort:1, road:false },
  { id:'avaricum',   name:'Avaricum',   province:'gaul', fx:0.2554, fy:0.3177, income:17, owner:'tribe_bituriges',                troops:5, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'lugdunum',   name:'Lugudunon',   province:'gaul', fx:0.2835, fy:0.3549, income:18, owner:'gaul',                troops:5, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'massilia',   name:'Massilia',   province:'gaul', fx:0.2787, fy:0.4166, income:22, owner:'polis_massilia',                troops:4, cavalry:0, archers:2, lightInf:2, fort:0, road:false },
  { id:'burdigala',   name:'Burdigala',   province:'gaul', fx:0.1992, fy:0.373, income:18, owner:'tribe_bituriges_vivisci', troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'darioritum',   name:'Darioritum',   province:'gaul', fx:0.1854, fy:0.2944, income:13, owner:'tribe_veneti',                troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false },

  { id:'narbo',   name:'Naro',   province:'narbonensis', fx:0.2404, fy:0.4187, income:19, owner:'tribe_volcae',        troops:5, cavalry:1, archers:2, lightInf:2, fort:0, road:false, capital:true },

  { id:'nervii',   name:'Nervii',   province:'belgica', fx:0.2943, fy:0.2402, income:15, owner:'tribe_nervii',          troops:6, cavalry:1, archers:1, lightInf:3, fort:0, road:false, capital:true },
  { id:'atrebates',   name:'Atrebates',   province:'belgica', fx:0.2799, fy:0.2391, income:12, owner:'tribe_atrebates',       troops:4, cavalry:1, archers:0, lightInf:3, fort:0, road:false },

  { id:'mogontiacum',   name:'Mogontiacum',   province:'germania', fx:0.3541, fy:0.254, income:16, owner:'tribe_ubii',            troops:5, cavalry:1, archers:1, lightInf:2, fort:1, road:false, capital:true },
  { id:'aquae_gr',   name:'Aquae',   province:'germania', fx:0.3283, fy:0.2317, income:11, owner:'tribe_chatti',          troops:3, cavalry:0, archers:0, lightInf:4, fort:0, road:false },
  { id:'vetera',   name:'Vetera',   province:'germania', fx:0.3379, fy:0.2115, income:13, owner:'tribe_tencteri',        troops:4, cavalry:1, archers:1, lightInf:2, fort:1, road:false },
  { id:'teutoburg',   name:'Cherusci',   province:'cheruscia', fx:0.3744, fy:0.2051, income:11, owner:'tribe_cherusci',        troops:4, cavalry:1, archers:1, lightInf:4, fort:1, road:false, capital:true },
 
  // ── Iberia ────────────────────────────────────────────────────────────────
  { id:'olisipo',   name:'Olisipo',   province:'lusitania', fx:0.0293, fy:0.5197, income:17, owner:'tribe_lusitani',       troops:5, cavalry:2, archers:1, lightInf:2, fort:0, road:false },
  { id:'bracara',   name:'Bracari',   province:'lusitania', fx:0.0574, fy:0.4495, income:13, owner:'tribe_bracari',         troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false, capital:true },
  { id:'lancia',   name:'Lancia',   province:'hispania', fx:0.1106, fy:0.4272, income:15, owner:'tribe_astures',         troops:5, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'carthago_nova',   name:'Mastia',   province:'hispania', fx:0.1453, fy:0.5707, income:26, owner:'tribe_mastieni',         troops:6, cavalry:2, archers:2, lightInf:1, fort:0, road:false, capital:true },
  { id:'emerita',   name:'Vettones',   province:'hispania', fx:0.0706, fy:0.5282, income:21, owner:'tribe_vettones',        troops:5, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'caesaraugusta',   name:'Salduie',   province:'hispania', fx:0.174, fy:0.458, income:15, owner:'tribe_sedetani',       troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'arse',   name:'Arse',   province:'hispania', fx:0.1699, fy:0.5122, income:17, owner:'tribe_edetani',       troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'corduba',   name:'Corduba',   province:'hispania', fx:0.0879, fy:0.5611, income:20, owner:'tribe_turdetani',       troops:5, cavalry:2, archers:1, lightInf:2, fort:0, road:false },

  // ── Italy & Sicily and Sardinia ─────────────────────────────────────────────────────────────────
  { id:'mediolanum',   name:'Mediolanum',   province:'cisalpina', fx:0.3457, fy:0.3677, income:22, owner:'tribe_insubres_cis',    troops:6, cavalry:2, archers:1, lightInf:1, fort:0, road:false, capital:true },
  { id:'genua',        name:'Genua',        province:'liguria',   fx:0.3373, fy:0.3916, income:11, owner:'tribe_ligures',         troops:3, cavalry:0, archers:1, lightInf:3, fort:0, road:false, capital:true },
  { id:'aquileia',   name:'Tergeste',   province:'cisalpina', fx:0.4157, fy:0.3634, income:18, owner:'tribe_carni',           troops:5, cavalry:1, archers:2, lightInf:1, fort:0, road:false },

  // punic-opening: Roma keeps enough to muster the Ariminum strike (the first
  // mission), while the south is heavy enough that the SECOND army — the
  // Sicilian expedition — naturally forms at Rhegion. Italy's total is ~unchanged.
  { id:'roma_cap',   name:'Roma',   province:'rome', fx:0.3816, fy:0.4623, income:44, owner:'rome',                  troops:7, cavalry:2, archers:2, lightInf:1, fort:1, road:true, capital:true },
  { id:'ariminum',   name:'Ariminum',   province:'rome', fx:0.3876, fy:0.4113, income:12, owner:'tribe_senones',        troops:3, cavalry:0, archers:1, lightInf:2, fort:0, road:false },
  { id:'ancona',   name:'Ancona',   province:'rome', fx:0.4001, fy:0.424, income:16, owner:'rome',                  troops:6, cavalry:1, archers:1, lightInf:1, fort:0, road:false },
  { id:'neapolis',   name:'Neapolis',   province:'rome', fx:0.4097, fy:0.4942, income:24, owner:'rome',                  troops:5, cavalry:1, archers:1, lightInf:1, fort:0, road:false },
  { id:'capua',   name:'Capua',   province:'rome', fx:0.4055, fy:0.4697, income:18, owner:'rome',                  troops:4, cavalry:1, archers:1, lightInf:1, fort:0, road:false },

  { id:'barium',   name:'Barium',   province:'magna_graecia', fx:0.4378, fy:0.4888, income:15, owner:'rome',              troops:3, cavalry:1, archers:1, lightInf:1, fort:0, road:false },
  { id:'tarentum',   name:'Tarentum',   province:'magna_graecia', fx:0.4486, fy:0.5027, income:22, owner:'rome',              troops:5, cavalry:1, archers:2, lightInf:1, fort:1, road:false, capital:true },
  { id:'rhegion',   name:'Rhegion',   province:'magna_graecia', fx:0.4211, fy:0.5728, income:16, owner:'rome',              troops:6, cavalry:1, archers:2, lightInf:1, fort:0, road:false },

  { id:'syracusae',   name:'Syracusae',   province:'sicilia', fx:0.4019, fy:0.6036, income:24, owner:'polis_syracuse',              troops:6, cavalry:0, archers:3, lightInf:1, fort:1, road:false, capital:true },
  { id:'panormus',   name:'Panormus',   province:'sicilia', fx:0.3792, fy:0.5749, income:16, owner:'carthage',              troops:4, cavalry:1, archers:2, lightInf:1, fort:0, road:false },

  { id:'caralis',   name:'Caralis',   province:'sardinia', fx:0.3158, fy:0.5345, income:16, owner:'carthage',              troops:4, cavalry:1, archers:2, lightInf:1, fort:0, road:false, capital:true },
  { id:'aleria',   name:'Aleria',   province:'sardinia', fx:0.3343, fy:0.4548, income:12, owner:'carthage',              troops:2, cavalry:0, archers:1, lightInf:2, fort:0, road:false },

  // ── Illyria / Pannonia / Dacia / Thrace ───────────────────────────────────
  { id:'salonae',   name:'Salonae',   province:'illyria', fx:0.4468, fy:0.4208, income:17, owner:'tribe_delmati',         troops:5, cavalry:1, archers:2, lightInf:2, fort:0, road:false, capital:true },
  { id:'arduba',   name:'Arduba',   province:'illyria', fx:0.4749, fy:0.3868, income:12, owner:'tribe_breuci',          troops:3, cavalry:0, archers:1, lightInf:3, fort:0, road:false },
  { id:'dyrrhachium',   name:'Dyrrhachium',   province:'illyria', fx:0.4934, fy:0.4888, income:19, owner:'tribe_taulantii',       troops:5, cavalry:1, archers:2, lightInf:1, fort:1, road:false },
  
  { id:'sarmizegetusa',   name:'Sarmizegetusa',   province:'dacia', fx:0.555, fy:0.3794, income:14, owner:'tribe_dacian_orastie',  troops:6, cavalry:1, archers:2, lightInf:2, fort:1, road:false },
  { id:'apulum',   name:'Apulum',   province:'dacia', fx:0.5622, fy:0.3581, income:14, owner:'tribe_dacian_apulum',   troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false, capital:true },

  { id:'carnuntum',   name:'Carnuntum',   province:'pannonia', fx:0.4719, fy:0.3082, income:17, owner:'tribe_quadi',         troops:5, cavalry:2, archers:1, lightInf:2, fort:0, road:false, capital:true },
  { id:'vindobona',   name:'Vindobona',   province:'pannonia', fx:0.4581, fy:0.3039, income:13, owner:'tribe_boii_pannonia', troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'savaria',   name:'Savaria',   province:'pannonia', fx:0.4617, fy:0.3294, income:14, owner:'tribe_eravisci',      troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'maroboduum',   name:'Boihaemum',   province:'marcomannia', fx:0.4366, fy:0.2604, income:13, owner:'tribe_marcomanni',    troops:5, cavalry:2, archers:1, lightInf:3, fort:0, road:false, capital:true },

  { id:'philippopolis',   name:'Philippopolis',   province:'thrace', fx:0.5724, fy:0.4623, income:15, owner:'tribe_odrysians',       troops:5, cavalry:2, archers:2, lightInf:2, fort:0, road:false, capital:true },
  { id:'byzantium',   name:'Byzantium',   province:'thrace', fx:0.6226, fy:0.4888, income:20, owner:'polis_byzantium',       troops:4, cavalry:1, archers:2, lightInf:1, fort:1, road:false },

  // ── Greece / Macedon ──────────────────────────────────────────────────────
  { id:'nicopolis',   name:'Nicopolis',   province:'epirus', fx:0.5108, fy:0.5441, income:14, owner:'epirus',                troops:5, cavalry:0, archers:2, lightInf:3, fort:0, road:false, capital:true },
  { id:'dodona',   name:'Dodona',   province:'epirus', fx:0.5054, fy:0.5207, income:11, owner:'epirus',                troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
    
  { id:'athenae',   name:'Athenae',   province:'greece', fx:0.5305, fy:0.5484, income:22, owner:'polis_athens',          troops:5, cavalry:1, archers:3, lightInf:2, fort:0, road:false, capital:true },
  { id:'corinthus',   name:'Corinthus',   province:'macedonia', fx:0.5281, fy:0.5824, income:18, owner:'macedon',               troops:6, cavalry:1, archers:2, lightInf:2, fort:1, road:false },
  { id:'sparta_t',   name:'Sparta',   province:'greece', fx:0.5269, fy:0.6057, income:13, owner:'polis_sparta',          troops:7, cavalry:1, archers:1, lightInf:1, fort:0, road:false },

  { id:'pella',   name:'Pella',   province:'macedonia', fx:0.5305, fy:0.5005, income:26, owner:'macedon', troops:8, cavalry:3, archers:2, lightInf:1, fort:0, road:false, capital:true },
  { id:'thessalonika',   name:'Thessalonika',   province:'macedonia', fx:0.5443, fy:0.5016, income:17, owner:'macedon', troops:5, cavalry:1, archers:2, lightInf:1, fort:0, road:false },

  // ── Africa ────────────────────────────────────────────────────────────────
  { id:'tingis',   name:'Tingis',   province:'mauretania', fx:0.0592, fy:0.627, income:15, owner:'tribe_tingitan_maures', troops:4, cavalry:3, archers:1, lightInf:2, fort:0, road:false, capital:true },
  { id:'volubilis',   name:'Volubilis',   province:'mauretania', fx:0.049, fy:0.6759, income:11, owner:'tribe_volubilis_maures', troops:3, cavalry:2, archers:1, lightInf:2, fort:0, road:false },
  { id:'caesarea_m',   name:'Iol',   province:'mauretania', fx:0.1938, fy:0.6111, income:12, owner:'tribe_iol_maures', troops:3, cavalry:2, archers:1, lightInf:1, fort:0, road:false },

  { id:'cirta',   name:'Cirta',   province:'numidia', fx:0.2638, fy:0.6174, income:16, owner:'tribe_massylii', troops:4, cavalry:4, archers:1, lightInf:2, fort:0, road:false, capital:true },
  { id:'cartena',   name:'Siga',   province:'numidia', fx:0.1256, fy:0.6472, income:12, owner:'tribe_masaesyli', troops:3, cavalry:2, archers:0, lightInf:2, fort:0, road:false },

  { id:'carthago',   name:'Carthago',   province:'carthage', fx:0.32, fy:0.627, income:36, owner:'carthage', troops:8, cavalry:3, archers:2, lightInf:1, fort:1, road:false, capital:true },
  { id:'utica',   name:'Utica',   province:'carthage', fx:0.3152, fy:0.6026, income:18, owner:'carthage', troops:5, cavalry:1, archers:2, lightInf:1, fort:0, road:false },
  { id:'leptis',   name:'Leptis Magna',   province:'carthage', fx:0.3768, fy:0.7375, income:15, owner:'carthage', troops:4, cavalry:1, archers:1, lightInf:1, fort:0, road:false },

  { id:'cyrene',   name:'Cyrene',   province:'cyrenaica', fx:0.509, fy:0.7311, income:20, owner:'kingdom_cyrene', troops:8, cavalry:3, archers:2, lightInf:1, fort:2, road:false, capital:true },   // Magas's walled capital (Egypt's story)
  { id:'berenice',   name:'Euesperides',   province:'cyrenaica', fx:0.4803, fy:0.7524, income:11, owner:'kingdom_cyrene', troops:2, cavalry:1, archers:1, lightInf:2, fort:0, road:false },

  // ── Asia Minor / Pontus ───────────────────────────────────────────────────
  { id:'nicomedia',   name:'Nicomedia',   province:'bithynia', fx:0.6585, fy:0.4973, income:20, owner:'bithynia', troops:6, cavalry:1, archers:2, lightInf:1, fort:0, road:false, capital:true },
  { id:'nicaea',   name:'Nicaea',   province:'bithynia', fx:0.6471, fy:0.5112, income:17, owner:'bithynia', troops:4, cavalry:0, archers:2, lightInf:2, fort:0, road:false },

  { id:'knossos',   name:'Knossos',   province:'crete', fx:0.5682, fy:0.6567, income:16, owner:'egypt', troops:4, cavalry:0, archers:3, lightInf:2, fort:0, road:false, capital:true },

  { id:'pergamon',   name:'Pergamon',   province:'asia', fx:0.6077, fy:0.5441, income:27, owner:'attalid', troops:7, cavalry:1, archers:3, lightInf:1, fort:0, road:false, capital:true },
  { id:'ephesus',   name:'Ephesus',   province:'asia', fx:0.6094, fy:0.5739, income:22, owner:'seleucid', troops:5, cavalry:1, archers:3, lightInf:1, fort:0, road:false },
  { id:'ancyra',   name:'Ancyra',   province:'galatia', fx:0.6998, fy:0.5207, income:13, owner:'galatia', troops:5, cavalry:2, archers:1, lightInf:2, fort:0, road:false, capital:true },
  { id:'iconium',  name:'Iconium',  province:'galatia', fx:0.6944, fy:0.577, income:11, owner:'galatia', troops:4, cavalry:2, archers:1, lightInf:2, fort:0, road:false },

  { id:'mazaca',   name:'Mazaca',   province:'cappadocia', fx:0.7428, fy:0.5515, income:16, owner:'cappadocia', troops:5, cavalry:2, archers:2, lightInf:1, fort:1, road:false, capital:true },

  { id:'sinope',   name:'Sinope',   province:'pontus', fx:0.7297, fy:0.4772, income:20, owner:'polis_sinope', troops:6, cavalry:1, archers:3, lightInf:2, fort:1, road:false },
  { id:'amisus',   name:'Amisus',   province:'pontus', fx:0.7518, fy:0.4878, income:14, owner:'pontic', troops:5, cavalry:1, archers:2, lightInf:2, fort:1, road:false, capital:true },

  { id:'panticapaeum',   name:'Panticapaeum',   province:'bosporus', fx:0.7309, fy:0.3879, income:18, owner:'kingdom_bosporus', troops:7, cavalry:2, archers:3, lightInf:2, fort:1, road:false, capital:true },
  { id:'phanagoria',   name:'Phanagoria',   province:'bosporus', fx:0.7667, fy:0.3868, income:14, owner:'kingdom_bosporus', troops:5, cavalry:1, archers:2, lightInf:2, fort:1, road:false },

  { id:'phasis',   name:'Phasis',   province:'colchis', fx:0.8397, fy:0.4538, income:13, owner:'tribe_colchi', troops:6, cavalry:1, archers:2, lightInf:2, fort:1, road:false, capital:true },

  // ── Armenia / Parthia / Mesopotamia ───────────────────────────────────────
  { id:'artaxata',   name:'Artaxata',   province:'armenia', fx:0.8894, fy:0.5122, income:16, owner:'armenia', troops:5, cavalry:3, archers:2, lightInf:1, fort:1, road:false, capital:true },
  { id:'tigranocerta',   name:'Tigranakert',   province:'armenia', fx:0.8349, fy:0.5654, income:12, owner:'armenia', troops:4, cavalry:2, archers:2, lightInf:1, fort:1, road:false },

  { id:'babylon',   name:'Babylon',   province:'mesopotamia', fx:0.9073, fy:0.7237, income:26, owner:'seleucid', troops:6, cavalry:2, archers:3, lightInf:1, fort:1, road:false, capital:true },
  { id:'nisibis',   name:'Nisibis',   province:'mesopotamia', fx:0.8403, fy:0.593, income:14, owner:'seleucid', troops:4, cavalry:1, archers:3, lightInf:1, fort:1, road:false },
  { id:'hatra',   name:'Hatra',   province:'mesopotamia', fx:0.869, fy:0.6323, income:13, owner:'seleucid', troops:3, cavalry:2, archers:2, lightInf:1, fort:1, road:false },

  { id:'nisa',   name:'Nisa',   province:'parthia', fx:0.9695, fy:0.5845, income:20, owner:'parthia', troops:8, cavalry:7, archers:4, lightInf:3, fort:2, road:false, capital:true },
  { id:'seleucia',   name:'Seleucia',   province:'parthia', fx:0.9067, fy:0.6982, income:19, owner:'seleucid', troops:5, cavalry:1, archers:3, lightInf:1, fort:0, road:false },
  { id:'ecbatana',   name:'Ecbatana',   province:'parthia', fx:0.9713, fy:0.6482, income:15, owner:'seleucid', troops:3, cavalry:3, archers:2, lightInf:1, fort:0, road:false },

  // ── Syria / Judaea / Egypt ────────────────────────────────────────────────
  { id:'antiochia',   name:'Antiochia',   province:'syria', fx:0.7608, fy:0.6217, income:26, owner:'seleucid', troops:6, cavalry:1, archers:3, lightInf:1, fort:1, road:false, capital:true },
  { id:'damascus',   name:'Damascus',   province:'syria', fx:0.762, fy:0.6982, income:19, owner:'seleucid', troops:5, cavalry:1, archers:3, lightInf:1, fort:0, road:false },
  { id:'palmyra',   name:'Palmyra',   province:'syria', fx:0.7949, fy:0.6663, income:14, owner:'seleucid', troops:3, cavalry:3, archers:2, lightInf:1, fort:0, road:false },

  { id:'hierosolyma',   name:'Hierosolyma',   province:'judaea', fx:0.7446, fy:0.7471, income:17, owner:'egypt', troops:5, cavalry:0, archers:2, lightInf:2, fort:1, road:false, capital:true },
  { id:'caesarea_j',   name:'Gaza',   province:'judaea', fx:0.7344, fy:0.7641, income:15, owner:'egypt', troops:4, cavalry:1, archers:2, lightInf:1, fort:0, road:false },

  { id:'alexandria',   name:'Alexandria',   province:'egypt', fx:0.6585, fy:0.7853, income:41, owner:'egypt', troops:7, cavalry:1, archers:3, lightInf:1, fort:1, road:false, capital:true },
  { id:'pelusium',   name:'Pelusium',   province:'egypt', fx:0.6962, fy:0.78, income:18, owner:'egypt', troops:4, cavalry:1, archers:2, lightInf:1, fort:0, road:false },
  { id:'memphis',   name:'Memphis',   province:'egypt', fx:0.6758, fy:0.813, income:19, owner:'egypt', troops:5, cavalry:0, archers:2, lightInf:2, fort:0, road:false },
  { id:'thebes_eg',   name:'Thebes',   province:'egypt', fx:0.7039, fy:0.9447, income:15, owner:'egypt', troops:4, cavalry:0, archers:2, lightInf:2, fort:0, road:false },

  // ── Campaign map v3: the towns it adds (docs/features/Implemented/campaign-map-v3.md; their garrisons, new-peoples.md "Starting
  // towns"). Option 2's: real sites inside today's map ──
  { id:'tyrus', name:'Tyrus', province:'judaea', fx:0.7476, fy:0.7141, income:23, owner:'egypt', troops:5, cavalry:2, archers:3, lightInf:2, fort:2, road:false },
  { id:'apamea', name:'Apamea', province:'syria', fx:0.762, fy:0.6451, income:19, owner:'seleucid', troops:5, cavalry:4, archers:3, lightInf:2, fort:0, road:false },
  { id:'sardes', name:'Sardes', province:'asia', fx:0.6208, fy:0.5611, income:21, owner:'seleucid', troops:5, cavalry:3, archers:3, lightInf:2, fort:2, road:false },
  { id:'tarsus', name:'Tarsus', province:'cappadocia', fx:0.7344, fy:0.6015, income:15, owner:'seleucid', troops:4, cavalry:2, archers:2, lightInf:2, fort:0, road:false },
  { id:'edessa', name:'Edessa', province:'mesopotamia', fx:0.7996, fy:0.593, income:15, owner:'seleucid', troops:4, cavalry:2, archers:2, lightInf:2, fort:0, road:false },
  { id:'arbela', name:'Arbela', province:'mesopotamia', fx:0.89, fy:0.6142, income:15, owner:'seleucid', troops:4, cavalry:2, archers:2, lightInf:2, fort:0, road:false },
  { id:'petra', name:'Petra', province:'judaea', fx:0.7506, fy:0.7949, income:18, owner:'tribe_nabataei', troops:3, cavalry:3, archers:2, lightInf:1, fort:1, road:false },
  { id:'gades', name:'Gadir', province:'hispania', fx:0.0586, fy:0.6015, income:23, owner:'polis_gadir', troops:5, cavalry:2, archers:2, lightInf:2, fort:1, road:false },
  { id:'numantia', name:'Numantia', province:'hispania', fx:0.1507, fy:0.4516, income:15, owner:'tribe_arevaci', troops:4, cavalry:1, archers:1, lightInf:2, fort:1, road:false },
  { id:'bibracte', name:'Bibracte', province:'gaul', fx:0.2781, fy:0.3241, income:15, owner:'tribe_aedui', troops:4, cavalry:1, archers:1, lightInf:2, fort:1, road:false },
  { id:'tylis', name:'Tylis', province:'thrace', fx:0.6077, fy:0.4474, income:15, owner:'tribe_tylis', troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'dardania', name:'Dardani', province:'illyria', fx:0.5173, fy:0.4527, income:11, owner:'tribe_dardani', troops:3, cavalry:1, archers:1, lightInf:3, fort:0, road:false },
  { id:'manching', name:'Manching', province:'germania', fx:0.3935, fy:0.288, income:15, owner:'tribe_vindelici', troops:4, cavalry:1, archers:1, lightInf:2, fort:1, road:false },
  { id:'hermunduri', name:'Hermunduri', province:'germania', fx:0.3971, fy:0.2338, income:11, owner:'tribe_hermunduri', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'langobardi', name:'Langobardi', province:'cheruscia', fx:0.4019, fy:0.1796, income:11, owner:'tribe_langobardi', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'helis', name:'Helis', province:'thrace', fx:0.6029, fy:0.424, income:15, owner:'tribe_getae', troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false },
  { id:'trapezus', name:'Trapezus', province:'pontus', fx:0.8062, fy:0.4931, income:17, owner:'polis_trapezus', troops:4, cavalry:1, archers:2, lightInf:1, fort:0, road:false },
  { id:'neapolis_sc', name:'Scythae', province:'bosporus', fx:0.7177, fy:0.3783, income:11, owner:'tribe_scythae', troops:2, cavalry:4, archers:3, lightInf:2, fort:0, road:false },
  { id:'eravisci', name:'Eravisci', province:'pannonia', fx:0.4976, fy:0.3252, income:11, owner:'tribe_eravisci', troops:3, cavalry:1, archers:1, lightInf:3, fort:0, road:false },

  // ── …and the opened lands: Ireland, Jutland and Scandinavia, beyond the Elbe, the Pontic steppe, the Caucasus, Cyprus ──
  { id:'emain_macha', name:'Emain Macha', province:'hibernia', fx:0.1824, fy:0.1265, income:15, owner:'tribe_ulaid', troops:4, cavalry:1, archers:1, lightInf:2, fort:0, road:false, capital:true },
  { id:'cruachan', name:'Cruachan', province:'hibernia', fx:0.1579, fy:0.135, income:11, owner:'tribe_connachta', troops:3, cavalry:1, archers:1, lightInf:3, fort:0, road:false },
  { id:'dun_ailinne', name:'Dún Ailinne', province:'hibernia', fx:0.1717, fy:0.1552, income:11, owner:'tribe_laigin', troops:3, cavalry:1, archers:1, lightInf:3, fort:0, road:false },
  { id:'cimbri', name:'Cimbri', province:'cimbrica', fx:0.4061, fy:0.101, income:11, owner:'tribe_cimbri', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false, capital:true },
  { id:'teutones', name:'Teutones', province:'cimbrica', fx:0.3906, fy:0.1275, income:11, owner:'tribe_teutones', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'scandia', name:'Scandia', province:'scandia', fx:0.4474, fy:0.1286, income:11, owner:'tribe_scandii', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false, capital:true },
  { id:'gautae', name:'Gautae', province:'scandia', fx:0.4623, fy:0.0765, income:11, owner:'tribe_gautae', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'suiones', name:'Suiones', province:'suionia', fx:0.5179, fy:0.0521, income:11, owner:'tribe_suiones', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false, capital:true },
  { id:'gutar', name:'Gutar', province:'suionia', fx:0.5191, fy:0.101, income:11, owner:'tribe_gutar', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'chaedini', name:'Chaedini', province:'scandia', fx:0.4384, fy:0.0351, income:11, owner:'tribe_chaedini', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'semnones', name:'Semnones', province:'suebia', fx:0.4288, fy:0.1998, income:11, owner:'tribe_semnones', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false, capital:true },
  { id:'rugii', name:'Rugii', province:'suebia', fx:0.4683, fy:0.1732, income:11, owner:'tribe_rugii', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'lugii', name:'Lugii', province:'suebia', fx:0.4797, fy:0.237, income:11, owner:'tribe_lugii', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'gutones', name:'Gutones', province:'vistula', fx:0.5144, fy:0.1764, income:11, owner:'tribe_gutones', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false, capital:true },
  { id:'vandili', name:'Vandili', province:'vistula', fx:0.5377, fy:0.2157, income:11, owner:'tribe_vandili', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'bastarnae', name:'Bastarnae', province:'bastarnia', fx:0.613, fy:0.3305, income:11, owner:'tribe_bastarnae', troops:3, cavalry:1, archers:1, lightInf:4, fort:0, road:false },
  { id:'tyras', name:'Tyras', province:'bastarnia', fx:0.6609, fy:0.3592, income:17, owner:'polis_tyras', troops:2, cavalry:1, archers:2, lightInf:1, fort:0, road:false, capital:true },
  { id:'olbia', name:'Olbia', province:'scythia', fx:0.68, fy:0.3443, income:23, owner:'polis_olbia', troops:5, cavalry:2, archers:3, lightInf:1, fort:1, road:false, capital:true },
  { id:'gerrhus', name:'Gerrhus', province:'scythia', fx:0.7237, fy:0.3358, income:15, owner:'tribe_scythae', troops:3, cavalry:4, archers:3, lightInf:1, fort:0, road:false },
  { id:'tanais', name:'Tanais', province:'maeotis', fx:0.7955, fy:0.3305, income:17, owner:'polis_tanais', troops:2, cavalry:1, archers:2, lightInf:1, fort:0, road:false, capital:true },
  { id:'maeotae', name:'Maeotae', province:'maeotis', fx:0.7883, fy:0.373, income:11, owner:'tribe_maeotae', troops:2, cavalry:4, archers:3, lightInf:2, fort:1, road:false },
  { id:'siraces', name:'Siraces', province:'sarmatia', fx:0.8158, fy:0.373, income:11, owner:'tribe_siraces', troops:2, cavalry:4, archers:3, lightInf:2, fort:0, road:false, capital:true },
  { id:'chersonesus', name:'Chersonesus', province:'bosporus', fx:0.7117, fy:0.3996, income:17, owner:'polis_chersonesus', troops:4, cavalry:1, archers:2, lightInf:1, fort:1, road:false },
  { id:'dioscurias', name:'Dioscurias', province:'colchis', fx:0.8272, fy:0.4346, income:17, owner:'polis_dioscurias', troops:2, cavalry:1, archers:2, lightInf:1, fort:0, road:false },
  { id:'aorsi', name:'Aorsi', province:'sarmatia', fx:0.8792, fy:0.3974, income:11, owner:'tribe_aorsi', troops:2, cavalry:4, archers:3, lightInf:2, fort:0, road:false },
  { id:'kabalaka', name:'Kabalaka', province:'albania', fx:0.9276, fy:0.4803, income:15, owner:'tribe_albani', troops:5, cavalry:1, archers:1, lightInf:1, fort:1, road:false, capital:true },
  { id:'armazi', name:'Armazi', province:'iberia_c', fx:0.887, fy:0.4633, income:15, owner:'tribe_kartli', troops:5, cavalry:1, archers:1, lightInf:1, fort:1, road:false, capital:true },
  { id:'salamis', name:'Salamis', province:'cyprus', fx:0.7123, fy:0.6557, income:22, owner:'egypt', troops:5, cavalry:2, archers:3, lightInf:2, fort:0, road:false, capital:true },
];

// Map alignment offsets for the upscaled campaign map.
// Applied during projection in map.js so both new games and loaded saves align.
const MAP_NODE_SHIFT_X = 0;
const MAP_NODE_SHIFT_Y = 0;

// ── ADJACENCY MODEL ──────────────────────────────────────────────────────────
// Land connectivity is AUTOMATIC: any two regions (or a region and a sea zone)
// whose territories share a border on the map are connected — REGION_BORDERS,
// baked from the map's art grid (assets/region-borders-v2.js), read by utils.js
// → buildRegionAdjacency. Manual intra-/inter-land edges are no longer listed.
//
// Only two explicit edge sets remain:
//   SEA_ROUTES  — real water crossings (islands & intentional sea lanes).
//                 Traversable AND drawn on the map as dashed waterways.
//   LAND_LINKS  — land crossings the map can't draw: the straits an army
//                 walks. Traversable but NOT drawn.
//
// Audited: legacy links that no longer make sense were removed —
//   ecbatana↔seleucia, ecbatana↔artaxata (illogical Parthia/Armenia carry-overs
//   from older layouts), camulodunum↔vetera (phantom Britain↔Rhine), and the
//   over-long burdigala↔emerita (Aquitania reaches Hispania via Narbo/Corduba).
const SEA_ROUTES = [
  ['nervii', 'camulodunum'],     // English Channel — Belgica ↔ Britannia
  ['nicaea', 'byzantium'],       // Propontis — Bithynia ↔ Thrace
  ['isca', 'bracara'],           // Atlantic — Britannia ↔ Lusitania
  ['ephesus', 'knossos'],        // Aegean — Anatolia ↔ Crete
  ['carthago', 'syracusae'],     // Strait of Sicily — Africa ↔ Sicilia
  ['knossos', 'cyrene'],         // Libyan Sea — Crete ↔ Cyrenaica
  ['nicopolis', 'syracusae'],    // Ionian Sea — Epirus ↔ Sicilia
  ['olisipo', 'tingis'],         // Atlantic approach — Lusitania ↔ Mauretania
  ['carthago_nova', 'cartena'],  // W. Mediterranean — Hispania ↔ Numidia
  ['salonae', 'ancona'],         // Adriatic — Illyria ↔ Italy
  ['neapolis', 'panormus'],      // Tyrrhenian — Italy ↔ Sicilia
  ['rhegion', 'syracusae'],      // Strait of Messana — Magna Graecia ↔ Sicilia
  ['barium', 'dyrrhachium'],     // the historic Brundisium–Dyrrhachium crossing
  ['tarentum', 'nicopolis'],     // Ionian sea-lane — Italy ↔ Epirus
  ['barium', 'salonae'],         // Adriatic — Apulia ↔ Dalmatia
  ['caralis', 'carthago'],       // Sardinia ↔ Africa
  ['caralis', 'panormus'],       // Sardinia ↔ Sicilia
  ['aleria', 'massilia'],        // Ligurian Sea — Corsica ↔ Massilia
  ['aleria', 'caralis'],         // Tyrrhenian — Corsica ↔ Sardinia
  ['knossos', 'sparta_t'],       // Cretan Sea — Crete ↔ Laconia
  ['alexandria', 'cyrene'],      // Libyan coast — Egypt ↔ Cyrenaica
  ['sinope', 'panticapaeum'],    // Euxine — Anatolian Pontus ↔ Crimea
  ['panticapaeum', 'phanagoria'],// Cimmerian Bosporus strait
  ['amisus', 'phasis'],          // Eastern Euxine — Pontic coast ↔ Colchis
  ['phanagoria', 'amisus'],      // Northern Euxine arc
];
// The straits an army crosses on foot (the user, 2026-10-25 / 26), and Athenae–Sparta.
// Every other land move crosses a border the map draws: the gap patches went when the
// regions were re-baked from the art grid, the links that skipped a region between
// (Gergovia–Alesia, Byzantium–Thessalonika, Volubilis–Iol, Iol–Cirta) with them.
const LAND_LINKS = [
  ['rhegion', 'syracusae'],      // Strait of Messana
  ['byzantium', 'nicomedia'],    // the Bosporus
  ['byzantium', 'nicaea'],       // the Bosporus
  ['byzantium', 'pergamon'],     // the Hellespont
  ['panticapaeum', 'phanagoria'],// Cimmerian Bosporus
  ['aleria', 'caralis'],         // Strait of Bonifacio
  ['atrebates', 'londinium'],    // Strait of Dover
  ['athenae', 'sparta_t'],       // kept from Athenae's old Peloponnesian exclave
  // campaign map v3
  ['gades', 'tingis'],           // Pillars of Hercules, from Gadir
  ['votadini', 'emain_macha'],   // the North Channel — Kintyre ↔ Antrim
  ['teutones', 'scandia'],       // the Great Belt — Funen ↔ Zealand
];
// The straits a ship sails through: seas the borders table doesn't join, their water too narrow for the shapes to
// touch (bug list C61: the Propontis, the Black Sea and the Sea of Azov were shut off from the other seas).
const SEA_LINKS = [
  ['sea_propontis', 'sea_aegean'], // the Hellespont
  ['sea_propontis', 'sea_black'],  // the Bosporus
];
// Back-compat: REGION_EDGES is now ONLY the explicit (non-auto) edges. The full
// movement graph = these ∪ REGION_BORDERS — assembled in utils.js
// (adj / buildRegionAdjacency).
// Pairs the map draws as neighbours that must not be passable. The mirror of
// LAND_LINKS, applied after it in buildRegionAdjacency so it always wins.
const BLOCKED_LINKS = [
  ['emerita', 'lancia'],         // Cordillera Central — Vettones ↔ Lancia
  ['aquae_gr', 'mediolanum'],    // the Alps — Aquae's land reaches the crest (the user, 2026-10-27)
  ['aquileia', 'vindobona'],     // the eastern Alps — Tergeste ↔ Vindobona (the user, 2026-10-27)
];

// The links that cross an impassable range instead of a border on open land (the borders table counts a
// narrow range between two regions as their border), each with its track through the range, which the
// ground paints (map-terrain.js) so the way can be seen: [a, b, [x0, y0, x1, y1 …] art px]. Generated by
// scripts/mountain-passes.js, which finds them — rerun it after the regions or the ground are re-baked.
const MOUNTAIN_PASSES = [
  ['artaxata', 'phasis', [2871, 907, 2877, 897, 2873, 893, 2861, 889, 2859, 859]],   // Artaxata – Phasis
  ['eravisci', 'lugii', [1649, 545, 1653, 535, 1631, 519]],   // Eravisci – Lugii
];

// Regions that must never hold a coast edge, even where their land reaches water the
// city never sees (it would make them fleet-reachable and open to amphibious assault).
// Empty since the re-bake: Vindobona and Thebes no longer reach the sea.
const LANDLOCKED_REGIONS = [];

const REGION_EDGES = [].concat(SEA_ROUTES, LAND_LINKS);
window.SEA_ROUTES = SEA_ROUTES;
window.LAND_LINKS = LAND_LINKS;

// ── §5b  THE KNOWN WORLD, 272 BCE ────────────────────────────────────────────
// docs/features/Implemented/punic-opening.md. A fresh Rome campaign charts more than its own
// doorstep: the Republic has just finished the Pyrrhic War, holds treaties with
// Carthage dating to 509 BCE, and trades across the western Mediterranean. So
// the opening map shows the world Rome KNEW — Italy, the islands, the Punic
// coast, Massilia, the Adriatic, and the Greek mainland Pyrrhus came from.
//
// Revealed terrain is NOT live intelligence: enemy army markers stay gated by
// fogVisibleSet (territory ring + recon), so this shows geography, never troop
// movements. Everything omitted here — inland Gaul, Germania, Britannia, Iberia,
// Dacia, Anatolia, the Levant, Egypt — stays dark, so exploration still matters.
const KNOWN_WORLD_272BCE = {
  regions: [
    // Italy entire (incl. the Senone frontier the first mission targets)
    'roma_cap', 'ariminum', 'ancona', 'neapolis', 'capua',
    'barium', 'tarentum', 'rhegion', 'mediolanum', 'aquileia', 'genua',
    // The islands contested with Carthage
    'syracusae', 'panormus', 'caralis', 'aleria',
    // The Punic African coast
    'carthago', 'utica', 'leptis',
    // Massilia — Rome's old Greek ally on the Ligurian coast
    'massilia',
    // The eastern Adriatic + the Greek world Pyrrhus sailed home to
    'salonae', 'dyrrhachium', 'arduba',
    'nicopolis', 'dodona', 'corinthus', 'pella', 'thessalonika',
    'athenae', 'sparta_t',
  ],
  // Connecting waters — without these the Mediterranean reads as a black void
  // between charted coasts. Western + Ionian/Adriatic only; the Aegean and
  // everything east stays unknown.
  seas: [
    'sea_sicily', 'sea_ligurian', 'sea_ionian', 'sea_adriatic', 'sea_lion',
    'sea_african', 'sea_sardinian', 'sea_tyrrhenian',
  ],
};
window.KNOWN_WORLD_272BCE = KNOWN_WORLD_272BCE;

// Each faction's known world at campaign start, by FACTION_FLAVOUR `knownWorld` key; a
// faction with none starts with its own land and one ring. The six beyond Rome's are from
// docs/features/Implemented/flavour-<id>.md §5, the last seven from docs/features/Implemented/faction-starts.md.
// Coasts only, as for Rome — no ring around them.
const KNOWN_WORLD = {
  rome: KNOWN_WORLD_272BCE,
  // The Seleucid East it grew out of; the road west through Cappadocia; the Syrian coast.
  parthia: {
    regions: [
      'nisa', 'seleucia', 'ecbatana',
      'babylon', 'nisibis', 'hatra',
      'artaxata', 'tigranocerta',
      'antiochia', 'damascus', 'palmyra',
      'mazaca',
      // campaign map v3
      'edessa', 'arbela', 'apamea',
    ],
    seas: ['sea_levantine'],
  },
  // The western sea the Punic fleets sailed, and the cities it traded and fought with.
  carthage: {
    regions: [
      'carthago', 'utica', 'leptis', 'cirta', 'cartena',
      'tingis', 'volubilis', 'caesarea_m', 'cyrene', 'berenice',
      'panormus', 'syracusae', 'caralis', 'aleria',
      'carthago_nova', 'arse', 'massilia',
      // Treaties with Rome since 509 BCE
      'roma_cap', 'neapolis',
      // campaign map v3
      'gades', 'tyrus',
    ],
    seas: [
      'sea_sicily', 'sea_ionian', 'sea_sardinian', 'sea_african', 'sea_tyrrhenian',
      'sea_balearic', 'sea_atlantic', 'sea_syrtis', 'sea_alboran',
    ],
  },
  // Gaul and the lands its traders, raiders and kin reached (southern Britain left out).
  gaul: {
    regions: [
      'gergovia', 'lugdunum', 'alesia', 'avaricum', 'burdigala', 'darioritum', 'massilia',
      'narbo', 'nervii', 'atrebates',
      // The Insubres are Gauls, the Ligures their neighbours; the Rhine
      'mediolanum', 'aquileia', 'genua',
      'mogontiacum', 'aquae_gr', 'vetera',
      // campaign map v3
      'bibracte', 'manching',
    ],
    seas: ['sea_lion', 'sea_ligurian', 'sea_biscay', 'sea_channel'],
  },
  // The Ptolemaic sea and its rivals — Seleucid Syria, and the Aegean its fleets held in the 270s.
  egypt: {
    regions: [
      'alexandria', 'pelusium', 'memphis', 'thebes_eg',
      'hierosolyma', 'caesarea_j', 'cyrene', 'berenice', 'knossos',
      'antiochia', 'damascus', 'palmyra',
      'athenae', 'corinthus', 'ephesus', 'pergamon',
      // campaign map v3
      'tyrus', 'salamis', 'petra', 'apamea', 'sardes', 'tarsus',
    ],
    seas: ['sea_egyptian', 'sea_levantine', 'sea_libyan', 'sea_cretan', 'sea_aegean'],
  },
  // The Greek world, and the capitals of the other heirs of Alexander.
  macedon: {
    regions: [
      'pella', 'thessalonika', 'corinthus', 'athenae', 'sparta_t',
      'nicopolis', 'dodona', 'philippopolis', 'byzantium', 'dyrrhachium',
      'pergamon', 'ephesus', 'nicomedia', 'nicaea', 'knossos',
      'alexandria', 'antiochia',
      // campaign map v3
      'tylis', 'helis', 'dardania', 'sardes',
    ],
    seas: ['sea_aegean', 'sea_cretan', 'sea_ionian', 'sea_propontis'],
  },
  // The Black Sea and Anatolia.
  pontic: {
    regions: [
      'sinope', 'amisus', 'panticapaeum', 'phanagoria', 'phasis',
      'mazaca', 'ancyra', 'iconium', 'nicomedia', 'nicaea',
      'artaxata', 'tigranocerta',
      'pergamon', 'ephesus', 'byzantium',
      // campaign map v3
      'trapezus', 'dioscurias', 'chersonesus', 'tanais', 'olbia',
    ],
    seas: ['sea_black', 'sea_aegean', 'sea_propontis', 'sea_azov'],
  },
  // The seven that came later (docs/features/Implemented/faction-starts.md).
  // Pyrrhus's wars: Greece, Italy and Sicily.
  epirus: {
    regions: [
      'nicopolis', 'dodona', 'dyrrhachium', 'pella', 'thessalonika', 'corinthus', 'athenae', 'sparta_t',
      'tarentum', 'rhegion', 'neapolis', 'roma_cap', 'syracusae', 'panormus',
    ],
    seas: ['sea_ionian', 'sea_adriatic', 'sea_sicily'],
  },
  // The Straits and the Black Sea's southern shore; the Northern League's road.
  bithynia: {
    regions: [
      'nicomedia', 'nicaea', 'byzantium', 'tylis', 'philippopolis',
      'sinope', 'amisus', 'ancyra', 'pergamon', 'sardes', 'ephesus',
    ],
    seas: ['sea_propontis', 'sea_black', 'sea_aegean'],
  },
  // The Aegean's cities, and the courts it paid and played.
  attalid: {
    regions: [
      'pergamon', 'ephesus', 'sardes', 'nicomedia', 'nicaea', 'byzantium', 'ancyra',
      'athenae', 'corinthus', 'knossos', 'antiochia', 'alexandria',
    ],
    seas: ['sea_aegean', 'sea_propontis', 'sea_cretan'],
  },
  // The road the Gauls came by: the Danube, Thrace, the Straits, Asia.
  galatia: {
    regions: [
      'ancyra', 'iconium', 'tylis', 'philippopolis', 'dardania', 'pella', 'thessalonika', 'byzantium',
      'nicomedia', 'nicaea', 'pergamon', 'sardes', 'mazaca', 'sinope', 'amisus',
    ],
    seas: ['sea_propontis'],
  },
  // The plateau and the roads off it: to the Black Sea, to Syria, to Armenia.
  cappadocia: {
    regions: [
      'mazaca', 'ancyra', 'iconium', 'sinope', 'amisus', 'trapezus', 'tarsus',
      'antiochia', 'edessa', 'artaxata', 'tigranocerta', 'sardes',
    ],
    seas: [],
  },
  // The empire's own reach, and its rivals' capitals.
  seleucid: {
    regions: [
      'alexandria', 'pelusium', 'memphis', 'hierosolyma', 'caesarea_j', 'tyrus', 'salamis', 'petra',
      'pergamon', 'nicomedia', 'nicaea', 'byzantium', 'sinope', 'mazaca', 'ancyra', 'iconium',
      'artaxata', 'tigranocerta', 'nisa', 'pella', 'corinthus', 'athenae',
    ],
    seas: ['sea_levantine', 'sea_aegean', 'sea_cretan', 'sea_egyptian', 'sea_propontis'],
  },
  // The highlands, the Caucasus and the Black Sea ports below them, Mesopotamia.
  armenia: {
    regions: [
      'artaxata', 'tigranocerta', 'armazi', 'kabalaka', 'trapezus', 'phasis', 'sinope', 'amisus',
      'mazaca', 'nisibis', 'edessa', 'hatra', 'arbela', 'ecbatana', 'seleucia', 'antiochia',
    ],
    seas: [],
  },
};
window.KNOWN_WORLD = KNOWN_WORLD;


// ── §6  PROVINCES ─────────────────────────────────────────────────────────
// Province metadata (towns, layout) and groupings of city-regions.
// Pure data. Used by the province view (province.js) and a few aggregate
// lookups across the codebase (endturn / map / generals / events).
//
//   PROVINCE_DATA      — per-province town lists + their canvas-layout fractions
//   PROVINCE_GROUPS    — province display name, capital city, member city ids
//   CITY_TO_PROVINCE   — reverse lookup (city id -> province id), computed below

const PROVINCE_DATA = {
  rome:     { towns:[
    {id:'roma_cap',    name:'Roma',         type:'capital',  income:46, troops:8, cavalry:0, desc:'Seat of the Senate, directing an Italian alliance newly hardened by war'},
    {id:'ariminum',    name:'Ariminum',     type:'barracks', income:10, troops:2, cavalry:0, desc:'Senone-held Ager Gallicus around the future colony, blocking the northern Adriatic road'},
    {id:'ancona',       name:'Ancona',        type:'barracks', income:17, troops:4, cavalry:0, desc:'Greek harbour in Picenum, allied to Rome but still facing the Adriatic frontier'},
    {id:'neapolis',    name:'Neapolis',     type:'port',     income:22, troops:4, cavalry:2, desc:'Hellenic port and Roman ally, bustling with traders from across the sea'},
    {id:'capua',       name:'Capua',        type:'barracks', income:18, troops:4, cavalry:1, desc:'Wealthy Campanian ally on the Via Appia, bound to Rome after the wars for Italy'},
  ], layout:[[0.50,0.24],[0.20,0.66],[0.80,0.66],[0.35,0.50],[0.50,0.84]] },

  gaul:     { towns:[
    {id:'gergovia',    name:'Gergovia',     type:'capital',  income:29, troops:8, cavalry:1, desc:'Arverni hill-fort on the plateau — the natural seat of their power in 272 BCE'},
    {id:'lugdunum',    name:'Lugudunon',    type:'barracks', income:13, troops:4, cavalry:0, desc:'Gallic hill and river-crossing before the later Roman colony of Lugdunum'},
    {id:'alesia',      name:'Alesia',       type:'barracks', income:20, troops:6, cavalry:1, desc:'Mandubian oppidum on the heights — a neighbour the Arverni must subdue or ally'},
    {id:'massilia',    name:'Massilia',     type:'port',     income:20, troops:2, cavalry:0, desc:'Independent Greek trading colony on the Mediterranean coast'},
    {id:'burdigala',   name:'Burdigala',    type:'port',     income:18, troops:4, cavalry:1, desc:'Great Aquitanian wine-port on the Garunna, mart of the Bituriges Vivisci'},
    {id:'avaricum',    name:'Avaricum',     type:'barracks', income:17, troops:4, cavalry:1, desc:'Bituriges oppidum in the open heart of Gaul'},
    {id:'darioritum',  name:'Darioritum',   type:'port',     income:13, troops:3, cavalry:1, desc:'Veneti harbour-land in Armorica, looking out across the Atlantic approaches'},
  ], layout:[[0.50,0.18],[0.32,0.40],[0.68,0.40],[0.78,0.58],[0.22,0.58],[0.35,0.78],[0.62,0.78]] },

  narbonensis: { towns:[
    {id:'narbo',       name:'Naro',         type:'capital',  income:18, troops:5, cavalry:0, desc:'Volcae harbour-land near Massilia, controlling the coastal road between Iberia and Italy'},
  ], layout:[[0.50,0.50]] },

  hispania: { towns:[
    {id:'carthago_nova',name:'Mastia',      type:'capital', income:25, troops:6, cavalry:1, desc:'Southeastern Iberian harbour before the later Punic foundation of Qart Hadasht'},
    {id:'emerita',     name:'Vettones',     type:'mine',     income:22, troops:2, cavalry:0, desc:'Western plateau tribes guarding rich inland metal routes'},
    {id:'caesaraugusta',name:'Salduie',     type:'farm',    income:13, troops:2, cavalry:1, desc:'Iberian town of the Ebro valley before the later Augustan colony'},
    {id:'corduba',     name:'Corduba',      type:'mine',     income:20, troops:5, cavalry:2, desc:'Wealthy Baetican city above the Baetis, ringed by the silver of the Sierra Morena'},
    {id:'lancia',      name:'Lancia',       type:'barracks', income:15, troops:4, cavalry:1, desc:'Asturian hill-centre guarding the northern routes toward the plateau'},
    {id:'arse',        name:'Arse',         type:'port',     income:17, troops:3, cavalry:1, desc:'Edetani stronghold on the eastern coast before later Saguntum'},
  ], layout:[[0.50,0.24],[0.18,0.58],[0.78,0.58],[0.32,0.80],[0.62,0.80],[0.50,0.94]] },

  britannia:{ towns:[
    {id:'camulodunum', name:'Camulodunon',  type:'capital',  income:17, troops:6, cavalry:0, desc:'Major southern British stronghold before Roman Camulodunum'},
    {id:'londinium',   name:'Tamesis',      type:'port',     income:13, troops:2, cavalry:0, desc:'Thames crossing and river corridor of the Trinovantes'},
    {id:'isca',        name:'Dumnonii',     type:'barracks', income:10, troops:4, cavalry:0, desc:'Southwestern British tribal lands controlling the western approaches'},
    {id:'ordovices',   name:'Ordovices',    type:'barracks', income:11, troops:4, cavalry:0, desc:'Mountain tribes of Wales, hard to reach and harder to subdue'},
  ], layout:[[0.25,0.32],[0.72,0.32],[0.33,0.70],[0.68,0.70]] },

  brigantia:{ towns:[
    {id:'eboracum',     name:'Brigantes',     type:'capital', income:14, troops:6, cavalry:1, desc:'Great northern British confederation between Pennines and eastern coast'},
    {id:'votadini',     name:'Votadini',      type:'barracks', income:11, troops:4, cavalry:1, desc:'Northumbrian frontier people between Brigantes and Caledonii'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  caledonia:{ towns:[
    {id:'mons_graupius',name:'Caledonii',     type:'capital', income:8,  troops:8, cavalry:1, desc:'Remote northern clans beyond the reach of southern British politics'},
  ], layout:[[0.50,0.50]] },

  lusitania:{ towns:[
    {id:'olisipo',     name:'Olisipo',      type:'capital',  income:16, troops:6, cavalry:1, desc:'Atlantic harbour on the edge of the known world'},
    {id:'bracara',     name:'Bracari',      type:'farm',     income:11, troops:2, cavalry:0, desc:'Northern Bracari hill-country above the Atlantic approaches'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  germania: { towns:[
    {id:'mogontiacum', name:'Mogontiacum',  type:'capital',  income:15, troops:8, cavalry:1, desc:'Fortified stronghold guarding the Rhine frontier'},
    {id:'aquae_gr',    name:'Aquae',        type:'barracks', income:9,  troops:4, cavalry:0, desc:'A forest encampment where warriors train in harsh terrain'},
    {id:'vetera',      name:'Vetera',       type:'port',     income:11, troops:4, cavalry:1, desc:'Lower Rhine river-fortress, gateway to the Germanic heartland'},
  ], layout:[[0.20,0.20],[0.80,0.20],[0.50,0.75]] },

  cheruscia: { towns:[
    {id:'teutoburg',   name:'Cherusci',     type:'capital',  income:9,  troops:8, cavalry:1, desc:'Forest gathering-ground of the Cherusci beyond the Rhine frontier'},
  ], layout:[[0.50,0.50]] },

  sicilia:  { towns:[
    {id:'syracusae',   name:'Syracusae',    type:'capital',  income:23, troops:4, cavalry:0, desc:'Independent Greek kingdom of eastern Sicily, wary of Carthage and Italian ambitions'},
    {id:'panormus',    name:'Panormus',     type:'port',     income:17, troops:2, cavalry:0, desc:'Punic northern harbour and Carthage\'s strongest Sicilian foothold'},
  ], layout:[[0.72,0.40],[0.28,0.68]] },

  belgica:  { towns:[
	{id:'nervii',    name:'Nervii',     	type:'capital',  income:16, troops:6, cavalry:0, desc:'Northern Belgic stronghold between Rhine, forest, and coastal trade'},
	{id:'atrebates', name:'Atrebates',  	type:'barracks', income:11, troops:4, cavalry:0, desc:'Western Belgic tribal lands facing both Gaul and the Channel'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  illyria:  { towns:[
    {id:'salonae',     name:'Salonae',      type:'capital',  income:18, troops:6, cavalry:1, desc:'Dalmatian coast capital'},
    {id:'arduba',      name:'Arduba',    type:'port',     income:13, troops:2, cavalry:0, 	 desc:'Most heroic women in Illyria live here'},
    {id:'dyrrhachium', name:'Dyrrhachium',  type:'port',     income:19, troops:5, cavalry:1, desc:'The great Adriatic harbour and western gate of the Via Egnatia'},
  ], layout:[[0.30,0.40],[0.72,0.68],[0.50,0.90]] },

  mauretania:{ towns:[
    {id:'tingis',      name:'Tingis',       type:'capital',  income:17, troops:6, cavalry:2, desc:'Western Mauri harbour watching the Atlantic straits'},
    {id:'volubilis',   name:'Volubilis',    type:'farm',     income:11, troops:3, cavalry:2, desc:'Inland Mauri town controlling the fertile approaches below the Rif'},
    {id:'caesarea_m',  name:'Iol',          type:'barracks', income:11, troops:2, cavalry:2, desc:'Coastal Mauri settlement before its later royal and Roman refounding as Caesarea'},
  ], layout:[[0.24,0.34],[0.50,0.78],[0.78,0.44]] },

  numidia:  { towns:[
    {id:'cirta',       name:'Cirta',        type:'capital',  income:18, troops:6, cavalry:2, desc:'Massylii hill capital and horse-country of eastern Numidia'},
    {id:'cartena',     name:'Siga',         type:'barracks', income:13, troops:2, cavalry:1, desc:'Masaesyli centre in western Numidia, balancing Carthage and the Mauri'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  carthage: { towns:[
    {id:'carthago',    name:'Carthago',     type:'capital',  income:35, troops:10, cavalry:1, desc:'Punic metropolis and western sea power, wealthy but still watching Rome rise across the water'},
    {id:'utica',       name:'Utica',        type:'port',     income:17, troops:4, cavalry:0, desc:'Old Phoenician harbour and senior city of the African coast'},
    {id:'leptis',      name:'Leptis Magna', type:'mine',     income:13, troops:2, cavalry:0, desc:'Tripolitanian Punic city drawing wealth from caravan routes and the coastal trade'},
  ], layout:[[0.50,0.28],[0.20,0.72],[0.80,0.72]] },

  cyrenaica:{ towns:[
    {id:'cyrene',      name:'Cyrene',       type:'capital',  income:21, troops:6, cavalry:2, desc:'Greek capital of Magas, independent from Alexandria in this generation'},
    {id:'berenice',    name:'Euesperides',  type:'port',     income:13, troops:2, cavalry:0, desc:'Western Cyrenaican harbour before the later Ptolemaic renaming to Berenice'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  greece:   { towns:[
    {id:'athenae',     name:'Athenae',      type:'capital',  income:24, troops:5, cavalry:1, desc:'Jewel of the Aegean — seat of philosophy, sea-power, and democratic pride'},
    {id:'sparta_t',    name:'Sparta',       type:'barracks', income:11, troops:5, cavalry:0, desc:'Warrior city-state whose soldiers know no retreat and fear no king'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  macedonia:{ towns:[
    {id:'pella',       name:'Pella',        type:'capital',  income:25, troops:8, cavalry:2, desc:'City of Alexander the Great'},
    {id:'thessalonika',name:'Thessalonika', type:'port',     income:16, troops:4, cavalry:0, desc:'Northern Aegean harbour'},
    {id:'corinthus',   name:'Corinthus',    type:'barracks', income:16, troops:5, cavalry:0, desc:'Antigonid garrison on the isthmus — the key to Greece'},
  ], layout:[[0.25,0.30],[0.75,0.30],[0.50,0.75]] },

  dacia:    { towns:[
    {id:'sarmizegetusa',name:'Sarmizegetusa',type:'capital', income:15, troops:8, cavalry:1, desc:'Mountain fortress capital'},
    {id:'apulum',      name:'Apulum',       type:'mine',     income:13, troops:2, cavalry:0, desc:'Transylvanian gold mine'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  thrace:   { towns:[
    {id:'philippopolis',name:'Philippopolis',type:'capital', income:14, troops:5, cavalry:1, desc:'Odrysian stronghold on the Thracian plain'},
    {id:'byzantium',   name:'Byzantium',    type:'port',     income:18, troops:4, cavalry:0, desc:'Independent Greek polis guarding the Bosporus crossing'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  asia: { towns:[
    {id:'pergamon',    name:'Pergamon',     type:'capital',  income:30, troops:8, cavalry:1, desc:'Attalid citadel and treasury of western Anatolia'},
    {id:'ephesus',     name:'Ephesus',      type:'port',     income:20, troops:4, cavalry:0, desc:'Great Ionian port under Seleucid influence'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  galatia: { towns:[
    {id:'ancyra',      name:'Ancyra',       type:'capital',  income:11, troops:4, cavalry:1, desc:'Galatian tetrarch hill-fort on the central plateau'},
    {id:'iconium',     name:'Iconium',      type:'barracks', income:10, troops:3, cavalry:1, desc:'Lycaonian emporium on the road between the plateau and Ionia'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  cappadocia: { towns:[
    {id:'mazaca',      name:'Mazaca',       type:'capital',  income:16, troops:5, cavalry:2, desc:'Ariarathid capital on the volcanic plateau'},
  ], layout:[[0.50,0.50]] },

  pontus:   { towns:[
    {id:'amisus',      name:'Amisus',       type:'capital',  income:14, troops:5, cavalry:1, desc:'Port of the Mithridatid kings, under the Pontic hills'},
    {id:'sinope',      name:'Sinope',       type:'port',     income:20, troops:6, cavalry:1, desc:'Free Greek city with two harbours, the richest on its shore'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  bosporus: { towns:[
    {id:'panticapaeum',name:'Panticapaeum', type:'capital',  income:18, troops:5, cavalry:2, desc:'Greek metropolis of the Cimmerian Bosporus'},
    {id:'phanagoria',  name:'Phanagoria',   type:'port',     income:13, troops:3, cavalry:1, desc:'Eastern Bosporan emporium on the Taman shore'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  colchis:  { towns:[
    {id:'phasis',      name:'Phasis',       type:'capital',  income:13, troops:4, cavalry:1, desc:'Colchian river-mouth emporium on the eastern Euxine'},
  ], layout:[[0.50,0.50]] },

  armenia:  { towns:[
    {id:'artaxata',    name:'Artaxata',     type:'capital',  income:18, troops:6, cavalry:4, desc:'Armenian royal capital'},
    {id:'tigranocerta',name:'Tigranakert',  type:'barracks', income:13, troops:4, cavalry:2, desc:'Armenian highland stronghold guarding the southern approaches'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  syria:    { towns:[
    {id:'antiochia',   name:'Antiochia',    type:'capital',  income:28, troops:6, cavalry:1, desc:'Jewel of the Seleucid East'},
    {id:'damascus',    name:'Damascus',     type:'port',     income:18, troops:4, cavalry:1, desc:'Ancient spice caravan hub'},
    {id:'palmyra',     name:'Palmyra',      type:'mine',     income:13, troops:2, cavalry:2, desc:'Desert trade oasis'},
  ], layout:[[0.50,0.28],[0.20,0.72],[0.80,0.72]] },

  judaea:   { towns:[
    {id:'hierosolyma', name:'Hierosolyma',  type:'capital',  income:18, troops:6, cavalry:0, desc:'Sacred walled capital'},
    {id:'caesarea_j',  name:'Gaza',         type:'port',     income:16, troops:2, cavalry:0, desc:'Southern coastal stronghold on the road between Egypt and Judaea'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  egypt:    { towns:[
    {id:'alexandria',  name:'Alexandria',   type:'capital',  income:40, troops:8, cavalry:1, desc:'Lagid capital and lighthouse of the eastern Mediterranean'},
    {id:'pelusium',    name:'Pelusium',     type:'barracks', income:18, troops:4, cavalry:1, desc:'Fortress of the eastern Delta, guarding the road toward Judaea and Syria'},
    {id:'memphis',     name:'Memphis',      type:'farm',     income:20, troops:4, cavalry:0, desc:'Ancient Nile capital and religious centre beneath Ptolemaic rule'},
    {id:'thebes_eg',   name:'Thebes',       type:'temple',   income:16, troops:2, cavalry:0, desc:'Temple city of Amun, still sacred though far from the new Greek court'},
  ], layout:[[0.50,0.24],[0.76,0.46],[0.32,0.66],[0.62,0.84]] },

  cisalpina:{ towns:[
    {id:'mediolanum',  name:'Mediolanum',   type:'capital',  income:23, troops:6, cavalry:1, desc:'Insubrian centre in the Po plain, outside Rome\'s Italian settlement'},
    {id:'aquileia',    name:'Tergeste',     type:'port',     income:17, troops:4, cavalry:0, desc:'Carni and Venetic north-Adriatic gateway before the later colony of Aquileia'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },
  // the Ligurian coast and its hills between Massilia and Etruria (the user, 2026-11-17): a land of its own, so the
  // missions that ask for all of Cisalpina ask for no more than before
  liguria:{ towns:[
    {id:'genua',       name:'Genua',        type:'capital',  income:11, troops:3, cavalry:0, desc:'Harbour of the Ligurian hill-tribes under the Apennines, trading with Massilia and Etruria'},
  ], layout:[[0.50,0.55]] },

  pannonia: { towns:[
    {id:'carnuntum',   name:'Carnuntum',    type:'capital',  income:18, troops:6, cavalry:1, desc:'Danube legionary fortress'},
    {id:'vindobona',   name:'Vindobona',    type:'barracks', income:11, troops:4, cavalry:1, desc:'Germanic frontier camp'},
    {id:'savaria',     name:'Savaria',      type:'farm',     income:11, troops:4, cavalry:0, desc:'Prosperous settlement of the Eravisci, controlling the Amber Road'},
  ], layout:[[0.20,0.20],[0.80,0.20],[0.50,0.75]] },

  marcomannia: { towns:[
    {id:'maroboduum',  name:'Boihaemum',    type:'capital',  income:12, troops:7, cavalry:2, desc:'Bohemian basin of the Boii, long before Maroboduus and the Marcomanni kings'},
  ], layout:[[0.50,0.50]] },

  epirus:   { towns:[
    {id:'nicopolis',   name:'Nicopolis',    type:'capital',  income:14, troops:5, cavalry:0, desc:'Royal city on the Ambracian Gulf'},
    {id:'dodona',      name:'Dodona',       type:'temple',   income:11, troops:3, cavalry:0, desc:'Sacred oracle of Zeus, consulted by kings and generals'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  bithynia: { towns:[
    {id:'nicomedia',   name:'Nicomedia',    type:'capital',  income:21, troops:6, cavalry:1, desc:'Gateway to Asia — wealthy port city'},
    {id:'nicaea',      name:'Nicaea',       type:'port',     income:16, troops:2, cavalry:0, desc:'Lakeside Bithynian city of councils and walls'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  mesopotamia:{ towns:[
    {id:'babylon',     name:'Babylon',      type:'capital',  income:25, troops:8, cavalry:2, desc:'Ancient seat of civilization'},
    {id:'nisibis',     name:'Nisibis',      type:'barracks', income:13, troops:4, cavalry:2, desc:'Frontier military garrison'},
    {id:'hatra',       name:'Hatra',        type:'mine',     income:16, troops:2, cavalry:1, desc:'Desert caravan terminus'},
  ], layout:[[0.50,0.28],[0.20,0.72],[0.80,0.72]] },

  crete:    { towns:[
    {id:'knossos',     name:'Knossos',      type:'capital',  income:18, troops:6, cavalry:0, desc:'Ptolemaic naval station on the Cretan coast'},
  ], layout:[[0.30,0.40],[0.72,0.68]] },

  parthia:  { towns:[
    {id:'nisa',        name:'Nisa',         type:'capital',  income:20, troops:8, cavalry:7, desc:'Early Arsacid stronghold on the edge of the Iranian plateau'},
    {id:'seleucia',    name:'Seleucia',     type:'port',     income:18, troops:4, cavalry:1, desc:'Hellenistic river city'},
    {id:'ecbatana',    name:'Ecbatana',     type:'mine',     income:13, troops:4, cavalry:4, desc:'Mountain treasury fortress'},
  ], layout:[[0.50,0.28],[0.20,0.72],[0.80,0.72]] },

  magna_graecia: { towns:[
    {id:'tarentum',    name:'Tarentum',     type:'capital',  income:22, troops:5, cavalry:1, desc:'Greatest Greek city of the south, just surrendered after Pyrrhus abandoned Italy'},
    {id:'barium',      name:'Barium',       type:'port',     income:15, troops:3, cavalry:1, desc:'Apulian harbour drawn into Rome\'s newly secured southern frontier'},
    {id:'rhegion',     name:'Rhegion',      type:'port',     income:16, troops:3, cavalry:1, desc:'Greek city at the toe of Italy, a Roman-aligned watchpost above the Sicilian strait'},
  ], layout:[[0.50,0.24],[0.74,0.62],[0.32,0.78]] },

  sardinia: { towns:[
    {id:'caralis',     name:'Caralis',      type:'capital',  income:16, troops:4, cavalry:1, desc:'Chief Punic city of southern Sardinia, anchoring Carthage\'s island network'},
    {id:'aleria',      name:'Aleria',       type:'port',     income:12, troops:2, cavalry:0, desc:'Old harbour-colony on Corsica, tied into Carthaginian sea power'},
  ], layout:[[0.50,0.70],[0.45,0.30]] },
};

// ── PROVINCE_GROUPS: pure UI-layer grouping ────────────────────────────────
// Cities ARE regions in the gameplay system (G.regions). This map exists ONLY
// for the Province View UI to aggregate stats and group cities visually.
// Gameplay logic NEVER reads from PROVINCE_GROUPS — only the UI does.
const PROVINCE_GROUPS = {
  britannia: { name:'Britannia',  capitalId:'camulodunum',   cityIds:['camulodunum', 'londinium', 'isca', 'ordovices'] },
  brigantia: { name:'Brigantia', capitalId:'eboracum',       cityIds:['eboracum', 'votadini'] },
  caledonia: { name:'Caledonia', capitalId:'mons_graupius',  cityIds:['mons_graupius'] },
  lusitania: { name:'Lusitania', capitalId:'olisipo', cityIds:['olisipo', 'bracara'] },
  hispania:    { name:'Hispania',    capitalId:'carthago_nova', cityIds:['carthago_nova', 'emerita', 'caesaraugusta', 'corduba', 'lancia', 'arse', 'gades', 'numantia'] },
  gaul:        { name:'Gaul',        capitalId:'gergovia',      cityIds:['gergovia', 'alesia', 'lugdunum', 'massilia', 'burdigala', 'avaricum', 'darioritum', 'bibracte'] },
  narbonensis: { name:'Volcae',      capitalId:'narbo',         cityIds:['narbo'] },
  germania:    { name:'Germania',    capitalId:'mogontiacum', cityIds:['mogontiacum', 'aquae_gr', 'vetera', 'manching', 'hermunduri'] },
  cheruscia:   { name:'Cherusci',   capitalId:'teutoburg',   cityIds:['teutoburg', 'langobardi'] },
  belgica: { name:'Belgica', capitalId:'nervii', cityIds:['nervii', 'atrebates'] },
  cisalpina: { name:'Gallia Cisalpina', capitalId:'mediolanum', cityIds:['mediolanum', 'aquileia'] },
  liguria: { name:'Liguria', capitalId:'genua', cityIds:['genua'] },
  rome: { name:'Italia', capitalId:'roma_cap', cityIds:['roma_cap', 'ariminum', 'ancona', 'capua', 'neapolis'] },
  sicilia: { name:'Sicilia', capitalId:'syracusae', cityIds:['syracusae', 'panormus'] },
  illyria: { name:'Illyria', capitalId:'salonae', cityIds:['salonae', 'arduba', 'dyrrhachium', 'dardania'] },
  magna_graecia: { name:'Magna Graecia', capitalId:'tarentum', cityIds:['tarentum', 'barium', 'rhegion'] },
  sardinia: { name:'Corsica et Sardinia', capitalId:'caralis', cityIds:['caralis', 'aleria'] },
  pannonia:    { name:'Pannonia',    capitalId:'carnuntum',  cityIds:['carnuntum', 'vindobona', 'savaria', 'eravisci'] },
  marcomannia: { name:'Boihaemum', capitalId:'maroboduum', cityIds:['maroboduum'] },
  mauretania: { name:'Mauretania', capitalId:'tingis', cityIds:['tingis', 'volubilis', 'caesarea_m'] },
  numidia: { name:'Numidia', capitalId:'cirta', cityIds:['cirta', 'cartena'] },
  carthage: { name:'Carthage', capitalId:'carthago', cityIds:['carthago', 'utica', 'leptis'] },
  cyrenaica: { name:'Cyrenaica', capitalId:'cyrene', cityIds:['cyrene', 'berenice'] },
  epirus: { name:'Epirus', capitalId:'nicopolis', cityIds:['nicopolis', 'dodona'] },
  greece: { name:'Greece', capitalId:'athenae', cityIds:['athenae', 'sparta_t'] },
  macedonia: { name:'Macedonia', capitalId:'pella', cityIds:['pella', 'thessalonika', 'corinthus'] },
  dacia: { name:'Dacia', capitalId:'sarmizegetusa', cityIds:['sarmizegetusa', 'apulum'] },
  thrace: { name:'Thrace', capitalId:'philippopolis', cityIds:['philippopolis', 'byzantium', 'tylis', 'helis'] },
  bithynia: { name:'Bithynia', capitalId:'nicomedia', cityIds:['nicomedia', 'nicaea'] },
  crete: { name:'Crete', capitalId:'knossos', cityIds:['knossos'] },
  asia: { name:'Asia', capitalId:'pergamon', cityIds:['pergamon', 'ephesus', 'sardes'] },
  galatia: { name:'Galatia', capitalId:'ancyra', cityIds:['ancyra', 'iconium'] },
  cappadocia: { name:'Cappadocia', capitalId:'mazaca', cityIds:['mazaca', 'tarsus'] },
  pontus: { name:'Pontus', capitalId:'amisus', cityIds:['amisus', 'sinope', 'trapezus'] },
  bosporus: { name:'Bosporus', capitalId:'panticapaeum', cityIds:['panticapaeum', 'phanagoria', 'neapolis_sc', 'chersonesus'] },
  colchis: { name:'Colchis', capitalId:'phasis', cityIds:['phasis', 'dioscurias'] },
  armenia: { name:'Armenia', capitalId:'artaxata', cityIds:['artaxata', 'tigranocerta'] },
  mesopotamia: { name:'Mesopotamia', capitalId:'babylon', cityIds:['babylon', 'nisibis', 'hatra', 'edessa', 'arbela'] },
  syria: { name:'Syria', capitalId:'antiochia', cityIds:['antiochia', 'damascus', 'palmyra', 'apamea'] },
  judaea: { name:'Judaea', capitalId:'hierosolyma', cityIds:['hierosolyma', 'caesarea_j', 'tyrus', 'petra'] },
  egypt: { name:'Egypt', capitalId:'alexandria', cityIds:['alexandria', 'pelusium', 'memphis', 'thebes_eg'] },
  parthia: { name:'Parthia', capitalId:'nisa', cityIds:['nisa', 'seleucia', 'ecbatana'] },
  // campaign map v3's new provinces (docs/features/Implemented/new-peoples.md)
  hibernia: { name:'Hibernia', capitalId:'emain_macha', cityIds:['emain_macha', 'cruachan', 'dun_ailinne'] },
  cimbrica: { name:'Cimbrica', capitalId:'cimbri', cityIds:['cimbri', 'teutones'] },
  scandia: { name:'Scandia', capitalId:'scandia', cityIds:['scandia', 'gautae', 'chaedini'] },
  suionia: { name:'Suionia', capitalId:'suiones', cityIds:['suiones', 'gutar'] },
  suebia: { name:'Suebia', capitalId:'semnones', cityIds:['semnones', 'rugii', 'lugii'] },
  vistula: { name:'Vistula', capitalId:'gutones', cityIds:['gutones', 'vandili'] },
  bastarnia: { name:'Bastarnia', capitalId:'tyras', cityIds:['bastarnae', 'tyras'] },
  scythia: { name:'Scythia', capitalId:'olbia', cityIds:['olbia', 'gerrhus'] },
  maeotis: { name:'Maeotis', capitalId:'tanais', cityIds:['tanais', 'maeotae'] },
  sarmatia: { name:'Sarmatia', capitalId:'siraces', cityIds:['siraces', 'aorsi'] },
  iberia_c: { name:'Caucasian Iberia', capitalId:'armazi', cityIds:['armazi'] },
  albania: { name:'Caucasian Albania', capitalId:'kabalaka', cityIds:['kabalaka'] },
  cyprus: { name:'Cyprus', capitalId:'salamis', cityIds:['salamis'] },
};

// Reverse lookup: city ID → province ID. Built once at startup.
const CITY_TO_PROVINCE = {};
for (const [pid, group] of Object.entries(PROVINCE_GROUPS)) {
  for (const cid of group.cityIds) CITY_TO_PROVINCE[cid] = pid;
}

