// Rubik's Cube solver — Herbert Kociemba's two-phase algorithm, implemented
// from scratch in this file (own code; the algorithm itself is Kociemba's
// published method, the coordinates are the standard ones every two-phase
// implementation uses). Deterministic: every search is bounded by a node
// count, never by the wall clock, so two runs write the same bytes.
//
// Cube model: corners URF UFL ULB UBR DFR DLF DBL DRB (0..7), edges
// UR UF UL UB DR DF DL DB FR FL BL BR (0..11). Facelet strings are
// Kociemba's order, faces U R F D L B, nine facelets each, row by row.
// A move is face*3 + power (0 = quarter turn clockwise, 1 = half, 2 =
// counter-clockwise quarter); 18 moves in all, half-turn metric.
//
// Phase 1 reaches the subgroup <U, D, R2, F2, L2, B2>: all corners and
// edges oriented, the four middle-slice edges inside the middle slice.
// Phase 2 solves inside that subgroup. Pruning uses combined tables
// (slice+twist, slice+flip for phase 1; slice+corner-perm+parity and
// slice+edge-perm+parity for phase 2), built once by breadth-first
// search. The driver first finds any solution of at most 22 moves, then
// keeps searching for strictly shorter ones inside a node budget.

export const FACES = 'URFDLB';
export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

