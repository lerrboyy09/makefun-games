# NEON VOID — Last Coin at the Midnight Arcade

A complete arcade game for make.fun's "Make the best arcade game" bounty.
One screen, one cabinet, one last coin: pilot the lone ship in a neon
void at 2 AM, chain kills into a x16 combo, fill the FEVER bar for double
points, and survive the Warden every 5th wave. Three lives. No continue.

## Play it

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No network request, no build step, no assets to download:
every sprite is drawn on canvas and every sound is synthesised with
WebAudio.

- **Move:** WASD or arrow keys
- **Aim:** mouse
- **Fire:** click or Space (hold)
- **Dash:** Shift (brief invulnerability, cooldown)
- **Pause:** P — **Restart:** R — **Start:** Enter or click

## The game

- **12 enemy types**, each with its own movement pattern, colour and
  score value: Drifter, Weaver, Splitter, Dasher, Sniper, Spinner,
  Mine-Layer, Shield-Bearer, Kamikaze, Orbiter, Twin — and the Warden
  boss, with three attack phases, every 5th wave.
- **Combo multiplier x1–x16:** every 8 kills without a break doubles it;
  taking a hit resets it to x1 and costs a life. That is the reason
  every death is clear.
- **FEVER:** 40 kills fill the bar, then 10 seconds of double points
  with the whole cabinet flashing gold.
- **Graze:** an enemy bullet passing within a hair of the ship pays
  +25 and a flicker of slow motion.
- **6 power-ups:** Spread Shot, Rapid Fire, Shield, Magnet, Slow-Mo,
  and the rare Extra Life.
- **High-score table:** the top 8 runs glow on the game-over screen; a
  new record is highlighted in gold.
- **HUD:** score at the top, lives (and credits) in the top-left corner,
  wave number at the top right, combo and FEVER bar under the score.

## Files

- `main.ts` — the hand-in program (Node 22): copies `game/` and
  `screenshots/` to `/output` and writes `/output/dossier.json`.
- `vendor/makefun-game.ts` — the kit's library, unchanged.
- `game/` — the playable game as static files (`index.html` plus
  `src/` modules, one job each).
- `screenshots/` — 4 real renders of the game's own code, staged with
  `?shot=` scenes that play the real simulation forward.
- `shots.json` — the four staged scenes and their seeds.

## Self-test

Open `game/index.html?selftest=1` in a browser: the rules run
headlessly (movement, firing, combo, hit, wave advance, boss spawn,
power-ups, FEVER doubling, game over, high-score table, restart) and
the page title reports `SELFTEST n/n PASS`.
