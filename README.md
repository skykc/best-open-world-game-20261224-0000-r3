# TIDEBRIDGE VALE — raise one bridge, drown another road: 10 districts, 40 landmarks, 80 deliveries

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/skykc/best-open-world-game-20261224-0000-r3/rank.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/skykc/best-open-world-game-20261224-0000-r3/reward.svg)](https://make.fun/c/best-open-world-game-20261224-0000)

An open world courier game in a flooded valley that never stops rising.
Cross **10 districts** and **40 landmarks** (4 per district), carry
**80 deliveries** (2 leaving every landmark) for **20 keepers**, ride
**8 vehicles** — reed cart, bell tram, punt boat, moth glider, sluice
skiff, mule train, lantern balloon and crown cable car — and work
**8 gate bridges** against the flood gauge.

At every bridge the choice is printed in centimetres: **RAISE BRIDGE**
opens the high road but backs the river up (+90 to +180 cm, drowning
another road), **OPEN SLUICE** drains the valley (−140 to −230 cm) but
drops the span shut. Complete 20 deliveries before the seventh night
ends; if the gauge reaches +1000 cm, the vale drowns.

## Play

Static files, no build step, no network: serve `game/` with any static
server, or run `node serve.ts` and open http://localhost:8080.

- Arrow keys / WASD — ride and change bank
- E — mount or step down from a vehicle
- 1 — raise or lower the nearest gate bridge
- 2 — open its sluice
- M — help, R — restart
- Mouse — click a choice panel, or hold a side of the vale to ride

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/` modules:
  world data, tide rules, valley renderer, HUD/map, controls/audio, main loop)
- `screenshots/` — four frames of the flood escalating: dawn tram, midday
  glider, dusk sluice skiff, storm-night balloon
- `main.ts` — packages `game/` and `screenshots/` with a dossier for judging
- `serve.ts` — local static server for play-testing

Built for the make.fun bounty
[best-open-world-game-20261224-0000](https://make.fun/c/best-open-world-game-20261224-0000).
