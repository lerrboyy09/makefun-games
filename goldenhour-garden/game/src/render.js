// GOLDENHOUR GARDEN — render: every pixel is drawn here, canvas 2D only.
// Warm watercolour dusk: amber sun, teal shadows, hand-drawn art, no assets.

import { W, H, COLS, ROWS, DAYS, DAY_SECONDS, GRID, bedRect, PAL, CROPS, cropById, TOOLS, EXTRAS, weatherById, GOLDEN_THUMB_SCORE } from './config.js';

// ---- particles -----------------------------------------------------------
const parts = [];   // { x, y, vx, vy, life, max, size, colour, kind, rot, vr }
const petals = [];
export function burst(x, y, colour, n = 26, kind = 'petal') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 30 + Math.random() * 90;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0, max: 0.9 + Math.random() * 0.8, size: 3 + Math.random() * 5, colour, kind, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6 });
  }
}
export function sparkle(x, y, colour = '#bfe9ff', n = 10) {
  for (let i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 20, vx: 0, vy: -14 - Math.random() * 20, life: 0, max: 0.6 + Math.random() * 0.5, size: 2 + Math.random() * 2.5, colour, kind: 'dot', rot: 0, vr: 0 });
}
function driftPetal() {
  petals.push({ x: Math.random() * W, y: -12, vx: 12 + Math.random() * 22, vy: 22 + Math.random() * 26, size: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 2, colour: ['#ffb3c8', '#ffd97a', '#fff3c4'][Math.floor(Math.random() * 3)] });
}
export function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life += dt;
    if (p.life >= p.max) { parts.splice(i, 1); continue; }
    p.vy += p.kind === 'petal' ? 26 * dt : 0;
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
  }
  if (Math.random() < dt * 1.4 && petals.length < 26) driftPetal();
  for (let i = petals.length - 1; i >= 0; i--) {
    const p = petals[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    if (p.y > H + 16) petals.splice(i, 1);
  }
}

