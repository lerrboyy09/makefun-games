// WORDMAZE — everything the player sees.
// One job: draw the maze, the HUD, the word panel and the screens on one
// canvas, with feedback on every move (path glow, hint rings, shake and
// red flash on a collapse, celebration on a clear). All art is drawn here;
// no images, no fonts fetched, no network.

import { LEVELS, PALETTE, VIEW_H, VIEW_W } from './config.js';
import { letterAt } from './maze.js';
import { SCREEN_CLEAR, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, validSteps } from './state.js';
import { isWord } from './words.js';

const MAZE_X = 330;
const MAZE_Y = 86;
const MAZE_W = 920;
const MAZE_H = 610;

function tileSize(maze) {
  return Math.min(84, Math.floor(Math.min(MAZE_W, MAZE_H) / maze.size));
}

function mazeOrigin(maze) {
  const t = tileSize(maze);
  const w = t * maze.size;
  const h = t * maze.size;
  return { t, x: MAZE_X + (MAZE_W - w) / 2, y: MAZE_Y + (MAZE_H - h) / 2 };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hearts(run) {
  let out = '';
  for (let i = 0; i < 3; i += 1) out += i < run.hearts ? '♥' : '♡';
  return out;
}

function drawHud(ctx, run) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, 64, VIEW_W, 3);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WORDMAZE', 20, 34);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = 'bold 20px Georgia, serif';
  const level = LEVELS[run.levelIndex];
  ctx.fillText(`LEVEL ${run.levelIndex + 1}/3 — ${level.name}`, 250, 34);
  ctx.textAlign = 'right';
  ctx.fillStyle = run.hearts === 1 ? PALETTE.dangerSoft : PALETTE.cream;
  ctx.fillText(hearts(run), 880, 34);
  ctx.fillStyle = run.timeLeft <= 15 && run.screen === SCREEN_PLAY ? PALETTE.dangerSoft : PALETTE.cream;
  ctx.fillText(`⏱ ${Math.max(0, Math.ceil(run.timeLeft))}s`, 1000, 34);
  ctx.fillStyle = PALETTE.accentSoft;
  ctx.fillText(`SCORE ${run.score}`, 1260, 34);
}

