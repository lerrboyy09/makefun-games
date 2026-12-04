// GOLDENHOUR GARDEN — state: the season, the beds, the market, the score.
// Pure rules, no drawing: render.js draws what this file decides.

import {
  COLS, ROWS, DAYS, DAY_SECONDS, CROPS, cropById, FORECAST, weatherById,
  EXTRAS, SCORE, GOLDEN_THUMB_SCORE, rng,
} from './config.js';

export function newGame(seed = 7) {
  const beds = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      beds.push({ c, r, tilled: false, crop: null, stage: 0, progress: 0, moisture: 0, pest: null, wilted: false, bloomed: false });
    }
  }
  return {
    seed,
    day: 1,                       // 1..7
    dayT: 0,                      // seconds into the current day
    phase: 'play',                // play | festival | over
    coins: 24,                    // starting purse: enough for a first sowing
    seeds: { tomato: 2, carrot: 2, sunflower: 1, lettuce: 1 }, // starter packets
    selectedCrop: 'tomato',
    tool: 'trowel',
    beds,
    extras: { scarecrow: false, compost: false, beehive: false },
    stats: { harvested: 0, blooms: 0, pestsStopped: 0, wilted: 0, earned: 0, perfectDays: 0 },
    score: 0,
    weather: weatherById(FORECAST[0]),
    forecast: FORECAST.map((id) => weatherById(id)),
    log: ['Day 1 — Sunny. Till a bed, plant a seed, water it.'],
    banner: null,                 // { text, sub, t }
    bloomBursts: [],              // particle bursts, filled by render through events
    events: [],                   // one-frame event queue for juice + sound
    bees: [],
    over: false,
    won: false,
    can: 100,                     // watering-can fill, refills at the tap (click the tank)
    muted: false,
  };
}

export const bedAt = (g, c, r) => g.beds[r * COLS + c];
export const neighbours = (g, bed) => {
  const out = [];
  for (const [dc, dr] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const c = bed.c + dc, r = bed.r + dr;
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS) out.push(bedAt(g, c, r));
  }
  return out;
};
const shadedBySunflower = (g, bed) => neighbours(g, bed).some((b) => b.crop === 'sunflower' && b.stage >= 2);

export function log(g, text) {
  g.log.unshift(text);
  if (g.log.length > 4) g.log.pop();
}
export function banner(g, text, sub = '') {
  g.banner = { text, sub, t: 0 };
}
function emit(g, type, data) { g.events.push({ type, ...data }); }

// ---- tools ---------------------------------------------------------------
export function till(g, bed) {
  if (bed.tilled || bed.crop) return false;
  bed.tilled = true; bed.moisture = 1;
  emit(g, 'till', { c: bed.c, r: bed.r });
  return true;
}
export function plant(g, bed) {
  const crop = cropById(g.selectedCrop);
  if (!crop || !bed.tilled || bed.crop) return false;
  if ((g.seeds[crop.id] ?? 0) <= 0) { log(g, `No ${crop.name} seeds left — buy more at the market.`); return false; }
  g.seeds[crop.id]--;
  bed.crop = crop.id; bed.stage = 0; bed.progress = 0; bed.moisture = 2; bed.wilted = false; bed.bloomed = false;
  emit(g, 'plant', { c: bed.c, r: bed.r, crop: crop.id });
  log(g, `Planted ${crop.name}. Water it!`);
  return true;
}
export function water(g, bed) {
  if (!bed.tilled || !bed.crop || g.can <= 0) return false;
  if (bed.moisture >= 3) return false;
  bed.moisture = 3; g.can = Math.max(0, g.can - 8);
  emit(g, 'water', { c: bed.c, r: bed.r });
  return true;
}
export function harvest(g, bed) {
  if (!bed.crop || bed.stage < 4 || bed.wilted) return false;
  const crop = cropById(bed.crop);
  let pay = crop.price + (g.extras.beehive ? 2 : 0);
  g.coins += pay; g.stats.earned += pay; g.stats.harvested++;
  emit(g, 'harvest', { c: bed.c, r: bed.r, crop: crop.id, pay });
  log(g, `Harvested ${crop.name} for ${pay} coins.`);
  // Strawberry runners: a ripe bed sometimes seeds a free sprout nearby.
  if (crop.id === 'strawberry' && Math.random() < 0.35) {
    const free = neighbours(g, bed).find((b) => b.tilled && !b.crop);
    if (free) { free.crop = 'strawberry'; free.stage = 1; free.progress = 0.5; free.moisture = 2; log(g, 'A strawberry runner sprouted in a free bed!'); }
  }
  bed.crop = null; bed.stage = 0; bed.progress = 0; bed.moisture = 1;
  return true;
}
export function shooPest(g, bed) {
  if (!bed.pest) return false;
  const kind = bed.pest;
  bed.pest = null; g.stats.pestsStopped++;
  emit(g, 'shoo', { c: bed.c, r: bed.r, kind });
  log(g, `Shooed the ${kind === 'crow' ? 'crow' : kind === 'slug' ? 'slug' : 'aphids'} away!`);
  return true;
}
// Click a bed with the current tool.
export function useToolOn(g, bed) {
  if (!bed) return false;
  if (bed.pest && g.tool !== 'can') return shooPest(g, bed);
  if (g.tool === 'trowel') return till(g, bed);
  if (g.tool === 'seed') return plant(g, bed);
  if (g.tool === 'can') return water(g, bed);
  if (g.tool === 'hand') return harvest(g, bed) || shooPest(g, bed);
  return false;
}

