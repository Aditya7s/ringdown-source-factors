# Stage 1 — Thesis reproduction with Python + Mathematica

Reproduces Sharma (Dec 2022) Sec. 2–3 with clean, runnable code:
Python (`qnm` package + SXS data) for frequencies/fits, Mathematica
(KerrMSTNu/KerrLeaverNu packages) for MST excitation factors —
the thesis's own division of labour.

## Contents

- `python/fit_bbh0305.py` — BBH:0305 overtone fits (thesis Figs. 1–5):
  mismatch scan, amplitudes, fundamental-only nonlinear fit,
  Eq. 23 offset-d test. Run in WSL ringdown-review venv.
- `python/analyze_thesis_sweep.py` — thesis Figs. 6–7 + 10–11 from the
  archived 589-sim sweep coefficients (data/sxs/thesis_sweep_2022/):
  mean/median normalized profiles (peak at n=5 for every start time
  and spin bin ✓), qnmExF Eq. 48 conversion check, source factors.
  Runs on Windows Python (numpy only).
- `python/export_qnm_inputs.py` — qnm ω table + ν seeds → Mathematica.
- `mathematica/02_mst_excitation_factors.wls` — MST E^(ZB)/E^(O) driver
  (transcribed thesis-notebook definitions). **Run command (pin the
  activated 14.3 kernel; bare `wolframscript` now defaults to the
  unactivated 15.0 and fails with a license error):**
  ```
  wolframscript -local "C:\Program Files\Wolfram Research\Wolfram\14.3\wolfram.exe" -file 02_mst_excitation_factors.wls
  ```
- `mathematica/03_probe_nu_a08.wls` — ν-branch probe used to fix a=0.8.
- `mathematica/packages/` — KerrMSTNu/KerrLeaverNu/KerrWKBFrequenciesNu
  (Stein; one cosmetic patch: removed `(*nu*),` Module-list commas that
  spammed Syntax::com warnings).
- `results/` — tables (fit_summary.json, sweep_summary.json,
  coeffs/mismatch/omegas CSVs), figures (fig1–fig7 analogues,
  fig10_11), Mathematica CSV (results/excitation_factors_mathematica.csv
  under mathematica/).

## Headline reproduction results

- Best mismatch (N=7): **6.63×10⁻⁷ at t0=−0.7M**; mismatch at t0=0 by
  N: [0.184, 0.0217, 0.00224, 2.37e-4, 2.59e-5, 3.05e-6, 8.06e-7,
  6.73e-7] — thesis Fig. 4 ✓.
- |C_22n| at t0=0: [0.976, 4.279, 11.620, 23.596, 33.793, 29.904,
  14.341, 2.893] (peaks at n=4 for this single sim at t0=0; thesis
  Fig. 5 caption says n=5 — the sweep mean/median peak is n=5 ✓).
- Mathematica E^(O) vs Oshita Table I (a=0.7): within +0.35% ✓;
  vs Table IV (a=0.692085): within 0.4% ✓; E^(ZB) at a=0.8 vs
  Zhang–Berti/Oshita Table VI: exact to 4 digits ✓ (n=0 via
  counterpart-seed ν branch handling, n=1–3 via (a,ω) continuation).
- Offset-d test (thesis Eq. 23): mismatch 6.73e-7 → 3.38e-7 at t0=0
  — thesis's "did not change" is qualitative (factor ~2 at floor).

## Corrections to thesis claims found during reproduction

(see docs/00-thesis-and-local-code-audit.md for full audit)
1. "Flat source factors" holds only at t0=0 (T ratios at t0=5…25M
   change shape qualitatively — stage-1 sweep analysis).
2. Thesis hardcoded E table is Oshita j=0.7 while χ_f=0.6921
   (0.7–4.2% high) — stage 1 uses Table IV / qnmExF conversion.
3. "n=8 is zero/algebraically special" is false for the ordinary
   branch: ω_228(a=0.692) = 0.41945−1.49463i (cf. docs/02 §4.3 —
   the qnm spin-sequence n=8 root is the unconverged AS branch).
4. The ~590-sim sweep *does* exist in the thesis archive
   (D:\Personal\Projects\SourceFactors, 589 rows × 6 start times);
   Figs. 6–7 reproduce from it with peak at n=5 in all spin bins.
