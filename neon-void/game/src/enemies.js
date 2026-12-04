// NEON VOID — the enemy roster. Twelve movement patterns plus the
// Warden boss. Each enemy is a plain object the loop moves and draws;
// nothing here knows about the canvas.

import { ARENA, TUNING } from './config.js';
import { burst, dropPowerup, enemyDef, onGraze, onHit, rosterFor } from './state.js';

let enemyId = 0;

// Spawn one enemy of a type at a point just outside the arena edge.
export function spawnEnemy(state, typeId, x, y) {
  const def = enemyDef(typeId);
  const waveScale = 1 + (state.wave - 1) * 0.05;
  const enemy = {
    id: enemyId++,
    type: typeId,
    def,
    x, y,
    vx: 0, vy: 0,
    hp: def.hp,
    maxHp: def.hp,
    radius: def.radius,
    angle: state.rand() * Math.PI * 2,
    t: 0,
    fireTimer: 1.2 + state.rand() * 1.6,
    mineTimer: 2.5 + state.rand(),
    speed: def.speed * waveScale,
    shielded: typeId === 'shield',
    shieldHp: typeId === 'shield' ? 3 : 0,
    flash: 0,
    dead: false,
    grazed: false,
    orbitAngle: state.rand() * Math.PI * 2,
    orbitRadius: 90 + state.rand() * 60,
    dashState: 'approach',
    dashTimer: 1.5,
    splitDone: false,
  };
  state.enemies.push(enemy);
  return enemy;
}

// Pick a spawn point on a random arena edge and spawn a roster enemy.
export function spawnWaveEnemy(state) {
  const roster = rosterFor(state.wave);
  const typeId = roster[(state.rand() * roster.length) | 0];
  const edge = (state.rand() * 4) | 0;
  let x;
  let y;
  if (edge === 0) { x = ARENA.x + state.rand() * ARENA.width; y = ARENA.y - 30; }
  else if (edge === 1) { x = ARENA.x + state.rand() * ARENA.width; y = ARENA.y + ARENA.height + 30; }
  else if (edge === 2) { x = ARENA.x - 30; y = ARENA.y + state.rand() * ARENA.height; }
  else { x = ARENA.x + ARENA.width + 30; y = ARENA.y + state.rand() * ARENA.height; }
  return spawnEnemy(state, typeId, x, y);
}

function fireAtPlayer(state, enemy, speed, spread = 0) {
  const player = state.player;
  const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x) + (state.rand() - 0.5) * spread;
  state.enemyBullets.push({
    x: enemy.x, y: enemy.y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 6, t: 0, grazed: false, color: enemy.def.color,
  });
}

function fireRadial(state, enemy, count, speed, offset = 0) {
  for (let i = 0; i < count; i++) {
    const angle = offset + (i / count) * Math.PI * 2;
    state.enemyBullets.push({
      x: enemy.x, y: enemy.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 6, t: 0, grazed: false, color: enemy.def.color,
    });
  }
}

