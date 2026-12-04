// EMBERFALL — render.js
// One job: everything the eye sees. The island, the day-night light,
// the fire, the wolves, the castaway, the HUD, the menus and the screens.
// It reads the state and paints it; it never changes a rule.

// A small offscreen canvas for the night darkness, so the light can be
// cut out of it with destination-out instead of drawn on top.
EF.lightCanvas = null;
EF.getLightCanvas = function () {
  if (!EF.lightCanvas) {
    EF.lightCanvas = document.createElement('canvas');
    EF.lightCanvas.width = EF.W; EF.lightCanvas.height = EF.H;
  }
  return EF.lightCanvas;
};

EF.render = function (ctx, g) {
  const dark = EF.darkness(g.clock);
  EF.drawWater(ctx, dark);
  EF.drawIsland(ctx, g, dark);
  EF.drawStructures(ctx, g, dark);
  EF.drawNodes(ctx, g, dark);
  EF.drawPlayer(ctx, g, dark);
  EF.drawWolves(ctx, g, dark);
  EF.drawParticles(ctx, g);
  EF.drawLighting(ctx, g, dark);
  // Wolf eyes glow AFTER the night falls over the world, so the threat
  // reads through the dark instead of being buried under it.
  EF.drawWolfEyes(ctx, g);
  EF.drawFloaters(ctx, g);
  EF.drawHUD(ctx, g);
  if (g.buildMenu) EF.drawBuildMenu(ctx, g);
  if (g.placing) EF.drawGhost(ctx, g);
  EF.drawBanner(ctx, g);
  if (g.status === 'title') EF.drawTitle(ctx, g);
  if (g.status === 'dead') EF.drawEndScreen(ctx, g, false);
  if (g.status === 'rescued') { EF.drawRescueBoat(ctx, g); EF.drawEndScreen(ctx, g, true); }
};

// --- the land ---------------------------------------------------------------

