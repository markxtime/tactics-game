// ai.js — the Ashen warband's brain. For each enemy it scores every
// reachable tile against every target it could strike from there:
// expected damage, kill and target value, minus counterattack risk
// and next-turn exposure, plus a taste for defensive terrain. With
// nobody in reach it advances on the nearest banner unit, preferring
// cover on the way.

import { TEAM } from './config.js';
import { reachableTiles, canAttackFrom, terrainAt, manhattan } from './board.js';
import { strikeForecast } from './units.js';

const TARGET_VALUE = { cleric: 9, mage: 8, archer: 6, lancer: 4, knight: 2 };

export function chooseEnemyAction(board, units, enemy) {
  const players = units.filter((u) => u.alive && u.team === TEAM.PLAYER);
  const spots = [...reachableTiles(board, units, enemy).values()];
  let best = null;

  for (const spot of spots) {
    const ground = terrainAt(board, spot.x, spot.y);
    const terrainScore = ground.cover * 0.12 + ground.defBonus * 2.2;
    const exposure = exposureAt(units, players, spot.x, spot.y);
    for (const target of players) {
      if (!canAttackFrom(board, enemy, spot.x, spot.y, target)) continue;
      const ghost = { ...enemy, x: spot.x, y: spot.y };
      const f = strikeForecast(board, ghost, target);
      const expected = (f.hit / 100) * f.damage * (1 + f.crit / 100 * 0.6);
      let score = expected * 2.4 + terrainScore - exposure;
      if (f.damage >= target.hp) score += 34;               // finish them
      score += (1 - target.hp / target.maxHp) * 10;          // wounded prey
      score += TARGET_VALUE[target.classId] || 3;            // kill the healer
      const dist = manhattan(spot.x, spot.y, target.x, target.y);
      if (dist >= target.range[0] && dist <= target.range[1]
          && f.damage < target.hp) {
        const back = strikeForecast(board, target, ghost);
        score -= (back.hit / 100) * back.damage * 1.15;      // counter risk
        if (back.damage >= enemy.hp) score -= 26;            // suicidal trade
      }
      if (!best || score > best.score) {
        best = { dest: spot, target, score, forecast: f };
      }
    }
  }
  if (best && best.score > -6) return best;

  // Nobody in reach: advance toward the nearest player, hugging cover
  // and keeping out of the worst of the banner's threat range.
  let advance = null;
  for (const spot of spots) {
    const ground = terrainAt(board, spot.x, spot.y);
    const nearest = Math.min(...players.map((p) => manhattan(spot.x, spot.y, p.x, p.y)));
    const score = -nearest * 3 + ground.cover * 0.15 + ground.defBonus * 2
      - exposureAt(units, players, spot.x, spot.y) * 0.5
      - spot.cost * 0.05;
    if (!advance || score > advance.score) {
      advance = { dest: spot, target: null, score };
    }
  }
  return advance;
}

// Rough next-turn danger of standing on a tile: every banner unit
// whose move + reach could plausibly strike it.
function exposureAt(units, players, x, y) {
  let danger = 0;
  for (const p of players) {
    const reach = p.move + p.range[1];
    if (manhattan(p.x, p.y, x, y) <= reach) {
      danger += Math.max(0, p.atk - 4) * 0.32;
    }
  }
  return danger;
}
