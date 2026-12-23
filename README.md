# last-post-grand-prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Spride521/last-post-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Spride521/last-post-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Last Post Grand Prix** — eight clockwork mail karts race three laps around a midnight sorting office for the last dispatch. You start eighth on the grid, behind seven rivals with readable habits (late apexes, early braking, pickup hunting, inside guarding). Hold SHIFT through a bend to drift: sparks turn gold, then cyan, and releasing fires the matching boost. Floating envelopes deal four postal items — **Express** twin-fan comeback boost, **Stamp Roller** with a flashing telegraphed path, **Glue Pot** hazard, and **Wax Seal** shield — drawn with comeback weighting so the back of the pack can fight back. A torn-envelope sign hides a mailbag chute that cuts the sorter chicane if you carry boost through it. Eight ordered checkpoints keep laps honest, hits spin you exactly once, and the HUD shows position, lap, circuit map, held item, speed and both drift pips. Plain canvas 2D, no libraries, no network; synthesized sound.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080 in desktop Chrome
# controls: W A S D / arrows drive, SHIFT drift, SPACE item,
# mouse hold left/right to steer and click for item, R reset, P pause, M mute
```

## Source layout

- `game/index.html` — launch page and controls
- `game/race.js` — race state machine, input, collisions, particles, sound
- `game/track.js` — spline circuit, checkpoint gates, shortcut chute, grid
- `game/kart.js` — handling, drift tiers, boosts, single-spin hits, laps
- `game/rivals.js` — seven AI rivals and their habits
- `game/items.js` — envelope pickups and the four postal items
- `game/camera.js` — elevated chase camera and projection
- `game/paint.js` — world art: road, scenery, karts, finish arch
- `game/hud.js` — position/lap, minimap, item box, speed/drift pips, results
- `main.ts` — copies `game/` and `screenshots/` to the output and writes the dossier

---

<sub>Entered on [make.fun](https://make.fun/?ref=0k11x8a9&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
