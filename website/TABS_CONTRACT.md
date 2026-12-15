# Website v2 — research-field tabs contract

Goal: the site becomes a visual field guide / lab notebook for re-learning
black-hole ringdown research (2022 thesis → current state), organised by
subfield tabs, each tab showing: intuition → key equations → REPRODUCED
results (live charts from the project's own computations) → key papers →
open questions. Hero + short story stays as landing; explorers move into tabs.

## Tabs (IDs and order are binding)

| Tab id | Panel id | Title | Moves in / builds |
|---|---|---|---|
| ringdown | panel-ringdown | Ringdown & overtones | overtone explorer, mismatch explorer (memory-removed), QNM spectrum explorer |
| excitation | panel-excitation | Excitation & source factors | factorisation bars, Lo-comparison chart, MST f_n chart |
| nonlinear | panel-nonlinear | Nonlinear ringdown | quadratic-mode chart |
| foundations | panel-foundations | Perturbation foundations | Teukolsky/photon-orbit chart (Mathematica data), spherical–spheroidal mixing chart, Teukolsky figure |
| surrogates | panel-surrogates | Surrogates & catalogs | Pacilio-surrogate-vs-q chart, NRSur remnant numbers, SXS counters |
| detector | panel-detector | Detector spectroscopy | GW250114 f–τ point + Kerr f–τ calculator chart, Gao robustness summary |
| binary | panel-binary | Binary dynamics | live no-disk binary shader iframe + binary GIFs note |

Nav becomes tab buttons (role=tablist) under hero/story; panels switch with
JS tabs (keyboard arrows, aria-selected). All existing canvas/JS hooks keep
working inside panels (canvas resize on tab switch must redraw — charts.js
redrawAll on tab change; hidden canvases have 0 size while display:none, so
redraw AFTER panel becomes visible).

## New data files (agents produce exactly these schemas)

- `data/mixing.json`: {a:[...], series: {"mu_32_from_220":[[re,im]...], ...}} (postmerger.spherical_spheroidal_mixing, a grid 0..0.95 step .05)
- `data/surrogate_pacilio.json`: {q:[...], A221_rel:[...], A330_rel:[...], note} (postmerger 3dq8_20M at fixed spins, document spins)
- `data/chirp_track.json`: {t:[...], f_inst:[...], h_abs:[...]} (smoothed d(arg h22)/dt from h0305.npz, t rel peak, downsampled)
- `data/quadratic.json`: {t0:[...], linear:[...], quad:[...], two_quad:[...], amp_ratio:[...]} (from stage-3.3 quadratic_fit_0305.csv)
- `data/lo_comparison.json`: {a:[0.7,0.692085...], n:[...], BTeuk_abs:[...], EZB_abs:[...], ratio:[...]} (from stage-3.1 lo_comparison.csv, a=0.692085 rows)
- `data/fn_coeffs.json`: {n:[...], abs_f:[...], a, omega} (stage-2 MSTRecurrence.fn_coeffs at a=0.692085, omega_220, nu from Mathematica CSV)
- `data/photon_orbit.json`: {a:[...], r_plus:[...], r_ph_pro:[...], r_isco_pro:[...], b_crit:[...]} (Mathematica script reproduction/04_foundations_mathematica/photon_orbit.wls, Bardeen formulas, a grid 0..0.99)

## Binary shader change (no accretion disk)

website/binary/binary-shader.js: REMOVE disk shading (both disks + merger disk).
Keep: two moving shadows with photon rings (per-centre closest-approach glow),
lensed starfield, GW ripple rings at plane crossings (background/spacetime
visualisation only — no disk brightness), merger crossfade to single remnant,
ringdown photon-ring oscillation. Captions updated ("no accretion disk in a
vacuum merger" honesty note). Re-QA at t=0.15/0.50/0.66/0.85 (?still=1).
Write marker website/binary/NO_DISK_DONE.txt when final (GIF agent waits on it).

## Ownership this round

- Research agent: docs/04-current-research-and-web-patterns.md ONLY (+ web research, no site edits)
- Binary-no-disk agent: website/binary/binary-shader.js, website/binary/index.html (captions only if needed), website/binary/NO_DISK_DONE.txt, website/binary/README.md (append section)
- GIF recapture agent: website/binary/capture_gifs.py, website/assets/binary_*.gif, visuals/binary_*.gif, website/assets/posters/binary_*.png (regenerate), website/binary/qa-capture-v2/
- Datasets agent: the 6 data/*.json above (except photon_orbit) + website/data/generate_tab_data.py
- Mathematica agent: reproduction/04_foundations_mathematica/photon_orbit.wls + its output data/photon_orbit.json + README in that folder
- (Phase 2, after research+datasets return: redesign agent rewrites index.html/css/js tabs integration — NOT this round, to avoid edit conflicts.)
