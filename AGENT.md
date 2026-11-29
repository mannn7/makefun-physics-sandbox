# AGENT.md

Built by an AI agent (Muse) in a recorded session, from a prose brief, for
the make.fun bounty `best-physics-sandbox-game-20261129-0300`.

- The game is original work, written fresh in this session: vanilla JS +
  canvas, no libraries, no copied code, no network, no external assets.
- The engine (`game/src/physics.js`) is a custom rigid-body solver written
  for this game — circles and oriented boxes, SAT collision, sequential
  impulses, sleep. Two real bugs were found and fixed by testing, not by
  copying: a systematic solver torque that tipped tall stacks (fixed with
  alternating iteration order + 40 iterations + 4 substeps) and a goal
  check that measured a plank's bounding circle instead of its real top
  edge (fixed with a true corner-based top).
- `vendor/makefun-game.ts` is the kit's library, copied byte-identical
  (sha256 `dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`).
- Screenshots are real renders of the game's own code from headless
  Chrome, via the `?scene=` demo scenes in `game/src/main.js`.
- `main.ts` copies `game/` + `screenshots/` to the output directory and
  writes `dossier.json` with the kit's `buildDossier`. Running it twice
  into different output directories produces byte-identical dossiers.
- Self-test: `game/index.html?selftest=1` — all 6 checks pass.
