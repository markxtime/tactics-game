// board.js — grid, terrain lookup, movement ranges (Dijkstra over
// terrain costs), path reconstruction, attack ranges and line of sight.

import { COLS, ROWS, TERRAIN, TERRAIN_GLYPH } from './config.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function parseGrid(rows) {
  return rows.map((row) => [...row].map((glyph) => TERRAIN_GLYPH[glyph] || 'plain'));
}

export function terrainAt(board, x, y) {
  return TERRAIN[board[y][x]];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Every tile `unit` can end its move on, with the cheapest path to
// each. Allies may be passed through but not stopped on; enemies block
// passage entirely (the classic tactics rule that makes a front line).
export function reachableTiles(board, units, unit) {
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(board, nx, ny).moveCost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      if (cost < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), cost);
        prev.set(key(nx, ny), key(cur.x, cur.y));
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  const tiles = new Map();
  for (const [k, cost] of dist) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(units, x, y);
    if (occupant && occupant !== unit) continue; // pass through, never stop
    tiles.set(k, { x, y, cost, path: buildPath(prev, unit, x, y) });
  }
  return tiles;
}

function buildPath(prev, unit, x, y) {
  const path = [{ x, y }];
  let k = key(x, y);
  while (prev.has(k)) {
    k = prev.get(k);
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
  }
  if (path.length === 1 && (x !== unit.x || y !== unit.y)) return [{ x: unit.x, y: unit.y }, { x, y }];
  return path;
}

// Tiles a unit standing at (x, y) could attack with its weapon range.
export function attackTilesFrom(unit, x, y) {
  const tiles = [];
  const [min, max] = unit.range;
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= min && d <= max) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

// The full threat footprint: every tile attackable from any tile the
// unit can move to. Used for the enemy-danger overlay and AI scoring.
export function threatTiles(board, units, unit) {
  const seen = new Set();
  const tiles = [];
  for (const spot of reachableTiles(board, units, unit).values()) {
    for (const t of attackTilesFrom(unit, spot.x, spot.y)) {
      const k = key(t.x, t.y);
      if (!seen.has(k)) {
        seen.add(k);
        tiles.push(t);
      }
    }
  }
  return tiles;
}

// Bresenham line between tile centres; ruined walls block ranged fire.
export function hasLineOfSight(board, ax, ay, bx, by) {
  let x = ax;
  let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === bx && y === by) return true;
    if (!(x === ax && y === ay) && terrainAt(board, x, y).blocksSight) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return true;
}

export function canAttackFrom(board, unit, x, y, target) {
  const d = manhattan(x, y, target.x, target.y);
  if (d < unit.range[0] || d > unit.range[1]) return false;
  if (d > 1 && !hasLineOfSight(board, x, y, target.x, target.y)) return false;
  return true;
}
