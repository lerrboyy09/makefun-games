// EMBERFALL — state.js
// One job: the game's state and its rules. A fresh state, the clock, the
// vitals, the pack, crafting, using things, and the score. Nothing here
// draws; render.js reads this state and draws it.

// A fresh game. Seed 1 is the island every screenshot and self-test uses.
EF.newGame = function (seed) {
  return {
    seed: seed || 1,
    time: 0,              // seconds since the run started (game time)
    clock: 8,             // seconds into the current day (0..150)
    day: 1,
    phase: 'day',         // 'day' | 'dusk' | 'night' | 'dawn'
    phaseChanged: true,
    banner: '',
    bannerUntil: 0,
    player: {
      x: 640, y: 470, facing: -Math.PI / 2, moving: false, sprinting: false,
      health: 100, hunger: 100, warmth: 100,
      swing: 0,           // axe swing animation timer
      swingTarget: null,  // what the swing is aimed at
      hurtFlash: 0,
      torchLit: false, torchLeft: 0,
    },
    inventory: [],        // [{ id, count }] in slot order
    nodes: [],            // gatherable things on the island (world.js fills)
    structures: [],       // campfires, shelters, spike traps
    wolves: [],
    particles: [],        // embers, pickup numbers, leaves
    floaters: [],         // floating "+1 Wood" texts
    wolvesRepelled: 0,
    gathered: 0,
    built: 0,
    nightsSurvived: 0,
    status: 'title',      // 'title' | 'playing' | 'rescued' | 'dead'
    endStats: null,
    buildMenu: false,
    placing: null,        // recipe id waiting for a mouse click to place
    ghost: { x: 0, y: 0, ok: false },
    stats: { chopped: 0, mined: 0, picked: 0, crafted: 0 },
  };
};

// --- the clock -----------------------------------------------------------

// Which part of the day the clock is in. Dusk is the last 12 seconds of
// day; dawn the first 8 seconds after night ends.
EF.phaseOf = function (clock) {
  if (clock < EF.DAY_LEN - 12) return 'day';
  if (clock < EF.DAY_LEN) return 'dusk';
  if (clock < EF.DAY_TOTAL - 8) return 'night';
  return 'dawn';
};

// 0 = full daylight, 1 = full night. Dusk and dawn blend between them.
EF.darkness = function (clock) {
  if (clock < EF.DAY_LEN - 12) return 0;
  if (clock < EF.DAY_LEN) return (clock - (EF.DAY_LEN - 12)) / 12 * 0.55;
  if (clock < EF.DAY_TOTAL - 8) return 0.55 + 0.45 * Math.min(1, (clock - EF.DAY_LEN) / 10);
  return 1 - (clock - (EF.DAY_TOTAL - 8)) / 8;
};

// Advance the clock by dt seconds. Returns the events the loop must act
// on: a phase change (banner, wolf spawn, howl) or a new day.
EF.tickClock = function (g, dt) {
  const events = [];
  g.time += dt;
  g.clock += dt;
  if (g.clock >= EF.DAY_TOTAL) {
    g.clock -= EF.DAY_TOTAL;
    g.day += 1;
    events.push('newday');
    if (g.day > EF.WIN_NIGHTS) {
      // Dawn of day 6: the rescue boat comes.
      EF.endGame(g, 'rescued');
      return events;
    }
  }
  const phase = EF.phaseOf(g.clock);
  if (phase !== g.phase) {
    g.phase = phase;
    g.phaseChanged = true;
    events.push('phase:' + phase);
    if (phase === 'dusk') {
      g.banner = 'NIGHT ' + g.day + ' — THEY ARE COMING';
      g.bannerUntil = g.time + 3.2;
    } else if (phase === 'dawn') {
      g.banner = 'DAWN — DAY ' + g.day;
      g.bannerUntil = g.time + 3.0;
      g.nightsSurvived = g.day - 1;
    } else if (phase === 'day' && g.day > 1) {
      g.banner = 'DAY ' + g.day + ' — GATHER WHILE THE LIGHT LASTS';
      g.bannerUntil = g.time + 2.6;
    }
  }
  return events;
};

// --- the pack ------------------------------------------------------------

EF.itemCount = function (g, id) {
  let n = 0;
  for (const slot of g.inventory) if (slot.id === id) n += slot.count;
  return n;
};

