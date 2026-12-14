// main.js — game state and turn flow for Ashen Banner.
// Screens: title -> intro -> battle -> victory/defeat -> next mission.
// A battle turn: each hero moves once and acts once (attack, ability,
// seize or wait), then the Ashen force answers under ai.js. Combat is
// always previewed by units.js forecasts before it is committed.

import { COLS, ROWS, TEAM, ABILITIES } from './config.js';
import { makeRng, seedFromQuery } from './random.js';
import { MISSIONS, missionByIndex } from './maps.js';
import {
  parseGrid, reachableTiles, attackTilesFrom, threatTiles,
  canAttackFrom, unitAt, terrainAt, manhattan, key,
} from './board.js';
import {
  makeUnit, resetUnitIds, combatForecast, rollStrike,
  applyDamage, healUnit,
} from './units.js';
import { chooseEnemyAction } from './ai.js';
import { drawBoard, tileCenter } from './render.js';
import { drawHud, drawScreen, layoutButtons } from './hud.js';
import { attachInput } from './input.js';
import { initAudio, toggleMute, sfx } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const rng = makeRng(seedFromQuery(7));

const state = {
  screen: 'title',
  missionIndex: 0,
  mission: MISSIONS[0],
  board: parseGrid(MISSIONS[0].grid),
  units: [],
  turn: 1,
  phase: 'player',
  mode: 'idle', // idle | selected | menu | target
  selected: null,
  inspect: null,
  moveTiles: null,
  attackTiles: null,
  healTiles: null,
  aoeTiles: null,
  dangerTiles: [],
  dangerOn: false,
  pathPreview: null,
  cursor: { x: 2, y: 4 },
  hover: null,
  mouse: null,
  forecast: null,
  menu: { canAttack: false, abilityLabel: null, canAbility: false, canSeize: false, canUndo: false, targetKind: null },
  prompt: '',
  log: [],
  buttons: [],
  banner: null,
  floaters: [],
  particles: [],
  projectiles: [],
  shake: 0,
  time: 0,
  busy: false,
  helpOpen: false,
  pauseOpen: false,
  result: null,
  campaignScore: 0,
  campaignTurns: 0,
  campaignFallen: 0,
  missionKills: 0,
  missionFallen: 0,
  undoSpot: null,
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const players = () => state.units.filter((u) => u.team === TEAM.PLAYER);
const enemies = () => state.units.filter((u) => u.team === TEAM.ENEMY);
const alivePlayers = () => players().filter((u) => u.alive);
const aliveEnemies = () => enemies().filter((u) => u.alive);

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
}

function loadMission(index, screen = 'intro') {
  state.missionIndex = index;
  state.mission = missionByIndex(index);
  state.board = parseGrid(state.mission.grid);
  resetUnitIds();
  state.units = [
    ...state.mission.player.map(([c, n, x, y]) => makeUnit(c, n, TEAM.PLAYER, x, y)),
    ...state.mission.enemy.map(([c, n, x, y]) => makeUnit(c, n, TEAM.ENEMY, x, y)),
  ];
  state.turn = 1;
  state.phase = 'player';
  state.mode = 'idle';
  state.selected = null;
  state.inspect = null;
  state.moveTiles = null;
  state.attackTiles = null;
  state.healTiles = null;
  state.aoeTiles = null;
  state.forecast = null;
  state.banner = null;
  state.floaters = [];
  state.particles = [];
  state.projectiles = [];
  state.busy = false;
  state.result = null;
  state.missionKills = 0;
  state.missionFallen = 0;
  state.log = [];
  state.screen = screen;
  state.prompt = 'Select a hero of the banner.';
  log(`${state.mission.name} — ${state.mission.objective}`);
  refreshDanger();
  refreshMenu();
}

function refreshDanger() {
  const seen = new Set();
  state.dangerTiles = [];
  for (const enemy of aliveEnemies()) {
    for (const t of threatTiles(state.board, state.units, enemy)) {
      const k = key(t.x, t.y);
      if (!seen.has(k)) {
        seen.add(k);
        state.dangerTiles.push(t);
      }
    }
  }
}

function showBanner(title, sub, color) {
  state.banner = { title, sub, color, t: 0, dur: 1.7 };
}

