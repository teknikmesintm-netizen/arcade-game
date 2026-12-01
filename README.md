# arcade-game

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/teknikmesintm-netizen/arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/teknikmesintm-netizen/arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

STARWARDEN — neon arena shooter for make.fun — waves, combo, power-ups; complete HTML5 game.

## Run it

```sh
cd game
python3 -m http.server 8080
```

Then open http://localhost:8080/ in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=f6fm4cn3&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>

---

# Starwarden — Defend the Aether Core

A complete arcade game in vanilla JavaScript (ES modules, canvas 2D, no
libraries, no network, plays offline). Voidspawn spiral in from the edges
toward the Aether Core at the centre of the field. Every one that reaches
the Core — or rams your ship — costs one of three Core integrity. Lose all
three and the Core falls.

## How to play

- **Move:** WASD or the arrow keys.
- **Aim:** the mouse. Your ship fires on its own toward the cursor.
- **Pause:** P or Esc. **Mute:** M.
- **Start / restart:** Space or click.

## The rules

- **Enemies.** Drifters drift (1 hp, 50 pts), Weavers weave (2 hp, 100 pts),
  Divers hunt your ship when close (1 hp, 150 pts), Elites are slow and
  tough (6 hp, 300 pts) and shoot aimed bullets at you. An Elite killed
  splits into two Drifters. Enemy speed grows 4% per wave.
- **Waves.** Wave N sends 6 + 3 × (N − 1) voidspawn, spawning faster each
  wave. Clearing a wave pays a bonus of 250 × the wave number.
- **Combo.** Each kill within 3 seconds raises your multiplier by ×0.1, up
  to ×5.0. Losing an integrity resets it.
- **Graze.** An enemy bullet passing within 48 px without hitting pays +25.
- **Power-ups** (13% drop from kills, falling down the field): **S** spread
  shot, **R** rapid fire, **H** shield (blocks one hit), **B** nova bomb —
  detonates, clears the screen, half points per enemy. Timed ones last 12 s.

## What the screen shows

Score top-left (with your best below it), wave top-centre, Core integrity
as three gold diamond pips top-right, timed power-ups as labelled bars
bottom-left, and a controls hint for the first 8 seconds. The title screen
explains the game over a live backdrop of drifting voidspawn; the game-over
screen shows the final score, the best score and the wave reached. The best
score is kept in your browser (localStorage, key `starwarden.best`).

## How to run it

No build step, no libraries, no network. Serve `game/` with any static
server and open `index.html`:

```sh
cd game
python3 -m http.server 8080
```

then open http://localhost:8080/ in a desktop browser. The same seed
always plays the same game: `?seed=1` fixes the spawns.

## Screenshots

The four screenshots in `screenshots/` are staged scenes, not live play:
each is a real render of the game's own code, simulated forward from a
fresh world with an autopilot (see `game/src/shots.js`). `shots.json` maps
each file to the URL query that stages it:

- `1-cover.jpg` — `?shot=cover&seed=1` (liveliest moment of wave 3)
- `2-play.jpg` — `?shot=play&seed=1` (liveliest moment of wave 2)
- `3-swarm.jpg` — `?shot=swarm&seed=1` (liveliest moment of wave 5)
- `4-over.jpg` — `?shot=over&seed=1` (a reckless run until the Core falls)

## Layout

- `game/index.html` — the page: canvas, crosshair cursor, live status line.
- `game/src/config.js` — every tuning number and colour.
- `game/src/random.js` — seeded RNG (mulberry32).
- `game/src/input.js` — keyboard and mouse.
- `game/src/world.js` — rules and state, no drawing, no browser.
- `game/src/render.js` — drawing only.
- `game/src/audio.js` — synthesised WebAudio blips.
- `game/src/shots.js` — screenshot staging (autopilots, best-frame search).
- `game/src/main.js` — boot and the one loop.
- `main.ts` — copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the kit's `vendor/makefun-game.ts`.
