# Nonlinear ringdown visualisation — the (4,4) harmonic in 3D

Standalone page modelled on `../binary` and `../ringdownviz`: `index.html`
(inline CSS, no dependencies) + `nonlinearviz.js` (WebGL). Serve the parent
`website/` folder (e.g. `python -m http.server 8123`) and open
`nonlinearviz/index.html`.

This page is distinct from `../ringdownviz`: that page covers the **h₂₂**
modes ((2,2,0), (2,2,1), and the quadratic term *in* h₂₂) on a 2D canvas.
This page shows the **(4,4) harmonic** of the remnant strain — the mode where
the quadratic 220×220 term is large — as a 3D deformed sphere.

## Technique

- WebGL fragment shader, sphere-traced (120 steps, bounding-sphere gated,
  step 0.30·SDF): the remnant surface is the deformed sphere
  `r = R₀·(1 + deform·cos4φ·sin²θ)` with
  `deform = Re[(A₄₄₀ e^(−iω₄₄₀u) + A_q e^(−2iω₂₂₀u))]`
  (each term present only in its mode; see §Modes). Normals from the SDF
  gradient; wrap-diffuse + spec + fresnel rim shading. Surface tint blends
  teal (linear share) → gold (quadratic share) by local amplitude share.
- Equatorial plane (y=0) shaded at the analytic ray-plane crossing:
  expanding GW ripple crests at the **active** frequency (ω₄₄₀ in linear
  mode, 2ω₂₂₀ in quadratic mode; wavenumber ∝ Re ω, 4-fold angular
  modulation), plus faint blue **(2,2) reference rings** at ω₂₂₀
  (half the wavenumber) so the 2× frequency claim is checkable on screen.
  Ripple amplitude follows the active-mode envelope.
- Camera: base azimuth −π/2 (front centre at a pattern maximum, limbs at
  φ=0,π), elevation 0.42 rad, slow deterministic drift ±0.06 rad per replay.
  Drag orbits, double-click resets. Adaptive render-scale back-off when the
  frame rate drops; rAF paused when hidden. If WebGL is unavailable, a
  2D-canvas schematic (deformed outline, ripple ellipses, stars) driven by
  the same `computeState(t, mode)` is used.

## Timeline (t ∈ [0,1], 24 s loop at 1×)

Each half of the loop **replays the same 15 M_f window** from the fit point
(segment-local clock `u`: first half `u = (t/0.5)·15 M_f`, second half
`u = ((t−0.5)/0.5)·15 M_f`), i.e. **0.8 s per M_f at 1×** — the same pacing
style as `ringdownviz`. The clock depends on the half-loop position only, so
a manual mode override compares both models over the same replay window.

| t | resolved (auto) | what happens |
|---|---|---|
| 0.00–0.50 | linear | (4,4,0) only, decaying exp(−u/τ₄₄₀) |
| 0.50–1.00 | quad | (4,4,0) + quadratic; quad dominates early, dies faster |

Envelopes over one 15 M_f (=14.28 M) replay: linear falls to
exp(−14.28/11.25) = **28%** of its start; quadratic falls to
exp(−14.28/5.87) = **9%** — it dies faster even though it starts larger.

## Modes and provenance

Buttons (keys 1–3): `Auto (switch at t=0.5)` · `Linear (4,4) only` ·
`+ Quadratic 220×220`. Auto resolves by timeline (above); manual buttons
override for the whole loop. `?mode=auto|linear|quad` sets the initial mode.

All fitted numbers are from stage 05
(`reproduction/05_more_papers/01_mitman_bucciotti_44_quadratic/results/summary.json`,
`headline_t0_20`, suppDQ model at t₀=20M; embedded with comments in
`nonlinearviz.js`):

- ω₄₄₀ = 1.19294 − 0.08886i /M → **τ₄₄₀ = 11.25 M** (11.82 M_f)
- ω_quad = 2ω₂₂₀ = 1.11156 − 0.17034i /M → **τ_quad = 5.87 M** (6.17 M_f)
- ω₂₂₀ = 0.55578 − 0.08517i /M (derived τ₂₂₀ = 12.33 M_f ✓ sibling page)
- **Peak-referenced amplitudes** |A₄₄₀| = 0.03724, |A_quad| = 0.17990 →
  **|A_quad|/|A₄₄₀| = 4.83**. Normalisation stated on the page: these are
  referred back to the |h₂₂| peak; the t₀=20M coefficients themselves have
  ratio 0.947. They are used as the replay-start amplitudes here.
- R_suppDQ = A_quad/(A₂₂₀ᴺ¹)² = **0.1878 e^(−0.0075i)**
  (0.18777 − 0.00142i; spherical NR coefficients, no mixing factoring).

Schematic choices (stated on the page): angular pattern
cos4φ·sin²θ (true (4,4) ∝ sin⁴θ·e^{i4φ}); pattern phases at replay start
0.90 / 1.49 rad (display choices — the headline gives |A| and the R phase,
not individual A phases; chosen so t=0.25/0.75 stills show near-maximal
deformation); deformation gain 2.0× the peak-referenced amplitudes
(linear peak 7.4% of radius, quadratic 36.0%); (4,4,1) overtone omitted.

