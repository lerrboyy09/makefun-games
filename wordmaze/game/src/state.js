// WORDMAZE — the rules and the run.
// One job: hold the whole game state (screen, level, path, word, hearts,
// timer, score) and answer every move by the rules:
//   - every step must keep the word a prefix of a real word;
//   - a step that breaks every prefix collapses the path: lose a heart,
//     back to the start, word cleared;
//   - reach the exit with a complete word of at least the target length
//     and the level is cleared; anything else on the exit collapses too;
//   - the timer running out costs a heart and resets the path.

import { HEARTS_START, LEVELS, MAZE, POINTS_PER_LETTER, POINTS_PER_SECOND_LEFT, SHOT_SEED } from './config.js';
import { buildMaze, canStep, letterAt } from './maze.js';
import { isPrefix, isWord, nextLetters } from './words.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

export function newRun(seed = SHOT_SEED) {
  const run = {
    seed,
    screen: SCREEN_TITLE,
    levelIndex: 0,
    maze: null,
    pos: { x: 0, y: 0 },
    path: [{ x: 0, y: 0 }],
    word: '',
    hearts: HEARTS_START,
    score: 0,
    levelScore: 0,
    timeLeft: LEVELS[0].time,
    bestWord: '',
    message: '',
    messageKind: '',
    shakeUntil: 0,
    flashUntil: 0,
    clearInfo: null,
    moves: 0,
    collapses: 0,
    startedAt: 0,
  };
  loadLevel(run, 0);
  return run;
}

export function loadLevel(run, levelIndex) {
  const level = LEVELS[levelIndex];
  run.levelIndex = levelIndex;
  run.maze = buildMaze(level.size, run.seed, levelIndex, MAZE.minPath, MAZE.maxPath, MAZE.braid);
  run.pos = { x: run.maze.start.x, y: run.maze.start.y };
  run.path = [{ x: run.maze.start.x, y: run.maze.start.y }];
  run.word = letterAt(run.maze, run.maze.start.x, run.maze.start.y);
  run.timeLeft = level.time;
  run.message = `LEVEL ${levelIndex + 1} — ${level.name}`;
  run.messageKind = 'info';
}

export function startGame(run) {
  run.screen = SCREEN_PLAY;
  run.score = 0;
  run.hearts = HEARTS_START;
  run.bestWord = '';
  run.moves = 0;
  run.collapses = 0;
  run.startedAt = Date.now();
  loadLevel(run, 0);
  run.message = 'Walk the word to the exit!';
  run.messageKind = 'info';
}

/** The tiles the player may step to that keep the word a real prefix. */
export function validSteps(run) {
  const out = [];
  const allowed = nextLetters(run.word);
  for (const d of [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }]) {
    const to = { x: run.pos.x + d.dx, y: run.pos.y + d.dy };
    if (!canStep(run.maze, run.pos, to)) continue;
    const letter = letterAt(run.maze, to.x, to.y);
    const isExit = to.x === run.maze.exit.x && to.y === run.maze.exit.y;
    if (isExit) {
      // The exit only counts with a finished word of at least target length:
      // never glow it as a safe step unless it truly clears the level.
      if (isWord(run.word + letter) && run.word.length + 1 >= run.maze.target.length) out.push(to);
      continue;
    }
    if (allowed.has(letter)) out.push(to);
  }
  return out;
}

function collapse(run, why) {
  run.hearts -= 1;
  run.collapses += 1;
  run.message = why;
  run.messageKind = 'bad';
  run.shakeUntil = Date.now() + 350;
  run.flashUntil = Date.now() + 350;
  if (run.hearts <= 0) {
    run.screen = SCREEN_OVER;
    run.message = 'Out of hearts — the maze wins this time.';
    return 'over';
  }
  run.pos = { x: run.maze.start.x, y: run.maze.start.y };
  run.path = [{ x: run.maze.start.x, y: run.maze.start.y }];
  run.word = letterAt(run.maze, run.maze.start.x, run.maze.start.y);
  run.timeLeft = LEVELS[run.levelIndex].time;
  return 'collapsed';
}

/**
 * Try to step one tile. Returns 'moved' | 'collapsed' | 'cleared' | 'over' |
 * 'blocked' (a wall) | 'idle' (not playing).
 */
export function step(run, dx, dy) {
  if (run.screen !== SCREEN_PLAY) return 'idle';
  const to = { x: run.pos.x + dx, y: run.pos.y + dy };
  if (!canStep(run.maze, run.pos, to)) {
    run.message = 'A wall blocks that way.';
    run.messageKind = 'info';
    return 'blocked';
  }
  const letter = letterAt(run.maze, to.x, to.y);
  const nextWord = run.word + letter;
  const isExit = to.x === run.maze.exit.x && to.y === run.maze.exit.y;
  if (isExit) {
    if (isWord(nextWord) && nextWord.length >= run.maze.target.length) {
      run.pos = to;
      run.path.push(to);
      run.word = nextWord;
      run.moves += 1;
      return clearLevel(run);
    }
    return collapse(run, `"${nextWord}" is not a finished word — the path collapses!`);
  }
  if (!isPrefix(nextWord)) {
    return collapse(run, `"${nextWord}" starts no word — the path collapses!`);
  }
  run.pos = to;
  run.path.push(to);
  run.word = nextWord;
  run.moves += 1;
  run.message = isWord(nextWord)
    ? `"${nextWord}" is a word! Keep going — or reach the exit to bank it.`
    : `"${nextWord}"… still a real prefix. Keep walking.`;
  run.messageKind = 'good';
  return 'moved';
}

function clearLevel(run) {
  const level = LEVELS[run.levelIndex];
  const earned = run.word.length * POINTS_PER_LETTER + Math.ceil(run.timeLeft) * POINTS_PER_SECOND_LEFT;
  run.levelScore = earned;
  run.score += earned;
  if (run.word.length > run.bestWord.length) run.bestWord = run.word;
  run.clearInfo = {
    word: run.word,
    length: run.word.length,
    target: run.maze.target,
    earned,
    timeLeft: Math.ceil(run.timeLeft),
  };
  run.message = `LEVEL CLEAR — "${run.word}"! +${earned} points.`;
  run.messageKind = 'good';
  if (run.levelIndex + 1 >= LEVELS.length) {
    run.screen = SCREEN_WIN;
    return 'cleared';
  }
  run.screen = SCREEN_CLEAR;
  return 'cleared';
}

export function nextLevel(run) {
  loadLevel(run, run.levelIndex + 1);
  run.screen = SCREEN_PLAY;
}

/** Advance the clock by `dt` seconds; a timeout costs a heart. */
export function tick(run, dt) {
  if (run.screen !== SCREEN_PLAY) return;
  run.timeLeft -= dt;
  if (run.timeLeft <= 0) {
    run.timeLeft = 0;
    collapse(run, 'Time ran out — the path collapses!');
  }
}

/** Back to the title screen, fresh run, same mazes. */
export function resetToTitle(run) {
  const fresh = newRun(run.seed);
  Object.keys(run).forEach((k) => delete run[k]);
  Object.assign(run, fresh);
}
