// input.js — mouse and keyboard, translated into game intents.
// main.js supplies the handlers; this module only knows about pixels,
// tiles and keys. Canvas coordinates are scaled so the game works at
// any window size.

import { VIEW_W, VIEW_H } from './config.js';
import { pixelToTile } from './render.js';

export function attachInput(canvas, state, handlers) {
  const toGameCoords = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (VIEW_W / rect.width),
      y: (event.clientY - rect.top) * (VIEW_H / rect.height),
    };
  };

  canvas.addEventListener('mousemove', (event) => {
    const pos = toGameCoords(event);
    state.mouse = pos;
    const tile = pixelToTile(pos.x, pos.y);
    if (tile) {
      state.hover = tile;
      state.cursor = tile;
    } else {
      state.hover = null;
    }
  });

  canvas.addEventListener('mouseleave', () => {
    state.hover = null;
    state.mouse = null;
  });

  canvas.addEventListener('click', (event) => {
    const pos = toGameCoords(event);
    state.mouse = pos;
    handlers.anyInput();
    const button = [...state.buttons].reverse().find((b) => b.enabled
      && pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
    if (button) {
      handlers.button(button.id);
      return;
    }
    const tile = pixelToTile(pos.x, pos.y);
    if (tile) handlers.tile(tile.x, tile.y);
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.key('escape');
  });

  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    const handled = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright',
      ' ', 'tab', 'enter'];
    if (handled.includes(k)) event.preventDefault();
    handlers.anyInput();
    if (k === 'arrowup') handlers.key('up');
    else if (k === 'arrowdown') handlers.key('down');
    else if (k === 'arrowleft') handlers.key('left');
    else if (k === 'arrowright') handlers.key('right');
    else if (k === 'd') handlers.key('danger');
    else if (k === 'enter' || k === ' ') handlers.key('confirm');
    else if (k === 'escape') handlers.key('escape');
    else if (k === 'tab') handlers.key('tab');
    else if (k === 'e') handlers.key('end-turn');
    else if (k === 'h') handlers.key('help');
    else if (k === 'm') handlers.key('mute');
    else if (k === 'p') handlers.key('pause');
    else if (k === '1') handlers.key('action-1');
    else if (k === '2') handlers.key('action-2');
    else if (k === '3') handlers.key('action-3');
    else if (k === '4') handlers.key('action-4');
  });
}
