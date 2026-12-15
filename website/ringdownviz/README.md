# Ringdown-modes visualisation (newborn Kerr remnant)

Standalone page modelled on `../binary`: `index.html` (inline CSS, no
dependencies) + `ringdownviz.js` (2D canvas). Serve the parent `website/`
folder (e.g. `python -m http.server 8123`) and open `ringdownviz/index.html`.

## Technique

A newborn Kerr remnant (BBH:0305: M_f = 0.95203 M, χ_f = 0.692085) drawn as a
bare shadow disc with a photon ring — **no accretion disk** (vacuum remnant,
same honesty rule as the binary page's no-disk revision). Everything is a
pure function of timeline t ∈ [0,1] and mode, via `computeState(t, mode)`:

- The waveform is the real stage-1 fit: h(t) = Σ C_n e^(−iω_n(t−t0)) with the
  N=7-fit coefficients at t0 = 0 (§Provenance) — the summed h for the selected
  mode drives the scene.
- Photon-ring radius (±20% in Re h / ref) and brightness, shadow radius
  (±9%), and GW ripple amplitude all follow the live h(t): radius/brightness
  from Re h(t), ripple strength from |h(t)| normalised per mode. Ripples are
  expanding rings, quadrupole-weighted (∝ 0.62 + 0.38 cos 2(θ−φ_GW), φ from
  the (2,2,0) phase), fading with radius.
- Waveform strip along the bottom of the canvas: Re h components — total
  (cream), (2,2,0) (teal, drawn under the total), (2,2,1) (dashed rust,
  only when summed), quadratic 220×220 (dashed gold ×200, only in quad
  mode) — with a playhead (and dot on the total) synced to the same t.
  Components not in the summed mode are **not drawn**.
- τ₂₂₀ = 12.33 M_f is marked as a dashed line on the strip; x-axis is t/M_f.

## Timeline (t ∈ [0,1], 24 s loop at 1×)

t_rel = 30·t M_f (t in total-mass units = t_Mf × 0.95203 in the fits).
At 1× that is **0.8 s on screen per M_f**; the (2,2,0) period (11.87 M_f)
takes ~9.5 s on screen and its e-folding τ₂₂₀ (12.33 M_f) ~9.9 s. There is
no mass-independent slowdown factor, so the page states this mapping in the
readout and caption instead of a "×N".

| t | t_rel | segment (caption) |
|---|-------|-------------------|
| 0.00–0.27 | 0–8 M_f | Overtone-rich start |
| 0.27–0.53 | 8–16 M_f | Overtones die away (τ₂₂₁≈4.08 M_f) |
| 0.53–1.00 | 16–30 M_f | Single-tone ringdown (2,2,0) |

`?mode=auto` (used for the full-sequence GIF) switches the summed mode by
timeline: **quad** (t<0.35, i.e. 0–10.5 M_f, while 221/quad are alive) →
**fundamental** (0.35–0.65) → **full** (≥0.65). This is physics-ordered —
τ₂₂₁ = 4.08 M_f and τ_quad = τ₂₂₀/2 ≈ 6.17 M_f, so both belong early — and
deliberately differs from a naive "fundamental → +221 → quad" ramp, in which
the added modes would already have decayed when they appear.

## Modes and provenance

Buttons (keys 1–4): `220 only` · `220+221` · `220+221+quad` · `full N=7`.
Modes are **truncations of the single stage-1 N=7 fit** ("N=7" = thesis
label; the csv has rows n=0…7), not separate refits per mode. Consequences,
stated on the page:

- In 220+221 truncation the total starts at |h|≈3.83 (vs 0.389 for the full
  sum at t0=0, the NR peak): the large C₁ mostly cancels against higher
  overtones that the truncation omits.
- Strip y-scale per mode = 1.15 × max|Re h| sampled for t≥2 M_f (the (2,2,1)
  component for t≥5 M_f): fundamental ±0.90, overtones/quad/full ±1.44.
  The violent t<2 M_f spike is clipped and labelled ("scale from t≥2Mf —
  early spike clipped") so the late waveform stays legible.
- The **quadratic** term is the stage-3 Cheung et al. h₂₂ fit at t0=0
  (`reproduction/03_modern_papers/03_cheung_etal_2310.04489_nonlinear_qnms/
  results/quadratic_fit_0305.csv`): A_quad = −0.000569 + 0.002169i,
  ω_quad = 2ω₂₂₀ (M_f units 1.05825 − 0.16217i), |A_quad|/|C₂₂₀| = 0.00230.
  It is drawn ×200 amplified in the strip (labelled `quad×200`) but summed
  at true size. The stage-05 summary's larger quadratic amplitudes
  (0.085–0.29) are coefficients of the **(4,4)** mode (Mitman/Bucciotti
  h₄₄ fit) and are not used in this h₂₂ sum — mixing them in would be wrong.
  At t0=0 the h₂₂ quadratic is nearly degenerate (mismatch 6.73e-7 →
  5.67e-7 with it), consistently tiny.

Embedded constants (all in `ringdownviz.js` with provenance comments):

- ω_(2,2,n) total-mass, n=0…7 and C_n at t0=0:
  `reproduction/01_thesis_python_mathematica/results/tables/
  {qnm_omegas_0305,coeffs_0305}.csv` (ω₂₂₀ = 0.555782 − 0.085172i /M,
  τ₂₂₀ = 12.332 M_f; ω₂₂₁ = 0.543516 − 0.257524i /M, τ₂₂₁ = 4.079 M_f).
- M_f = 0.9520329397043087, χ_f = 0.6920851868170296: stage-05 summary.json.
- Node check: `computeState(0,'full').h.abs = 0.3893` (NR |h₂₂| peak ✓);
  `computeState(0,'quad').hQuad = (−0.000569, +0.002169)` ✓.

## URL contract (for GIF capture)

- `?t=<0..1>` — timeline position. `?still=1` — render **one** static frame
  (no rAF loop); every drawn quantity is `computeState(t, mode)`.
- `?mode=fundamental|overtones|quad|full|auto` — initial mode (default live:
  `overtones`). `window.__RDVIZ_STATS__ = {playing, t, mode}` (mode =
  resolved mode; extra fields `modeRequested`, `tRelMf` also present).
  `window.RingdownViz = {computeState, setT, setMode, getState}`.
- Controls: Play/Pause (`#ringdown-playpause`), scrub `#ringdown-scrub`,
  speed `#ringdown-speed` (0.5×/1×/2×), mode buttons `.ringdown-mode-btn`
  (aria-pressed). Keyboard: Space, ←/→ (±0.01), 1–4 modes.
  `prefers-reduced-motion` → static frame at t=0.35. Back-link:
  `../index.html#tab-ringdown`.

## Capture (`capture_gifs.py`, adapted from `../binary/capture_gifs.py`)

Edge headless (SwiftShader) stills at `?t=&still=1&mode=` on localhost:8123
(reused if already serving), 3 workers, warmed profiles, Pillow
quantisation (256 colours, Floyd–Steinberg), full-frame 1180×760 crop
(chrome retained deliberately, as in the binary GIFs, so segment/mode
readouts stay verifiable; the strip is inside the canvas, not cropped away).

| GIF | mode | t range | frames | duration | width | bytes |
|-----|------|---------|--------|----------|-------|-------|
| `assets/ringdownviz_fundamental.gif` | fundamental | 0.02–0.98 (step .02) | 49 | 6.4 s @130 ms | 640 | 6,202,234 |
| `assets/ringdownviz_overtones.gif` | overtones | 0.02–0.50 (step .01) | 49 | 5.9 s @120 ms | 640 | 6,282,023 |
| `assets/ringdownviz_full_sequence.gif` | auto | 0.02–0.98 (step .015) | 65 | 9.1 s @140 ms | 560 | 6,286,068 |

All < 8 MB (PIL-verified frames/durations/loop). Widths are ~540–640 px:
640 for the two single-mode GIFs (strip legend must survive downscaling),
560 for the full sequence. Posters (`assets/posters/ringdownviz_*.png`,
1000 px) are single representative stills: fundamental t=0.30,
overtones t=0.15, full-sequence (auto) t=0.80. Raw frames and first/mid/last
QA extracts: `qa-capture/`. Re-run: `python capture_gifs.py`
(`--skip-capture` reassembles from raw frames; `--width/--colors` as needed).

## QA (headless Edge, SwiftShader, 1180×760, localhost:8123)

Screenshots in `qa/` (v2 set) at t = 0.10/0.15/0.30/0.50/0.80/0.85/0.90 across
all four modes + auto:

- Fundamental: single teal/cream tone on the strip, τ₂₂₀ line at 12.33,
  playhead synced. ✔ (221 curve correctly absent in this mode.)
- Overtones: teal (2,2,0) vs rust (2,2,1) visibly beating early, total cream
  showing the partial cancellation; by t/M_f≈15 the rust curve is dead. ✔
- Quad mode: gold dashed quad×200 visible at early times (t/M_f≲8), absent
  in other modes. ✔
- Auto t=0.80 resolves to full (button + pill + strip label). ✔
- Title panel no longer covers the remnant/ring (scene shifted right on
  wide screens); stage text fits without ellipsis. ✔
- `--dump-dom` checks: `data-mode`/`data-t`, button aria-pressed, readout
  (t/M_f, |h|), Play/Pause label correct in still and autoplay modes.
- Interactive toggle test (temporary harness page, since removed): clicking
  each mode button updated `__RDVIZ_STATS__`/getState() mode, drawn-component
  flags, and |h| (0.600 → 0.867 → 0.369 → 0.867 at t=0.2). ✔
- Zero page console errors in all Edge runs (only Edge-internal log noise:
  task_manager/USB/mojo lines and one chrome-extension INFO:CONSOLE,
  neither from this page). ✔

## Limitations (stated on the page too)

Schematic, **not NR data and not a ray-traced Kerr shadow**: a 2D canvas
disc whose photon-ring radius/brightness and ripple amplitude are modulated
by the real fitted h(t) (modulation depths ±20%/±9% are illustrative).
Modes are truncations of one N=7 fit, not refits (§Modes) — the early
220+221 total is correspondingly exaggerated and the strip clips the first
2 M_f spike. The quadratic h₂₂ term is genuinely ~0.2% of C₂₂₀ at t0=0 and
is only visible via the labelled ×200 strip gain. Times are stretched
(0.8 s per M_f at 1×); the (2,2,0) period means only ~2.5 oscillations span
the loop. No disk, no lensed background image (starfield is decorative),
no frame-dragging asymmetry beyond a brighter approaching side of the ring.
