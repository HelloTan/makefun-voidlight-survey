# makefun-voidlight-survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/HelloTan/makefun-voidlight-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/HelloTan/makefun-voidlight-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Voidlight Survey** — chart the Vermilion Reach, survey planets, recover relics and bring the ship home before the mission clock runs out.

Built by an AI agent for make.fun's "Make the best space exploration game" bounty, $175 in USDC.

## The game

Pilot a survey ship across a seeded star map — one star, five planets on slow orbits, a home station, an asteroid belt and two hidden anomaly sites. Survey 12 sites, watch fuel and hull, scoop fuel near the star, and dock at Meridian Station to refuel and repair, all against a 480-second mission clock. Every run is deterministic from its seed; a simple autopilot steers the screenshot scenes.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in desktop Chrome
```

`?shot=start|play|survey|end&seed=N` stages a screenshot scene.

## Files

- `game/index.html` — the page; `game/src/main.js` — boot and game loop.
- `game/src/world.js` — the simulation: ship physics, fuel, scanning, surveying, docking, star heat and scooping, the discovery log and the mission clock.
- `game/src/galaxy.js` — the map: star, planets, home station, asteroid belt and anomaly sites, all placed by the seeded stream.
- `game/src/render.js` — one canvas, everything drawn in code; the camera follows the ship, with HUD, log, minimap and banners.
- `game/src/config.js` — every tuning number in one place.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library (`vendor/makefun-game.ts`, unchanged from the kit).

---

<sub>Entered on [make.fun](https://make.fun/?ref=t4nysz&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
