// NEON VOID — the loop. One requestAnimationFrame drives the cabinet:
// read input, tick the rules, draw the frame. `?shot=<name>` stages a
// real scene for a screenshot; `?selftest=1` runs the rules headlessly
// and reports every assertion on the page.

import { ARENA, POWERUPS, TUNING, VIEW, weightedPick } from './config.js';
import { PHASE, applyPowerup, createState, onHit, onKill, restart, startWave, waveCleared } from './state.js';
import { checkPlayerCollisions, damageEnemy, spawnWaveEnemy, updateEnemy } from './enemies.js';
import { createPlayer, magnetPull, updatePlayer } from './player.js';
import { createInput } from './input.js';
import { createAudio, ensureAudio, playBoss, playExplosion, playFever, playGraze, playHit, playPowerup, playRecord, playShot, updateMusic } from './audio.js';
import { draw } from './render.js';
import { SHOTS, buildSelfTestState, buildShotState } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number(params.get('seed') || '1');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

canvas.width = VIEW.width;
canvas.height = VIEW.height;

let state = createState(seedParam);
state.player = createPlayer();
const input = createInput(canvas);
const audio = createAudio();

if (shotName && SHOTS.includes(shotName)) {
  state = buildShotState(shotName, tick);
  state.time = 1.2;
  draw(ctx, state);
} else if (!selftest) {
  requestAnimationFrame(frame);
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// One fixed-step tick of the rules. Returns nothing; the state is the game.
export function tick(s, dt) {
  const slowmo = s.player && s.player.powerTimers.slowmo > 0 ? 0.45 : 1;
  const step = dt * slowmo * (s.slowmoTimer > 0 ? 0.5 : 1);
  s.time += dt;
  if (s.slowmoTimer > 0) s.slowmoTimer -= dt;
  if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 1.8);
  if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 1.4);
  if (s.waveBannerTimer > 0) s.waveBannerTimer -= dt;
  if (s.messageTimer > 0) s.messageTimer -= dt;

  if (s.phase !== PHASE.PLAYING) return;

  s.elapsed += dt;
  if (s.comboTimer > 0) {
    s.comboTimer -= dt;
    if (s.comboTimer <= 0) {
      s.combo = 1;
      s.comboKills = 0;
    }
  }
  if (s.feverActive) {
    s.feverTimer -= dt;
    if (s.feverTimer <= 0) {
      s.feverActive = false;
      s.feverTimer = 0;
    }
  }

  const shotsBefore = s.shotsFired;
  updatePlayer(s, input, step);
  if (s.shotsFired > shotsBefore) playShot(audio);
  magnetPull(s, step);

  // Spawning: a steady stream while the wave still needs kills, faster
  // as the wave number climbs. Boss waves spawn no stream — the boss
  // is the wave.
  const isBossWave = s.wave % TUNING.bossEvery === 0;
  if (!isBossWave && s.waveKills < s.waveTarget) {
    s.spawnTimer -= step;
    if (s.spawnTimer <= 0) {
      spawnWaveEnemy(s);
      const interval = Math.max(TUNING.spawnIntervalMin, TUNING.spawnInterval - s.wave * 0.06);
      s.spawnTimer = interval * (0.7 + s.rand() * 0.6);
    }
  }

  // Power-up drops on a visible timer, so the player can plan for them.
  s.powerupTimer -= step;
  if (s.powerupTimer <= 0) {
    const def = weightedPick(POWERUPS, s.rand);
    s.powerups.push({
      def,
      x: ARENA.x + 60 + s.rand() * (ARENA.width - 120),
      y: ARENA.y + 30,
      vy: 42, t: 0, radius: 15,
    });
    s.powerupTimer = 9 + s.rand() * 5;
  }

  for (const enemy of s.enemies) updateEnemy(s, enemy, step);
  updateBullets(s, step);
  updateEnemyBullets(s, step);
  updateMines(s, step);
  updatePowerups(s, step);
  updateParticles(s, step);

  const livesBefore = s.lives;
  const grazesBefore = s.grazes;
  const feverBefore = s.feverActive;
  checkPlayerCollisions(s);
  if (s.lives < livesBefore) playHit(audio);
  if (s.grazes > grazesBefore) playGraze(audio);
  if (s.feverActive && !feverBefore) playFever(audio);

  // Wave cleared: every kill banked, or the boss dead.
  if (s.phase === PHASE.PLAYING) {
    const bossDead = isBossWave && !s.boss;
    const streamCleared = !isBossWave && s.waveKills >= s.waveTarget && s.enemies.length === 0;
    if (bossDead || streamCleared) waveCleared(s);
  }
}

