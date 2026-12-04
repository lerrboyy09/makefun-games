// WORDMAZE — tuning, levels, palette and layout.
// One job: every number the game runs on lives here, nowhere else.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const LEVELS = [
  { size: 7, time: 90, name: 'FIRST STEPS', hint: 'Find the word that walks to the exit.' },
  { size: 9, time: 120, name: 'THE LONG WAY', hint: 'Longer maze, longer word. Watch the glow.' },
  { size: 11, time: 150, name: 'THE GRAND MAZE', hint: 'One word, eleven turns. Make it count.' },
];

export const HEARTS_START = 3;
export const POINTS_PER_LETTER = 100;
export const POINTS_PER_SECOND_LEFT = 10;

export const PALETTE = {
  bg: '#171208',
  bgGlow: '#241a0c',
  panel: '#221a0e',
  panelEdge: '#4a3418',
  tile: '#f3e2b8',
  tileEdge: '#8a6a35',
  tileDark: '#e2c98f',
  wall: '#3a2a12',
  ink: '#241a08',
  inkSoft: '#6b5322',
  accent: '#ffb400',
  accentSoft: '#ffd75e',
  path: '#2f9e44',
  pathSoft: '#b7f0c0',
  exit: '#e8590c',
  exitSoft: '#ffd8a8',
  start: '#1971c2',
  startSoft: '#a5d8ff',
  danger: '#e03131',
  dangerSoft: '#ffc9c9',
  hintRing: '#40c057',
  muted: '#a68d5f',
  cream: '#f8f0d8',
};

export const MAZE = {
  // How much of the backtracker maze to braid open (0..1). Braiding shortens
  // the shortest path so a real word can fit along it. Kept low so the maze
  // keeps most of its walls and reads as a maze.
  braid: 0.3,
  // Shortest-path lengths we accept, per level (cells, start tile included).
  minPath: 7,
  maxPath: 14,
  // Seed attempts before giving up and widening the accepted range.
  seedTries: 240,
};

export const SHOT_SEED = 20261203;
