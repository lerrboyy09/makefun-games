// NEON VOID — the ship. WASD or arrows to move, mouse to aim, click or
// Space to fire, Shift to dash. The ship answers in the same frame:
// velocity is integrated from the keys every tick, never eased by a timer.

import { TUNING } from './config.js';
import { clampToArena } from './state.js';

export function createPlayer() {
  return {
    x: 640,
    y: 560,
    vx: 0,
    vy: 0,
    radius: TUNING.playerRadius,
    angle: -Math.PI / 2, // aim angle, toward the mouse
    fireTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashX: 0,
    dashY: 0,
    invulnTimer: 0,
    shieldTimer: 0,
    powerTimers: { spread: 0, rapid: 0, shield: 0, magnet: 0, slowmo: 0 },
    dead: false,
    trail: [],
  };
}

function applyPowerTimers(player, dt) {
  for (const key of Object.keys(player.powerTimers)) {
    if (player.powerTimers[key] > 0) player.powerTimers[key] -= dt;
  }
  player.shieldTimer = player.powerTimers.shield;
}

// One tick of the ship. `input` carries the live key set and mouse.
export function updatePlayer(state, input, dt) {
  const player = state.player;
  if (!player || player.dead) return;
  applyPowerTimers(player, dt);
  if (player.invulnTimer > 0) player.invulnTimer -= dt;
  if (player.dashCooldown > 0) player.dashCooldown -= dt;

  // Aim follows the mouse exactly; the ship's nose points at the cursor.
  player.angle = Math.atan2(input.mouseY - player.y, input.mouseX - player.x);

  // Dash: a short burst of speed in the movement direction, with brief
  // invulnerability. The cooldown is the price of the escape.
  if (input.dashPressed && player.dashCooldown <= 0 && player.dashTimer <= 0) {
    const moving = Math.hypot(input.moveX, input.moveY) > 0.1;
    const dx = moving ? input.moveX : Math.cos(player.angle);
    const dy = moving ? input.moveY : Math.sin(player.angle);
    const len = Math.hypot(dx, dy) || 1;
    player.dashX = dx / len;
    player.dashY = dy / len;
    player.dashTimer = TUNING.dashTime;
    player.dashCooldown = TUNING.dashCooldown;
    player.invulnTimer = Math.max(player.invulnTimer, TUNING.dashInvuln);
  }
  input.dashPressed = false;

  if (player.dashTimer > 0) {
    player.dashTimer -= dt;
    player.vx = player.dashX * TUNING.dashSpeed;
    player.vy = player.dashY * TUNING.dashSpeed;
  } else {
    player.vx += input.moveX * TUNING.playerAccel * dt;
    player.vy += input.moveY * TUNING.playerAccel * dt;
    const friction = Math.exp(-TUNING.playerFriction * dt);
    player.vx *= friction;
    player.vy *= friction;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > TUNING.playerSpeed) {
      player.vx = (player.vx / speed) * TUNING.playerSpeed;
      player.vy = (player.vy / speed) * TUNING.playerSpeed;
    }
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const clamped = clampToArena(state, player.x, player.y, player.radius);
  player.x = clamped.x;
  player.y = clamped.y;

  // The trail is the ship's last few positions, drawn as a fading comet.
  player.trail.unshift({ x: player.x, y: player.y });
  if (player.trail.length > 14) player.trail.pop();

  // Firing: hold click or Space. Spread shot fires three barrels; rapid
  // fire halves the interval. Shots inherit the ship's aim.
  player.fireTimer -= dt;
  const wantFire = input.firing || input.keys.has('Space');
  if (wantFire && player.fireTimer <= 0) {
    fireBullet(state);
    const interval = player.powerTimers.rapid > 0 ? TUNING.fireInterval * 0.55 : TUNING.fireInterval;
    player.fireTimer = interval;
  }
}

export function fireBullet(state) {
  const player = state.player;
  state.shotsFired += 1;
  const spread = player.powerTimers.spread > 0;
  const angles = spread ? [-0.16, 0, 0.16] : [0];
  for (const offset of angles) {
    const angle = player.angle + offset;
    state.bullets.push({
      x: player.x + Math.cos(angle) * (player.radius + 6),
      y: player.y + Math.sin(angle) * (player.radius + 6),
      vx: Math.cos(angle) * TUNING.bulletSpeed,
      vy: Math.sin(angle) * TUNING.bulletSpeed,
      radius: TUNING.bulletRadius,
      damage: 1,
      t: 0,
      dead: false,
    });
  }
}

// The magnet power-up pulls nearby power-ups toward the ship.
export function magnetPull(state, dt) {
  const player = state.player;
  if (!player || player.powerTimers.magnet <= 0) return;
  for (const powerup of state.powerups) {
    const dx = player.x - powerup.x;
    const dy = player.y - powerup.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < 260) {
      powerup.x += (dx / dist) * 320 * dt;
      powerup.y += (dy / dist) * 320 * dt;
    }
  }
}