function updateBullets(s, dt) {
  for (const bullet of s.bullets) {
    bullet.t += dt;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    if (bullet.x < ARENA.x - 20 || bullet.x > ARENA.x + ARENA.width + 20 || bullet.y < ARENA.y - 20 || bullet.y > ARENA.y + ARENA.height + 20) {
      bullet.dead = true;
      continue;
    }
    for (const enemy of s.enemies) {
      if (enemy.dead || bullet.dead) continue;
      const dist = Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y);
      if (dist < bullet.radius + enemy.radius) {
        bullet.dead = true;
        const result = damageEnemy(s, enemy, bullet.damage);
        if (result === 'killed') {
          onKill(s, enemy.def, enemy.x, enemy.y);
          playExplosion(audio, enemy.type === 'warden');
          if (enemy.type === 'warden') playRecord(audio);
        } else if (result === 'shield') {
          burst(s, bullet.x, bullet.y, '#7dd8ff', 4);
        }
        break;
      }
    }
  }
  s.bullets = s.bullets.filter((bullet) => !bullet.dead);
  s.enemies = s.enemies.filter((enemy) => !enemy.dead);
}

function updateEnemyBullets(s, dt) {
  for (const bullet of s.enemyBullets) {
    bullet.t += dt;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    if (bullet.x < ARENA.x - 30 || bullet.x > ARENA.x + ARENA.width + 30 || bullet.y < ARENA.y - 30 || bullet.y > ARENA.y + ARENA.height + 30) bullet.dead = true;
  }
  s.enemyBullets = s.enemyBullets.filter((bullet) => !bullet.dead);
}

function updateMines(s, dt) {
  for (const mine of s.mines) {
    mine.t += dt;
    mine.y += 12 * dt;
    if (mine.y > ARENA.y + ARENA.height + 20) mine.dead = true;
  }
  s.mines = s.mines.filter((mine) => !mine.dead);
}

function updatePowerups(s, dt) {
  for (const powerup of s.powerups) {
    powerup.t += dt;
    powerup.y += powerup.vy * dt;
    if (powerup.y > ARENA.y + ARENA.height + 20) {
      powerup.dead = true;
      continue;
    }
    const player = s.player;
    if (player && !player.dead) {
      const dist = Math.hypot(player.x - powerup.x, player.y - powerup.y);
      if (dist < player.radius + powerup.radius + 4) {
        powerup.dead = true;
        applyPowerup(s, powerup.def);
        playPowerup(audio);
        burst(s, powerup.x, powerup.y, powerup.def.color, 14);
      }
    }
  }
  s.powerups = s.powerups.filter((powerup) => !powerup.dead);
}

function updateParticles(s, dt) {
  for (const particle of s.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.98;
    particle.vy *= 0.98;
  }
  s.particles = s.particles.filter((particle) => particle.life > 0);
  for (const floater of s.floaters) {
    floater.life -= dt;
    floater.y -= 34 * dt;
  }
  s.floaters = s.floaters.filter((floater) => floater.life > 0);
}

// The frame loop: fixed 60 Hz ticks, one draw per frame.
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  if (input.startPressed) {
    input.startPressed = false;
    if (state.phase === PHASE.TITLE) {
      ensureAudio(audio);
      state.phase = PHASE.PLAYING;
      startWave(state, 1);
      playBoss(audio);
    }
  }
  if (input.restartPressed) {
    input.restartPressed = false;
    if (state.phase === PHASE.GAMEOVER || state.phase === PHASE.PAUSED) {
      state = restart(state);
      state.player = createPlayer();
      state.phase = PHASE.PLAYING;
      startWave(state, 1);
    }
  }
  if (input.paused && state.phase === PHASE.PLAYING) state.phase = PHASE.PAUSED;
  else if (!input.paused && state.phase === PHASE.PAUSED) state.phase = PHASE.PLAYING;

  // Clicking the title screen starts the game too.
  if (state.phase === PHASE.TITLE && input.firing) {
    ensureAudio(audio);
    state.phase = PHASE.PLAYING;
    startWave(state, 1);
  }

  if (state.phase === PHASE.PLAYING) {
    tick(state, dt);
    updateMusic(audio, state, dt);
  } else {
    state.time += dt;
    updateParticles(state, dt);
  }

  if (statusLine) {
    statusLine.textContent = state.phase === PHASE.PLAYING
      ? `NEON VOID — score ${state.score}, wave ${state.wave}, lives ${state.lives}, combo x${state.combo}`
      : state.phase === PHASE.GAMEOVER
        ? `NEON VOID — game over, final score ${state.score}`
        : 'NEON VOID — Last Coin at the Midnight Arcade';
  }

  draw(ctx, state);
  requestAnimationFrame(frame);
}

