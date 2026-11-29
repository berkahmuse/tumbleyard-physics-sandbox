# TUMBLEYARD — Junkyard Physics Sandbox

[![make.fun competition](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/berkahmuse/tumbleyard-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/berkahmuse/tumbleyard-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A complete, original 2D physics sandbox game for the [make.fun best physics sandbox game competition](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300). Build contraptions from parts in a junkyard, then break them — on purpose.

## Play it

```sh
node serve.ts --port 8081
# open http://localhost:8081
```

No build step, no network requests: `game/` is plain static files.

## What it is

- **A from-scratch rigid-body engine** (`game/src/physics.js`): circles and convex polygons, SAT collision, sequential-impulse solver, spring / rope / weld joints, gravity wells, wind, sleeping piles.
- **12 build tools**: grab, ball, crate, plank, wheel, spring, rope, weld, pin, bomb, gravity well, erase — plus 4 materials (wood, metal, rubber, stone) that change density, bounce and grip.
- **3 challenges with stars**: Topple the Tower, Bridge the Gap, Bucket Drop — plus a free-play yard with a catapult, seesaw and trampoline.
- **Feel**: impact particles, screen shake, synthesised WebAudio thuds/pops/fanfares (no audio files), ghost placement previews, pause/step, gravity and time-scale sliders.
- **Deterministic staged shots**: `?shot=cover|bridge|bucket|yard&seed=…` rebuilds a scene from a seed and advances the simulation to a fixed frame, so every screenshot is reproducible.

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/*.js`, one job per file)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — 4 real renders of the game's own code, taken in headless Chrome

## License

MIT