// One tick of enemy movement. `dt` is already slowed by slow-mo.
export function updateEnemy(state, enemy, dt) {
  const player = state.player;
  enemy.t += dt;
  if (enemy.flash > 0) enemy.flash -= dt;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;

  switch (enemy.type) {
    case 'drifter':
      // Sinks slowly, weaving side to side.
      enemy.y += enemy.speed * dt;
      enemy.x += Math.sin(enemy.t * 2.2) * 60 * dt;
      break;
    case 'weaver':
      // Fast sine sweep across the arena.
      enemy.y += enemy.speed * 0.7 * dt;
      enemy.x += Math.sin(enemy.t * 3.4) * 150 * dt;
      break;
    case 'splitter':
      enemy.y += enemy.speed * dt;
      enemy.x += Math.sin(enemy.t * 1.6) * 40 * dt;
      break;
    case 'dasher':
      // Approaches, pauses, then charges straight at the ship.
      if (enemy.dashState === 'approach') {
        enemy.x += nx * enemy.speed * dt;
        enemy.y += ny * enemy.speed * dt;
        enemy.dashTimer -= dt;
        if (enemy.dashTimer <= 0) { enemy.dashState = 'charge'; enemy.dashTimer = 0.55; }
      } else if (enemy.dashState === 'charge') {
        enemy.x += nx * enemy.speed * 4.2 * dt;
        enemy.y += ny * enemy.speed * 4.2 * dt;
        enemy.dashTimer -= dt;
        if (enemy.dashTimer <= 0) { enemy.dashState = 'recover'; enemy.dashTimer = 1.2; }
      } else {
        enemy.dashTimer -= dt;
        if (enemy.dashTimer <= 0) { enemy.dashState = 'approach'; enemy.dashTimer = 1.4; }
      }
      break;
    case 'sniper':
      // Holds distance and fires aimed shots on a timer.
      if (dist > 340) { enemy.x += nx * enemy.speed * dt; enemy.y += ny * enemy.speed * dt; }
      else if (dist < 220) { enemy.x -= nx * enemy.speed * 0.6 * dt; enemy.y -= ny * enemy.speed * 0.6 * dt; }
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0) {
        fireAtPlayer(state, enemy, TUNING.enemyBulletSpeed * 1.5, 0.06);
        enemy.fireTimer = 2.4;
      }
      break;
    case 'spinner':
      // Drifts down, spraying a slow rotating ring of bullets.
      enemy.y += enemy.speed * 0.55 * dt;
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0) {
        fireRadial(state, enemy, 6, TUNING.enemyBulletSpeed * 0.7, enemy.t);
        enemy.fireTimer = 2.2;
      }
      break;
    case 'miner':
      // Lays glowing mines that drift and wait for the ship.
      enemy.y += enemy.speed * 0.6 * dt;
      enemy.x += Math.sin(enemy.t * 1.4) * 50 * dt;
      enemy.mineTimer -= dt;
      if (enemy.mineTimer <= 0 && state.mines.length < 6) {
        state.mines.push({ x: enemy.x, y: enemy.y, radius: 12, t: 0, color: '#ff8a3d', armed: true });
        enemy.mineTimer = 3.2;
      }
      break;
    case 'shield':
      // Slow advance. Its shield eats the first three hits from the front.
      enemy.y += enemy.speed * dt;
      break;
    case 'kamikaze':
      // Homes on the ship, faster the closer it gets. Blinks red.
      enemy.x += nx * enemy.speed * (1 + (1 - Math.min(dist / 500, 1)) * 1.2) * dt;
      enemy.y += ny * enemy.speed * (1 + (1 - Math.min(dist / 500, 1)) * 1.2) * dt;
      break;
    case 'orbiter':
      // Circles the ship at a fixed radius, closing in slowly.
      enemy.orbitAngle += dt * 1.4;
      enemy.orbitRadius = Math.max(120, enemy.orbitRadius - 12 * dt);
      enemy.x = player.x + Math.cos(enemy.orbitAngle) * enemy.orbitRadius;
      enemy.y = player.y + Math.sin(enemy.orbitAngle) * enemy.orbitRadius;
      break;
    case 'twin':
      // Moves as a pair: this one mirrors its partner across the ship.
      enemy.y += enemy.speed * dt;
      enemy.x += Math.sin(enemy.t * 2.6 + 1.3) * 90 * dt;
      break;
    case 'warden':
      updateBoss(state, enemy, dt);
      break;
    default:
      enemy.y += enemy.speed * dt;
      break;
  }

  // Despawn anything that drifted far off the bottom or sides.
  if (enemy.type !== 'warden' && (enemy.y > ARENA.y + ARENA.height + 80 || enemy.y < ARENA.y - 120 || enemy.x < ARENA.x - 120 || enemy.x > ARENA.x + ARENA.width + 120)) {
    enemy.dead = true;
    enemy.escaped = true;
  }
}