export function parseMoves(text) {
  const out = [];
  for (const tok of String(text).split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// ---------------------------------------------------------------- cube model
//
// A face turn as cubie permutation + orientation change. Convention:
// newCp[to] = oldCp[cp[to]], newCo[to] = (oldCo[cp[to]] + co[to]) % 3
// (and the same for edges mod 2). Written from the cube's geometry:
// a U turn cycles URF->UFL->ULB->UBR and UR->UF->UL->UB, and so on.

const URF = 0, UFL = 1, ULB = 2, UBR = 3, DFR = 4, DLF = 5, DBL = 6, DRB = 7;
const UR = 0, UF = 1, UL = 2, UB = 3, DR = 4, DF = 5, DL = 6, DB = 7;
const FR = 8, FL = 9, BL = 10, BR = 11;

const BASIC = [
  // U
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

export function solvedCube() {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

export function cloneCube(c) {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

// Apply one face turn (face 0..5) to a cube, in place.
export function turnFace(c, face) {
  const t = BASIC[face];
  const cp = new Array(8); const co = new Array(8);
  for (let i = 0; i < 8; i++) { cp[i] = c.cp[t.cp[i]]; co[i] = (c.co[t.cp[i]] + t.co[i]) % 3; }
  const ep = new Array(12); const eo = new Array(12);
  for (let i = 0; i < 12; i++) { ep[i] = c.ep[t.ep[i]]; eo[i] = (c.eo[t.ep[i]] + t.eo[i]) % 2; }
  c.cp = cp; c.co = co; c.ep = ep; c.eo = eo;
  return c;
}

// Apply one move number (0..17) to a cube, in place.
export function turnMove(c, m) {
  const face = (m / 3) | 0;
  const times = (m % 3) + 1; // power 0 -> 1 quarter, 1 -> 2, 2 -> 3
  for (let k = 0; k < times; k++) turnFace(c, face);
  return c;
}

export function applyMoves(c, moves) {
  for (const m of moves) turnMove(c, m);
  return c;
}

export function isSolved(c) {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

// ---------------------------------------------------------------- facelets
//
// The net, facelet numbers 1..9 a face:
//              U1 U2 U3
//              U4 U5 U6
//              U7 U8 U9
//    L1 L2 L3  F1 F2 F3  R1 R2 R3  B1 B2 B3
//    L4 L5 L6  F4 F5 F6  R4 R5 R6  B4 B5 B6
//    L7 L8 L9  F7 F8 F9  R7 R8 R9  B7 B8 B9
//              D1 D2 D3
//              D4 D5 D6
//              D7 D8 D9

const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export function toFacelets(c) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  }
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  }
  return out.join('');
}

export function fromFacelets(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = solvedCube();
  const seenC = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  if (toFacelets(c) !== s) return null;
  return c;
}

// ---------------------------------------------------------------- combinatorics

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const CNK = (() => {
  const t = [];
  for (let n = 0; n <= 12; n++) {
    t[n] = [];
    for (let k = 0; k <= 12; k++) {
      if (k < 0 || k > n) t[n][k] = 0;
      else if (k === 0 || k === n) t[n][k] = 1;
      else t[n][k] = t[n - 1][k - 1] + t[n - 1][k];
    }
  }
  return t;
})();

// Rank of the sorted combination `slots` (k of n), colex order:
// rank = sum over the j-th smallest slot s of C(s, j+1).
function combRank(slots) {
  let r = 0;
  for (let j = 0; j < slots.length; j++) r += CNK[slots[j]][j + 1];
  return r;
}

// The k-subset of {0..n-1} of colex rank r, as sorted slots.
function combUnrank(n, k, r) {
  const slots = [];
  let x = k;
  for (let s = n - 1; s >= 0 && x > 0; s--) {
    if (r >= CNK[s][x]) { r -= CNK[s][x]; slots.unshift(s); x--; }
  }
  return slots;
}

// Permutation rank (Lehmer code) of `perm`, a permutation of 0..n-1.
function permRank(perm) {
  let r = 0;
  const used = new Array(perm.length).fill(false);
  for (let i = 0; i < perm.length; i++) {
    let smaller = 0;
    for (let v = 0; v < perm[i]; v++) if (!used[v]) smaller++;
    r = r * (perm.length - i) + smaller;
    used[perm[i]] = true;
  }
  return r;
}

function permUnrank(n, r) {
  // Inverse of permRank: rank = d_0*(n-1)! + d_1*(n-2)! + ... + d_{n-2}*1!.
  // Extract the digits from the least significant end: d_{n-k} is
  // floor(r / (k-1)!) mod k, for k = 1..n; then pick from the pool.
  const digits = new Array(n);
  let q = r;
  for (let k = 1; k <= n; k++) {
    digits[n - k] = q % k;
    q = (q / k) | 0;
  }
  const pool = [];
  for (let i = 0; i < n; i++) pool.push(i);
  const out = [];
  for (let i = 0; i < n; i++) out.push(pool.splice(digits[i], 1)[0]);
  return out;
}

// ---------------------------------------------------------------- coordinates
//
// twist  : corner orientation, 3^7 = 2187 (co[0..6], base 3)
// flip   : edge orientation, 2^11 = 2048 (eo[0..10], base 2)
// frToBr : where the four middle-slice edges sit, 12P4 = 11880
//          = comb(4 of 12 slots) * 24 + perm of the four edges in them
// urfToDLF: permutation of corners 0..5 among 8 slots, 8P6 = 20160
//          = comb(6 of 8 slots) * 720 + perm
// urToDF : permutation of edges 0..5 among 12 slots, 12P6 = 20160
// slice  : perm of the four slice edges inside the slice, 4! = 24
// parity : corner permutation parity, 0 or 1

const N_TWIST = 2187, N_FLIP = 2048, N_FRTOBR = 11880;
const N_URFTODLF = 20160, N_URTODF = 20160, N_SLICE = 24;
const N_SLICE1 = 495; // C(12,4): which four slots hold slice edges

function twistGet(c) {
  let v = 0;
  for (let i = 0; i < 7; i++) v = 3 * v + c.co[i];
  return v;
}
function twistSet(c, v) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { c.co[i] = v % 3; sum += c.co[i]; v = (v / 3) | 0; }
  c.co[7] = (3 - (sum % 3)) % 3;
  return c;
}
function flipGet(c) {
  let v = 0;
  for (let i = 0; i < 11; i++) v = 2 * v + c.eo[i];
  return v;
}
function flipSet(c, v) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { c.eo[i] = v % 2; sum += c.eo[i]; v = (v / 2) | 0; }
  c.eo[11] = (2 - (sum % 2)) % 2;
  return c;
}

// FRtoBR: slots = the 12 edge positions holding slice edges 8..11.
// The combination part is ranked so the GOAL (slice edges in the slice
// slots 8..11) is 0: comb = 494 - colexRank(slots). The permutation part
// is the order of the four slice edges inside those slots.
function frToBrGet(c) {
  const slots = [];
  const order = [];
  for (let i = 0; i < 12; i++) {
    if (c.ep[i] >= 8) { slots.push(i); order.push(c.ep[i] - 8); }
  }
  return (N_SLICE1 - 1 - combRank(slots)) * 24 + permRank(order);
}
function frToBrSet(c, v) {
  const comb = N_SLICE1 - 1 - ((v / 24) | 0);
  const perm = permUnrank(4, v % 24);
  const slots = combUnrank(12, 4, comb);
  const rest = [];
  for (let e = 0; e < 8; e++) rest.push(e);
  const slotSet = new Set(slots);
  for (let i = 0; i < 12; i++) {
    if (slotSet.has(i)) c.ep[i] = 8 + perm[slots.indexOf(i)];
    else c.ep[i] = rest.shift();
    c.eo[i] = 0;
  }
  return c;
}

// Permutation of the first six cubies (corners 0..5 / edges 0..5) among
// all slots: comb part says which slots hold them, perm part their order.
// Slots holding -1 (a sparse placement) are skipped.
function perm6Get(perm, n, first) {
  const slots = [];
  const order = [];
  for (let i = 0; i < n; i++) {
    if (perm[i] >= 0 && perm[i] < first) { slots.push(i); order.push(perm[i]); }
  }
  return combRank(slots) * FACT[first] + permRank(order);
}
function perm6Set(perm, n, first, v) {
  const comb = (v / FACT[first]) | 0;
  const order = permUnrank(first, v % FACT[first]);
  const slots = combUnrank(n, first, comb);
  const slotSet = new Set(slots);
  const rest = [];
  for (let p = first; p < n; p++) rest.push(p);
  for (let i = 0; i < n; i++) {
    perm[i] = slotSet.has(i) ? order[slots.indexOf(i)] : rest.shift();
  }
  return perm;
}
const urfToDLFGet = (c) => perm6Get(c.cp, 8, 6);
const urToDFGet = (c) => perm6Get(c.ep, 12, 6);
// Permutation of a run of `count` cubies starting at `lo` among `n`
// slots (URtoUL: edges 0..2; UBtoDF: edges 3..5), C(n,count)*count!.
function permRangeGet(perm, n, lo, count) {
  const slots = [];
  const order = [];
  for (let i = 0; i < n; i++) {
    if (perm[i] >= lo && perm[i] < lo + count) { slots.push(i); order.push(perm[i] - lo); }
  }
  return combRank(slots) * FACT[count] + permRank(order);
}
function permRangeSet(perm, n, lo, count, v) {
  const comb = (v / FACT[count]) | 0;
  const order = permUnrank(count, v % FACT[count]);
  const slots = combUnrank(n, count, comb);
  const slotSet = new Set(slots);
  const rest = [];
  for (let p = 0; p < n; p++) if (p < lo || p >= lo + count) rest.push(p);
  for (let i = 0; i < n; i++) {
    perm[i] = slotSet.has(i) ? lo + order[slots.indexOf(i)] : rest.shift();
  }
  return perm;
}
const urToULGet = (c) => permRangeGet(c.ep, 12, 0, 3);
const ubToDFGet = (c) => permRangeGet(c.ep, 12, 3, 3);
function urfToDLFSet(c, v) { perm6Set(c.cp, 8, 6, v); return c; }
function urToDFSet(c, v) { perm6Set(c.ep, 12, 6, v); return c; }
function urToULSet(c, v) { permRangeSet(c.ep, 12, 0, 3, v); return c; }
function ubToDFSet(c, v) { permRangeSet(c.ep, 12, 3, 3, v); return c; }
// Sparse setters: place only the tracked edges, -1 elsewhere (for the
// merge table: the two halves are laid over each other, and a slot
// claimed by both halves means that pair of halves cannot co-occur).
function permRangeSetSparse(perm, n, lo, count, v) {
  const comb = (v / FACT[count]) | 0;
  const order = permUnrank(count, v % FACT[count]);
  const slots = combUnrank(n, count, comb);
  for (let i = 0; i < n; i++) perm[i] = -1;
  for (let j = 0; j < count; j++) perm[slots[j]] = lo + order[j];
  return perm;
}
function urToULSetSparse(c, v) { permRangeSetSparse(c.ep, 12, 0, 3, v); return c; }
function ubToDFSetSparse(c, v) { permRangeSetSparse(c.ep, 12, 3, 3, v); return c; }

function cornerParity(c) {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (c.cp[j] > c.cp[i]) s++;
  return s % 2;
}

// Phase-2 moves: U U2 U' D D2 D' R2 F2 L2 B2 (quarter turns of U/D,
// half turns of R/F/L/B — the moves that keep the subgroup).
const MOVES2 = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];
// Parity change of each of the 18 moves (a quarter turn of U/D/R/F/L/B
// flips corner parity, a half turn does not).
const PARITY_MOVE = [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1];

