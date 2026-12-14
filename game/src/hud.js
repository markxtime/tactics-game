// hud.js — everything around the battlefield: top bar, the side panel
// (objective, turn order, unit card, combat forecast, action buttons,
// battle log), and the full-screen states (title, mission intro,
// victory, defeat, help, pause). layoutButtons is the single source
// of truth for clickable rectangles; input.js hit-tests the same list.

import { VIEW_W, VIEW_H, PANEL_X, PANEL_W, TEAM, PALETTE, ABILITIES } from './config.js';
import { unitAt, terrainAt } from './board.js';
import { drawUnitFigure, roundRect } from './render.js';
import { isMuted } from './audio.js';

const PX = PANEL_X + 16;
const PW = PANEL_W - 32;

export function layoutButtons(state) {
  const buttons = [];
  const add = (id, label, x, y, w, h, opts = {}) =>
    buttons.push({ id, label, x, y, w, h, enabled: opts.enabled !== false, primary: !!opts.primary });

  if (state.helpOpen) {
    add('close-help', 'Back to Battle', VIEW_W / 2 - 130, 612, 260, 48, { primary: true });
    return buttons;
  }
  if (state.pauseOpen) {
    add('resume', 'Resume', VIEW_W / 2 - 140, 300, 280, 50, { primary: true });
    add('restart', 'Restart Mission', VIEW_W / 2 - 140, 362, 280, 50);
    add('mute', isMuted() ? 'Sound: Off' : 'Sound: On', VIEW_W / 2 - 140, 424, 280, 50);
    add('title', 'Abandon to Title', VIEW_W / 2 - 140, 486, 280, 50);
    return buttons;
  }
  switch (state.screen) {
    case 'title':
      add('start', '▶  Start Campaign', VIEW_W / 2 - 170, 468, 340, 56, { primary: true });
      add('help', 'How to Play', VIEW_W / 2 - 170, 536, 340, 48);
      return buttons;
    case 'intro':
      add('begin', '⚑  Begin Battle', VIEW_W / 2 - 170, 524, 340, 56, { primary: true });
      add('title', 'Back', VIEW_W / 2 - 90, 592, 180, 42);
      return buttons;
    case 'victory':
      add('next', state.missionIndex >= 2 ? '⚑  Claim the Vale' : 'Next Mission  ▶',
        VIEW_W / 2 - 170, 548, 340, 56, { primary: true });
      return buttons;
    case 'defeat':
      add('retry', 'Retry Mission', VIEW_W / 2 - 170, 500, 340, 56, { primary: true });
      add('title', 'Back to Title', VIEW_W / 2 - 170, 568, 340, 48);
      return buttons;
    case 'campaign':
      add('again', 'Play Again', VIEW_W / 2 - 170, 540, 340, 56, { primary: true });
      return buttons;
    default:
      break;
  }
  // Battle panel buttons.
  if (state.phase !== 'player' || state.busy) return buttons;
  const m = state.menu;
  if (state.mode === 'menu' || state.mode === 'target') {
    const bw = (PW - 10) / 2;
    let i = 0;
    const slot = (id, label, opts) => {
      const x = PX + (i % 2) * (bw + 10);
      const y = 474 + Math.floor(i / 2) * 54;
      add(id, label, x, y, bw, 46, opts);
      i++;
    };
    slot('attack', '⚔ Attack', { enabled: m.canAttack, primary: state.mode === 'target' && m.targetKind === 'attack' });
    if (m.abilityLabel) {
      slot('ability', `✦ ${m.abilityLabel}`, {
        enabled: m.canAbility,
        primary: state.mode === 'target' && m.targetKind === 'ability',
      });
    }
    if (m.canSeize) slot('seize', '🔔 Seize Shrine', { primary: true });
    slot('wait', 'Wait', {});
    if (m.canUndo) slot('undo', '↩ Undo Move', {});
  } else {
    add('end-turn', 'End Turn  ⏎', PX, 474, PW, 52, { primary: true });
    const bw = (PW - 10) / 2;
    add('danger', state.dangerOn ? 'Danger: On' : 'Danger: Off', PX, 536, bw, 42);
    add('help', 'Help (H)', PX + bw + 10, 536, bw, 42);
  }
  return buttons;
}

