// GOLDENHOUR GARDEN — Rooftop Plot 7: tuning, crop table, weather, palette, layout.
// One place (Rooftop Plot 7), one mood (golden-hour calm), one visual style
// (warm watercolour dusk: amber sun, teal shadows, hand-drawn canvas art).

export const W = 1280;
export const H = 720;
export const DAYS = 7;            // a season is seven days
export const DAY_SECONDS = 75;    // real seconds per day in live play
export const COLS = 6;
export const ROWS = 4;

// Plot grid: beds sit on the rooftop slab, centred, with the market stall at right.
export const GRID = { x: 96, y: 300, w: 62, h: 52, gapX: 18, gapY: 16 };
export const bedRect = (c, r) => ({
  x: GRID.x + c * (GRID.w + GRID.gapX),
  y: GRID.y + r * (GRID.h + GRID.gapY),
  w: GRID.w, h: GRID.h,
});

// Watercolour dusk palette.
export const PAL = {
  skyTop: '#f7b267', skyMid: '#f4845f', skyLow: '#7e57a6',
  sun: '#ffd97a', sunCore: '#fff3c4',
  buildingFar: '#5d4a7a', buildingNear: '#43355e', roof: '#6b4a3a',
  roofEdge: '#4a3226', soil: '#5a3d2b', soilWet: '#3e2a1d', soilDry: '#7a5a40',
  bedEdge: '#2e1f16', leaf: '#4e9b47', leafDark: '#35702f',
  wood: '#8a6a48', woodDark: '#6b4f36', stall: '#b8452f',
  hud: 'rgba(24,16,34,0.82)', hudLine: '#ffd97a', text: '#fff6e0', textDim: '#e8cfa8',
  coin: '#ffcf3d', water: '#5fc7e8', petal: '#ffb3c8',
};

// Twelve crops. grow = days to ripen when watered; water = moisture cost per day;
// sun = 0..2 (0 shade-tolerant, 2 sun-hungry); price = sell coins; seed = buy coins;
// trait = the special rule that makes this crop different from the other eleven.
export const CROPS = [
  { id: 'tomato',     name: 'Tomato',     grow: 3, water: 2, sun: 2, seed: 4,  price: 12, colour: '#e8483f', trait: 'Heavy feeder: ripens a day early if composted.' },
  { id: 'carrot',     name: 'Carrot',     grow: 2, water: 1, sun: 1, seed: 2,  price: 7,  colour: '#f08a1d', trait: 'Quick and thrifty: sips water, ready in two days.' },
  { id: 'pumpkin',    name: 'Pumpkin',    grow: 4, water: 2, sun: 2, seed: 6,  price: 20, colour: '#f08c1e', trait: 'The big one: needs two beds of room, pays like it.' },
  { id: 'sunflower',  name: 'Sunflower',  grow: 3, water: 1, sun: 2, seed: 5,  price: 14, colour: '#ffd23d', trait: 'Shades its neighbours: beds beside it dry slower.' },
  { id: 'strawberry', name: 'Strawberry', grow: 3, water: 2, sun: 1, seed: 5,  price: 15, colour: '#ff5b7a', trait: 'Sweet runner: a ripe bed sometimes seeds a free sprout.' },
  { id: 'lavender',   name: 'Lavender',   grow: 2, water: 1, sun: 2, seed: 4,  price: 11, colour: '#a78bfa', trait: 'Aphid repellent: aphids never land on lavender beds.' },
  { id: 'chilli',     name: 'Chilli',     grow: 3, water: 1, sun: 2, seed: 4,  price: 13, colour: '#d92626', trait: 'Hot temper: slugs will not touch a chilli bed.' },
  { id: 'corn',       name: 'Sweetcorn',  grow: 4, water: 2, sun: 2, seed: 5,  price: 18, colour: '#ffe14d', trait: 'Tall stalks: crows perch here instead of stealing.' },
  { id: 'lettuce',    name: 'Lettuce',    grow: 2, water: 2, sun: 0, seed: 3,  price: 8,  colour: '#8fd14f', trait: 'Shade lover: grows fine under the water tank.' },
  { id: 'blueberry',  name: 'Blueberry',  grow: 4, water: 2, sun: 1, seed: 7,  price: 22, colour: '#5b6ee1', trait: 'Slow and precious: the dearest berry on the roof.' },
  { id: 'rose',       name: 'Rose',       grow: 3, water: 1, sun: 1, seed: 6,  price: 16, colour: '#ff6b9d', trait: 'The show flower: every bloom doubles the bloom counter.' },
  { id: 'moonmelon',  name: 'Moonmelon',  grow: 3, water: 2, sun: 0, seed: 8,  price: 25, colour: '#b8f1cc', trait: 'Night bloomer: only opens after dusk, worth the most.' },
];
export const cropById = (id) => CROPS.find((c) => c.id === id);