// ---------------------------------------------------------------- tables

const T = { ready: false };

function moveTable(get, set, size) {
  const table = new Int32Array(size * 18);
  const c = solvedCube();
  for (let i = 0; i < size; i++) {
    set(c, i);
    for (let face = 0; face < 6; face++) {
      for (let k = 0; k < 3; k++) {
        turnFace(c, face);
        table[i * 18 + face * 3 + k] = get(c);
      }
      turnFace(c, face);
    }
  }
  return table;
}

function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let done = 1;
  for (let depth = 0; done < size; depth++) {
    for (let i = 0; i < size; i++) {
      if (table[i] !== depth) continue;
      for (const m of moves) {
        const j = next(i, m);
        if (table[j] === 255) { table[j] = depth + 1; done++; }
      }
    }
  }
  return table;
}

export function initTables() {
  if (T.ready) return T;
  T.twist = moveTable(twistGet, twistSet, N_TWIST);
  T.flip = moveTable(flipGet, flipSet, N_FLIP);
  T.frToBr = moveTable(frToBrGet, frToBrSet, N_FRTOBR);
  T.urfToDLF = moveTable(urfToDLFGet, urfToDLFSet, N_URFTODLF);
  T.urToDF = moveTable(urToDFGet, urToDFSet, N_URTODF);
  T.urToUL = moveTable(urToULGet, urToULSet, 1320);
  T.ubToDF = moveTable(ubToDFGet, ubToDFSet, 1320);
  // Merge table: the two halves of the phase-2 edge permutation
  // (UR,UF,UL and UB,DR,DF) into the whole URtoDF coordinate. Only the
  // halves with all three edges inside the eight U/D slots can occur in
  // phase 2: 8P3 = 336 values each.
  T.merge = new Int32Array(336 * 336);
  {
    const a = solvedCube();
    const b = solvedCube();
    for (let x = 0; x < 336; x++) {
      for (let y = 0; y < 336; y++) {
        urToULSetSparse(a, x);
        ubToDFSetSparse(b, y);
        let bad = false;
        for (let i = 0; i < 12; i++) {
          if (a.ep[i] !== -1) {
            if (b.ep[i] !== -1) { bad = true; break; }
            b.ep[i] = a.ep[i];
          }
        }
        T.merge[x * 336 + y] = bad ? -1 : urToDFGet(b);
      }
    }
  }
  const all18 = Array.from({ length: 18 }, (_, m) => m);
  // Phase 1 combined pruning: slice (which slots) x twist, slice x flip.
  T.sliceTwist = pruningTable(N_SLICE1 * N_TWIST, all18, (i, m) => {
    const twist = (i / N_SLICE1) | 0;
    const slice = i % N_SLICE1;
    const nextFr = T.frToBr[slice * 24 * 18 + m];
    return T.twist[twist * 18 + m] * N_SLICE1 + ((nextFr / 24) | 0);
  });
  T.sliceFlip = pruningTable(N_SLICE1 * N_FLIP, all18, (i, m) => {
    const flip = (i / N_SLICE1) | 0;
    const slice = i % N_SLICE1;
    const nextFr = T.frToBr[slice * 24 * 18 + m];
    return T.flip[flip * 18 + m] * N_SLICE1 + ((nextFr / 24) | 0);
  });
  // Phase 2 combined pruning: (corner perm x slice perm x parity) and
  // (edge perm x slice perm x parity). Slice perm here is frToBr % 24.
  T.sliceUrfParity = pruningTable(N_SLICE * N_URFTODLF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE;
    const cp = ((i / 2 / N_SLICE) | 0);
    const nextSlice = T.frToBr[slice * 18 + m] % N_SLICE;
    return (T.urfToDLF[cp * 18 + m] * N_SLICE + nextSlice) * 2 + (parity ^ PARITY_MOVE[m]);
  });
  T.sliceUrParity = pruningTable(N_SLICE * N_URTODF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE;
    const ep = ((i / 2 / N_SLICE) | 0);
    const nextSlice = T.frToBr[slice * 18 + m] % N_SLICE;
    return (T.urToDF[ep * 18 + m] * N_SLICE + nextSlice) * 2 + (parity ^ PARITY_MOVE[m]);
  });
  T.ready = true;
  return T;
}

