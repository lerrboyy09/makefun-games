// main.js — Neon Harbour GP: bootstrap, input, race states, main loop.
// States: title → countdown → racing → results. The loop runs on a fixed
// 1/60 s timestep so staged screenshots and the self-test are reproducible.
// URL hooks (no UI cost, used by the screenshot/self-test harness):
//   ?shot=cover|start|race|finish&seed=1  — stage one frozen frame
//   ?selftest=1                            — run checks, set window.__selftest

import { TRACK, START_INDEX, pointAtDistance, nearestSample } from './track.js';
import { RaceAudio } from './audio.js';
import {
  TOTAL_LAPS, DRIVERS, Car, makeRng, stepCarPhysics, stepCarProgress,
  aiInput, resolveCarCollisions, positions,
} from './race.js';
import { Renderer, fmtTime } from './render.js';

const DT = 1 / 60;
const VIEW_W = 1280;
const VIEW_H = 720;

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const renderer = new Renderer(canvas);
const audio = new RaceAudio();

const rng = makeRng(20261203);

// ---- race state ----
const state = {
  phase: 'title',        // title | countdown | racing | results
  cars: [],
  player: null,
  positions: new Map(),
  clock: 0,              // race clock, seconds (starts at GO)
  countdown: 0,          // seconds into the countdown
  countdownValue: '3',
  flash: null,           // {text, sub, color, until} centre message
  paused: false,
  muted: false,
  raceOver: false,
  resultsAt: 0,
};

function resetRace() {
  state.cars = DRIVERS.map((d, i) => new Car(d, i));
  // Player starts last on the grid (slot 5) — the race is a fight forward.
  const order = [5, 0, 1, 2, 3, 4]; // grid slots: rivals ahead, player last
  state.cars.forEach((car, i) => car.placeOnGrid(i, order[i]));
  state.player = state.cars[0];
  state.positions = positions(state.cars);
  state.clock = 0;
  state.countdown = 0;
  state.countdownValue = '3';
  state.flash = null;
  state.raceOver = false;
  renderer.skids = [];
  renderer.spray = [];
  renderer.sparks = [];
}

function showFlash(text, sub, color, seconds) {
  state.flash = { text, sub, color, until: state.clock + seconds };
}

// ---- input ----
const keys = new Set();
let mouse = { x: 0, y: 0, clicked: false };

function playerInput() {
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    boost: false, // handled on keydown (edge-triggered)
  };
}

function tryBoost() {
  const p = state.player;
  if (state.phase !== 'racing' || !p || p.finished) return;
  if (p.boosts > 0 && p.boostTimer <= 0) {
    p.boosts -= 1;
    p.boostTimer = 1.6;
    audio.boost();
  }
}

function startRace() {
  audio.ensure();
  resetRace();
  state.phase = 'countdown';
  state.countdown = 0;
  audio.countdownBeep(false);
}

function backToTitle() {
  resetRace();
  state.phase = 'title';
  audio.engineOff();
}

