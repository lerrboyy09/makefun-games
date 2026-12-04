// NEON VOID — staged screenshots. Each `?shot=` scene drives the REAL
// game state forward with a fixed seed, so every screenshot is a genuine
// render of the game's own code, never a mock-up. The cover is the
// last-life combo rush: one life left, multiplier maxed, FEVER running,
// the screen full of enemies.

import { PHASE, createState, startWave } from './state.js';
import { spawnEnemy } from './enemies.js';
import { createPlayer } from './player.js';

// Run the live update loop forward `ticks` times at a fixed step. The
// caller supplies a `script` that places enemies and bullets first. The
// ship is invulnerable while staging, so the scene can never kill it.
function simulate(state, update, ticks, script) {
  state.phase = PHASE.PLAYING;
  state.player.invulnTimer = 9999;
  script(state);
  for (let i = 0; i < ticks; i++) {
    update(state, 1 / 60);
    state.time += 1 / 60;
  }
  state.player.invulnTimer = 0;
}

// A spread-shot volley frozen just above the ship, aimed into the pack.
function heroVolley(state) {
  state.player.angle = -Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    state.bullets.push({ x: 620 + i * 20, y: 500 - i * 14, vx: -30 + i * 30, vy: -720, radius: 4, damage: 1, t: 0, dead: false });
  }
}

// Scatter enemies of given types across the arena.
function scatter(state, types, count, yMin = 130, yMax = 520) {
  for (let i = 0; i < count; i++) {
    const type = types[i % types.length];
    const x = 80 + state.rand() * 1120;
    const y = yMin + state.rand() * (yMax - yMin);
    spawnEnemy(state, type, x, y);
  }
}

// Aim every enemy bullet away from the ship so the staged frame is busy
// but the ship is not about to die on camera.
function ringBullets(state, count, speed = 150) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + state.rand() * 0.3;
    state.enemyBullets.push({
      x: 640 + Math.cos(angle) * 220,
      y: 380 + Math.sin(angle) * 160,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 6, t: 0, grazed: false, color: '#ff5d8f',
    });
  }
}

export const SHOTS = ['cover', 'wave', 'boss', 'end'];

// Build the state for one named shot. `update` is the game's own tick
// function, so the scene is the game playing itself.
export function buildShotState(name, update) {
  const seed = name === 'cover' ? 90210 : name === 'wave' ? 4141 : name === 'boss' ? 777 : 31337;
  const state = createState(seed);
  state.player = createPlayer();
  state.player.x = 640;
  state.player.y = 560;

  if (name === 'cover') {
    // Last life, combo maxed, FEVER gold, wave 9, screen full of enemies.
    state.score = 87450;
    state.wave = 9;
    state.lives = 1;
    state.combo = 16;
    state.comboKills = 4;
    state.comboTimer = 2.4;
    state.kills = 212;
    state.feverActive = true;
    state.feverTimer = 7.5;
    state.waveKills = 9;
    state.waveTarget = 24;
    simulate(state, update, 100, (s) => {
      scatter(s, ['drifter', 'weaver', 'splitter', 'dasher', 'sniper', 'spinner', 'kamikaze', 'orbiter', 'twin', 'miner', 'shield'], 26, 130, 480);
      ringBullets(s, 22);
      s.player.x = 640;
      s.player.y = 560;
    });
    // Hero elements go in AFTER the ticks, so they are on camera.
    heroVolley(state);
    state.powerups.push({ def: { id: 'spread', name: 'SPREAD SHOT', color: '#22e6ff', duration: 12, weight: 5 }, x: 980, y: 300, vy: 42, t: 0, radius: 15 });
    state.lives = 1;
    state.combo = 16;
    state.feverActive = true;
    state.feverTimer = 7.5;
    state.score = 87450;
    state.waveBanner = 'WAVE 9';
    state.waveBannerTimer = 2.0;
    state.message = 'FEVER! DOUBLE POINTS';
    state.messageTimer = 1.6;
    return state;
  }

  if (name === 'wave') {
    // Mid-wave dogfight on wave 3: spread shot live, three enemy types,
    // a power-up dropping, the combo climbing.
    state.score = 12350;
    state.wave = 3;
    state.lives = 3;
    state.combo = 4;
    state.comboKills = 3;
    state.comboTimer = 2.0;
    state.kills = 34;
    state.waveKills = 5;
    state.waveTarget = 12;
    state.player.powerTimers.spread = 9;
    simulate(state, update, 80, (s) => {
      scatter(s, ['drifter', 'weaver', 'splitter', 'dasher', 'weaver'], 18, 150, 470);
    });
    heroVolley(state);
    state.powerups.push({ def: { id: 'rapid', name: 'RAPID FIRE', color: '#ffc233', duration: 10, weight: 5 }, x: 420, y: 240, vy: 42, t: 0, radius: 15 });
    state.combo = 4;
    state.score = 12350;
    state.waveBanner = 'WAVE 3';
    state.waveBannerTimer = 2.0;
    return state;
  }

  if (name === 'boss') {
    // Wave 5: the Warden has entered, the bullet ring is out, the shield
    // power-up is up and the boss banner is on screen.
    state.score = 31200;
    state.wave = 5;
    state.lives = 2;
    state.combo = 8;
    state.comboKills = 2;
    state.comboTimer = 2.2;
    state.kills = 87;
    state.waveKills = 0;
    state.waveTarget = 1;
    state.player.powerTimers.shield = 9;
    startWave(state, 5);
    simulate(state, update, 260, (s) => {
      s.player.x = 640;
      s.player.y = 600;
      s.player.angle = -Math.PI / 2;
      scatter(s, ['weaver', 'drifter'], 5, 180, 320);
    });
    // Park the Warden at its fighting height with a bullet ring out, so
    // the frame shows the boss fight, not the entrance.
    if (state.boss) {
      state.boss.y = 190;
      state.boss.targetY = 190;
      state.boss.x = 640;
      for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2 + 0.3;
        state.enemyBullets.push({
          x: 640 + Math.cos(angle) * 130,
          y: 190 + Math.sin(angle) * 130,
          vx: Math.cos(angle) * 170,
          vy: Math.sin(angle) * 170,
          radius: 6, t: 0, grazed: false, color: '#ffc233',
        });
      }
    }
    heroVolley(state);
    state.score = 31200;
    state.combo = 8;
    state.waveBanner = 'WAVE 5 — THE WARDEN';
    state.waveBannerTimer = 1.4;
    return state;
  }

  // 'end': game over with the final score and the high-score table, the
  // new record highlighted in gold.
  state.score = 87450;
  state.wave = 9;
  state.lives = 0;
  state.combo = 1;
  state.maxCombo = 16;
  state.kills = 212;
  state.grazes = 41;
  state.phase = PHASE.GAMEOVER;
  state.newRecord = true;
  state.recordRow = 0;
  state.scores = [{ name: 'YOU', score: 87450, fresh: true }].concat(
    state.scores.slice(0, 7).map((row) => ({ ...row })),
  );
  state.player.x = 640;
  state.player.y = 560;
  scatter(state, ['drifter', 'weaver', 'spinner'], 8, 140, 420);
  return state;
}

// The self-test scene: a tiny deterministic fight used by ?selftest=1.
export function buildSelfTestState(update) {
  const state = createState(42);
  state.player = createPlayer();
  state.phase = PHASE.PLAYING;
  startWave(state, 1);
  spawnEnemy(state, 'drifter', 640, 200);
  state.player.x = 640;
  state.player.y = 560;
  state.player.angle = -Math.PI / 2;
  return state;
}