Node check: `computeState(0.25,'auto')` → mode linear, u=7.14 M,
deform440=−0.0395; `computeState(0.25,'quad')` → deformQuad=−0.1066;
`computeState(0.75,'linear')` → deformQuad=0 exactly.

## URL contract (for GIF capture)

- `?t=<0..1>` — timeline position. `?still=1` — render **one** static frame
  (no rAF loop); every uniform is `computeState(t, mode)` (camera-drag
  offset excepted). `?mode=auto|linear|quad` — initial model.
- `window.__NL_STATS__ = {playing, t, mode, modeRequested, tRelMf, tRelM}`
  (mode = resolved). `window.NonlinearViz = {computeState, setT, setMode,
  getState}`; `computeState`/`resolveMode`/`CONSTANTS` also exported via
  `module.exports` for Node tests.
- Controls: Play/Pause (`#nonlinear-playpause`), scrub `#nonlinear-scrub`,
  speed `#nonlinear-speed` (0.5×/1×/2×), mode buttons
  `.nonlinear-mode-btn` (aria-pressed). Keyboard: Space, ←/→ (±0.01),
  1–3 modes. `prefers-reduced-motion` → static frame at t=0.35 (unless `?t=`
  given). Back-link: `../index.html#tab-nonlinear`.

## Capture (`capture_gifs.py`, adapted from `../ringdownviz/capture_gifs.py`)

Edge headless (SwiftShader) stills at `?t=&still=1&mode=` on localhost:8123
(reused if already serving), 3 workers, warmed profiles (23 of the parallel
shots failed on first attempt and were recaptured by the script's sequential
retry — all 193 frames present), Pillow quantisation (256 colours,
Floyd–Steinberg), full-frame 1180×760 crop (chrome retained deliberately so
stage pill/readout/mode buttons stay verifiable; the model's switch at
t=0.5 is therefore visible in the full-sequence GIF). A width ladder rebuilds
any GIF that exceeds 8,000,000 bytes at smaller widths (not needed here).

Frame sets: t = 0.02..0.98 step 0.01 (97) for the full sequence; the
linear/quadratic segments are the matching subsets. Posters are 1000 px
single stills (linear t=0.25, quad t=0.62, full/auto t=0.75).

| GIF | mode | t range | frames | duration | width | bytes |
|-----|------|---------|--------|----------|-------|-------|
| `assets/nonlinearviz_linear.gif` | linear | 0.02–0.48 | 47 | 6.11 s @130 ms | 760 | 5,218,244 |
| `assets/nonlinearviz_quadratic.gif` | quad | 0.50–0.98 | 49 | 6.37 s @130 ms | 760 | 4,997,531 |
| `assets/nonlinearviz_full_sequence.gif` | auto | 0.02–0.98 | 97 | 13.58 s @140 ms | 620 | 7,673,249 |

All < 8 MB (PIL-verified: frames, durations, loop=0). Posters:
`assets/posters/nonlinearviz_*.png` (1000×644). Raw frames and first/mid/last
QA extracts: `qa-capture/`. Re-run: `python capture_gifs.py`
(`--skip-capture` reassembles from raw frames).

## QA (headless Edge, SwiftShader, 1180×760, localhost:8123)

Screenshots in `qa/` (`t025.png`, `t075.png`, plus `t062.png`):

- t=0.25 linear: teal pattern bands and a pinched/wavy outline are visible;
  stage pill "Linear (4,4) only", facts panel legible. ✔
- t=0.75 quadratic: gold bands dominate, outline more strongly deformed
  (egg/lobed), readout "Aq/A440 env 2.70×" — visibly distinct segment. ✔
- t=0.62 (quad poster): strongly lobed gold surface, readout 3.65×. ✔
- GIF QA extracts (`qa-capture/`): linear f00 (near an oscillation zero —
  momentarily round, then pulsing), quad f00/f24, full-sequence f48
  (t=0.50 switch frame: stage pill + clock reset show the model switch). ✔
- Interactive toggle test (headless Edge via CDP, script since removed):
  at t=0.25, clicking `+ Quadratic` set `__NL_STATS__.mode='quad'`,
  `deformQuad=−0.107` (vs 0 in linear), stage pill "+ Quadratic 220×220",
  active button switched; clicking back restored linear; autoplay (no
  `still`) advanced t 0.10→0.18 in ~2.2 s with playing=true. ✔
- Zero page console errors in the CDP run (Runtime/Log capture; an initial
  favicon 404 was fixed with an inline `data:,` icon). ✔

## Limitations (stated on the page too)

Schematic deformation following the fitted (4,4) amplitudes of BBH:0305 —
**not NR data and not a ray-traced Kerr shadow/horizon shape**. Mitman et
al. factor out spheroidal–spherical mixing; this viz does not. The angular
pattern cos4φ·sin²θ, the replay-start phases, the 2.0× deformation gain, the
teal/gold tint-share colouring, and the ripple wavenumber scale are display
choices; the (4,4,1) overtone is omitted. Each half-loop replays the same
15 M_f window, so the t=0.5 switch is a model comparison (amplitudes/clock
reset), not a physical event. Because the deformation is exaggerated, at
large negative excursions the far-side top lobe can peek over the dented
front top edge as a thin rim — real geometry of the schematic surface, not
a rendering bug. No accretion disk (vacuum remnant), no frame dragging.
