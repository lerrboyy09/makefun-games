# GOLDENHOUR GARDEN — Rooftop Plot 7

A complete gardening game for the make.fun bounty
**"Make the best gardening game"** (`best-gardening-game-20261201-2200`).

One place (Rooftop Plot 7, a city rooftop garden), one mood (golden-hour
calm — slow light, tired hands, one perfect harvest), one visual style
(warm watercolour dusk: amber sun, teal shadows, hand-drawn canvas art).

## How it plays

Tend a 6×4 plot grid through a 7-day season. Click a bed to till, plant,
water or harvest; drag the watering can across beds. Each crop has water,
sun and growth stages (seed → sprout → bud → bloom → ripe). Water drains
in the sun, rain refills it; harvest at peak ripeness for full coins, too
late and the crop wilts. Coins buy seeds and tools at the market stall;
the season ends on day 7 with the harvest festival score.

- **12 crops** (tomato, carrot, pumpkin, sunflower, strawberry, lavender,
  chilli, sweetcorn, lettuce, blueberry, rose, moonmelon), each with its own
  grow time, water need, sun need, sell price and a special trait
  (sunflowers shade neighbours, lavender repels aphids, moonmelon only
  blooms at night).
- **Pests** (aphids, slugs, crows) arrive on a visible schedule — click
  them away or lose the bed.
- **Weather** (sun, cloud, rain, heatwave) changes daily and is shown on
  the 7-day calendar strip from day one.
- **Tools** (scarecrow, compost bin, beehive) change the garden itself.
- **Goal:** day 7 harvest festival — score from coins earned, crops
  harvested, blooms triggered, pests stopped and beds kept alive. A
  perfect season earns the GOLDEN THUMB ribbon.

## Controls

Mouse: click beds, market packets, tools. Keys 1–4 select tools,
N next day, R restart, M mute, B seeds. Drag with the watering can
selected to water a row of beds.

## Play it

Serve `game/` with any static server (for example `node serve.ts`) and
open it in desktop Chrome. `?shot=cover|plant|pest|end` stages the four
screenshot scenes through the real simulation; `?selftest=1` runs the
built-in rule checks and prints the verdict.

## Hand-in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and
writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts`.
All art and sound is original, drawn and synthesised in code — no assets,
no network requests.

## License

MIT — see LICENSE.
