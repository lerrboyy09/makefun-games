// track.js — the Neon Harbour street circuit.
// One closed loop: a rain-slicked night street circuit around the container
// docks. The loop is a Catmull-Rom spline through 16 control points, sampled
// into a dense polyline the physics and the AI both drive on. All units are
// world units; the camera maps them to the screen. y grows downwards.

export const TRACK_HALF_WIDTH = 52; // half the asphalt width
export const SAMPLES_PER_SEGMENT = 26;

// Control points, in driving order (clockwise). Start/finish straight runs
// along the bottom (the dockside straight); the signature corner is the
// tight hairpin at the top-left, turns 11-13, where the last-corner overtake
// happens. x right, y down.
export const CONTROL_POINTS = [
  [500, 1380], [1100, 1380], [1750, 1380], [2220, 1310],
  [2440, 1040], [2420, 640], [2240, 380], [1900, 280],
  [1450, 300], [1080, 260], [820, 330], [560, 400],
  [430, 610], [440, 860], [560, 1090], [430, 1290],
];

// Catmull-Rom interpolation between p1 and p2, with p0 and p3 as neighbours.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1)
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function buildSamples() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      const t = s / SAMPLES_PER_SEGMENT;
      samples.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        y: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
        angle: 0, curvature: 0, cum: 0, index: samples.length,
      });
    }
  }
  // Heading, curvature and cumulative length along the loop.
  const count = samples.length;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    a.angle = Math.atan2(dy, dx);
    a.cum = total;
    total += seg;
    a.segLen = seg;
  }
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 1 + count) % count];
    const next = samples[(i + 1) % count];
    let d = next.angle - prev.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    // Curvature as angle change per unit of track length.
    samples[i].curvature = d / Math.max(1, prev.segLen + samples[i].segLen);
  }
  return { samples, length: total, count };
}

export const TRACK = buildSamples();

// The start/finish line sits mid-way along the dockside straight — far
// enough from the final corner that the whole grid stands on straight
// asphalt (a grid in the corner beaches a driver who just holds W).
export const START_INDEX = (() => {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < TRACK.count; i++) {
    const dx = TRACK.samples[i].x - 1100;
    const dy = TRACK.samples[i].y - 1380;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
})();

// Sample `steps` ahead of `index`, wrapping around the loop.
export function sampleAhead(index, steps) {
  const n = TRACK.count;
  return TRACK.samples[((index + steps) % n + n) % n];
}

// Average curvature over the next `steps` samples — how sharp the road
// ahead is. The AI brakes on this; the HUD's corner warning uses it too.
export function curvatureAhead(index, steps) {
  let sum = 0;
  for (let s = 1; s <= steps; s++) sum += Math.abs(sampleAhead(index, s).curvature);
  return sum / steps;
}

// Nearest sample to (x, y). Full scan: 384 samples is trivial per frame,
// and it stays correct when the track folds near itself (the hairpin) or
// when a car reverses. `hint` only breaks near-ties toward continuity.
export function nearestSample(x, y, hint = 0) {
  const { samples, count } = TRACK;
  let best = hint;
  let bestD = Infinity;
  for (let i = 0; i < count; i++) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  const s = samples[best];
  // Signed lateral offset: positive is to the left of the driving direction.
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  const lateral = (x - s.x) * nx + (y - s.y) * ny;
  return { index: best, dist: Math.sqrt(bestD), lateral, sample: s };
}

// Point on the centreline `distance` units past sample `index`.
// Negative distances walk backwards (grid slots sit behind the line).
export function pointAtDistance(index, distance) {
  const n = TRACK.count;
  let i = ((index % n) + n) % n;
  let remaining = distance;
  if (remaining >= 0) {
    while (remaining > 0) {
      const s = TRACK.samples[i];
      const step = s.segLen;
      if (remaining <= step) {
        const t = remaining / step;
        const next = TRACK.samples[(i + 1) % n];
        return { x: s.x + (next.x - s.x) * t, y: s.y + (next.y - s.y) * t, angle: s.angle };
      }
      remaining -= step;
      i = (i + 1) % n;
    }
  } else {
    while (remaining < 0) {
      const s = TRACK.samples[i];
      const prev = TRACK.samples[(i - 1 + n) % n];
      const step = prev.segLen;
      if (remaining >= -step) {
        const t = -remaining / step;
        return { x: s.x + (prev.x - s.x) * t, y: s.y + (prev.y - s.y) * t, angle: prev.angle };
      }
      remaining += step;
      i = (i - 1 + n) % n;
    }
  }
  const s = TRACK.samples[i];
  return { x: s.x, y: s.y, angle: s.angle };
}

// Is sample `index` inside the hairpin (the signature corner)? Used to
// stage the cover shot and to flash the "HAIRPIN" corner name on the HUD.
export function isHairpin(index) {
  // Control points 11-13 (samples 11*26 .. 14*26) form the hairpin.
  const i = ((index % TRACK.count) + TRACK.count) % TRACK.count;
  return i >= 11 * SAMPLES_PER_SEGMENT && i < 14 * SAMPLES_PER_SEGMENT;
}
