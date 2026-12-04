// EMBERFALL — player.js
// One job: the castaway. Walking, sprinting, facing the mouse, swinging
// the axe, and the one update that moves the player each frame.

// Move the player with the keys held down. WASD and arrows both work;
// Shift sprints and burns hunger faster. The island's edge, the pond
// and the cabin block the way.
EF.updatePlayer = function (g, dt, keys) {
  const p = g.player;
  let dx = 0, dy = 0;
  if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) dx += 1;
  p.moving = dx !== 0 || dy !== 0;
  p.sprinting = p.moving && !!keys['ShiftLeft'] && p.hunger > 5;
  if (p.moving) {
    const len = Math.hypot(dx, dy);
    const speed = p.sprinting ? EF.PLAYER.sprint : EF.PLAYER.walk;
    const nx = p.x + (dx / len) * speed * dt;
    const ny = p.y + (dy / len) * speed * dt;
    // Step axis by axis so the player slides along the shore, not into it.
    if (EF.onIsland(nx, p.y) && !EF.inCabin(nx, p.y)) p.x = nx;
    if (EF.onIsland(p.x, ny) && !EF.inCabin(p.x, ny)) p.y = ny;
    p.x = EF.clamp(p.x, EF.ISLAND.cx - EF.ISLAND.rx + 12, EF.ISLAND.cx + EF.ISLAND.rx - 12);
    p.y = EF.clamp(p.y, EF.ISLAND.cy - EF.ISLAND.ry + 12, EF.ISLAND.cy + EF.ISLAND.ry - 12);
  }
  if (p.swing > 0) p.swing -= dt;
};

// The ruined cabin is solid.
EF.inCabin = function (x, y) {
  const c = EF.CABIN;
  return x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h;
};

// Face the mouse. The axe swings where the player looks.
EF.faceMouse = function (g, mx, my) {
  const p = g.player;
  p.facing = EF.angleTo(p.x, p.y, mx, my);
};

// One click (or Space): swing the axe toward the facing. A node in
// reach is gathered; a wolf in reach takes a hit and is driven back.
EF.swingAxe = function (g) {
  const p = g.player;
  if (p.swing > 0 || g.status !== 'playing') return;
  p.swing = 0.32;
  const target = EF.findTarget(g, p.x, p.y, p.facing);
  if (!target) { EF.playSound('swing'); return; }
  if (target.kind === 'node') {
    const sound = EF.hitNode(g, target.obj);
    if (sound === 'chop') EF.playSound('chop');
    else if (sound === 'mine') EF.playSound('mine');
    else if (sound === 'pick') EF.playSound('pick');
  } else if (target.kind === 'wolf') {
    EF.hurtWolf(g, target.obj, EF.PLAYER.axeDamage, p.x, p.y);
    EF.playSound('hit');
  }
};

// A wolf takes a hit: it loses health, is knocked back, and after two
// axe hits it flees the island for the night.
EF.hurtWolf = function (g, wolf, dmg, fromX, fromY) {
  wolf.hp -= dmg;
  wolf.hits = (wolf.hits || 0) + 1;
  const a = EF.angleTo(fromX, fromY, wolf.x, wolf.y);
  wolf.x += Math.cos(a) * 26;
  wolf.y += Math.sin(a) * 26;
  wolf.flash = 0.25;
  if (wolf.hp <= 0 || wolf.hits >= 2) {
    wolf.state = 'flee';
    wolf.fleeUntil = g.time + 6;
    g.wolvesRepelled += 1;
    EF.floater(g, wolf.x, wolf.y - 30, 'Wolf driven off!', '#7ee081');
  }
};
