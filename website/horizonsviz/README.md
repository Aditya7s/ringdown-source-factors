# Horizon-merger visualisation

Standalone page: `index.html` (inline CSS, no dependencies) +
`horizonsviz.js`. Serve the parent `website/` folder (e.g.
`python -m http.server 8123`) and open `horizonsviz/index.html`. It is a
sibling of `../binary/` — same chrome layout, same URL contract, same
capture pipeline — but the scene is the horizon surfaces themselves, not
the lensed starlight around two shadows.

## Technique

WebGL ray-marching (sphere tracing) of a signed-distance field in the
fragment shader:

- The scene SDF is the polynomial smooth-min (smooth union) of two
  spheres, `smin(d1, d2, k)`. Pre-touch `k ≈ 0.08` (essentially a plain
  union, so the gap never bridges early); `k` rises to `0.42` mid-merger
  so the common horizon forms as a smooth neck, then relaxes back to
  `0.08` as the remnant becomes a single sphere (at coincidence a finite
  `k` would otherwise shrink `smin` by `k/4`). Radii morph to the
  remnant radius with a delayed `blend²` profile, so at t≈0.62 the body
  is still an elongated peanut with a visible waist, not an
  already-round blob.
- Surface shading: near-black body with a faint key light, an amber
  Fresnel rim (the photon-ring edge, `pow(1−N·V, 3)` and `pow(…, 6)`),
  and a faint latitude/longitude grid (12 longitude divisions, latitude
  lines every 30°, emphasised equator) over each surface so stretching
  through the neck is visible. The grid direction is taken from a
  smoothly weighted nearer-centre source blended toward the origin
  through the merger — so grid lines flow across the neck instead of
  tearing at a seam — in a frame co-rotating with the binary phase.
- Settling wobble: after the merger a damped oscillation
  (`exp(−Δt/0.10)·cos(2πΔt/0.075)`, Δt in timeline units) deforms the
  remnant sphere into a breathing ellipsoid in the shader plus a ±3%
  radius breath.
- Background: dim procedural starfield (three hashed star layers).
  **There is no accretion disk and no matter anywhere** — a vacuum
  binary merger has none; the only glow is the Fresnel rim and a faint
  warm light on the neck while the common horizon forms
  (`mergeGlow = sin(π·blend)`).
- Camera: slow auto-orbit that is a pure function of t
  (azimuth `0.75 + 1.05t` rad, elevation `0.44 + 0.08·sin(2πt − 0.4)`,
  distance from scene extent) plus user drag/arrow-key offsets and wheel
  zoom (all zero until the user acts). Double-click / Home resets.
- 110 sphere-tracing steps/ray, DPR capped at 2 with adaptive
  back-off, rAF paused when hidden. If WebGL is unavailable, a 2D-canvas
  schematic (projected discs with clipped lat/long grids and amber rims)
  is driven by the same `computeState(t)`.

## Sphere convention and numbers (read before quoting sizes)

Each horizon is drawn as the **area-equivalent sphere**
`r = √(A/4π)`, so `4πr² = A` by construction. Areas are the
isolated-Kerr estimates for SXS:BBH:0305 in
`website/data/area_theorem.json` (initial total mass M = 1):

| object | A (M²) | r = √(A/4π) |
|---|---:|---:|
| hole 1 | 14.768 | 1.084M |
| hole 2 | 9.668 | 0.877M |
| initial total Ai = A1+A2 | 24.437 | — |
| remnant Af | 39.222 | 1.767M |

`Af/Ai = 1.605`. More precisely `r = 1.0841 / 0.8771 / 1.7667M`.

The remnant sphere radius equals `√(r₊² + a²)` exactly, because
`Af = 4π(r₊² + a²)` in these units — it is an area-equivalent size,
**not a horizon extent in any direction**. For the real remnant
(`Mf = 0.952M`, `χf = 0.692085`): `r₊ = 1.722 Mf = 1.639M` in
total-mass units, `a = χf·Mf ≈ 0.659M` is the Kerr spin length
parameter — **not a polar radius** (a spheroid with semi-axes `r₊` and
`a` would have area 21.53M² ≠ Af; do not draw one). The true Kerr
horizon embedding has equatorial extent `2Mf = 1.904M` and polar extent
`≈1.476M`; the drawn sphere (1.7667M) discards that oblateness (and all
tidal distortion), which the on-page caption states. Surface gravity:
`κ̂(χf) ≈ 0.2096` per remnant mass (`website/data/horizons.json` grid,
linear interpolation between a = 0.69 and 0.70; analytic value 0.20961).