// ---- market --------------------------------------------------------------
export function buySeeds(g, cropId, n = 1) {
  const crop = cropById(cropId);
  if (!crop) return false;
  const cost = crop.seed * n;
  if (g.coins < cost) { log(g, `Not enough coins for ${crop.name} seeds (${cost}).`); return false; }
  g.coins -= cost; g.seeds[cropId] = (g.seeds[cropId] ?? 0) + n;
  emit(g, 'buy', { crop: cropId });
  log(g, `Bought ${n}× ${crop.name} seeds for ${cost} coins.`);
  return true;
}
export function buyExtra(g, extraId) {
  const ex = EXTRAS.find((e) => e.id === extraId);
  if (!ex || g.extras[extraId] || g.coins < ex.cost) return false;
  g.coins -= ex.cost; g.extras[extraId] = true;
  emit(g, 'buyExtra', { extra: extraId });
  log(g, `${ex.name} installed on the roof.`);
  return true;
}

// ---- pests ---------------------------------------------------------------
function spawnPests(g) {
  const rand = rng(g.seed * 100 + g.day * 17);
  const planted = g.beds.filter((b) => b.crop && !b.wilted);
  if (planted.length === 0) return;
  // From day 2 on, 1–2 pests a day, on a visible schedule.
  const count = g.day >= 5 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const bed = planted[Math.floor(rand() * planted.length)];
    if (bed.pest) continue;
    const roll = rand();
    let kind = roll < 0.45 ? 'aphid' : roll < 0.75 ? 'slug' : 'crow';
    if (kind === 'aphid' && bed.crop === 'lavender') continue;      // lavender repels aphids
    if (kind === 'slug' && bed.crop === 'chilli') continue;         // chilli repels slugs
    if (kind === 'crow' && g.extras.scarecrow) continue;            // scarecrow keeps crows off
    if (kind === 'crow' && neighbours(g, bed).some((b) => b.crop === 'corn' && b.stage >= 2)) {
      bed.pest = 'crow';                                            // crow perches on tall corn instead
      log(g, 'A crow landed on the sweetcorn — it is only watching.');
      continue;
    }
    bed.pest = kind;
    log(g, `Pest alert: ${kind === 'crow' ? 'a crow' : kind === 'slug' ? 'a slug' : 'aphids'} on the ${cropById(bed.crop).name}!`);
    emit(g, 'pest', { c: bed.c, r: bed.r, kind });
  }
}