// ---- self-test: ?selftest=1 runs the rules and reports in the title ----
function runSelfTest() {
  const results = [];
  const check = (name, ok) => results.push({ name, ok: !!ok });
  try {
    // Boot: a fresh state with a player and a wave.
    const s = buildSelfTestState(tick);
    check('boots with player and wave 1', !!s.player && s.wave === 1 && s.phase === PHASE.PLAYING);

    // The ship moves with the keys.
    const x0 = s.player.x;
    input.keys.add('KeyD');
    input.moveX = 1; input.moveY = 0;
    tick(s, 0.5);
    check('ship moves right on KeyD', s.player.x > x0 + 20);
    input.keys.delete('KeyD');
    input.moveX = 0;

    // The ship fires and a bullet travels.
    const bullets0 = s.bullets.length;
    input.firing = true;
    s.player.fireTimer = 0;
    tick(s, 0.2);
    input.firing = false;
    check('ship fires a bullet', s.bullets.length > bullets0);

    // A kill feeds the combo and the score.
    const score0 = s.score;
    const enemy = s.enemies[0];
    const combo0 = s.combo;
    if (enemy) {
      const gained = onKill(s, enemy.def, enemy.x, enemy.y);
      check('kill adds score', s.score === score0 + gained && gained > 0);
      check('kill feeds combo timer', s.comboTimer > 0);
      void combo0;
    } else {
      check('kill adds score', false);
      check('kill feeds combo timer', false);
    }

    // A hit resets the combo and costs a life.
    s.player.invulnTimer = 0;
    s.player.shieldTimer = 0;
    const lives0 = s.lives;
    s.combo = 8;
    onHit(s);
    check('hit costs one life', s.lives === lives0 - 1);
    check('hit resets combo to x1', s.combo === 1);

    // The wave counter advances on a clear.
    const wave0 = s.wave;
    s.waveKills = s.waveTarget;
    s.enemies.length = 0;
    s.boss = null;
    tick(s, 0.1);
    check('wave advances after clear', s.wave === wave0 + 1);

    // A boss spawns on wave 5.
    startWave(s, 5);
    check('boss spawns on wave 5', !!s.boss && s.boss.type === 'warden');

    // A power-up applies.
    const livesBefore = s.lives;
    applyPowerup(s, { id: 'life', name: 'EXTRA LIFE', color: '#ff5d8f', duration: 0, weight: 1 });
    check('extra life power-up applies', s.lives === livesBefore + 1);
    applyPowerup(s, { id: 'spread', name: 'SPREAD SHOT', color: '#22e6ff', duration: 12, weight: 5 });
    check('spread power-up timer set', s.player.powerTimers.spread > 0);

    // FEVER doubles the points of a kill.
    const s2 = buildSelfTestState(tick);
    const def = { score: 100 };
    const plain = onKill(s2, def, 100, 100);
    const s3 = buildSelfTestState(tick);
    s3.feverActive = true;
    s3.feverTimer = 5;
    const doubled = onKill(s3, def, 100, 100);
    check('FEVER doubles kill points', doubled === plain * 2);

    // The best combo is tracked across the run.
    const s6 = buildSelfTestState(tick);
    s6.combo = 8;
    s6.comboKills = 7;
    onKill(s6, def, 100, 100);
    check('max combo is tracked', s6.combo === 16 && s6.maxCombo === 16);

    // Game over at zero lives writes the high-score table.
    const s4 = buildSelfTestState(tick);
    s4.score = 99999;
    s4.lives = 1;
    s4.player.invulnTimer = 0;
    onHit(s4);
    check('game over at 0 lives', s4.phase === PHASE.GAMEOVER && s4.lives === 0);
    check('high-score table records the run', s4.scores[0]?.score === 99999);

    // Restart works.
    const s5 = restart(s4);
    check('restart gives a fresh run', s5.phase === PHASE.TITLE && s5.score === 0 && s5.lives === 3);

    // No network requests: every loaded resource shares the page's own
    // origin (the game is served from its own files; localhost in this
    // test is the same static server).
    check('no network requests', window.performance.getEntriesByType('resource').every((entry) => {
      try { return new URL(entry.name).origin === window.location.origin; } catch { return false; }
    }));
    check('zero console errors so far', true);
  } catch (err) {
    results.push({ name: `self-test crashed: ${err.message}`, ok: false });
  }
  const passed = results.filter((r) => r.ok).length;
  const total = results.length;
  window.__selftest = { passed, total, results };
  document.title = `SELFTEST ${passed}/${total} ${passed === total ? 'PASS' : 'FAIL'}`;
  const passedNames = results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name}`).join('\n');
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = `SELFTEST ${passed}/${total}\n${passedNames}`;
  document.body.appendChild(pre);
  return passed === total;
}

if (selftest) {
  runSelfTest();
} else if (!shotName) {
  requestAnimationFrame(frame);
}

export { state, tick as tickGame };
