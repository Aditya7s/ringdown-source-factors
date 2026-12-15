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
  tidally deformed horizons (next bullet), `smin(d1, d2, k)`. Pre-touch
  `k ≈ 0.08` (essentially a plain union, so the gap never bridges early);
  `k` starts rising at t = 0.50 and reaches `0.42` mid-merger so the
  common horizon forms as a smooth neck just as the elongated tips meet
  (slightly before the undeformed centres reach `d = r1+r2`), then
  relaxes back to `0.08` as the remnant becomes a single sphere (at
  coincidence a finite `k` would otherwise shrink `smin` by `k/4`).
  Radii morph to the remnant radius with a delayed `blend²` profile, so
  at t≈0.62 the body is still an elongated common-horizon oval, not an
  already-round blob; the visible waist/neck pinch is at t≈0.54–0.58.
- **Tidal deformation:** each sphere becomes a volume-preserving prolate
  spheroid (teardrop/egg) elongated along an axis that **lags** the line
  of centres. The lag angle is `δ = clamp(Ω(d)·0.12s, 0, 0.55 rad)` with
  `Ω(d) = 14·d^-3/2` rad/s the visual orbital rate (same scaling as the
  phase integral; `d` clamped at `r1+r2`, no merger taper, so δ holds
  its touch value while eps fades): δ ≈ 5.0° at `d = 7.2M`, 11.2° at
  `4.2M`, 19.5° at `t = 0.45` (d = 2.9M), 31.5° (cap) at `t = 0.54` and
  at sphere touch. Each hole's elongation (and teardrop centre-shift)
  axis is the companion direction rotated by `−δ` in orbital phase —
  i.e. aligned with the line of centres at the earlier phase `φ−δ`,
  trailing the companion's current position (verified in Node: signed
  angle from true to lagged axis is `−δ` for both holes). Both holes
  share δ (`lag1 = lag2` in `computeState`/`__HZ_STATS__`).
  Per hole, `eps_raw = 10·(m_companion/m_self)·(r_self/d)³` (Newtonian
  tidal scaling: tidal acceleration across the hole over its own
  gravity; roughly the `(r_companion/d)³` scaling since `r ∝ m`),
  soft-capped `eps = 0.34·eps_raw/(0.34+eps_raw)` with `d` clamped below
  at `r1+r2`, then faded by `(1−blend)` as the common horizon takes
  over. Values: `eps ≈ 0.021–0.026` at `d = 7.2M`, `0.084–0.100` at
  `d = 4.2M`, `0.259–0.273` at sphere touch `d = 1.961M` (per hole;
  exposed as `computeState().eps1/eps2` and in `__HZ_STATS__`).
  Axial semi-axis `r(1+eps)`, transverse `r/√(1+eps)` — in shader local
  coords the axial sample coordinate is scaled by `1/(1+eps)` and the
  transverse by `√(1+eps)` (volume preserving), and the ellipsoid centre
  is shifted `0.35·eps·r` along the **lagged** axis so the long tip
  points backward of the companion (teardrop bias). The lagging tips
  meet at t≈0.51 (sep ≈2.5M), before sphere-touch, and no longer aim
  exactly at each other.
- Surface shading: near-black body with a faint key light, an amber
  Fresnel rim (the photon-ring edge, `pow(1−N·V, 3)` and `pow(…, 6)`),
  and a faint latitude/longitude grid (12 longitude divisions, latitude
  lines every 30°, emphasised equator) over each surface so stretching
  through the neck is visible. The grid direction is taken from a
  smoothly weighted nearer-centre source (the shifted ellipsoid
  centres, hand-over widened to ±1.8 in `d1−d2` so it flows across the
  deformed neck without a kink) blended toward the origin through the
  merger, in the same tidally deformed local coordinates as the SDF —
  so grid lines stretch with the deformed surface — in a frame
  co-rotating with the binary phase. On top of that, a tangential shear
  rotates the local longitude by a trailing twist
  `0.70·eps·(1−lg_y²)·facing` rad (max ≈8° at `t = 0.45`, ≈11° at touch;
  nil at the poles and on the side facing away from the companion), so
  longitudes visibly spiral near the companion-facing equator as the
  deformation grows — rotational dragging, not a static stretch.
  There is deliberately **no centre-line drawn** (owner feedback: it
  read as a stray line through the black holes); the lag is conveyed
  by the trailing bulge shape itself, the grid shear, and the live
  `lag ≈ δ°` readout.
- Settling wobble: after the merger a damped oscillation
  (`exp(−Δt/0.10)·cos(2πΔt/0.075)`, Δt in timeline units) deforms the
  remnant sphere into a breathing ellipsoid in the shader plus a ±3%
  radius breath.
