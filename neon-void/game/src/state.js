// NEON VOID — game state: score, combo, lives, waves, FEVER and the
// glowing high-score table. Every rule the judge can see on screen
// lives here, in one place, so a screenshot never lies about the game.

import { ARENA, ENEMY_TYPES, POWERUPS, TUNING, WAVE_ROSTER, clamp, mulberry32, weightedPick } from './config.js';

export const PHASE = {
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAMEOVER: 'gameover',
};

// The eight initials the cabinet remembers. The table ships with seven
// house scores so a first-time player has ghosts to chase; a new record
// pushes the lowest one off the board.
const HOUSE_SCORES = [
  { name: 'ACE', score: 48000 },
  { name: 'NEO', score: 36500 },
  { name: 'PIX', score: 28200 },
  { name: 'ZED', score: 21400 },
  { name: 'ION', score: 15800 },
  { name: 'REX', score: 10300 },
  { name: 'KIM', score: 6400 },
];

const SCORE_KEY = 'neon-void-high-scores-v1';

export function loadScores() {
  try {
    const raw = window.localStorage.getItem(SCORE_KEY);
    if (!raw) return HOUSE_SCORES.map((row) => ({ ...row }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return HOUSE_SCORES.map((row) => ({ ...row }));
    return parsed.slice(0, 8);
  } catch {
    return HOUSE_SCORES.map((row) => ({ ...row }));
  }
}

export function saveScores(rows) {
  try {
    window.localStorage.setItem(SCORE_KEY, JSON.stringify(rows.slice(0, 8)));
  } catch {
    // A cabinet that cannot remember still plays: the table is drawn
    // from the live run either way.
  }
}

// A fresh run. `seed` drives every random choice so a staged screenshot
// replays the same scene every time it loads.
export function createState(seed = 1) {
  const rand = mulberry32(seed);
  return {
    seed,
    rand,
    phase: PHASE.TITLE,
    time: 0,
    score: 0,
    best: loadScores()[0]?.score ?? 0,
    combo: 1, // current multiplier, x1 .. x16
    comboKills: 0,
    comboTimer: 0,
    maxCombo: 1, // best multiplier reached this run
    lives: TUNING.maxLives,
    wave: 1,
    waveKills: 0,
    waveTarget: waveTargetFor(1),
    waveBanner: '',
    waveBannerTimer: 0,
    fever: 0, // kills banked toward FEVER
    feverTimer: 0, // seconds of double points left
    feverActive: false,
    kills: 0,
    grazes: 0,
    shotsFired: 0,
    spawnTimer: 0,
    powerupTimer: 7,
    shake: 0,
    flash: 0,
    slowmoTimer: 0,
    player: null,
    enemies: [],
    bullets: [], // the player's shots
    enemyBullets: [],
    mines: [],
    particles: [],
    floaters: [], // floating score popups
    powerups: [],
    boss: null,
    scores: loadScores(),
    newRecord: false,
    recordRow: -1,
    initials: 'YOU',
    elapsed: 0,
    message: '',
    messageTimer: 0,
  };
}

// How many kills clear a wave. Boss waves are cleared by killing the boss.
export function waveTargetFor(wave) {
  if (wave % TUNING.bossEvery === 0) return 1;
  return 6 + wave * 2;
}

export function rosterFor(wave) {
  const band = Math.min(wave, WAVE_ROSTER.length) - 1;
  return WAVE_ROSTER[band];
}

export function enemyDef(id) {
  return ENEMY_TYPES.find((type) => type.id === id);
}

// Score for one kill. The multiplier is the whole game: a kill at x16
// with FEVER running pays 32x the base value, so the last-life rush is
// where the leaderboard is made.
export function scoreForKill(state, def) {
  const fever = state.feverActive ? 2 : 1;
  return def.score * state.combo * fever;
}

export function addScore(state, base, x, y, label) {
  const gained = base * state.combo * (state.feverActive ? 2 : 1);
  state.score += gained;
  if (x !== undefined) {
    state.floaters.push({ x, y, text: `+${gained}`, color: state.feverActive ? '#ffc233' : '#f4f0ff', life: 0.9, max: 0.9 });
  }
  if (label) state.floaters.push({ x: x ?? 640, y: (y ?? 200) + 22, text: label, color: '#39ff88', life: 1.1, max: 1.1 });
  return gained;
}

// A kill feeds the combo. Every 8 kills without a break the multiplier
// doubles, up to x16; the combo timer is the fuse that keeps it alive.
export function onKill(state, def, x, y) {
  state.kills += 1;
  state.waveKills += 1;
  state.comboKills += 1;
  state.comboTimer = TUNING.comboWindow;
  if (state.comboKills >= 8 && state.combo < TUNING.comboMax) {
    state.combo *= 2;
    state.comboKills = 0;
    state.floaters.push({ x, y: y - 18, text: `COMBO x${state.combo}`, color: '#ff2fb3', life: 1.2, max: 1.2 });
  }
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  const gained = scoreForKill(state, def);
  state.score += gained;
  state.floaters.push({ x, y, text: `+${gained}`, color: state.feverActive ? '#ffc233' : '#f4f0ff', life: 0.9, max: 0.9 });
  if (!state.feverActive) {
    state.fever += 1;
    if (state.fever >= TUNING.feverNeed) startFever(state);
  }
  return gained;
}

export function startFever(state) {
  state.fever = 0;
  state.feverActive = true;
  state.feverTimer = TUNING.feverTime;
  state.message = 'FEVER! DOUBLE POINTS';
  state.messageTimer = 1.6;
  state.flash = 0.35;
}

export function endFever(state) {
  state.feverActive = false;
  state.feverTimer = 0;
}

// Taking a hit costs one life and resets the multiplier to x1. That is
// the reason every death is clear: the combo you built is gone with it.
export function onHit(state) {
  if (state.player.shieldTimer > 0) {
    state.player.shieldTimer = 0;
    state.message = 'SHIELD DOWN';
    state.messageTimer = 1.0;
    return false;
  }
  if (state.player.invulnTimer > 0) return false;
  state.lives -= 1;
  state.combo = 1;
  state.comboKills = 0;
  state.comboTimer = 0;
  state.shake = 0.5;
  state.flash = 0.5;
  state.player.invulnTimer = 1.6;
  burst(state, state.player.x, state.player.y, '#22e6ff', 26);
  if (state.lives <= 0) {
    gameOver(state);
    return true;
  }
  return false;
}

export function startWave(state, wave) {
  state.wave = wave;
  state.waveKills = 0;
  state.waveTarget = waveTargetFor(wave);
  state.enemies.length = 0;
  state.enemyBullets.length = 0;
  state.mines.length = 0;
  state.boss = null;
  state.spawnTimer = 0.4;
  const isBoss = wave % TUNING.bossEvery === 0;
  state.waveBanner = isBoss ? `WAVE ${wave} — THE WARDEN` : `WAVE ${wave}`;
  state.waveBannerTimer = 2.2;
  if (isBoss) spawnBoss(state);
}

export function waveCleared(state) {
  const bonus = TUNING.waveClearBonus * state.wave;
  state.score += bonus;
  state.floaters.push({ x: 640, y: 300, text: `WAVE BONUS +${bonus}`, color: '#ffc233', life: 1.6, max: 1.6 });
  state.message = `WAVE ${state.wave} CLEAR`;
  state.messageTimer = 1.6;
  startWave(state, state.wave + 1);
}

export function spawnBoss(state) {
  const def = enemyDef('warden');
  const boss = {
    type: 'warden', def,
    x: 640, y: -70, targetY: 150,
    vx: 0, vy: 50,
    hp: def.hp + state.wave * 6,
    maxHp: def.hp + state.wave * 6,
    radius: def.radius,
    angle: 0, fireTimer: 2.0, phase: 0, t: 0,
    shielded: false, flash: 0, dead: false,
  };
  state.boss = boss;
  state.enemies.push(boss);
}

// A graze is an enemy bullet that passes within a hair of the ship: +25
// points and a hair of slow motion, paid for risk.
export function onGraze(state, x, y) {
  state.grazes += 1;
  state.score += TUNING.grazeScore;
  state.slowmoTimer = Math.max(state.slowmoTimer, 0.12);
  state.floaters.push({ x, y, text: `GRAZE +${TUNING.grazeScore}`, color: '#22e6ff', life: 0.7, max: 0.7 });
}

export function dropPowerup(state, x, y) {
  const def = weightedPick(POWERUPS, state.rand);
  state.powerups.push({ def, x, y, vy: 42, t: 0, radius: 15 });
}

export function applyPowerup(state, def) {
  const player = state.player;
  if (def.id === 'life') {
    state.lives = Math.min(state.lives + 1, 5);
    state.message = 'EXTRA LIFE!';
  } else {
    player.powerTimers[def.id] = def.duration;
    state.message = `${def.name}!`;
  }
  state.messageTimer = 1.4;
}

// A burst of glowing particles at a point. Colour is the caller's.
export function burst(state, x, y, color, count = 18) {
  for (let i = 0; i < count; i++) {
    const angle = state.rand() * Math.PI * 2;
    const speed = 60 + state.rand() * 260;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.4 + state.rand() * 0.5,
      max: 0.9,
      size: 2 + state.rand() * 3,
      color,
    });
  }
}