window.addEventListener('keydown', (e) => {
  audio.ensure();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') tryBoost();
  if (e.code === 'Enter') {
    if (state.phase === 'title') startRace();
    else if (state.phase === 'results') startRace();
  }
  if (e.code === 'KeyR' && (state.phase === 'results' || state.phase === 'racing')) startRace();
  if (e.code === 'KeyM') {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
  }
  if (e.code === 'KeyP' && state.phase === 'racing') {
    state.paused = !state.paused;
    if (state.paused) audio.engineOff();
  }
  if (e.code === 'Escape' && state.phase !== 'title') backToTitle();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('click', (e) => {
  audio.ensure();
  const rect = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - rect.left) * (VIEW_W / rect.width);
  mouse.y = (e.clientY - rect.top) * (VIEW_H / rect.height);
  mouse.clicked = true;
  handleClick(mouse.x, mouse.y);
});

function handleClick(x, y) {
  if (state.phase === 'title') {
    if (x >= VIEW_W / 2 - 150 && x <= VIEW_W / 2 + 150 && y >= 350 && y <= 414) startRace();
  } else if (state.phase === 'results') {
    if (x >= VIEW_W / 2 - 150 && x <= VIEW_W / 2 + 150 && y >= 560 && y <= 616) startRace();
  } else if (state.phase === 'racing') {
    // Bottom-right boost panel doubles as a clickable BOOST button.
    if (x >= VIEW_W - 226 && x <= VIEW_W - 16 && y >= VIEW_H - 92 && y <= VIEW_H - 14) tryBoost();
  }
}

// ---- race events ----
function onRaceEvent(kind, car) {
  if (kind === 'lap') {
    if (car === state.player) {
      audio.lapChime();
      if (car.lap === TOTAL_LAPS) showFlash('FINAL LAP', 'The hairpin decides it — go!', '#facc15', 3);
      else showFlash(`LAP ${car.lap}/${TOTAL_LAPS}`, `Lap time ${fmtTime(car.lapTimes[car.lapTimes.length - 1])}`, '#22d3ee', 2.2);
    }
  } else if (kind === 'finish') {
    if (car === state.player) {
      audio.fanfare();
      const pos = state.positions.get(car) ?? 6;
      showFlash(pos === 1 ? 'YOU WIN!' : `FINISH — P${pos}`, `Total ${fmtTime(car.finishTime)}`, pos === 1 ? '#facc15' : '#f8fafc', 4);
      state.raceOver = true;
      state.resultsAt = state.clock + 3.5;
    }
  }
}

// ---- one fixed step ----
function step() {
  if (state.paused) return;
  if (state.phase === 'countdown') {
    state.countdown += DT;
    const marks = [0, 1, 2, 3];
    const idx = Math.min(3, Math.floor(state.countdown));
    state.countdownValue = idx < 3 ? String(3 - idx) : 'GO!';
    if (idx < 3 && Math.floor((state.countdown - DT) * 1) !== idx) audio.countdownBeep(false);
    if (state.countdown >= 3) {
      state.phase = 'racing';
      state.countdownValue = 'GO!';
      audio.countdownBeep(true);
      showFlash('GO!', '3 laps — win the last corner', '#4ade80', 1.6);
      for (const car of state.cars) car.lapStart = 0;
    }
    return;
  }
  if (state.phase !== 'racing') return;

  state.clock += DT;
  if (state.flash && state.clock > state.flash.until) state.flash = null;

  const input = playerInput();
  state.lastInput = input;
  const p = state.player;
  stepCarPhysics(p, input, DT);
  for (const car of state.cars) {
    if (car === p) continue;
    stepCarPhysics(car, aiInput(car, rng, p.totalProgress, DT), DT);
  }
  resolveCarCollisions(state.cars);
  for (const car of state.cars) stepCarProgress(car, state.clock, onRaceEvent);
  state.positions = positions(state.cars);

  // Effects + audio follow the player.
  if (p.drifting) renderer.addSkid(p);
  if (Math.abs(p.speed) > 260) renderer.addSpray(p);
  if (p.offTrack && Math.abs(p.speed) > 120) {
    renderer.addSparks(p);
    if (Math.random() < 0.1) audio.bump();
  }
  audio.engine(Math.min(1, Math.abs(p.speed) / 430), input.throttle, p.offTrack);
  if (p.skidAmount > 0.25) audio.skid(p.skidAmount);

  if (state.raceOver && state.clock >= state.resultsAt) {
    state.phase = 'results';
    audio.engineOff();
  }
}

// ---- render ----
function draw() {
  if (state.phase === 'title') renderer.drawTitle(state);
  else if (state.phase === 'results') renderer.drawResults(state);
  else {
    renderer.drawWorld(state, DT);
    renderer.drawHUD(state);
  }
}

// ---- main loop ----
// Debug handle for play-testing (read-only snapshot, updated each frame).
function publishDebug() {
  window.__race = {
    phase: state.phase,
    lap: state.player ? state.player.lap : 0,
    kmh: state.player ? state.player.kmh() : 0,
    pos: state.player ? (state.positions.get(state.player) ?? 0) : 0,
    clock: Math.round(state.clock * 10) / 10,
    finished: state.player ? state.player.finished : false,
    throttle: state.lastInput ? state.lastInput.throttle : -1,
    steer: state.lastInput ? state.lastInput.steer : 0,
    px: state.player ? Math.round(state.player.x) : 0,
    py: state.player ? Math.round(state.player.y) : 0,
    pLat: state.player ? Math.round(state.player.lateral) : 0,
    pIdx: state.player ? state.player.trackIndex : 0,
    aiLap: state.cars.length ? Math.max(...state.cars.slice(1).map((c) => c.lap)) : 0,
    aiProg: state.cars.length ? Math.round(Math.max(...state.cars.slice(1).map((c) => c.totalProgress))) : 0,
    pProg: state.player ? Math.round(state.player.totalProgress) : 0,
    ai: state.cars.slice(1).map((c) => ({ x: Math.round(c.x), y: Math.round(c.y), v: Math.round(c.speed), idx: c.trackIndex })),
  };
}

let last = performance.now();
let acc = 0;
let frozen = false; // staged screenshots: render one frozen frame, no physics
function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!frozen) {
    acc += elapsed;
    while (acc >= DT) { step(); acc -= DT; }
    renderer.ageParticles(DT);
  }
  draw();
  publishDebug();
  requestAnimationFrame(frame);
}