export function drawHud(ctx, state) {
  drawTopBar(ctx, state);
  drawPanel(ctx, state);
  // Overlay screens draw their own buttons; only the battle panel's
  // buttons belong to the HUD layer.
  if (state.screen === 'battle' && !state.helpOpen && !state.pauseOpen) {
    for (const b of state.buttons) drawButton(ctx, b, state);
  }
  if (state.banner) drawBanner(ctx, state);
}

function drawTopBar(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, 56);
  grad.addColorStop(0, '#33241a');
  grad.addColorStop(1, '#241a12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, 56);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('⚑ ASHEN BANNER', 18, 37);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.mission ? state.mission.name : '', 620, 36);
  // Turn + phase pill
  const phaseText = state.phase === 'player' ? 'YOUR TURN' : 'ENEMY TURN';
  ctx.font = 'bold 15px Georgia, serif';
  const label = `Turn ${state.turn} · ${phaseText}`;
  const w = ctx.measureText(label).width + 34;
  ctx.fillStyle = state.phase === 'player' ? '#2c5a8a' : '#8a3324';
  roundRect(ctx, VIEW_W - w - 16, 11, w, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText(label, VIEW_W - w / 2 - 16, 34);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, 56.5);
  ctx.lineTo(VIEW_W, 56.5);
  ctx.stroke();
}

function panelBox(ctx, y, h, title) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, PANEL_X + 8, y, PANEL_W - 16, h, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, PX, y + 19);
  }
}

function drawPanel(ctx, state) {
  ctx.fillStyle = '#1d140d';
  ctx.fillRect(PANEL_X, 56, PANEL_W, VIEW_H - 56);
  // Objective
  panelBox(ctx, 64, 62, 'OBJECTIVE');
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '15px Georgia, serif';
  wrapText(ctx, state.mission.objective, PX, 102, PW, 19, 2);
  // Turn order
  panelBox(ctx, 132, 58, 'TURN ORDER');
  drawTurnOrder(ctx, state, 158);
  // Unit card
  panelBox(ctx, 196, 196, null);
  drawUnitCard(ctx, state, 196);
  // Forecast or prompt
  panelBox(ctx, 398, 68, null);
  if (state.forecast) drawForecast(ctx, state, 398);
  else drawPrompt(ctx, state, 398);
  // Battle log
  panelBox(ctx, 592, 82, 'BATTLE LOG');
  ctx.font = '13.5px Georgia, serif';
  ctx.fillStyle = PALETTE.dim;
  ctx.textAlign = 'left';
  state.log.slice(-3).forEach((line, i) => {
    ctx.fillStyle = i === state.log.slice(-3).length - 1 ? PALETTE.ink : PALETTE.dim;
    ctx.fillText(truncate(ctx, line, PW), PX, 632 + i * 18);
  });
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '12.5px Georgia, serif';
  ctx.fillText('Click: select / move / attack · Tab: next unit · E: end turn', PX, 694);
  ctx.fillText('Arrows + Enter: cursor · D: danger · H: help · M: mute · Esc: pause', PX, 712);
}

function drawTurnOrder(ctx, state, y) {
  const players = state.units.filter((u) => u.alive && u.team === TEAM.PLAYER);
  const enemies = state.units.filter((u) => u.alive && u.team === TEAM.ENEMY);
  const pill = (x, label, active, color) => {
    ctx.font = 'bold 14px Georgia, serif';
    const w = ctx.measureText(label).width + 26;
    ctx.fillStyle = active ? color : '#33271a';
    roundRect(ctx, x, y, w, 26, 13);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.fillStyle = active ? '#fff' : PALETTE.dim;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + 18);
    return x + w;
  };
  let x = PX;
  x = pill(x, `⚑ Your squad (${players.length})`, state.phase === 'player', '#2c5a8a');
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('→', x + 14, y + 19);
  pill(x + 28, `Ashen force (${enemies.length})`, state.phase === 'enemy', '#8a3324');
}

