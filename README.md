# Lantern GP — Night Market Kart

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/taozhupipi/makefun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/taozhupipi/makefun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original kart racer built for the [make.fun best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
Race seven rivals — Momo, Bao, Pip, Suki, Taro, Nori and Zaza — for three laps around a
lantern-lit night-market circuit: market stalls, a canal pond with a pagoda island,
strings of glowing lanterns overhead, and a cobbled shortcut alley that rewards nerve.

![Starting grid under the Lantern GP arch](screenshots/1-start.jpg)

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and visit
http://localhost:8080). No build step, no network: everything is plain static files.

| Action | Keys | Mouse |
| --- | --- | --- |
| Drive | Arrow keys / WASD | Hold the on-screen ◀ ▶ ▲ ▼ buttons |
| Drift | Hold **Shift** while steering, release for a mini-turbo | Hold DRIFT |
| Use item | **Space** | Click ITEM |
| Pause | **P** / Esc | — |
| Help | **H** | — |
| Mute | **M** | — |
| Restart | **R** | Click on the results screen |

Tips:

- Press the throttle in the last beat of the countdown for a **perfect-start boost**.
- Drift through the hairpins: white sparks, then cyan, then gold — release at cyan or
  better to fire the mini-turbo.
- Glowing **gift boxes** grant items. Trailing racers draw stronger ones, so comebacks
  are always on: Rocket Lantern and Triple Rockets (boosts), Bubble Shield (blocks one
  hit), Firecracker (drop it behind you), Sticky Syrup (slows the kart ahead) and the
  rare Golden Koi (fast and untouchable).
- Cyan **boost pads** fling you forward; one hides inside the shortcut alley.
- The **shortcut alley** west of the infield kink is shorter but cobbled and narrow.
- Running wide onto the festival plaza slows you down; the lantern fence keeps you in.

First across the finish line after three laps wins the Lantern Cup. Your best race time
is saved in the browser.

## Screenshots

| Mid-race drift past the canal | Shortcut alley item chaos | Finish and results |
| --- | --- | --- |
| ![Lap 2, drifting with a Rocket Lantern](screenshots/2-play.jpg) | ![Final lap in the shortcut alley](screenshots/3-items.jpg) | ![Winning the Lantern Cup](screenshots/4-end.jpg) |

Screenshots are real renders of the game staged with `?shot=start|play|items|end&seed=1`
(see `shots.json`).

## Layout

- `game/` — the static game: `index.html` plus ES modules in `game/src/`
  (`track.js` circuit, `race.js` simulation, `render.js` painting, `audio.js`
  synthesized WebAudio sound, `input.js`, `shots.js`, `main.js`).
- `main.ts` — hand-in program (Node 22, standard library only): copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json` via
  `vendor/makefun-game.ts` (the kit's library, unchanged).
- `test.mjs` — logic self-test: `node test.mjs`.
- `serve.ts` — tiny local static server for playing the game.

## License

MIT — see [LICENSE](LICENSE).