// Growth stages every crop passes through.
export const STAGES = ['seed', 'sprout', 'bud', 'bloom', 'ripe'];
export const stageName = (s) => STAGES[s] ?? 'empty';

// Weather: one per day, drawn from a seeded table so staged shots match live play.
export const WEATHER = [
  { id: 'sun',      name: 'Sunny',    icon: '☀', dry: 1,  rain: 0, text: 'Clear gold sun — beds dry fast, water often.' },
  { id: 'cloud',    name: 'Cloudy',   icon: '☁', dry: 0,  rain: 0, text: 'Soft grey light — slow drying, easy day.' },
  { id: 'rain',     name: 'Rain',     icon: '☂', dry: -1, rain: 1, text: 'Rain on the roof — every bed drinks for free.' },
  { id: 'heatwave', name: 'Heatwave', icon: '♨', dry: 2,  rain: 0, text: 'Heatwave! Moisture burns off — water twice.' },
];
// Season forecast: fixed, fair, and shown on the calendar strip from day one.
export const FORECAST = ['sun', 'cloud', 'rain', 'sun', 'heatwave', 'cloud', 'sun'];
export const weatherById = (id) => WEATHER.find((w) => w.id === id);

// Pests: what they eat, when they arrive, how they are stopped.
export const PESTS = {
  aphid: { name: 'Aphids',   icon: '•', colour: '#7ac74f', eats: 'leaf',  text: 'Aphids suck a bed dry — click them off!' },
  slug:  { name: 'Slug',    icon: '◉', colour: '#c98f5f', eats: 'stem',  text: 'A slug is chewing a stem — click it off!' },
  crow:  { name: 'Crow',    icon: '🐦', colour: '#2b2b3a', eats: 'fruit', text: 'A crow is stealing ripe fruit — click it off!' },
};

// Tools the player carries. The watering can is always in hand.
export const TOOLS = [
  { id: 'trowel', name: 'Trowel',   key: '1', text: 'Till an empty bed' },
  { id: 'seed',   name: 'Seeds',    key: '2', text: 'Plant the chosen seed' },
  { id: 'can',    name: 'Watering can', key: '3', text: 'Water a bed' },
  { id: 'hand',   name: 'Hands',    key: '4', text: 'Harvest & shoo' },
];

// Market extras: tools that change the garden itself.
export const EXTRAS = [
  { id: 'scarecrow', name: 'Scarecrow', cost: 18, text: 'Crows keep away from the whole roof.' },
  { id: 'compost',   name: 'Compost bin', cost: 14, text: 'Tomatoes ripen a day early.' },
  { id: 'beehive',   name: 'Beehive', cost: 22, text: 'Bees visit blooms: +2 coins per harvest.' },
];

// Festival scoring.
export const SCORE = {
  coin: 1, harvest: 6, bloom: 4, pestStopped: 5, bedAlive: 3, wilted: -8, perfectDay: 10,
};
export const GOLDEN_THUMB_SCORE = 220;

// Seeded RNG (mulberry32) so shots and self-tests are deterministic.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
