// EMBERFALL — world.js
// One job: the island itself. Seeded placement of pines, rocks, berry
// bushes and mushrooms, the pond and the ruined cabin, plus the questions
// the rest of the game asks the land: is this spot walkable, is it land,
// and what happens when the axe or the hands meet a node.

// Is a point on the island (inside the ellipse, outside the pond)?
EF.onIsland = function (x, y) {
  const isl = EF.ISLAND;
  const ex = (x - isl.cx) / isl.rx, ey = (y - isl.cy) / isl.ry;
  if (ex * ex + ey * ey > 1) return false;
  const p = EF.POND;
  const px = (x - p.cx) / p.rx, py = (y - p.cy) / p.ry;
  if (px * px + py * py < 1) return false;
  return true;
};

// Is a point on dry grass (not beach, not pond, not the cabin)?
EF.spotIsLand = function (g, x, y) {
  if (!EF.onIsland(x, y)) return false;
  const isl = EF.ISLAND;
  const ex = (x - isl.cx) / (isl.rx * 0.94), ey = (y - isl.cy) / (isl.ry * 0.92);
  if (ex * ex + ey * ey > 1) return false; // the beach ring
  const c = EF.CABIN;
  if (x > c.x - 8 && x < c.x + c.w + 8 && y > c.y - 8 && y < c.y + c.h + 8) return false;
  return true;
};

// Fill a fresh game with its nodes. One seed, one island, every run.
EF.generateWorld = function (g) {
  const rng = EF.mulberry32(g.seed * 7919 + 13);
  const nodes = [];
  const placed = [];
  const farEnough = (x, y, min) => {
    for (const q of placed) if (EF.dist(q.x, q.y, x, y) < min) return false;
    return true;
  };
  const scatter = (kind, count, minGap, radius) => {
    let tries = 0;
    while (count > 0 && tries < 400) {
      tries++;
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng());
      const x = EF.ISLAND.cx + Math.cos(a) * EF.ISLAND.rx * 0.92 * r;
      const y = EF.ISLAND.cy + Math.sin(a) * EF.ISLAND.ry * 0.90 * r;
      if (!EF.spotIsLand(g, x, y)) continue;
      if (!farEnough(x, y, minGap)) continue;
      if (EF.dist(x, y, 640, 470) < 90) continue; // keep the landing clear
      placed.push({ x, y });
      nodes.push({ kind, x, y, hp: kind === 'tree' ? EF.GATHER.treeHits : kind === 'rock' ? EF.GATHER.rockHits : 1,
        maxHp: kind === 'tree' ? EF.GATHER.treeHits : kind === 'rock' ? EF.GATHER.rockHits : 1,
        size: radius * (0.85 + rng() * 0.3), sway: rng() * Math.PI * 2, berries: kind === 'bush' ? EF.GATHER.bushBerries : 0 });
      count--;
    }
  };
  scatter('tree', 26, 52, 30);
  scatter('rock', 12, 60, 22);
  scatter('bush', 9, 70, 20);
  scatter('mushroom', 10, 55, 12);
  // Driftwood on the beach: free wood, one hit each.
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const x = EF.ISLAND.cx + Math.cos(a) * EF.ISLAND.rx * 0.97;
    const y = EF.ISLAND.cy + Math.sin(a) * EF.ISLAND.ry * 0.97;
    nodes.push({ kind: 'driftwood', x, y, hp: 1, maxHp: 1, size: 18, sway: rng() * Math.PI * 2, berries: 0 });
  }
  g.nodes = nodes;
};

// The nearest node the player can reach from (x, y) in direction `ang`
// within reach and a 60-degree cone. Wolves count too, as targets.
EF.findTarget = function (g, x, y, ang) {
  let best = null, bestD = Infinity;
  const consider = (obj, d, kind) => {
    if (d > EF.PLAYER.reach + (obj.size || 0)) return;
    const a = EF.angleTo(x, y, obj.x, obj.y);
    let diff = Math.abs(a - ang);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.1) return;
    if (d < bestD) { bestD = d; best = { obj, kind }; }
  };
  for (const n of g.nodes) consider(n, EF.dist(x, y, n.x, n.y), 'node');
  for (const w of g.wolves) consider(w, EF.dist(x, y, w.x, w.y), 'wolf');
  return best;
};

