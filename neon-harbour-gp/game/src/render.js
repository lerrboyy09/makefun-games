// render.js — everything the player sees, drawn on one canvas.
// The static world (water, docks, asphalt, kerbs, start gantry) is painted
// once onto an offscreen canvas; each frame draws that layer, then the
// cars, rain, spray and skid marks, then the HUD. The HUD is drawn in the
// canvas itself so it is readable in every screenshot: lap, speed,
// position and finish-line progress are on the artifact, never in a feed.

import { TRACK, TRACK_HALF_WIDTH, START_INDEX, isHairpin } from './track.js';
import { TOTAL_LAPS } from './race.js';

const VIEW_W = 1280;
const VIEW_H = 720;

// World bounds, with a margin for the harbour backdrop.
const WORLD = { x: 180, y: 60, w: 2520, h: 1560 };

// Neon palette: cyan player, magenta rivals, amber lights on dark water.
const ASPHALT = '#23262e';
const ASPHALT_EDGE = '#3a3f4d';
const WATER = '#0a1626';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.staticLayer = null;
    this.skids = [];      // {x, y, angle, life} tyre marks, fade slowly
    this.spray = [];      // {x, y, vx, vy, life} rain spray behind cars
    this.sparks = [];     // {x, y, vx, vy, life} wall-scrape sparks
    this.rain = [];       // screen-space rain streaks
    for (let i = 0; i < 130; i++) {
      this.rain.push({
        x: Math.random() * VIEW_W, y: Math.random() * VIEW_H,
        len: 14 + Math.random() * 18, speed: 520 + Math.random() * 260,
      });
    }
    this.buildStaticLayer();
  }

  // Paint the world once: night water, dock silhouettes, the asphalt loop
  // with kerbs, centre dashes, the checkered start line and the gantry.
  buildStaticLayer() {
    const layer = document.createElement('canvas');
    layer.width = WORLD.w;
    layer.height = WORLD.h;
    const c = layer.getContext('2d');
    // Night harbour water.
    const water = c.createLinearGradient(0, 0, 0, WORLD.h);
    water.addColorStop(0, '#0b1a2e');
    water.addColorStop(0.5, '#081222');
    water.addColorStop(1, '#0a1826');
    c.fillStyle = water;
    c.fillRect(0, 0, WORLD.w, WORLD.h);
    // Distant city glow along the top edge.
    const glow = c.createLinearGradient(0, 0, WORLD.w, 0);
    glow.addColorStop(0, 'rgba(34,211,238,0.10)');
    glow.addColorStop(0.5, 'rgba(244,114,182,0.10)');
    glow.addColorStop(1, 'rgba(250,204,21,0.08)');
    c.fillStyle = glow;
    c.fillRect(0, 0, WORLD.w, 120);
    this.paintDocks(c);
    this.paintTrack(c);
    this.paintStartLine(c);
    this.staticLayer = layer;
  }

  // Container stacks, cranes and warehouses outside the loop. They sit
  // clear of the asphalt because the loop's bounding box leaves them room.
  paintDocks(c) {
    const cols = ['#17324a', '#1d3a52', '#14304a', '#1a2f47'];
    const rng = mulberry(20261202);
    // Container stacks along the top and the left.
    for (let i = 0; i < 26; i++) {
      const x = 220 + rng() * 2100;
      const y = 90 + rng() * 90;
      const w = 90 + rng() * 130;
      const h = 26 + rng() * 22;
      c.fillStyle = cols[Math.floor(rng() * cols.length)];
      c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(250,204,21,0.25)';
      c.fillRect(x, y, w, 3);
    }
    // Two gantry cranes on the right, drawn as simple silhouettes.
    for (const [cx, cy] of [[2380, 700], [2400, 1150]]) {
      c.strokeStyle = '#274b6b';
      c.lineWidth = 10;
      c.beginPath();
      c.moveTo(cx - 60, cy + 130); c.lineTo(cx - 60, cy - 60);
      c.moveTo(cx + 60, cy + 130); c.lineTo(cx + 60, cy - 60);
      c.moveTo(cx - 110, cy - 60); c.lineTo(cx + 120, cy - 60);
      c.moveTo(cx + 60, cy - 60); c.lineTo(cx + 150, cy + 10);
      c.stroke();
      c.fillStyle = '#facc15';
      c.fillRect(cx - 8, cy - 52, 16, 16);
    }
    // Warehouse blocks bottom-left and bottom-right, clear of the straight.
    c.fillStyle = '#12283e';
    c.fillRect(240, 1180, 180, 110);
    c.fillRect(2260, 1180, 170, 110);
    c.fillStyle = 'rgba(34,211,238,0.35)';
    for (let i = 0; i < 5; i++) {
      c.fillRect(255 + i * 32, 1200, 18, 12);
      c.fillRect(2275 + i * 30, 1200, 18, 12);
    }
    // Mooring bollards and light posts along the dockside straight.
    c.fillStyle = '#2c4a63';
    for (let x = 320; x < 2360; x += 160) c.fillRect(x, 1440, 14, 10);
  }

  paintTrack(c) {
    const { samples, count } = TRACK;
    const path = (offset) => {
      c.beginPath();
      for (let i = 0; i <= count; i++) {
        const s = samples[i % count];
        const nx = Math.cos(s.angle + Math.PI / 2) * offset;
        const ny = Math.sin(s.angle + Math.PI / 2) * offset;
        if (i === 0) c.moveTo(s.x - WORLD.x + nx, s.y - WORLD.y + ny);
        else c.lineTo(s.x - WORLD.x + nx, s.y - WORLD.y + ny);
      }
      c.closePath();
    };
    // Runoff glow, then the asphalt body.
    path(TRACK_HALF_WIDTH + 26);
    c.fillStyle = '#1b2436';
    c.fill();
    path(TRACK_HALF_WIDTH + 4);
    c.fillStyle = ASPHALT_EDGE;
    c.fill();
    path(TRACK_HALF_WIDTH - 6);
    c.fillStyle = ASPHALT;
    c.fill();
    // Asphalt speckle: faint lighter patches so the road reads as wet tarmac.
    const rng = mulberry(77);
    c.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 500; i++) {
      const s = samples[Math.floor(rng() * count)];
      const off = (rng() - 0.5) * (TRACK_HALF_WIDTH * 1.6);
      const nx = Math.cos(s.angle + Math.PI / 2) * off;
      const ny = Math.sin(s.angle + Math.PI / 2) * off;
      c.fillRect(s.x - WORLD.x + nx, s.y - WORLD.y + ny, 8 + rng() * 20, 4 + rng() * 8);
    }
    // Neon edge lines: cyan outside, magenta inside.
    const edge = (offset, color, width) => {
      c.beginPath();
      for (let i = 0; i <= count; i++) {
        const s = samples[i % count];
        const nx = Math.cos(s.angle + Math.PI / 2) * offset;
        const ny = Math.sin(s.angle + Math.PI / 2) * offset;
        if (i === 0) c.moveTo(s.x - WORLD.x + nx, s.y - WORLD.y + ny);
        else c.lineTo(s.x - WORLD.x + nx, s.y - WORLD.y + ny);
      }
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    };
    edge(TRACK_HALF_WIDTH - 2, '#22d3ee', 3);
    edge(-TRACK_HALF_WIDTH + 2, '#f472b6', 3);
    // Centre dashes.
    c.setLineDash([26, 34]);
    c.beginPath();
    for (let i = 0; i <= count; i++) {
      const s = samples[i % count];
      if (i === 0) c.moveTo(s.x - WORLD.x, s.y - WORLD.y);
      else c.lineTo(s.x - WORLD.x, s.y - WORLD.y);
    }
    c.strokeStyle = 'rgba(250,204,21,0.75)';
    c.lineWidth = 3;
    c.stroke();
    c.setLineDash([]);
    // Red/white kerbs on the sharp corners (curvature above a threshold).
    for (let i = 0; i < count; i += 2) {
      const s = samples[i];
      if (Math.abs(s.curvature) < 0.0016) continue;
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      const side = s.curvature > 0 ? 1 : -1; // kerb on the outside
      const kx = s.x - WORLD.x + nx * side * (TRACK_HALF_WIDTH - 2);
      const ky = s.y - WORLD.y + ny * side * (TRACK_HALF_WIDTH - 2);
      c.fillStyle = (Math.floor(i / 2) % 2 === 0) ? '#ef4444' : '#f8fafc';
      c.save();
      c.translate(kx, ky);
      c.rotate(s.angle);
      c.fillRect(-7, -4, 14, 8);
      c.restore();
    }
    // Puddles: pale streaks that catch the neon.
    c.fillStyle = 'rgba(148,197,255,0.07)';
    for (let i = 0; i < 40; i++) {
      const s = samples[Math.floor(mulberry(900 + i)() * count)];
      const off = (mulberry(400 + i)() - 0.5) * 60;
      const nx = Math.cos(s.angle + Math.PI / 2) * off;
      const ny = Math.sin(s.angle + Math.PI / 2) * off;
      c.beginPath();
      c.ellipse(s.x - WORLD.x + nx, s.y - WORLD.y + ny, 26 + i, 9, s.angle, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Checkered start/finish band across the dockside straight + gantry posts.
  paintStartLine(c) {
    const s = TRACK.samples[START_INDEX];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const half = TRACK_HALF_WIDTH - 2;
    c.save();
    c.translate(s.x - WORLD.x, s.y - WORLD.y);
    c.rotate(s.angle);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 12; col++) {
        c.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
        c.fillRect(-7 + row * 14, -half + col * ((half * 2) / 12), 14, (half * 2) / 12);
      }
    }
    c.restore();
    // Gantry posts + banner above the line.
    c.fillStyle = '#22d3ee';
    c.fillRect(s.x - WORLD.x + nx * (half + 8) - 4, s.y - WORLD.y + ny * (half + 8) - 26, 8, 26);
    c.fillRect(s.x - WORLD.x - nx * (half + 8) - 4, s.y - WORLD.y - ny * (half + 8) - 26, 8, 26);
    c.fillStyle = '#0f172a';
    c.fillRect(s.x - WORLD.x - half - 8, s.y - WORLD.y - ny * (half + 8) - 40, (half + 8) * 2, 16);
    c.fillStyle = '#facc15';
    c.font = 'bold 11px monospace';
    c.textAlign = 'center';
    c.fillText('NEON HARBOUR GP', s.x - WORLD.x, s.y - WORLD.y - ny * (half + 8) - 28);
  }

  // ---- per-frame drawing ----

  // Camera: follow the player, zoom out slightly with speed.
  cameraFor(player) {
    const zoom = 1.25 - Math.min(0.17, Math.abs(player.speed) / 430 * 0.17);
    return {
      zoom,
      ox: VIEW_W / 2 - (player.x - WORLD.x) * zoom,
      oy: VIEW_H / 2 - (player.y - WORLD.y) * zoom,
    };
  }

  worldToScreen(cam, x, y) {
    return { x: (x - WORLD.x) * cam.zoom + cam.ox, y: (y - WORLD.y) * cam.zoom + cam.oy };
  }

  drawWorld(state, dt) {
    const c = this.ctx;
    const cam = this.cameraFor(state.player);
    c.save();
    c.clearRect(0, 0, VIEW_W, VIEW_H);
    c.fillStyle = WATER;
    c.fillRect(0, 0, VIEW_W, VIEW_H);
    // Static layer, mapped through the camera.
    c.save();
    c.translate(cam.ox, cam.oy);
    c.scale(cam.zoom, cam.zoom);
    c.drawImage(this.staticLayer, 0, 0);
    this.drawSkids(c);
    c.restore();
    // Cars, spray and sparks in world space.
    c.save();
    c.translate(cam.ox, cam.oy);
    c.scale(cam.zoom, cam.zoom);
    for (const car of state.cars) this.drawCar(c, car, state);
    this.drawParticles(c, dt);
    c.restore();
    // Rain and vignette in screen space.
    this.drawRain(c, dt);
    this.drawVignette(c);
  }

  drawSkids(c) {
    for (const s of this.skids) {
      c.globalAlpha = Math.max(0, s.life * 0.5);
      c.fillStyle = '#0b0d12';
      c.save();
      c.translate(s.x - WORLD.x, s.y - WORLD.y);
      c.rotate(s.angle);
      c.fillRect(-14, -7, 28, 4);
      c.fillRect(-14, 3, 28, 4);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  drawCar(c, car, state) {
    const x = car.x - WORLD.x;
    const y = car.y - WORLD.y;
    c.save();
    c.translate(x, y);
    // Neon underglow.
    c.globalAlpha = 0.35;
    c.fillStyle = car.driver.color;
    c.beginPath();
    c.ellipse(0, 2, 24, 15, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    c.rotate(car.heading);
    // Boost flame.
    if (car.boostTimer > 0) {
      c.fillStyle = '#fb923c';
      c.beginPath();
      c.moveTo(-20, -6);
      c.lineTo(-34 - Math.random() * 10, 0);
      c.lineTo(-20, 6);
      c.closePath();
      c.fill();
    }
    // Body: rounded rectangle with a darker nose stripe.
    c.fillStyle = car.driver.color;
    roundRect(c, -19, -10, 38, 20, 6);
    c.fill();
    c.fillStyle = car.driver.dark;
    roundRect(c, -19, -10, 12, 20, 6);
    c.fill();
    // Cabin + windshield.
    c.fillStyle = '#0f172a';
    roundRect(c, -4, -8, 14, 16, 4);
    c.fill();
    c.fillStyle = 'rgba(148,197,255,0.85)';
    c.fillRect(6, -7, 3, 14);
    // Number roundel on the roof.
    c.fillStyle = '#f8fafc';
    c.beginPath();
    c.arc(0, 0, 6.5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#0f172a';
    c.font = 'bold 8px monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(car.driver.num), 0, 0.5);
    // Headlight cones in the rain.
    c.globalAlpha = 0.16;
    c.fillStyle = '#fef9c3';
    c.beginPath();
    c.moveTo(18, -7);
    c.lineTo(64, -26);
    c.lineTo(64, 26);
    c.lineTo(18, 7);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
    c.restore();
    // Name tag above the car (readable in screenshots).
    c.font = 'bold 11px monospace';
    c.textAlign = 'center';
    c.fillStyle = car.driver.isPlayer ? '#22d3ee' : '#e2e8f0';
    c.fillText(car.driver.name, x, y - 26);
    if (car.driver.isPlayer) {
      c.fillStyle = '#facc15';
      c.beginPath();
      c.moveTo(x, y - 40);
      c.lineTo(x - 5, y - 48);
      c.lineTo(x + 5, y - 48);
      c.closePath();
      c.fill();
    }
  }

  drawParticles(c, dt) {
    // Spray: kicked up behind fast cars on the wet road.
    for (const p of this.spray) {
      c.globalAlpha = Math.max(0, p.life * 0.5);
      c.fillStyle = '#bae6fd';
      c.fillRect(p.x - WORLD.x, p.y - WORLD.y, 3, 3);
    }
    for (const p of this.sparks) {
      c.globalAlpha = Math.max(0, p.life);
      c.fillStyle = '#fde047';
      c.fillRect(p.x - WORLD.x, p.y - WORLD.y, 3, 3);
    }
    c.globalAlpha = 1;
  }

  drawRain(c, dt) {
    c.strokeStyle = 'rgba(186,230,253,0.28)';
    c.lineWidth = 1;
    c.beginPath();
    for (const r of this.rain) {
      r.y += r.speed * dt;
      r.x += r.speed * 0.22 * dt;
      if (r.y > VIEW_H + 20) { r.y = -20; r.x = Math.random() * VIEW_W; }
      if (r.x > VIEW_W + 20) r.x = -20;
      c.moveTo(r.x, r.y);
      c.lineTo(r.x - r.len * 0.22, r.y + r.len);
    }
    c.stroke();
  }

  drawVignette(c) {
    const g = c.createRadialGradient(640, 360, 300, 640, 360, 780);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(2,6,23,0.5)');
    c.fillStyle = g;
    c.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  // ---- HUD: lap, speed, position, finish progress — all on the artifact ----

  drawHUD(state) {
    const c = this.ctx;
    const p = state.player;
    const pos = state.positions.get(p) ?? 6;
    c.textBaseline = 'alphabetic';
    // Top-left: race title + lap + time.
    panel(c, 16, 14, 250, 86, 'rgba(2,6,23,0.72)');
    c.fillStyle = '#22d3ee';
    c.font = 'bold 15px monospace';
    c.textAlign = 'left';
    c.fillText('NEON HARBOUR GP', 30, 38);
    c.fillStyle = '#f8fafc';
    c.font = 'bold 26px monospace';
    c.fillText(`LAP ${Math.min(p.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 70);
    c.fillStyle = '#94a3b8';
    c.font = '16px monospace';
    c.fillText(`TIME ${fmtTime(state.clock)}`, 30, 92);
    // Top-centre: position, big.
    panel(c, VIEW_W / 2 - 90, 14, 180, 64, 'rgba(2,6,23,0.72)');
    c.fillStyle = '#facc15';
    c.font = 'bold 34px monospace';
    c.textAlign = 'center';
    c.fillText(`P${pos}/6`, VIEW_W / 2, 58);
    c.fillStyle = '#94a3b8';
    c.font = '12px monospace';
    c.fillText(state.phase === 'countdown' ? 'GRID' : p.finished ? 'FINISHED' : 'RACING', VIEW_W / 2, 72);
    // Top-right: speed + boost charges.
    panel(c, VIEW_W - 226, 14, 210, 86, 'rgba(2,6,23,0.72)');
    c.fillStyle = '#f8fafc';
    c.font = 'bold 40px monospace';
    c.textAlign = 'right';
    c.fillText(String(p.kmh()), VIEW_W - 96, 58);
    c.fillStyle = '#94a3b8';
    c.font = '15px monospace';
    c.fillText('km/h', VIEW_W - 34, 56);
    c.textAlign = 'left';
    c.fillStyle = '#fb923c';
    c.font = 'bold 14px monospace';
    c.fillText(`BOOST ${'●'.repeat(p.boosts)}${'○'.repeat(3 - p.boosts)}`, VIEW_W - 212, 88);
    // Bottom: race progress bar with every car + the finish flag.
    const barX = 300, barY = VIEW_H - 34, barW = VIEW_W - 600;
    panel(c, barX - 14, barY - 12, barW + 28, 34, 'rgba(2,6,23,0.72)');
    c.fillStyle = '#334155';
    c.fillRect(barX, barY, barW, 8);
    c.fillStyle = '#22d3ee';
    const prog = Math.min(1, Math.max(0, p.totalProgress / (TOTAL_LAPS * TRACK.length)));
    c.fillRect(barX, barY, barW * prog, 8);
    c.fillStyle = '#f8fafc';
    c.font = 'bold 13px monospace';
    c.textAlign = 'left';
    // Small checkered flag drawn by hand (no emoji — headless fonts vary).
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        c.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
        c.fillRect(barX + barW + 4 + col * 7, barY - 2 + row * 7, 7, 7);
      }
    }
    for (const car of state.cars) {
      const cp = Math.min(1, Math.max(0, car.totalProgress / (TOTAL_LAPS * TRACK.length)));
      const cx = barX + barW * cp;
      c.fillStyle = car.driver.color;
      c.beginPath();
      c.arc(cx, barY + 4, car.driver.isPlayer ? 7 : 5, 0, Math.PI * 2);
      c.fill();
      if (car.driver.isPlayer) {
        c.strokeStyle = '#f8fafc';
        c.lineWidth = 2;
        c.stroke();
      }
    }
    c.fillStyle = '#94a3b8';
    c.font = '12px monospace';
    c.fillText('RACE PROGRESS — FINISH LINE', barX, barY - 18);
    // Bottom-left: minimap with car dots.
    this.drawMinimap(c, state);
    // Bottom-right: boost button (mouse) + hints.
    panel(c, VIEW_W - 226, VIEW_H - 92, 210, 78, 'rgba(2,6,23,0.72)');
    c.fillStyle = p.boosts > 0 ? '#fb923c' : '#475569';
    c.font = 'bold 16px monospace';
    c.textAlign = 'center';
    c.fillText(p.boosts > 0 ? '[ SPACE ] BOOST' : 'BOOST EMPTY', VIEW_W - 121, VIEW_H - 62);
    c.fillStyle = '#94a3b8';
    c.font = '11px monospace';
    c.fillText('WASD drive · P pause · M mute', VIEW_W - 121, VIEW_H - 38);
    // Centre messages.
    if (state.phase === 'countdown') {
      const n = state.countdownValue;
      c.fillStyle = n === 'GO!' ? '#4ade80' : '#facc15';
      c.font = 'bold 92px monospace';
      c.textAlign = 'center';
      c.fillText(n, VIEW_W / 2, VIEW_H / 2 - 40);
      c.fillStyle = '#e2e8f0';
      c.font = 'bold 20px monospace';
      c.fillText('3 LAPS · 6 DRIVERS · ONE HAIRPIN DECIDES IT', VIEW_W / 2, VIEW_H / 2 + 8);
    }
    if (state.flash) {
      c.fillStyle = state.flash.color;
      c.font = 'bold 44px monospace';
      c.textAlign = 'center';
      c.fillText(state.flash.text, VIEW_W / 2, 150);
      c.fillStyle = '#e2e8f0';
      c.font = 'bold 18px monospace';
      c.fillText(state.flash.sub, VIEW_W / 2, 180);
    }
    if (p.wrongWay && state.phase === 'racing') {
      c.fillStyle = '#ef4444';
      c.font = 'bold 34px monospace';
      c.textAlign = 'center';
      c.fillText('WRONG WAY — TURN AROUND', VIEW_W / 2, 200);
    }
    if (isHairpin(p.trackIndex) && state.phase === 'racing' && !p.finished) {
      c.fillStyle = '#f472b6';
      c.font = 'bold 16px monospace';
      c.textAlign = 'center';
      c.fillText('— THE HAIRPIN —', VIEW_W / 2, 116);
    }
  }

  drawMinimap(c, state) {
    const { samples, count } = TRACK;
    const mw = 190, mh = 116;
    const mx = 16, my = VIEW_H - mh - 14;
    panel(c, mx, my, mw, mh, 'rgba(2,6,23,0.72)');
    // The track drawing leaves the bottom row free for the label.
    const sx = (mw - 16) / 2600, sy = (mh - 28) / 1600;
    const ox = mx + 8, oy = my + 8;
    c.beginPath();
    for (let i = 0; i <= count; i += 2) {
      const s = samples[i % count];
      const px = ox + (s.x - 180) * sx;
      const py = oy + (s.y - 60) * sy;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.strokeStyle = '#64748b';
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = '#22d3ee';
    c.lineWidth = 2;
    c.stroke();
    for (const car of state.cars) {
      const px = ox + (car.x - 180) * sx;
      const py = oy + (car.y - 60) * sy;
      c.fillStyle = car.driver.color;
      c.beginPath();
      c.arc(px, py, car.driver.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#94a3b8';
    c.font = '11px monospace';
    c.textAlign = 'left';
    c.fillText('HARBOUR CIRCUIT', mx + 8, my + mh - 10);
  }

  // Title screen: the grid, the name, the stakes — never an empty frame.
  drawTitle(state) {
    this.drawWorld(state, 0);
    const c = this.ctx;
    c.fillStyle = 'rgba(2,6,23,0.55)';
    c.fillRect(0, 0, VIEW_W, VIEW_H);
    c.textAlign = 'center';
    c.fillStyle = '#22d3ee';
    c.font = 'bold 64px monospace';
    c.fillText('NEON HARBOUR GP', VIEW_W / 2, 190);
    c.fillStyle = '#f472b6';
    c.font = 'bold 24px monospace';
    c.fillText('RAIN-SOAKED NIGHT STREET CIRCUIT', VIEW_W / 2, 232);
    c.fillStyle = '#e2e8f0';
    c.font = '19px monospace';
    c.fillText('3 laps · 6 drivers · one hairpin decides the championship', VIEW_W / 2, 272);
    c.fillText('Start last on the grid. Fight forward. Win the last corner.', VIEW_W / 2, 300);
    // Start button.
    c.fillStyle = '#22d3ee';
    roundRect(c, VIEW_W / 2 - 150, 350, 300, 64, 10);
    c.fill();
    c.fillStyle = '#082f49';
    c.font = 'bold 26px monospace';
    c.fillText('START RACE', VIEW_W / 2, 391);
    c.fillStyle = '#94a3b8';
    c.font = '16px monospace';
    c.fillText('WASD / arrows to drive · SPACE boost · P pause · M mute · click buttons with the mouse', VIEW_W / 2, 460);
    c.fillStyle = '#facc15';
    c.font = 'bold 15px monospace';
    c.fillText('DRIVERS: YOU #7 · VESPER #2 · JOLT #5 · MARLOWE #9 · PIKA #12 · ORIN #21', VIEW_W / 2, 500);
  }

  // Results screen after the finish.
  drawResults(state) {
    this.drawWorld(state, 0);
    const c = this.ctx;
    c.fillStyle = 'rgba(2,6,23,0.62)';
    c.fillRect(0, 0, VIEW_W, VIEW_H);
    const p = state.player;
    const pos = state.positions.get(p) ?? 6;
    c.textAlign = 'center';
    c.fillStyle = pos === 1 ? '#facc15' : '#f8fafc';
    c.font = 'bold 54px monospace';
    c.fillText(pos === 1 ? 'YOU WIN THE HARBOUR GP!' : `P${pos} — RACE COMPLETE`, VIEW_W / 2, 130);
    c.fillStyle = '#e2e8f0';
    c.font = '20px monospace';
    c.fillText(`TOTAL TIME ${fmtTime(p.finishTime)}   ·   BEST LAP ${fmtTime(bestLap(p))}   ·   3 LAPS · 6 DRIVERS`, VIEW_W / 2, 176);
    // Standings table.
    const order = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    panel(c, VIEW_W / 2 - 260, 210, 520, 44 + order.length * 34, 'rgba(2,6,23,0.8)');
    c.font = 'bold 18px monospace';
    order.forEach((car, i) => {
      const y = 248 + i * 34;
      c.fillStyle = car.driver.color;
      c.textAlign = 'left';
      c.fillText(`P${i + 1}`, VIEW_W / 2 - 240, y);
      c.fillText(`#${car.driver.num} ${car.driver.name}`, VIEW_W / 2 - 180, y);
      c.textAlign = 'right';
      c.fillStyle = '#e2e8f0';
      c.fillText(car.finished ? fmtTime(car.finishTime) : `LAP ${Math.min(car.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, VIEW_W / 2 + 240, y);
    });
    c.fillStyle = '#22d3ee';
    roundRect(c, VIEW_W / 2 - 150, 560, 300, 56, 10);
    c.fill();
    c.fillStyle = '#082f49';
    c.font = 'bold 22px monospace';
    c.textAlign = 'center';
    c.fillText('RACE AGAIN  (R)', VIEW_W / 2, 596);
  }

  // Fade the tyre marks and spray over time.
  ageParticles(dt) {
    for (const s of this.skids) s.life -= dt * 0.05;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const p of this.spray) { p.life -= dt * 1.6; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.spray = this.spray.filter((p) => p.life > 0);
    for (const p of this.sparks) { p.life -= dt * 2.2; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.sparks = this.sparks.filter((p) => p.life > 0);
  }

  addSkid(car) {
    if (this.skids.length > 420) this.skids.shift();
    this.skids.push({ x: car.x, y: car.y, angle: car.heading, life: 1 });
  }

  addSpray(car) {
    if (this.spray.length > 260) return;
    const bx = Math.cos(car.heading + Math.PI);
    const by = Math.sin(car.heading + Math.PI);
    this.spray.push({
      x: car.x + bx * 18 + (Math.random() - 0.5) * 14,
      y: car.y + by * 18 + (Math.random() - 0.5) * 14,
      vx: bx * 60 + (Math.random() - 0.5) * 80,
      vy: by * 60 + (Math.random() - 0.5) * 80,
      life: 1,
    });
  }

  addSparks(car) {
    if (this.sparks.length > 120) return;
    this.sparks.push({
      x: car.x + (Math.random() - 0.5) * 20,
      y: car.y + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 200,
      vy: (Math.random() - 0.5) * 200,
      life: 1,
    });
  }
}

// Small helpers shared by the HUD and the screens.

export function fmtTime(sec) {
  if (!isFinite(sec) || sec <= 0) return '0:00.000';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function bestLap(car) {
  if (!car.lapTimes.length) return 0;
  return Math.min(...car.lapTimes);
}

export function panel(c, x, y, w, h, fill) {
  c.fillStyle = fill;
  roundRect(c, x, y, w, h, 8);
  c.fill();
  c.strokeStyle = 'rgba(148,163,184,0.35)';
  c.lineWidth = 1;
  roundRect(c, x, y, w, h, 8);
  c.stroke();
}

export function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// Deterministic PRNG for the static world (same docks every load).
export function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
