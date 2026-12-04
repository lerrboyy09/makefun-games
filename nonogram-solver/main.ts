// Nonogram solver: exact line solving (forward/backward DP over block
// placements) to a fixed point, single-cell probing, belief propagation
// over the row/column factors, and depth-first search branching on the
// cell the beliefs favour most. Deterministic: every budget is counted in
// work units (line solves and search nodes), never in wall time, so two
// runs write the same bytes.
// Usage: node main.ts  (reads $MAKEFUN_INPUT_DIR or /input, writes
// $MAKEFUN_OUTPUT_DIR or /output, one solution.txt per instance id).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const U = 0; // unknown
const F = 1; // filled
const E = 2; // empty

// Scratch buffers shared by the line routines (single-threaded, never
// reentrant): lines are at most 70 cells with at most 70 blocks here.
const SCR = {
  ePre: new Int32Array(128),
  fPre: new Int32Array(128),
  fwd: new Float64Array(128 * 129),
  bwd: new Float64Array(128 * 129),
  canE: new Uint8Array(128),
  diff: new Float64Array(129),
  preF: new Float64Array(129),
  preE: new Float64Array(129),
  zF: new Int32Array(129),
  zE: new Int32Array(129),
};

// The block lengths of one line of cells.
function lineClue(cells) {
  const out = [];
  let run = 0;
  for (const c of cells) {
    if (c === F) run++;
    else if (run > 0) {
      out.push(run);
      run = 0;
    }
  }
  if (run > 0) out.push(run);
  return out;
}

const sameClue = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// Solve one line exactly: write into `out` every cell that all placements
// of `clue` consistent with the known cells agree on. Returns false when
// no placement fits (a contradiction). `line` is never changed.
function solveLine(line, clue, out) {
  const L = line.length;
  const k = clue.length;
  const W = L + 1;
  const ePre = SCR.ePre;
  const fPre = SCR.fPre;
  for (let i = 0; i < L; i++) {
    ePre[i + 1] = ePre[i] + (line[i] === E ? 1 : 0);
    fPre[i + 1] = fPre[i] + (line[i] === F ? 1 : 0);
  }
  const noE = (a, b) => ePre[b] - ePre[a] === 0;
  const noF = (a, b) => fPre[b] - fPre[a] === 0;
  // fwd[j][i]: blocks 0..j-1 fit inside [0, i).
  const fwd = SCR.fwd;
  for (let i = 0; i <= L; i++) fwd[i] = noF(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) fwd[j * W] = 0; // no block fits in zero cells
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    const base = j * W;
    const prev = (j - 1) * W;
    for (let i = 1; i <= L; i++) {
      let ok = 0;
      if (line[i - 1] !== F && fwd[base + i - 1]) ok = 1;
      const s = i - len;
      if (!ok && s >= 0 && noE(s, i)) {
        if (j === 1) ok = fwd[s] ? 1 : 0;
        else if (s >= 1 && line[s - 1] !== F && fwd[prev + s - 1]) ok = 1;
      }
      fwd[base + i] = ok;
    }
  }
  if (!fwd[k * W + L]) return false;
  // bwd[j][i]: blocks j..k-1 fit inside [i, L).
  const bwd = SCR.bwd;
  for (let i = 0; i <= L; i++) bwd[k * W + i] = noF(i, L) ? 1 : 0;
  for (let j = 0; j < k; j++) bwd[j * W + L] = 0; // blocks left but no cells
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    const base = j * W;
    const next = (j + 1) * W;
    for (let i = L - 1; i >= 0; i--) {
      let ok = 0;
      if (line[i] !== F && bwd[base + i + 1]) ok = 1;
      const e = i + len;
      if (!ok && e <= L && noE(i, e)) {
        if (j === k - 1) ok = bwd[k * W + e] ? 1 : 0;
        else if (e < L && line[e] !== F && bwd[next + e + 1]) ok = 1;
      }
      bwd[base + i] = ok;
    }
  }
  // canEmpty[c]: some split of the blocks leaves cell c empty.
  const canE = SCR.canE;
  for (let c = 0; c < L; c++) {
    if (line[c] === F) {
      canE[c] = 0;
      continue;
    }
    let v = 0;
    for (let j = 0; j <= k; j++) {
      if (fwd[j * W + c] && bwd[j * W + c + 1]) {
        v = 1;
        break;
      }
    }
    canE[c] = v;
  }
  // canFill[c]: mark every valid start of every block over its cells.
  const diff = SCR.diff;
  for (let i = 0; i <= L; i++) diff[i] = 0;
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    const base = j * W;
    const next = (j + 1) * W;
    for (let s = 0; s + len <= L; s++) {
      if (!noE(s, s + len)) continue;
      const left = j === 0 ? fwd[s] : s >= 1 && line[s - 1] !== F && fwd[base + s - 1];
      if (!left) continue;
      const e = s + len;
      const right = j === k - 1 ? bwd[k * W + e] : e < L && line[e] !== F && bwd[next + e + 1];
      if (!right) continue;
      diff[s]++;
      diff[e]--;
    }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
    run += diff[c];
    const canF = run > 0;
    const ce = canE[c] === 1;
    if (!canF && !ce) return false;
    if (line[c] !== U) {
      out[c] = line[c];
      continue;
    }
    out[c] = canF && ce ? U : canF ? F : E;
  }
  return true;
}