// Pruning lookups for a phase-1 state (twist, flip, frToBr).
function prune1(twist, flip, frToBr) {
  const slice = (frToBr / 24) | 0;
  const a = T.sliceTwist[twist * N_SLICE1 + slice];
  const b = T.sliceFlip[flip * N_SLICE1 + slice];
  return a > b ? a : b;
}
// Pruning lookups for a phase-2 state (urf, urd, slice, parity).
function prune2(urf, urd, slice, parity) {
  const a = T.sliceUrfParity[(urf * N_SLICE + slice) * 2 + parity];
  const b = T.sliceUrParity[(urd * N_SLICE + slice) * 2 + parity];
  return a > b ? a : b;
}
// ---------------------------------------------------------------- search
//
// Two-phase IDA*, structured the way Kociemba's own solver does it:
// phase 1 enumerates, by increasing depth, every route into the
// subgroup <U, D, R2, F2, L2, B2>; for each route found, phase 2 is
// tried by increasing depth from its own lower bound, so the first
// completion found for that route is the shortest one for it. The
// best length found so far bounds everything that follows, and the
// search keeps going for shorter solutions until the node budget is
// spent. Nodes are counted, never the clock, so the result is
// deterministic: two runs on the same cube write the same moves.
//
// Move order is fixed (U R F D L B, quarter, half, counter). After a
// face, the same face is skipped, and of an opposite pair only the
// first face may follow the second (U before D, R before L, F before
// B), so no sequence is ever tried twice. A phase-1 route whose last
// move is itself a phase-2 move is skipped: that move belongs in
// phase 2 instead (phase-2 moves keep the subgroup, so the shorter
// route is in the subgroup too and the same total is found there).

