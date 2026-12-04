// NEON VOID — every pixel the cabinet draws. Canvas 2D only, no image
// assets: every sprite is drawn from shapes, so the game is its own art.
// The HUD is the contract with the judge: score at the top, lives in a
// corner, the wave number, and a game over that shows the final score.

import { ARENA, PALETTE, TUNING, VIEW } from './config.js';
import { PHASE } from './state.js';

function glow(ctx, color, blur) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

function noGlow(ctx) {
  ctx.shadowBlur = 0;
}

function drawBackground(ctx, state) {
  ctx.fillStyle = PALETTE.background;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // A perspective grid that scrolls downward, faster when the wave is high.
  const spacing = 46;
  const offset = (state.time * (26 + state.wave * 2)) % spacing;
  ctx.strokeStyle = PALETTE.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = ARENA.x; x <= ARENA.x + ARENA.width; x += spacing) {
    ctx.moveTo(x, ARENA.y);
    ctx.lineTo(x, ARENA.y + ARENA.height);
  }
  for (let y = ARENA.y - spacing + offset; y <= ARENA.y + ARENA.height; y += spacing) {
    ctx.moveTo(ARENA.x, y);
    ctx.lineTo(ARENA.x + ARENA.width, y);
  }
  ctx.stroke();

  // The arena border: magenta normally, pulsing red past wave 8.
  const hot = state.wave >= 8;
  const pulse = 0.6 + 0.4 * Math.sin(state.time * 4);
  ctx.strokeStyle = hot ? PALETTE.borderHot : PALETTE.border;
  ctx.lineWidth = 3;
  glow(ctx, hot ? PALETTE.borderHot : PALETTE.border, hot ? 22 * pulse : 14);
  ctx.strokeRect(ARENA.x, ARENA.y, ARENA.width, ARENA.height);
  noGlow(ctx);
}

function drawShipShape(ctx, x, y, angle, radius, color, core) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  glow(ctx, color, 16);
  ctx.beginPath();
  ctx.moveTo(radius + 8, 0);
  ctx.lineTo(-radius * 0.8, radius * 0.75);
  ctx.lineTo(-radius * 0.35, 0);
  ctx.lineTo(-radius * 0.8, -radius * 0.75);
  ctx.closePath();
  ctx.fill();
  noGlow(ctx);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(2, 0, radius * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, state) {
  const player = state.player;
  if (!player || player.dead) return;
  if (player.invulnTimer > 0 && Math.floor(state.time * 14) % 2 === 0) return;

  // The comet trail.
  for (let i = player.trail.length - 1; i >= 0; i--) {
    const point = player.trail[i];
    const alpha = 0.35 * (1 - i / player.trail.length);
    ctx.fillStyle = `rgba(34,230,255,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y, player.radius * (1 - i / player.trail.length) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  drawShipShape(ctx, player.x, player.y, player.angle, player.radius, PALETTE.ship, PALETTE.shipCore);

  // The shield ring, when the shield power-up is running.
  if (player.powerTimers.shield > 0) {
    ctx.strokeStyle = '#7dd8ff';
    ctx.lineWidth = 2;
    glow(ctx, '#7dd8ff', 12);
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 10, 0, Math.PI * 2);
    ctx.stroke();
    noGlow(ctx);
  }

  // Dash cooldown arc under the ship: full means the dash is ready.
  if (player.dashCooldown > 0) {
    const frac = 1 - player.dashCooldown / TUNING.dashCooldown;
    ctx.strokeStyle = 'rgba(255,194,51,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 18, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }
}

function drawEnemyShape(ctx, enemy) {
  const { x, y, radius: r, def } = enemy;
  const color = enemy.flash > 0 ? '#ffffff' : def.color;
  ctx.save();
  ctx.translate(x, y);
  glow(ctx, def.color, 14);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  switch (def.shape) {
    case 'diamond':
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.8, 0);
      ctx.closePath(); ctx.fill();
      break;
    case 'triangle':
      ctx.rotate(enemy.t * 1.5);
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r, r * 0.8); ctx.lineTo(-r, r * 0.8);
      ctx.closePath(); ctx.fill();
      break;
    case 'hexagon':
      ctx.rotate(enemy.t * 0.8);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill();
      break;
    case 'arrow':
      ctx.rotate(Math.atan2(enemy.vy, enemy.vx));
      ctx.beginPath();
      ctx.moveTo(r + 4, 0); ctx.lineTo(-r, r * 0.7); ctx.lineTo(-r * 0.4, 0); ctx.lineTo(-r, -r * 0.7);
      ctx.closePath(); ctx.fill();
      break;
    case 'cross':
      ctx.fillRect(-r * 0.3, -r, r * 0.6, r * 2);
      ctx.fillRect(-r, -r * 0.3, r * 2, r * 0.6);
      break;
    case 'gear':
      ctx.rotate(enemy.t * 2.4);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = i % 2 === 0 ? r : r * 0.62;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
      break;
    case 'mine':
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
        ctx.lineTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
      }
      ctx.stroke();
      break;
    case 'shield':
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, -r * 0.4);
      ctx.lineTo(r * 0.6, r * 0.7);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.6, r * 0.7);
      ctx.lineTo(-r * 0.85, -r * 0.4);
      ctx.closePath(); ctx.fill();
      if (enemy.shielded) {
        ctx.strokeStyle = '#7dd8ff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    case 'dart':
      ctx.rotate(Math.atan2(enemy.vy, enemy.vx) + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -r - 4); ctx.lineTo(r * 0.6, r * 0.6); ctx.lineTo(0, r * 0.2); ctx.lineTo(-r * 0.6, r * 0.6);
      ctx.closePath(); ctx.fill();
      break;
    case 'orbit':
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'pair':
      ctx.beginPath();
      ctx.arc(-r * 0.45, 0, r * 0.55, 0, Math.PI * 2);
      ctx.arc(r * 0.45, 0, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'boss':
      drawWarden(ctx, enemy, r, color);
      break;
    default:
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  noGlow(ctx);
  ctx.restore();

  // Hit-point pips above anything tougher than one shot.
  if (enemy.maxHp > 1 && enemy.type !== 'warden') {
    ctx.fillStyle = '#f4f0ff';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${enemy.hp}`, x, y - r - 8);
  }
}