// ---- Selection, overlays, menu, forecast -------------------------------

function selectUnit(unit) {
  state.selected = unit;
  state.inspect = null;
  state.mode = 'selected';
  state.undoSpot = { x: unit.x, y: unit.y };
  unit.movedTiles = 0;
  state.moveTiles = reachableTiles(state.board, state.units, unit);
  state.attackTiles = attackTilesFrom(unit, unit.x, unit.y);
  state.healTiles = null;
  state.aoeTiles = null;
  state.prompt = `${unit.name}: click a blue tile to move, a red enemy to strike, or click ${unit.name} to act in place.`;
  sfx.select();
  refreshMenu();
}

function clearSelection() {
  state.selected = null;
  state.inspect = null;
  state.mode = 'idle';
  state.moveTiles = null;
  state.attackTiles = null;
  state.healTiles = null;
  state.aoeTiles = null;
  state.pathPreview = null;
  state.forecast = null;
  state.prompt = alivePlayers().some((u) => !u.acted)
    ? 'Select a hero of the banner.'
    : 'Every hero has acted. End the turn.';
  refreshMenu();
}

function enterMenu(unit) {
  state.mode = 'menu';
  state.moveTiles = null;
  state.pathPreview = null;
  state.attackTiles = attackTilesFrom(unit, unit.x, unit.y);
  state.healTiles = null;
  state.aoeTiles = null;
  refreshMenu();
  const bits = [];
  if (state.menu.canAttack) bits.push('Attack');
  if (state.menu.abilityLabel && state.menu.canAbility) bits.push(state.menu.abilityLabel);
  if (state.menu.canSeize) bits.push('Seize the shrine');
  state.prompt = bits.length
    ? `${unit.name} can ${bits.join(', ')} — or Wait. Hover a foe for the forecast.`
    : `${unit.name} has no target in reach. Wait, or undo the move.`;
}

function targetsInRange(unit) {
  return aliveEnemies().filter((e) => canAttackFrom(state.board, unit, unit.x, unit.y, e));
}

function refreshMenu() {
  const unit = state.selected;
  const menu = {
    canAttack: false, abilityLabel: null, canAbility: false,
    canSeize: false, canUndo: false, targetKind: state.menu.targetKind,
  };
  if (unit && unit.alive) {
    menu.canAttack = targetsInRange(unit).length > 0;
    menu.canUndo = state.undoSpot
      && (state.undoSpot.x !== unit.x || state.undoSpot.y !== unit.y);
    menu.canSeize = state.mission.kind === 'seize'
      && state.board[unit.y][unit.x] === 'shrine';
    if (unit.ability) {
      menu.abilityLabel = ABILITIES[unit.ability].name;
      if (unit.cooldown <= 0) {
        if (unit.ability === 'shieldwall' || unit.ability === 'fireball') menu.canAbility = true;
        else if (unit.ability === 'pierce') menu.canAbility = menu.canAttack;
        else if (unit.ability === 'charge') menu.canAbility = menu.canAttack && unit.movedTiles >= 3;
        else if (unit.ability === 'mend') {
          menu.canAbility = alivePlayers().some((a) => a.hp < a.maxHp
            && manhattan(unit.x, unit.y, a.x, a.y) <= 2);
        }
      }
    }
  }
  state.menu = menu;
}

function forecastOpts(unit) {
  if (state.mode === 'target' && state.menu.targetKind === 'ability') {
    if (unit.ability === 'pierce') return { pierce: true };
    if (unit.ability === 'charge') return { chargeBonus: 4 };
  }
  if (unit.ability === 'charge' && unit.movedTiles >= 3
      && state.mode === 'menu') return { chargeBonus: 0 };
  return {};
}

function refreshForecast() {
  state.forecast = null;
  const unit = state.selected;
  if (!unit || !state.hover || state.phase !== 'player') return;
  const target = unitAt(state.units, state.hover.x, state.hover.y);
  if (!target || target.team !== TEAM.ENEMY) return;
  const aiming = state.mode === 'menu' || state.mode === 'target'
    || state.mode === 'selected';
  if (!aiming) return;
  if (!canAttackFrom(state.board, unit, unit.x, unit.y, target)) return;
  state.forecast = {
    attacker: unit,
    defender: target,
    result: combatForecast(state.board, unit, target, forecastOpts(unit)),
  };
}

