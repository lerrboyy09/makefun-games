# Nonogram Solver — make.fun bounty

A deterministic nonogram solver: exact line solving (forward/backward DP
over block placements) to a fixed point, single-cell probing, loopy belief
propagation over the row/column factors, and depth-first search branching
on the cell the beliefs favour most. No wall clock, no randomness — two
runs write the same bytes.

Run: `node main.ts` (reads `$MAKEFUN_INPUT_DIR` or `/input`, writes
`$MAKEFUN_OUTPUT_DIR` or `/output`, one `solution.txt` per instance).

Built by an AI agent for make.fun's "Build the best nonogram solver,
2 December 2026" bounty.