## Timeline (t ∈ [0,1], 24 s loop at 1×)

Centre separations in total-mass units M. Orbital phase φ(t) is
precomputed by integrating `Ω = 12·sep^-3/2` rad/s (visual scaling),
tapered to zero through the early merger and frozen by t = 0.64:
**2.86 revolutions** before the merger band (verified in Node via the
exported `computeState`/`orbitsBeforeTouch`).

| t | stage | geometry |
|---|-------|----------|
| 0.00–0.20 | Orbit | sep 7.2M → 5.8M, wide slow orbit |
| 0.20–0.35 | Inspiral | sep → 4.2M, phase accelerates |
| 0.35–0.55 | Touch | plunge, sep → 1.85M; spheres touch at sep = r1+r2 = 1.961M near t≈0.54 |
| 0.55–0.70 | Merge | centres coincide, radii morph to 1.767M, smooth neck; schematic A(t): Ai → Af |
| 0.70–1.00 | Settling | single sphere, damped wobble (visual τ = 0.10, period 0.075 in t; real τ₂₂₀ ≈ 12.33 Mf, stretched) |

- `sep(t)`: `7.2 − 3.0(t/0.35)^1.4` to t=0.35; `4.2 − 2.35((t−0.35)/0.20)^1.6`
  to t=0.55; `1.85(1−u)^1.25` through the merger; 0 afterwards.
  Centres are barycentric with the BBH:0305 mass fractions
  0.5498/0.4502.
- Schematic area: `A(t) = Ai + (Af − Ai)·smoothstep(0.55, 0.70, t)` —
  constant Ai before the merger, constant Af after, monotonic between.
  The readout labels it exactly so: *"A(t) is a schematic
  interpolation; endpoints are the isolated-Kerr estimates"*, and shows
  `A/Ai` live plus the settled `Af/Ai = 1.605`.

## URL contract (for GIF capture)

- `?t=<0..1>` — timeline position.
- `?still=1` — render **one** static frame at t (no rAF loop). Every
  shader uniform — including the auto-orbit camera (base azimuth /
  elevation / distance are pure functions of t; drag offsets are zero
  until dragged) — is a pure function of t, so stills are deterministic;
  the frame is re-rendered on scrub input, stage-jump buttons, resize,
  and camera drag.
- No parameters — autoplays and loops (with a brief fade at the loop
  point; a still at exactly t=0 is dimmed to a 25% floor, never black).
- `window.__HZ_STATS__ = {playing, t, phase, phaseKey, sep, area,
  areaRatio}` is updated every frame; `window.HorizonsViz.computeState(t)`
  (and the Node export) exposes the pure timeline.

Controls: Play/Pause (`#horizonsviz-playpause`), scrub slider
`#horizonsviz-scrub` (0–1000), stage buttons
Orbit/Inspiral/Touch/Merge/Settling/Full (`.horizonsviz-stage-btn`) and
speed select `#horizonsviz-speed` (0.5×/1×/2×), all keyboard accessible;
canvas (tabindex 0) drag/arrow-keys orbit, wheel/+− zoom, double-click
or Home resets. Back-link `← Ringdown site` → `../index.html#tab-horizons`.
`prefers-reduced-motion` → static frame at t=0.35.

## GIF capture

`capture_gifs.py` (adapted from `../binary/capture_gifs.py`): reuses an
http server already on the port (8123 → 8125 fallback; never kills a
pre-existing server), renders each t as one Edge SwiftShader still at
`?t=<t>&still=1` (per-worker profiles under the temp dir, each warmed
with a discarded capture so first-run layout variance cannot jump the
panels between frames), then crops/resizes/quantizes with Pillow.

Frame union: t = 0.02…0.98 step 0.01 (97 frames) plus half-steps of
0.005 from 0.30 to 0.90 (densifying the plunge/merge, where the phase
advances fastest, and the settling wobble) = **157 unique frames**.