EF.mix = function (a, b, t) {
  const pa = EF.toRgb(a), pb = EF.toRgb(b);
  return `rgb(${Math.round(EF.lerp(pa[0], pb[0], t))},${Math.round(EF.lerp(pa[1], pb[1], t))},${Math.round(EF.lerp(pa[2], pb[2], t))})`;
};
// A colour as [r, g, b], from a '#rrggbb' hex string or an 'rgb(r,g,b)'
// string — mix nests, so its own output must parse back in.
EF.toRgb = function (c) {
  if (c[0] === '#') {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(c);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return [0, 0, 0];
};
EF.hexRgb = function (hex) {
  return EF.toRgb(hex);
};

EF.drawWater = function (ctx, dark) {
  const P = EF.PALETTE;
  const c = EF.mix(EF.mix(P.waterDay, P.waterDusk, Math.min(1, dark * 1.6)), P.waterNight, Math.max(0, dark - 0.4) / 0.6);
  ctx.fillStyle = c;
  ctx.fillRect(0, 0, EF.W, EF.H);
  // Slow wave rings around the shore, drawn from the clock.
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const t = (performance.now() / 2600 + i / 3) % 1;
    ctx.beginPath();
    ctx.ellipse(EF.ISLAND.cx, EF.ISLAND.cy, EF.ISLAND.rx + 14 + t * 26, EF.ISLAND.ry + 10 + t * 18, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
};

EF.drawIsland = function (ctx, g, dark) {
  const P = EF.PALETTE;
  const isl = EF.ISLAND;
  // Beach ring.
  ctx.fillStyle = EF.mix(EF.mix(P.sandDay, P.sandDusk, Math.min(1, dark * 1.6)), P.sandNight, Math.max(0, dark - 0.4) / 0.6);
  ctx.beginPath(); ctx.ellipse(isl.cx, isl.cy, isl.rx, isl.ry, 0, 0, Math.PI * 2); ctx.fill();
  // Grass.
  ctx.fillStyle = EF.mix(EF.mix(P.grassDay, P.grassDusk, Math.min(1, dark * 1.6)), P.grassNight, Math.max(0, dark - 0.4) / 0.6);
  ctx.beginPath(); ctx.ellipse(isl.cx, isl.cy, isl.rx * 0.94, isl.ry * 0.92, 0, 0, Math.PI * 2); ctx.fill();
  // Grass tufts, seeded so they never move.
  const rng = EF.mulberry32(99);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 90; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng());
    const x = isl.cx + Math.cos(a) * isl.rx * 0.9 * r;
    const y = isl.cy + Math.sin(a) * isl.ry * 0.88 * r;
    if (!EF.spotIsLand(g, x, y)) continue;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x - 3, y - 6);
    ctx.moveTo(x + 2, y); ctx.lineTo(x + 4, y - 7);
    ctx.stroke();
  }
  // The pond.
  const pond = EF.POND;
  ctx.fillStyle = dark > 0.5 ? '#0e2a3a' : '#3f8ea6';
  ctx.beginPath(); ctx.ellipse(pond.cx, pond.cy, pond.rx, pond.ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(pond.cx, pond.cy, pond.rx - 10, pond.ry - 7, 0, 0, Math.PI * 2); ctx.stroke();
  // The ruined cabin.
  const c = EF.CABIN;
  ctx.fillStyle = '#5d4630';
  ctx.fillRect(c.x, c.y, c.w, c.h);
  ctx.fillStyle = '#3d2f21';
  ctx.beginPath();
  ctx.moveTo(c.x - 8, c.y); ctx.lineTo(c.x + c.w / 2, c.y - 34); ctx.lineTo(c.x + c.w + 8, c.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2c2115';
  ctx.fillRect(c.x + c.w / 2 - 11, c.y + 26, 22, 44);
  ctx.fillStyle = dark > 0.5 ? '#ffd166' : '#1d1610';
  ctx.fillRect(c.x + 12, c.y + 16, 16, 14);
  ctx.fillRect(c.x + c.w - 28, c.y + 16, 16, 14);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('RUINED CABIN', c.x + c.w / 2, c.y + c.h + 16);
};

// --- things on the land ------------------------------------------------------

EF.drawNodes = function (ctx, g, dark) {
  const P = EF.PALETTE;
  const pine = EF.mix(EF.mix(P.pineDay, P.pineDusk, Math.min(1, dark * 1.6)), P.pineNight, Math.max(0, dark - 0.4) / 0.6);
  const rock = EF.mix(P.rockDay, P.rockNight, dark);
  // Draw far things first so near things overlap them.
  const sorted = [...g.nodes].sort((a, b) => a.y - b.y);
  for (const n of sorted) {
    const sway = Math.sin(g.time * 0.9 + n.sway) * 2;
    if (n.kind === 'tree') {
      const s = n.size;
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(n.x - 3, n.y - 6, 6, 16);
      ctx.fillStyle = pine;
      for (let i = 0; i < 3; i++) {
        const w = s * (1 - i * 0.26), y = n.y - 8 - i * 16;
        ctx.beginPath();
        ctx.moveTo(n.x - w / 2 + sway * (i + 1) * 0.3, y);
        ctx.lineTo(n.x + sway * (i + 1) * 0.3, y - 22);
        ctx.lineTo(n.x + w / 2 + sway * (i + 1) * 0.3, y);
        ctx.closePath(); ctx.fill();
      }
      // Hits left, as small notches on the trunk.
      if (n.hp < n.maxHp) {
        ctx.fillStyle = '#f2ead8';
        ctx.font = 'bold 12px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('×' + n.hp, n.x, n.y - 58);
      }
    } else if (n.kind === 'rock') {
      ctx.fillStyle = rock;
      ctx.beginPath();
      ctx.moveTo(n.x - n.size, n.y + 8);
      ctx.lineTo(n.x - n.size * 0.6, n.y - n.size * 0.7);
      ctx.lineTo(n.x + n.size * 0.5, n.y - n.size * 0.8);
      ctx.lineTo(n.x + n.size, n.y + 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(n.x - n.size * 0.6, n.y - n.size * 0.7);
      ctx.lineTo(n.x, n.y - n.size * 0.9);
      ctx.lineTo(n.x + n.size * 0.2, n.y - n.size * 0.3);
      ctx.closePath(); ctx.fill();
      if (n.hp < n.maxHp) {
        ctx.fillStyle = '#f2ead8';
        ctx.font = 'bold 12px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('×' + n.hp, n.x, n.y - n.size - 6);
      }
    } else if (n.kind === 'bush') {
      ctx.fillStyle = '#3e7a34';
      ctx.beginPath(); ctx.arc(n.x, n.y - 4, 17, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(n.x - 12, n.y + 2, 11, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(n.x + 12, n.y + 2, 11, 0, Math.PI * 2); ctx.fill();
      if (n.berries > 0) {
        ctx.fillStyle = '#e14b6a';
        for (let i = 0; i < n.berries; i++) {
          const bx = n.x - 12 + i * 9, by = n.y - 8 + (i % 2) * 8;
          ctx.beginPath(); ctx.arc(bx, by, 3.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (n.kind === 'mushroom') {
      ctx.fillStyle = '#e8dcc3';
      ctx.fillRect(n.x - 2, n.y - 6, 4, 10);
      ctx.fillStyle = '#c96a4a';
      ctx.beginPath(); ctx.arc(n.x, n.y - 6, 8, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#f2ead8';
      ctx.beginPath(); ctx.arc(n.x - 3, n.y - 9, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(n.x + 3, n.y - 11, 1.6, 0, Math.PI * 2); ctx.fill();
    } else if (n.kind === 'driftwood') {
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(n.x - 14, n.y + 4); ctx.lineTo(n.x + 12, n.y - 6);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(n.x - 6, n.y + 2); ctx.lineTo(n.x + 2, n.y - 10);
      ctx.stroke();
    }
  }
};

EF.drawStructures = function (ctx, g, dark) {
  for (const s of g.structures) {
    if (s.kind === 'campfire') EF.drawCampfire(ctx, g, s, dark);
    else if (s.kind === 'shelter') EF.drawShelter(ctx, g, s);
    else if (s.kind === 'spike') EF.drawSpikes(ctx, g, s);
  }
};

EF.drawCampfire = function (ctx, g, s, dark) {
  // Stone ring.
  ctx.fillStyle = '#7d838c';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 13, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Log teepee.
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(s.x - 10, s.y + 8); ctx.lineTo(s.x + 2, s.y - 10);
  ctx.moveTo(s.x + 10, s.y + 8); ctx.lineTo(s.x - 2, s.y - 10);
  ctx.moveTo(s.x, s.y + 10); ctx.lineTo(s.x, s.y - 12);
  ctx.stroke();
  if (s.lit) {
    // The flame: three flickering layers.
    const fl = 1 + Math.sin(g.time * 11 + s.x) * 0.12 + Math.sin(g.time * 23) * 0.07;
    const flame = (w, h, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(s.x - w / 2, s.y - 4);
      ctx.quadraticCurveTo(s.x - w / 2, s.y - h * 0.7, s.x, s.y - h);
      ctx.quadraticCurveTo(s.x + w / 2, s.y - h * 0.7, s.x + w / 2, s.y - 4);
      ctx.closePath(); ctx.fill();
    };
    flame(26 * fl, 34 * fl, '#e4572e');
    flame(18 * fl, 26 * fl, '#ff8c42');
    flame(10 * fl, 17 * fl, '#ffd166');
    // Fuel as a thin bar under the fire.
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(s.x - 18, s.y + 16, 36, 5);
    ctx.fillStyle = s.fuel < 20 ? '#e4572e' : '#ffb347';
    ctx.fillRect(s.x - 18, s.y + 16, 36 * (s.fuel / 100), 5);
  } else {
    ctx.fillStyle = '#3a3230';
    ctx.beginPath(); ctx.arc(s.x, s.y - 4, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cbbf9f';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('COLD — press E + 1 wood', s.x, s.y + 32);
  }
};

EF.drawShelter = function (ctx, g, s) {
  ctx.fillStyle = '#7a5a35';
  ctx.beginPath();
  ctx.moveTo(s.x - 34, s.y + 12);
  ctx.lineTo(s.x - 30, s.y - 22);
  ctx.lineTo(s.x + 30, s.y - 22);
  ctx.lineTo(s.x + 34, s.y + 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d4630';
  ctx.beginPath();
  ctx.moveTo(s.x - 30, s.y - 22);
  ctx.lineTo(s.x, s.y - 40);
  ctx.lineTo(s.x + 30, s.y - 22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2c2115';
  ctx.beginPath();
  ctx.moveTo(s.x - 12, s.y + 12);
  ctx.lineTo(s.x - 10, s.y - 12);
  ctx.lineTo(s.x + 10, s.y - 12);
  ctx.lineTo(s.x + 12, s.y + 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHELTER — E to sleep', s.x, s.y + 28);
};

EF.drawSpikes = function (ctx, g, s) {
  ctx.fillStyle = '#8a6a42';
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      if (i === 0 && j === 0) continue;
      const x = s.x + i * 12, y = s.y + j * 9;
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 5); ctx.lineTo(x, y - 10); ctx.lineTo(x + 4, y + 5);
      ctx.closePath(); ctx.fill();
    }
  }
};

// --- the castaway and the wolves --------------------------------------------

EF.drawPlayer = function (ctx, g, dark) {
  const p = g.player;
  if (g.status === 'title') return;
  const bob = p.moving ? Math.sin(g.time * 12) * 2 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 13, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = p.hurtFlash > 0 ? '#e4572e' : '#4a6b8a';
  ctx.beginPath();
  ctx.moveTo(p.x - 12, p.y + 12);
  ctx.quadraticCurveTo(p.x - 13, p.y - 8, p.x, p.y - 12);
  ctx.quadraticCurveTo(p.x + 13, p.y - 8, p.x + 12, p.y + 12);
  ctx.closePath(); ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#3a5468';
  ctx.beginPath(); ctx.arc(p.x, p.y - 12, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(p.x + Math.cos(p.facing) * 3, p.y - 12 + Math.sin(p.facing) * 3, 5.5, 0, Math.PI * 2); ctx.fill();
  // The axe, swung toward the facing.
  const swing = p.swing > 0 ? Math.sin((0.32 - p.swing) / 0.32 * Math.PI) * 1.1 : 0;
  const aa = p.facing - 0.9 + swing;
  const ax = p.x + Math.cos(aa) * 18, ay = p.y + Math.sin(aa) * 18 + bob;
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ax, ay); ctx.stroke();
  ctx.fillStyle = '#c9ced4';
  ctx.beginPath(); ctx.arc(ax, ay, 6, 0, Math.PI * 2); ctx.fill();
  // A lit torch in the off hand.
  if (p.torchLit) {
    const ta = p.facing + 2.4;
    const tx = p.x + Math.cos(ta) * 16, ty = p.y + Math.sin(ta) * 16;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tx, ty); ctx.stroke();
    const fl = 1 + Math.sin(g.time * 13) * 0.15;
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath(); ctx.arc(tx, ty - 4, 6 * fl, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(tx, ty - 4, 3 * fl, 0, Math.PI * 2); ctx.fill();
  }
};

EF.drawWolves = function (ctx, g, dark) {
  for (const w of g.wolves) {
    const a = w.state === 'lunge'
      ? EF.angleTo(w.x, w.y, w.lungeX, w.lungeY)
      : EF.angleTo(w.x, w.y, g.player.x, g.player.y);
    // Body: low, dark, built for the night.
    ctx.fillStyle = w.flash > 0 ? '#8a4a3a' : '#23272e';
    ctx.beginPath(); ctx.ellipse(w.x, w.y, 22, 11, a, 0, Math.PI * 2); ctx.fill();
    // Head.
    const hx = w.x + Math.cos(a) * 20, hy = w.y + Math.sin(a) * 20;
    ctx.beginPath(); ctx.arc(hx, hy, 9, 0, Math.PI * 2); ctx.fill();
    // Ears.
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - 6); ctx.lineTo(hx - 9, hy - 14); ctx.lineTo(hx - 1, hy - 8);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx + 6, hy - 6); ctx.lineTo(hx + 9, hy - 14); ctx.lineTo(hx + 1, hy - 8);
    ctx.closePath(); ctx.fill();
    // Tail.
    ctx.strokeStyle = '#23272e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w.x - Math.cos(a) * 20, w.y - Math.sin(a) * 20);
    ctx.lineTo(w.x - Math.cos(a) * 30, w.y - Math.sin(a) * 30 - 6);
    ctx.stroke();
    if (w.state === 'lunge') {
      ctx.fillStyle = '#e4572e';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', hx, hy - 16);
    }
  }
};

// The wolves' eyes and fire-caught rim, drawn after the night overlay so
// they glow through the dark. The bodies are drawn with the world.
EF.drawWolfEyes = function (ctx, g) {
  for (const w of g.wolves) {
    const a = w.state === 'lunge'
      ? EF.angleTo(w.x, w.y, w.lungeX, w.lungeY)
      : EF.angleTo(w.x, w.y, g.player.x, g.player.y);
    const hx = w.x + Math.cos(a) * 20, hy = w.y + Math.sin(a) * 20;
    const ex = Math.cos(a), ey = Math.sin(a);
    const px = -ey, py = ex;
    ctx.save();
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 9;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(hx + ex * 4 + px * 3.5, hy + ey * 4 + py * 3.5, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(hx + ex * 4 - px * 3.5, hy + ey * 4 - py * 3.5, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Rim light: the fire catches the wolf's fire-facing flank, so the
    // silhouette reads against the night.
    const fire = EF.nearestLitFire(g, w.x, w.y);
    if (fire) {
      const fa = EF.angleTo(w.x, w.y, fire.x, fire.y);
      ctx.strokeStyle = 'rgba(255, 140, 66, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, 22, 11, a, fa - a - 0.9, fa - a + 0.9);
      ctx.stroke();
    }
  }
};

EF.drawParticles = function (ctx, g) {
  for (const pt of g.particles) {
    ctx.globalAlpha = EF.clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
};

// --- light and night ----------------------------------------------------------

EF.drawLighting = function (ctx, g, dark) {
  if (dark <= 0.02) return;
  const lc = EF.getLightCanvas();
  const lctx = lc.getContext('2d');
  lctx.clearRect(0, 0, EF.W, EF.H);
  // The night itself.
  lctx.fillStyle = `rgba(6, 14, 26, ${0.82 * dark})`;
  lctx.fillRect(0, 0, EF.W, EF.H);
  // Cut a warm pool of light out of it around every lit fire and torch.
  lctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, strength) => {
    const grad = lctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(0.7, `rgba(0,0,0,${strength * 0.55})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = grad;
    lctx.beginPath(); lctx.arc(x, y, r, 0, Math.PI * 2); lctx.fill();
  };
  for (const s of g.structures) {
    if (s.kind === 'campfire' && s.lit) {
      const fl = 1 + Math.sin(g.time * 11 + s.x) * 0.05;
      hole(s.x, s.y, EF.FIRE.lightRadius * fl, 0.96);
    }
  }
  if (g.player.torchLit) hole(g.player.x, g.player.y, EF.FIRE.torchRadius, 0.9);
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lc, 0, 0);
  // A cold vignette at the edges of the night.
  const vg = ctx.createRadialGradient(640, 360, 300, 640, 360, 720);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, `rgba(0,0,0,${0.35 * dark})`);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, EF.W, EF.H);
};

EF.drawFloaters = function (ctx, g) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px Georgia, serif';
  for (const f of g.floaters) {
    ctx.globalAlpha = EF.clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
};

// --- the HUD ------------------------------------------------------------------

EF.drawHUD = function (ctx, g) {
  if (g.status === 'title') return;
  const P = EF.PALETTE;
  // Top-left: the three bars.
  ctx.fillStyle = P.hudPanel;
  ctx.beginPath(); ctx.roundRect(14, 12, 250, 92, 10); ctx.fill();
  const bar = (y, label, value, max, color) => {
    ctx.fillStyle = P.hudText;
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, 26, y + 12);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(96, y, 148, 13, 6); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(96, y, 148 * EF.clamp(value / max, 0, 1), 13, 6); ctx.fill();
    ctx.fillStyle = P.hudText;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(value)), 248, y + 12);
    ctx.textAlign = 'left';
  };
  bar(22, 'HEALTH', g.player.health, 100, '#e4572e');
  bar(46, 'HUNGER', g.player.hunger, 100, '#ff8c42');
  bar(70, 'WARMTH', g.player.warmth, 100, '#5aa9e6');
  // Warnings when a bar runs low.
  if (g.player.health < 30 || g.player.hunger < 20 || g.player.warmth < 20) {
    ctx.fillStyle = '#e4572e';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'left';
    const warn = g.player.health < 30 ? 'LOW HEALTH — eat and warm up!'
      : g.player.hunger < 20 ? 'STARVING — eat berries or mushrooms!'
      : 'FREEZING — get to the fire!';
    ctx.fillText(warn, 26, 118);
  }
  // Top-centre: the clock and the day.
  ctx.fillStyle = P.hudPanel;
  ctx.beginPath(); ctx.roundRect(540, 12, 200, 52, 10); ctx.fill();
  ctx.fillStyle = P.hudText;
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('DAY ' + g.day, 640, 36);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = P.hudDim;
  const phaseName = g.phase === 'day' ? 'Daylight' : g.phase === 'dusk' ? 'Dusk — night falls'
    : g.phase === 'night' ? 'Night ' + g.day : 'Dawn';
  ctx.fillText(phaseName + '  •  ' + EF.clockText(g), 640, 56);
  // Top-right: the score and the wolves.
  ctx.fillStyle = P.hudPanel;
  ctx.beginPath(); ctx.roundRect(1016, 12, 250, 52, 10); ctx.fill();
  ctx.fillStyle = P.hudText;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('SCORE ' + EF.score(g), 1030, 34);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = P.hudDim;
  const wolfText = g.phase === 'night' || g.phase === 'dusk'
    ? 'Wolves out: ' + g.wolves.length + '  •  Repelled: ' + g.wolvesRepelled
    : 'Wolves come at night — ' + EF.wolvesTonight(g.day) + ' tonight';
  ctx.fillText(wolfText, 1030, 54);
  // Bottom: the pack.
  const slotW = 54, gap = 6;
  const totalW = EF.INVENTORY_SLOTS * slotW + (EF.INVENTORY_SLOTS - 1) * gap;
  const startX = (EF.W - totalW) / 2;
  for (let i = 0; i < EF.INVENTORY_SLOTS; i++) {
    const x = startX + i * (slotW + gap), y = EF.H - 66;
    ctx.fillStyle = P.hudPanel;
    ctx.beginPath(); ctx.roundRect(x, y, slotW, slotW, 8); ctx.fill();
    ctx.fillStyle = P.hudDim;
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(i + 1), x + 6, y + 14);
    const slot = g.inventory[i];
    if (slot) {
      const item = EF.ITEMS[slot.id];
      ctx.fillStyle = item.color;
      ctx.beginPath(); ctx.arc(x + slotW / 2, y + 26, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111';
      ctx.font = 'bold 11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(slot.count), x + slotW / 2, y + 30);
      ctx.fillStyle = P.hudText;
      ctx.font = '10px Georgia, serif';
      ctx.fillText(item.name, x + slotW / 2, y + 48);
    }
  }
  // Bottom-right: the controls, small and out of the way.
  ctx.fillStyle = 'rgba(12, 20, 24, 0.6)';
  ctx.beginPath(); ctx.roundRect(1016, EF.H - 66, 250, 54, 8); ctx.fill();
  ctx.fillStyle = P.hudDim;
  ctx.font = '12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD move • Mouse aim • Click chop', 1028, EF.H - 46);
  ctx.fillText('B build • E use fire / sleep • M mute', 1028, EF.H - 28);
  // Placing hint.
  if (g.placing) {
    ctx.fillStyle = P.hudText;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Click the island to place your ' + EF.RECIPES.find((r) => r.id === g.placing).name + ' — Esc to cancel', 640, EF.H - 78);
  }
};

// The in-game clock as a readable time of day.
EF.clockText = function (g) {
  const t = g.clock;
  const hour = t < EF.DAY_LEN ? 6 + Math.floor(t / EF.DAY_LEN * 12) : 18 + Math.floor((t - EF.DAY_LEN) / EF.NIGHT_LEN * 12);
  const mins = Math.floor(((t < EF.DAY_LEN ? t / EF.DAY_LEN * 12 : (t - EF.DAY_LEN) / EF.NIGHT_LEN * 12) % 1) * 60);
  return String(hour % 24).padStart(2, '0') + ':' + String(mins).padStart(2, '0');
};

EF.drawBanner = function (ctx, g) {
  if (!g.banner || g.time > g.bannerUntil) return;
  const fade = EF.clamp((g.bannerUntil - g.time) / 0.8, 0, 1);
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(12, 20, 24, 0.72)';
  ctx.font = 'bold 26px Georgia, serif';
  const mw = ctx.measureText(g.banner).width + 60;
  // When the build menu is open the banner drops below it, so the two
  // never print over each other.
  const y = g.buildMenu ? 566 : 120;
  ctx.beginPath(); ctx.roundRect(640 - mw / 2, y, mw, 52, 10); ctx.fill();
  ctx.fillStyle = g.phase === 'night' || g.phase === 'dusk' ? '#ffb347' : '#f2ead8';
  ctx.textAlign = 'center';
  ctx.fillText(g.banner, 640, y + 34);
  ctx.globalAlpha = 1;
};

EF.drawBuildMenu = function (ctx, g) {
  const m = EF.buildMenuRect();
  ctx.fillStyle = 'rgba(10, 16, 20, 0.88)';
  ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, 12); ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, 12); ctx.stroke();
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('BUILD  —  press 1-5 or click a row  (B to close)', m.x + 16, m.y + 24);
  EF.RECIPES.forEach((r, i) => {
    const y = m.y + 34 + i * 62;
    const afford = EF.canAfford(g, r.cost);
    ctx.fillStyle = afford ? 'rgba(255,255,255,0.06)' : 'rgba(228,87,46,0.10)';
    ctx.beginPath(); ctx.roundRect(m.x + 10, y, m.w - 20, 54, 8); ctx.fill();
    ctx.fillStyle = afford ? '#f2ead8' : '#e8a08a';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText((i + 1) + '  ' + r.name, m.x + 24, y + 22);
    ctx.font = '12px Georgia, serif';
    ctx.fillStyle = '#cbbf9f';
    ctx.fillText(r.blurb, m.x + 24, y + 42);
    const cost = Object.entries(r.cost).map(([id, n]) => n + ' ' + EF.ITEMS[id].name).join(' + ');
    ctx.fillStyle = afford ? '#ffd166' : '#e4572e';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(cost + '  (have ' + Object.entries(r.cost).map(([id]) => EF.itemCount(g, id)).join('/') + ')', m.x + m.w - 24, y + 22);
    ctx.textAlign = 'left';
  });
};

EF.drawGhost = function (ctx, g) {
  const x = EF.mouse.x, y = EF.mouse.y;
  const ok = EF.spotIsLand(g, x, y) && !g.structures.some((s) => EF.dist(s.x, s.y, x, y) < 46);
  g.ghost = { x, y, ok };
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = ok ? '#7ee081' : '#e4572e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = ok ? 'rgba(126,224,129,0.25)' : 'rgba(228,87,46,0.25)';
  ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
};

// --- the screens ---------------------------------------------------------------

EF.drawTitle = function (ctx, g) {
  ctx.fillStyle = 'rgba(6, 14, 26, 0.66)';
  ctx.fillRect(0, 0, EF.W, EF.H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERFALL', 640, 210);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('Last Light on Pinehollow Isle', 640, 252);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = '#cbbf9f';
  ctx.fillText('One castaway. One storm-lashed pine island. The last campfire is dying,', 640, 310);
  ctx.fillText('and the wolves close in as night falls. Every log you chop is one more minute alive.', 640, 334);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('Survive 5 nights. At dawn of day 6, the rescue boat comes.', 640, 380);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#cbbf9f';
  ctx.fillText('WASD / arrows — move    Mouse — aim    Click / Space — chop, gather, fight', 640, 424);
  ctx.fillText('B — build    E — feed the fire / sleep    1-8 — use pack    Shift — sprint', 640, 448);
  const pulse = 0.6 + Math.sin(performance.now() / 400) * 0.4;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('CLICK TO BEGIN', 640, 520);
  ctx.globalAlpha = 1;
};

EF.drawEndScreen = function (ctx, g, rescued) {
  ctx.fillStyle = rescued ? 'rgba(20, 40, 44, 0.72)' : 'rgba(20, 8, 8, 0.78)';
  ctx.fillRect(0, 0, EF.W, EF.H);
  ctx.textAlign = 'center';
  ctx.fillStyle = rescued ? '#ffd166' : '#e4572e';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(rescued ? 'RESCUED AT DAWN' : 'THE ISLAND KEEPS YOU', 640, 220);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText(rescued
    ? 'The boat found your fire still burning on the sixth morning.'
    : 'The fire went out, and the night did the rest.', 640, 262);
  const s = g.endStats || { nights: 0, wolves: 0, built: 0, gathered: 0, score: 0 };
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = '#cbbf9f';
  ctx.fillText('Nights survived: ' + s.nights + '   •   Wolves repelled: ' + s.wolves, 640, 330);
  ctx.fillText('Structures built: ' + s.built + '   •   Resources gathered: ' + s.gathered, 640, 360);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('FINAL SCORE  ' + s.score, 640, 410);
  const pulse = 0.6 + Math.sin(performance.now() / 400) * 0.4;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText('Press R or click to play again', 640, 480);
  ctx.globalAlpha = 1;
};