function refreshHoverOverlays() {
  state.pathPreview = null;
  state.aoeTiles = null;
  if (!state.hover) return;
  if (state.mode === 'selected' && state.selected && state.moveTiles) {
    const spot = state.moveTiles.get(key(state.hover.x, state.hover.y));
    if (spot) {
      state.pathPreview = spot.path;
      state.attackTiles = attackTilesFrom(state.selected, spot.x, spot.y);
    } else {
      state.attackTiles = attackTilesFrom(state.selected, state.selected.x, state.selected.y);
    }
  }
  if (state.mode === 'target' && state.selected?.ability === 'fireball'
      && state.menu.targetKind === 'ability') {
    const tiles = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = state.hover.x + dx;
        const y = state.hover.y + dy;
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS) tiles.push({ x, y });
      }
    }
    state.aoeTiles = tiles;
  }
}

// ---- Animation helpers --------------------------------------------------

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  state.busy = true;
  unit.movedTiles = path.length - 1;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    unit.facing = to.x > from.x ? 1 : to.x < from.x ? -1 : unit.facing;
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.px = from.x + (to.x - from.x) * (s / steps);
      unit.py = from.y + (to.y - from.y) * (s / steps)
        - Math.sin((s / steps) * Math.PI) * 0.08;
      await wait(16);
    }
    unit.x = to.x;
    unit.y = to.y;
    unit.px = to.x;
    unit.py = to.y;
    sfx.step();
  }
  state.busy = false;
}

async function animateProjectile(kind, from, to) {
  const p = {
    kind, sx: from.x, sy: from.y, tx: to.x, ty: to.y,
    x: from.x, y: from.y, t: 0,
  };
  state.projectiles.push(p);
  const frames = kind === 'arrow' ? 16 : 22;
  for (let i = 1; i <= frames; i++) {
    p.t = i / frames;
    p.x = p.sx + (p.tx - p.sx) * p.t;
    p.y = p.sy + (p.ty - p.sy) * p.t;
    if (kind === 'fire' && i % 2 === 0) spawnParticles(p.x, p.y, '#ff9a3c', 2, 1.6);
    await wait(16);
  }
  state.projectiles = state.projectiles.filter((q) => q !== p);
}

async function animateLunge(unit, target) {
  const dx = Math.sign(target.x - unit.x) * 0.34;
  const dy = Math.sign(target.y - unit.y) * 0.34;
  for (let i = 1; i <= 5; i++) {
    unit.px = unit.x + dx * (i / 5);
    unit.py = unit.y + dy * (i / 5);
    await wait(14);
  }
  for (let i = 4; i >= 0; i--) {
    unit.px = unit.x + dx * (i / 5);
    unit.py = unit.y + dy * (i / 5);
    await wait(14);
  }
  unit.px = unit.x;
  unit.py = unit.y;
}

function spawnParticles(tileX, tileY, color, count, speed = 2.4) {
  const c = tileCenter(tileX, tileY);
  for (let i = 0; i < count; i++) {
    const ang = rng.range(0, Math.PI * 2);
    const v = rng.range(0.4, 1) * speed * 42;
    state.particles.push({
      x: c.x, y: c.y - 12,
      vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 46,
      size: rng.range(2, 5), color,
      life: rng.range(0.35, 0.8), maxLife: 0.8,
    });
  }
}

function floater(tileX, tileY, text, color, big = false) {
  const c = tileCenter(tileX, tileY);
  state.floaters.push({ x: c.x, y: c.y - 34, text, color, big, t: 1.15 });
}

// ---- Combat -------------------------------------------------------------

function weaponSound(unit) {
  if (unit.classId === 'archer' || unit.classId === 'bowman') sfx.bow();
  else if (unit.classId === 'mage') sfx.fire();
  else if (unit.classId === 'hexer') sfx.hex();
  else sfx.sword();
}