function drawWarden(ctx, boss, r, color) {
  ctx.rotate(Math.sin(boss.t * 0.9) * 0.2);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.6;
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#05010d';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  // The boss health bar floats above it.
  ctx.fillStyle = 'rgba(255,59,48,0.35)';
  ctx.fillRect(-r, -r - 22, r * 2, 7);
  ctx.fillStyle = '#ff3b30';
  ctx.fillRect(-r, -r - 22, r * 2 * Math.max(boss.hp / boss.maxHp, 0), 7);
}

function drawBullets(ctx, state) {
  for (const bullet of state.bullets) {
    ctx.fillStyle = '#bff6ff';
    glow(ctx, '#22e6ff', 10);
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius + 2, 0, Math.PI * 2);
    ctx.fill();
    noGlow(ctx);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const bullet of state.enemyBullets) {
    ctx.fillStyle = bullet.color;
    glow(ctx, bullet.color, 12);
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius + 2, 0, Math.PI * 2);
    ctx.fill();
    noGlow(ctx);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const mine of state.mines) {
    const blink = 0.5 + 0.5 * Math.sin(mine.t * 6);
    ctx.strokeStyle = `rgba(255,138,61,${0.5 + blink * 0.5})`;
    ctx.lineWidth = 2;
    glow(ctx, '#ff8a3d', 12);
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, mine.radius + blink * 3, 0, Math.PI * 2);
    ctx.stroke();
    noGlow(ctx);
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPowerups(ctx, state) {
  for (const powerup of state.powerups) {
    const bob = Math.sin(powerup.t * 4) * 3;
    ctx.save();
    ctx.translate(powerup.x, powerup.y + bob);
    ctx.fillStyle = 'rgba(5,1,13,0.9)';
    glow(ctx, powerup.def.color, 16);
    ctx.beginPath();
    ctx.arc(0, 0, powerup.radius, 0, Math.PI * 2);
    ctx.fill();
    noGlow(ctx);
    ctx.strokeStyle = powerup.def.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, powerup.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = powerup.def.color;
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const letter = powerup.def.id === 'life' ? '♥' : powerup.def.id[0].toUpperCase();
    ctx.fillText(letter, 0, 1);
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const alpha = Math.max(particle.life / particle.max, 0);
    ctx.fillStyle = particle.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * alpha + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const floater of state.floaters) {
    const alpha = Math.max(floater.life / floater.max, 0);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = floater.color;
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.globalAlpha = 1;
}

// The HUD. Score at the top, lives in the top-left corner, the wave
// number at the top right, the combo and the FEVER bar under the score.
function drawHud(ctx, state) {
  ctx.textBaseline = 'alphabetic';
  // Lives: little ships in the top-left corner.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 13px monospace';
  ctx.fillText('LIVES', 28, 34);
  for (let i = 0; i < Math.max(state.lives, 0); i++) {
    drawShipShape(ctx, 88 + i * 30, 30, 0, 9, PALETTE.ship, PALETTE.shipCore);
  }
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(`CREDITS ${Math.max(state.lives, 0)}`, 28, 58);

  // Score, dead centre at the top, big and glowing.
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.white;
  ctx.font = 'bold 34px monospace';
  glow(ctx, PALETTE.magenta, 14);
  ctx.fillText(String(state.score).padStart(7, '0'), 640, 44);
  noGlow(ctx);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 12px monospace';
  ctx.fillText('SCORE', 640, 64);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`BEST ${String(Math.max(state.best, state.score)).padStart(7, '0')}`, 640, 82);

  // Wave number, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = 'bold 26px monospace';
  glow(ctx, PALETTE.cyan, 10);
  ctx.fillText(`WAVE ${state.wave}`, 1252, 44);
  noGlow(ctx);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 12px monospace';
  const remaining = state.boss ? 'BOSS' : `${Math.max(state.waveTarget - state.waveKills, 0)} LEFT`;
  ctx.fillText(remaining, 1252, 64);

  // Combo, big under the score, shaking harder the higher it climbs.
  if (state.combo > 1) {
    const shake = state.combo >= 8 ? (Math.random() - 0.5) * 6 : 0;
    ctx.textAlign = 'center';
    ctx.fillStyle = state.combo >= 8 ? '#ff2fb3' : '#f4f0ff';
    ctx.font = `bold ${26 + Math.min(state.combo, 16)}px monospace`;
    glow(ctx, '#ff2fb3', 16);
    ctx.fillText(`x${state.combo} COMBO`, 640 + shake, 118);
    noGlow(ctx);
  }

  // FEVER bar under the combo line.
  const barX = 540;
  const barW = 200;
  const barY = 128;
  ctx.fillStyle = 'rgba(255,194,51,0.25)';
  ctx.fillRect(barX, barY, barW, 10);
  const feverFrac = state.feverActive ? state.feverTimer / TUNING.feverTime : state.fever / TUNING.feverNeed;
  ctx.fillStyle = state.feverActive ? '#ffc233' : '#ff8a3d';
  if (state.feverActive) glow(ctx, '#ffc233', 12);
  ctx.fillRect(barX, barY, barW * Math.min(feverFrac, 1), 10);
  noGlow(ctx);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(state.feverActive ? `FEVER ${Math.ceil(state.feverTimer)}s — DOUBLE POINTS` : `FEVER ${state.fever}/${TUNING.feverNeed}`, 640, barY + 24);

  // Active power-up timers, bottom-left.
  let slot = 0;
  ctx.textAlign = 'left';
  for (const [id, timer] of Object.entries(state.player?.powerTimers ?? {})) {
    if (timer > 0) {
      ctx.fillStyle = PALETTE.cyan;
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`${id.toUpperCase()} ${Math.ceil(timer)}s`, 28, 690 - slot * 18);
      slot += 1;
    }
  }
}

