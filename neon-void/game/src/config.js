// NEON VOID — tuning, enemy roster, power-ups and palette.
// One place (a midnight arcade cabinet), one mood (2 AM neon fever),
// one visual style (CRT neon: hot magenta / cyan on black).

export const VIEW = { width: 1280, height: 720 };

// The arena is the whole screen; a glowing border is the wall the ship
// must not cross. The HUD lives in the top band, the playfield below it.
export const ARENA = { x: 24, y: 96, width: 1232, height: 600 };

export const PALETTE = {
  background: '#05010d',
  grid: '#1a0b2e',
  border: '#ff2fb3',
  borderHot: '#ff3b30',
  cyan: '#22e6ff',
  magenta: '#ff2fb3',
  gold: '#ffc233',
  green: '#39ff88',
  violet: '#b967ff',
  white: '#f4f0ff',
  dim: '#8f86b8',
  ship: '#22e6ff',
  shipCore: '#ffffff',
};

export const TUNING = {
  playerRadius: 14,
  playerSpeed: 340, // px per second
  playerAccel: 2600,
  playerFriction: 6.5,
  fireInterval: 0.16, // seconds between shots
  bulletSpeed: 720,
  bulletRadius: 4,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.6,
  dashInvuln: 0.28,
  maxLives: 3,
  comboWindow: 3.0, // seconds to keep the combo alive between kills
  comboMax: 16,
  grazeRadius: 46, // an enemy bullet passing this close is a graze
  grazeScore: 25,
  feverNeed: 40, // kills to fill the FEVER bar
  feverTime: 10, // seconds of double points
  waveClearBonus: 250,
  bossEvery: 5, // every 5th wave is a boss wave
  spawnInterval: 0.9, // seconds between spawns at wave 1
  spawnIntervalMin: 0.22,
  enemyBulletSpeed: 210,
};

// Twelve enemy types. Each one has its own movement pattern, colour,
// hit points and score value, so every wave reads differently at a glance.
export const ENEMY_TYPES = [
  { id: 'drifter', name: 'DRIFTER', color: '#ff5d8f', hp: 1, speed: 70, radius: 16, score: 100, shape: 'diamond' },
  { id: 'weaver', name: 'WEAVER', color: '#22e6ff', hp: 1, speed: 110, radius: 15, score: 150, shape: 'triangle' },
  { id: 'splitter', name: 'SPLITTER', color: '#b967ff', hp: 2, speed: 80, radius: 20, score: 200, shape: 'hexagon' },
  { id: 'dasher', name: 'DASHER', color: '#ffc233', hp: 1, speed: 150, radius: 14, score: 200, shape: 'arrow' },
  { id: 'sniper', name: 'SNIPER', color: '#ff3b30', hp: 2, speed: 55, radius: 16, score: 300, shape: 'cross' },
  { id: 'spinner', name: 'SPINNER', color: '#39ff88', hp: 3, speed: 65, radius: 18, score: 250, shape: 'gear' },
  { id: 'miner', name: 'MINE-LAYER', color: '#ff8a3d', hp: 2, speed: 60, radius: 17, score: 250, shape: 'mine' },
  { id: 'shield', name: 'SHIELD-BEARER', color: '#7dd8ff', hp: 4, speed: 50, radius: 20, score: 350, shape: 'shield' },
  { id: 'kamikaze', name: 'KAMIKAZE', color: '#ff2fb3', hp: 1, speed: 130, radius: 13, score: 150, shape: 'dart' },
  { id: 'orbiter', name: 'ORBITER', color: '#e6ff4d', hp: 2, speed: 120, radius: 14, score: 300, shape: 'orbit' },
  { id: 'twin', name: 'TWIN', color: '#ff9ff3', hp: 1, speed: 100, radius: 13, score: 200, shape: 'pair' },
  { id: 'warden', name: 'THE WARDEN', color: '#ffc233', hp: 60, speed: 40, radius: 52, score: 5000, shape: 'boss' },
];

// Which enemy types may appear in each wave band. Early waves teach the
// roster one type at a time; late waves throw the whole cabinet at you.
export const WAVE_ROSTER = [
  ['drifter'],
  ['drifter', 'weaver'],
  ['drifter', 'weaver', 'splitter'],
  ['drifter', 'weaver', 'splitter', 'dasher'],
  ['warden'],
  ['weaver', 'splitter', 'sniper', 'kamikaze'],
  ['dasher', 'sniper', 'spinner', 'miner'],
  ['splitter', 'spinner', 'shield', 'orbiter'],
  ['dasher', 'kamikaze', 'orbiter', 'twin', 'miner'],
  ['warden'],
  ['drifter', 'weaver', 'splitter', 'dasher', 'sniper', 'spinner', 'miner', 'shield', 'kamikaze', 'orbiter', 'twin'],
];

// Six power-ups. They drop on a visible timer and drift down slowly;
// touching one applies it at once. The extra life is deliberately rare.
export const POWERUPS = [
  { id: 'spread', name: 'SPREAD SHOT', color: '#22e6ff', duration: 12, weight: 5 },
  { id: 'rapid', name: 'RAPID FIRE', color: '#ffc233', duration: 10, weight: 5 },
  { id: 'shield', name: 'SHIELD', color: '#7dd8ff', duration: 14, weight: 4 },
  { id: 'magnet', name: 'MAGNET', color: '#b967ff', duration: 12, weight: 3 },
  { id: 'slowmo', name: 'SLOW-MO', color: '#39ff88', duration: 8, weight: 3 },
  { id: 'life', name: 'EXTRA LIFE', color: '#ff5d8f', duration: 0, weight: 1 },
];

// Small deterministic PRNG (mulberry32) so staged screenshots and the
// self-test replay exactly the same scene from the same seed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

// Pick a weighted random entry from a list of { weight } objects.
export function weightedPick(list, rand) {
  let total = 0;
  for (const item of list) total += item.weight;
  let roll = rand() * total;
  for (const item of list) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return list[list.length - 1];
}
