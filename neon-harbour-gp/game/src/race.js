// race.js — the cars, the physics and the race itself.
// Six drivers, three laps, one hairpin. Arcade physics: a velocity vector,
// steering that bites harder at speed, drift when the rear steps out, and
// a heavy penalty for leaving the asphalt. Progress is measured along the
// track spline, so positions, laps and the finish line are all exact.

import { TRACK, TRACK_HALF_WIDTH, START_INDEX, nearestSample, pointAtDistance, curvatureAhead } from './track.js';

export const TOTAL_LAPS = 3;
export const CAR_COUNT = 6;

// Top speed in world units per second; displayed speed is units * KMH.
export const TOP_SPEED = 430;
export const KMH = 0.55;

export const DRIVERS = [
  { name: 'YOU',     num: 7,  color: '#22d3ee', dark: '#0e7490', isPlayer: true },
  { name: 'VESPER',  num: 2,  color: '#f472b6', dark: '#9d174d', isPlayer: false },
  { name: 'JOLT',    num: 5,  color: '#facc15', dark: '#a16207', isPlayer: false },
  { name: 'MARLOWE', num: 9,  color: '#fb923c', dark: '#9a3412', isPlayer: false },
  { name: 'PIKA',    num: 12, color: '#4ade80', dark: '#166534', isPlayer: false },
  { name: 'ORIN',    num: 21, color: '#a78bfa', dark: '#5b21b6', isPlayer: false },
];

// Seeded RNG so staged screenshots and the self-test are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class Car {
  constructor(driver, index) {
    this.driver = driver;
    this.x = 0; this.y = 0;
    this.heading = 0;
    this.vx = 0; this.vy = 0;
    this.speed = 0;          // signed speed along the heading
    this.trackIndex = 0;     // nearest spline sample
    this.lateral = 0;        // signed offset from the centreline
    this.totalProgress = 0;  // signed distance travelled along the spline
    this.lap = 1;
    this.finished = false;
    this.finishTime = 0;
    this.lapTimes = [];
    this.lapStart = 0;
    this.boosts = 3;         // boost charges; +1 per lap completed
    this.boostTimer = 0;     // seconds of boost left
    this.offTrack = false;
    this.drifting = false;
    this.wrongWay = false;
    this.wrongWayTimer = 0;
    this.aiOffset = 0;       // AI lateral target, changes per corner
    this.aiSkill = 0.92 + index * 0.015; // spread of AI pace
    this.skidAmount = 0;
  }

  kmh() { return Math.round(Math.abs(this.speed) * KMH); }

  placeOnGrid(slot, gridIndex) {
    // Two columns on the start/finish straight, player at the back of the
    // grid so the race is a fight forward (better screenshots, better game).
    // Rows are 46 units apart: a car is 38 long, so no overlap on the grid.
    const row = Math.floor(gridIndex / 2);
    const col = gridIndex % 2;
    const back = -52 - row * 46;
    const side = col === 0 ? -26 : 26;
    const p = pointAtDistance(START_INDEX, back);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    this.x = p.x + nx * side;
    this.y = p.y + ny * side;
    this.heading = p.angle;
    this.vx = 0; this.vy = 0; this.speed = 0;
    const near = nearestSample(this.x, this.y, 0);
    this.trackIndex = near.index;
    this.lateral = near.lateral;
    // Progress is measured from the start line, not from sample 0: the
    // grid sits `back` units behind the line, so progress starts negative
    // and the lap ticks exactly as the car crosses the gantry.
    this.totalProgress = back;
  }

  // Teleport a car to a staged spot (screenshots + self-test only).
  placeAt(distanceAlong, lateral, speed, lap) {
    const p = pointAtDistance(START_INDEX, distanceAlong);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    this.x = p.x + nx * lateral;
    this.y = p.y + ny * lateral;
    this.heading = p.angle;
    this.speed = speed;
    this.vx = Math.cos(p.angle) * speed;
    this.vy = Math.sin(p.angle) * speed;
    const near = nearestSample(this.x, this.y, 0);
    this.trackIndex = near.index;
    this.lateral = near.lateral;
    // Progress is measured from the start line: `distanceAlong` past it,
    // plus whole laps already completed.
    this.totalProgress = distanceAlong + (lap - 1) * TRACK.length;
    this.lap = lap;
  }
}

