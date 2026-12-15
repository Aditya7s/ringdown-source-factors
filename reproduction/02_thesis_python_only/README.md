# Stage 2 — Python-only thesis reproduction (no Mathematica)

Replaces the thesis's Mathematica MST step with a pure-Python
(mpmath + qnm) implementation: `src/mst_excitation.py`.

## Method (port of KerrMSTNu.m, validated against stage 1)

- Recurrence α/β/γ (Sasaki–Tagoshi Eqs. 124; thesis Eq. 31) +
  continued fractions R/L. **Bug found & fixed during porting:**
  Mathematica `ContinuedFractionK[f,g,{k,kmin,kmax}]` =
  f(kmin)/(g(kmin)+f(kmin+1)/(g(kmin+1)+…)) — verified numerically
  (CFK[1,1,{j,3,7}]=5/8); an off-by-one indexing here silently
  breaks ν/Binc (caught by Binc(ω_QNM)≈0 and crosscheck R·L−1≈0
  diagnostics).
- λ(ω) at arbitrary ω via `qnm.angular.C_and_sep_const_closest`.
- ν by continuation in ω from ω₀=0.01 (seed ν=−2, the ω→0 root on
  the thesis branch) in 100 steps, with spurious-root rejection
  (exact integer/half-integer poles of the CF) and adaptive
  subdivision; for a≥0.78 a fallback path (ω-continuation at a=0.7,
  then spin continuation to target) handles the a=0.8,n=1 branch
  loss. Our ν branch differs from Mathematica's stored values by
  an integer shift (ν→ν−1 invariance of E — verified).
- E^(ZB) via thesis Eq. 47 (phase factors Eqs. 45–46, real
  δω=10⁻⁹ finite difference at dps=50, λ and ν recomputed at ω+δ);
  E^(O) via Eq. 48 with **PCHIP** t_s(a) interpolation (matches
  Mathematica Interpolation[] to ≤0.08%; linear errs to 1.2% —
  stage 3.5). `recompute_EO_pchip.py` regenerated the E^(O) columns
  of the original (linear-t_s) run exactly from stored E^(ZB).
- Convergence: nf 15→25 / Nfrac 25→60 / δω ×10^±1 / steps 100→50
  drifts ≤0.001% (results/tables/convergence_checks.csv).

## Results (run_stage2.py, ~13 min wall in WSL bbh-simulation venv)

- 20 modes (a=0.7 n=0–7; a=0.692085 n=0–7; a=0.8 n=0–3):
  |E^(ZB)| matches stage-1 Mathematica to ~1e-5 relative;
  |E^(O)| max deviation 0.079% (PCHIP).
- vs Oshita Table I (a=0.7, 0.8): within ~0.4%; vs Table IV
  (a=0.6921): within ~0.5%; vs Zhang–Berti Table VI (a=0.8):
  magnitudes exact to table rounding.
- Source factors (stage-1 C at t0=0 ÷ Python E^(O)):
  |T_n|/|T_o| = [1, 1.080, 1.270, 1.471, 1.486, 1.245, 0.735, 0.202]
  vs Oshita Table IV [1, 1.071, 1.243, 1.442, 1.456, 1.215, 0.723,
  0.204] — within ~2.5% except n=7 (1%).
- Timing caveat: a=0.8,n=0 via-midspin took 518 s (subdivision
  heavy); typical mode ~10 s. Cache ν(ω) per (a,n) if extending
  to the full spin grid.

## Environment

WSL Ubuntu Python 3.12.3, bbh-simulation venv:
numpy 2.3.5, scipy 1.17.0, mpmath 1.3.0, qnm 0.4.4
(+ scipy.optimize.nonlin.NoConvergence monkeypatch for qnm+scipy≥1.17).
Windows Python 3.14 was *not* used (qnm/mpmath stack unpinned there).

## Not yet done

- E_228 (ordinary branch, docs/02 §4.3): compare vs Oshita Table I
  |E_228| = 1.48 (j=0.7), 1.92 (j=0.8) — needs ordinary-branch ω_228
  (0.425259−1.485146i at a=0.7) in qnm_omega_A.
- Spin grid E(a) for the full sweep (ν caching recommended).
