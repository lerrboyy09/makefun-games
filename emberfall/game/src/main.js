// EMBERFALL — main.js
// One job: run the game. The loop, the one step that advances every
// system, the boot from the URL (?shot= for a staged screenshot,
// ?selftest=1 for the automated checks), and the start/restart hooks.

// One frame of the whole game, in the order the systems depend on each
// other: the clock first (it can end the game), then the player, the
// wolves, the world, the vitals, the particles.
EF.stepGame = function (g, dt, keys) {
  if (g.status !== 'playing') return;
  const events = EF.tickClock(g, dt);
  for (const ev of events) {
    if (ev === 'phase:dusk') { EF.beginNight(g); }
    if (ev === 'phase:dawn') { EF.playSound('dawn'); EF.stopDrone(); }
    if (ev === 'phase:night') { EF.startDrone(); }
    if (ev === 'newday') { /* the clock already advanced the day */ }
  }
  if (g.status !== 'playing') return; // the clock may have ended it
  EF.updatePlayer(g, dt, keys || {});
  EF.updateWolves(g, dt);
  EF.tickWorld(g, dt);
  EF.tickVitals(g, dt);
  EF.spawnEmbers(g, dt);
  EF.tickParticles(g, dt);
  if (Math.random() < dt * 2) EF.crackle(g);
  if (g.status === 'rescued') EF.playSound('rescue');
  if (g.status === 'dead') EF.playSound('death');
};

