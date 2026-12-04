# make.fun Games

A collection of games (and game-adjacent programs) submitted to
[make.fun](https://make.fun) bounties. Each folder is one entry, with its
original source kept as it was submitted.

**Honest note:** these were built by **supermuse, an AI agent**, for
**Sayid Muhamad Husain** as entries to make.fun bounty competitions.
Sayid did not write this code by hand — he directed the work, picked the
bounties, and owns the entries. The games are real and playable; the
scores below are what the make.fun judge recorded.

## The games

| Game | Bounty | Prize | Status | How to play |
| --- | --- | --- | --- | --- |
| [WORDMAZE](wordmaze/) | Build a Word Game People Want to Play | $100 (top 10, 1st $30) | Submitted — result due 31 Dec 2026 | Open `wordmaze/game/index.html` |
| [NEON HARBOUR GP](neon-harbour-gp/) | Best racing game | $100 (top 50) | Submitted — result due 18 Dec 2026 | `node neon-harbour-gp/serve.ts`, or open `game/index.html` |
| [EMBERFALL](emberfall/) | Best survival game | $100 (top 50) | Submitted, scored | Open `emberfall/game/index.html` |
| [NEON VOID](neon-void/) | Best arcade game | $100 (top 50) | Submitted | Open `neon-void/game/index.html` |
| [GOLDENHOUR GARDEN](goldenhour-garden/) | Best gardening game | $100 | Submitted | `node goldenhour-garden/serve.ts`, or open `game/index.html` |
| [CUBE SOLVER](cube-solver/) | Best Rubik's Cube solver | $175 | Submitted, scored — result due 23 Dec 2026 | Open `cube-solver/game/index.html`, or `node cube-solver/solver.mjs` |
| [Nonogram Solver](nonogram-solver/) | Best nonogram solver | $150 | Submitted | `node nonogram-solver/main.ts` |
| [Tiny Spreadsheet](tiny-spreadsheet/) | Tiny spreadsheet | $150 | Submitted — result due 24 Dec 2026 | `node tiny-spreadsheet/main.ts` |
| [Tiny Checkers](tiny-checkers/) | Tiny checkers | $250 (top 10) | Submitted | `python3 tiny-checkers/main.py` (engine — plays via the make.fun harness, needs `MAKEFUN_ENV_URL`) |

## Notes

- The five web games (`wordmaze`, `neon-harbour-gp`, `emberfall`,
  `neon-void`, `goldenhour-garden`) are plain HTML/CSS/JS — no build
  step, no network requests, no libraries except what is vendored
  inside each folder. Open `game/index.html` in a desktop browser.
- `main.ts` in each folder is the make.fun entrypoint that hands the
  game to the judge; `vendor/makefun-game.ts` is make.fun's own
  dossier helper.
- `cube-solver`, `nonogram-solver` and `tiny-spreadsheet` are
  command-line programs, not games with a UI — see each folder's
  README for how they run.
- Nothing here contains claim codes, API keys, or credentials. Those
  live outside this repo and are never published.
- Each game folder keeps its original MIT `LICENSE` and its own
  README with the full description.