async function strike(attacker, defender, opts = {}) {
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  weaponSound(attacker);
  if (dist > 1) {
    const kind = attacker.classId === 'mage' ? 'fire'
      : attacker.classId === 'hexer' ? 'hex' : 'arrow';
    await animateProjectile(kind, attacker, defender);
  } else {
    await animateLunge(attacker, defender);
  }
  const forecast = combatForecast(state.board, attacker, defender, opts).strike;
  const roll = rollStrike(rng, forecast);
  if (!roll.hit) {
    floater(defender.x, defender.y, 'MISS', '#cfd8e3');
    log(`${attacker.name} attacks ${defender.name} (${forecast.hit}%): ${roll.reason}`);
    sfx.miss();
    await wait(340);
    return false;
  }
  const died = applyDamage(defender, roll.damage);
  floater(defender.x, defender.y, roll.crit ? `${roll.damage} CRIT!` : `${roll.damage}`,
    roll.crit ? '#ffd24a' : '#ff7a5c', roll.crit);
  spawnParticles(defender.x, defender.y, roll.crit ? '#ffd24a' : '#d84a35', roll.crit ? 22 : 12);
  if (roll.crit) state.shake = 0.5;
  log(`${attacker.name} hits ${defender.name} for ${roll.damage}${roll.crit ? ' — critical!' : ''}`
    + (died ? ` ${defender.name} falls!` : ` (${defender.hp} HP left)`));
  if (died) {
    attacker.kills++;
    sfx.death();
    spawnParticles(defender.x, defender.y, '#9a8a70', 26, 3);
    if (defender.team === TEAM.ENEMY) state.missionKills++;
    else state.missionFallen++;
  } else {
    sfx.hurt();
  }
  await wait(420);
  return died;
}

async function performAttack(attacker, defender, opts = {}) {
  state.busy = true;
  const died = await strike(attacker, defender, opts);
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (!died && defender.alive && attacker.alive
      && dist >= defender.range[0] && dist <= defender.range[1]
      && canAttackFrom(state.board, defender, defender.x, defender.y, attacker)) {
    log(`${defender.name} counterattacks!`);
    await wait(220);
    await strike(defender, attacker);
  }
  state.busy = false;
}

async function performFireball(mage, tx, ty) {
  state.busy = true;
  mage.facing = tx >= mage.x ? 1 : -1;
  sfx.fire();
  await animateProjectile('fire', mage, { x: tx, y: ty });
  state.shake = 0.8;
  spawnParticles(tx, ty, '#ff8a30', 44, 4.2);
  spawnParticles(tx, ty, '#ffd24a', 24, 3);
  log(`${mage.name}'s Fireball bursts over the field!`);
  const victims = state.units.filter((u) => u.alive
    && Math.abs(u.x - tx) <= 1 && Math.abs(u.y - ty) <= 1);
  for (const victim of victims) {
    const ground = terrainAt(state.board, victim.x, victim.y);
    const damage = Math.max(1, mage.atk - victim.def - ground.defBonus);
    if (rng.chance(90)) {
      const died = applyDamage(victim, damage);
      floater(victim.x, victim.y, `${damage}`, '#ffb03c', true);
      log(`  ${victim.name} is burned for ${damage}${died ? ' and falls!' : ''}`);
      if (died) {
        mage.kills++;
        if (victim.team === TEAM.ENEMY) state.missionKills++;
        else state.missionFallen++;
      }
    } else {
      floater(victim.x, victim.y, 'MISS', '#cfd8e3');
      log(`  ${victim.name} dives clear of the flames!`);
    }
  }
  await wait(520);
  state.busy = false;
}

async function performMend(cleric, ally) {
  state.busy = true;
  sfx.heal();
  spawnParticles(ally.x, ally.y, '#8fe8a8', 22, 1.8);
  const healed = healUnit(ally, 12);
  floater(ally.x, ally.y, `+${healed}`, '#8fe8a8', true);
  log(`${cleric.name} mends ${ally.name} for ${healed} HP.`);
  await wait(460);
  state.busy = false;
}

// ---- Turn flow ----------------------------------------------------------