// One swing lands on a node: a hit pays, a fell node pays more and is
// gone. Bushes and mushrooms are picked, not chopped, and regrow.
EF.hitNode = function (g, node) {
  const p = g.player;
  if (node.kind === 'tree') {
    node.hp -= 1;
    EF.giveItem(g, 'wood', EF.GATHER.treeHitWood);
    g.gathered += EF.GATHER.treeHitWood;
    g.stats.chopped += 1;
    EF.floater(g, node.x, node.y - 34, '+1 Wood', '#b07a3f');
    EF.spawnChips(g, node.x, node.y, '#8a5a2b');
    if (node.hp <= 0) {
      EF.giveItem(g, 'wood', EF.GATHER.treeFallWood);
      g.gathered += EF.GATHER.treeFallWood;
      EF.floater(g, node.x, node.y - 52, '+2 Wood — tree felled!', '#ffd166');
      g.nodes = g.nodes.filter((n) => n !== node);
    }
    return 'chop';
  }
  if (node.kind === 'rock') {
    node.hp -= 1;
    EF.giveItem(g, 'stone', EF.GATHER.rockHitStone);
    g.gathered += EF.GATHER.rockHitStone;
    g.stats.mined += 1;
    EF.floater(g, node.x, node.y - 30, '+1 Stone', '#9aa3ad');
    EF.spawnChips(g, node.x, node.y, '#7d838c');
    if (node.hp <= 0) {
      EF.giveItem(g, 'stone', EF.GATHER.rockFallStone);
      g.gathered += EF.GATHER.rockFallStone;
      EF.floater(g, node.x, node.y - 48, '+2 Stone', '#ffd166');
      g.nodes = g.nodes.filter((n) => n !== node);
    }
    return 'mine';
  }
  if (node.kind === 'driftwood') {
    EF.giveItem(g, 'wood', 2);
    g.gathered += 2;
    EF.floater(g, node.x, node.y - 26, '+2 Wood — driftwood', '#b07a3f');
    g.nodes = g.nodes.filter((n) => n !== node);
    return 'chop';
  }
  if (node.kind === 'bush') {
    if (node.berries <= 0) { EF.floater(g, node.x, node.y - 26, 'No berries yet', '#cbbf9f'); return 'none'; }
    const take = node.berries;
    node.berries = 0;
    node.regrowAt = g.day + EF.GATHER.bushRegrowDays;
    EF.giveItem(g, 'berry', take);
    g.gathered += take;
    g.stats.picked += 1;
    EF.floater(g, node.x, node.y - 26, '+' + take + ' Berries', '#e14b6a');
    return 'pick';
  }
  if (node.kind === 'mushroom') {
    // One mushroom in five is a bad one: it still feeds, then bites.
    const bad = Math.random() < EF.GATHER.mushroomBadChance;
    EF.giveItem(g, 'mushroom', 1);
    g.gathered += 1;
    g.stats.picked += 1;
    if (bad) {
      p.health = EF.clamp(p.health - EF.GATHER.mushroomBadDamage, 0, 100);
      p.hurtFlash = 0.4;
      EF.floater(g, node.x, node.y - 26, 'Bad mushroom! -8', '#e4572e');
    } else {
      EF.floater(g, node.x, node.y - 26, '+1 Mushroom', '#c9a86a');
    }
    g.nodes = g.nodes.filter((n) => n !== node);
    return 'pick';
  }
  return 'none';
};

// Bushes grow their berries back after a day.
EF.tickWorld = function (g, dt) {
  for (const n of g.nodes) {
    if (n.kind === 'bush' && n.berries === 0 && n.regrowAt !== undefined && g.day >= n.regrowAt) {
      n.berries = EF.GATHER.bushBerries;
      n.regrowAt = undefined;
    }
  }
  // Campfires burn fuel; an empty one goes out.
  for (const s of g.structures) {
    if (s.kind === 'campfire' && s.lit) {
      s.fuel -= EF.FIRE.burnPerSec * dt;
      if (s.fuel <= 0) { s.fuel = 0; s.lit = false; }
    }
  }
};

// A burst of little chips when the axe lands.
EF.spawnChips = function (g, x, y, color) {
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 90;
    g.particles.push({ kind: 'chip', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      life: 0.5 + Math.random() * 0.3, maxLife: 0.8, color, size: 2 + Math.random() * 3 });
  }
};

// Fire embers rise from every lit campfire.
EF.spawnEmbers = function (g, dt) {
  for (const s of g.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    if (Math.random() < dt * 22) {
      g.particles.push({ kind: 'ember', x: s.x + (Math.random() - 0.5) * 14, y: s.y - 6,
        vx: (Math.random() - 0.5) * 12, vy: -28 - Math.random() * 30,
        life: 0.9 + Math.random() * 0.7, maxLife: 1.6, color: Math.random() < 0.5 ? '#ffd166' : '#ff8c42',
        size: 1.5 + Math.random() * 2 });
    }
  }
};

// Particles and floaters age and move; the dead are dropped.
EF.tickParticles = function (g, dt) {
  for (const pt of g.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'chip') pt.vy += 260 * dt;
    if (pt.kind === 'ember') pt.vx += (Math.random() - 0.5) * 8 * dt;
  }
  g.particles = g.particles.filter((pt) => pt.life > 0);
  for (const f of g.floaters) { f.life -= dt; f.y -= 26 * dt; }
  g.floaters = g.floaters.filter((f) => f.life > 0);
};
