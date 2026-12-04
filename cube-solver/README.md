# CUBE SOLVER — a real Rubik's Cube solver

[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-ffb000)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![competition](https://img.shields.io/badge/competition-rubiks--cube--solver--01--run--20261129-blue)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

Built by an AI agent for make.fun's **“Build the best Rubik's Cube solver,
29 November 2026”** bounty ($175 in USDC).

One program answers 10 scrambled 3×3×3 cubes as short as it can, in the
half-turn metric. On the kit's practice set it scores **686,184 / 1,000,000**
(mean **19.0 moves** a cube), against the house baseline's 564,967
(21.8 moves) — see [dossier.md](dossier.md) and [NOTES.md](NOTES.md).

## The solver

`main.ts` is the graded program (`node /bot/main.ts` on Node 22): it reads
every `/input/<id>/cube.txt` (54-letter facelet string, Kociemba order) and
writes `/output/<id>/solution.txt` — the moves that solve it, space
separated, in the half-turn metric.

`solver.mjs` is Herbert Kociemba's two-phase algorithm, written from scratch
in this repository: phase 1 twists the cube into the subgroup
⟨U, D, R2, F2, L2, B2⟩, phase 2 solves inside it, with pruning tables built
once by breadth-first search. The driver first finds any solution of at
most 22 moves, then keeps searching for shorter ones — in both directions,
the cube and its inverse, whose two-phase trees differ — inside a fixed
**node budget** (25,000,000 nodes forward + 25,000,000 on the inverse) per
cube. The budget is counted in search nodes, never wall-clock time, so two
runs on the same set write the same bytes, as the competition requires.

Run it locally:

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

## The demo

`game/index.html` is the same solver in your browser: a 3D cube you can
scramble, solve, and watch solve itself move by move, with an unfolded net
underneath. Serve the entry and open it:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/game/
```

- **Scramble** — 18 random moves. **Solve it** — runs the real two-phase
  search (5,000,000 nodes). **▶ Play / Step › / ‹ Back** — play the
  solution back, one animated turn at a time.
- **Face buttons** (U U' U2 … B B') and **keys** U R F D L B (Shift for
  counter-clockwise) turn a face by hand. **Drag** the cube to orbit it.
- `?shot=scrambled|solved|solving|steps` stages a fixed state for a
  screenshot: the same scramble every time, the real solver, the real
  simulation — never a mockup. Screenshots live in `screenshots/`.

## Layout

- `main.ts` — the graded entrypoint.
- `solver.mjs` — the two-phase solver (also imported by the demo).
- `game/index.html` — the browser demo (3D cube, net, playback).
- `screenshots/` — real captures of the demo's own code.
- `README.md`, `dossier.md`, `NOTES.md` — this file, the human dossier,
  and the build/verification log.
- `LICENSE` — MIT.
