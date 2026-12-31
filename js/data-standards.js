// ============================================================================
// data-standards.js — each general's own mark on his standard (docs/features/general-emblems.md): a gilt device on
// the cloth and two dyed ribbons from the bar. The devices' pixel art (G the gilt, H its light, D its dark; 9 px at
// most each way), which eight each people may carry (from what it put on its standards, shields and coins), and the
// dyes. Pure data: js/standards.js draws and gives them.
// ============================================================================

const GENERAL_STANDARD_DEVICES = {
  thunderbolt: ['....H....', 'G...G...G', '.G..G..G.', '..GGHGG..', 'HGHHHHHGH', '..GGHGG..', '.G..G..G.', 'G...G...G', '....H....'],
  bull: ['G.......G', 'GG.....GG', '.GGGGGGG.', '..GHGHG..', '..GDGDG..', '..GGGGG..', '...GGG...', '...GHG...', '....G....'],
  boar: ['..G.G.G..', '.GGGGGGG.', 'GGGGGGGGG', 'GHGGGGGDG', 'GGGGGGGGH', '.GGGGGGG.', '.G.G..G.G', '.G.G..G.G'],
  wolf: ['..G.G....', '..GGG....', '.GGHGG...', 'GGGDGGGG.', '.GGGGGGGG', '..GGGG.G.', '..G..G...', '..G..G...'],
  horse: ['......GG.', '.....GGGH', '.....GG..', 'G.GGGGG..', 'GGGHGGG..', '.GGGGGG..', '.G.G.G.G.', 'G..G..G..'],
  wreath: ['..GG.GG..', '.GH...HG.', 'GG.....GG', 'G.......G', 'GH.....HG', '.G.....G.', '..GG.GG..', '...D.D...', '..D...D..'],
  star: ['....H....', '.G..G..G.', '..G.G.G..', '...GGG...', 'HGGGHGGGH', '...GGG...', '..G.G.G..', '.G..G..G.', '....H....'],
  dolphin: ['....GG...', '...GGGG..', '..GGHGGG.', '.GG...GG.', 'GG.....GG', 'G......GH', '.......G.', '......G.G'],
  palm: ['G..G..G', '.G.G.G.', 'GGGHGGG', 'G..G..G', '...G...', '...G...', '...D...', '..GGG..'],
  crescent: ['...GGG...', '..GGHGG..', '...GGG...', '.........', 'G.......G', 'GG.....GG', '.GGG.GGG.', '..GGGGG..'],
  elephant: ['...GGGG..', '.GGGGGGG.', 'GGGGGHGDG', 'GGGGGGGG.G', '.GGGGGG..G', '.GG..GG...', '.GG..GG...'],
  caduceus: ['.GG.GG.', '..GHG..', '...G...', '..GGG..', '.G.H.G.', '..GGG..', '.G.H.G.', '..GGG..', '...G...'],
  wheel: ['..GGGGG..', '.GG.G.GG.', 'GG..G..GG', 'G.G.G.G.G', 'GGGGHGGGG', 'G.G.G.G.G', 'GG..G..GG', '.GG.G.GG.', '..GGGGG..'],
  torc: ['..GGGGG..', '.G.....G.', 'G.......G', 'G.......G', 'G.......G', '.G.....G.', '..H...H..', '.HHH.HHH.'],
  stag: ['G.G...G.G', '.GG...GG.', '..G...G..', '...GGG...', '..GGGGG..', '...GDG...', '...GGG...', '....G....'],
  eagle: ['....G....', '...GHG...', 'G..GGG..G', 'GG.GGG.GG', '.GGGGGGG.', '..GGGGG..', '...G.G...', '..G...G..'],
  bow: ['.GG......', 'G..G.....', 'G...G...G', 'GGGGGGGHH', 'G...G...G', 'G..G.....', '.GG......'],
  tamga: ['G...G...G', 'G...G...G', '.GG.G.GG.', '...GGG...', '....G....', '....G....', '...GHG...'],
  ankh: ['..GGG..', '.G...G.', '.G...G.', '..GHG..', 'GGGHGGG', '...G...', '...G...', '...G...', '...D...'],
  lotus: ['....H....', '...GGG...', '.G.GHG.G.', 'GGG.G.GGG', '.GGGGGGG.', '..GGGGG..', '....G....', '...GGG...', '..D...D..'],
  uraeus: ['..GGG....', '.GHGGG...', '.GGGGG...', '..GGG....', '...GG....', '....GG...', '..GG.GG..', '.GGGGGGG.', 'GGGDGGGGG'],
  ram: ['GGG...GGG', 'G.GG.GG.G', 'GG.GGG.GG', '...GHG...', '...GGG...', '...GDG...', '....G....'],
  crocodile: ['.GG......', 'GHGGGGGG.', 'GGGGGGGGG', '.D.D..D.D'],
  cornucopia: ['.GHG.....', 'GG.GG....', 'G...GG...', '.G...GG..', '..GG..GG.', '...GGGGGG', '.....GGHG', '.......GG'],
  club: ['.....GGG', '....GHGG', '...GGGG.', '..GGG...', '.GGG....', 'GGG.....', 'GD......'],
  lion: ['GG.......', 'GHG...GG.', 'GGGGGGGG.', 'GGGGGGGGG', '.GGGGGGG.', '.G.G..G.G', '.G.G..G.G'],
  helmet: ['GGGGGGG..', '....GHGG.', '...GGGGGG', '..GGHGGGG', '..GG..GG.', '..GG...G.', '...G.....'],
  pegasus: ['G.G......', '.GGG.....', '..GGG.GG.', 'GGGHGGGGG', '.GGGGGG..', '.G.G..G..', 'G..G..G..'],
  harpa: ['.GGG.', 'G...G', '....G', '...G.', '..G..', '.G...', 'GD...', 'G....'],
};

