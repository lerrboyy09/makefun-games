// WORDMAZE — the staged screenshot scenes behind ?shot=.
// One job: set the real game to the named scene by playing its own rules
// forward with an autopilot that walks the maze's solution route, so every
// screenshot is a genuine render of the game, never a mockup.
//   start — title screen over the level-1 maze, rules on screen.
//   cover — level 2, mid-maze with a long word walked and the path lit.
//   near  — level 3, one step from the exit with a long word built.
//   end   — all three mazes solved: the victory screen with the score.

import { SCREEN_PLAY, SCREEN_WIN, loadLevel, startGame, step } from './state.js';

/** Walk the solution route `count` steps (or all of it) from the start. */
function walkSolution(run, count) {
  const route = run.maze.solution;
  const steps = count === undefined ? route.length - 1 : Math.min(count, route.length - 1);
  for (let i = 1; i <= steps; i += 1) {
    const cell = route[i];
    const prev = route[i - 1];
    const result = step(run, cell.x - prev.x, cell.y - prev.y);
    if (result !== 'moved' && result !== 'cleared') break;
  }
}

/**
 * Set `run` to the named scene and return the screen to draw.
 * Any unknown name is the title scene.
 */
export function stageShot(name, run) {
  startGame(run);
  run.timeLeft = 60 + run.levelIndex * 15;
  if (name === 'cover') {
    loadLevel(run, 1);
    run.screen = SCREEN_PLAY;
    run.timeLeft = 87;
    walkSolution(run, 6);
    return SCREEN_PLAY;
  }
  if (name === 'near') {
    loadLevel(run, 2);
    run.screen = SCREEN_PLAY;
    run.timeLeft = 42;
    walkSolution(run, run.maze.solution.length - 2);
    return SCREEN_PLAY;
  }
  if (name === 'end') {
    // Solve all three mazes for real, one after another.
    for (let level = 0; level < 3; level += 1) {
      loadLevel(run, level);
      run.screen = SCREEN_PLAY;
      run.timeLeft = 60;
      walkSolution(run);
      if (run.screen === SCREEN_WIN) break;
      if (level < 2) {
        loadLevel(run, level + 1);
        run.screen = SCREEN_PLAY;
        run.timeLeft = 60;
      }
    }
    return SCREEN_WIN;
  }
  // start (default): fresh title screen over the level-1 maze.
  run.screen = 'title';
  return 'title';
}