// One step of arcade car physics. `input` is { throttle 0..1, brake 0..1,
// steer -1..1, boost bool }. dt is fixed (1/60) for determinism.
export function stepCarPhysics(car, input, dt) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;
  let vF = car.vx * fx + car.vy * fy;   // forward speed
  let vL = car.vx * rx + car.vy * ry;   // lateral (slide) speed

  const offTrack = Math.abs(nearestSample(car.x, car.y, car.trackIndex).lateral) > TRACK_HALF_WIDTH - 14;
  car.offTrack = offTrack;
  const grip = offTrack ? 3.2 : 7.5;
  const engine = offTrack ? 250 : 430;
  const top = TOP_SPEED * (car.boostTimer > 0 ? 1.42 : 1);

  if (input.throttle > 0) vF += engine * input.throttle * dt;
  if (input.brake > 0) {
    if (vF > 8) vF -= 620 * input.brake * dt;
    else vF -= 190 * input.brake * dt; // reverse, capped below
    if (vF < -90) vF = -90;
  }
  // Drag + rolling resistance; stronger off the asphalt.
  vF -= vF * (offTrack ? 0.55 : 0.22) * dt;
  if (vF > top) vF = Math.max(top, vF - 500 * dt);

  // Steering bites with speed, but never spins the car at a standstill.
  const steerAuthority = Math.min(1, Math.abs(vF) / 120) * (vF >= 0 ? 1 : -1);
  const steerRate = 2.6 * (1 - Math.min(0.45, Math.abs(vF) / TOP_SPEED * 0.45));
  car.heading += input.steer * steerRate * steerAuthority * dt;

  // Lateral grip bleeds the slide away; hard steering at speed keeps some
  // slide alive, which is the drift the skid marks and sound follow.
  const slideKeep = Math.abs(input.steer) > 0.85 && Math.abs(vF) > 240 ? 0.55 : 1;
  vL *= Math.exp(-grip * slideKeep * dt);
  car.drifting = Math.abs(vL) > 55 && Math.abs(vF) > 180;
  car.skidAmount = Math.min(1, Math.abs(vL) / 160);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * vF + nrx * vL;
  car.vy = nfy * vF + nry * vL;
  car.speed = vF;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  if (car.boostTimer > 0) car.boostTimer -= dt;

  // Track edges: clamp the car onto the asphalt and scrub speed. The
  // nearest sample is local here: trackIndex/lateral/totalProgress are
  // owned by stepCarProgress (below), which compares the index BEFORE this
  // frame's physics step with the one after — if physics wrote the index
  // first, the delta would always read zero and laps would never count.
  const near = nearestSample(car.x, car.y, car.trackIndex);
  if (Math.abs(near.lateral) > TRACK_HALF_WIDTH - 12) {
    const s = near.sample;
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const over = Math.abs(near.lateral) - (TRACK_HALF_WIDTH - 12);
    const sign = Math.sign(near.lateral);
    car.x -= nx * sign * over;
    car.y -= ny * sign * over;
    // Kill the outward velocity component, keep the along-track part.
    const out = car.vx * nx * sign + car.vy * ny * sign;
    if (out > 0) {
      car.vx -= nx * sign * out * 0.9;
      car.vy -= ny * sign * out * 0.9;
    }
    // Scrub speed while scraping the wall (applied to the velocity vector
    // itself — scaling the scalar alone would be a no-op next frame).
    car.vx *= 0.97;
    car.vy *= 0.97;
    car.speed *= 0.97;
    // The wall guides the car back along the track, so a driver beached
    // against it can recover instead of crawling at 5 km/h. Only when the
    // car is pointing roughly the right way (not while reversing).
    let diff = s.angle - car.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (car.speed > 0 && Math.abs(diff) < Math.PI / 2) car.heading += diff * 0.12;
  }
}

// Advance lap/progress bookkeeping after the physics step. `now` is the
// race clock in seconds. Returns 'lap' | 'finish' | null.
export function stepCarProgress(car, now, onEvent) {
  const { count } = TRACK;
  const prev = car.trackIndex;
  const near = nearestSample(car.x, car.y, prev);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  let delta = near.index - prev;
  if (delta > count / 2) delta -= count;
  if (delta < -count / 2) delta += count;
  // A single frame can never legitimately jump far along the spline, so
  // progress advances by the clamped index delta times the mean sample
  // spacing — monotonic, and immune to teleports and wall clamps.
  delta = Math.max(-14, Math.min(14, delta));
  car.totalProgress += delta * (TRACK.length / TRACK.count);
  const signed = delta * (TRACK.length / TRACK.count);

  // Wrong-way: travelling backwards along the spline for a while.
  if (signed < -0.5) {
    car.wrongWayTimer += 1 / 60;
    car.wrongWay = car.wrongWayTimer > 0.8;
  } else {
    car.wrongWayTimer = 0;
    car.wrongWay = false;
  }

  const lapFloat = car.totalProgress / TRACK.length;
  const lapNow = Math.floor(lapFloat) + 1;
  if (!car.finished && lapNow > car.lap) {
    car.lapTimes.push(now - car.lapStart);
    car.lapStart = now;
    car.boosts = Math.min(3, car.boosts + 1);
    car.lap = lapNow;
    if (car.lap > TOTAL_LAPS) {
      car.finished = true;
      car.finishTime = now;
      car.lap = TOTAL_LAPS;
      if (onEvent) onEvent('finish', car);
      return 'finish';
    }
    if (onEvent) onEvent('lap', car);
    return 'lap';
  }
  return null;
}

// Simple AI: chase a point ahead on the racing line, brake for corners.
export function aiInput(car, rng, playerProgress, dt) {
  const look = 90 + Math.abs(car.speed) * 0.45;
  const stepsAhead = Math.max(6, Math.round(look / 16));
  const target = pointAtDistance(car.trackIndex, look);
  // Vary the lateral target slowly so rivals don't drive in a train.
  if (rng() < 0.004) car.aiOffset = (rng() - 0.5) * 56;
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * car.aiOffset;
  const ty = target.y + ny * car.aiOffset;
  const dx = tx - car.x;
  const dy = ty - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed: the sharper the road ahead, the slower the target.
  const curve = curvatureAhead(car.trackIndex, stepsAhead);
  let targetSpeed = 400 - curve * 2600;
  targetSpeed = Math.max(150, Math.min(410, targetSpeed));
  // Rubber-banding: keep the pack close so every lap has a fight.
  const gap = playerProgress - car.totalProgress;
  if (gap > 500) targetSpeed *= 1.06;
  if (gap < -500) targetSpeed *= 0.95;
  targetSpeed *= car.aiSkill;

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 25 ? 1 : 0;
  return { throttle, brake, steer, boost: false };
}

// Push overlapping cars apart (circle test, body length ~ 30 units).
export function resolveCarCollisions(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 30;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.4; a.vy += uy * rel * 0.4;
          b.vx -= ux * rel * 0.4; b.vy -= uy * rel * 0.4;
        }
      }
    }
  }
}

// Rank cars by total progress (finished cars first, by finish time).
export function positions(cars) {
  const order = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  const pos = new Map();
  order.forEach((car, i) => pos.set(car, i + 1));
  return pos;
}
