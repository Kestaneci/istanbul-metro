// M4 durak görünümleri – Metro İstanbul'un resmi yolculuk videosundaki karelere bakılarak.
// accent: platform duvarının orta bölümündeki vurgu kaplaması; trackWall: hat tarafı duvarı.
export const M4_STYLE = {
  'Kadıköy': {
    v2: { tile: '#f3f3f0', joint: '#c8c9c5', tileW: 1.2, tileH: 0.6, floor: '#a8a7a3', ceil: 'panels', ceilCol: '#f0f0ec', trackCeil: 'baffles', bench: 'wood', portal: 'steel', edge: 'red' },

    wall: '#e9e3d3', joint: '#c4bcab', band: '#6b5a45', floor: '#cfc8ba', ceil: '#ddd6c6',
    accent: { type: 'mosaic', colors: ['#2a6f8f', '#3f8f86', '#9cc3b9', '#1d4e6e', '#d9e4dc'], len: 26 },
    pillars: { type: 'mosaic', colors: ['#2a6f8f', '#3f8f86', '#9cc3b9', '#1d4e6e'] },
    trackWall: 'concrete', ads: 2, transfer: ['T3 Kadıköy–Moda', 'Şehir Hatları'], terminus: true,
    en: 'Kadıköy', exits: 2,
  },
  'Ayrılık Çeşmesi': {
    v2: { tile: '#d8dcdc', joint: '#aeb3b4', tileW: 1.0, tileH: 1.5, floor: '#b8b7b2', ceil: 'slats', ceilCol: '#d9c29b', trackCeil: 'raw', bench: 'steel', portal: 'black', edge: 'blue' },

    wall: '#ebe6d8', joint: '#c9c2b2', band: '#7a6a52', floor: '#cdc6b8', ceil: '#dcd5c4',
    accent: { type: 'wood', base: '#b0753f', len: 30 }, pillars: { type: 'checker', colors: ['#c9b79a', '#a98e6c', '#e2d8c4'] },
    trackWall: 'concrete', ads: 3, transfer: ['Marmaray (Halkalı–Gebze)'], exits: 2,
  },
  'Acıbadem': {
    v2: { tile: '#eeeae0', joint: '#c9c3b5', tileW: 1.2, tileH: 0.6, floor: '#c8a982', ceil: 'grid', ceilCol: '#e3ddd0', trackCeil: 'raw', bench: 'wood', portal: 'black', edge: 'red', band: '#6f8566' },

    wall: '#eeeae0', joint: '#cdc8bb', band: '#5d6b4f', floor: '#c8a982', ceil: '#d8d1bf',
    accent: { type: 'band', color: '#6f8566', len: 40 }, pillars: { type: 'mosaic', colors: ['#5f7a5a', '#8ea386', '#c3cfb9', '#3e5640'] },
    trackWall: 'concrete', ads: 1, transfer: [], exits: 2, floorWood: true,
  },
  'Ünalan': {
    v2: { tile: '#ece6d6', joint: '#c4bba8', tileW: 0.6, tileH: 0.6, floor: '#bdb5a6', ceil: 'panels', ceilCol: '#e6dfd0', trackCeil: 'baffles', bench: 'steel', portal: 'black', edge: 'red', band: '#c06a2b' },

    wall: '#ece6d6', joint: '#c8c0ae', band: '#6e4b2e', floor: '#d2cabb', ceil: '#ddd5c4',
    accent: { type: 'checker', colors: ['#c06a2b', '#8a4a24', '#e4d5bd', '#d8873f'], len: 30 }, pillars: { type: 'checker', colors: ['#c06a2b', '#8a4a24', '#e4d5bd'] },
    trackWall: 'concrete', ads: 3, transfer: ['Metrobüs'], exits: 2, orangeGuide: true,
  },
  'Göztepe': {
    v2: { tile: '#e8ebee', joint: '#b9bfc5', tileW: 1.2, tileH: 0.6, floor: '#b2b3b5', ceil: 'slats', ceilCol: '#8fa9c9', trackCeil: 'baffles', bench: 'steel', portal: 'steel', edge: 'blue', band: '#2d4a86' },

    wall: '#ebe5d5', joint: '#c6bfae', band: '#2d4a7a', floor: '#cfc7b6', ceil: '#dbd4c3',
    accent: { type: 'mosaic', colors: ['#2e4f86', '#5f8fb8', '#8fae9a', '#e1e6e0'], len: 24 }, pillars: { type: 'solid', color: '#2d4a86' },
    trackWall: 'ads', ads: 4, transfer: [], exits: 2, orangeGuide: true,
  },
};
const DEFAULT = {
  wall: '#e9e4d6', joint: '#c5beae', band: '#655845', floor: '#cdc6b7', ceil: '#dbd4c3',
  accent: { type: 'mosaic', colors: ['#7c8b99', '#a9b4bd', '#d7dcde', '#4f5f6e'], len: 24 }, pillars: { type: 'solid', color: '#7b8794' },
  trackWall: 'concrete', ads: 2, transfer: [], exits: 2,
  v2: { tile: '#ebe8e0', joint: '#c3beb2', tileW: 1.2, tileH: 0.6, floor: '#b4b2ad', ceil: 'grid', ceilCol: '#e4e0d6', trackCeil: 'raw', bench: 'steel', portal: 'black', edge: 'red' },
};
export function styleFor(name) { return { ...DEFAULT, ...(M4_STYLE[name] || {}) }; }

// Gerçek anonslardaki aktarma metinleri
export const TRANSFER_TEXT = {
  'Kadıköy': 'Kadıköy bu yöndeki son istasyonumuzdur. Bu istasyonumuzdan T3 Kadıköy–Moda tramvay hattı ve Şehir Hatları Kadıköy iskelelerine aktarma yapabilirsiniz.',
  'Ayrılık Çeşmesi': 'Marmaray Halkalı–Gebze hattına aktarma yapabilirsiniz.',
  'Ünalan': 'Metrobüs hattına geçmek için bu istasyonda aktarma yapabilirsiniz.',
  'Kozyatağı': 'M8 Bostancı–Parseller hattına aktarma yapabilirsiniz.',
};
