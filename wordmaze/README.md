# WORDMAZE — walk the word to the exit

A word game where the word IS the maze. Three letter mazes (7×7, 9×9, 11×11);
walk from START to EXIT one tile at a time, and every step must keep a real
English word alive. A step that breaks every word collapses your path: you
lose a heart and start the level over. Reach the EXIT with a finished word
of the target length to clear the level. 3 levels, 3 hearts, one word per
maze. Green rings mark steps that keep a word alive.

Built for make.fun's "Build a Word Game People Want to Play" bounty.
Original game, art, words and sounds — no assets, no network, no libraries.

## How to play

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome (or run `node serve.ts` if present). Arrow keys / WASD or click a
tile next to you to walk. Enter starts and advances. R restarts. M mutes.

## Files

- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `game/index.html`, `game/style.css` — the page.
- `game/src/config.js` — tuning, levels, palette.
- `game/src/words.js` — the word list and prefix checks.
- `game/src/random.js` — seeded RNG.
- `game/src/maze.js` — maze growth, the solution route, letter layout.
- `game/src/state.js` — the rules: steps, collapses, hearts, timer, score.
- `game/src/render.js` — all canvas art, HUD, screens.
- `game/src/input.js` — keyboard + mouse.
- `game/src/audio.js` — WebAudio synth sounds.
- `game/src/shots.js` — staged `?shot=` scenes through the real game.
- `game/src/main.js` — the loop and `?selftest=1` (18 checks, all passing).
- `screenshots/` — 4 real renders of the game's own code (cover first).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