// ---- staged shots (deterministic frozen frames for screenshots) ----
function stageShot(name) {
  resetRace();
  const p = state.player;
  if (name === 'start') {
    state.phase = 'countdown';
    state.countdownValue = '3';
  } else if (name === 'cover' || name === 'race') {
    // Final lap (cover) or lap 2 (race): player mid-hairpin / mid-straight
    // with rivals bumper-to-bumper and the speedo reading high.
    const lap = name === 'cover' ? 3 : 2;
    state.phase = 'racing';
    state.clock = name === 'cover' ? 62.4 : 38.7;
    // Hairpin sits at ~62% of the lap; the straight at ~8%.
    const dist = name === 'cover' ? TRACK.length * 0.62 : TRACK.length * 0.08;
    // Cover: 146 km/h mid-hairpin, drifting; race: flat out, 221 km/h.
    p.placeAt(dist, -14, name === 'cover' ? 265 : 402, lap);
    p.lapTimes = name === 'cover' ? [21.4, 20.9] : [21.4];
    p.boosts = 2;
    p.drifting = true;
    const rivals = state.cars.slice(1);
    // Staggered pack around the player: one alongside, two just ahead,
    // two just behind — a fight, not a blob.
    const spots = name === 'cover'
      ? [[40, 20, 272], [4, -24, 258], [76, -16, 250], [-36, 22, 244], [112, 6, 238]]
      : [[34, 18, 402], [-22, -16, 396], [70, 20, 388], [-64, 8, 380], [104, -14, 372]];
    rivals.forEach((car, i) => {
      const [ahead, lat, speed] = spots[i];
      car.placeAt(dist + ahead, lat, speed, lap);
      car.drifting = i === 0;
    });
    // A few skid marks through the corner sell the overtake.
    for (let k = 0; k < 14; k++) {
      const ghost = { x: 0, y: 0, heading: 0 };
      const pp = placeAlong(dist - 40 + k * 6, -14 + k * 0.4);
      ghost.x = pp.x; ghost.y = pp.y; ghost.heading = pp.angle;
      renderer.skids.push({ x: ghost.x, y: ghost.y, angle: ghost.heading, life: 0.9 });
    }
    state.positions = positions(state.cars);
    showFlash(name === 'cover' ? 'FINAL LAP' : 'LAP 2/3', name === 'cover' ? 'The hairpin decides it — go!' : 'Flat out down the dockside straight', '#facc15', 999);
  } else if (name === 'finish') {
    state.phase = 'results';
    state.clock = 64.8;
    p.placeAt(TRACK.length * 0.99, 0, 0, 3);
    p.finished = true;
    p.finishTime = 64.821;
    p.lapTimes = [21.402, 20.911, 22.508];
    p.boosts = 1;
    const rivals = state.cars.slice(1);
    const times = [65.104, 66.207, 67.890, 69.312, 71.045];
    rivals.forEach((car, i) => {
      car.placeAt(TRACK.length * (0.97 - i * 0.02), 20 - i * 8, 0, 3);
      car.finished = i < 2;
      car.finishTime = times[i];
      car.lapTimes = [21.9 + i, 21.4 + i, 22.1 + i];
    });
    state.positions = positions(state.cars);
  }
}

