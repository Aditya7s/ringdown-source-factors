# Potential-barrier scattering visualisation (foundations)

Standalone page: `index.html` (inline CSS, no dependencies) +
`foundationsviz.js` (WebGL heightfield + 2D-canvas label overlay, 2D
schematic fallback). Serve the parent `website/` folder (e.g.
`python -m http.server 8123`) and open `foundationsviz/index.html`.
Modelled on `../binary/` (page chrome, URL contract, capture pipeline)
and `../photon/`.

## Technique — the barrier is real, the packet is schematic

- Terrain: the exact **s=0 scalar tortoise barrier** V_*(r) for
  (l,m)=(2,2), ported verbatim from `visuals/scripts/teukolsky_potential.py`
  (`v_scalar`): from Δ d/dr(Δ dR/dr) + [K² − Δλ]R = 0 with
  u=√(r²+a²)R, dr*/dr=(r²+a²)/Δ, giving V_* = ω² − Ω² with
  Ω² = f²(K²/Δ² − λ/Δ + φ″/φ + (Δ′/Δ)(φ′/φ)), f=Δ/(r²+a²),
  φ=(r²+a²)^(−1/2). Evaluated at the scalar fundamental frequency from
  `visuals/data/qnm_scalar_fundamental.csv`, row a=0.6920851868170296:
  Re(M_f ω_scal)=0.6526808171, Re A_scal=5.9713086511. (At a=0, λ=6 this
  reproduces the Schwarzschild scalar Δ/r⁴(6+2/r) exactly — verified in
  the source script and re-verified here in Python, max diff ~1e-16.)
- Radii (M_f=1, a=0.692085): r₊ = 1+√(1−a²) = **1.7218**,
  prograde photon ring r_ph = 2[1+cos((2/3)arccos(−a))] = **2.0280**
  (matches `website/data/photon_orbit.json` to 4 dp at this spin).
  Barrier peak: **V_max = 0.4896 M_f⁻² at r = 2.266 M_f**, just outside
  the light ring (V(r_ph)=0.4724).
- Tortoise axis: r*(r) built by trapezoid integration of
  dr*/dr=(r²+a²)/Δ on a horizon-dense (log in r−r₊) grid, shifted by a
  constant so **r*=0 at the barrier peak** (r* is defined up to an
  additive constant; horizon at r*→−∞). Display window r*/M_f ∈ [−12, 14]
  (r from ≈r₊ to ≈10.3 M_f), extruded along a second axis (z ∈ [−5.2, 5.2])
  with skirts + floor for a landscape-solid look. Height = 9·V_*.
  Note the source convention: V_* tends to ω²−(ω−mΩ_H)² ≈ **0.363** at
  the horizon (Ω_H=a/(r₊²+a²)) and to 0 at infinity, so the flat left
  shelf is the faithful shape of the plotted formula (cf. panel A of
  `teukolsky_potential.py`), not an artefact.
- Markers (screen-space label pills projected from the same MVP matrix,
  always upright): gold ribbon across the ridge at r_ph
  ("r_ph = 2.03 Mf · light ring"), left edge labelled
  "horizon · r₊ = 1.72 Mf", right edge "∞", front-edge ticks
  −10/−5/0 (peak)/5/10 with axis title "r*/Mf →", plus per-packet pills
  (incoming / reflected → ∞ / transmitted → horizon /
  trapped · ringing / leak → …).
- Packet: **schematic Gaussian bands on the surface** (fragment-shader
  glow along r*), pure functions of t via `computeState(t)`:
  incoming (icy cyan), reflected (cyan), transmitted (violet),
  trapped (amber, on the peak), plus faint leakR/leakL bands during
  leakage. Illustrative energy split at the peak:
  **reflected 50% / transmitted 30% / trapped 20%**
  (amplitudes 0.71/0.55/0.45, stated on-page). Trapped ringing is a
  damped oscillation (period 0.085 in t, decay τ=0.30 in t) standing in
  for QNM leakage; its label tracks the decay envelope so the pill does
  not blink with the ring cycle.
- Camera: slow orbit as a pure function of t (azimuth
  0.22+0.08·sin 2πt rad, elevation 0.82+0.05·sin(4πt+1) rad) + drag
  orbit (pointer capture, clamped), double-click resets. WebGL fail →
  2D-canvas profile schematic driven by the same `computeState(t)`.

## Timeline (t ∈ [0,1], 24 s loop at 1×)

| t | phase | content |
|---|-------|---------|
| 0.00–0.30 | Approach | packet falls in from +∞ (right, r*≈+11) toward the peak |
| 0.30–0.55 | Scattering | packet splits at the peak: reflected → ∞, transmitted → horizon, trapped on peak |
| 0.55–1.00 | Leakage | trapped ringing decays; faint leaks escape both ways; readout shows trapped % |

Stage text (verbatim key line): "The trapped energy leaks to infinity
and down the horizon — the leak rates are Im ω_QNM."

## URL contract (exactly as binary/)

- `?t=<0..1>` — timeline position.
- `?still=1` — render **one** static frame at t (no rAF loop);
  re-rendered on scrub / resize / stage jump / camera drag. Every
  visual state (packet, labels, camera) is a pure function of t plus
  user camera drag, so stills are deterministic.
- No parameters — autoplays and loops (brief fade at the seam while
  playing).

