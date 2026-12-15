# Photon geodesics visualisation (equatorial Kerr light ring)

Standalone page: `index.html` (inline CSS, no dependencies) + `photon-viz.js`
(2D canvas). Serve the parent `website/` folder (e.g. `python -m http.server
8123`) and open `photon/index.html`. Modelled on `../binary/` (page chrome,
URL contract, capture pipeline).

## Technique

Equatorial-plane Kerr **null geodesics integrated numerically** (not drawn
schematically, not a radiative-transfer image):

- Geometric units M=1, equatorial plane θ=π/2, Carter constant Q=0, E=1,
  signed Lz=b (prograde b>0 approaches from the south side moving east;
  retrograde b<0 from the north).
- Radial potential R(r) = (r²+a²−a·b)² − Δ·(b−a)², Δ=r²−2r+a².
  Integrated in the affine parameter λ with RK4:
  dr/dλ = σ·√R/r² (σ flips at a radial turning point, detected by a trial
  step giving R<0, which halves the step), and
  dφ/dλ = ((b−a) + a(r²+a²−a·b)/Δ)/r².
- Rays terminate at the horizon r₊ (captured) or on escape to r≥17.5.
  Caps: λ≤160, ≤9000 steps/ray (never hit by this family — verified in
  Node over a∈{0,0.1,…,0.95}: every ray ends captured or escaped, and the
  fate matches frac(b/b_crit)≶1 in all cases).
- The 17-ray family (launch order): prograde fractions of the analytic
  b_crit,pro = r_ph,pro^3/2 + a — 1.38, 0, 0.68, 1.22, 0.38, 1.06, 0.88,
  0.97, 1.008, 0.992, 1.0004, 0.9996 — and retrograde fractions of
  |b_crit,ret| = r_ph,ret^3/2 − a — 1.15, 0.55, 0.86, 1.003, 0.997. The
  ±0.04% prograde pair winds ~2 turns on r_ph before plunging/escaping.
  Rust = captured, sky blue = escaped, gold = near-critical (within 0.85%
  prograde / 0.35% retrograde of critical).
- Circles: black horizon disc r₊ (solid rim), gold prograde photon ring
  r_ph, faint dotted retrograde photon orbit r_ph,retro, dashed ISCO.
  A bright photon circulates on r_ph at Ω_ph = 1/(r_ph^3/2+a) under a
  visual clock of 170M per loop (orbit angle = ∫Ω_ph(a_eff(s))·170 ds;
  ~7.4 revolutions per loop at the default spin).
- Radii/b_crit readouts: `website/data/photon_orbit.json` arrays
  (a=0…0.99 step 0.01, Bardeen r₊/r_ISCO + numeric R=R′=0 solve)
  **embedded** (rounded to 6 dp) in `photon-viz.js` and linearly
  interpolated, so the page is standalone-safe in an iframe. Source cited
  on the page. Retrograde r_ph is analytic (not in that file).
  At a=0.692085: r₊=1.7218, r_ph=2.0280, r_ISCO=3.4291, b_crit=3.5802
  (matches the JSON to 4 dp); at a=0: 2 / 3 / 6 / 5.1962 (=3√3).
- **Guardrail (docs/05 §4.8): b_crit(a>0) is the equatorial critical
  impact parameter, NOT the shadow diameter** — stated on the page, in
  every caption, and never labelled a diameter anywhere.
- Starfield: dim seeded background points. No accretion disk, no lensing
  of the background (this is an equatorial ray diagram, face-on), which
  is the honest complement to the binary page's no-disk revision.

## Timeline (t ∈ [0,1], 24 s loop at 1×)

| t | phase | content |
|---|-------|---------|
| 0.00–0.03 | Ready | circles + orbiting photon only |
| 0.03–0.26 | Firing the ray family | staggered launches (rank·0.011); travel ∝ affine length |
| 0.26–0.70 | Near-critical winding | winding resolves; full family held from ≈0.67 |
| 0.70–0.82 | Spin sweep → 0 | a_base → 0 (smoothstep) |
| 0.82–0.93 | Spin sweep → 0.9 | 0 → 0.90 |
| 0.93–1.00 | Spin sweep → a_base | 0.90 → a_base (default 0.692085) |

Every visual state is a pure function of t via `computeState(t, aBase,
sweepOn)` (spin sweep included). Moving the spin slider manually sets
aBase and turns the sweep off (a_eff = aBase for all t); the **Full**
stage button restores a_base=0.692085 + sweep. **Fire ray family** resets
t=0.02 and plays (in still mode it just re-renders that frame).

## URL contract (exactly as binary/)

- `?t=<0..1>` — timeline position.
- `?still=1` — render **one** static frame at t (no rAF loop).
- `?a=<0..0.95>` (extra) — initial spin; counts as a manual spin (sweep off).

`window.__PHOTON_STATS__` = {playing, t, spin, aEff, aBase, still},
updated every frame. `window.PhotonGeodesics` = {computeState, setT,
getState, integrateRay, integrateFamily, valuesAt, …}; the same exports
are available via `module.exports` in Node.

Controls: Play/Pause (`#photon-playpause`), Fire ray family
(`#photon-fire`), scrub (`#photon-scrub`), speed (`#photon-speed`
0.5×/1×/2×), spin slider `#photon-spin`, stage buttons Launch/Winding/
Spin sweep/Full (`.photon-stage-btn`, data-t = 0.05/0.5/0.72/0). All
controls are native keyboard-accessible elements; the canvas itself is
focusable (←/→ scrub ±0.02, Home/End). `prefers-reduced-motion` → static
frame at t=0.35. Back-link: `← Ringdown site` → `../index.html#tab-shadows`.