EF.giveItem = function (g, id, n) {
  for (const slot of g.inventory) {
    if (slot.id === id) { slot.count += n; return; }
  }
  if (g.inventory.length < EF.INVENTORY_SLOTS) g.inventory.push({ id, count: n });
  // A full pack drops the surplus: the floater says so, nothing is lost
  // silently in the rules — the count simply never lands.
};

EF.takeItem = function (g, id, n) {
  let left = n;
  for (const slot of g.inventory) {
    if (left <= 0) break;
    if (slot.id !== id) continue;
    const take = Math.min(slot.count, left);
    slot.count -= take; left -= take;
  }
  g.inventory = g.inventory.filter((s) => s.count > 0);
  return left === 0;
};

EF.canAfford = function (g, cost) {
  for (const id of Object.keys(cost)) {
    if (EF.itemCount(g, id) < cost[id]) return false;
  }
  return true;
};

EF.payCost = function (g, cost) {
  for (const id of Object.keys(cost)) EF.takeItem(g, id, cost[id]);
};

// --- crafting ------------------------------------------------------------

EF.craft = function (g, recipeId) {
  const recipe = EF.RECIPES.find((r) => r.id === recipeId);
  if (!recipe || !EF.canAfford(g, recipe.cost)) return false;
  EF.payCost(g, recipe.cost);
  g.stats.crafted += 1;
  if (recipe.place) {
    // Placed things wait for a mouse click on the island.
    g.placing = recipeId;
    g.buildMenu = false;
    return true;
  }
  EF.giveItem(g, recipeId, 1);
  EF.floater(g, g.player.x, g.player.y - 30, 'Crafted ' + recipe.name, '#ffd166');
  return true;
};

// Put a placed structure down at x, y. Returns false when the spot is
// no good (water, pond, cabin, another structure, off the island).
EF.placeStructure = function (g, recipeId, x, y) {
  const recipe = EF.RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return false;
  if (!EF.spotIsLand(g, x, y)) return false;
  for (const s of g.structures) {
    if (EF.dist(s.x, s.y, x, y) < 46) return false;
  }
  if (recipeId === 'campfire') {
    g.structures.push({ kind: 'campfire', x, y, fuel: EF.FIRE.startFuel, lit: true });
  } else if (recipeId === 'shelter') {
    g.structures.push({ kind: 'shelter', x, y, fuel: 0, lit: false });
  } else if (recipeId === 'spike') {
    g.structures.push({ kind: 'spike', x, y, fuel: 0, lit: false, uses: 3 });
  }
  g.built += 1;
  g.placing = null;
  EF.floater(g, x, y - 34, 'Built ' + recipe.name, '#ffd166');
  return true;
};

// --- using things ----------------------------------------------------------

EF.useSlot = function (g, index) {
  const slot = g.inventory[index];
  if (!slot) return false;
  if (slot.id === 'berry') {
    EF.takeItem(g, 'berry', 1);
    g.player.hunger = EF.clamp(g.player.hunger + EF.GATHER.berryHunger, 0, 100);
    EF.floater(g, g.player.x, g.player.y - 30, '+18 Hunger', '#ffb347');
    return true;
  }
  if (slot.id === 'mushroom') {
    EF.takeItem(g, 'mushroom', 1);
    g.player.hunger = EF.clamp(g.player.hunger + EF.GATHER.mushroomHunger, 0, 100);
    EF.floater(g, g.player.x, g.player.y - 30, '+12 Hunger', '#ffb347');
    return true;
  }
  if (slot.id === 'bandage') {
    if (g.player.health >= 100) return false;
    EF.takeItem(g, 'bandage', 1);
    g.player.health = EF.clamp(g.player.health + 25, 0, 100);
    EF.floater(g, g.player.x, g.player.y - 30, '+25 Health', '#7ee081');
    return true;
  }
  if (slot.id === 'torch') {
    if (g.player.torchLit) return false;
    EF.takeItem(g, 'torch', 1);
    g.player.torchLit = true;
    g.player.torchLeft = EF.FIRE.torchLife;
    EF.floater(g, g.player.x, g.player.y - 30, 'Torch lit', '#ffd166');
    return true;
  }
  return false;
};

