# Nusantara Skies — Penerbangan Kepulauan

[![Competition](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/irfanirawan1108-spec/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/irfanirawan1108-spec/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

Entry for the [make.fun](https://make.fun/bounty/best-flight-game-20261126-0057) competition **"Make the best flight game"**.

## The game

**Nusantara Skies** is a complete 3D flight game that runs offline in a desktop browser from its own static files. You fly the **Elang Laut**, a twin-float seaplane, over a procedurally built tropical archipelago: six islands, open sea, drifting clouds, palm beaches, and a runway on Pulau Elang.

- **Chase view** with a speed-sensitive camera (drag the mouse to look around)
- **HUD instruments, lit**: altitude (ft), speed (kt), vertical speed, heading with compass tape, artificial horizon, fuel and throttle bars, score and mission timer
- **Three missions**: Ring Run Kepulauan (6 rings against the clock), Pendaratan Pulau (take off, fly a circuit, land soft on the runway), and Kurir Kepulauan (4 rings + landing before the fuel runs out)
- **Real flying decisions**: throttle and turn discipline, stall warnings, fuel burn, hard-landing and hillside crashes, sea ditchings, and a landing-quality score
- **Synthesised sound**: engine hum, wind and chimes made with WebAudio — no audio files, no network

## Run

Serve the `game/` folder with any static server and open it in desktop Chrome:

```sh
cd game
python3 -m http.server 8123
# open http://localhost:8123/
```

Or with Node:

```sh
npx serve game
```

No build step, no network requests: every file the game loads lives under `game/` (Three.js is vendored as `game/vendor/three.module.min.js`).

## Controls

| Key | Action |
| --- | --- |
| W / S | Throttle up / down |
| ← / → (or A / D) | Bank left / right |
| ↑ / ↓ | Climb / descend |
| Space | Brake (on the ground) |
| Mouse drag | Look around |
| M | Mute · R restart · P pause |

## Layout

- `game/index.html` — page, HUD styling, import map
- `game/src/main.js` — renderer, chase camera, game loop
- `game/src/config.js` — tuning numbers and mission definitions
- `game/src/noise.js` — seeded noise for the terrain
- `game/src/world.js` — islands, sea, sky, runway, rings, palms
- `game/src/plane.js` — the Elang Laut mesh and flight model
- `game/src/input.js` — keyboard and mouse
- `game/src/hud.js` — instruments and menus
- `game/src/missions.js` — mission rules and scoring
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/shots.js` — deterministic staging for the screenshots
- `game/vendor/three.module.min.js` — vendored Three.js
- `main.ts` — entry program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — 3 renders of the game itself (start, flight, landing)

## License

MIT — see [LICENSE](LICENSE).