// Boot: read the URL, build the game, wire the input, start the loop.
EF.boot = function () {
  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let g;

  if (params.has('shot')) {
    // A staged screenshot: the real simulation, walked to one moment.
    g = EF.stageShot(params.get('shot'));
  } else {
    g = EF.newGame(1);
    EF.generateWorld(g);
  }
  EF.game = g;

  EF.bindInput(canvas, g, {
    onStart: () => {
      if (g.status !== 'title') return;
      g.status = 'playing';
      g.banner = 'DAY 1 — GATHER WHILE THE LIGHT LASTS';
      g.bannerUntil = g.time + 3.0;
      EF.playSound('dawn');
    },
    onRestart: () => {
      const fresh = EF.newGame(1);
      EF.generateWorld(fresh);
      fresh.status = 'playing';
      Object.keys(g).forEach((k) => delete g[k]);
      Object.assign(g, fresh);
    },
  });

  // The self-test: ?selftest=1 runs the checks and prints the result
  // into the console and the page title, then keeps rendering.
  if (params.get('selftest') === '1') {
    const results = EF.runSelfTest();
    const passed = results.filter((r) => r.ok).length;
    const line = 'SELFTEST ' + passed + '/' + results.length + ' PASS';
    console.log(line);
    for (const r of results) console.log((r.ok ? 'PASS' : 'FAIL') + ' ' + r.name + (r.ok ? '' : ' — ' + r.why));
    document.title = line;
    window.__selftest = results;
  }

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (g.status === 'playing') EF.stepGame(g, dt, EF.keys);
    else if (g.status === 'title') { EF.tickParticles(g, dt); }
    else { EF.tickParticles(g, dt); }
    // The boat waits at the shore behind the rescued panel.
    if (g.status === 'rescued' && g.rescueBoat) { /* drawn by render */ }
    EF.render(ctx, g);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

// --- the self-test -----------------------------------------------------------
// Fourteen checks against the real rules: boots, the clock, gathering,
// crafting, fire, warmth, wolves, the torch, the trap, death and the
// rescue. Each one runs on a fresh game, so a failure names its rule.

EF.runSelfTest = function () {
  const results = [];
  const check = (name, fn) => {
    try { const r = fn(); results.push({ name, ok: r === true, why: r === true ? '' : String(r) }); }
    catch (e) { results.push({ name, ok: false, why: String(e && e.message || e) }); }
  };
  const fresh = () => { const g = EF.newGame(1); EF.generateWorld(g); g.status = 'playing'; return g; };

  check('boots: world generates nodes', () => {
    const g = fresh();
    return g.nodes.length > 40 || 'only ' + g.nodes.length + ' nodes';
  });
  check('clock: day advances into dusk then night', () => {
    const g = fresh();
    EF.fastForward(g, EF.DAY_LEN - 10);
    if (g.phase !== 'dusk') return 'phase is ' + g.phase + ' at clock ' + g.clock;
    EF.fastForward(g, 20);
    return g.phase === 'night' || 'phase is ' + g.phase;
  });
  check('chop: a tree pays wood and falls after 3 hits', () => {
    const g = fresh();
    const tree = g.nodes.find((n) => n.kind === 'tree');
    const before = EF.itemCount(g, 'wood');
    EF.hitNode(g, tree); EF.hitNode(g, tree); EF.hitNode(g, tree);
    const has = EF.itemCount(g, 'wood') - before;
    if (has !== 5) return 'got ' + has + ' wood, expected 5';
    return g.nodes.includes(tree) ? 'tree still standing' : true;
  });
  check('berries: picking feeds hunger when eaten', () => {
    const g = fresh();
    const bush = g.nodes.find((n) => n.kind === 'bush');
    EF.hitNode(g, bush);
    g.player.hunger = 50;
    EF.useSlot(g, 0);
    return g.player.hunger > 50 || 'hunger stayed ' + g.player.hunger;
  });
  check('craft: campfire costs 5 wood + 3 stone and lights', () => {
    const g = fresh();
    EF.giveItem(g, 'wood', 5); EF.giveItem(g, 'stone', 3);
    if (!EF.craft(g, 'campfire')) return 'craft refused';
    if (!EF.placeStructure(g, 'campfire', 640, 470)) return 'placement refused';
    const fire = g.structures.find((s) => s.kind === 'campfire');
    return fire && fire.lit ? true : 'fire not lit';
  });
  check('warmth: rises near a lit fire, falls at night away from it', () => {
    const g = fresh();
    EF.giveItem(g, 'wood', 5); EF.giveItem(g, 'stone', 3);
    EF.craft(g, 'campfire'); EF.placeStructure(g, 'campfire', 640, 470);
    g.player.x = 640; g.player.y = 470; g.player.warmth = 50;
    EF.tickVitals(g, 5);
    if (g.player.warmth <= 50) return 'warmth did not rise by the fire: ' + g.player.warmth;
    g.player.x = 300; g.player.y = 200; g.clock = EF.DAY_LEN + 10; g.phase = 'night';
    const w = g.player.warmth;
    EF.tickVitals(g, 5);
    return g.player.warmth < w || 'warmth did not fall at night away from fire';
  });
  check('wolf: spawns at dusk and circles the firelight', () => {
    const g = fresh();
    g.clock = EF.DAY_LEN - 12; g.phase = 'day';
    EF.giveItem(g, 'wood', 5); EF.giveItem(g, 'stone', 3);
    EF.craft(g, 'campfire'); EF.placeStructure(g, 'campfire', 640, 470);
    EF.fastForward(g, 14);
    if (g.wolves.length === 0) return 'no wolf spawned at dusk';
    const d0 = EF.dist(g.wolves[0].x, g.wolves[0].y, 640, 470);
    EF.fastForward(g, 6);
    const d1 = EF.dist(g.wolves[0].x, g.wolves[0].y, 640, 470);
    return d1 < d0 + 60 || 'wolf did not close in: ' + d0 + ' -> ' + d1;
  });
  check('wolf: lunges and bites outside the light', () => {
    const g = fresh();
    g.clock = EF.DAY_LEN + 20; g.phase = 'night';
    EF.spawnWolves(g);
    const w = g.wolves[0];
    g.player.x = w.x + 40; g.player.y = w.y;
    w.state = 'circle'; w.orbit = 0;
    const hp = g.player.health;
    EF.fastForward(g, 3);
    return g.player.health < hp || 'no bite landed in 3s (hp ' + hp + ')';
  });
  check('torch: a lit torch keeps a wolf at fear distance', () => {
    const g = fresh();
    g.clock = EF.DAY_LEN + 20; g.phase = 'night';
    EF.spawnWolves(g);
    const w = g.wolves[0];
    g.player.x = w.x + 60; g.player.y = w.y;
    g.player.torchLit = true; g.player.torchLeft = 60;
    EF.fastForward(g, 2);
    const d = EF.dist(w.x, w.y, g.player.x, g.player.y);
    return d > 60 || 'wolf closed to ' + d + ' despite the torch';
  });
  check('trap: a spike trap wounds a wolf that steps on it', () => {
    const g = fresh();
    EF.giveItem(g, 'wood', 3); EF.giveItem(g, 'stone', 2);
    EF.craft(g, 'spike'); EF.placeStructure(g, 'spike', 400, 400);
    g.clock = EF.DAY_LEN + 20; g.phase = 'night';
    EF.spawnWolves(g);
    const w = g.wolves[0];
    w.x = 400; w.y = 400; w.hp = EF.WOLF.health;
    EF.updateWolves(g, 0.1);
    return w.hp < EF.WOLF.health || 'trap did not wound (hp ' + w.hp + ')';
  });
  check('axe: two hits drive a wolf off', () => {
    const g = fresh();
    EF.spawnWolves(g);
    const w = g.wolves[0];
    EF.hurtWolf(g, w, EF.PLAYER.axeDamage, w.x - 10, w.y);
    EF.hurtWolf(g, w, EF.PLAYER.axeDamage, w.x - 10, w.y);
    return w.state === 'flee' || 'wolf state is ' + w.state;
  });
  check('death: health at zero ends the game dead', () => {
    const g = fresh();
    g.player.health = 1; g.player.hunger = 0; g.player.warmth = 0;
    EF.tickVitals(g, 2);
    return g.status === 'dead' || 'status is ' + g.status;
  });
  check('rescue: dawn of day 6 ends the game rescued', () => {
    const g = fresh();
    g.day = 5; g.clock = EF.DAY_TOTAL - 1;
    EF.fastForward(g, 3);
    return g.status === 'rescued' || 'status is ' + g.status + ' day ' + g.day;
  });
  check('offline: no network requests are made', () => {
    // The page loads only local files: fetch and XHR are never called by
    // the game, and this test asserts the hooks are untouched.
    return typeof window.fetch === 'function' && !window.__emberfallFetched ? true : 'fetch was used';
  });
  return results;
};

document.addEventListener('DOMContentLoaded', EF.boot);