- Background: dim procedural starfield (three hashed star layers),
  deliberately **not** gravitationally deflected — this raymarcher
  casts straight camera rays with no gravitational lensing (the
  horizons are opaque ray-marched SDF surfaces; no geodesic bending
  in this schematic), and deflecting only the backdrop was judged a
  destabilising embellishment with no horizon information. Stated in
  the on-page About note as well as here. **There is no accretion
  disk and no matter anywhere** — a vacuum binary merger has none; the
  only glow is the Fresnel rim and a faint warm light on the neck while
  the common horizon forms (`mergeGlow = sin(π·blend)`).
- Camera: slow auto-orbit that is a pure function of t
  (azimuth `0.75 + 1.05t` rad, elevation `0.44 + 0.08·sin(2πt − 0.4)`,
  distance from scene extent) plus user drag/arrow-key offsets and wheel
  zoom (all zero until the user acts). Double-click / Home resets.
- 110 sphere-tracing steps/ray, DPR capped at 2 with adaptive
  back-off, rAF paused when hidden. If WebGL is unavailable, a 2D-canvas
  schematic (projected silhouette ellipses of the same deformed
  spheroids, with clipped lat/long grids and amber rims) is driven by
  the same `computeState(t)`; its camera basis is its own crude
  schematic, so framing/orientation differ from the WebGL view.

## Sphere convention and numbers (read before quoting sizes)

Each horizon is drawn as a **horizon sphere (tidally deformed during
inspiral)** starting from the area-equivalent sphere
`r = √(A/4π)`, so `4πr² = A` by construction for the base sphere.
Areas are the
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
`≈1.476M`; the drawn sphere (1.7667M) discards that oblateness, which
the on-page caption states. During inspiral the area-equivalent sphere
is replaced by the volume-preserving tidally elongated spheroid above
(same base `r`, so the same enclosed volume; its surface area is
slightly larger than `4πr²` while deformed). Surface gravity:
`κ̂(χf) ≈ 0.2096` per remnant mass (`website/data/horizons.json` grid,
linear interpolation between a = 0.69 and 0.70; analytic value 0.20961).

## Timeline (t ∈ [0,1], 24 s loop at 1×)

Centre separations in total-mass units M. Orbital phase φ(t) is
precomputed (in the page and identically in the Node export) by
integrating `Ω = 14·sep^-3/2` rad/s (visual scaling), tapered to zero
through the early merger and frozen by t = 0.64: **3.70 revolutions**
before the merger band (`orbitsBeforeTouch`, t = 0.55; verified in
Node). The pair **chirps**: 0.29 orbits in t = 0–0.10 vs 1.42 orbits
in t = 0.44–0.54 (the last 0.1 before touch, 4.9× more orbits; the
instantaneous Ω at touch vs at 7.2M is 7.0×), and 1.87 orbits in the
last 15% before touch (t = 0.39–0.54). Stage boundaries and the
touch time (sep = r1+r2 at t ≈ 0.539) are unchanged from before the
retiming.

| t | stage | geometry |
|---|-------|----------|
| 0.00–0.20 | Orbit | sep 7.2M → 5.8M, wide slow orbit; tidal eps ≈0.02–0.05 (nearly round), lag δ ≈5–7° |
| 0.20–0.35 | Inspiral | sep → 4.2M, phase accelerates; eps → 0.084–0.100, bulges stretch toward companions but lag by δ → 11°, grid begins to shear |
| 0.35–0.55 | Touch | chirp plunge: sep → 1.85M rapidly into the close regime (≈2.9M by t=0.45, ≈2.4M by t=0.50) then whirling while closing; lagging tips meet at t≈0.51, undeformed spheres would touch at sep = r1+r2 = 1.961M at t≈0.54 (eps ≈0.26, δ ≈31°); neck forms from t≈0.51 |
| 0.55–0.70 | Merge | centres coincide, radii morph to 1.767M, smooth neck; per-hole eps fades (1−blend) → 0; schematic A(t): Ai → Af |
| 0.70–1.00 | Settling | single sphere, damped wobble (visual τ = 0.10, period 0.075 in t; real τ₂₂₀ ≈ 12.33 Mf, stretched) |