function checkBattleEnd() {
  if (state.screen !== 'battle') return true;
  const captainDown = state.mission.kind === 'boss'
    && !enemies().some((u) => u.classId === 'captain' && u.alive);
  if (aliveEnemies().length === 0 || captainDown) {
    winMission(captainDown
      ? 'The Ashen Captain falls, and the warband scatters.'
      : 'The field is yours. The banner stands.');
    return true;
  }
  if (alivePlayers().length === 0) {
    state.result = {
      headline: 'Every hero of the banner has fallen on this field.',
    };
    state.screen = 'defeat';
    sfx.defeat();
    return true;
  }
  return false;
}

function winMission(headline) {
  const turns = state.turn;
  const score = Math.max(100, 800 + state.missionKills * 40
    - Math.max(0, turns - state.mission.par) * 60
    - state.missionFallen * 150);
  const rank = score >= 900 && state.missionFallen === 0 ? 'S'
    : score >= 780 ? 'A' : score >= 620 ? 'B' : 'C';
  state.result = {
    headline, turns, score, rank,
    kills: state.missionKills, fallen: state.missionFallen,
  };
  state.campaignScore += score;
  state.campaignTurns += turns;
  state.campaignFallen += state.missionFallen;
  state.screen = 'victory';
  clearSelection();
  sfx.victory();
  if (state.mission.kind === 'seize') sfx.bell();
}

function finishUnit(unit) {
  unit.acted = true;
  clearSelection();
  refreshDanger();
  if (checkBattleEnd()) return;
  if (alivePlayers().every((u) => u.acted)) {
    state.prompt = 'Every hero has acted — the enemy answers…';
    setTimeout(() => { if (state.screen === 'battle') endPlayerTurn(); }, 650);
  }
}

async function endPlayerTurn() {
  if (state.phase !== 'player' || state.busy || state.screen !== 'battle') return;
  clearSelection();
  state.phase = 'enemy';
  state.prompt = 'The Ashen force moves…';
  showBanner('ENEMY TURN', 'Hold the line, banner-bearers', 'rgba(138,51,36,0.94)');
  sfx.horn();
  await wait(1050);
  // Forts and shrines mend their holders.
  for (const enemy of aliveEnemies()) terrainHeal(enemy);
  for (const enemy of aliveEnemies()) {
    if (state.screen !== 'battle') return;
    if (!enemy.alive) continue;
    const action = chooseEnemyAction(state.board, state.units, enemy);
    if (action && action.dest) {
      await animateMove(enemy, action.dest.path);
    }
    if (action && action.target && action.target.alive && enemy.alive) {
      await performAttack(enemy, action.target);
    }
    if (checkBattleEnd()) return;
    await wait(190);
  }
  startPlayerTurn();
}

function terrainHeal(unit) {
  const ground = terrainAt(state.board, unit.x, unit.y);
  if (ground.heal > 0 && unit.hp < unit.maxHp) {
    const healed = healUnit(unit, ground.heal);
    floater(unit.x, unit.y, `+${healed}`, '#8fe8a8');
    log(`${unit.name} recovers ${healed} HP on the ${ground.name}.`);
  }
}

function startPlayerTurn() {
  state.turn++;
  state.phase = 'player';
  for (const unit of players()) {
    unit.acted = false;
    unit.guarding = false;
    unit.movedTiles = 0;
    if (unit.cooldown > 0) unit.cooldown--;
    if (unit.alive) terrainHeal(unit);
  }
  for (const wave of state.mission.reinforcements) {
    if (wave.turn === state.turn) {
      for (const [c, n, x, y] of wave.units) {
        if (!unitAt(state.units, x, y)) {
          state.units.push(makeUnit(c, n, TEAM.ENEMY, x, y));
          spawnParticles(x, y, '#d84a35', 18, 2.6);
        }
      }
      log('Enemy reinforcements ride in from the vale road!');
      showBanner('REINFORCEMENTS', 'Raiders answer the Captain\'s horn', 'rgba(138,51,36,0.94)');
      sfx.horn();
    }
  }
  if (!state.banner || state.banner.t >= state.banner.dur) {
    showBanner('YOUR TURN', `Turn ${state.turn} — ${state.mission.objective}`,
      'rgba(44,90,138,0.94)');
  }
  state.prompt = 'Select a hero of the banner.';
  refreshDanger();
  log(`— Turn ${state.turn}: your move. —`);
}

// ---- Player actions -----------------------------------------------------

