// WORDMAZE — input.
// One job: turn keys and clicks into game actions. Arrow keys / WASD walk,
// clicking a tile next to the player walks there, Enter starts or advances,
// R restarts, M mutes. Nothing else is bound.

import { SCREEN_CLEAR, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, nextLevel, resetToTitle, startGame, step } from './state.js';
import { isMuted, playBump, playClear, playCollapse, playStep, playWin, setMuted } from './audio.js';

const MOVES = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

function afterStep(run, result) {
  if (result === 'moved') playStep(run.word.length);
  else if (result === 'collapsed') playCollapse();
  else if (result === 'blocked') playBump();
  else if (result === 'cleared') {
    if (run.screen === SCREEN_WIN) playWin();
    else playClear();
  }
}

export function bindInput(run, canvas) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'KeyM') {
      setMuted(!isMuted());
      return;
    }
    if (event.code === 'KeyR') {
      if (run.screen !== SCREEN_TITLE) resetToTitle(run);
      return;
    }
    if (event.code === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      if (run.screen === SCREEN_TITLE) startGame(run);
      else if (run.screen === SCREEN_CLEAR) nextLevel(run);
      else if (run.screen === SCREEN_OVER || run.screen === SCREEN_WIN) {
        resetToTitle(run);
        startGame(run);
      }
      return;
    }
    const move = MOVES[event.code];
    if (move && run.screen === SCREEN_PLAY) {
      event.preventDefault();
      afterStep(run, step(run, move[0], move[1]));
    }
  });

  canvas.addEventListener('click', (event) => {
    if (run.screen === SCREEN_TITLE) {
      startGame(run);
      return;
    }
    if (run.screen === SCREEN_CLEAR) {
      nextLevel(run);
      return;
    }
    if (run.screen === SCREEN_OVER || run.screen === SCREEN_WIN) {
      resetToTitle(run);
      startGame(run);
      return;
    }
    if (run.screen !== SCREEN_PLAY) return;
    // Which tile was clicked? The maze geometry lives in render's layout:
    // recompute it here from the same numbers (tile size + origin).
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;
    const maze = run.maze;
    const t = Math.min(84, Math.floor(Math.min(920, 610) / maze.size));
    const ox = 330 + (920 - t * maze.size) / 2;
    const oy = 86 + (610 - t * maze.size) / 2;
    const cx = Math.floor((px - ox) / t);
    const cy = Math.floor((py - oy) / t);
    if (cx < 0 || cy < 0 || cx >= maze.size || cy >= maze.size) return;
    const dx = cx - run.pos.x;
    const dy = cy - run.pos.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return;
    afterStep(run, step(run, dx, dy));
  });
}