// each people's eight; a faction without a set of its own takes its culture's
const GENERAL_STANDARD_SETS = {
  factions: {
    rome: ['thunderbolt', 'bull', 'boar', 'wolf', 'horse', 'wreath', 'star', 'dolphin'],
    carthage: ['horse', 'palm', 'crescent', 'elephant', 'caduceus', 'star', 'dolphin', 'wreath'],
    gaul: ['wheel', 'torc', 'stag', 'horse', 'boar', 'wolf', 'bull', 'star'],
    parthia: ['eagle', 'bow', 'tamga', 'horse', 'crescent', 'star', 'stag', 'wreath'],
    egypt: ['eagle', 'lotus', 'uraeus', 'ankh', 'ram', 'crocodile', 'cornucopia', 'star'],
    macedon: ['club', 'lion', 'thunderbolt', 'horse', 'helmet', 'eagle', 'boar', 'wreath'],
    pontic: ['pegasus', 'crescent', 'stag', 'harpa', 'cornucopia', 'horse', 'bow', 'eagle'],
  },
  cultures: {
    italic: 'rome', punic: 'carthage', numidian: 'carthage', celtic: 'gaul', germanic: 'gaul', iberian: 'gaul', dacian: 'gaul',
    greek: 'macedon', illyrian: 'macedon', eastern: 'parthia', steppe: 'parthia', caucasian: 'parthia', arab: 'egypt', egyptian: 'egypt',
  },
};

// the device's name, for its tile's title
const GENERAL_STANDARD_DEVICE_NAMES = { thunderbolt: 'Thunderbolt', bull: 'Bull', boar: 'Boar', wolf: 'Wolf', horse: 'Horse', wreath: 'Wreath', star: 'Star', dolphin: 'Dolphin',
  palm: 'Palm', crescent: 'Crescent and disc', elephant: 'Elephant', caduceus: 'Caduceus', wheel: 'Wheel', torc: 'Torc', stag: 'Stag', eagle: 'Eagle', bow: 'Bow', tamga: 'Tamga', ankh: 'Ankh', lotus: 'Lotus', uraeus: 'Uraeus', ram: 'Ram of Ammon', crocodile: 'Crocodile', cornucopia: 'Cornucopia',
  club: 'Club of Heracles', lion: 'Lion', helmet: 'Helmet', pegasus: 'Pegasus', harpa: 'Harpa' };

// the ribbons' dyes (a people never gets one too near its own cloth: js/standards.js)
const GENERAL_STANDARD_DYES = [
  { id: 'madder', name: 'Madder red', c: '#b0302a' }, { id: 'saffron', name: 'Saffron', c: '#dca23a' }, { id: 'woad', name: 'Woad blue', c: '#3a5ea8' },
  { id: 'purple', name: 'Tyrian purple', c: '#6e2058' }, { id: 'linen', name: 'Linen white', c: '#efe8d4' }, { id: 'black', name: 'Black', c: '#2a2420' },
  { id: 'verdigris', name: 'Verdigris', c: '#3f8a6c' },
];

window.GENERAL_STANDARD_DEVICES = GENERAL_STANDARD_DEVICES;
window.GENERAL_STANDARD_DEVICE_NAMES = GENERAL_STANDARD_DEVICE_NAMES;
window.GENERAL_STANDARD_SETS = GENERAL_STANDARD_SETS;
window.GENERAL_STANDARD_DYES = GENERAL_STANDARD_DYES;
