// config.js — board geometry, terrain rules and the unit class table.
// Everything balance-related lives here so maps.js and units.js stay
// purely structural.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const COLS = 12;
export const ROWS = 9;
export const TILE = 70;
export const BOARD_X = 8;
export const BOARD_Y = 64;
export const PANEL_X = 856;
export const PANEL_W = 416;

export const TEAM = { PLAYER: 'player', ENEMY: 'enemy' };

// Terrain: moveCost Infinity = impassable. cover = evade bonus for a
// defender standing there, defBonus = flat damage reduction,
// hitBonus = accuracy for an attacker standing there, heal = HP
// restored at the start of the owner's phase.
export const TERRAIN = {
  plain:  { name: 'Meadow',  moveCost: 1, cover: 0,  defBonus: 0, hitBonus: 0,  heal: 0, blocksSight: false },
  road:   { name: 'Old Road', moveCost: 1, cover: 0, defBonus: 0, hitBonus: 0,  heal: 0, blocksSight: false },
  forest: { name: 'Pinewood', moveCost: 2, cover: 20, defBonus: 1, hitBonus: 0, heal: 0, blocksSight: false },
  hill:   { name: 'High Hill', moveCost: 2, cover: 10, defBonus: 1, hitBonus: 15, heal: 0, blocksSight: false },
  water:  { name: 'River',   moveCost: Infinity, cover: 0, defBonus: 0, hitBonus: 0, heal: 0, blocksSight: false },
  bridge: { name: 'Bridge',  moveCost: 1, cover: 0,  defBonus: 0, hitBonus: 0,  heal: 0, blocksSight: false },
  ruin:   { name: 'Ruined Wall', moveCost: Infinity, cover: 0, defBonus: 0, hitBonus: 0, heal: 0, blocksSight: true },
  fort:   { name: 'Old Fort', moveCost: 1, cover: 15, defBonus: 2, hitBonus: 5, heal: 3, blocksSight: false },
  shrine: { name: 'Bell Shrine', moveCost: 1, cover: 10, defBonus: 1, hitBonus: 5, heal: 2, blocksSight: false },
};

export const TERRAIN_GLYPH = {
  '.': 'plain', R: 'road', F: 'forest', H: 'hill', '~': 'water',
  '=': 'bridge', '#': 'ruin', S: 'fort', '*': 'shrine',
};

// Unit classes. range is [min, max] in Manhattan tiles. ability names
// the special action each class carries; cooldown is in own turns.
export const CLASSES = {
  knight: {
    title: 'Knight', hp: 30, atk: 11, def: 6, skill: 8, evade: 4,
    move: 4, range: [1, 1], weapon: 'Oathblade', ability: 'shieldwall',
    blurb: 'Armoured anchor. Shield Wall: +4 DEF until next turn.',
  },
  lancer: {
    title: 'Lancer', hp: 24, atk: 10, def: 4, skill: 10, evade: 10,
    move: 7, range: [1, 1], weapon: 'Ash Lance', ability: 'charge',
    blurb: 'Fast rider. Charge: +4 damage after moving 3+ tiles.',
  },
  archer: {
    title: 'Archer', hp: 20, atk: 9, def: 3, skill: 14, evade: 12,
    move: 5, range: [2, 3], weapon: 'Yew Longbow', ability: 'pierce',
    blurb: 'Long reach. Piercing Shot ignores cover and armour.',
  },
  mage: {
    title: 'Ember Mage', hp: 18, atk: 12, def: 2, skill: 12, evade: 8,
    move: 4, range: [1, 2], weapon: 'Cinder Staff', ability: 'fireball',
    blurb: 'Glass cannon. Fireball splashes a 3x3 area.',
  },
  cleric: {
    title: 'Bell Cleric', hp: 20, atk: 6, def: 3, skill: 10, evade: 8,
    move: 5, range: [1, 2], weapon: 'Chime Mace', ability: 'mend',
    blurb: 'Healer. Mend restores 12 HP to an ally in range.',
  },
  raider: {
    title: 'Raider', hp: 22, atk: 10, def: 3, skill: 8, evade: 8,
    move: 5, range: [1, 1], weapon: 'Notched Axe', ability: null,
    blurb: 'Ashen warband footman.',
  },
  bowman: {
    title: 'Bowman', hp: 17, atk: 8, def: 2, skill: 12, evade: 10,
    move: 5, range: [2, 3], weapon: 'Short Bow', ability: null,
    blurb: 'Ashen warband archer.',
  },
  hexer: {
    title: 'Hexer', hp: 16, atk: 11, def: 1, skill: 11, evade: 8,
    move: 4, range: [1, 2], weapon: 'Hex Brand', ability: null,
    blurb: 'Ashen warband curse-slinger.',
  },
  brute: {
    title: 'Brute', hp: 32, atk: 12, def: 5, skill: 5, evade: 2,
    move: 4, range: [1, 1], weapon: 'Maul', ability: null,
    blurb: 'Huge, slow, terrifying.',
  },
  captain: {
    title: 'Ashen Captain', hp: 36, atk: 13, def: 5, skill: 12, evade: 8,
    move: 5, range: [1, 1], weapon: 'Widowmaker', ability: null,
    blurb: 'Leader of the warband. End him.',
  },
};

export const ABILITIES = {
  shieldwall: { name: 'Shield Wall', cooldown: 2, target: 'self' },
  charge:     { name: 'Charge', cooldown: 0, target: 'enemy' },
  pierce:     { name: 'Piercing Shot', cooldown: 3, target: 'enemy' },
  fireball:   { name: 'Fireball', cooldown: 3, target: 'tile' },
  mend:       { name: 'Mend', cooldown: 0, target: 'ally' },
};

export const PALETTE = {
  ink: '#f3e6cf', dim: '#b8a586', faint: '#7d6c52',
  panel: '#241a12', panelEdge: '#4a3823', parchment: '#e8d9b8',
  player: '#3f7fbf', playerDark: '#274f78', playerTrim: '#bcd8f5',
  enemy: '#b0402e', enemyDark: '#6e2418', enemyTrim: '#f0b9a4',
  gold: '#e0a83c', moveTile: 'rgba(84,150,230,0.30)',
  attackTile: 'rgba(224,74,52,0.22)', healTile: 'rgba(96,205,130,0.34)',
};
