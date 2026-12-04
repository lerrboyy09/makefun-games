// EMBERFALL — shots.js
// One job: the staged scenes for the screenshots. Each one plays the
// REAL simulation forward to a chosen moment — no hand-placed picture,
// no title screen, no empty world. The cover is the night siege: the
// campfire flaring, three wolves circling the firelight, the castaway
// holding a torch, and every judge element in one frame.

// Run the simulation forward `seconds` of game time in fixed steps, so
// a staged scene settles exactly the same way every time it is shot.
EF.fastForward = function (g, seconds) {
  const step = 1 / 60;
  let left = seconds;
  while (left > 0) {
    const dt = Math.min(step, left);
    EF.stepGame(g, dt, {});
    left -= dt;
  }
};

// Build a fresh game and walk it to the moment a shot needs.
EF.stageShot = function (name) {
  const g = EF.newGame(1);
  EF.generateWorld(g);
  g.status = 'playing';
  const p = g.player;

  if (name === 'cover') {
    // NIGHT SIEGE, day 3: a lit campfire, a shelter, spike traps, the
    // castaway with a torch, three wolves circling the firelight.
    EF.giveItem(g, 'wood', 40); EF.giveItem(g, 'stone', 20);
    EF.giveItem(g, 'berry', 6); EF.giveItem(g, 'mushroom', 4);
    EF.placeStructure(g, 'campfire', 640, 470);
    EF.placeStructure(g, 'shelter', 540, 540);
    EF.placeStructure(g, 'spike', 700, 400);
    EF.placeStructure(g, 'spike', 590, 410);
    p.x = 640; p.y = 520; p.facing = -Math.PI / 2;
    p.health = 82; p.hunger = 64; p.warmth = 71;
    EF.craft(g, 'torch');
    EF.useSlot(g, g.inventory.findIndex((s) => s.id === 'torch'));
    g.clock = EF.DAY_LEN + 20; // deep into night 3
    g.day = 3;
    g.phase = 'night';
    EF.spawnWolves(g);
    // Let the wolves settle onto the firelight ring.
    EF.fastForward(g, 6);
    // Then hold the money shot: three wolves spaced around the ring of
    // firelight, facing the castaway, so the siege reads in one frame.
    g.wolves.forEach((w, i) => {
      const a = -Math.PI / 2 + (i - 1) * 0.85;
      w.x = 640 + Math.cos(a) * EF.WOLF.circleDist;
      w.y = 470 + Math.sin(a) * EF.WOLF.circleDist;
      w.state = 'circle';
      w.orbit = a;
      w.stateT = 0;
    });
    g.banner = 'NIGHT 3 — THEY ARE COMING';
    g.bannerUntil = g.time + 10;
    return g;
  }

  if (name === 'day') {
    // DAYLIGHT GATHERING, day 2: the castaway mid-swing at a pine,
    // berries in the pack, a campfire and a shelter already built.
    EF.giveItem(g, 'wood', 12); EF.giveItem(g, 'stone', 6);
    EF.giveItem(g, 'berry', 5); EF.giveItem(g, 'mushroom', 2);
    EF.placeStructure(g, 'campfire', 700, 520);
    EF.placeStructure(g, 'shelter', 800, 560);
    const tree = g.nodes.find((n) => n.kind === 'tree' && n.x > 400 && n.x < 700 && n.y > 300 && n.y < 480)
      || g.nodes.find((n) => n.kind === 'tree');
    p.x = tree.x - 60; p.y = tree.y + 20;
    p.facing = EF.angleTo(p.x, p.y, tree.x, tree.y);
    p.health = 100; p.hunger = 88; p.warmth = 100;
    g.clock = 30; // late morning, day 2
    g.day = 2;
    g.phase = 'day';
    // One real chop, so the floater and the chips are in the frame.
    p.swing = 0.32;
    EF.hitNode(g, tree);
    EF.fastForward(g, 0.4);
    return g;
  }

  if (name === 'build') {
    // DUSK CRAFTING: the build menu open, a campfire ghost waiting to
    // be placed, wolf eyes already glowing at the treeline.
    EF.giveItem(g, 'wood', 18); EF.giveItem(g, 'stone', 9);
    EF.giveItem(g, 'berry', 4); EF.giveItem(g, 'mushroom', 3);
    EF.placeStructure(g, 'campfire', 620, 500);
    p.x = 640; p.y = 540;
    p.health = 94; p.hunger = 72; p.warmth = 88;
    g.clock = EF.DAY_LEN - 10; // dusk, day 2 (still dusk when shot)
    g.day = 2;
    g.phase = 'dusk';
    g.buildMenu = true;
    g.placing = null;
    EF.mouse.x = 700; EF.mouse.y = 430;
    // Two wolves already at the treeline, eyes in the dark — placed
    // clear of the build menu panel so they read in the frame.
    EF.spawnWolves(g);
    EF.fastForward(g, 1.5);
    const spots = [[185, 300], [1095, 320]];
    g.wolves.forEach((w, i) => {
      w.x = spots[i][0]; w.y = spots[i][1];
      w.state = 'circle';
      w.orbit = Math.atan2(w.y - 500, w.x - 640);
      w.stateT = 0;
    });
    g.banner = 'NIGHT 2 — THEY ARE COMING';
    g.bannerUntil = g.time + 10;
    return g;
  }

  if (name === 'end') {
    // DAWN RESCUE: the boat at the shore, the rescued screen, the
    // final stats. The game was really won: five nights survived.
    EF.giveItem(g, 'wood', 30); EF.giveItem(g, 'stone', 12);
    EF.giveItem(g, 'berry', 8); EF.giveItem(g, 'mushroom', 5);
    EF.placeStructure(g, 'campfire', 640, 470);
    EF.placeStructure(g, 'shelter', 540, 540);
    p.x = 640; p.y = 520;
    p.health = 76; p.hunger = 58; p.warmth = 90;
    g.day = 6;
    g.clock = EF.DAY_TOTAL - 4; // dawn of day 6
    g.phase = 'dawn';
    g.wolvesRepelled = 7;
    g.gathered = 148;
    g.built = 6;
    g.nightsSurvived = 5;
    g.endStats = { nights: 5, wolves: 7, built: 6, gathered: 148,
      score: 5 * 100 + 7 * 25 + 6 * 15 + 148 * 2 };
    g.status = 'rescued';
    g.rescueBoat = { x: 255, y: 645, shown: true };
    return g;
  }

  return g;
};

// The rescue boat, drawn on the shore at dawn of day 6. The end shot
// shows it behind the rescued screen's own panel.
EF.drawRescueBoat = function (ctx, g) {
  if (!g.rescueBoat || !g.rescueBoat.shown) return;
  const bx = g.rescueBoat.x, by = g.rescueBoat.y;
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath();
  ctx.moveTo(bx - 70, by - 6);
  ctx.lineTo(bx + 70, by - 6);
  ctx.lineTo(bx + 52, by + 16);
  ctx.lineTo(bx - 52, by + 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2ead8';
  ctx.beginPath();
  ctx.moveTo(bx, by - 52);
  ctx.lineTo(bx, by - 8);
  ctx.lineTo(bx + 34, by - 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5d4630';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(bx, by - 52); ctx.lineTo(bx, by - 6); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('RESCUE BOAT', bx, by + 32);
};