// ---- helpers -------------------------------------------------------------
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, s, x, y, size, colour, align = 'left', weight = '700') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}
function panel(ctx, x, y, w, h, fill = PAL.hud) {
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// ---- sky, city, roof -----------------------------------------------------
function drawSky(ctx, g, t) {
  const dayFrac = g.dayT / DAY_SECONDS;
  const dusk = g.phase === 'festival' ? 1 : Math.min(1, Math.max(0, (dayFrac - 0.55) / 0.45));
  const grad = ctx.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, mix('#f7b267', '#8a5aa8', dusk * 0.55));
  grad.addColorStop(0.6, mix('#f4845f', '#b45f8a', dusk * 0.55));
  grad.addColorStop(1, mix('#7e57a6', '#4a3a72', dusk * 0.6));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 320);
  // Sun sliding down the arc across the day.
  const sunX = 180 + dayFrac * 900;
  const sunY = 190 - Math.sin(dayFrac * Math.PI) * 130 + dusk * 40;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 120);
  glow.addColorStop(0, 'rgba(255,243,196,0.95)');
  glow.addColorStop(0.35, 'rgba(255,217,122,0.55)');
  glow.addColorStop(1, 'rgba(255,217,122,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
  ctx.fillStyle = PAL.sunCore;
  ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PAL.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 38, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PAL.sunCore;
  ctx.beginPath(); ctx.arc(sunX, sunY, 28, 0, Math.PI * 2); ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,236,205,0.75)';
  for (let i = 0; i < 4; i++) {
    const cx = ((t * 6 + i * 340) % (W + 260)) - 130;
    const cy = 52 + i * 38;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cy + 6, 36, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rain streaks on rainy days.
  if (g.weather.id === 'rain') {
    ctx.strokeStyle = 'rgba(190,225,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 46; i++) {
      const rx = ((i * 97 + t * 260) % (W + 40)) - 20;
      const ry = ((i * 173 + t * 420) % 320);
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 8, ry + 22); ctx.stroke();
    }
  }
  // City skyline silhouettes.
  const far = [[0, 210, 90, 90], [95, 180, 70, 120], [170, 225, 110, 75], [285, 195, 60, 105], [350, 230, 95, 70], [450, 185, 80, 115], [535, 220, 70, 80], [610, 195, 100, 105], [715, 230, 80, 70], [800, 200, 65, 100], [870, 225, 110, 75], [985, 190, 75, 110], [1065, 225, 90, 75], [1160, 200, 120, 100]];
  ctx.fillStyle = PAL.buildingFar;
  for (const [x, y, w, h] of far) ctx.fillRect(x, y, w, h);
  const near = [[30, 245, 120, 55], [200, 255, 90, 45], [340, 240, 110, 60], [520, 252, 100, 48], [680, 242, 120, 58], [860, 250, 95, 50], [1010, 238, 120, 62], [1180, 250, 100, 50]];
  ctx.fillStyle = PAL.buildingNear;
  for (const [x, y, w, h] of near) ctx.fillRect(x, y, w, h);
  // Lit windows.
  ctx.fillStyle = 'rgba(255,217,122,0.85)';
  for (let i = 0; i < 60; i++) {
    const wx = 12 + ((i * 137) % 1240), wy = 200 + ((i * 61) % 90);
    if ((i * 7 + g.day) % 3 === 0) ctx.fillRect(wx, wy, 7, 9);
  }
  // Birds.
  ctx.strokeStyle = 'rgba(43,32,54,0.8)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const bx = ((t * 24 + i * 420) % (W + 120)) - 60;
    const by = 90 + i * 34 + Math.sin(t * 2 + i) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 9, by); ctx.quadraticCurveTo(bx - 3, by - 7, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 7, bx + 9, by);
    ctx.stroke();
  }
  // Golden-hour wash at dusk.
  if (dusk > 0) {
    ctx.fillStyle = `rgba(255,170,80,${0.10 * dusk})`;
    ctx.fillRect(0, 0, W, 320);
  }
}
function mix(a, b, f) {
  const pa = [1, 3, 5].map((i) => parseInt(a.substr(i, 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.substr(i, 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * f).toString(16).padStart(2, '0')).join('');
}
function drawRoof(ctx, g) {
  // Rooftop slab.
  const grad = ctx.createLinearGradient(0, 290, 0, H);
  grad.addColorStop(0, '#7a5240');
  grad.addColorStop(0.25, PAL.roof);
  grad.addColorStop(1, '#54382c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 290, W, H - 290);
  ctx.fillStyle = PAL.roofEdge;
  ctx.fillRect(0, 290, W, 6);
  // Slab seams + stains.
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  for (let x = 120; x < W; x += 160) { ctx.beginPath(); ctx.moveTo(x, 300); ctx.lineTo(x, H); ctx.stroke(); }
  // Potted plants and the water tank on the left edge.
  drawPot(ctx, 30, 560, '#8fd14f', 1);
  drawPot(ctx, 30, 640, '#ff6b9d', 0.8);
  // Water tank with the can's fill level.
  ctx.fillStyle = '#3f6d8a';
  rr(ctx, 18, 330, 56, 130, 10); ctx.fill();
  ctx.fillStyle = '#2c4f66';
  rr(ctx, 14, 322, 64, 16, 8); ctx.fill();
  const fillH = 110 * (g.can / 100);
  ctx.fillStyle = PAL.water;
  rr(ctx, 24, 330 + 114 - fillH, 44, fillH, 6); ctx.fill();
  text(ctx, 'TAP', 46, 486, 11, PAL.text, 'center');
  text(ctx, `${Math.round(g.can)}%`, 46, 502, 11, PAL.water, 'center');
  // Scarecrow, compost, beehive — bought extras stand on the roof, in the
  // narrow strip between the beds and the market stall.
  if (g.extras.scarecrow) drawScarecrow(ctx, 588, 312);
  if (g.extras.compost) {
    ctx.fillStyle = '#5a4632'; rr(ctx, 570, 556, 38, 34, 6); ctx.fill();
    ctx.fillStyle = '#4e9b47'; ctx.beginPath(); ctx.arc(589, 552, 13, Math.PI, 0); ctx.fill();
  }
  if (g.extras.beehive) {
    ctx.fillStyle = '#d9a441';
    for (let i = 0; i < 3; i++) { rr(ctx, 572 + i * 3, 636 + i * 11, 32 - i * 6, 11, 5); ctx.fill(); }
  }
}
function drawPot(ctx, x, y, colour, s) {
  ctx.fillStyle = '#b45a3a';
  ctx.beginPath(); ctx.moveTo(x - 16 * s, y); ctx.lineTo(x + 16 * s, y); ctx.lineTo(x + 12 * s, y + 22 * s); ctx.lineTo(x - 12 * s, y + 22 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.arc(x, y - 6 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x - 12 * s, y + 2 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 12 * s, y + 2 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
}
function drawScarecrow(ctx, x, y) {
  ctx.strokeStyle = '#6b4f36'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 62); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 26, y + 18); ctx.lineTo(x + 26, y + 18); ctx.stroke();
  ctx.fillStyle = '#e8cfa8'; ctx.beginPath(); ctx.arc(x, y - 8, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b8452f'; ctx.beginPath(); ctx.moveTo(x - 12, y - 16); ctx.lineTo(x + 12, y - 16); ctx.lineTo(x, y - 30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4e6b9e'; rr(ctx, x - 22, y + 8, 44, 30, 6); ctx.fill();
}

// ---- beds and crops ------------------------------------------------------
function drawBed(ctx, g, bed, t, hover) {
  const r = bedRect(bed.c, bed.r);
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  // Soil.
  ctx.fillStyle = bed.tilled ? (bed.moisture >= 2 ? PAL.soilWet : PAL.soil) : PAL.soilDry;
  rr(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
  ctx.strokeStyle = PAL.bedEdge; ctx.lineWidth = 2; ctx.stroke();
  if (!bed.tilled) {
    ctx.strokeStyle = 'rgba(255,246,224,0.25)';
    ctx.beginPath(); ctx.moveTo(r.x + 8, r.y + 14); ctx.lineTo(r.x + r.w - 8, r.y + 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r.x + 8, r.y + 30); ctx.lineTo(r.x + r.w - 8, r.y + 30); ctx.stroke();
    text(ctx, 'till me', cx, r.y + r.h - 6, 10, 'rgba(255,246,224,0.45)', 'center');
    return;
  }
  // Furrows.
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(r.x + 6, r.y + i * 15); ctx.lineTo(r.x + r.w - 6, r.y + i * 15); ctx.stroke(); }
  // Moisture meter: a blue strip at the bed's foot.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, r.x + 6, r.y + r.h - 8, r.w - 12, 4, 2); ctx.fill();
  ctx.fillStyle = PAL.water;
  rr(ctx, r.x + 6, r.y + r.h - 8, (r.w - 12) * (bed.moisture / 3), 4, 2); ctx.fill();
  if (bed.crop) drawCrop(ctx, cropById(bed.crop), bed.stage, cx, r.y + r.h - 10, t, bed.wilted);
  if (bed.wilted) {
    ctx.strokeStyle = 'rgba(120,90,40,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 14, r.y + 8); ctx.lineTo(cx + 14, r.y + 30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 14, r.y + 8); ctx.lineTo(cx - 14, r.y + 30); ctx.stroke();
    text(ctx, 'WILTED', cx, r.y + 14, 10, '#ffd97a', 'center');
  }
  if (bed.pest) drawPest(ctx, bed.pest, cx, r.y + 12, t);
  if (hover) {
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 3;
    rr(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 10); ctx.stroke();
  }
}
function drawCrop(ctx, crop, stage, x, baseY, t, wilted) {
  const col = wilted ? '#8a7a52' : crop.colour;
  const sway = Math.sin(t * 1.6 + x * 0.05) * 2;
  if (stage === 0) {
    // Seeds: three dots in the soil.
    ctx.fillStyle = '#e8cfa8';
    for (const dx of [-12, 0, 12]) { ctx.beginPath(); ctx.arc(x + dx, baseY - 4, 2.5, 0, Math.PI * 2); ctx.fill(); }
    return;
  }
  // Stem.
  const hgt = stage === 1 ? 14 : stage === 2 ? 24 : stage === 3 ? 32 : 38;
  const tall = crop.id === 'sunflower' || crop.id === 'corn';
  const h2 = tall ? hgt * 1.5 : hgt;
  ctx.strokeStyle = wilted ? '#8a7a52' : PAL.leafDark;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, baseY); ctx.quadraticCurveTo(x + sway, baseY - h2 / 2, x + sway, baseY - h2); ctx.stroke();
  // Leaves.
  ctx.fillStyle = wilted ? '#8a7a52' : PAL.leaf;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + sway * 0.7 + s * 9, baseY - h2 * 0.55, 9, 4.5, s * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const topX = x + sway, topY = baseY - h2;
  if (stage === 1) return;
  if (stage === 2) {
    // Bud.
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(topX, topY - 4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(topX - 2, topY - 6, 2, 0, Math.PI * 2); ctx.fill();
    return;
  }
  // Bloom / ripe: flower or fruit by crop.
  if (crop.id === 'pumpkin') {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(topX, topY + 2, 15, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c96a12'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(topX - 6, topY - 8); ctx.quadraticCurveTo(topX - 6, topY + 10, topX - 6, topY + 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(topX + 6, topY - 8); ctx.quadraticCurveTo(topX + 6, topY + 10, topX + 6, topY + 12); ctx.stroke();
  } else if (crop.id === 'corn' || crop.id === 'sunflower') {
    // Big head.
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(topX, topY - 6, crop.id === 'sunflower' ? 13 : 10, 0, Math.PI * 2); ctx.fill();
    if (crop.id === 'sunflower') {
      ctx.fillStyle = '#7a4a12';
      ctx.beginPath(); ctx.arc(topX, topY - 6, 6, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(topX + Math.cos(a) * 15, topY - 6 + Math.sin(a) * 15, 5, 3, a, 0, Math.PI * 2); ctx.fill();
    }
  } else if (crop.id === 'carrot') {
    ctx.fillStyle = '#f08a1d';
    ctx.beginPath(); ctx.moveTo(topX - 6, topY + 2); ctx.lineTo(topX + 6, topY + 2); ctx.lineTo(topX, topY + 14); ctx.closePath(); ctx.fill();
  } else {
    // Flower: petals around a golden heart.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(topX + Math.cos(a) * 8, topY - 4 + Math.sin(a) * 8, 6, 4, a, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffd23d';
    ctx.beginPath(); ctx.arc(topX, topY - 4, 5, 0, Math.PI * 2); ctx.fill();
    if (stage === 4) {
      // Ripe: fruit dots + sparkle ring.
      ctx.fillStyle = col;
      for (const [dx, dy] of [[-10, 2], [10, 0], [0, 8]]) { ctx.beginPath(); ctx.arc(topX + dx, topY + dy, 4.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,210,61,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(topX, topY - 2, 20 + Math.sin(t * 3) * 2, 0, Math.PI * 2); ctx.stroke();
    }
  }
  if (stage === 3) {
    // Bloom shimmer.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(topX + 4, topY - 12, 1.8, 0, Math.PI * 2); ctx.fill();
  }
}
function drawPest(ctx, kind, x, y, t) {
  if (kind === 'aphid') {
    ctx.fillStyle = '#7ac74f';
    for (let i = 0; i < 5; i++) {
      const ax = x - 14 + i * 7 + Math.sin(t * 4 + i) * 1.5;
      ctx.beginPath(); ctx.arc(ax, y + (i % 2) * 6, 3, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, '!', x, y - 8, 14, '#ff5b5b', 'center');
  } else if (kind === 'slug') {
    ctx.fillStyle = '#c98f5f';
    ctx.beginPath(); ctx.ellipse(x, y + 4, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b2b3a';
    ctx.beginPath(); ctx.arc(x + 9, y - 2, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 12, y - 2, 2, 0, Math.PI * 2); ctx.fill();
  } else {
    // Crow: dark body, beak, flapping wing.
    const flap = Math.sin(t * 9) * 6;
    ctx.fillStyle = '#2b2b3a';
    ctx.beginPath(); ctx.ellipse(x, y + 4, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 11, y - 4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0a832';
    ctx.beginPath(); ctx.moveTo(x + 16, y - 5); ctx.lineTo(x + 23, y - 2); ctx.lineTo(x + 16, y - 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2b2b3a';
    ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.quadraticCurveTo(x - 14, y - 12 - flap, x - 22, y - 4 - flap); ctx.quadraticCurveTo(x - 12, y + 2, x - 4, y + 4); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x + 12, y - 6, 1.8, 0, Math.PI * 2); ctx.fill();
  }
}

// ---- HUD -----------------------------------------------------------------
function drawHud(ctx, g, ui) {
  // Top bar.
  panel(ctx, 12, 10, W - 24, 56, PAL.hud);
  text(ctx, 'GOLDENHOUR GARDEN', 30, 34, 20, PAL.text);
  text(ctx, 'Rooftop Plot 7', 30, 52, 12, PAL.textDim);
  // Day + sun arc.
  text(ctx, `DAY ${g.day} / ${DAYS}`, 330, 36, 18, PAL.text);
  ctx.strokeStyle = PAL.hudLine; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(430, 52, 20, Math.PI, 0); ctx.stroke();
  const dayFrac = g.dayT / DAY_SECONDS;
  const sx = 430 - Math.cos(dayFrac * Math.PI) * 20;
  const sy = 52 - Math.sin(dayFrac * Math.PI) * 20;
  ctx.fillStyle = PAL.sun;
  ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
  // Weather chip.
  panel(ctx, 480, 18, 150, 40, 'rgba(255,255,255,0.08)');
  text(ctx, `${g.weather.icon} ${g.weather.name}`, 555, 44, 16, PAL.text, 'center');
  // Coins, blooms, harvests.
  text(ctx, `🪙 ${g.coins}`, 660, 42, 20, PAL.coin);
  text(ctx, `✿ ${g.stats.blooms} blooms`, 780, 42, 15, '#ffb3c8');
  text(ctx, `🧺 ${g.stats.harvested} harvested`, 920, 42, 15, PAL.text);
  // Buttons: Next Day, mute, help.
  drawBtn(ctx, 1060, 18, 96, 40, 'NEXT DAY ▶', ui.hoverBtn === 'next');
  drawBtn(ctx, 1166, 18, 44, 40, g.muted ? '🔇' : '🔊', ui.hoverBtn === 'mute');
  // Calendar strip: the 7-day forecast, always visible.
  panel(ctx, 12, 74, 560, 52, 'rgba(24,16,34,0.6)');
  text(ctx, 'SEASON CALENDAR', 26, 92, 11, PAL.textDim);
  for (let d = 0; d < DAYS; d++) {
    const x = 26 + d * 74;
    const w = g.forecast[d];
    const isToday = d === g.day - 1;
    ctx.fillStyle = isToday ? 'rgba(255,217,122,0.35)' : 'rgba(255,255,255,0.07)';
    rr(ctx, x, 98, 64, 22, 6); ctx.fill();
    if (isToday) { ctx.strokeStyle = PAL.hudLine; ctx.lineWidth = 1.5; ctx.stroke(); }
    text(ctx, `${w.icon} D${d + 1}`, x + 32, 114, 12, isToday ? PAL.text : PAL.textDim, 'center');
  }
  // Score preview.
  text(ctx, `Score ${g.score || 0}  ·  Golden Thumb needs ${GOLDEN_THUMB_SCORE}`, 600, 108, 13, PAL.textDim);
}
function drawBtn(ctx, x, y, w, h, label, hover) {
  ctx.fillStyle = hover ? '#ffd97a' : '#e8b34a';
  rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = '#8a6a20'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 5, 14, '#2b1d10', 'center');
}

// ---- market stall --------------------------------------------------------
function drawMarket(ctx, g, ui) {
  const x0 = 620, y0 = 290, w0 = 648, h0 = 236;
  panel(ctx, x0, y0, w0, h0);
  text(ctx, 'MARKET STALL — seeds & tools', x0 + 18, y0 + 26, 15, PAL.text);
  text(ctx, 'Click a packet to choose it · click again to buy more', x0 + 18, y0 + 44, 11, PAL.textDim);
  // Seed packets: 12 crops, 6 per row.
  CROPS.forEach((crop, i) => {
    const px = x0 + 16 + (i % 6) * 104;
    const py = y0 + 56 + Math.floor(i / 6) * 62;
    const have = g.seeds[crop.id] ?? 0;
    const sel = g.selectedCrop === crop.id && g.tool === 'seed';
    ctx.fillStyle = sel ? 'rgba(255,217,122,0.4)' : 'rgba(255,255,255,0.08)';
    rr(ctx, px, py, 96, 54, 8); ctx.fill();
    if (sel) { ctx.strokeStyle = PAL.hudLine; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = crop.colour;
    ctx.beginPath(); ctx.arc(px + 14, py + 16, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, crop.name, px + 26, py + 15, 12, PAL.text);
    text(ctx, `🪙${crop.seed}  ×${have}`, px + 26, py + 32, 11, PAL.coin);
    text(ctx, `${crop.grow}d · ${crop.price}c`, px + 10, py + 47, 10, PAL.textDim);
  });
  // Extras row.
  EXTRAS.forEach((ex, i) => {
    const px = x0 + 16 + i * 210;
    const py = y0 + 188;
    const owned = g.extras[ex.id];
    ctx.fillStyle = owned ? 'rgba(78,155,71,0.4)' : 'rgba(255,255,255,0.08)';
    rr(ctx, px, py, 200, 34, 8); ctx.fill();
    text(ctx, owned ? `✓ ${ex.name}` : `${ex.name} — 🪙${ex.cost}`, px + 10, py + 22, 12, owned ? '#bfe9b0' : PAL.text);
  });
  // Seed inventory strip (what the player owns, at a glance): two rows of six.
  panel(ctx, 620, 540, 648, 66);
  text(ctx, 'SEED & HARVEST INVENTORY', 638, 560, 12, PAL.textDim);
  text(ctx, `Purse: 🪙 ${g.coins}   Earned: 🪙 ${g.stats.earned}`, 1250, 560, 11, PAL.textDim, 'right');
  const owned = CROPS.filter((c) => (g.seeds[c.id] ?? 0) > 0);
  if (owned.length === 0) text(ctx, 'No seeds left — buy at the stall!', 638, 586, 13, '#ff9d9d');
  else {
    owned.forEach((c, i) => {
      const px = 638 + (i % 6) * 104;
      const py = 580 + Math.floor(i / 6) * 18;
      ctx.fillStyle = c.colour;
      ctx.beginPath(); ctx.arc(px + 6, py - 3, 5, 0, Math.PI * 2); ctx.fill();
      text(ctx, `${c.name} ×${g.seeds[c.id]}`, px + 15, py, 11, PAL.text);
    });
  }
}

// ---- toolbar, log, banner ------------------------------------------------
function drawToolbar(ctx, g, ui) {
  panel(ctx, 96, 540, 500, 66);
  TOOLS.forEach((tool, i) => {
    const px = 108 + i * 122;
    const sel = g.tool === tool.id;
    ctx.fillStyle = sel ? 'rgba(255,217,122,0.45)' : 'rgba(255,255,255,0.08)';
    rr(ctx, px, 550, 112, 46, 9); ctx.fill();
    if (sel) { ctx.strokeStyle = PAL.hudLine; ctx.lineWidth = 2; ctx.stroke(); }
    text(ctx, `${tool.key} · ${tool.name}`, px + 56, 568, 12, PAL.text, 'center');
    text(ctx, tool.text, px + 56, 586, 10, PAL.textDim, 'center');
  });
  // Selected crop card.
  const crop = cropById(g.selectedCrop);
  panel(ctx, 96, 616, 500, 84);
  ctx.fillStyle = crop.colour;
  ctx.beginPath(); ctx.arc(126, 648, 14, 0, Math.PI * 2); ctx.fill();
  text(ctx, `${crop.name} — ${crop.grow} days, ${crop.price} coins a harvest`, 148, 644, 14, PAL.text);
  text(ctx, crop.trait, 148, 666, 12, PAL.textDim);
  text(ctx, 'Click a tilled bed to plant · drag the can across beds to water', 148, 686, 11, PAL.textDim);
  // Garden log.
  panel(ctx, 620, 616, 648, 84);
  text(ctx, 'GARDEN LOG', 638, 638, 11, PAL.textDim);
  g.log.slice(0, 3).forEach((line, i) => text(ctx, `• ${line}`, 638, 658 + i * 15, 12, PAL.text));
}
function drawBanner(ctx, g) {
  if (!g.banner) return;
  const a = Math.min(1, (3.2 - g.banner.t) / 0.6, g.banner.t / 0.25 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  ctx.fillStyle = 'rgba(24,16,34,0.85)';
  ctx.fillRect(0, 300, W, 90);
  ctx.fillStyle = PAL.hudLine;
  ctx.fillRect(0, 300, W, 3);
  ctx.fillRect(0, 387, W, 3);
  text(ctx, g.banner.text, W / 2, 340, 34, PAL.text, 'center');
  if (g.banner.sub) text(ctx, g.banner.sub, W / 2, 368, 15, PAL.textDim, 'center');
  ctx.restore();
}
function drawFestival(ctx, g) {
  ctx.fillStyle = 'rgba(20,12,30,0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 290, 90, 700, 540, 'rgba(38,26,54,0.97)');
  text(ctx, g.won ? '★ GOLDEN THUMB ★' : 'HARVEST FESTIVAL', 640, 150, 36, g.won ? PAL.coin : PAL.text, 'center');
  text(ctx, g.won ? 'A perfect season on Rooftop Plot 7 — the whole roof bloomed at once.' : 'The seven days are done. The basket is full, the roof is golden.', 640, 182, 14, PAL.textDim, 'center');
  const s = g.stats;
  const rows = [
    ['Coins in purse', `${g.coins}`, g.coins],
    ['Crops harvested', `${s.harvested}`, s.harvested * 6],
    ['Blooms opened', `${s.blooms}`, s.blooms * 4],
    ['Pests shooed away', `${s.pestsStopped}`, s.pestsStopped * 5],
    ['Perfect days', `${s.perfectDays}`, s.perfectDays * 10],
    ['Beds still alive', `${g.beds.filter((b) => b.crop && !b.wilted).length}`, g.beds.filter((b) => b.crop && !b.wilted).length * 3],
    ['Crops wilted', `${s.wilted}`, -s.wilted * 8],
  ];
  rows.forEach(([label, val, pts], i) => {
    const y = 220 + i * 34;
    text(ctx, label, 360, y, 16, PAL.text);
    text(ctx, val, 700, y, 16, PAL.text, 'right');
    text(ctx, pts >= 0 ? `+${pts}` : `${pts}`, 900, y, 16, pts >= 0 ? '#bfe9b0' : '#ff9d9d', 'right');
  });
  ctx.strokeStyle = PAL.hudLine;
  ctx.beginPath(); ctx.moveTo(360, 470); ctx.lineTo(920, 470); ctx.stroke();
  text(ctx, 'FINAL SCORE', 360, 505, 18, PAL.textDim);
  text(ctx, `${g.score}`, 900, 510, 34, PAL.coin, 'right');
  text(ctx, g.won ? 'Golden Thumb ribbon earned!' : `Golden Thumb needs ${GOLDEN_THUMB_SCORE} — plant earlier, water daily, shoo every pest.`, 640, 545, 13, PAL.textDim, 'center');
  drawBtn(ctx, 540, 570, 200, 44, 'PLAY AGAIN  (R)', false);
}
function drawWateringCan(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#5f9ea0';
  rr(ctx, -14, -8, 26, 20, 5); ctx.fill();
  ctx.fillStyle = '#4a7d7f';
  ctx.beginPath(); ctx.moveTo(12, -2); ctx.lineTo(30, -14); ctx.lineTo(30, -8); ctx.lineTo(12, 4); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#4a7d7f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-16, 2, 8, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
  ctx.fillStyle = PAL.water;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(34 + i * 3, -12 + i * 6, 1.8, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

// ---- main draw -----------------------------------------------------------
export function draw(ctx, g, ui, t) {
  ctx.clearRect(0, 0, W, H);
  drawSky(ctx, g, t);
  drawRoof(ctx, g);
  // Beds.
  for (const bed of g.beds) {
    const r = bedRect(bed.c, bed.r);
    const hover = ui.mouse.x >= r.x && ui.mouse.x <= r.x + r.w && ui.mouse.y >= r.y && ui.mouse.y <= r.y + r.h;
    drawBed(ctx, g, bed, t, hover);
  }
  // Bees over blooming beds.
  if (g.extras.beehive) {
    ctx.fillStyle = '#ffd23d';
    for (let i = 0; i < 3; i++) {
      const bx = 300 + Math.sin(t * 1.3 + i * 2.1) * 180;
      const by = 330 + Math.cos(t * 2.2 + i) * 26;
      ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2b2b3a';
      ctx.fillRect(bx - 1, by - 4, 2, 8);
      ctx.fillStyle = '#ffd23d';
    }
  }
  // Drifting petals over the whole roof.
  for (const p of petals) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Particles.
  for (const p of parts) {
    const a = 1 - p.life / p.max;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.colour;
    if (p.kind === 'petal') { ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  drawMarket(ctx, g, ui);
  drawToolbar(ctx, g, ui);
  drawHud(ctx, g, ui);
  // Watering can follows the mouse when it is the tool.
  if (g.tool === 'can' && g.phase === 'play' && ui.mouse.inside) drawWateringCan(ctx, ui.mouse.x + 8, ui.mouse.y - 6);
  drawBanner(ctx, g);
  if (g.phase === 'festival') drawFestival(ctx, g);
  // Title card for the very first seconds: the garden's name on the roof.
  if (g.day === 1 && g.dayT < 4 && g.phase === 'play') {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - g.dayT / 4);
    text(ctx, 'GOLDENHOUR GARDEN', W / 2, 250, 44, 'rgba(255,246,224,0.95)', 'center');
    text(ctx, 'Rooftop Plot 7 — seven days, twelve crops, one golden hour', W / 2, 278, 16, 'rgba(255,246,224,0.85)', 'center');
    ctx.restore();
  }
}
