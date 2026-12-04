// WORDMAZE — the letter maze itself.
// One job: grow a maze for a level, lay one real word along its shortest
// route from start to exit, and scatter the other letters. The maze is a
// grid of cells joined by open passages; a wall between two cells blocks
// movement. The generator is seeded, so a level always builds the same.
//
// How a level is built:
//   1. Recursive-backtracker carve over every cell (a perfect maze).
//   2. Braid: knock out extra walls so the maze opens up and the shortest
//      route shortens toward a length a real word can spell.
//   3. Breadth-first search from start to exit: that shortest route is the
//      solution path. Its length picks the target word (a list word of
//      exactly that many letters). The word's letters go on the route, in
//      order; every other cell gets a random common letter.
//   4. If the shortest route is too long or too short for any list word,
//      retry with the next seed. (The shipped levels always find one.)

import { intBelow, mulberry32, pick, shuffled } from './random.js';
import { wordsOfLength } from './words.js';

// Start and exit sit mid-way down the left and right edges: the shortest
// route is about one grid wide, so a real word (7-14 letters) can spell it,
// while the maze still fills the whole square.
export function startCell(size) {
  return { x: 0, y: Math.floor(size / 2) };
}

export function exitCell(size) {
  return { x: size - 1, y: Math.floor(size / 2) };
}

export const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

// Letters weighted toward common English, for the off-route cells.
const SCATTER_LETTERS = 'EEEEAAAAOOIIRRNNTTSSLLCCDDUUGGPPMMHHBBFFYYWWKKVVXXZJQX';

function key(x, y) {
  return `${x},${y}`;
}

/** Neighbours of a cell that stay inside the grid. */
function neighbours(size, x, y) {
  const out = [];
  for (const d of DIRS) {
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < size && ny < size) out.push({ x: nx, y: ny, dx: d.dx, dy: d.dy });
  }
  return out;
}

/** Carve a perfect maze: `open` holds the keys of passages between cells. */
function carve(size, rng) {
  const open = new Set();
  const start = startCell(size);
  const seen = new Set([key(start.x, start.y)]);
  const stack = [{ x: start.x, y: start.y }];
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const fresh = neighbours(size, cell.x, cell.y).filter((n) => !seen.has(key(n.x, n.y)));
    if (fresh.length === 0) {
      stack.pop();
      continue;
    }
    const next = pick(rng, fresh);
    open.add(`${key(cell.x, cell.y)}>${key(next.x, next.y)}`);
    open.add(`${key(next.x, next.y)}>${key(cell.x, cell.y)}`);
    seen.add(key(next.x, next.y));
    stack.push({ x: next.x, y: next.y });
  }
  return open;
}

/** Knock out a share of the remaining walls, opening loops. */
function braid(size, open, rng, share) {
  const walls = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      for (const n of neighbours(size, x, y)) {
        if (n.dx === 1 || n.dy === 1) {
          if (!open.has(`${key(x, y)}>${key(n.x, n.y)}`)) walls.push([x, y, n.x, n.y]);
        }
      }
    }
  }
  const count = Math.floor(walls.length * share);
  for (const [x, y, nx, ny] of shuffled(rng, walls).slice(0, count)) {
    open.add(`${key(x, y)}>${key(nx, ny)}`);
    open.add(`${key(nx, ny)}>${key(x, y)}`);
  }
}

/** Shortest route from start to exit through open passages, or null. */
export function shortestPath(size, open, from, to) {
  const prev = new Map([[key(from.x, from.y), null]]);
  const queue = [{ x: from.x, y: from.y }];
  while (queue.length > 0) {
    const cell = queue.shift();
    if (cell.x === to.x && cell.y === to.y) break;
    for (const n of neighbours(size, cell.x, cell.y)) {
      if (!open.has(`${key(cell.x, cell.y)}>${key(n.x, n.y)}`)) continue;
      if (prev.has(key(n.x, n.y))) continue;
      prev.set(key(n.x, n.y), cell);
      queue.push({ x: n.x, y: n.y });
    }
  }
  if (!prev.has(key(to.x, to.y))) return null;
  const path = [];
  let cell = { x: to.x, y: to.y };
  while (cell !== null) {
    path.unshift(cell);
    cell = prev.get(key(cell.x, cell.y));
  }
  return path;
}