// ---- day cycle -----------------------------------------------------------
function growDay(g) {
  const w = g.weather;
  let dayPerfect = true;
  for (const bed of g.beds) {
    if (!bed.crop) continue;
    const crop = cropById(bed.crop);
    // Moisture: rain refills, sun and heat dry the bed out.
    if (w.rain) bed.moisture = 3;
    else bed.moisture = Math.max(0, bed.moisture - crop.water * 0.35 - w.dry * 0.25 + (shadedBySunflower(g, bed) ? 0.3 : 0));
    // A pest left overnight eats the crop down a stage.
    if (bed.pest) {
      bed.progress = Math.max(0, bed.progress - 0.5);
      if (bed.stage > 0) bed.stage--;
      dayPerfect = false;
      log(g, `The ${bed.pest} ate into the ${crop.name} overnight.`);
      continue;
    }
    if (bed.moisture <= 0) {
      // Thirsty beds stall; a second dry day wilts them.
      bed.progress = Math.max(0, bed.progress - 0.25);
      if (bed.stage >= 2 && !bed.wilted && g.day > 2) { bed.wilted = true; g.stats.wilted++; dayPerfect = false; log(g, `A ${crop.name} wilted from thirst.`); }
      continue;
    }
    if (crop.sun === 2 && w.id === 'cloud') bed.progress += 0.4;    // sun-hungry crops sulk under cloud
    else if (crop.sun === 0 && w.id === 'sun') bed.progress += 0.6;  // shade lovers slow in hard sun
    else bed.progress += 1;
    const need = crop.grow - (g.extras.compost && crop.id === 'tomato' ? 1 : 0);
    const stageAt = Math.min(4, Math.floor((bed.progress / need) * 4));
    if (stageAt > bed.stage) {
      bed.stage = stageAt;
      if (stageAt === 3 && !bed.bloomed) {
        bed.bloomed = true; g.stats.blooms += crop.id === 'rose' ? 2 : 1;
        emit(g, 'bloom', { c: bed.c, r: bed.r, crop: crop.id });
        log(g, `${crop.name} is blooming!`);
      }
      if (stageAt === 4) log(g, `${crop.name} is ripe — harvest it before it wilts!`);
    }
    // A ripe crop left unharvested for a day wilts.
    if (bed.stage === 4 && bed.progress > need + 1.2 && !bed.wilted) {
      bed.wilted = true; g.stats.wilted++; dayPerfect = false;
      log(g, `A ripe ${crop.name} wilted — it waited too long.`);
    }
  }
  if (dayPerfect && g.beds.some((b) => b.crop)) { g.stats.perfectDays++; }
}

// Advance the clock by dt seconds (live play). Returns true when a day turned.
export function tick(g, dt) {
  if (g.phase !== 'play') return false;
  g.dayT += dt;
  if (g.banner) { g.banner.t += dt; if (g.banner.t > 3.2) g.banner = null; }
  if (g.dayT < DAY_SECONDS) return false;
  g.dayT = 0;
  return nextDay(g);
}
export function nextDay(g) {
  growDay(g);
  if (g.day >= DAYS) { endSeason(g); return true; }
  g.day++;
  g.weather = weatherById(FORECAST[g.day - 1]);
  g.can = 100; // the tap refills the can overnight
  spawnPests(g);
  banner(g, `DAY ${g.day} — ${g.weather.name.toUpperCase()}`, g.weather.text);
  log(g, `Day ${g.day}: ${g.weather.name}. ${g.weather.text}`);
  return true;
}

export function computeScore(g) {
  const s = g.stats;
  const alive = g.beds.filter((b) => b.crop && !b.wilted).length;
  return Math.max(0,
    g.coins * SCORE.coin + s.harvested * SCORE.harvest + s.blooms * SCORE.bloom
    + s.pestsStopped * SCORE.pestStopped + alive * SCORE.bedAlive
    + s.perfectDays * SCORE.perfectDay - s.wilted * SCORE.wilted);
}
function endSeason(g) {
  g.phase = 'festival';
  g.score = computeScore(g);
  g.won = g.score >= GOLDEN_THUMB_SCORE;
  g.over = true;
  banner(g, g.won ? 'GOLDEN THUMB!' : 'HARVEST FESTIVAL', g.won ? 'A perfect season on Rooftop Plot 7.' : 'The season ends — the basket is full.');
  log(g, `Festival! Final score ${g.score}.`);
}
export function restart(g) {
  const fresh = newGame(g.seed);
  Object.keys(fresh).forEach((k) => { g[k] = fresh[k]; });
}