function focusUnit(state) {
  if (state.hover) {
    const u = unitAt(state.units, state.hover.x, state.hover.y);
    if (u) return u;
  }
  return state.selected;
}

function drawUnitCard(ctx, state, y) {
  const unit = focusUnit(state);
  if (!unit) {
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '16px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Select a unit of the banner.', PX, y + 44);
    ctx.font = '14px Georgia, serif';
    ctx.fillStyle = PALETTE.faint;
    wrapText(ctx, 'Blue tiles are movement, red tiles are weapon range. '
      + 'Hover an enemy to preview hit, damage and counterattack before you commit.',
    PX, y + 72, PW, 20, 5);
    return;
  }
  // Portrait
  ctx.fillStyle = unit.team === TEAM.PLAYER ? '#22344a' : '#452219';
  roundRect(ctx, PX, y + 12, 92, 108, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  drawUnitFigure(ctx, unit, PX + 46, y + 74, 1.45);
  const tx = PX + 106;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(unit.name, tx, y + 36);
  ctx.fillStyle = unit.team === TEAM.PLAYER ? '#9fc6ee' : '#f0b9a4';
  ctx.font = '14.5px Georgia, serif';
  ctx.fillText(`${unit.title} · ${unit.weapon}`, tx, y + 57);
  // HP bar
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(tx, y + 66, 200, 13);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#62c95e' : frac > 0.25 ? '#e0a83c' : '#d84a35';
  ctx.fillRect(tx + 1, y + 67, 198 * frac, 11);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11.5px Georgia, serif';
  ctx.fillText(`HP ${unit.hp} / ${unit.maxHp}`, tx + 6, y + 76.5);
  // Stat grid
  const stats = [
    ['ATK', unit.atk], ['DEF', unit.def + (unit.guarding ? 4 : 0)],
    ['MOV', unit.move], ['RNG', unit.range[0] === unit.range[1]
      ? `${unit.range[0]}` : `${unit.range[0]}–${unit.range[1]}`],
  ];
  stats.forEach(([label, value], i) => {
    const sx = tx + (i % 2) * 104;
    const sy = y + 102 + Math.floor(i / 2) * 24;
    ctx.fillStyle = PALETTE.faint;
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText(label, sx, sy);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(`${value}`, sx + 40, sy + 1);
  });
  // Ability + terrain line
  const ground = terrainAt(state.board, unit.x, unit.y);
  ctx.font = '14px Georgia, serif';
  ctx.fillStyle = PALETTE.gold;
  let abilityLine = 'No special ability';
  if (unit.ability) {
    const a = ABILITIES[unit.ability];
    abilityLine = `✦ ${a.name}${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ' — ready'}`;
  }
  ctx.fillText(abilityLine, PX, y + 146);
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(terrainLine(ground), PX, y + 167);
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '13px Georgia, serif';
  wrapText(ctx, unit.blurb, PX, y + 186, PW, 16, 1);
}

function terrainLine(ground) {
  const bits = [];
  if (ground.cover) bits.push(`+${ground.cover} evade`);
  if (ground.defBonus) bits.push(`+${ground.defBonus} DEF`);
  if (ground.hitBonus) bits.push(`+${ground.hitBonus} hit`);
  if (ground.heal) bits.push(`heals ${ground.heal}/turn`);
  return `Standing on ${ground.name}${bits.length ? ` (${bits.join(', ')})` : ''}`;
}