// E near a campfire or shelter: feed the fire, relight it, or sleep.
EF.interactStructure = function (g) {
  const p = g.player;
  for (const s of g.structures) {
    if (EF.dist(p.x, p.y, s.x, s.y) > 70) continue;
    if (s.kind === 'campfire') {
      if (!s.lit) {
        if (EF.itemCount(g, 'wood') >= 1) {
          EF.takeItem(g, 'wood', 1);
          s.lit = true; s.fuel = 30;
          EF.floater(g, s.x, s.y - 30, 'Fire relit', '#ffd166');
        } else {
          EF.floater(g, s.x, s.y - 30, 'Need 1 wood', '#e4572e');
        }
        return true;
      }
      if (EF.itemCount(g, 'wood') >= 1 && s.fuel < 100) {
        EF.takeItem(g, 'wood', 1);
        s.fuel = Math.min(100, s.fuel + EF.FIRE.feedFuel);
        EF.floater(g, s.x, s.y - 30, 'Fed the fire', '#ffd166');
      } else {
        EF.floater(g, s.x, s.y - 30, s.fuel >= 100 ? 'Fire is full' : 'Need wood', '#cbbf9f');
      }
      return true;
    }
    if (s.kind === 'shelter') {
      if (g.phase === 'night' || g.phase === 'dusk') {
        // Sleep: skip to dawn, heal, pay hunger for the night.
        g.clock = EF.DAY_TOTAL - 8;
        g.player.health = EF.clamp(g.player.health + 30, 0, 100);
        g.player.hunger = EF.clamp(g.player.hunger - 20, 0, 100);
        g.player.warmth = 100;
        g.wolves = [];
        g.banner = 'YOU SLEPT — DAWN, DAY ' + g.day;
        g.bannerUntil = g.time + 3.0;
        return true;
      }
      EF.floater(g, s.x, s.y - 30, 'Sleep only at night', '#cbbf9f');
      return true;
    }
  }
  return false;
};

// --- vitals ---------------------------------------------------------------

// Is the player inside any light? A lit campfire warms; a lit torch
// only keeps wolves off and warms a little less far out.
EF.nearFire = function (g) {
  for (const s of g.structures) {
    if (s.kind === 'campfire' && s.lit && EF.dist(g.player.x, g.player.y, s.x, s.y) < EF.FIRE.lightRadius) return true;
  }
  return false;
};

EF.tickVitals = function (g, dt) {
  const p = g.player;
  const night = g.phase === 'night' || g.phase === 'dusk';
  const byFire = EF.nearFire(g);

  p.hunger = EF.clamp(p.hunger - EF.DRAIN.hungerPerSec * dt * (p.sprinting ? EF.DRAIN.hungerSprintMult : 1), 0, 100);
  if (night && !byFire) {
    p.warmth = EF.clamp(p.warmth - EF.DRAIN.warmthNightPerSec * dt, 0, 100);
  } else if (byFire) {
    p.warmth = EF.clamp(p.warmth + EF.DRAIN.warmthFireRegen * dt, 0, 100);
  } else {
    p.warmth = EF.clamp(p.warmth + EF.DRAIN.warmthDayRegen * dt, 0, 100);
  }
  if (p.torchLit) {
    p.torchLeft -= dt;
    if (p.torchLeft <= 0) { p.torchLit = false; p.torchLeft = 0; }
  }

  if (p.hunger > 50 && p.warmth > 50 && p.health < 100) {
    p.health = EF.clamp(p.health + EF.DRAIN.healthRegenPerSec * dt, 0, 100);
  }
  if (p.hunger <= 0) p.health -= EF.DRAIN.healthStarvePerSec * dt;
  if (p.warmth <= 0) p.health -= EF.DRAIN.healthFreezePerSec * dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  if (p.health <= 0) {
    p.health = 0;
    EF.endGame(g, 'dead');
  }
};

// --- the end ----------------------------------------------------------------

EF.endGame = function (g, how) {
  if (g.status !== 'playing') return;
  g.status = how === 'rescued' ? 'rescued' : 'dead';
  g.nightsSurvived = how === 'rescued' ? EF.WIN_NIGHTS : Math.max(0, g.day - 1);
  g.endStats = {
    nights: g.nightsSurvived,
    wolves: g.wolvesRepelled,
    built: g.built,
    gathered: g.gathered,
    score: EF.score(g),
  };
};

EF.score = function (g) {
  const nights = g.status === 'rescued' ? EF.WIN_NIGHTS : Math.max(0, g.day - 1);
  return nights * EF.SCORE.night + g.wolvesRepelled * EF.SCORE.wolfRepelled
    + g.built * EF.SCORE.structure + g.gathered * EF.SCORE.gathered;
};

// A floating "+1 Wood" label above the world.
EF.floater = function (g, x, y, text, color) {
  g.floaters.push({ x, y, text, color: color || '#f2ead8', life: 1.4 });
};