async function onTile(x, y) {
  if (state.screen !== 'battle' || state.helpOpen || state.pauseOpen) return;
  if (state.phase !== 'player' || state.busy) return;
  state.cursor = { x, y };
  const clicked = unitAt(state.units, x, y);
  const unit = state.selected;

  if (state.mode === 'target' && unit) {
    await resolveTargetClick(unit, clicked, x, y);
    return;
  }
  if (state.mode === 'menu' && unit) {
    if (clicked && clicked.team === TEAM.ENEMY
        && canAttackFrom(state.board, unit, unit.x, unit.y, clicked)) {
      await doAttack(unit, clicked);
    } else if (clicked === unit) {
      finishUnit(unit); // click self again = wait
    } else {
      state.prompt = 'Choose an action below, click a foe in range, or Esc to undo.';
      sfx.cancel();
    }
    return;
  }
  if (state.mode === 'selected' && unit) {
    if (clicked && clicked.team === TEAM.ENEMY
        && canAttackFrom(state.board, unit, unit.x, unit.y, clicked)) {
      enterMenu(unit);
      await doAttack(unit, clicked);
      return;
    }
    if (clicked === unit) {
      enterMenu(unit);
      sfx.confirm();
      return;
    }
    if (clicked && clicked.team === TEAM.PLAYER && !clicked.acted) {
      selectUnit(clicked);
      return;
    }
    const spot = state.moveTiles?.get(key(x, y));
    if (spot) {
      state.busy = true;
      await animateMove(unit, spot.path);
      state.busy = false;
      log(`${unit.name} moves to the ${terrainAt(state.board, x, y).name}.`);
      enterMenu(unit);
      return;
    }
    clearSelection();
    return;
  }
  // Idle: select a hero, or inspect an enemy's threat.
  if (clicked && clicked.team === TEAM.PLAYER) {
    if (clicked.acted) {
      state.prompt = `${clicked.name} has already acted this turn.`;
      sfx.cancel();
    } else {
      selectUnit(clicked);
    }
  } else if (clicked && clicked.team === TEAM.ENEMY) {
    state.inspect = clicked;
    state.selected = null;
    state.mode = 'idle';
    state.moveTiles = null;
    state.attackTiles = threatTiles(state.board, state.units, clicked);
    state.prompt = `${clicked.name} threatens the red tiles. Click a hero to answer.`;
    sfx.select();
  } else {
    clearSelection();
  }
}

async function resolveTargetClick(unit, clicked, x, y) {
  const kind = state.menu.targetKind;
  if (kind === 'attack' || (kind === 'ability'
      && (unit.ability === 'pierce' || unit.ability === 'charge'))) {
    if (clicked && clicked.team === TEAM.ENEMY
        && canAttackFrom(state.board, unit, unit.x, unit.y, clicked)) {
      const opts = unit.ability === 'pierce' && kind === 'ability' ? { pierce: true }
        : unit.ability === 'charge' && kind === 'ability' ? { chargeBonus: 4 } : {};
      if (kind === 'ability' && unit.ability === 'pierce') {
        unit.cooldown = ABILITIES.pierce.cooldown;
      }
      await doAttack(unit, clicked, opts);
    } else {
      enterMenu(unit);
      state.menu.targetKind = null;
    }
    return;
  }
  if (kind === 'ability' && unit.ability === 'fireball') {
    if (manhattan(unit.x, unit.y, x, y) <= 3 && manhattan(unit.x, unit.y, x, y) >= 1) {
      unit.cooldown = ABILITIES.fireball.cooldown;
      state.aoeTiles = null;
      state.attackTiles = null;
      await performFireball(unit, x, y);
      finishUnit(unit);
    } else {
      state.prompt = 'Fireball reaches 3 tiles. Choose a tile in the red ring.';
      sfx.cancel();
    }
    return;
  }
  if (kind === 'ability' && unit.ability === 'mend') {
    if (clicked && clicked.team === TEAM.PLAYER
        && manhattan(unit.x, unit.y, clicked.x, clicked.y) <= 2) {
      await performMend(unit, clicked);
      finishUnit(unit);
    } else {
      enterMenu(unit);
      state.menu.targetKind = null;
    }
  }
}