function placeAlong(distance, lateral) {
  const p = pointAtDistance(0, distance);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  return { x: p.x + nx * lateral, y: p.y + ny * lateral, angle: p.angle };
}

// ---- self-test (?selftest=1): pure-logic checks, no rendering needed ----
function runSelfTest() {
  const checks = [];
  const ok = (name, cond) => checks.push({ name, pass: !!cond });
  try {
    ok('track is a closed loop', TRACK.count > 300 && TRACK.length > 4000);
    ok('track length sane', TRACK.length > 5000 && TRACK.length < 9000);
    ok('nearest sample finds the track', (() => {
      const s = TRACK.samples[100];
      const n = nearestSample(s.x, s.y, 0);
      return n.index === 100 && n.dist < 1;
    })());
    // Lap logic: drive a car across the line and confirm the lap ticks.
    const testCar = new Car(DRIVERS[0], 0);
    testCar.placeAt(TRACK.length - 30, 0, 300, 1); // just before the line, lap 1
    const pastLine = TRACK.samples[(START_INDEX + 3) % TRACK.count];
    testCar.x = pastLine.x;
    testCar.y = pastLine.y;
    let event = null;
    stepCarProgress(testCar, 10, (kind) => { event = kind; });
    ok('lap increments at the line', testCar.lap === 2 && event === 'lap');
    // Finish path: a car on lap 3 crossing the line is done, with a time.
    const finCar = new Car(DRIVERS[0], 0);
    finCar.placeAt(TRACK.length - 30, 0, 300, 3);
    const past2 = TRACK.samples[(START_INDEX + 3) % TRACK.count];
    finCar.x = past2.x;
    finCar.y = past2.y;
    let finEvent = null;
    stepCarProgress(finCar, 63.5, (kind) => { finEvent = kind; });
    ok('finish triggers on lap 3', finCar.finished === true && finEvent === 'finish' && finCar.finishTime === 63.5);
    // Physics step: no NaN, car moves forward under throttle.
    const c2 = new Car(DRIVERS[1], 1);
    c2.placeAt(100, 0, 0, 1);
    const x0 = c2.x;
    stepCarPhysics(c2, { throttle: 1, brake: 0, steer: 0, boost: false }, DT);
    ok('physics moves the car', c2.x !== x0 && isFinite(c2.x) && isFinite(c2.y));
    // AI produces a sane input.
    const ai = aiInput(c2, makeRng(5), 0, DT);
    ok('ai input in range', ai.throttle >= 0 && ai.throttle <= 1 && Math.abs(ai.steer) <= 1);
    // Positions rank by progress.
    const cars = [new Car(DRIVERS[0], 0), new Car(DRIVERS[1], 1)];
    cars[0].totalProgress = 500;
    cars[1].totalProgress = 900;
    ok('positions rank by progress', positions(cars).get(cars[1]) === 1);
    // Audio constructs without throwing (headless Chrome may lack audio).
    ok('audio constructs', (() => { try { new RaceAudio(); return true; } catch { return false; } })());
    // Renderer built its static layer.
    ok('static layer painted', !!renderer.staticLayer);
  } catch (err) {
    checks.push({ name: `threw: ${err.message}`, pass: false });
  }
  const pass = checks.every((c) => c.pass);
  window.__selftest = { pass, checks };
  const el = document.getElementById('selftest');
  if (el) el.textContent = pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
}

// ---- boot ----
const params = new URLSearchParams(location.search);
resetRace();
if (params.get('selftest') === '1') {
  runSelfTest();
} else if (params.get('shot')) {
  stageShot(params.get('shot'));
  frozen = true; // staged frame: no physics decay, speed/positions stay as set
}
requestAnimationFrame(frame);
