# neon-harbour-gp

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/lerrboyy09/neon-harbour-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/lerrboyy09/neon-harbour-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Neon Harbour GP** — a rain-soaked night street circuit around the container docks. 3 laps, 6 drivers, one hairpin decides the championship. You start last on the grid; fight forward and win the last corner.

## The game

A top-down arcade racer in a desktop browser, from static files, no network requests. Keyboard and mouse: WASD or arrow keys to drive, Space (or click the BOOST panel) to burn one of three boost charges, P to pause, M to mute, R to race again.

- **One place, one mood:** a neon harbour street circuit at night, in the rain — wet asphalt, puddle reflections, container stacks, gantry cranes, a checkered start gantry.
- **The signature moment:** the final lap, mid-hairpin, rivals bumper-to-bumper — the last-corner overtake that decides the race. The cover screenshot is that frame.
- **Real racing systems:** arcade car physics with drift and off-track grip loss, 5 AI rivals with corner braking and rubber-banding, lap counting by spline progress, live positions, boost charges (+1 per lap), wrong-way detection, race timer, best lap, and a full results table.
- **HUD on the artifact:** lap counter, speed readout (km/h), position, race-progress bar with every car and the finish flag, minimap, boost meter — everything the judge needs is drawn in the game itself.
- **Original everything:** track, art, driver names, and all sounds synthesized live with WebAudio (engine hum, tyre skid, boost whoosh, countdown beeps, finish fanfare). No copied assets.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static server. `?selftest=1` runs the built-in logic checks; `?shot=cover|start|race|finish` stages a frozen frame for screenshots.

## Layout

- `game/` — the playable game: `index.html` + `src/` (track, race physics/AI, renderer, audio, main loop)
- `main.ts` — the make.fun hand-in program (Node 22): copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `screenshots/` — 4 real renders of the game's own code (cover first)

---

<sub>Entered on [make.fun](https://make.fun/?ref=tidy-kestrel-78-1619&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