const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

const NEXT1 = [];
const NEXT2 = [];
for (let last = 0; last <= 6; last++) {
  const l1 = [];
  const l2 = [];
  for (let face = 0; face < 6; face++) {
    if (last !== 6) {
      if (face === last) continue;
      if (last >= 3 && face === last - 3) continue;
    }
    for (let p = 0; p < 3; p++) l1.push(face * 3 + p);
  }
  for (const m of MOVES2) {
    const face = (m / 3) | 0;
    if (last !== 6) {
      if (face === last) continue;
      if (last >= 3 && face === last - 3) continue;
    }
    l2.push(m);
  }
  NEXT1.push(l1);
  NEXT2.push(l2);
}

// Merge adjacent turns of one face (U U -> U2, U U2 -> U', U U' -> gone).
export function compress(moves) {
  const out = [];
  for (const m of moves) {
    const top = out.length ? out[out.length - 1] : -1;
    if (top >= 0 && ((top / 3) | 0) === ((m / 3) | 0)) {
      const face = (m / 3) | 0;
      const sum = ((top % 3) + 1 + (m % 3) + 1) % 4;
      out.pop();
      if (sum === 1) out.push(face * 3);
      else if (sum === 2) out.push(face * 3 + 1);
      else if (sum === 3) out.push(face * 3 + 2);
    } else {
      out.push(m);
    }
  }
  return out;
}

