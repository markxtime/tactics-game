// units.js — unit creation from the class table and the combat maths:
// hit chance, damage, crits, counters and the forecast the player
// reads before committing to an attack.

import { CLASSES, TEAM } from './config.js';
import { terrainAt, manhattan } from './board.js';

let nextId = 1;

export function makeUnit(classId, name, team, x, y) {
  const c = CLASSES[classId];
  return {
    id: nextId++,
    classId,
    name,
    title: c.title,
    team,
    x, y,
    px: x, py: y, // pixel-space position for animation, in tile units
    maxHp: c.hp,
    hp: c.hp,
    atk: c.atk,
    def: c.def,
    skill: c.skill,
    evade: c.evade,
    move: c.move,
    range: [...c.range],
    weapon: c.weapon,
    ability: c.ability,
    blurb: c.blurb,
    alive: true,
    acted: false,
    cooldown: 0,
    guarding: false, // Shield Wall active
    movedTiles: 0,   // tiles travelled this turn (Charge)
    kills: 0,
    facing: team === TEAM.PLAYER ? 1 : -1,
    flash: 0,        // hit-flash timer for render
    bobSeed: (nextId * 37) % 100 / 100,
  };
}

export function resetUnitIds() {
  nextId = 1;
}

// One strike of `attacker` against `defender`, as pure numbers.
// opts: { pierce } ignores cover + armour; { chargeBonus } adds damage.
export function strikeForecast(board, attacker, defender, opts = {}) {
  const atkGround = terrainAt(board, attacker.x, attacker.y);
  const defGround = terrainAt(board, defender.x, defender.y);
  const cover = opts.pierce ? 0 : defGround.cover;
  const armour = opts.pierce ? 0 : defender.def + defGround.defBonus
    + (defender.guarding ? 4 : 0);
  const hit = clamp(78 + attacker.skill * 2 - defender.evade * 2
    + atkGround.hitBonus - cover, 5, 100);
  const damage = Math.max(0, attacker.atk + (opts.chargeBonus || 0) - armour);
  const crit = clamp(4 + attacker.skill - defender.evade, 0, 40);
  return { hit, damage, crit, cover, terrainName: defGround.name };
}

// Full forecast including the defender's counterattack, if it can
// reach the attacker and would survive an average strike.
export function combatForecast(board, attacker, defender, opts = {}) {
  const strike = strikeForecast(board, attacker, defender, opts);
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const canCounter = dist >= defender.range[0] && dist <= defender.range[1]
    && strike.damage < defender.hp;
  const counter = canCounter ? strikeForecast(board, defender, attacker) : null;
  return { strike, counter, lethal: strike.damage >= defender.hp };
}

// Roll one strike. Returns what happened so main.js can animate it
// and explain it in the battle log ("missed — pinewood cover!").
export function rollStrike(rng, forecast) {
  if (!rng.chance(forecast.hit)) {
    return { hit: false, crit: false, damage: 0, reason: missReason(forecast) };
  }
  const crit = rng.chance(forecast.crit);
  const damage = crit ? Math.ceil(forecast.damage * 1.6) : forecast.damage;
  return { hit: true, crit, damage, reason: crit ? 'Critical hit!' : '' };
}

function missReason(forecast) {
  if (forecast.cover >= 20) return 'Missed — pinewood cover!';
  if (forecast.cover > 0) return 'Missed — terrain cover!';
  return 'Missed!';
}

export function applyDamage(unit, damage) {
  unit.hp = Math.max(0, unit.hp - damage);
  unit.flash = 0.35;
  if (unit.hp === 0) unit.alive = false;
  return !unit.alive;
}

export function healUnit(unit, amount) {
  const before = unit.hp;
  unit.hp = Math.min(unit.maxHp, unit.hp + amount);
  return unit.hp - before;
}

export function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}