async function doAttack(unit, target, opts = {}) {
  state.attackTiles = null;
  state.forecast = null;
  await performAttack(unit, target, opts);
  finishUnit(unit);
}

function startTargeting(kind) {
  const unit = state.selected;
  if (!unit) return;
  state.mode = 'target';
  state.menu.targetKind = kind;
  if (kind === 'ability' && unit.ability === 'fireball') {
    state.attackTiles = [];
    for (let ty = 0; ty < ROWS; ty++) {
      for (let tx = 0; tx < COLS; tx++) {
        const d = manhattan(unit.x, unit.y, tx, ty);
        if (d >= 1 && d <= 3) state.attackTiles.push({ x: tx, y: ty });
      }
    }
    state.prompt = 'Fireball: click a tile — the 3x3 blast burns friend and foe alike!';
  } else if (kind === 'ability' && unit.ability === 'mend') {
    state.attackTiles = null;
    state.healTiles = alivePlayers()
      .filter((a) => manhattan(unit.x, unit.y, a.x, a.y) <= 2)
      .map((a) => ({ x: a.x, y: a.y }));
    state.prompt = 'Mend: click a wounded ally to restore 12 HP.';
  } else {
    state.attackTiles = attackTilesFrom(unit, unit.x, unit.y);
    state.prompt = kind === 'ability'
      ? `${ABILITIES[unit.ability].name}: click a foe in range.`
      : 'Click a foe in range to strike.';
  }
  sfx.select();
  refreshMenu();
}

async function onButton(id) {
  const unit = state.selected;
  switch (id) {
    case 'start':
      state.campaignScore = 0;
      state.campaignTurns = 0;
      state.campaignFallen = 0;
      loadMission(0, 'intro');
      sfx.confirm();
      break;
    case 'begin':
      state.screen = 'battle';
      showBanner('YOUR TURN', state.mission.objective, 'rgba(44,90,138,0.94)');
      sfx.horn();
      break;
    case 'help':
      state.helpOpen = true;
      sfx.select();
      break;
    case 'close-help':
      state.helpOpen = false;
      sfx.confirm();
      break;
    case 'resume':
      state.pauseOpen = false;
      break;
    case 'restart':
      state.pauseOpen = false;
      loadMission(state.missionIndex, 'battle');
      showBanner('YOUR TURN', state.mission.objective, 'rgba(44,90,138,0.94)');
      break;
    case 'title':
      state.pauseOpen = false;
      state.helpOpen = false;
      loadMission(0, 'title');
      break;
    case 'mute':
      toggleMute();
      break;
    case 'next':
      if (state.missionIndex >= MISSIONS.length - 1) {
        state.screen = 'campaign';
        sfx.victory();
      } else {
        loadMission(state.missionIndex + 1, 'intro');
      }
      break;
    case 'retry':
      loadMission(state.missionIndex, 'intro');
      break;
    case 'again':
      state.campaignScore = 0;
      state.campaignTurns = 0;
      state.campaignFallen = 0;
      loadMission(0, 'intro');
      break;
    case 'end-turn':
      sfx.confirm();
      endPlayerTurn();
      break;
    case 'danger':
      state.dangerOn = !state.dangerOn;
      sfx.select();
      break;
    case 'attack':
      if (unit) startTargeting('attack');
      break;
    case 'ability':
      if (!unit) break;
      if (unit.ability === 'shieldwall') {
        unit.guarding = true;
        unit.cooldown = ABILITIES.shieldwall.cooldown;
        sfx.shield();
        spawnParticles(unit.x, unit.y, '#9fd0ff', 16, 1.6);
        floater(unit.x, unit.y, 'SHIELD WALL', '#9fd0ff');
        log(`${unit.name} raises a Shield Wall (+4 DEF).`);
        finishUnit(unit);
      } else {
        startTargeting('ability');
      }
      break;
    case 'seize':
      if (unit) {
        log(`${unit.name} rings the Ninth Bell! The shrine is yours.`);
        winMission('The Ninth Bell rings over the vale. The shrine is held.');
      }
      break;
    case 'wait':
      if (unit) {
        log(`${unit.name} waits.`);
        finishUnit(unit);
      }
      break;
    case 'undo':
      if (unit && state.undoSpot) {
        unit.x = state.undoSpot.x;
        unit.y = state.undoSpot.y;
        unit.px = unit.x;
        unit.py = unit.y;
        unit.movedTiles = 0;
        log(`${unit.name} steps back.`);
        selectUnit(unit);
      }
      break;
    default:
      break;
  }
}