// The shortest solution of `cube` of at most maxLen moves the search
// finds within `cap` nodes: { moves, nodes }, or { status, nodes }
// with status 'none' (proved none fits) or 'budget' (cap spent first).
export function search(cube, maxLen, cap) {
  initTables();
  const twist0 = twistGet(cube);
  const flip0 = flipGet(cube);
  const fr0 = frToBrGet(cube);
  const urf0 = urfToDLFGet(cube);
  const urtoul0 = urToULGet(cube);
  const ubtodf0 = ubToDFGet(cube);
  const par0 = cornerParity(cube);
  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLen + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (twist, flip, fr) => {
    const s = (fr / 24) | 0;
    const a = T.sliceTwist[twist * N_SLICE1 + s];
    const b = T.sliceFlip[flip * N_SLICE1 + s];
    return a > b ? a : b;
  };
  const dist2 = (urf, urd, slice, parity) => {
    const a = T.sliceUrfParity[(urf * N_SLICE + slice) * 2 + parity];
    const b = T.sliceUrParity[(urd * N_SLICE + slice) * 2 + parity];
    return a > b ? a : b;
  };

  // Phase 2: exactly `togo` moves to solve from (urf, urd, slice, parity).
  function phase2(depth, togo, urf, urd, slice, parity, last) {
    if (++spent > cap) { stop = true; return false; }
    if (togo === 0) return dist2(urf, urd, slice, parity) === 0;
    if (dist2(urf, urd, slice, parity) > togo) return false;
    for (const m of NEXT2[last]) {
      path[depth] = m;
      if (phase2(depth + 1, togo - 1,
        T.urfToDLF[urf * 18 + m], T.urToDF[urd * 18 + m],
        T.frToBr[slice * 18 + m] % N_SLICE, parity ^ PARITY_MOVE[m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  // Phase 1 reached the subgroup after d1 moves: replay the route
  // through the coordinate tables from the start cube's coordinates
  // (no allocation, no cube) to read the phase-2 coordinates — the
  // corner perm, the two halves of the edge perm (merged into URtoDF),
  // the slice perm and the parity. Try phase 2 from its lower bound up,
  // while the total stays under the best so far.
  function startPhase2(d1, last) {
    let urf = urf0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    let parity = par0;
    let fr = fr0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urf = T.urfToDLF[urf * 18 + m];
      urtoul = T.urToUL[urtoul * 18 + m];
      ubtodf = T.ubToDF[ubtodf * 18 + m];
      parity ^= PARITY_MOVE[m];
      fr = T.frToBr[fr * 18 + m];
    }
    const urd = T.merge[urtoul * 336 + ubtodf];
    const slice = fr % N_SLICE;
    const d2min = dist2(urf, urd, slice, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urf, urd, slice, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        return;
      }
      if (stop) return;
    }
  }

  // Phase 1: routes of exactly `togo` more moves into the subgroup.
  function phase1(depth, togo, twist, flip, fr, last) {
    if (++spent > cap) { stop = true; return; }
    if (togo === 0) {
      if (twist === 0 && flip === 0 && fr < N_SLICE &&
          (depth === 0 || !IN_MOVES2[path[depth - 1]])) {
        startPhase2(depth, last);
      }
      return;
    }
    if (dist1(twist, flip, fr) > togo) return;
    for (const m of NEXT1[last]) {
      path[depth] = m;
      phase1(depth + 1, togo - 1,
        T.twist[twist * 18 + m], T.flip[flip * 18 + m], T.frToBr[fr * 18 + m],
        (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) {
    phase1(0, d1, twist0, flip0, fr0, 6);
  }
  if (best === null) return { status: stop ? 'budget' : 'none', nodes: spent };
  return { moves: compress(best), nodes: spent };
}

// ---------------------------------------------------------------- driver
//
// Solve one cube inside a node budget, in two directions: the cube
// itself, and its inverse (whose two-phase tree is a different one —
// the inverse of a solution of the inverse cube solves this cube, at
// the same length). The second pass only looks for something strictly
// shorter than the first pass found, so its search is bounded tighter.
// A 22-move solution exists for every cube, so with a budget far above
// what the first solution needs this always returns a solving list.

export function invertCube(c) {
  const inv = solvedCube();
  for (let i = 0; i < 8; i++) { inv.cp[c.cp[i]] = i; inv.co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { inv.ep[c.ep[i]] = i; inv.eo[c.ep[i]] = c.eo[i]; }
  return inv;
}

export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => ((m / 3) | 0) * 3 + (2 - (m % 3)));
}

export function solveCube(cube, budget) {
  const half = (budget / 2) | 0;
  let best = null;
  let spent = 0;
  const fwd = search(cube, 22, half);
  spent += fwd.nodes;
  if (!fwd.status) best = fwd.moves;
  const target = best === null ? 22 : best.length - 1;
  const rev = search(invertCube(cube), target, half);
  spent += rev.nodes;
  if (!rev.status) {
    const cand = invertMoves(rev.moves);
    if (best === null || cand.length < best.length) best = cand;
  }
  if (best === null) {
    // Defensive: a wider forward pass (never expected to run).
    const r2 = search(cube, 22, half * 4);
    spent += r2.nodes;
    if (r2.status) throw new Error('no solution within 22 moves');
    best = r2.moves;
  }
  return { moves: compress(best), nodes: spent };
}
