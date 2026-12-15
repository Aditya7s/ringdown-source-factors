# Excitation-factor showcase (C = E × T)

Standalone page: `index.html` (inline CSS, no dependencies) +
`excitationviz.js` (WebGL). Serve the parent `website/` folder
(e.g. `python -m http.server 8123`) and open `excitationviz/index.html`.
Modelled on `../binary` (chrome, URL contract, capture pipeline) and
`../ringdownviz` (embedded stage-1 constants); the ladder ratios come
from `../data/factorization.json`.

## Technique

- **Remnant:** a WebGL ray-marched oblate spheroid SDF (equatorial
  radius 2.30, polar 1.72 — oblateness exaggerated schematically),
  slowly rotating about its spin axis (1.25 revolutions per loop),
  camera draggable (pointer drag orbits, double-click resets).
  Escaped rays sample the same procedural starfield as `../binary`.
  Straight rays — no geodesic bending, no lensing.
- **Incoming perturbation:** an expanding spherical shell centred far
  to the left (13 units along −waveDir, which projects screen-right
  at the default camera), with radial carrier bands
  (`sin(6·shellD − phase)`, sharpened) inside a Gaussian envelope,
  limb-brightened where rays graze it. Its closest point reaches the
  spheroid surface along waveDir at t = 0.15 (flash at closest
  approach, Gaussian in t), then the shell sweeps past and decays.
- **Ringing glow:** surface brightness follows the fitted waveform
  |h(τ)|, h(τ) = Σₙ Cₙ e^(−iωₙτ) (stage-1 joint N=7 fit, §Provenance),
  normalised by |h|max = 0.3893 (at τ=0, the NR peak). Tint mixes
  gold→sky with the incoherent overtone share
  1 − |C₀-term| / Σₙ|Cₙ e^(−iωₙτ)| (0.99 at strike → ~0.15 at
  τ=20 Mf). An m=2 lobe pattern plus diagonal surface bands rotate
  with arg h(τ) and the spin phase (pattern *shape* is schematic;
  the brightness/tint envelopes are the fitted ones). Faint
  quadrupole-weighted ripple rings cross the equatorial plane with
  amplitude ∝ |h(τ)|/|h|max.
