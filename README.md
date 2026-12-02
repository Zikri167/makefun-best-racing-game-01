# AURORA GP — Solstice Circuit

[![make.fun competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/Zikri167/makefun-best-racing-game-01/rank.svg)](https://make.fun/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/Zikri167/makefun-best-racing-game-01/reward.svg)](https://make.fun/best-racing-game-20261202-2000)

A top-down 2D circuit racing game in a single web page. Eight cars — you plus seven named
rivals — race three laps of the Solstice Circuit at dusk: a fast eastern sweep, a northern
hairpin that rewards braking early, an S-chicane, and glowing boost pads on the straights.
The camera follows your car, the minimap always shows the whole circuit, and the finish line
only counts when every checkpoint on the lap has been passed in order.

## How to play

- **W / ↑** — accelerate
- **S / ↓** — brake and reverse
- **A D / ← →** — steer
- **Space / Shift** — handbrake: hold it into a corner to drift, with smoke and skid marks
- **Mouse hold** — steer toward the pointer (buttons are clickable too)
- **Enter** — start · **P** — pause · **R** — restart after the finish · **M** — mute

Stay on the asphalt: grass slows you hard. Drive over the cyan pads for a burst of boost.
Watch the lap counter, your position and the minimap, and bring it home in three laps.

## Run locally

Serve the game folder and open the printed address:

    node serve.ts

Build the entry dossier the way the grader does:

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

The game itself is plain static files under `game/` — `index.html` plus ES modules in
`game/src/`, drawn entirely with canvas 2D and WebAudio, with no network requests and no
external assets. Screenshots live in `screenshots/`; `shots.json` lists the deterministic
scenes they were taken from.

## Layout

- `game/src/config.js` — every tunable number: physics, drivers, colours
- `game/src/track.js` — the circuit spline, checkpoints, boost pads, grid
- `game/src/car.js` — car physics: grip, drift, grass, boost
- `game/src/ai.js` — rival drivers: racing line, braking zones, overtaking
- `game/src/race.js` — countdown, laps, positions, results
- `game/src/render.js` — the dusk world, road, cars and effects
- `game/src/hud.js` — lap, position, speed, standings, minimap
- `game/src/screens.js` — title, pause and finish screens
- `game/src/shots.js` — the four deterministic screenshot scenes
- `game/src/main.js` — boot and the fixed-timestep loop