function drawWordPanel(ctx, run) {
  const x = 16;
  const w = 296;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, 86, w, 300, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('YOUR WORD', x + 18, 116);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = 'bold 34px Georgia, serif';
  const word = run.word || '—';
  ctx.fillText(word, x + 18, 158, w - 36);
  const target = run.maze.target.length;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '16px Georgia, serif';
  ctx.fillText(`Target: ${target} letters to the exit`, x + 18, 188);
  // Progress dots: one per target letter, filled per letter walked.
  const dots = Math.max(target, run.word.length);
  for (let i = 0; i < dots; i += 1) {
    ctx.beginPath();
    ctx.arc(x + 26 + i * 20, 214, 7, 0, Math.PI * 2);
    ctx.fillStyle = i < run.word.length ? PALETTE.path : '#3a2f1a';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = isWord(run.word) ? PALETTE.pathSoft : PALETTE.cream;
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText(
    isWord(run.word) ? `"${run.word}" is a real word — bank it at the exit!` : 'Every step must keep a real word alive.',
    x + 18,
    248,
    w - 36,
  );
  // Message line, coloured by kind.
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle =
    run.messageKind === 'bad' ? PALETTE.dangerSoft : run.messageKind === 'good' ? PALETTE.pathSoft : PALETTE.cream;
  wrapText(ctx, run.message, x + 18, 282, w - 36, 19);

  // Rules card.
  const ry = 392;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, ry, w, 304, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('HOW TO PLAY', x + 18, ry + 28);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = '14px Georgia, serif';
  const rules = [
    '• The word IS the maze. Walk it letter by letter.',
    '• Every step must keep a real English word alive.',
    '• A wrong letter collapses the path: −1 heart, back to START.',
    '• Green rings mark steps that keep a word alive.',
    '• Reach EXIT with a finished word of target length.',
    '• 3 hearts · 3 levels · arrows / WASD / click to walk.',
  ];
  let y = ry + 52;
  for (const line of rules) {
    y = wrapText(ctx, line, x + 18, y, w - 36, 18);
    y += 6;
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line !== '') ctx.fillText(line, x, yy);
  return yy + lineHeight;
}

function drawMaze(ctx, run) {
  const maze = run.maze;
  const { t, x: ox, y: oy } = mazeOrigin(maze);
  const now = Date.now();
  const shaking = now < run.shakeUntil;
  ctx.save();
  if (shaking) ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
  const pathSet = new Set(run.path.map((c) => `${c.x},${c.y}`));
  const hintSet = new Set(validSteps(run).map((c) => `${c.x},${c.y}`));
  for (let y = 0; y < maze.size; y += 1) {
    for (let x = 0; x < maze.size; x += 1) {
      const px = ox + x * t;
      const py = oy + y * t;
      const isStart = x === maze.start.x && y === maze.start.y;
      const isExit = x === maze.exit.x && y === maze.exit.y;
      const onPath = pathSet.has(`${x},${y}`);
      const isHere = run.pos.x === x && run.pos.y === y;
      ctx.fillStyle = isExit ? PALETTE.exitSoft : isStart ? PALETTE.startSoft : onPath ? PALETTE.pathSoft : PALETTE.tile;
      roundRect(ctx, px + 2, py + 2, t - 4, t - 4, 8);
      ctx.fill();
      if (isHere) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 4;
        ctx.stroke();
      } else if (hintSet.has(`${x},${y}`) && run.screen === SCREEN_PLAY) {
        ctx.strokeStyle = PALETTE.hintRing;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        ctx.strokeStyle = PALETTE.tileEdge;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = isExit ? '#7f2d00' : isStart ? '#0b3d66' : PALETTE.ink;
      ctx.font = `bold ${Math.floor(t * 0.52)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letterAt(maze, x, y), px + t / 2, py + t / 2 + 1);
      if (isStart) {
        ctx.font = `bold ${Math.floor(t * 0.16)}px Georgia, serif`;
        ctx.fillStyle = '#0b3d66';
        ctx.fillText('START', px + t / 2, py + t - 9);
      }
      if (isExit) {
        ctx.font = `bold ${Math.floor(t * 0.16)}px Georgia, serif`;
        ctx.fillStyle = '#7f2d00';
        ctx.fillText('EXIT', px + t / 2, py + t - 9);
      }
    }
  }
  // Walls: thick bars between cells with no passage, plus the outer border.
  // They are drawn wide and dark so the grid reads as a maze, not a grid.
  ctx.strokeStyle = '#241708';
  ctx.lineCap = 'square';
  const wallW = Math.max(7, Math.floor(t * 0.16));
  ctx.lineWidth = wallW;
  const edge = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  for (let y = 0; y < maze.size; y += 1) {
    for (let x = 0; x < maze.size; x += 1) {
      const px = ox + x * t;
      const py = oy + y * t;
      if (x + 1 < maze.size && !maze.open.has(`${x},${y}>${x + 1},${y}`)) edge(px + t, py, px + t, py + t);
      if (y + 1 < maze.size && !maze.open.has(`${x},${y}>${x},${y + 1}`)) edge(px, py + t, px + t, py + t);
    }
  }
  ctx.lineWidth = wallW + 2;
  edge(ox, oy, ox + t * maze.size, oy);
  edge(ox, oy + t * maze.size, ox + t * maze.size, oy + t * maze.size);
  edge(ox, oy, ox, oy + t * maze.size);
  edge(ox + t * maze.size, oy, ox + t * maze.size, oy + t * maze.size);
  ctx.restore();
  if (now < run.flashUntil) {
    ctx.fillStyle = 'rgba(224, 49, 49, 0.18)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // Level banner under the maze.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'italic 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `Level ${run.levelIndex + 1} — ${LEVELS[run.levelIndex].name} · ${LEVELS[run.levelIndex].hint}`,
    MAZE_X + MAZE_W / 2,
    VIEW_H - 12,
  );
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(10, 7, 2, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 760;
  const h = 120 + lines.length * 34;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accent;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(title, VIEW_W / 2, y + 72);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = '21px Georgia, serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 122 + i * 34));
}

function drawTitle(ctx, run) {
  drawMaze(ctx, run);
  ctx.fillStyle = 'rgba(10, 7, 2, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 860;
  const h = 500;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('WORDMAZE', VIEW_W / 2, y + 92);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('Words you can walk through.', VIEW_W / 2, y + 134);
  ctx.font = '20px Georgia, serif';
  const lines = [
    'The word IS the maze. Every step adds a letter —',
    'and every step must keep a real English word alive.',
    'Step on a letter that breaks every word and the path',
    'collapses: you lose a heart and start the level over.',
    'Reach the EXIT with a finished word of the target',
    'length. Green rings mark steps that keep a word alive.',
    '3 levels · 3 hearts · one word per maze.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 182 + i * 30));
  ctx.fillStyle = PALETTE.accentSoft;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('Press ENTER or click START — arrows / WASD / click to walk', VIEW_W / 2, y + 432);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '16px Georgia, serif';
  ctx.fillText('R restarts · M mutes the sounds', VIEW_W / 2, y + 466);
}

export function draw(ctx, run) {
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Warm glow behind the maze.
  const glow = ctx.createRadialGradient(790, 400, 60, 790, 400, 520);
  glow.addColorStop(0, PALETTE.bgGlow);
  glow.addColorStop(1, 'rgba(23, 18, 8, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHud(ctx, run);
  drawWordPanel(ctx, run);
  if (run.screen === SCREEN_TITLE) {
    drawTitle(ctx, run);
    return;
  }
  drawMaze(ctx, run);
  if (run.screen === SCREEN_CLEAR && run.clearInfo) {
    const info = run.clearInfo;
    overlay(ctx, 'LEVEL CLEAR!', [
      `"${info.word}" — ${info.length} letters (target ${info.target})`,
      `+${info.earned} points · ${info.timeLeft}s left on the clock`,
      'Press ENTER for the next maze',
    ], PALETTE.path);
  } else if (run.screen === SCREEN_OVER) {
    overlay(ctx, 'GAME OVER', [
      `The maze wins this time. Score: ${run.score}`,
      run.bestWord ? `Best word walked: "${run.bestWord}"` : 'No word reached the exit.',
      'Press ENTER to try again',
    ], PALETTE.danger);
  } else if (run.screen === SCREEN_WIN) {
    overlay(ctx, 'YOU SOLVED ALL THREE MAZES!', [
      `Final score: ${run.score} · Best word: "${run.bestWord}"`,
      'Three words walked, three exits reached.',
      'Press ENTER to play again',
    ], PALETTE.accent);
  }
}
