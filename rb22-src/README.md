# RB22 · Northern Forest Ring (source)

Fan-made, unofficial add-on mode for **severny-les**: a speculative 2026-regulation
Red Bull-style F1 car on a snowy night circuit. Everything (car mesh, circuit,
scenery, livery, engine sound) is generated procedurally in code — no licensed 3D
models, textures or liveries are used.

The build output is the single self-contained file **`../rb22.html`** (three.js and
the game code are inlined, so it opens by double-click on `file://` with no server
and no internet connection). The original game files (`minus-34.html`, `index.html`,
`wheel-beta.html`) are not modified.

## Play

Open `rb22.html` in a recent desktop or mobile browser (WebGL2).

| Action | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- |
| Throttle | `W` / `↑` | RT or A | GAS |
| Brake / reverse (hold at standstill) | `S` / `↓` | LT | BRAKE |
| Steer | `A` `D` / `←` `→` | Left stick | ◀ ▶ |
| Shift up / down (manual gearbox) | `E` / `Q` | RB / LB | SHIFT (tap / long-press) |
| Camera (cockpit · T-cam · chase) | `C` | Y | CAM |
| Reset to track (invalidates the lap) | `R` | B | RST |
| Pause | `P` / `Esc` | Start | – |
| Toggle gearbox mode | `M` | X | – |
| Mute | `U` | – | – |
| Show/hide control hints | `H` | – | – |

* Five red start lights, then lights out — the lap timer starts at the line.
* The snow strip beyond the kerbs has very little grip and strong drag; the
  barriers are solid.
* Active aero opens on full throttle on straights above ~165 km/h and closes on
  braking or steering; it shows on the dash, the wheel display and the rear wing.
* Best lap is stored in `localStorage` on this device only (unranked / local —
  nothing is sent anywhere).

## Build

```powershell
cd rb22-src
npm install
npm run build        # -> ../rb22.html
```

Other scripts:

```powershell
npm run physics      # Node benchmark of the physics model (no browser)
npm run layout       # prints circuit stats, writes tools/layout.svg
npm run dev          # esbuild watch for the dev car viewer + rebuild rb22.html
node tools/game-test.mjs      # headless Edge/Chromium screenshots -> dev/shots
node tools/logic-test.mjs     # headless functional test (race flow, lap, wall, snow, reverse, manual)
node tools/mobile-test.mjs    # touch / small-screen smoke test
```

The test tools use `playwright-core` with the locally installed Microsoft Edge
(`RB22_BROWSER` env var overrides the executable path).

## Source map

| File | Purpose |
| --- | --- |
| `src/physics.js` | Pure-JS arcade-sim F1 model: 798 kg, 750 kW + ERS taper, aero downforce/drag with active aero, Pacejka-style lateral grip, combined-slip friction ellipse, load transfer, 8-speed auto/manual gearbox, snow surface hook. |
| `src/track-data.js` | Circuit control points, Catmull-Rom sampling (1400 samples, ~2.82 km), curvature, kerb/run-off flags, spatial query grid. |
| `src/track-mesh.js` | Asphalt ribbon, edge lines, kerbs, barrier walls, snow banks, start line, grid slots, start gantry with lights, billboards. |
| `src/scenery.js` | Sky dome, stars, moon, distant peaks, instanced snowy pines (~1750), floodlight masts with moving point-light pool, falling snow. |
| `src/car-model.js` | Procedural RB22-style car: lofted monocoque/nose/engine cover, sidepods, floor/diffuser, front wing, active-aero rear wing, halo, cockpit, driver, steering wheel with live LCD + shift LEDs, 18" wheels with real steering/spin/brake glow. |
| `src/env.js` | Night PMREM environment for paint reflections + renderer factory. |
| `src/audio.js` | Procedural WebAudio: V6 hybrid engine, MGU-K whine, turbo, wind, tyre scrub, snow rumble, shift pops, start-light beeps. |
| `src/input.js` | Keyboard + Gamepad API + on-screen touch buttons. |
| `src/hud.js` | DOM HUD (lap timing, dash, RPM, minimap), start lights, banners, menus. |
| `src/main.js` | Boot, scene assembly, race flow (menu → grid countdown → race → pause), fixed-step loop, cameras, walls, lap timing, reset. |
| `template.html` | Markup, CSS and the inline-script placeholder filled by the build. |
| `dev/viewer.*` | Dev-only orbit preset viewer for the car model (`tools/viewer-shot.mjs`). |

## Tuning quick reference

* Car / physics feel: `CAR` in `src/physics.js` (`assist` is exposed in the menu,
  `steerLockHigh`, `mu`, `claNormal`, `power`…).
* Circuit shape: `TRACK_POINTS` in `src/track-data.js`, then `npm run layout`.
* Car geometry / livery: `buildCar` in `src/car-model.js`.
* Snow grip & drag: `surfaceAt` in `src/main.js`.

## License / disclaimer

Unofficial, non-commercial fan project. Not affiliated with, sponsored by or
endorsed by Red Bull GmbH, Oracle Red Bull Racing, Formula 1 or any team.
"RB22" here is a speculative fan design generated procedurally. The host
project's license and contribution rules (see `../README.md`, `../CONTRIBUTING.md`,
`../THIRD_PARTY.md`, `../LICENSE`) still apply to this fork.
