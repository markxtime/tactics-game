// render.js — draws the battlefield: terrain, range overlays, unit
// figures (each class a distinct silhouette), projectiles, particles
// and floating combat text. The side panel and screens live in hud.js.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, TEAM, PALETTE } from './config.js';
import { key } from './board.js';

export function tileCenter(x, y) {
  return { x: BOARD_X + x * TILE + TILE / 2, y: BOARD_Y + y * TILE + TILE / 2 };
}

export function pixelToTile(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

// Deterministic per-tile hash so speckles never shimmer between frames.
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function drawBoard(ctx, state) {
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 10 : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  // Board frame
  ctx.fillStyle = '#2a1e12';
  roundRect(ctx, BOARD_X - 4, BOARD_Y - 4, COLS * TILE + 8, ROWS * TILE + 8, 8);
  ctx.fill();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrain(ctx, state, x, y);
  }
  drawOverlays(ctx, state);
  drawPathPreview(ctx, state);
  const sorted = [...state.units].filter((u) => u.alive)
    .sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, state, unit);
  drawProjectiles(ctx, state);
  drawParticles(ctx, state);
  drawCursor(ctx, state);
  drawFloaters(ctx, state);
  ctx.restore();
}

function drawTerrain(ctx, state, x, y) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const kind = state.board[y][x];
  const alt = (x + y) % 2 === 0;
  const bases = {
    plain: alt ? '#5d7a3a' : '#567136',
    road: alt ? '#8a6f47' : '#826842',
    forest: alt ? '#46632f' : '#40602c',
    hill: alt ? '#7d7a4a' : '#767146',
    water: alt ? '#2e5f7a' : '#2a5872',
    bridge: '#2e5f7a',
    ruin: alt ? '#6b6257' : '#645b50',
    fort: alt ? '#7a7264' : '#726a5c',
    shrine: alt ? '#6f7a4e' : '#677348',
  };
  ctx.fillStyle = bases[kind];
  ctx.fillRect(px, py, TILE, TILE);
  // Ground speckle
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let i = 0; i < 4; i++) {
    const sx = px + 6 + hash(x, y, i) * (TILE - 12);
    const sy = py + 6 + hash(x, y, i + 9) * (TILE - 12);
    ctx.fillRect(sx, sy, 3, 2);
  }
  ctx.strokeStyle = 'rgba(20,14,8,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  if (kind === 'forest') {
    drawPine(ctx, px + 20, py + 46, 1.0);
    drawPine(ctx, px + 48, py + 40, 1.2);
    drawPine(ctx, px + 34, py + 56, 0.85);
  } else if (kind === 'hill') {
    ctx.strokeStyle = 'rgba(52,46,24,0.55)';
    ctx.lineWidth = 2.5;
    for (const r of [26, 18, 10]) {
      ctx.beginPath();
      ctx.arc(cx, cy + 16, r, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.fillStyle = '#a49a63';
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 12);
    ctx.lineTo(cx, cy - 22);
    ctx.lineTo(cx + 7, cy - 12);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'water' || kind === 'bridge') {
    ctx.strokeStyle = 'rgba(190,225,245,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 18 + Math.sin(state.time * 2 + x + i * 2) * 2;
      ctx.beginPath();
      for (let wx = 0; wx <= TILE; wx += 7) {
        const yy = wy + Math.sin((wx + state.time * 40) / 9) * 2;
        if (wx === 0) ctx.moveTo(px + wx, yy); else ctx.lineTo(px + wx, yy);
      }
      ctx.stroke();
    }
    if (kind === 'bridge') {
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(px, py + 12, TILE, TILE - 24);
      ctx.fillStyle = '#75522e';
      for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 14, py + 12, 3, TILE - 24);
      ctx.fillStyle = '#5f4123';
      ctx.fillRect(px, py + 9, TILE, 5);
      ctx.fillRect(px, py + TILE - 14, TILE, 5);
    }
  } else if (kind === 'ruin') {
    ctx.fillStyle = '#8d8474';
    ctx.fillRect(px + 8, py + 18, TILE - 16, TILE - 26);
    ctx.fillStyle = '#7c7362';
    ctx.fillRect(px + 8, py + 18, TILE - 16, 8);
    ctx.strokeStyle = 'rgba(40,34,26,0.6)';
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 34 + r * 11);
      ctx.lineTo(px + TILE - 8, py + 34 + r * 11);
      ctx.stroke();
    }
    ctx.fillStyle = '#4c463c';
    ctx.fillRect(px + 28, py + 40, 14, 20); // dark doorway
  } else if (kind === 'fort') {
    ctx.fillStyle = '#948b78';
    ctx.fillRect(px + 6, py + 22, TILE - 12, TILE - 30);
    ctx.fillStyle = '#a39a86';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 15, py + 14, 9, 10);
    ctx.strokeStyle = 'rgba(52,46,36,0.55)';
    ctx.strokeRect(px + 6.5, py + 22.5, TILE - 13, TILE - 31);
    drawBannerPole(ctx, cx, py + 44, '#b0402e');
  } else if (kind === 'shrine') {
    const pulse = 0.5 + Math.sin(state.time * 3) * 0.2;
    ctx.fillStyle = `rgba(255,214,110,${0.18 + pulse * 0.12})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8c96a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8d8474';
    ctx.fillRect(px + 14, py + 12, 6, 34);
    ctx.fillRect(px + TILE - 20, py + 12, 6, 34);
    ctx.fillRect(px + 11, py + 8, TILE - 22, 6);
    // The bell
    ctx.fillStyle = '#e0a83c';
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy + 8);
    ctx.quadraticCurveTo(cx - 9, cy - 10, cx, cy - 12);
    ctx.quadraticCurveTo(cx + 9, cy - 10, cx + 9, cy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a14';
    ctx.fillRect(cx - 10, cy + 8, 20, 3);
  } else if (kind === 'road') {
    ctx.fillStyle = 'rgba(60,44,26,0.35)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(px + 10 + hash(x, y, i + 20) * 50, py + 10 + hash(x, y, i + 30) * 50, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPine(ctx, cx, baseY, s) {
  ctx.fillStyle = '#4a3420';
  ctx.fillRect(cx - 2 * s, baseY - 8 * s, 4 * s, 8 * s);
  ctx.fillStyle = '#2c4f26';
  for (let i = 0; i < 3; i++) {
    const w = (22 - i * 5) * s;
    const y = baseY - 6 * s - i * 11 * s;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y);
    ctx.lineTo(cx, y - 16 * s);
    ctx.lineTo(cx + w / 2, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(140,190,110,0.35)';
  ctx.beginPath();
  ctx.moveTo(cx, baseY - 38 * s);
  ctx.lineTo(cx + 5 * s, baseY - 26 * s);
  ctx.lineTo(cx, baseY - 26 * s);
  ctx.closePath();
  ctx.fill();
}

function drawBannerPole(ctx, cx, baseY, color) {
  ctx.strokeStyle = '#3d2c1a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.lineTo(cx, baseY - 34);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, baseY - 34);
  ctx.lineTo(cx + 18, baseY - 29);
  ctx.lineTo(cx, baseY - 23);
  ctx.closePath();
  ctx.fill();
}

function drawOverlays(ctx, state) {
  const paint = (tiles, fill, stroke) => {
    for (const t of tiles) {
      const px = BOARD_X + t.x * TILE;
      const py = BOARD_Y + t.y * TILE;
      ctx.fillStyle = fill;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      }
    }
  };
  if (state.dangerOn && state.phase === 'player' && !state.selected) {
    paint(state.dangerTiles, 'rgba(200,50,40,0.16)', null);
  }
  if (state.moveTiles) paint([...state.moveTiles.values()], PALETTE.moveTile, 'rgba(160,205,255,0.8)');
  if (state.attackTiles) paint(state.attackTiles, PALETTE.attackTile, 'rgba(255,150,130,0.85)');
  if (state.healTiles) paint(state.healTiles, PALETTE.healTile, 'rgba(170,255,195,0.85)');
  if (state.aoeTiles) paint(state.aoeTiles, 'rgba(255,140,40,0.45)', 'rgba(255,200,120,0.95)');
}

function drawPathPreview(ctx, state) {
  if (!state.pathPreview || state.pathPreview.length < 2) return;
  ctx.strokeStyle = 'rgba(255,240,200,0.9)';
  ctx.lineWidth = 4;
  ctx.setLineDash([2, 8]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  state.pathPreview.forEach((t, i) => {
    const c = tileCenter(t.x, t.y);
    if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const last = state.pathPreview[state.pathPreview.length - 1];
  const c = tileCenter(last.x, last.y);
  ctx.fillStyle = '#fff0c8';
  ctx.beginPath();
  ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawCursor(ctx, state) {
  if (state.screen !== 'battle' || state.helpOpen || state.pauseOpen) return;
  const t = state.hover || state.cursor;
  if (!t) return;
  const px = BOARD_X + t.x * TILE;
  const py = BOARD_Y + t.y * TILE;
  const L = 14;
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const [cx, cy, sx, sy] of [
    [px + 3, py + 3, 1, 1], [px + TILE - 3, py + 3, -1, 1],
    [px + 3, py + TILE - 3, 1, -1], [px + TILE - 3, py + TILE - 3, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * L, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * L);
    ctx.stroke();
  }
  if (state.selected && state.selected.alive) {
    const c = tileCenter(state.selected.x, state.selected.y);
    const r = 30 + Math.sin(state.time * 5) * 2.5;
    ctx.strokeStyle = 'rgba(255,233,168,0.95)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 24, r, r * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawUnit(ctx, state, unit) {
  const cx = BOARD_X + unit.px * TILE + TILE / 2;
  const cy = BOARD_Y + unit.py * TILE + TILE / 2;
  const bob = Math.sin(state.time * 3 + unit.bobSeed * 9) * 1.6;
  // Team ring + shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 26, 24, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.team === TEAM.PLAYER ? PALETTE.player : PALETTE.enemy;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 25, 25, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  if (unit.acted && unit.team === TEAM.PLAYER && state.phase === 'player') {
    ctx.globalAlpha = 0.55;
  }
  drawUnitFigure(ctx, unit, cx, cy + bob, 1);
  ctx.restore();
  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,70,50,${Math.min(0.55, unit.flash)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  // Name + HP bar
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  const label = unit.name;
  const w = ctx.measureText(label).width + 8;
  roundRect(ctx, cx - w / 2, cy - 46, w, 14, 4);
  ctx.fill();
  ctx.fillStyle = unit.team === TEAM.PLAYER ? '#dceeff' : '#ffd9cc';
  ctx.fillText(label, cx, cy - 35);
  const bw = 46;
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(cx - bw / 2 - 1, cy + 29, bw + 2, 7);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#62c95e' : frac > 0.25 ? '#e0a83c' : '#d84a35';
  ctx.fillRect(cx - bw / 2, cy + 30, bw * frac, 5);
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`${unit.hp}`, cx, cy + 45);
  if (unit.guarding) {
    ctx.fillStyle = '#9fd0ff';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('⛨', cx + 24, cy - 18);
  }
  if (unit.acted && unit.team === TEAM.PLAYER && state.phase === 'player') {
    ctx.fillStyle = '#cfe8c9';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText('✓', cx - 24, cy - 18);
  }
}

// The class silhouettes. Drawn around (cx, cy) at scale s (1 = board).
export function drawUnitFigure(ctx, unit, cx, cy, s) {
  const player = unit.team === TEAM.PLAYER;
  const cloak = player ? PALETTE.playerDark : PALETTE.enemyDark;
  const trim = player ? PALETTE.player : PALETTE.enemy;
  const skin = '#e8b98d';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s * (unit.facing || 1), s);
  ctx.lineCap = 'round';

  if (unit.classId === 'lancer') drawHorse(ctx, trim);
  const lift = unit.classId === 'lancer' ? -14 : 0;
  const bulk = unit.classId === 'brute' || unit.classId === 'captain' ? 1.22 : 1;

  // Cloak / robe body
  ctx.fillStyle = unit.classId === 'cleric' ? '#e6dcc2' : cloak;
  ctx.beginPath();
  ctx.moveTo(-13 * bulk, 24 + lift);
  ctx.quadraticCurveTo(-15 * bulk, -2 + lift, -8 * bulk, -12 + lift);
  ctx.lineTo(8 * bulk, -12 + lift);
  ctx.quadraticCurveTo(15 * bulk, -2 + lift, 13 * bulk, 24 + lift);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Sash in team colour
  ctx.fillStyle = trim;
  ctx.fillRect(-10 * bulk, 4 + lift, 20 * bulk, 5);
  // Head
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -19 + lift, 8.5 * bulk, 0, Math.PI * 2);
  ctx.fill();

  switch (unit.classId) {
    case 'knight': case 'captain': drawKnightGear(ctx, unit, trim, lift); break;
    case 'lancer': drawLance(ctx, trim, lift); break;
    case 'archer': case 'bowman': drawBowGear(ctx, unit, trim, lift); break;
    case 'mage': case 'hexer': drawMageGear(ctx, unit, lift); break;
    case 'cleric': drawClericGear(ctx, lift); break;
    case 'raider': drawRaiderGear(ctx, lift); break;
    case 'brute': drawBruteGear(ctx, lift); break;
    default: break;
  }
  ctx.restore();
}

function drawHorse(ctx, trim) {
  ctx.fillStyle = '#6e4a2c';
  ctx.beginPath();
  ctx.ellipse(0, 12, 24, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath(); // neck + head
  ctx.moveTo(16, 6);
  ctx.lineTo(28, -8);
  ctx.lineTo(36, -4);
  ctx.lineTo(30, 4);
  ctx.lineTo(22, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3d2812'; // mane + tail
  ctx.beginPath();
  ctx.moveTo(14, 4); ctx.lineTo(26, -10); ctx.lineTo(30, -8); ctx.lineTo(20, 8);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-22, 6); ctx.quadraticCurveTo(-32, 14, -29, 26); ctx.lineTo(-23, 24);
  ctx.quadraticCurveTo(-25, 14, -19, 10); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5a3c22';
  ctx.lineWidth = 4.5;
  for (const lx of [-16, -9, 11, 18]) {
    ctx.beginPath();
    ctx.moveTo(lx, 19);
    ctx.lineTo(lx + (lx > 0 ? 2 : -2), 31);
    ctx.stroke();
  }
  ctx.fillStyle = trim; // saddle blanket
  ctx.fillRect(-11, 2, 20, 10);
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(30, -4, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawKnightGear(ctx, unit, trim, lift) {
  const steel = unit.classId === 'captain' ? '#3c3f46' : '#b9c2cc';
  ctx.fillStyle = steel; // helm dome
  ctx.beginPath();
  ctx.arc(0, -20 + lift, 9.5, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(-9.5, -20 + lift, 19, 4);
  ctx.fillStyle = unit.classId === 'captain' ? '#d84a35' : '#e0a83c'; // plume
  ctx.beginPath();
  ctx.moveTo(-2, -29 + lift);
  ctx.quadraticCurveTo(8, -36 + lift, 14, -28 + lift);
  ctx.quadraticCurveTo(6, -27 + lift, 2, -24 + lift);
  ctx.closePath();
  ctx.fill();
  // Shield with banner emblem
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.moveTo(-19, -8 + lift);
  ctx.lineTo(-6, -8 + lift);
  ctx.lineTo(-6, 10 + lift);
  ctx.quadraticCurveTo(-12, 18 + lift, -19, 10 + lift);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.stroke();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(-16, -4 + lift);
  ctx.lineTo(-9, -4 + lift);
  ctx.lineTo(-12.5, 8 + lift);
  ctx.closePath();
  ctx.fill();
  // Sword
  ctx.strokeStyle = '#dfe6ee';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(12, 6 + lift);
  ctx.lineTo(24, -14 + lift);
  ctx.stroke();
  ctx.strokeStyle = '#8a5a14';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, 2 + lift);
  ctx.lineTo(15, 9 + lift);
  ctx.stroke();
}

function drawLance(ctx, trim, lift) {
  ctx.fillStyle = '#b9c2cc'; // cap helm
  ctx.beginPath();
  ctx.arc(0, -20 + lift, 9, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#7a5a34'; // lance shaft
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-14, 16 + lift);
  ctx.lineTo(30, -20 + lift);
  ctx.stroke();
  ctx.fillStyle = '#dfe6ee'; // spearhead
  ctx.beginPath();
  ctx.moveTo(30, -20 + lift);
  ctx.lineTo(38, -27 + lift);
  ctx.lineTo(33, -15 + lift);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = trim; // pennant
  ctx.beginPath();
  ctx.moveTo(26, -17 + lift);
  ctx.lineTo(13, -13 + lift);
  ctx.lineTo(24, -9 + lift);
  ctx.closePath();
  ctx.fill();
}

function drawBowGear(ctx, unit, trim, lift) {
  ctx.fillStyle = unit.classId === 'archer' ? '#3e5c33' : '#5c2e24'; // hood
  ctx.beginPath();
  ctx.arc(0, -20 + lift, 10, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(6, -12 + lift, 0, -11 + lift);
  ctx.quadraticCurveTo(-7, -12 + lift, -10, -20 + lift);
  ctx.fill();
  ctx.strokeStyle = '#7a5a34'; // bow
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(14, -2 + lift, 17, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,240,230,0.85)';
  ctx.lineWidth = 1.2;
  const top = { x: 14 + 17 * Math.cos(-Math.PI * 0.42), y: -2 + lift + 17 * Math.sin(-Math.PI * 0.42) };
  const bot = { x: 14 + 17 * Math.cos(Math.PI * 0.42), y: -2 + lift + 17 * Math.sin(Math.PI * 0.42) };
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(8, -2 + lift);
  ctx.lineTo(bot.x, bot.y);
  ctx.stroke();
  ctx.strokeStyle = '#d8c9a0'; // nocked arrow
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(6, -2 + lift);
  ctx.lineTo(30, -2 + lift);
  ctx.stroke();
  ctx.fillStyle = trim;
  ctx.fillRect(-14, -14 + lift, 5, 16); // quiver
}

function drawMageGear(ctx, unit, lift) {
  const hat = unit.classId === 'mage' ? '#5a3d8a' : '#33272e';
  ctx.fillStyle = hat; // tall pointed hat
  ctx.beginPath();
  ctx.moveTo(-11, -24 + lift);
  ctx.quadraticCurveTo(-2, -44 + lift, 8, -50 + lift);
  ctx.quadraticCurveTo(6, -36 + lift, 11, -24 + lift);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-13, -26 + lift, 26, 4);
  ctx.strokeStyle = '#5a4028'; // staff
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(15, 22 + lift);
  ctx.lineTo(19, -26 + lift);
  ctx.stroke();
  const orb = unit.classId === 'mage' ? '#ff9a3c' : '#b46ae0';
  ctx.fillStyle = orb;
  ctx.shadowColor = orb;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(19, -30 + lift, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff2d8';
  ctx.beginPath();
  ctx.arc(17, -32 + lift, 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawClericGear(ctx, lift) {
  ctx.strokeStyle = '#e8c96a'; // halo ring
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, -33 + lift, 10, 3.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#c9b896'; // hoodless hair cap
  ctx.beginPath();
  ctx.arc(0, -21 + lift, 9, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#e0a83c'; // sun emblem
  ctx.beginPath();
  ctx.arc(0, -4 + lift, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5a34'; // chime mace
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(12, 10 + lift);
  ctx.lineTo(20, -12 + lift);
  ctx.stroke();
  ctx.fillStyle = '#e8c96a';
  ctx.beginPath();
  ctx.moveTo(14, -10 + lift);
  ctx.quadraticCurveTo(20, -20 + lift, 26, -10 + lift);
  ctx.closePath();
  ctx.fill();
}

function drawRaiderGear(ctx, lift) {
  ctx.fillStyle = '#6b5a48'; // horned helm
  ctx.beginPath();
  ctx.arc(0, -20 + lift, 9.5, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#d8cbb2';
  ctx.lineWidth = 3.5;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 8, -24 + lift);
    ctx.quadraticCurveTo(dir * 17, -28 + lift, dir * 16, -36 + lift);
    ctx.stroke();
  }
  ctx.strokeStyle = '#7a5a34'; // axe haft
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(11, 12 + lift);
  ctx.lineTo(21, -16 + lift);
  ctx.stroke();
  ctx.fillStyle = '#aab4be'; // axe head
  ctx.beginPath();
  ctx.moveTo(21, -18 + lift);
  ctx.quadraticCurveTo(33, -14 + lift, 30, -2 + lift);
  ctx.quadraticCurveTo(24, -6 + lift, 20, -6 + lift);
  ctx.closePath();
  ctx.fill();
}

function drawBruteGear(ctx, lift) {
  ctx.fillStyle = '#4a3a2c'; // bare scalp + brow
  ctx.beginPath();
  ctx.arc(0, -22 + lift, 10, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#e8b98d'; // huge arms
  ctx.beginPath();
  ctx.ellipse(-17, 2 + lift, 7, 14, 0.3, 0, Math.PI * 2);
  ctx.ellipse(17, 2 + lift, 7, 14, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a4028'; // maul
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(14, 14 + lift);
  ctx.lineTo(27, -18 + lift);
  ctx.stroke();
  ctx.fillStyle = '#8d8474';
  ctx.save();
  ctx.translate(28, -22 + lift);
  ctx.rotate(0.5);
  ctx.fillRect(-7, -9, 15, 18);
  ctx.restore();
}

function drawProjectiles(ctx, state) {
  for (const p of state.projectiles) {
    const x = BOARD_X + p.x * TILE + TILE / 2;
    const y = BOARD_Y + p.y * TILE + TILE / 2 - 14 - Math.sin(p.t * Math.PI) * 26;
    if (p.kind === 'arrow') {
      const ang = Math.atan2(p.ty - p.sy, p.tx - p.sx);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.strokeStyle = '#e8dcc0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(13, 0);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(13, 0); ctx.lineTo(6, -3.5); ctx.lineTo(6, 3.5);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const color = p.kind === 'fire' ? '#ff8a30' : '#b46ae0';
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(x, y, p.kind === 'fire' ? 11 : 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff3d0';
      ctx.beginPath();
      ctx.arc(x - 3, y - 3, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    const alpha = Math.max(0, Math.min(1, f.t / 0.5));
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${f.big ? 30 : 21}px Georgia, serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,12,6,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
