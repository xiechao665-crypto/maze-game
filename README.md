[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/xiechao665-crypto/maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/xiechao665-crypto/maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

# Lanternfall — a torch-lit maze

Carry the light down. Every level of **Lanternfall** is a fresh procedural
maze lit only by your lantern: the corridors you have walked stay dimly
remembered, the rest is dark, and the map in the corner fills in as you
explore. From level 2 the EXIT door is chained shut — fetch the brass key
first. Your oil burns down as you wander, so a wrong turn literally costs
you light; teal flasks refill the lantern, three sun shards per maze are
worth points and stars, and from level 3 the wisps hunt you by corridor —
a touch steals oil and knocks you back along your own chalk trail.

Each run is timed and counted (time, moves vs. the optimal route, shards,
oil left), scored, and graded with up to three stars. Levels grow from an
11×11 Mossgate to a braided 31×31 labyrinth, the torch shrinks, the wisps
multiply, and the palette changes with every depth: Mossgate, Emberdeep,
Frosthollow, Violet Dusk, Gilded Dark.

## How to play

Open `game/index.html` in a desktop browser — no build step, no network —
or serve it locally:

```sh
node serve.ts          # then visit http://localhost:8080
```

- **Move** — arrow keys / WASD (hold to run a corridor), swipe, the
  on-screen pad, or **click any cell** and the keeper pathfinds there.
- **Key first** — the EXIT ★ is always marked on the map; its door needs
  the brass key from level 2 on.
- **Mind the oil** — the torch radius shrinks as oil burns; grab teal
  flasks to push the dark back.
- **Hint (H)** — a golden thread shows the route to the key (or the exit),
  three times per level, for a little oil.
- **P** pause · **R** restart the level · **M** mute · **Enter** confirm.

Add `?seed=anything` to the URL to replay the same set of mazes, and
`?shot=play|start|fog|win&seed=7` renders the staged scenes used for the
screenshots in `screenshots/`.

## Features

- Procedural mazes (recursive backtracker + braiding for loops), seeded and
  reproducible, with the exit placed at the farthest reachable cell.
- Fog of war with memory: explored corridors stay dim, the minimap fills
  in as you go, and the exit beacon and key glint stay findable.
- Depth that changes the route: chained exit + key detour, burning oil,
  optional shards, hunting wisps (BFS corridor pathfinding), limited hints.
- Feel: smooth sliding movement with direction queueing, wall-bump shake
  and sound, chalk trail, particles, floating score text, win confetti,
  and fully synthesised WebAudio sound (no audio files).
- Split, single-job source files under `game/src/` — `maze.js` (generation
  and pathfinding, pure and Node-testable), `levels.js`, `render.js`,
  `input.js`, `audio.js`, `rng.js`, `main.js`.

## Handing in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see `LICENSE`.