- `sep(t)`: `7.2 − 3.0(t/0.35)^1.4` to t=0.35; `4.2 − 2.35((t−0.35)/0.20)^0.85`
  to t=0.55 (chirp plunge profile, superseding the old `^1.6`: fast fall
  into the close regime, then whirling close orbits while sep closes
  slowly to touch — spin-up comes from Ω ∝ sep^-3/2 throughout);
  `1.85(1−u)^1.25` through the merger; 0 afterwards.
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
  areaRatio, eps1, eps2, lag1, lag2, lagDeg}` is updated every frame; `window.HorizonsViz.computeState(t)`
  (and the Node export) exposes the pure timeline, including `eps1`,
  `eps2`, `axis12` (unit true line of centres, hole1→hole2), `axisLag12`
  (lagged elongation axis), `lag`/`lag1`/`lag2`, `tidalShift` and
  `tidalTwist`.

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

Measured sizes (Pillow-verified): inspiral 3,285,965 bytes,
merger 2,785,094 bytes, full sequence 4,913,895 bytes — all <8 MB.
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

- t=0.09 Orbit (sep 6.8M, eps ≈0.03, δ ≈5°): wide, slow-orbiting,
  nearly round pair, **no line through the horizons**; readout shows
  `lag ≈5°`. ✔
- t=0.20 Inspiral (sep 5.8M, eps ≈0.04): two distinct, nearly round
  horizons side by side, grid visible. ✔
- t=0.45 Touch (sep 2.9M, eps ≈0.17–0.19, lag δ = 19.5°, readout
  `lag ≈20°`): clear teardrop elongation of each horizon toward its
  companion but trailing it — the long axes are offset from the
  line joining the centres (visible against the centre-to-centre
  direction, with no line drawn), and longitude lines bend slightly
  near the companion-facing equator (grid twist ≈8°). ✔
- t=0.50 Touch (sep 2.4M, eps ≈0.22–0.24, δ = 26.6°): fast-whirling
  close pair of lagged egg-shaped horizons, tips offset tangentially
  and almost meeting in projection; no line. ✔
- t=0.54 Touch (sep 2.0M, eps ≈0.26–0.27, δ = 31.5° cap): strongly
  deformed pair at touch with waist/neck forming and grid flowing
  across it; longitude twist (≈11°) visible near the
  companion-facing equator. (At this exact instant the whirling pair
  axis is partly toward the camera, so the peanut reads foreshortened
  for a few frames around touch.) ✔
- t=0.56–0.62 Merge: single elongated common-horizon body (the waist
  pinch is at t≈0.54–0.58; by 0.62 the neck has filled into a smooth
  prolate oval, eps faded to ≈0.15), grid stretched across it. ✔
- t=0.85 Settling: single round remnant sphere (eps = 0), `Af/Ai =
  1.605` readout. ✔ No disk at any t; labels/panels never cover the
  horizons at these timestamps.
- Drag-orbit (CDP mouse drag on canvas, `qa_drag_cdp.py --t 0.45`):
  view changes clearly ✔; Play click leaves still mode and t
  advances ✔; **zero console errors** in the CDP WebGL run ✔
  (`__HZ_STATS__` now also reports `eps1/eps2`, `lag1/lag2`, `lagDeg`).
  The `--disable-webgl`
  2D fallback renders (screenshot checked at t=0.45/0.54): projected
  silhouette ellipses of the deformed spheroids with clipped grids —
  a cruder schematic in its own camera basis.
- Node: `node --check` clean; `computeState(t)` verified at
  t = 0/0.2/0.35/0.45/0.5/0.54/0.55/0.62/0.70/0.85 (separations,
  radii, eps: 0.021–0.026 at 7.2M, 0.084–0.100 at 4.2M, 0.259–0.273 at
  touch, 0 after merge; lag δ: 5.0° at 7.2M, 11.2° at 4.2M, 19.5° at
  t=0.45, 31.5° (cap) at t=0.54/touch, with signed angle from
  `axis12` to `axisLag12` equal to `−δ` for both holes; chirp orbit
  counts verified: 0.29 orbits in t=0–0.1, 1.42 in t=0.44–0.54
  (ratio 4.89), 1.87 in t=0.39–0.54, 3.70 total to t=0.55; `axis12`
  equals the c1→c2 direction, `A(t)` monotonic Ai→Af with ratio
  →1.605).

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
  oblateness and spin deformation. Tidal elongation is schematic
  (Newtonian-scaling-inspired, volume-preserving); real apparent
  horizons in NR deform more strongly and a common horizon forms
  before the individual horizons touch — not simulated here.
  Elongation axis lags the line of centres (tidal lag from orbital
  rotation) and the surface grid shears tangentially — schematic;
  real apparent horizons deform this way in NR (cf. Nordita slice
  visualisations). Rays are straight camera rays with no gravitational
  lensing — background stars are not deflected around the horizons
  (stated in the on-page About note). No centre-line is drawn; the
  lag is conveyed by the trailing bulge shape, the tangential grid
  shear, and the live `lag ≈ δ°` readout. The
  smooth-min neck is a stand-in for common-horizon formation, not NR
  topology.
- `A(t)` between the endpoints is an invented monotonic interpolation;
  only Ai and Af are tabulated estimates. Separations (7.2M → 0),
  orbital phases, timescales and the settling wobble are compressed /
  stretched for visibility (real τ₂₂₀ ≈ 12.33 Mf; the visual wobble
  period is 0.075×24 s ≈ 1.8 s on screen).
- No gravitational-wave waveform is shown or computed; the inspiral is
  a prescribed shrinking orbit, not radiation-reaction dynamics.
  No disk, no matter, no radiative transfer: vacuum throughout.