- **Ladder panel:** a separate 2D overlay canvas (drawn in both the
  WebGL and fallback paths) shows, for the highlighted overtone n,
  three bars on **one shared 0–35 linear scale** — gold
  |Eₙ|/|E₀| (universal, Kerr only), ivory |Cₙ|/|C₀| (the fitted
  amplitude; "ink" rendered light-on-dark), sky |Tₙ|/|T₀| (this
  merger's source factor) — with exact value labels, the equation
  `n=4: C = E × T — 34.62 ≈ 23.30 × 1.486`, and n=0…7 tick boxes.
- **Fallback:** if WebGL is unavailable, a 2D-canvas schematic
  (ellipse spheroid, wavefront bands, ripples) driven by the same
  `computeState(t)`; the ladder overlay is unchanged.

## Timeline (t ∈ [0,1], 24 s loop at 1×)

τ (ringing clock) starts at closest approach: τ_Mf = (t−0.15)/0.85 × 20,
i.e. τ: 0 → 20 Mf over t = 0.15 → 1 (~1.02 s on screen per Mf).

| t | stage | content |
|---|-------|---------|
| 0.00–0.15 | Approach | shell arc sweeps in from the left; remnant dark |
| 0.15 | closest approach | flash; τ starts; glow jumps to |h(0)| peak |
| 0.15–0.55 | Ringing | τ: 0 → 9.4 Mf; overtone-rich gold glow decaying/cooling (τ₂₂₁≈4.08 Mf vs τ₂₂₀≈12.33 Mf); HUD shows τ and |h|/|h|max |
| 0.55–1.00 | Ladder | panel fades in, n cycles 0→7 in 8 equal slices (n=4 spans t∈[0.775,0.83125)); τ → 20 Mf behind it |

## URL contract (for GIF capture)

- `?t=<0..1>` — timeline position. `?still=1` — render **one**
  static frame at t (no rAF loop); re-rendered on scrub, stage
  jump, resize, and camera drag. Every visual quantity is a pure
  function of t via `computeState(t)`.
- `window.__EXC_STATS__ = {playing, t, n}` (n = highlighted
  overtone in the ladder phase, −1 before it; extra fields
  `stage`, `tauMf`, `equation` also present).
  `window.ExcitationViz = {computeState, setT, getState}`; the
  same functions are exported via `module.exports` in Node.
- Controls: Play/Pause (`#excitation-playpause`), scrub
  `#excitation-scrub`, speed `#excitation-speed` (0.5×/1×/2×),
  stage buttons Approach/Ringing/Ladder/Full
  (`.excitation-stage-btn`, data-t = 0.08/0.35/0.80/0).
  Keyboard: Space, ←/→ (±0.01). `prefers-reduced-motion` → static
  frame at t=0.35. Back-link: `../index.html#tab-excitation`.

## Physics embedded (provenance)

- Stage-1 fit (SXS:BBH:0305, M_f = 0.9520329397043087 M,
  χ_f = 0.6920851868170296, stage-05 summary):
  ω_(2,2,n) n=0…7 from
  `reproduction/01_thesis_python_mathematica/results/tables/qnm_omegas_0305.csv`;
  Cₙ at t0=0 from `.../coeffs_0305.csv` (joint "N=7" fit) — the
  same constants as `../ringdownviz/ringdownviz.js`.
  Node check: |h(0)| = 0.3893 (NR |h₂₂| peak ✓).
- Ladder ratios — exact values from `website/data/factorization.json`
  (a = 0.6921, t0 = 0, joint N=7): |Cₙ|/|C₀| peaks at n=4,
  34.617309136293585 (stage-1/2 C); |Eₙ|/|E₀| (stage-2 MST
  E^(ZB), universal Kerr factor) = 1, 4.06, 9.37, 16.4, 23.3,
  24.6, 20.0, 14.7; |Tₙ|/|T₀| = C/E stays O(1) (1.00→1.49 at n=4,
  1.25 at n=5) then falls to 0.7346 (n=6) and 0.2016 (n=7).
  E×T reproduces C at every n (Node-verified to the displayed
  2–3 dp; E is only published to 2 dp in the source JSON).

## Capture (`capture_gifs.py`, adapted from `../binary`/`../photon`)

Edge headless (SwiftShader, `--use-angle=swiftshader`), reuse the
server on :8123 if responding (never kill a server we didn't
start), 3 workers with warmed per-worker profiles, one
`?t=&still=1` still per t = 0.02…0.98 step 0.01 (97 frames,
`qa-capture/frames_raw/`), Pillow crop/resize/quantize (256
colours, Floyd–Steinberg), full 1180×760 frame retained (panels +
readout + ladder make segments self-verifying). GIFs go to
`website/assets/` only; assembly retries at narrower widths if a
segment would exceed 8 MiB (not needed here).

| GIF | t range | frames × ms | width | duration | bytes |
|-----|---------|-------------|-------|----------|-------|
| `assets/excitationviz_pulse.gif` | 0.02–0.55 | 54 × 130 | 640 | 7.02 s | 3,350,894 |
| `assets/excitationviz_ladder.gif` | 0.50–0.98 | 49 × 140 | 640 | 6.86 s | 2,902,425 |
| `assets/excitationviz_full_sequence.gif` | 0.02–0.98 | 97 × 130 | 560 | 12.61 s | 5,037,132 |

Posters (`assets/posters/excitationviz_*.png`, 1000×644, from raw
frames): pulse t=0.30 (216,883 B, ringing glow), ladder t=0.81
(232,436 B, n=4 equation), full-sequence t=0.10 (215,098 B,
wavefront approaching). All GIFs < 8 MB, PIL-verified
(frames/durations/loop=0). First/mid/last QA extracts:
`qa-capture/`. Re-run: `python capture_gifs.py`
(`--skip-capture` reassembles; `--test-ts 0.1,0.3,0.8` for stills).
`media_entries.json` holds paste-ready `media.json` entries for
the three GIFs.

## QA (headless Edge, SwiftShader, 1180×760, localhost:8123)

Screenshots viewed at t = 0.10 / 0.30 / 0.80 (`qa-capture/frames_raw/`):

- t=0.10 Approach: banded shell arc sweeping in from the left,
  dark remnant clear of it, caption/readout correct. ✔
- t=0.30 Ringing: gold overtone-rich glow with diagonal surface
  bands, faint ripple arcs, HUD "τ = 3.5 Mf · |h|/|h|max = 0.98". ✔
- t=0.80 Ladder: n=4 highlighted, bars 23.30× / 34.62× / 1.486× on
  the shared 0–35 scale, equation
  "n=4: C = E × T — 34.62 ≈ 23.30 × 1.486", tick 4 lit; readout
  repeats the equation. ✔ (numbers match `factorization.json`)
- GIF mid-frame (ladder, n=3 at 640 px): bars + equation still
  legible. ✔
- Autoplay (no params): Play/Pause reads "Pause", `data-t`
  advances. ✔ `--disable-webgl` fallback renders the schematic
  with the ladder overlay intact (`qa-capture/fallback2d_t080.png`). ✔
- Console: zero page errors (only Edge-internal
  task_manager/mojo noise, a chrome-extension INFO line, and
  WebGL ReadPixels performance INFO from the screenshot itself). ✔
- Node: `computeState(0.8).n = 4`, equation string exact;
  E×T = C for all n=0…7; |h(0)| = 0.3893. ✔

## Limitations (stated on the page too)

- Schematic, **not NR data and not a ray-traced Kerr shadow**: the
  spheroid is a stand-in for the horizon/photon region with
  exaggerated oblateness (polar/equatorial 0.75); there is no
  physical surface, no geodesic lensing/bending, and no
  frame-dragging in the image. Rays are straight SDF marches.
- The wavefront shell (source position, carrier bands, flash at
  closest approach) is an illustrative device for "the merger excited these
  tones", not a propagated GW waveform in curved spacetime.
- Surface pattern *shape* (m=2 lobes + diagonal bands) is
  schematic modulation; only its brightness envelope (|h(τ)|) and
  tint (incoherent overtone share) follow the fitted amplitudes
  quantitatively. This is stated in a visible one-line disclaimer
  in the bottom stack (not only in the About popover), per
  docs/audit-3d-quality.md defect #4 (wording); the spheroid is
  not a rigid glowing solid remnant. |h(τ)| itself only falls by ~×2 over
  τ=0→20 Mf (the τ=0 peak is a near-cancellation of large
  components), so the late glow stays visible by design.
- Times are stretched (τ: 0→20 Mf over t=0.15→1 of a 24 s loop).
- Ladder values are the t0=0 slice at a=0.6921 from a single
  simulation's joint N=7 fit; E^(ZB) is published to 2 dp, so
  E×T matches C to displayed precision, not bitwise. At later
  fit start times (t0=5…25M) the T ratios change shape
  qualitatively (main-site caveat). The average thesis-sweep
  C-profile peaks at n=5; this page's single-simulation profile
  peaks at n=4 — different datasets, both stated.
- **No accretion disk** anywhere: a vacuum remnant has none.