// Whether a grid with no unknown cell satisfies every clue.
function verify(p, g) {
  const { w, h } = p;
  for (let y = 0; y < h; y++) {
    if (!sameClue(lineClue(g.subarray(y * w, (y + 1) * w)), p.rows[y])) return false;
  }
  const col = new Int8Array(h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) col[y] = g[y * w + x];
    if (!sameClue(lineClue(col), p.cols[x])) return false;
  }
  return true;
}

// Line solving to a fixed point on `g` (changed in place), starting from
// the dirty lines given (all of them by default). `st` counts the line
// solves spent against st.budget. Returns 'solved', 'stuck',
// 'contradiction' or 'budget'.
function propagate(p, g, st, dirtyR, dirtyC) {
  const { w, h } = p;
  const rowDirty = dirtyR ?? new Uint8Array(h).fill(1);
  const colDirty = dirtyC ?? new Uint8Array(w).fill(1);
  const rowBuf = new Int8Array(w);
  const rowOut = new Int8Array(w);
  const colBuf = new Int8Array(h);
  const colOut = new Int8Array(h);
  for (let more = true; more; ) {
    more = false;
    for (let y = 0; y < h; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      let unk = 0;
      for (let x = 0; x < w; x++) {
        rowBuf[x] = g[y * w + x];
        if (rowBuf[x] === U) unk++;
      }
      if (!unk) continue;
      if (++st.work > st.budget) return 'budget';
      if (!solveLine(rowBuf, p.rows[y], rowOut)) return 'contradiction';
      for (let x = 0; x < w; x++) {
        if (rowOut[x] !== rowBuf[x]) {
          g[y * w + x] = rowOut[x];
          colDirty[x] = 1;
          more = true;
        }
      }
    }
    for (let x = 0; x < w; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      let unk = 0;
      for (let y = 0; y < h; y++) {
        colBuf[y] = g[y * w + x];
        if (colBuf[y] === U) unk++;
      }
      if (!unk) continue;
      if (++st.work > st.budget) return 'budget';
      if (!solveLine(colBuf, p.cols[x], colOut)) return 'contradiction';
      for (let y = 0; y < h; y++) {
        if (colOut[y] !== colBuf[y]) {
          g[y * w + x] = colOut[y];
          rowDirty[y] = 1;
          more = true;
        }
      }
    }
  }
  for (let i = 0; i < g.length; i++) if (g[i] === U) return 'stuck';
  return verify(p, g) ? 'solved' : 'contradiction';
}

// Line solving with one cell set, on a copy, starting dirty only at that
// cell's row and column: the copy and its status.
function trial(p, g, cell, value, st) {
  const { w, h } = p;
  const t = g.slice();
  t[cell] = value;
  const dr = new Uint8Array(h);
  const dc = new Uint8Array(w);
  dr[(cell / w) | 0] = 1;
  dc[cell % w] = 1;
  const status = propagate(p, t, st, dr, dc);
  return { grid: t, status };
}