function drawForecast(ctx, state, y) {
  const f = state.forecast;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('COMBAT FORECAST', PX, y + 19);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 16.5px Georgia, serif';
  ctx.fillText(`${f.attacker.name}  →  ${f.defender.name}`, PX, y + 42);
  ctx.font = '15.5px Georgia, serif';
  const s = f.result.strike;
  ctx.fillStyle = s.hit >= 75 ? '#9fe89a' : s.hit >= 50 ? '#f2d38a' : '#f09a8a';
  ctx.fillText(`Hit ${s.hit}%`, PX, y + 62);
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText(`Damage ${s.damage}`, PX + 104, y + 62);
  ctx.fillText(`Crit ${s.crit}%`, PX + 224, y + 62);
  if (f.result.lethal) {
    ctx.fillStyle = '#d84a35';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText('LETHAL', PX + 312, y + 62);
  }
  // Counter line is folded into the title row's right side when present.
  if (f.result.counter) {
    ctx.fillStyle = '#f0b9a4';
    ctx.font = '13.5px Georgia, serif';
    ctx.textAlign = 'right';
    const c = f.result.counter;
    ctx.fillText(`Counter: ${c.hit}% · ${c.damage} dmg`, PX + PW, y + 19);
    ctx.textAlign = 'left';
  }
}

function drawPrompt(ctx, state, y) {
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText(state.phase === 'enemy' ? 'ENEMY TURN' : 'ORDERS', PX, y + 19);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '15.5px Georgia, serif';
  wrapText(ctx, state.prompt || '', PX, y + 43, PW, 20, 2);
}

