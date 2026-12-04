// EMBERFALL — config.js
// One job: every tunable number, recipe, palette and helper the rest of
// the game reads. Nothing here draws or updates; it only names the rules
// so the other files can stay small and honest about what they do.

// The one shared namespace. Every later file hangs its pieces on EF.
const EF = {};

// Logical playfield. The game is a single fixed screen: one island,
// 1280 by 720, no scrolling camera, so the danger is always in view.
EF.W = 1280;
EF.H = 720;

// The island: an ellipse of grass ringed by beach, set in dark water.
EF.ISLAND = { cx: 640, cy: 372, rx: 566, ry: 296 };
EF.POND = { cx: 880, cy: 250, rx: 110, ry: 62 };
EF.CABIN = { x: 300, y: 210, w: 96, h: 70 };

// Day and night. One full day is 150 seconds of play: 90 of light, 60
// of dark. The game starts on the morning of day 1.
EF.DAY_LEN = 90;
EF.NIGHT_LEN = 60;
EF.DAY_TOTAL = EF.DAY_LEN + EF.NIGHT_LEN;
EF.WIN_NIGHTS = 5; // survive five nights; dawn of day 6 is the rescue.

// The castaway.
EF.PLAYER = {
  radius: 15,
  walk: 175,
  sprint: 265,
  reach: 78,
  axeDamage: 15,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
};

// How fast the body runs down. Hunger always drains; sprinting drains it
// faster. Warmth only drains at night, and only away from a fire. Health
// comes back slowly, and only while fed and warm.
EF.DRAIN = {
  hungerPerSec: 0.42,
  hungerSprintMult: 1.8,
  warmthNightPerSec: 1.35,
  warmthDayRegen: 2.0,
  warmthFireRegen: 9.0,
  healthRegenPerSec: 1.6,
  healthStarvePerSec: 2.0,
  healthFreezePerSec: 3.0,
};

// Gathering: hits to fell, and what each hit and each fall pays.
EF.GATHER = {
  treeHits: 3, treeHitWood: 1, treeFallWood: 2,
  rockHits: 3, rockHitStone: 1, rockFallStone: 2,
  bushBerries: 3, bushRegrowDays: 1,
  mushroomPick: 1, mushroomBadChance: 0.15, mushroomBadDamage: 8,
  berryHunger: 18, mushroomHunger: 12,
};

// What can be made, and what it costs. Torch and bandage go straight
// into the pack; campfire, shelter and spike trap are placed on the
// island with the mouse.
EF.RECIPES = [
  { id: 'campfire', name: 'Campfire', key: '1', cost: { wood: 5, stone: 3 }, place: true,
    blurb: 'Light + warmth. Burns wood; feed it or it dies.' },
  { id: 'shelter', name: 'Shelter', key: '2', cost: { wood: 8 }, place: true,
    blurb: 'Sleep through the night. Heals +30.' },
  { id: 'spike', name: 'Spike Trap', key: '3', cost: { wood: 3, stone: 2 }, place: true,
    blurb: 'Wounds wolves that step on it.' },
  { id: 'torch', name: 'Torch', key: '4', cost: { wood: 2, mushroom: 1 }, place: false,
    blurb: 'Portable light. Wolves keep their distance.' },
  { id: 'bandage', name: 'Bandage', key: '5', cost: { berry: 2, mushroom: 1 }, place: false,
    blurb: 'Heals +25 when used.' },
];

// The pack: eight slots, hotbar keys 1-8 for the first slots. Items stack.
EF.INVENTORY_SLOTS = 8;
EF.ITEMS = {
  wood:     { name: 'Wood',     color: '#b07a3f' },
  stone:    { name: 'Stone',    color: '#9aa3ad' },
  berry:    { name: 'Berries',  color: '#e14b6a' },
  mushroom: { name: 'Mushroom', color: '#c9a86a' },
  torch:    { name: 'Torch',    color: '#ffb347', use: 'equip' },
  bandage:  { name: 'Bandage',  color: '#f2ead8', use: 'heal' },
};

// Fire. A fresh campfire starts with 60 fuel; one fuel burns each 0.8
// seconds, so a full fire lasts about 48 seconds before it needs wood.
// Feeding costs one wood for 20 fuel. Light reaches 175 pixels.
EF.FIRE = { startFuel: 60, burnPerSec: 1.25, feedFuel: 20, lightRadius: 175, torchRadius: 115, torchLife: 120 };

// Wolves. One comes on night one, one more each night, at most four.
// They circle the firelight and lunge at whoever stands outside it.
EF.WOLF = {
  radius: 17,
  health: 30,
  stalkSpeed: 118,
  lungeSpeed: 330,
  lungeRange: 150,
  biteDamage: 12,
  biteCooldown: 1.1,
  circleDist: 195,
  fearDist: 135, // how close a torch-bearer may come before they back off
  spikeDamage: 12,
};

// Scoring: nights are worth the most, then holding the wolves off,
// then building, then every thing gathered.
EF.SCORE = { night: 100, wolfRepelled: 25, structure: 15, gathered: 2 };

// The look: amber firelight against teal night, painterly dusk.
EF.PALETTE = {
  waterDay: '#2e6f7e', waterDusk: '#274b63', waterNight: '#0d2733',
  sandDay: '#d9c08a', sandDusk: '#b99a6b', sandNight: '#4d4a3f',
  grassDay: '#6f9e4f', grassDusk: '#5d7f45', grassNight: '#22382a',
  pineDay: '#2f6b3a', pineDusk: '#274f31', pineNight: '#12291c',
  pineTrunk: '#6b4a2f',
  rockDay: '#8d949c', rockNight: '#3a4148',
  hudPanel: 'rgba(12, 20, 24, 0.72)',
  hudText: '#f2ead8',
  hudDim: '#cbbf9f',
  fireCore: '#ffd166',
  fireMid: '#ff8c42',
  fireEdge: '#e4572e',
  wolfEye: '#ffb347',
  danger: '#e4572e',
};

// Small helpers every file uses.
EF.clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
EF.lerp = (a, b, t) => a + (b - a) * t;
EF.dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
EF.angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

// Seeded random (mulberry32): one island per seed, the same every run.
EF.mulberry32 = function (seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Pick from a list with a seeded random.
EF.pick = (rng, list) => list[Math.floor(rng() * list.length)];
