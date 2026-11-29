# TUMBLEWORKS — a 2D physics sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/mannn7/makefun-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/mannn7/makefun-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox that runs entirely offline in a desktop browser.
Build towers from boxes, planks, balls and wheels, knock them down with
bombs and quakes, and try to stack a structure tall enough to touch the
golden star line.

## How to play

Open `game/index.html` in a browser (or serve the `game/` folder with any
static server). No network, no install, no assets to download.

- **Build:** pick a tool — Box (1), Ball (2), Plank (3), Wheel (4) — then
  click the canvas to drop the part. The mouse wheel rotates the ghost
  preview before you place it.
- **Goal:** stack parts into a tower that reaches the **golden star line**.
  A structure that stays above the line, nearly still, for half a second
  wins — flying debris does not count.
- **Break it:** Bomb (5) detonates where you click, Quake (Q) shakes the
  ground, Grab (6) drags parts around with a spring, Erase (7) removes
  parts. Gravity and wind sliders live in the toolbar.
- **Presets:** Tower, Bridge, Dominoes and Pyramid (P cycles them), so
  there is always something to build on — or to knock down.
- **Keys:** 1–7 tools · Space pause · Q quake · R clear · P next preset.

## How it works

- `game/src/physics.js` — a custom rigid-body engine: circles and
  oriented boxes, SAT collision with two-point face contacts, sequential
  impulses (normal + Coulomb friction), Baumgarte correction, fixed
  1/60 s steps with 4 substeps and 40 solver iterations, and a sleep
  system that freezes settled stacks so tall towers stand.
- `game/src/world.js` — spawning, presets, the star-line goal and scoring.
- `game/src/render.js` — canvas drawing: sky, grid, star line, bodies,
  ghost preview, particles, goal banner.
- `game/src/input.js` — mouse, keyboard and toolbar input.
- `game/src/main.js` — the fixed-step loop and the `?scene=` demo scenes
  used for the screenshots.
- `game/src/rng.js` — a seeded RNG, so every scene is deterministic.

The game is vanilla JavaScript on a single canvas — no libraries, no
network calls, no external assets. `main.ts` (repo root) copies `game/`
and `screenshots/` to the output directory and writes `dossier.json`
with the kit's `buildDossier` from `vendor/makefun-game.ts`.

## Screenshots

Rendered from the game itself in headless Chrome (real play, not mockups):

1. `1-cover.png` — the playground: preset tower standing, balls and
   wheels in motion, build toolbar on top.
2. `2-collapse.png` — the tower mid-collapse after a bomb.
3. `3-build.png` — a structure half-built, plank ghost mid-placement.
4. `4-goal.png` — a 10-level tower crossing the star line, GOAL REACHED.

## Self-test

`game/index.html?selftest=1` runs six checks in the page (physics moves
a stack, a stack stands, a bomb throws a body, the goal triggers, gravity
drops a body, erase removes one) and reports PASS in the title.

## License

MIT — see [LICENSE](LICENSE).