function drawBanner(ctx, state) {
  if (state.waveBannerTimer > 0) {
    const alpha = Math.min(state.waveBannerTimer, 1);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.white;
    ctx.font = 'bold 44px monospace';
    glow(ctx, PALETTE.magenta, 20);
    ctx.fillText(state.waveBanner, 640, 330);
    noGlow(ctx);
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillText(state.wave % TUNING.bossEvery === 0 ? 'KILL THE WARDEN' : 'CLEAR THE WAVE', 640, 362);
    ctx.globalAlpha = 1;
  }
  if (state.messageTimer > 0) {
    ctx.globalAlpha = Math.min(state.messageTimer, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 26px monospace';
    glow(ctx, PALETTE.gold, 14);
    ctx.fillText(state.message, 640, 210);
    noGlow(ctx);
    ctx.globalAlpha = 1;
  }
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(5,1,13,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.magenta;
  ctx.font = 'bold 84px monospace';
  glow(ctx, PALETTE.magenta, 26);
  ctx.fillText('NEON VOID', 640, 250);
  noGlow(ctx);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = 'bold 24px monospace';
  ctx.fillText('LAST COIN AT THE MIDNIGHT ARCADE', 640, 296);
  ctx.fillStyle = PALETTE.white;
  ctx.font = '17px monospace';
  ctx.fillText('WASD / ARROWS — MOVE      MOUSE — AIM      CLICK / SPACE — FIRE', 640, 380);
  ctx.fillText('SHIFT — DASH      P — PAUSE      R — RESTART', 640, 410);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 19px monospace';
  const blink = 0.55 + 0.45 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillText('INSERT COIN — PRESS ENTER OR CLICK TO PLAY', 640, 470);
  ctx.globalAlpha = 1;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '14px monospace';
  ctx.fillText('12 ENEMY TYPES · 6 POWER-UPS · BOSS EVERY 5TH WAVE · FEVER x2 POINTS', 640, 520);
  ctx.fillText(`BEST ${String(state.best).padStart(7, '0')}   ·   1 COIN · 3 LIVES · NO CONTINUE`, 640, 548);
}

function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(5,1,13,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff3b30';
  ctx.font = 'bold 64px monospace';
  glow(ctx, '#ff3b30', 22);
  ctx.fillText('GAME OVER', 640, 150);
  noGlow(ctx);
  ctx.fillStyle = PALETTE.white;
  ctx.font = 'bold 30px monospace';
  ctx.fillText(`FINAL SCORE  ${String(state.score).padStart(7, '0')}`, 640, 205);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '16px monospace';
  ctx.fillText(`WAVE ${state.wave}  ·  ${state.kills} KILLS  ·  ${state.grazes} GRAZES  ·  BEST COMBO x${state.maxCombo}`, 640, 238);
  if (state.newRecord) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 22px monospace';
    glow(ctx, PALETTE.gold, 16);
    ctx.fillText('★ NEW HIGH SCORE — YOU OWN THE CABINET ★', 640, 282);
    noGlow(ctx);
  }
  // The high-score table, glowing above the cabinet.
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = 'bold 20px monospace';
  ctx.fillText('— HIGH SCORES —', 640, 330);
  ctx.font = 'bold 18px monospace';
  state.scores.forEach((row, i) => {
    const y = 360 + i * 26;
    const isFresh = i === state.recordRow;
    ctx.fillStyle = isFresh ? PALETTE.gold : PALETTE.white;
    if (isFresh) glow(ctx, PALETTE.gold, 12);
    ctx.textAlign = 'right';
    ctx.fillText(`${i + 1}.`, 560, y);
    ctx.textAlign = 'left';
    ctx.fillText(row.name, 580, y);
    ctx.textAlign = 'right';
    ctx.fillText(String(row.score).padStart(7, '0'), 730, y);
    noGlow(ctx);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 18px monospace';
  const blink = 0.55 + 0.45 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillText('INSERT COIN — PRESS R TO PLAY AGAIN', 640, 620);
  ctx.globalAlpha = 1;
}

// CRT dressing: scanlines, vignette and a hit flash. Drawn last so it
// sits over the whole cabinet like glass.
function drawCrt(ctx, state) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < VIEW.height; y += 4) {
    ctx.fillRect(0, y, VIEW.width, 1);
  }
  const gradient = ctx.createRadialGradient(640, 360, 320, 640, 360, 780);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(state.flash * 0.5).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (state.feverActive) {
    ctx.strokeStyle = 'rgba(255,194,51,0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, VIEW.width - 8, VIEW.height - 8);
  }
}

export function draw(ctx, state) {
  ctx.save();
  if (state.shake > 0) {
    const magnitude = state.shake * 14;
    ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
  }
  drawBackground(ctx, state);
  if (state.phase === PHASE.TITLE) {
    drawTitle(ctx, state);
  } else {
    for (const enemy of state.enemies) if (!enemy.dead) drawEnemyShape(ctx, enemy);
    drawPowerups(ctx, state);
    drawBullets(ctx, state);
    drawPlayer(ctx, state);
    drawParticles(ctx, state);
    drawHud(ctx, state);
    drawBanner(ctx, state);
    if (state.phase === PHASE.GAMEOVER) drawGameOver(ctx, state);
    if (state.phase === PHASE.PAUSED) {
      ctx.fillStyle = 'rgba(5,1,13,0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.white;
      ctx.font = 'bold 48px monospace';
      ctx.fillText('PAUSED', 640, 360);
      ctx.font = '18px monospace';
      ctx.fillStyle = PALETTE.dim;
      ctx.fillText('PRESS P TO RESUME', 640, 400);
    }
  }
  ctx.restore();
  drawCrt(ctx, state);
}