/** One attempt: carve + braid + measure. Returns the maze or null. */
function attempt(size, seed, braidShare, minPath, maxPath) {
  const rng = mulberry32(seed);
  const open = carve(size, rng);
  braid(size, open, rng, braidShare);
  const exit = exitCell(size);
  const path = shortestPath(size, open, startCell(size), exit);
  if (path === null) return null;
  if (path.length < minPath || path.length > maxPath) return null;
  if (wordsOfLength(path.length).length === 0) return null;
  return { open, path, rng };
}

/**
 * Build a level's maze. `baseSeed` is fixed per game so every player meets
 * the same mazes; `levelIndex` shifts it. Retries seeds until the shortest
 * route fits a real word, widening the braid each round of tries.
 */
export function buildMaze(size, baseSeed, levelIndex, minPath, maxPath, braidShare) {
  for (let round = 0; round < 4; round += 1) {
    const share = Math.min(0.85, braidShare + round * 0.12);
    for (let tryNo = 0; tryNo < 240; tryNo += 1) {
      const seed = baseSeed + levelIndex * 7919 + round * 104729 + tryNo * 31;
      const made = attempt(size, seed, share, minPath, maxPath);
      if (made !== null) {
        const { open, path, rng } = made;
        const candidates = wordsOfLength(path.length);
        // Offset by level so two levels with the same path length never
        // share a target word.
        const target = candidates[(intBelow(rng, candidates.length) + levelIndex) % candidates.length];
        // Letters: the target word along the solution route, in order.
        const letters = new Map();
        path.forEach((cell, i) => letters.set(key(cell.x, cell.y), target[i]));
        for (let y = 0; y < size; y += 1) {
          for (let x = 0; x < size; x += 1) {
            if (!letters.has(key(x, y))) {
              letters.set(key(x, y), SCATTER_LETTERS[intBelow(rng, SCATTER_LETTERS.length)]);
            }
          }
        }
        return {
          size,
          seed,
          open,
          solution: path,
          target,
          letters,
          start: startCell(size),
          exit: exitCell(size),
        };
      }
    }
  }
  // Last resort (never hit by the shipped levels): a plain open grid whose
  // shortest route is the straight middle row from start to exit.
  const open = new Set();
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      for (const n of neighbours(size, x, y)) open.add(`${key(x, y)}>${key(n.x, n.y)}`);
    }
  }
  const start = startCell(size);
  const exit = exitCell(size);
  const path = [];
  for (let x = 0; x < size; x += 1) path.push({ x, y: start.y });
  const target = wordsOfLength(path.length)[0] ?? 'WORDMAZE';
  const letters = new Map();
  path.forEach((cell, i) => letters.set(key(cell.x, cell.y), target[i] ?? 'A'));
  const rng = mulberry32(baseSeed + levelIndex);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!letters.has(key(x, y))) letters.set(key(x, y), SCATTER_LETTERS[intBelow(rng, SCATTER_LETTERS.length)]);
    }
  }
  return { size, seed: baseSeed, open, solution: path, target, letters, start, exit };
}

/** True when two adjacent cells share an open passage. */
export function canStep(maze, from, to) {
  if (Math.abs(from.x - to.x) + Math.abs(from.y - to.y) !== 1) return false;
  if (to.x < 0 || to.y < 0 || to.x >= maze.size || to.y >= maze.size) return false;
  return maze.open.has(`${key(from.x, from.y)}>${key(to.x, to.y)}`);
}

/** The letter printed on a cell. */
export function letterAt(maze, x, y) {
  return maze.letters.get(key(x, y)) ?? '?';
}