`window.__FOUND_STATS__` = {playing, t, phase, still, trappedPct,
camAz, camEl}, updated every frame. `window.FoundationsViz` =
{computeState, setT, getState, potentialAtR, rStarAtR, rAtRStar,
stageAt, PEAK_R, VMAX, …}; the same pure functions are exported via
`module.exports` in Node.

Controls: Play/Pause (`#foundations-playpause`), scrub
(`#foundations-scrub`), speed (`#foundations-speed` 0.5×/1×/2×),
stage buttons Approach/Scattering/Leakage/Full
(`.foundations-stage-btn`, data-t = 0.15/0.45/0.78/0). Canvas is
focusable (←/→ scrub ±0.02, Home/End); drag orbits, double-click
resets. `prefers-reduced-motion` → static frame at t=0.45.
Back-link: `../index.html#tab-foundations`.

## GIF capture (`capture_gifs.py`, `make_posters.py`)

Adapted from `binary/capture_gifs.py` / `photon/capture_gifs.py`:
reuse the server on :8123 if responding (never kill a server we didn't
start), headless Edge (SwiftShader, `--user-data-dir` per worker,
profiles warmed with a discarded capture), one `?t=&still=1` still per
t=0.02…0.98 step 0.01 (97 frames, `qa-capture/frames_raw/`), Pillow
crop/resize/quantize (256 colours, Floyd–Steinberg), full frame
retained (phase caption + t/trapped readout make segments
self-verifying). Assembly retries at narrower widths if a segment
would exceed 8 MiB (not needed: all fit at first-choice widths).
GIFs go to `website/assets/` only (no `../visuals/` copy — ownership).

| GIF | t range | frames × ms | width | duration | bytes |
|-----|---------|-------------|-------|----------|-------|
| `foundationsviz_scattering.gif` | 0.02–0.60 | 59 × 120 | 720 | 7.08 s | 3,333,707 |
| `foundationsviz_leakage.gif` | 0.55–0.98 | 44 × 150 | 720 | 6.60 s | 2,575,085 |
| `foundationsviz_full_sequence.gif` | 0.02–0.98 | 97 × 135 | 640 | 12.61 s | 4,581,987 |

Posters: `make_posters.py` extracts each GIF's middle frame to
`website/assets/posters/foundationsviz_*.png` (binary/ pattern;
scattering mid-frame is t≈0.31, packet arriving at the ring).

`media_entries.json` holds ready-to-paste `media.json` entries for
the three GIFs (title/src/caption/details/kind).

## QA (headless Edge, SwiftShader, 1180×760, localhost:8123 — `qa/`)

- Required stills viewed (`qa/t020.png`, `t045.png`, `t080.png`, plus
  autoplay/reduced/fallback2d/mobile in `qa/`):
  - t=0.20 (Approach): bright incoming band on the right descent,
    gold r_ph ribbon line + label, horizon label clear of the title
    panel, tick labels anchored on the front skirt. ✔
  - t=0.45 (Scattering): three labelled parts — violet transmitted
    left of the gold ring, amber trapped on the peak, cyan reflected
    right — labels staggered, none overlapping. ✔
  - t=0.80 (Leakage): transmitted violet band on the horizon shelf,
    pale trapped glow at the peak with stable envelope-tracked label,
    reflected band far right; readout "trapped ≈ 9%". ✔
- Autoplay (no params): button reads Pause, t advances. ✔
  Reduced-motion flag: static t=0.45 with Play button. ✔
  `--disable-webgl`: 2D profile schematic renders (peak, gold r_ph
  line, packet glows, same captions). ✔
  Mobile 500×900: layout stacks and fits (terrain right tick cropped
  by Edge's desktop minimum window width — capture artifact, as in
  photon/ QA). ✔
- Console: zero page errors (headless-Edge stderr scan; only
  extension/perf-driver noise, no `CONSOLE` errors from the page). ✔
- GIFs: PIL-verified frames/durations/sizes above; QA extracts
  (first/mid/last per GIF in `qa-capture/`) viewed — split at
  t≈0.50 and trapped label at t≈0.77 read correctly at GIF widths. ✔
- Node check (`require('foundationsviz.js')`): R_PLUS=1.7218,
  R_PH=2.0280, X_PH=−1.561, PEAK_R=2.2661, VMAX=0.48958,
  V_HORIZ=0.36313, r*(peak)=0 exactly; stage boundaries
  0.30/0.55 exact; packet amplitudes 0.707/0.548/0.447 (energies sum
  to 1.00). ✔

## Limitations (stated on the page too)

- **Schematic wavepacket on the real scalar barrier shape — not a
  time-domain Teukolsky evolution.** Packet motion, the 50/30/20 split
  (energy), the trapped ringing period/decay, and the leak bands are
  illustrative pacing, not computed scattering data; the decay shown
  is not a computed Im ω_QNM.
- s=0 scalar (l,m)=(2,2) at its own scalar fundamental frequency —
  the unambiguous barrier picture of `teukolsky_potential.py`. The
  s=−2 gravitational barrier differs in height (spin terms); the
  light-ring leakage picture is shared, the heights are not.
- The tortoise axis is shifted so the peak sits at r*=0 (additive
  constant is arbitrary; ticks are relative to the peak). The display
  window truncates r*∈[−12,14]: the horizon itself (r*→−∞) is the
  left edge, and V_* there is the plateau limit 0.363, not zero.
- Terrain is extruded (constant along z) — a landscape device, not a
  2D (r,θ) potential surface; packet glow is a surface band, not a
  field amplitude with phase.