function onKey(name) {
  if (name === 'mute') { toggleMute(); return; }
  if (name === 'help') {
    if (state.screen === 'battle' || state.screen === 'title') {
      state.helpOpen = !state.helpOpen;
    }
    return;
  }
  if (state.helpOpen) {
    if (name === 'escape' || name === 'confirm') state.helpOpen = false;
    return;
  }
  if (name === 'pause') {
    if (state.screen === 'battle') state.pauseOpen = !state.pauseOpen;
    return;
  }
  if (state.pauseOpen) {
    if (name === 'escape') state.pauseOpen = false;
    return;
  }
  if (state.screen !== 'battle') {
    if (name === 'confirm') {
      const primary = state.buttons.find((b) => b.primary && b.enabled);
      if (primary) onButton(primary.id);
    }
    return;
  }
  if (state.phase !== 'player' || state.busy) return;
  const moveCursor = (dx, dy) => {
    state.cursor = {
      x: Math.max(0, Math.min(COLS - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, state.cursor.y + dy)),
    };
    state.hover = state.cursor;
    sfx.cursor();
  };
  switch (name) {
    case 'up': moveCursor(0, -1); break;
    case 'down': moveCursor(0, 1); break;
    case 'left': moveCursor(-1, 0); break;
    case 'right': moveCursor(1, 0); break;
    case 'danger':
      state.dangerOn = !state.dangerOn;
      sfx.select();
      break;
    case 'confirm': onTile(state.cursor.x, state.cursor.y); break;
    case 'escape':
      if (state.mode === 'target') {
        enterMenu(state.selected);
        state.menu.targetKind = null;
      } else if (state.mode === 'menu' && state.menu.canUndo) {
        onButton('undo');
      } else if (state.mode === 'menu' || state.mode === 'selected') {
        clearSelection();
      } else {
        state.pauseOpen = true;
      }
      break;
    case 'tab': {
      const ready = alivePlayers().filter((u) => !u.acted);
      if (!ready.length) break;
      const idx = ready.indexOf(state.selected);
      const next = ready[(idx + 1) % ready.length];
      state.cursor = { x: next.x, y: next.y };
      selectUnit(next);
      break;
    }
    case 'end-turn': endPlayerTurn(); break;
    case 'action-1': if (state.menu.canAttack) startTargeting('attack'); break;
    case 'action-2': if (state.menu.canAbility) onButton('ability'); break;
    case 'action-3': if (state.mode === 'menu') onButton('wait'); break;
    case 'action-4': if (state.menu.canUndo) onButton('undo'); break;
    default: break;
  }
}

// ---- Main loop ----------------------------------------------------------

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  state.time += dt;
  if (state.banner) {
    state.banner.t += dt;
    if (state.banner.t >= state.banner.dur) state.banner = null;
  }
  state.shake = Math.max(0, state.shake - dt * 1.6);
  for (const f of state.floaters) {
    f.t -= dt;
    f.y -= dt * 34;
  }
  state.floaters = state.floaters.filter((f) => f.t > 0);
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 190 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const u of state.units) u.flash = Math.max(0, u.flash - dt);

  refreshHoverOverlays();
  refreshForecast();
  state.buttons = layoutButtons(state);

  ctx.fillStyle = '#14100d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawBoard(ctx, state);
  drawHud(ctx, state);
  drawScreen(ctx, state);
  requestAnimationFrame(frame);
}

// Boot: title over mission I, or a staged screenshot scene.
loadMission(0, 'title');
attachInput(canvas, state, {
  anyInput: () => initAudio(),
  button: (id) => onButton(id),
  tile: (x, y) => onTile(x, y),
  key: (name) => onKey(name),
});
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  stageShot(state, shot, {
    loadMission, selectUnit, enterMenu, startTargeting, log, winMission,
  });
}
requestAnimationFrame(frame);