// The Warden: a boss with three phases. It enters from the top, parks,
// and fires radial rings, aimed fans and a spiral, faster as it bleeds.
export function updateBoss(state, boss, dt) {
  boss.t += dt;
  if (boss.y < boss.targetY) {
    boss.y += 60 * dt;
    return;
  }
  const hpFrac = boss.hp / boss.maxHp;
  boss.phase = hpFrac > 0.66 ? 0 : hpFrac > 0.33 ? 1 : 2;
  boss.x = 640 + Math.sin(boss.t * (0.7 + boss.phase * 0.25)) * (260 + boss.phase * 60);
  boss.y = boss.targetY + Math.sin(boss.t * 1.1) * 26;
  boss.fireTimer -= dt;
  if (boss.fireTimer <= 0) {
    if (boss.phase === 0) {
      fireRadial(state, boss, 10, TUNING.enemyBulletSpeed * 0.8, boss.t);
      boss.fireTimer = 1.7;
    } else if (boss.phase === 1) {
      fireAtPlayer(state, boss, TUNING.enemyBulletSpeed * 1.2, 0.5);
      fireAtPlayer(state, boss, TUNING.enemyBulletSpeed * 1.2, 0.5);
      fireAtPlayer(state, boss, TUNING.enemyBulletSpeed * 1.2, 0.5);
      boss.fireTimer = 1.25;
    } else {
      fireRadial(state, boss, 14, TUNING.enemyBulletSpeed * 0.95, boss.t * 1.7);
      boss.fireTimer = 1.0;
    }
  }
}

// Damage an enemy. Returns 'killed', 'shield' or 'hit'.
export function damageEnemy(state, enemy, amount) {
  if (enemy.shielded && enemy.shieldHp > 0) {
    enemy.shieldHp -= amount;
    enemy.flash = 0.08;
    if (enemy.shieldHp <= 0) enemy.shielded = false;
    return 'shield';
  }
  enemy.hp -= amount;
  enemy.flash = 0.08;
  if (enemy.hp <= 0) {
    killEnemy(state, enemy);
    return 'killed';
  }
  return 'hit';
}

export function killEnemy(state, enemy) {
  enemy.dead = true;
  burst(state, enemy.x, enemy.y, enemy.def.color, enemy.type === 'warden' ? 70 : 20);
  if (enemy.type === 'splitter' && !enemy.splitDone) {
    enemy.splitDone = true;
    for (let i = 0; i < 2; i++) {
      const mini = spawnEnemy(state, 'drifter', enemy.x + (i === 0 ? -24 : 24), enemy.y);
      mini.radius = 11;
      mini.hp = 1;
      mini.maxHp = 1;
      mini.def = { ...mini.def, score: 50 };
    }
  }
  if (enemy.type === 'warden') {
    state.boss = null;
    state.message = 'WARDEN DOWN!';
    state.messageTimer = 1.8;
    dropPowerup(state, enemy.x, enemy.y);
    dropPowerup(state, enemy.x - 60, enemy.y + 20);
  } else if (state.rand() < 0.09) {
    dropPowerup(state, enemy.x, enemy.y);
  }
}

// Touching an enemy (or a mine, or an enemy bullet) hurts the ship.
export function checkPlayerCollisions(state) {
  const player = state.player;
  if (!player || player.dead || player.invulnTimer > 0) return;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    const dist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
    if (dist < player.radius + enemy.radius - 2) {
      if (enemy.type === 'kamikaze') killEnemy(state, enemy);
      onHit(state);
      return;
    }
  }
  for (const mine of state.mines) {
    const dist = Math.hypot(player.x - mine.x, player.y - mine.y);
    if (dist < player.radius + mine.radius) {
      mine.dead = true;
      burst(state, mine.x, mine.y, '#ff8a3d', 22);
      onHit(state);
      return;
    }
  }
  for (const bullet of state.enemyBullets) {
    const dist = Math.hypot(player.x - bullet.x, player.y - bullet.y);
    if (dist < player.radius + bullet.radius - 2) {
      bullet.dead = true;
      onHit(state);
      return;
    }
    // A bullet that passes within a hair without touching is a graze.
    if (!bullet.grazed && dist < player.radius + TUNING.grazeRadius && dist >= player.radius + bullet.radius) {
      bullet.grazed = true;
      onGraze(state, player.x, player.y - 24);
    }
  }
}
