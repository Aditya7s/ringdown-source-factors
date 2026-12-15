# Test report

All suites run 14 Dec 2026 (this session). Each test prints PASS/FAIL
per assertion and exits nonzero on any failure.

## Commands

```
# Windows Python 3.14 (numpy/scipy only)
python tests/test_stage1.py        # 19 checks — ALL PASS
python tests/test_mathematica.py   # 6 checks  — ALL PASS
python tests/test_stage3.py        # 17 checks — ALL PASS

# WSL bbh-simulation venv (Python 3.12.3)
~/google-antigravity/bbh-simulation/.venv/bin/python tests/test_stage2.py  # 10 checks — ALL PASS
```

## What is asserted

- **test_stage1**: BBH:0305 fit numbers (best mismatch 6.63e-7 @
  t0=−0.7M, mismatch-by-N at t0=0, |C_n| ladder, χ_f, M_f·ω_220);
  sweep (589 sims, mean/median peak n=5 at all 6 start times and in
  3 spin bins); qnmExF→Oshita conversion <1.5%; source ratios at
  t0=0 within 10% of Oshita Table IV (worst point n=7 at 8.2% —
  cross-pipeline systematics, thesis-era sweep vs Giesler extraction);
  flat-T is a t0=0 slice (range test).
- **test_mathematica**: Mathematica E^(O) vs Oshita Table I (a=0.7,
  max 0.35%) and Table IV (a=0.692085, max 0.30%); E^(ZB) at a=0.8 vs
  Zhang–Berti Table VI (max 0.001% rel. — table rounding);
  ν CF residuals <1e-9; δω=1e-9 vs 1e-6 finite-difference agreement
  <0.01%.
- **test_stage2**: Python E^(ZB) vs Mathematica <0.002% (max 0.0013%);
  E^(O) (PCHIP t_s) vs Mathematica <0.2% (max 0.079%);
  vs Oshita Tables I/IV <1%; Binc(ω_qnm)/|E^(ZB)| <1e-5 (relative —
  absolute residuals scale with mode amplitude);
  CF residuals <1e-20 (mpmath dps=50); convergence drifts <0.1%
  (observed ≤0.001%); Python source ratios vs Oshita Table IV <3%
  (max 2.45%).
- **test_stage3**: SXS v3 counts (3756 / 1341 / 597 / 590 exact);
  Gao supported-mode-count pattern (≥5 at t0≈0M, ≤1 at +20M);
  quadratic-mode mismatch improvement at t0=−10/−5M and amplitude
  decay with t0; t_s PCHIP (<0.2%) vs linear (>0.5%) sensitivity;
  Kubota prediction rel. L2 on [10,210]M = 1.1×10⁻³ and plain-LSQ
  extraction n=2 error 4.4%; Lo ω_22n vs qnm max diff 1.5e-7;
  GW250114 Kerr frequencies (f_220=270.03 Hz, τ_220=3.789 ms,
  τ_221=1.253 ms at M_f=62.7 M☉, χ_f=0.68).

## Notes

- Stage-2 full run (`run_stage2.py`) took 810 s wall (a=0.8,n=0
  via-midspin ν continuation was the slow mode at 518 s once;
  typical mode ~10 s). E^(O) columns were then regenerated with
  PCHIP t_s by `recompute_EO_pchip.py` (exact from stored E^(ZB);
  see stage-2 README provenance).
- test_stage2.py needs only numpy (reads CSVs); run it in the WSL
  venv per convention, but it also works on Windows Python.