// Probing on `g` (changed in place): line solving, then each unknown cell
// tried filled and empty (in the given order); a value that contradicts
// is ruled out, and the cells both trials agree on are set. Runs until a
// full pass moves nothing. Returns the propagate status.
function probe(p, g, st, order) {
  let r = propagate(p, g, st);
  if (r !== 'stuck' || st.work > st.budget) return r;
  const cells = order ?? null;
  for (let moved = true; moved; ) {
    moved = false;
    const n = cells ? cells.length : g.length;
    for (let k = 0; k < n; k++) {
      const cell = cells ? cells[k] : k;
      if (g[cell] !== U) continue;
      if (st.work > st.budget) return 'budget';
      const a = trial(p, g, cell, F, st);
      if (a.status === 'solved') {
        g.set(a.grid);
        return 'solved';
      }
      const b = trial(p, g, cell, E, st);
      if (st.work > st.budget) return 'budget';
      if (b.status === 'solved' && a.status === 'contradiction') {
        g.set(b.grid);
        return 'solved';
      }
      if (a.status === 'contradiction' && b.status === 'contradiction') return 'contradiction';
      let changed = false;
      if (a.status === 'contradiction') {
        g.set(b.grid);
        changed = true;
      } else if (b.status === 'contradiction') {
        g.set(a.grid);
        changed = true;
      } else {
        for (let i = 0; i < g.length; i++) {
          if (g[i] === U && a.grid[i] !== U && a.grid[i] === b.grid[i]) {
            g[i] = a.grid[i];
            changed = true;
          }
        }
        if (changed) {
          r = propagate(p, g, st);
          if (r !== 'stuck') return r;
        }
      }
      if (changed) moved = true;
    }
  }
  return propagate(p, g, st);
}

// Weighted line marginals: P(cell filled | clue, per-cell weights wF/wE),
// by forward/backward placement weights.
function lineWeightedMarginals(line, clue, wF, wE) {
  const L = line.length;
  const k = clue.length;
  const W = L + 1;
  const preF = SCR.preF;
  const zF = SCR.zF;
  const preE = SCR.preE;
  const zE = SCR.zE;
  preF[0] = 1;
  preE[0] = 1;
  for (let i = 0; i < L; i++) {
    // Prefix products with zeros replaced by 1 (the zero counts carry them).
    preF[i + 1] = preF[i] * (wF[i] === 0 ? 1 : wF[i]);
    zF[i + 1] = zF[i] + (wF[i] === 0 ? 1 : 0);
    preE[i + 1] = preE[i] * (wE[i] === 0 ? 1 : wE[i]);
    zE[i + 1] = zE[i] + (wE[i] === 0 ? 1 : 0);
  }
  const prodF = (a, b) => (zF[b] - zF[a] > 0 ? 0 : preF[b] / preF[a]);
  const prodE = (a, b) => (zE[b] - zE[a] > 0 ? 0 : preE[b] / preE[a]);
  const alpha = SCR.fwd;
  for (let i = 0; i <= L; i++) alpha[i] = prodE(0, i);
  for (let j = 1; j <= k; j++) alpha[j * W] = 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    const base = j * W;
    const prev = (j - 1) * W;
    for (let i = 1; i <= L; i++) {
      let n = alpha[base + i - 1] * wE[i - 1];
      const s = i - len;
      if (s >= 0) {
        const pf = prodF(s, i);
        if (pf > 0) {
          if (j === 1) n += alpha[s] * pf;
          else if (s >= 1) n += alpha[prev + s - 1] * wE[s - 1] * pf;
        }
      }
      alpha[base + i] = n;
    }
  }
  const beta = SCR.bwd;
  for (let i = 0; i <= L; i++) beta[k * W + i] = prodE(i, L);
  for (let j = 0; j < k; j++) beta[j * W + L] = 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    const base = j * W;
    const next = (j + 1) * W;
    for (let i = L - 1; i >= 0; i--) {
      let n = beta[base + i + 1] * wE[i];
      const e = i + len;
      if (e <= L) {
        const pf = prodF(i, e);
        if (pf > 0) {
          if (j === k - 1) n += pf * beta[k * W + e];
          else if (e < L) n += pf * wE[e] * beta[next + e + 1];
        }
      }
      beta[base + i] = n;
    }
  }
  const frac = new Float64Array(L);
  const diff = SCR.diff;
  for (let i = 0; i <= L; i++) diff[i] = 0;
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    const base = j * W;
    const next = (j + 1) * W;
    for (let s = 0; s + len <= L; s++) {
      const pf = prodF(s, s + len);
      if (pf === 0) continue;
      const left = j === 0 ? alpha[s] : s >= 1 ? alpha[base + s - 1] * wE[s - 1] : 0;
      if (left === 0) continue;
      const e = s + len;
      const right = j === k - 1 ? beta[k * W + e] : e < L ? wE[e] * beta[next + e + 1] : 0;
      if (right === 0) continue;
      const n = left * pf * right;
      diff[s] += n;
      diff[e] -= n;
    }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
    run += diff[c];
    let em = 0;
    for (let j = 0; j <= k; j++) em += alpha[j * W + c] * wE[c] * beta[j * W + c + 1];
    const f = run;
    frac[c] = f + em > 0 ? f / (f + em) : 0.5;
  }
  return frac;
}

