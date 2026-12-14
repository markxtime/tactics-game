// maps.js — the three-mission campaign of the Ember Vale.
// Terrain glyphs are defined in config.js (TERRAIN_GLYPH). Each map is
// 12x9; player units deploy on the left/bottom, the Ashen warband
// holds the far side.

export const MISSIONS = [
  {
    id: 'ford',
    name: 'Mission I — The Ember Ford',
    objective: 'Rout the warband: defeat every enemy.',
    kind: 'rout',
    par: 6,
    intro: [
      'The Ashen warband burned the mill at Ember Ford',
      'and holds the far bank. Cross the bridge, use the',
      'pinewoods for cover, and drive them from the vale.',
    ],
    grid: [
      '..F..~~..F..',
      '.H...~~...H.',
      '...F.~~.F...',
      '..#..~~..#..',
      '.RRRR==RRRR.',
      '...F.~~.F...',
      '.H...~~...S.',
      '..F..~~..F..',
      '....S~~.....',
    ],
    player: [
      ['knight', 'Bram', 2, 4],
      ['lancer', 'Sella', 1, 7],
      ['archer', 'Wren', 2, 1],
      ['mage', 'Odric', 1, 3],
      ['cleric', 'Miren', 2, 6],
    ],
    enemy: [
      ['raider', 'Raider', 7, 4],
      ['raider', 'Raider', 8, 3],
      ['raider', 'Raider', 8, 5],
      ['bowman', 'Bowman', 10, 2],
      ['hexer', 'Hexer', 10, 6],
      ['brute', 'Brute', 9, 4],
    ],
    reinforcements: [],
  },
  {
    id: 'shrine',
    name: 'Mission II — Shrine of the Ninth Bell',
    objective: 'Seize the Bell Shrine (stand on it, choose Seize) — or rout them.',
    kind: 'seize',
    par: 7,
    intro: [
      'Whoever rings the Ninth Bell holds the vale road.',
      'The warband has chained the shrine. Fight through',
      'the ruined cloister and claim the bell for the banner.',
    ],
    grid: [
      '.F...H...F..',
      '...F...F....',
      '.H..##...H.F',
      '....#....F..',
      '.RRR.....*..',
      '....#..F....',
      '.F..##...H..',
      '...F...F....',
      '..H...F...F.',
    ],
    player: [
      ['knight', 'Bram', 2, 4],
      ['lancer', 'Sella', 1, 6],
      ['archer', 'Wren', 2, 2],
      ['mage', 'Odric', 1, 4],
      ['cleric', 'Miren', 2, 6],
    ],
    enemy: [
      ['raider', 'Raider', 7, 4],
      ['raider', 'Raider', 8, 3],
      ['bowman', 'Bowman', 10, 2],
      ['bowman', 'Bowman', 11, 4],
      ['hexer', 'Hexer', 10, 6],
      ['brute', 'Brute', 9, 6],
    ],
    reinforcements: [],
  },
  {
    id: 'captain',
    name: 'Mission III — The Ashen Captain',
    objective: 'Defeat the Ashen Captain on the old fort.',
    kind: 'boss',
    par: 8,
    intro: [
      'The Captain himself has come to finish the vale.',
      'He holds the old fort with his honour guard, and',
      'more raiders ride to his horn. End him, end the war.',
    ],
    grid: [
      '~~..F....F~~',
      '~....##....~',
      '..F..SS..F..',
      '....F..F....',
      '.H...RR...H.',
      '....F..F....',
      '..F..##..F..',
      '.....RR.....',
      '.F...RR...F.',
    ],
    player: [
      ['knight', 'Bram', 5, 7],
      ['lancer', 'Sella', 3, 8],
      ['archer', 'Wren', 4, 7],
      ['mage', 'Odric', 7, 7],
      ['cleric', 'Miren', 6, 8],
    ],
    enemy: [
      ['captain', 'Ashen Captain', 6, 2],
      ['raider', 'Raider', 5, 2],
      ['raider', 'Raider', 4, 3],
      ['raider', 'Raider', 7, 3],
      ['hexer', 'Hexer', 3, 1],
      ['bowman', 'Bowman', 9, 1],
      ['hexer', 'Hexer', 2, 1],
    ],
    reinforcements: [
      { turn: 4, units: [['raider', 'Raider', 0, 8], ['raider', 'Raider', 11, 8]] },
    ],
  },
];

export function missionByIndex(index) {
  return MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, index))];
}
