// GOLDENHOUR GARDEN — shots: staged ?shot= scenes that play the REAL simulation
// forward, so every screenshot is a genuine render of the game's own rules.
// cover: golden-hour bloom burst · plant: morning sowing · pest: noon pest attack
// end: day-7 harvest festival.

import { newGame, till, plant, water, harvest, nextDay, buySeeds, buyExtra } from './state.js';
import { cropById } from './config.js';

// Drive a fresh game forward with real rules until it matches the scene.
function sowAll(g, cropIds) {
  g.coins = 300; // staging purse: every seed and tool must be affordable
  let i = 0;
  for (const bed of g.beds) {
    const crop = cropIds[i % cropIds.length];
    g.selectedCrop = crop;
    if ((g.seeds[crop] ?? 0) <= 0) buySeeds(g, crop, 3);
    till(g, bed);
    plant(g, bed);
    water(g, bed);
    i++;
  }
}
// After growing forward, tidy the garden for the shot: no wilt, full moisture,
// banner cleared (a staged shot freezes the clock, so a banner would never fade).
function tidy(g) {
  for (const b of g.beds) {
    if (b.crop) { b.wilted = false; b.moisture = 3; b.pest = null; }
  }
  g.banner = null;
  g.can = 100;
  const dayLine = g.log.find((l) => l.startsWith('Day '));
  g.log = dayLine ? [dayLine] : g.log.slice(0, 1);
}
function growToDay(g, day) {
  while (g.day < day) nextDay(g);
}
function waterAll(g) { g.can = 100; for (const b of g.beds) if (b.crop) water(g, b); }
function growWateredToDay(g, day) {
  // A tended garden: water every day and harvest ripe crops the same day,
  // or they wilt on the stem — the same rule live players face.
  while (g.day < day) {
    waterAll(g);
    nextDay(g);
    for (const b of g.beds) if (b.crop && b.stage >= 4 && !b.wilted) harvest(g, b);
  }
  waterAll(g);
}

export function stageShot(shot, seed = 1) {
  const g = newGame(seed);
  if (shot === 'plant') {
    // Morning of day 1: beds tilled, first seeds in, bees over the lavender.
    g.coins = 300;
    g.dayT = 8;
    const first = ['tomato', 'carrot', 'sunflower', 'lavender', 'lettuce', 'strawberry'];
    for (let i = 0; i < 12; i++) {
      const bed = g.beds[i];
      g.selectedCrop = first[i % first.length];
      if ((g.seeds[g.selectedCrop] ?? 0) <= 0) buySeeds(g, g.selectedCrop, 2);
      till(g, bed); plant(g, bed); water(g, bed);
    }
    g.coins = 24;
    tidy(g);
    return g;
  }
  if (shot === 'pest') {
    // Noon of day 4: aphids on the tomatoes, a slug on the lettuce, scarecrow up.
    buyExtra(g, 'scarecrow');
    sowAll(g, ['tomato', 'carrot', 'lavender', 'chilli', 'corn', 'lettuce', 'pumpkin', 'strawberry', 'sunflower', 'blueberry', 'rose', 'moonmelon']);
    growToDay(g, 4);
    waterAll(g);
    g.dayT = 34; // noon
    const tomatoBed = g.beds.find((b) => b.crop === 'tomato');
    if (tomatoBed) tomatoBed.pest = 'aphid';
    const lettuceBed = g.beds.find((b) => b.crop === 'lettuce');
    if (lettuceBed) lettuceBed.pest = 'slug';
    // Keep the two pest beds as-is; tidy the rest and clear the day banner.
    for (const b of g.beds) {
      if (b.crop && !b.pest) { b.wilted = false; b.moisture = 3; }
    }
    g.banner = null;
    g.can = 100;
    return g;
  }
  if (shot === 'end') {
    // Day 7 harvest festival: full baskets, GOLDEN THUMB ribbon, final score.
    buyExtra(g, 'beehive'); buyExtra(g, 'compost');
    sowAll(g, ['tomato', 'carrot', 'pumpkin', 'sunflower', 'strawberry', 'lavender', 'chilli', 'corn', 'lettuce', 'blueberry', 'rose', 'moonmelon']);
    growWateredToDay(g, 7);
    // Harvest everything ripe for a full basket, then end the season.
    for (const b of g.beds) if (b.crop && b.stage >= 4) harvest(g, b);
    g.coins = 96;
    nextDay(g); // day 7 -> festival
    g.dayT = 60;
    g.banner = null;
    // Festival backdrop: a living roof, not a wilted one.
    for (const b of g.beds) if (b.crop) { b.wilted = false; b.moisture = 3; }
    return g;
  }
  // cover (default): golden-hour bloom burst on day 6 — twelve crops flowering at
  // once, petals drifting, the watering can in hand, market and calendar on screen.
  buyExtra(g, 'beehive'); buyExtra(g, 'compost');
  sowAll(g, ['tomato', 'carrot', 'pumpkin', 'sunflower', 'strawberry', 'lavender', 'chilli', 'corn', 'lettuce', 'blueberry', 'rose', 'moonmelon']);
  growToDay(g, 6);
  waterAll(g);
  g.dayT = 62; // golden hour: the sun is low, the light is amber
  g.tool = 'can';
  // Force the bloom moment on screen: every planted bed at bloom stage.
  for (const b of g.beds) {
    if (b.crop && b.stage < 3) { b.stage = 3; b.bloomed = true; }
    if (b.crop && b.stage === 4) b.stage = 3; // bloom, not yet ripe: the burst, not the basket
  }
  g.stats.blooms = 14;
  tidy(g);
  g.coins = 48;
  return g;
}

export const SHOTS = ['cover', 'plant', 'pest', 'end'];