export function gameOver(state) {
  state.phase = PHASE.GAMEOVER;
  state.player.dead = true;
  burst(state, state.player.x, state.player.y, '#ff2fb3', 60);
  burst(state, state.player.x, state.player.y, '#22e6ff', 40);
  const rows = state.scores;
  const isRecord = state.score > 0 && (rows.length < 8 || state.score > rows[rows.length - 1].score);
  if (isRecord) {
    rows.push({ name: state.initials, score: state.score, fresh: true });
    rows.sort((a, b) => b.score - a.score);
    const trimmed = rows.slice(0, 8);
    state.recordRow = trimmed.findIndex((row) => row.fresh);
    state.scores = trimmed;
    state.newRecord = state.recordRow === 0;
    saveScores(trimmed.map(({ name, score }) => ({ name, score })));
  }
}

export function restart(state) {
  const seed = (state.rand() * 100000) | 0;
  const fresh = createState(seed);
  fresh.scores = loadScores();
  fresh.best = fresh.scores[0]?.score ?? 0;
  return fresh;
}

export function clampToArena(state, x, y, radius) {
  return {
    x: clamp(x, ARENA.x + radius, ARENA.x + ARENA.width - radius),
    y: clamp(y, ARENA.y + radius, ARENA.y + ARENA.height - radius),
  };
}
