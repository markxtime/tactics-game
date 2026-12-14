// shots.js — deterministic staging for the entry screenshots.
// ?shot=play|title|ability|victory arranges a real mid-battle scene
// through the same state the game itself uses; nothing is faked, the
// units are simply placed where a few turns of play would put them.

import { TEAM } from './config.js';

function place(state, name, x, y, hp = null) {
  const unit = state.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  unit.px = x;
  unit.py = y;
  if (hp !== null) unit.hp = hp;
  return unit;
}

function placeEnemy(state, classId, occurrence, x, y, hp = null) {
  const matches = state.units.filter(
    (u) => u.team === TEAM.ENEMY && u.classId === classId,
  );
  const unit = matches[occurrence];
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  unit.px = x;
  unit.py = y;
  if (hp !== null) unit.hp = hp;
  return unit;
}

export function stageShot(state, shot, api) {
  if (shot === 'title') {
    api.loadMission(0, 'title');
    return;
  }
  if (shot === 'play') {
    api.loadMission(0, 'battle');
    state.turn = 3;
    place(state, 'Bram', 5, 4, 23);
    place(state, 'Sella', 3, 6, 24);
    const wren = place(state, 'Wren', 4, 3, 20);
    place(state, 'Odric', 3, 4, 18);
    place(state, 'Miren', 4, 5, 17);
    placeEnemy(state, 'raider', 0, 7, 4, 22);
    placeEnemy(state, 'raider', 1, 7, 3, 14);
    placeEnemy(state, 'raider', 2, 8, 5, 22);
    placeEnemy(state, 'bowman', 0, 10, 2, 17);
    placeEnemy(state, 'hexer', 0, 10, 6, 16);
    placeEnemy(state, 'brute', 0, 8, 4, 31);
    state.log = [
      'Bram holds the bridgehead (23 HP).',
      'Odric\'s fire scorches the Raider for 9.',
      '— Turn 3: your move. —',
    ];
    api.selectUnit(wren);
    state.hover = { x: 7, y: 3 };
    state.cursor = { x: 7, y: 3 };
    state.prompt = 'Wren: the Raider is in longbow range — forecast below. '
      + 'Blue tiles move, red tiles are her reach.';
    return;
  }
  if (shot === 'ability') {
    api.loadMission(2, 'battle');
    state.turn = 4;
    const bram = place(state, 'Bram', 6, 5, 19);
    bram.guarding = true;
    bram.acted = true;
    const sella = place(state, 'Sella', 3, 5, 15);
    sella.acted = true;
    place(state, 'Wren', 4, 6, 20);
    const odric = place(state, 'Odric', 5, 4, 13);
    place(state, 'Miren', 7, 6, 20);
    placeEnemy(state, 'captain', 0, 6, 2, 31);
    placeEnemy(state, 'raider', 0, 5, 2, 19);
    placeEnemy(state, 'raider', 1, 4, 3, 12);
    placeEnemy(state, 'raider', 2, 7, 3, 22);
    placeEnemy(state, 'hexer', 0, 3, 1, 16);
    placeEnemy(state, 'bowman', 0, 9, 1, 17);
    placeEnemy(state, 'hexer', 1, 1, 4, 9);
    state.log = [
      'Bram raises a Shield Wall on the road.',
      'Sella\'s charge spears the Raider for 10.',
      '— Turn 4: your move. —',
    ];
    api.selectUnit(odric);
    api.enterMenu(odric);
    api.startTargeting('ability');
    state.hover = { x: 6, y: 2 };
    state.cursor = { x: 6, y: 2 };
    return;
  }
  if (shot === 'victory') {
    api.loadMission(0, 'battle');
    state.turn = 5;
    place(state, 'Bram', 8, 4, 21);
    place(state, 'Sella', 9, 6, 18);
    place(state, 'Wren', 7, 3, 20);
    place(state, 'Odric', 7, 5, 12);
    place(state, 'Miren', 8, 6, 20);
    for (const enemy of state.units.filter((u) => u.team === TEAM.ENEMY)) {
      enemy.alive = false;
      enemy.hp = 0;
    }
    state.missionKills = 6;
    state.missionFallen = 0;
    api.winMission('The ford is held and the mill still stands. The vale breathes again.');
  }
}