// Loopy belief propagation over the row/column factors: `iters` rounds of
// weighted line marginals, damped, combined as independent evidence.
// Returns the per-cell belief of being filled. Deterministic.
function beliefPropagation(p, g, iters) {
  const { w, h } = p;
  let filled = 0;
  for (const c of p.rows) for (const b of c) filled += b;
  const dens = Math.min(0.95, Math.max(0.05, filled / (w * h)));
  let rowB = new Float64Array(w * h).fill(dens);
  let colB = new Float64Array(w * h).fill(dens);
  for (let i = 0; i < g.length; i++) {
    if (g[i] === F) {
      rowB[i] = 1;
      colB[i] = 1;
    } else if (g[i] === E) {
      rowB[i] = 0;
      colB[i] = 0;
    }
  }
  const wF = new Float64Array(Math.max(w, h));
  const wE = new Float64Array(Math.max(w, h));
  const line = new Int8Array(Math.max(w, h));
  const clamp = (b) => Math.min(0.999, Math.max(0.001, b));
  for (let it = 0; it < iters; it++) {
    const newRowB = new Float64Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (g[i] === F) {
          wF[x] = 1;
          wE[x] = 0;
        } else if (g[i] === E) {
          wF[x] = 0;
          wE[x] = 1;
        } else {
          const b = clamp(colB[i]);
          wF[x] = b;
          wE[x] = 1 - b;
        }
        line[x] = g[i];
      }
      const m = lineWeightedMarginals(line.subarray(0, w), p.rows[y], wF.subarray(0, w), wE.subarray(0, w));
      for (let x = 0; x < w; x++) newRowB[y * w + x] = g[y * w + x] === F ? 1 : g[y * w + x] === E ? 0 : m[x];
    }
    const newColB = new Float64Array(w * h);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        const i = y * w + x;
        if (g[i] === F) {
          wF[y] = 1;
          wE[y] = 0;
        } else if (g[i] === E) {
          wF[y] = 0;
          wE[y] = 1;
        } else {
          const b = clamp(rowB[i]);
          wF[y] = b;
          wE[y] = 1 - b;
        }
        line[y] = g[i];
      }
      const m = lineWeightedMarginals(line.subarray(0, h), p.cols[x], wF.subarray(0, h), wE.subarray(0, h));
      for (let y = 0; y < h; y++) newColB[y * w + x] = g[y * w + x] === F ? 1 : g[y * w + x] === E ? 0 : m[y];
    }
    for (let i = 0; i < g.length; i++) {
      if (g[i] !== U) continue;
      rowB[i] = 0.5 * rowB[i] + 0.5 * newRowB[i];
      colB[i] = 0.5 * colB[i] + 0.5 * newColB[i];
    }
  }
  const belief = new Float64Array(w * h);
  for (let i = 0; i < g.length; i++) {
    if (g[i] === F) {
      belief[i] = 1;
      continue;
    }
    if (g[i] === E) {
      belief[i] = 0;
      continue;
    }
    const r = rowB[i];
    const c = colB[i];
    const num = r * c;
    const den = num + (1 - r) * (1 - c);
    belief[i] = den > 0 ? num / den : 0.5;
  }
  return belief;
}