## GIF capture (`capture_gifs.py`, `make_posters.py`)

Adapted from `binary/capture_gifs.py`: reuse the server on :8123 if
responding (never kill a server we didn't start), headless Edge
(SwiftShader, `--user-data-dir` per worker, profiles warmed with a
discarded capture), one `?t=&still=1` still per t=0.00…0.99 step 0.01
(100 frames, `qa-capture/frames_raw/`), Pillow crop/resize/quantize
(256 colours, Floyd–Steinberg), full-frame retained (panels + readout
make segments self-verifying). Differences from binary/: GIFs go to
`website/assets/` only (no `../visuals/` copy), and assembly retries at
narrower widths if a segment would exceed 8 MiB.

Segments as captured (all < 8 MiB, verified with PIL):

| GIF | t range | frames × ms | width | duration | bytes |
|-----|---------|-------------|-------|----------|-------|
| `photon_critical_rays.gif` | 0.05–0.70 | 66 × 120 | 640 | 7.92 s | 6,216,955 |
| `photon_orbit_spin.gif` | 0.60–0.99 | 40 × 150 | 640 | 6.00 s | 4,049,529 |
| `photon_full_sequence.gif` | 0.00–0.99 | 100 × 140 | 560 | 14.00 s | 6,932,668 |

Design note: `photon_orbit_spin` covers t∈[0.60,0.99] rather than the
whole timeline — its subject is the orbiting photon at the held full
family plus the t≥0.70 spin sweep (a_base→0→0.9→a_base; with the default
a_base: 0.692085→0→0.9→0.692085). The whole-timeline story is
`photon_full_sequence`, so the two files don't duplicate each other.

Posters: `make_posters.py` extracts each GIF's middle frame to
`website/assets/posters/photon_*.png` (binary/ pattern).

`media_entries.json` holds ready-to-paste `media.json` entries for the
three GIFs (title/src/caption/details/kind, numbers from
`photon_orbit.json`).

## QA (headless Edge, SwiftShader, 1180×760, localhost:8123 — `qa/`)

- t=0.15 (Firing): southern rays streaming in from the left edge, rust
  stubs bending toward the hole, b_crit dimension + label legible,
  orbiting photon on the ring, no disk. ✔
- t=0.50 (Winding): rays bend strongly, gold near-critical rays visibly
  spiral ~2 turns on r_ph, rust rays plunge to the horizon rim, blue
  rays escape east/north-east, all canvas labels legible (dark pills). ✔
- t=0.85 (Spin sweep →0.9, a_eff=0.164): rings/readouts show the sweep
  mid-flight (r_ph=2.804M, b_crit=4.859M on screen). ✔ Sweep phase
  captions are direction-only (audit-3d defect #1 fix): they hardcode no
  endpoint radii/b_crit, so they cannot contradict the live readout
  mid-sweep; the readout row shows the current values. Re-verified by
  screenshot at t=0.85 after the fix. ✔
- t=0.82 spin-sweep zero point and `?a=0` still: readout a=0.000,
  r₊=2.000M, r_ph=3.000M, r_ISCO=6.000M, **b_crit=5.196M** ✔; `?a=0.9`:
  b_crit=2.844M, r_ph=1.558M, r_ISCO=2.321M ✔.
- Slider driven live via CDP (Edge remote debugging): setting
  `#photon-spin` to 0 → readout b_crit 5.196M / r_ph 3.000M / r_ISCO
  6.000M; to 0.9 → 2.844M / 1.558M / 2.321M; Fire button → t=0.02. ✔
- Autoplay (no params): button reads Pause, t advances. ✔
- Console: zero errors (`--enable-logging=stderr` shows no CONSOLE
  errors; CDP Runtime.evaluate likewise clean). ✔
- GIFs: PIL-verified frames/durations/sizes above; QA extracts in
  `qa-capture/` (first/mid/last per GIF) viewed — winding, sweep and
  readout all read correctly at GIF widths. ✔
- Mobile: at 500×900 the layout fits (back-link, panels, canvas labels
  usable). A 390px-wide headless-Edge capture is clamped by Edge's
  desktop minimum window width (~500px) and crops the right edge — a
  capture artifact, not a layout overflow (verified at 500px).

Node check (`require('photon-viz.js')`): `valuesAt(0.692085)` →
1.7218/2.0280/3.4291/3.5802; `computeState(0.82).aEff=0`,
`computeState(0.9).aEff≈0.736`, `computeState(1).aEff=0.692085`;
family integration ≈3 ms per spin.

## Limitations (stated on the page too)

- Equatorial plane only: no inclination, no off-equatorial (spherical
  photon orbit) structure, no observed shadow image, no polar rays.
- Rays are revealed by affine parameter λ, not Kerr coordinate time t —
  the pacing is illustrative; near-critical rays *approach* at a rate
  set by their total λ budget.
- Near-critical fate is genuinely sensitive: the ±0.04% pair's
  plunge-vs-escape depends on integration accuracy at the 10⁻³ level in
  b. The RK4+step-halving integrator resolves it consistently across
  a∈[0,0.95] (Node-verified), but winding *counts* (≈2 turns) should be
  read as representative, not exact.
- Table interpolation is on a 0.01 spin grid (errors ≲10⁻³ in the
  displayed radii/b_crit); retrograde quantities are analytic Bardeen.
- The spin sweep is anchored at the slider's base spin; dragging the
  slider during the sweep stands the sweep down (by design).
- The orbiting photon's 170M-per-loop visual clock is a pacing choice,
  not a physical timescale; loop restart (t=1→0) resets the ray family
  without a fade.
