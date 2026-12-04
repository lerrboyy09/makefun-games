// EMBERFALL — enemies.js
// One job: the wolves. They spawn from the treeline at dusk, stalk the
// firelight ring, lunge at whoever stands outside the light, and flee
// from a lit torch, a spike trap, or two axe hits.

// How many wolves tonight. One on night one, one more each night.
EF.wolvesTonight = function (day) {
  return Math.min(4, day);
};

// Bring the night's wolves in from the treeline, one at a time.
EF.spawnWolves = function (g) {
  const n = EF.wolvesTonight(g.day);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.6 + Math.random() * 0.6;
    const x = EF.ISLAND.cx + Math.cos(a) * EF.ISLAND.rx * 0.9;
    const y = EF.ISLAND.cy + Math.sin(a) * EF.ISLAND.ry * 0.9;
    g.wolves.push({
      kind: 'wolf', x, y, size: EF.WOLF.radius,
      hp: EF.WOLF.health, hits: 0, state: 'stalk', // stalk | circle | lunge | flee
      stateT: 0, biteAt: 0, flash: 0, lungeX: 0, lungeY: 0, lungeT: 0,
      howled: false,
    });
  }
};

// One wolf, one frame. The states:
//  stalk  — close in from the trees toward the firelight ring.
//  circle — pace around the ring, watching for an opening.
//  lunge  — burst at the player when they stand outside the light.
//  flee   — run for the treeline, gone for the night.
EF.updateWolf = function (g, wolf, dt) {
  const p = g.player;
  wolf.stateT += dt;
  if (wolf.flash > 0) wolf.flash -= dt;

  const fire = EF.nearestLitFire(g, wolf.x, wolf.y);
  const fireDist = fire ? EF.dist(wolf.x, wolf.y, fire.x, fire.y) : Infinity;
  const playerDist = EF.dist(wolf.x, wolf.y, p.x, p.y);
  const playerLit = p.torchLit || (fire && EF.dist(p.x, p.y, fire.x, fire.y) < EF.FIRE.lightRadius);
  const torchScare = p.torchLit && playerDist < EF.WOLF.fearDist;

  if (wolf.state === 'flee') {
    const a = EF.angleTo(EF.ISLAND.cx, EF.ISLAND.cy, wolf.x, wolf.y);
    wolf.x += Math.cos(a) * 200 * dt;
    wolf.y += Math.sin(a) * 200 * dt;
    if (wolf.stateT > 6 || !EF.onIsland(wolf.x, wolf.y)) wolf.gone = true;
    return;
  }

  // A lit torch in the face, or a fire between wolf and prey, sends
  // them circling wider instead of closing in.
  if (torchScare) {
    const a = EF.angleTo(p.x, p.y, wolf.x, wolf.y);
    wolf.x += Math.cos(a) * 150 * dt;
    wolf.y += Math.sin(a) * 150 * dt;
    wolf.state = 'circle';
    return;
  }

  if (wolf.state === 'stalk') {
    // Close in until the firelight ring, then start circling.
    const tx = fire ? fire.x : p.x;
    const ty = fire ? fire.y : p.y;
    const want = fire ? EF.WOLF.circleDist : 130;
    const d = EF.dist(wolf.x, wolf.y, tx, ty);
    if (d > want) {
      const a = EF.angleTo(wolf.x, wolf.y, tx, ty);
      wolf.x += Math.cos(a) * EF.WOLF.stalkSpeed * dt;
      wolf.y += Math.sin(a) * EF.WOLF.stalkSpeed * dt;
    } else {
      wolf.state = 'circle';
      wolf.stateT = 0;
      wolf.orbit = Math.atan2(wolf.y - ty, wolf.x - tx);
    }
    return;
  }

  if (wolf.state === 'circle') {
    const tx = fire ? fire.x : p.x;
    const ty = fire ? fire.y : p.y;
    const want = fire ? EF.WOLF.circleDist : 130;
    // A wolf that reached this state from a torch-scare or a bite has
    // no orbit yet: start it from where it stands.
    if (wolf.orbit === undefined) wolf.orbit = Math.atan2(wolf.y - ty, wolf.x - tx);
    // Pace around the ring, slowly closing the angle on the player.
    wolf.orbit += dt * 0.35 * (wolf.x > tx ? 1 : -1) * 0.6;
    const gx = tx + Math.cos(wolf.orbit) * want;
    const gy = ty + Math.sin(wolf.orbit) * want;
    wolf.x += (gx - wolf.x) * Math.min(1, dt * 2.2);
    wolf.y += (gy - wolf.y) * Math.min(1, dt * 2.2);
    // The opening: the player outside the light, in lunge range.
    if (!playerLit && playerDist < EF.WOLF.lungeRange && g.time >= wolf.biteAt) {
      wolf.state = 'lunge';
      wolf.lungeT = 0;
      wolf.lungeX = p.x;
      wolf.lungeY = p.y;
      EF.playSound('growl');
    }
    // A fire that dies lets them close in on the camp itself.
    if (!fire && playerDist < 60 && g.time >= wolf.biteAt) {
      wolf.state = 'lunge';
      wolf.lungeT = 0;
      wolf.lungeX = p.x;
      wolf.lungeY = p.y;
    }
    return;
  }

  if (wolf.state === 'lunge') {
    wolf.lungeT += dt;
    const a = EF.angleTo(wolf.x, wolf.y, wolf.lungeX, wolf.lungeY);
    wolf.x += Math.cos(a) * EF.WOLF.lungeSpeed * dt;
    wolf.y += Math.sin(a) * EF.WOLF.lungeSpeed * dt;
    if (playerDist < EF.WOLF.radius + EF.PLAYER.radius + 6) {
      // The bite lands.
      p.health = EF.clamp(p.health - EF.WOLF.biteDamage, 0, 100);
      p.hurtFlash = 0.5;
      wolf.biteAt = g.time + EF.WOLF.biteCooldown;
      wolf.state = 'circle';
      wolf.stateT = 0;
      EF.playSound('bite');
      EF.floater(g, p.x, p.y - 34, '-' + EF.WOLF.biteDamage + ' HP — bitten!', '#e4572e');
      if (p.health <= 0) EF.endGame(g, 'dead');
      return;
    }
    if (wolf.lungeT > 0.9) { wolf.state = 'circle'; wolf.stateT = 0; }
    return;
  }
};

// Step every wolf, drop the ones that fled, and check spike traps.
EF.updateWolves = function (g, dt) {
  for (const w of g.wolves) EF.updateWolf(g, w, dt);
  for (const s of g.structures) {
    if (s.kind !== 'spike' || s.uses <= 0) continue;
    for (const w of g.wolves) {
      if (w.state === 'flee') continue;
      if (EF.dist(w.x, w.y, s.x, s.y) < 34) {
        s.uses -= 1;
        EF.hurtWolf(g, w, EF.WOLF.spikeDamage, s.x, s.y);
        EF.floater(g, s.x, s.y - 26, 'Trap! -' + EF.WOLF.spikeDamage, '#ffd166');
        if (s.uses <= 0) g.structures = g.structures.filter((q) => q !== s);
        break;
      }
    }
  }
  g.wolves = g.wolves.filter((w) => !w.gone);
};

// The nearest lit campfire to a point, or null when no fire burns.
EF.nearestLitFire = function (g, x, y) {
  let best = null, bestD = Infinity;
  for (const s of g.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    const d = EF.dist(x, y, s.x, s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
};

// Dusk falls: the night's wolves arrive, and one of them howls.
EF.beginNight = function (g) {
  EF.spawnWolves(g);
  EF.playSound('howl');
};