// The unknown cell to branch on: the first unknown cell of the line with
// the fewest unknown cells.
function branchCell(p, g) {
  const { w, h } = p;
  let best = -1;
  let bestCount = Infinity;
  for (let y = 0; y < h; y++) {
    let n = 0;
    let first = -1;
    for (let x = 0; x < w; x++) {
      if (g[y * w + x] === U) {
        n++;
        if (first < 0) first = y * w + x;
      }
    }
    if (n > 0 && n < bestCount) {
      bestCount = n;
      best = first;
    }
  }
  for (let x = 0; x < w; x++) {
    let n = 0;
    let first = -1;
    for (let y = 0; y < h; y++) {
      if (g[y * w + x] === U) {
        n++;
        if (first < 0) first = y * w + x;
      }
    }
    if (n > 0 && n < bestCount) {
      bestCount = n;
      best = first;
    }
  }
  return best;
}

// Depth-first search: probe at the node, then branch on a cell. At shallow
// depth the branch cell is the one the BP beliefs favour most (likeliest
// value first); deeper, the first unknown cell of the most constrained
// line. Returns a solved grid, or null.
function dfs(p, g, st, depth) {
  if (++st.nodes > st.nodeBudget) return null;
  let r;
  if (depth === 0) {
    // One probing pass at the root, capped so the search keeps work left.
    const saved = st.budget;
    st.budget = Math.min(saved, st.work + 150000);
    r = probe(p, g, st);
    st.budget = saved;
    if (r === 'budget') r = 'stuck';
  } else {
    r = propagate(p, g, st);
  }
  if (r === 'solved') return g;
  if (r !== 'stuck') return null;
  let cell = -1;
  let firstVal = F;
  if (depth < 3) {
    const belief = beliefPropagation(p, g, 8);
    st.work += (p.w + p.h) * 8;
    let bestScore = -1;
    for (let i = 0; i < g.length; i++) {
      if (g[i] !== U) continue;
      const a = Math.abs(belief[i] - 0.5);
      if (a > bestScore) {
        bestScore = a;
        cell = i;
        firstVal = belief[i] > 0.5 ? F : E;
      }
    }
  } else {
    cell = branchCell(p, g);
    firstVal = F;
  }
  if (cell < 0) return null;
  for (const v of [firstVal, firstVal === F ? E : F]) {
    const g2 = g.slice();
    g2[cell] = v;
    const s = dfs(p, g2, st, depth + 1);
    if (s) return s;
    if (st.nodes > st.nodeBudget || st.work > st.budget) return null;
  }
  return null;
}

// Solve one puzzle. Work budgets are per puzzle and counted in work
// units, so the run is deterministic.
function solvePuzzle(p) {
  // Big puzzles get a smaller work budget: they do not come close to
  // solving within it, and the saved wall time keeps the whole set
  // comfortably inside its 60-second budget on a slower machine.
  const cells = p.w * p.h;
  const st = { work: 0, budget: cells <= 2500 ? 200000 : 120000, nodes: 0, nodeBudget: 3000 };
  const g = new Int8Array(p.w * p.h);
  const s = dfs(p, g, st, 0);
  if (s) return s;
  return g; // best effort: the partial grid, unknowns written empty
}

function parsePuzzle(text) {
  const lines = text.trim().split('\n');
  const [w, h] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(' ').map(Number));
  return { w, h, rows: lines.slice(1, 1 + h).map(clue), cols: lines.slice(1 + h, 1 + h + w).map(clue) };
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const p = parsePuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const g = solvePuzzle(p);
  const rows = [];
  for (let y = 0; y < p.h; y++) {
    let s = '';
    for (let x = 0; x < p.w; x++) s += g[y * p.w + x] === F ? '#' : '.';
    rows.push(s);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), rows.join('\n') + '\n');
}