| GIF | t range | frames | width | duration/frame | poster t |
|---|---|---:|---:|---:|---:|
| `horizonsviz_inspiral.gif` | 0.02–0.55 | 79 | 640px | 120 ms (≈9.5 s) | 0.20 |
| `horizonsviz_merger.gif` | 0.50–0.85 | 71 | 640px | 110 ms (≈7.8 s) | 0.62 |
| `horizonsviz_full_sequence.gif` | 0.02–0.98 | 157 | 560px | 100 ms (≈15.7 s) | 0.85 |

Measured sizes (Pillow-verified): inspiral 3,112,244 bytes,
merger 2,592,260 bytes, full sequence 4,613,508 bytes — all <8 MB.
GIFs are written to `../assets/horizonsviz_*.gif`, posters
(1000 px wide stills) to `../assets/posters/horizonsviz_*.png`, raw
frames + QA extracts to `qa-capture/`. Crop box is the full
1180×760 screenshot: the stage/transport stack is retained deliberately
(as in the binary captures) so each GIF's stage range and separation /
area readouts are self-verifying, and no crop can amputate the horizons.
**Stale-frame guardrail:** `capture_batch()` skips frames already on
disk — delete `qa-capture/frames_raw/` before re-capturing after any
shader/page change. `--test-ts 0.20,0.50,0.62,0.85` captures QA stills
(outside `frames_raw/`) without assembling.

`media_entries.json` holds paste-ready `media.json` entries for the
three GIFs (parent integrates; this subagent does not edit
`media.json`).

## QA (headless Edge, SwiftShader, localhost:8123)

Stills in `qa-capture/test_t*.png` (1180×760) and `qa/drag_*.png`
(1300×800, via `qa_drag_cdp.py`):

- t=0.20 Inspiral: two distinct spheres side by side, grid visible. ✔
- t=0.50 Touch: close distinct pair, about to touch. ✔
- t=0.62 Merge: single elongated common-horizon body with a visible
  waist/neck and stretched grid. ✔
- t=0.85 Settling: single remnant sphere, `Af/Ai = 1.605` readout. ✔
- Drag-orbit (CDP mouse drag on canvas): view changes clearly ✔;
  Play click leaves still mode and t advances ✔; **zero console
  errors** in both WebGL and `--disable-webgl` 2D-fallback runs ✔
  (fallback is a cruder schematic: projected discs with clipped grids).
- Node: `node --check` clean; `computeState(t)` verified at
  t = 0/0.1/0.2/0.35/0.55/0.62/0.70/0.85/0.98 (separations, radii,
  `A(t)` monotonic Ai→Af with ratio →1.605, 2.86 orbits pre-merger).

Title panel sits top-left and never covers the horizons at the QA
timestamps; the bottom stack is docked below the canvas.

## Limitations (stated on the page too)

- Illustrative visualisation, **not numerical-relativity data** and
  **not measured Horizons.h5 apparent-horizon areas**. Endpoints are
  isolated-Kerr plug-in estimates from SXS:BBH:0305 metadata; `Af > Ai`
  is a consistency check of Hawking's area theorem for that estimate,
  not a measurement (and carries no significance — the GW250114
  independent-inference result belongs to the Detector tab).
- The equal-area sphere convention discards the true horizon's
  oblateness, spin deformation and tidal distortion; real horizons
  already grow and distort during inspiral, which this schematic
  (rigid spheres until touch) does not show. The smooth-min neck is a
  stand-in for common-horizon formation, not NR topology.
- `A(t)` between the endpoints is an invented monotonic interpolation;
  only Ai and Af are tabulated estimates. Separations (7.2M → 0),
  orbital phases, timescales and the settling wobble are compressed /
  stretched for visibility (real τ₂₂₀ ≈ 12.33 Mf; the visual wobble
  period is 0.075×24 s ≈ 1.8 s on screen).
- No gravitational-wave waveform is shown or computed; the inspiral is
  a prescribed shrinking orbit, not radiation-reaction dynamics.
  No disk, no matter, no radiative transfer: vacuum throughout.
