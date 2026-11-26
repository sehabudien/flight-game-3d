# Caldera Skies 3D

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/sehabudien/flight-game-3d/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/sehabudien/flight-game-3d/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A real 3D bush-plane game for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261126-0057): one island, three legs, one bush plane. Land it.

## How to play

Serve the game (no build step, no network at runtime — three.js is vendored):

```sh
node serve.ts
# open http://localhost:8080
```

**One sortie, three legs:**

1. **Ring run** — fly through 5 glowing rings in order (the next one is gold, with an off-screen arrow and distance).
2. **Island tour** — visit 3 checkpoints: the lighthouse, the volcano rim, the town.
3. **Landing** — put it down on the marked strip on the south shore. Slow and centred scores a bonus; too fast, too hard, or off the strip ends the sortie.

**Controls:** ↑/↓ or W/S pitch, ←/→ or A/D bank and turn, Shift/Ctrl throttle, Space flaps, R restart, P pause, C cockpit view, mouse for menus.

**The plane:** "CALDERA AIR" — an orange-and-white high-wing bush plane with a spinning propeller and nav lights. Fuel drains with throttle (one tank fits one sortie; landing refuels), damage comes from hard landings and scrapes, and below minimum speed the stall warning flashes. Crash reasons are readable: TERRAIN STRIKE, DITCHED IN THE SEA, TOO FAST TO LAND, HARD LANDING, OUT OF FUEL, AIRFRAME FAILURE.

**The world:** Caldera Peak with its snow cap and smoke, a beach, a town, a striped lighthouse, palm groves, a two-tone sea with gentle waves, sky, sun and clouds — all built from three.js primitives and procedural geometry. No asset files, no network requests while playing; sounds are WebAudio blips only (engine hum, ring chime, landing thud).

## Tech

- **three.js r149** (UMD build, vendored under `game/vendor/three.min.js` — 608,081 bytes, downloaded from jsDelivr and verified).
- Plain ES modules, no build step, no bundler. Deterministic: fixed seed, `?shot=` presets freeze the world for reproducible screenshots.
- `game/src/` is split by job: `flight.js` (flight model), `world.js` (terrain/sea/sky/island), `aircraft.js` (plane mesh + propeller), `missions.js` (rings/checkpoints/landing/scoring), `hud.js` (instruments), `audio.js`, `main.js` (loop + input + states).

## Verification

A headless autopilot play-test (fixed 1/30 s steps, driving the real flight model) flies a full sortie end to end: all 5 rings, all 3 checkpoints, and a landing on the strip — **score 1274, damage 0%, touchdown at 39 m/s, 325.4 s**. Screenshots in `screenshots/` are real puppeteer renders of the game's own code (cover first: `1-fly.jpg`).

## License

MIT
