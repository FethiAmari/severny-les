# RB22 cockpit reskin, Monza golden-hour sprint & Drift Park for −34° (source & build)

Fan-made, unofficial reskins of **severny-les**. The build output
`../rb22.html` is the original game (`../minus-34.html`) with a Red Bull RB22
F1 car injected into the cockpit of the winter engine. The original files
(`minus-34.html`, `index.html`, `minus-34` assets) are not modified, and the
world, physics, HUD, menus and leaderboard rules are unchanged — the car is
visual only.

A second output, `../monza.html`, reuses the same winter engine and RB22
cockpit for a 3-lap, 5.79 km Monza-style circuit at golden hour on dry tarmac
(see [Monza golden-hour sprint](#monza-golden-hour-sprint-monzahtml) below).

A third output, `../drift.html`, uses the same winter engine with the original
BMW saloon and cockpit (no RB22 reskin) for a 3-lap, 2.61 km procedural drift
circuit in dry daylight, plus an endless **Free drift** session (see
[Drift Park · Severny](#drift-park--severny-drifthtml) below).

## Model credit / license

The 3D model is **"2026 Redbull RB22"** by **Dave Love SketchFab**
(<https://sketchfab.com/3d-models/2026-redbull-rb22-0a3d24a58e0549d591a5a48c22eec383>),
licensed under **CC-BY-4.0** (<https://creativecommons.org/licenses/by/4.0/>).
The full notice is in [`assets/license.txt`](assets/license.txt); the same
credit is shown on the game's title screen.

Changes made to the model: packed into a single GLB with recompressed textures
(`tools/make_glb.py`); in the game its materials are tuned for the game's night
lighting (environment reflections, softened chrome, dark mirror glass/rear-view
glass), the steering wheel rotates with the steering input, and the LCD / shift
LEDs / ERS strip are driven by the live car state.

## Build

```powershell
cd rb22-src
npm install
npm run build        # -> ../rb22.html (reads ../minus-34.html)
```

Requirements: Node 18+, `../minus-34.html` next to this folder, and the two
files in `assets/`:

| File | Purpose |
| --- | --- |
| `assets/rb22.glb` | RB22 model, textures embedded (~18 MB). Ready to use. |
| `assets/gltf-loader.bundle.js` | three.js `GLTFLoader` bundled against the game's own three namespace. Regenerate with `node tools/build-gltf-bundle.mjs` (needs `three`). |

`npm run build` runs `tools/build-reskin.mjs`, which:

1. inserts the GLTF loader bundle and `src-reskin/rb22-reskin.js` before the
   game's main script (the model itself is external, see Light build);
2. applies a small set of text patches **only inside `mountWinter`**:
   * `buildInterior()` returns the RB22 rig built by `__rb22BuildInterior`;
   * disables the sedan-only cockpit overlays (`belowDash`, bonnet blur, glass film);
   * moves the cockpit camera to the RB22 eye point (`0, 0.86, −0.24`) with an F1
     base pitch and a wider lens, plus RB22-specific mirror-inspection and crash poses;
   * replaces the closed-window FX block with an open-cockpit motion smear;
   * makes the motion-blur proxy list lazy, because the GLB loads asynchronously.

The build asserts every patch matches exactly once and fails loudly otherwise.

## Light build (external model)

The pages no longer inline the RB22 model as base64 (~25 MB per page).
`npm run shrink:glb` (`tools/shrink-glb.mjs`) decimates/quantizes the master
`assets/rb22.glb` (18.8 MB, 219,938 verts) into `../rb22.glb` at the repo root
(~5.6 MB, ~67k verts; cockpit/wheel/tyres protected, part names and bounds
preserved). Both pages `fetch("rb22.glb")` relative to the page, so the model
downloads once and caches across `rb22.html` / `monza.html` on GitHub Pages
or Vercel. Hosted only: opening a page via `file://` cannot fetch the model
and shows a load error. Regenerate after any master-model change:

```powershell
cd rb22-src
npm install
npm run shrink:glb   # -> ../rb22.glb
npm run build; npm run build:monza
```

## Monza golden-hour sprint (`../monza.html`)

```powershell
npm run build:monza   # node tools/build-monza.mjs -> ../monza.html
```

This runs the same reskin build input through `applyMonza` to produce a second
second file, `../monza.html`, from `../minus-34.html`. It keeps the
winter engine in non-endless sprint mode and replaces the winter route with a
procedural 3-lap, 5.79 km Monza-style circuit:

* **Route** (`src-reskin/monza/monza-route.mjs`): main straight, Rettifilo,
  Curva Grande, Roggia, Lesmo 1/2, Ascari, Parabolica and the start/finish
  straight, laid out in the engine's corridor space (`x = roadX(s) + offset`,
  `z = -s`). It is a corridor-space approximation built by this fork, not
  survey or GPS data. The layout is closed by wrapping the car and its tracker
  samples back to the start of the corridor at the finish line.
* **Golden hour + F1 driving** (`src-reskin/monza/monza-patches.mjs`): dry
  road shader (no puddles/rain/spray), low warm sun + hemisphere ambient in
  the world lighting, warm sky/fog, sunlit trees, driver-eye camera (lower,
  closer, more look-into-bend/roll, speed vibration, warm grade/vignette,
  fringe/edge-blur defaults), and F1 slick physics: mu ~1.65, downforce
  wheel load growing with speed^2, stiffer tyres, stronger yaw damping,
  faster speed-sensitive steering, much stronger brakes (tyre-capped) and
  an 8-speed box toward 320 km/h. Snow, wire poles and finish flags of the
  winter sprint are disabled on this route.
* **Dressing + HUD** (`src-reskin/monza/monza-world.js`): procedural red/white
  kerbs, gravel traps, grass verges, Armco, tyre barriers, catch fencing,
  grandstands, pit wall/buildings, distance boards, marshal posts, a bridge,
  Lombardy poplars and (daylight-off) floodlight masts, plus the lap/time HUD and lap-wrap flash.
  All signage is neutral/fictional — no official logos or sponsor marks are
  used.
* **Flow**: the original menu is kept with `#fireSprint` hidden and the winter
  sprint entry relabelled **Monza · Golden Hour** (5.793 km). Hold **W** to
  start; after 3 laps the normal finish screen shows the total time and stores
  the local best under `sever5793.time.*`. Online ranking and sprint guide /
  split overlays are disabled for this route.

`applyMonza` asserts that every anchor matches the expected number of times
and fails loudly otherwise.

```powershell
node tools/monza-drive.mjs m1     # headless smoke test -> dev/shots/m1-*.png
```

## Drift Park · Severny (`../drift.html`)

```powershell
npm run build:drift   # node tools/build-drift.mjs -> ../drift.html
```

This build reads `../minus-34.html` directly (it does **not** run the RB22
reskin), injects `src-reskin/drift/drift-world.js` before the main script and
applies `applyDrift` from `src-reskin/drift/drift-patches.mjs`. The original
BMW saloon, cockpit, interior and engine stay; only the route, surface,
lighting, physics, flow and scenery are replaced:

* **Route** (`src-reskin/drift/drift-route.mjs`): 2.61 km fictional drift
  circuit — start/finish straight, right sweeper, two hairpins, back straight,
  double-apex right, left hairpin, sweepers, left 90, right hairpin, fast kink
  and a gentle right back onto the straight. Laid out in the same corridor
  space (`x = roadX(s) + offset`, `z = -s`), 13.8 m wide asphalt, closed by
  wrapping the car and tracker at the finish line (`finishStation ≈ 2279.8`).
* **Dry daylight** (`drift-patches.mjs`): dry-tarmac fragment shader (coarse
  aggregate, rubber lines, red/white kerbs, painted edge lines, chequered
  start/finish bands, grass shoulders, no ruts or puddles), clear blue sky,
  warm daylight sun + hemisphere ambient, light haze, snow-free green trees,
  precipitation/flakes off and night lamps/headlights dimmed.
* **Drift physics**: looser dry tyres (mu ≈ 1.02 front / rear with 0.72 loose
  grip step), lower yaw damping, gentler lateral drag, stronger brakes,
  wider steering lock and faster rack, handbrake lock ×1.56, a 5-speed box
  toward ~190 km/h and ~340 Nm torque curve.
* **Dressing + HUD** (`drift-world.js`): procedural gantry, paddock/pit
  building and pit wall, grandstands, distance boards, Armco, tyre walls,
  catch fencing, apex cones, marshal posts, a pedestrian bridge, pines and
  (daylight-off) masts. All signage is neutral/fictional — no official logos
  or sponsor marks. HUD shows lap / current, last, best, total times, plus a
  live drift angle, score, speed and drift-time row.
* **Flow**: `#fireSprint` is hidden; **Sprint → Drift Park · Severny** starts
  the 3-lap timed run and a compact **Free drift** button below it starts an
  endless session on the same circuit (laps keep counting, the score keeps
  accumulating, and the finish screen never triggers). Online ranking, sprint
  guide and split overlays are disabled for this route. The layout, physics
  and visuals are independent of `monza.html` / `rb22.html`; no RB22 assets.

`applyDrift` asserts every anchor's exact occurrence count and fails loudly.
Note that every shared code fragment is patched at its **last** occurrence
(the winter engine copy), not the older engine earlier in the file.

```powershell
node tools/drift-drive.mjs d1              # 3-lap mode smoke test -> dev/shots/d1-*.png
node tools/drift-drive.mjs d2 --free       # Free drift mode smoke test -> dev/shots/d2-*.png
```

## Tuning

`src-reskin/rb22-reskin.js` starts with a `CFG` object (lighting, exposure,
steering gain, emissive strengths, steering pivot/axis). For quick experiments
without rebuilding, set overrides on `window.__rb22Tune` before entering a
winter run, e.g. in the console:

```js
window.__rb22Tune = { hemiIntensity: 0.45, exposureScale: 1.6, steerGain: -0.12 }
```

`window.__rb22Rig` exposes live debug info (`loaded`, `raw`, `steer`, `lcd`,
`ledMat`, `kersMat`) and a `preview(state)` helper for the dash.

## Source map

| File | Purpose |
| --- | --- |
| `src-reskin/rb22-reskin.js` | The whole reskin: night lighting + procedural PMREM environment, GLB loading, material tuning, steering pivot, live rear-view mirrors, LCD canvas (gear / speed / RPM bar / throttle / brake), shift LEDs, ERS strip, lamp-driven directional lights, title credit. |
| `tools/build-reskin.mjs` | Builds `../rb22.html` from `../minus-34.html` + the files above. |
| `tools/make_glb.py` | One-off asset prep: packs an unpacked Sketchfab glTF (not shipped) into `assets/rb22.glb` with recompressed textures. Needs Pillow. |
| `tools/gltf-entry.js`, `tools/build-gltf-bundle.mjs` | Bundle `GLTFLoader` into `assets/gltf-loader.bundle.js` (esbuild). |
| `tools/model-preview.html`, `tools/preview.mjs` | Small local HTTP viewer for `assets/rb22.glb` (used during development; screenshots in `dev/shots/`, ignored). |
| `tools/reskin-drive.mjs` | Headless Edge/Chromium smoke test: launches `rb22.html`, starts the winter sprint, drives, saves screenshots to `dev/shots/`. |
| `tools/reskin-shot.mjs` | Headless capture of the title screen (desktop + phone widths) to check the credit line. |
| `src-reskin/monza/monza-route.mjs` | Monza route data and `routeSource()`: 5793 m corridor layout, finish station, elevation, road lamps, kerbs, gravel traps, glades and pit zones. |
| `src-reskin/monza/monza-world.js` | Procedural Monza scenery (`window.__monzaDress`) and lap HUD / wrap flash (`window.__monzaHud`). |
| `src-reskin/monza/monza-patches.mjs` | `applyMonza`: patches the winter engine copy of `minus-34.html` with the Monza route, scenery, wet shader/physics, rain, lap wrap/clock and menu changes. |
| `tools/build-monza.mjs` | Builds `../monza.html` (apply reskin → inject Monza world script → `applyMonza`). |
| `tools/monza-drive.mjs` | Headless Edge smoke test for `../monza.html`: title, track picker, start and drive screenshots. |
| `src-reskin/drift/drift-route.mjs` | Drift Park route data and `routeSource()`: 2608 m corridor layout, finish station, elevation, kerbs, glades and pit zone. |
| `src-reskin/drift/drift-world.js` | Procedural Drift Park scenery (`window.__driftDress`), drift/lap HUD and wrap banner (`window.__driftHud`). |
| `src-reskin/drift/drift-patches.mjs` | `applyDrift`: patches the winter engine copy of `minus-34.html` with the drift route, dry daylight shader/lighting, drift physics, menu entries, Free drift session, lap wrap/clock and free-drift HUD state. |
| `tools/build-drift.mjs` | Builds `../drift.html` from `../minus-34.html` + `drift-world.js` + `applyDrift` (no reskin). |
| `tools/drift-drive.mjs` | Headless Edge smoke test for `../drift.html`: title, track picker (incl. Free drift), start and drive screenshots. |

```powershell
node tools/reskin-drive.mjs d1     # -> dev/shots/d1-start.png, d1-drive.png, d1-turn.png
node tools/reskin-shot.mjs t1      # -> dev/shots/t1-title.png, t1-title-mobile.png
```

The test tools use `playwright-core` with the locally installed Microsoft Edge
(software WebGL, so a run takes several minutes).

## Notes

* The car appears a few seconds after entering the winter drive while the GLB
  decodes; until then the cockpit is empty (the world and HUD are already live).
* The title screen is the original game menu and is left untouched apart from
  the small model credit line. Click **Sprint → Winter sprint** to drive the RB22.
* The summer / forest-fire engine is not reskinned.

## License / disclaimer

Unofficial, non-commercial fan project. Not affiliated with, sponsored by or
endorsed by Red Bull GmbH, Oracle Red Bull Racing, Formula 1 or any team.
"RB22" is a speculative 2026 car design by its author. The host project's
license and contribution rules (see `../README.md`, `../THIRD_PARTY.md`,
`../LICENSE`) still apply to this fork; the model is CC-BY-4.0 (see above).