export function drawButton(ctx, b, state) {
  const hovered = state.mouse && state.mouse.x >= b.x && state.mouse.x <= b.x + b.w
    && state.mouse.y >= b.y && state.mouse.y <= b.y + b.h;
  ctx.save();
  if (!b.enabled) ctx.globalAlpha = 0.42;
  const grad = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  if (b.primary) {
    grad.addColorStop(0, hovered ? '#a86f24' : '#8a5a1c');
    grad.addColorStop(1, hovered ? '#8a5a1c' : '#6e4714');
  } else {
    grad.addColorStop(0, hovered ? '#4a3823' : '#3a2b1a');
    grad.addColorStop(1, hovered ? '#3a2b1a' : '#2c2013');
  }
  ctx.fillStyle = grad;
  roundRect(ctx, b.x, b.y, b.w, b.h, 8);
  ctx.fill();
  ctx.strokeStyle = b.primary ? '#e8c96a' : PALETTE.panelEdge;
  ctx.lineWidth = b.primary ? 1.8 : 1.2;
  ctx.stroke();
  ctx.fillStyle = '#fff6e0';
  ctx.font = `bold ${b.h >= 52 ? 19 : 16}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 6);
  ctx.restore();
}

function drawBanner(ctx, state) {
  const b = state.banner;
  const t = b.t / b.dur;
  const alpha = t < 0.18 ? t / 0.18 : t > 0.78 ? (1 - t) / 0.22 : 1;
  const slide = (1 - Math.min(1, t / 0.18)) * -40;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const w = 560;
  const x = 424 - w / 2 + slide;
  const y = 300;
  ctx.fillStyle = b.color || 'rgba(44,90,138,0.94)';
  roundRect(ctx, x, y, w, 92, 10);
  ctx.fill();
  ctx.strokeStyle = '#e8c96a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fff6e0';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(b.title, x + w / 2, y + 46);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = '#f3e6cf';
  ctx.fillText(b.sub || '', x + w / 2, y + 72);
  ctx.restore();
}

// ---- Full-screen states -------------------------------------------------

export function drawScreen(ctx, state) {
  if (state.screen === 'battle' && !state.helpOpen && !state.pauseOpen) return;
  if (state.screen === 'title') return drawTitle(ctx, state);
  if (state.screen === 'intro') return drawIntro(ctx, state);
  if (state.screen === 'victory') return drawVictory(ctx, state);
  if (state.screen === 'defeat') return drawDefeat(ctx, state);
  if (state.screen === 'campaign') return drawCampaign(ctx, state);
  if (state.helpOpen) return drawHelp(ctx, state);
  if (state.pauseOpen) return drawPause(ctx, state);
}

function dim(ctx, alpha = 0.72) {
  ctx.fillStyle = `rgba(12,8,5,${alpha})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function parchment(ctx, x, y, w, h) {
  ctx.fillStyle = '#2a1e12';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(224,168,60,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x + 8, y + 8, w - 16, h - 16, 10);
  ctx.stroke();
}

function drawTitle(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(16,10,6,0.88)');
  grad.addColorStop(0.55, 'rgba(16,10,6,0.62)');
  grad.addColorStop(1, 'rgba(16,10,6,0.9)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 84px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 18;
  ctx.fillText('ASHEN BANNER', VIEW_W / 2, 168);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'italic 25px Georgia, serif';
  ctx.fillText('Tactics of the Ember Vale', VIEW_W / 2, 208);
  ctx.font = '17.5px Georgia, serif';
  ctx.fillStyle = PALETTE.dim;
  const lines = [
    'Five sworn blades against the Ashen warband. Three battles:',
    'a river ford, a chained shrine, and the Captain himself.',
    'Positioning is armour. Terrain is a weapon. Every strike is previewed.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 252 + i * 26));
  // The squad, in silhouette
  const squad = ['knight', 'lancer', 'archer', 'mage', 'cleric'];
  const names = ['Bram', 'Sella', 'Wren', 'Odric', 'Miren'];
  squad.forEach((classId, i) => {
    const x = VIEW_W / 2 + (i - 2) * 128;
    ctx.fillStyle = 'rgba(36,26,18,0.85)';
    roundRect(ctx, x - 52, 336, 104, 104, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    drawUnitFigure(ctx, { classId, team: TEAM.PLAYER, facing: 1 }, x, 390, 1.3);
    ctx.fillStyle = 'rgba(20,14,8,0.85)';
    roundRect(ctx, x - 34, 420, 68, 17, 5);
    ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(names[i], x, 433);
  });
  for (const b of state.buttons) drawButton(ctx, b, state);
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '14px Georgia, serif';
  ctx.fillText('Mouse or keyboard · Tab cycles units · E ends turn · H help · M mute', VIEW_W / 2, 632);
}

function drawIntro(ctx, state) {
  dim(ctx, 0.66);
  parchment(ctx, 290, 96, 700, 540);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 34px Georgia, serif';
  wrapText(ctx, state.mission.name, VIEW_W / 2, 168, 620, 40, 2, true);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '19px Georgia, serif';
  state.mission.intro.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 252 + i * 30));
  ctx.fillStyle = '#9fc6ee';
  ctx.font = 'bold 18px Georgia, serif';
  wrapText(ctx, `Objective: ${state.mission.objective}`, VIEW_W / 2, 372, 600, 25, 2, true);
  const enemies = state.units.filter((u) => u.team === TEAM.ENEMY).length;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '16px Georgia, serif';
  ctx.fillText(`Your squad of 5 faces ${enemies} Ashen fighters · Par ${state.mission.par} turns`, VIEW_W / 2, 448);
  ctx.fillText('Fallen heroes return next mission at half health, at a score cost.', VIEW_W / 2, 476);
  for (const b of state.buttons) drawButton(ctx, b, state);
}

function drawVictory(ctx, state) {
  dim(ctx, 0.62);
  parchment(ctx, 340, 84, 600, 556);
  const r = state.result;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('⚑ VICTORY', VIEW_W / 2, 160);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '19px Georgia, serif';
  ctx.fillText(r.headline, VIEW_W / 2, 196);
  // Rank medallion
  ctx.fillStyle = '#8a5a1c';
  ctx.beginPath();
  ctx.arc(VIEW_W / 2, 292, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8c96a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#fff6e0';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.fillText(r.rank, VIEW_W / 2, 318);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('TACTICIAN RANK', VIEW_W / 2, 376);
  const rows = [
    ['Turns taken', `${r.turns}  (par ${state.mission.par})`],
    ['Enemies defeated', `${r.kills}`],
    ['Heroes fallen', `${r.fallen}`],
    ['Score', `${r.score}`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 420 + i * 32;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '17px Georgia, serif';
    ctx.fillText(label, VIEW_W / 2 - 190, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(value, VIEW_W / 2 + 190, y);
  });
  for (const b of state.buttons) drawButton(ctx, b, state);
}

function drawDefeat(ctx, state) {
  dim(ctx, 0.74);
  parchment(ctx, 340, 130, 600, 520);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d84a35';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('THE BANNER FALLS', VIEW_W / 2, 226);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '19px Georgia, serif';
  wrapText(ctx, state.result.headline, VIEW_W / 2, 282, 500, 27, 3, true);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '16.5px Georgia, serif';
  ctx.fillText('Hold the pinewoods. Shield the mage. Preview every strike.', VIEW_W / 2, 408);
  ctx.fillText('The vale remembers those who try again.', VIEW_W / 2, 438);
  for (const b of state.buttons) drawButton(ctx, b, state);
}

function drawCampaign(ctx, state) {
  dim(ctx, 0.66);
  parchment(ctx, 290, 84, 700, 556);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('⚑ THE VALE IS FREE', VIEW_W / 2, 172);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '19px Georgia, serif';
  const lines = [
    'The Captain is ash, the Ninth Bell rings over the ford,',
    'and five names are carved into the shrine door:',
    'Bram, Sella, Wren, Odric and Miren — the Ashen Banner.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 228 + i * 30));
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`Campaign score: ${state.campaignScore}`, VIEW_W / 2, 368);
  ctx.font = '16.5px Georgia, serif';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(`Total turns ${state.campaignTurns} · Heroes fallen ${state.campaignFallen}`, VIEW_W / 2, 402);
  const squad = ['knight', 'lancer', 'archer', 'mage', 'cleric'];
  squad.forEach((classId, i) => {
    const x = VIEW_W / 2 + (i - 2) * 104;
    drawUnitFigure(ctx, { classId, team: TEAM.PLAYER, facing: 1 }, x, 478, 1.25);
  });
  for (const b of state.buttons) drawButton(ctx, b, state);
}

function drawHelp(ctx, state) {
  dim(ctx, 0.8);
  parchment(ctx, 140, 56, 1000, 608);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('HOW TO COMMAND THE BANNER', VIEW_W / 2, 118);
  const col = (x, title, lines) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fc6ee';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(title, x, 166);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '15.5px Georgia, serif';
    lines.forEach((line, i) => ctx.fillText(line, x, 196 + i * 25));
  };
  col(196, 'YOUR TURN', [
    'Click a hero — blue tiles are movement,',
    'red tiles are weapon range.',
    'Click a blue tile to move (path previewed),',
    'then Attack, use an Ability, or Wait.',
    'Hover any enemy for the combat forecast:',
    'hit %, damage, crit and their counterattack.',
    'Esc undoes a move before you act.',
    'Tab cycles heroes · E ends the turn.',
    'D toggles the enemy danger overlay.',
  ]);
  col(690, 'TERRAIN & ABILITIES', [
    'Pinewood: +20 evade, +1 DEF (costs 2).',
    'High Hill: +15 hit, +10 evade (costs 2).',
    'Old Fort / Shrine: DEF, evade, healing.',
    'River and ruined walls block movement;',
    'walls also block arrows and spells.',
    '✦ Shield Wall, Charge, Piercing Shot,',
    '  Fireball (3x3 splash), Mend (heal 12).',
    'Archers cannot shoot adjacent foes —',
    'keep a screen in front of them!',
  ]);
  for (const b of state.buttons) drawButton(ctx, b, state);
}

function drawPause(ctx, state) {
  dim(ctx, 0.72);
  parchment(ctx, 440, 170, 400, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 38px Georgia, serif';
  ctx.fillText('PAUSED', VIEW_W / 2, 248);
  for (const b of state.buttons) drawButton(ctx, b, state);
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines, centered = false) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  ctx.textAlign = centered ? 'center' : 'left';
  lines.slice(0, maxLines).forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return Math.min(lines.length, maxLines);
}

function truncate(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out}…`;
}
