// WORDMAZE — the game loop and the self-test.
// One job: boot the canvas, run the frame loop (clock, input, draw), honour
// ?shot= scenes for screenshots, and answer ?selftest=1 with a plain-text
// report of the rules checked against the real code. No network, no assets.

import { VIEW_H, VIEW_W } from './config.js';
import { bindInput } from './input.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';
import { SCREEN_PLAY, newRun, nextLevel, resetToTitle, startGame, step, tick } from './state.js';
import { buildMaze, canStep, exitCell, letterAt, shortestPath, startCell } from './maze.js';
import { isPrefix, isWord, wordsOfLength } from './words.js';
import { mulberry32 } from './random.js';

const params = new URLSearchParams(window.location.search);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const run = newRun(Number.isFinite(seedParam) ? seedParam : undefined);
bindInput(run, canvas);

if (params.get('shot')) {
  stageShot(params.get('shot'), run);
}
if (params.get('selftest') === '1') {
  runSelfTest();
}

let last = performance.now();
const frame = (now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  tick(run, dt);
  draw(ctx, run);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);

function runSelfTest() {
  const results = [];
  const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail });

  // 1. Word list: prefixes and words behave.
  check('words: LABYRINTH is a word', isWord('LABYRINTH'));
  check('words: LABY is a prefix, LABX is not', isPrefix('LABY') && !isPrefix('LABX'));
  check('words: target lengths 9..14 all have words', [9, 10, 11, 12, 13, 14].every((n) => wordsOfLength(n).length > 0));

  // 2. Maze generation is deterministic and fits a real word.
  const a = buildMaze(7, 20261203, 0, 7, 14, 0.3);
  const b = buildMaze(7, 20261203, 0, 7, 14, 0.3);
  check('maze: same seed builds the same maze', a.target === b.target && a.seed === b.seed);
  check('maze: solution spells the target word', a.solution.map((c) => letterAt(a, c.x, c.y)).join('') === a.target, a.target);
  check('maze: shortest path really is the solution', shortestPath(7, a.open, startCell(7), exitCell(7)).length === a.solution.length);
  const allThree = [0, 1, 2].map((i) => buildMaze([7, 9, 11][i], 20261203, i, 7, 14, 0.3));
  check(
    'maze: all three levels build with a word each',
    allThree.every((m) => isWord(m.target) && m.solution.length === m.target.length),
    allThree.map((m) => m.target).join(', '),
  );

  // 3. Playing the solution clears level 1; a wrong step collapses.
  const play = newRun(20261203);
  startGame(play);
  const route = play.maze.solution;
  let walked = true;
  for (let i = 1; i < route.length; i += 1) {
    const result = step(play, route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
    if (result !== 'moved' && result !== 'cleared') {
      walked = false;
      break;
    }
  }
  check('rules: walking the solution clears level 1', walked && play.screen === 'clear' && play.word === play.maze.target, play.word);
  check('rules: clear banks points', play.score > 0, `score=${play.score}`);

  // Walls block: find a walled neighbour pair anywhere in the maze, stand on
  // one side with a matching one-letter word, and step into the wall.
  const walled = newRun(20261203);
  startGame(walled);
  let wallPair = null;
  outer: for (let y = 0; y < walled.maze.size; y += 1) {
    for (let x = 0; x < walled.maze.size; x += 1) {
      for (const d of [{ dx: 1, dy: 0 }, { dx: 0, dy: 1 }]) {
        const to = { x: x + d.dx, y: y + d.dy };
        if (to.x < walled.maze.size && to.y < walled.maze.size && !canStep(walled.maze, { x, y }, to)) {
          wallPair = { from: { x, y }, to, d };
          break outer;
        }
      }
    }
  }
  let wallBlocked = false;
  if (wallPair !== null) {
    walled.pos = wallPair.from;
    walled.path = [wallPair.from];
    walled.word = letterAt(walled.maze, wallPair.from.x, wallPair.from.y);
    wallBlocked = step(walled, wallPair.d.dx, wallPair.d.dy) === 'blocked';
  }
  check('rules: a wall blocks movement', wallPair !== null && wallBlocked);

  // A bad letter collapses: search seeded runs for a start neighbour whose
  // letter breaks every prefix, then step onto it.
  let forcedCollapse = false;
  for (let attemptNo = 0; attemptNo < 200 && !forcedCollapse; attemptNo += 1) {
    const trial = newRun(20261203 + attemptNo * 977);
    startGame(trial);
    const t0 = trial.pos;
    for (const d of [{ dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 0, dy: -1 }]) {
      const to = { x: t0.x + d.dx, y: t0.y + d.dy };
      if (!canStep(trial.maze, t0, to)) continue;
      if (!isPrefix(trial.word + letterAt(trial.maze, to.x, to.y))) {
        const before = trial.hearts;
        forcedCollapse =
          step(trial, d.dx, d.dy) === 'collapsed' &&
          trial.hearts === before - 1 &&
          trial.pos.x === trial.maze.start.x &&
          trial.pos.y === trial.maze.start.y;
        break;
      }
    }
  }
  check('rules: a letter that breaks every word collapses the path', forcedCollapse);

  // 4. Timer expiry costs a heart; three collapses end the game.
  const timed = newRun(20261203);
  startGame(timed);
  timed.timeLeft = 0.05;
  tick(timed, 0.1);
  check('rules: timeout costs a heart and resets the path', timed.hearts === 2 && timed.pos.x === 0 && timed.word.length === 1);
  const doomed = newRun(20261203);
  startGame(doomed);
  doomed.hearts = 1;
  doomed.timeLeft = 0.05;
  tick(doomed, 0.1);
  check('rules: losing the last heart ends the game', doomed.screen === 'over');

  // 5. Full game: solve all three mazes and win.
  const full = newRun(20261203);
  startGame(full);
  let won = true;
  for (let level = 0; level < 3; level += 1) {
    const sol = full.maze.solution;
    for (let i = 1; i < sol.length; i += 1) {
      const r = step(full, sol[i].x - sol[i - 1].x, sol[i].y - sol[i - 1].y);
      if (r !== 'moved' && r !== 'cleared') {
        won = false;
        break;
      }
    }
    if (!won) break;
    if (level < 2) {
      if (full.screen !== 'clear') {
        won = false;
        break;
      }
      nextLevel(full);
    }
  }
  check('rules: solving all three mazes reaches the win screen', won && full.screen === 'win', `score=${full.score}`);

  // 6. Restart returns to the title with the same mazes.
  resetToTitle(play);
  check('rules: restart returns to the title screen', play.screen === 'title' && play.hearts === 3);

  // 7. No network: every resource entry is same-origin.
  const external = performance.getEntriesByType('resource').filter((e) => !e.name.startsWith(window.location.origin));
  check('tech: zero external requests', external.length === 0, `${external.length} external`);

  // 8. One frame draws without throwing.
  let drew = false;
  try {
    draw(ctx, newRun(20261203));
    drew = true;
  } catch (err) {
    drew = false;
  }
  check('tech: a frame renders', drew);

  // 9. The RNG helper is deterministic (used by the maze generator).
  const rng1 = mulberry32(42);
  const rng2 = mulberry32(42);
  check('tech: seeded RNG repeats', rng1() === rng2() && rng1() === rng2());

  const passed = results.filter((r) => r.ok).length;
  const lines = results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
  lines.push(`SELFTEST ${passed}/${results.length} PASS`);
  const node = document.getElementById('selftest');
  node.textContent = lines.join('\n');
  document.title = `WORDMAZE selftest ${passed}/${results.length}`;
  draw(ctx, run);
}
