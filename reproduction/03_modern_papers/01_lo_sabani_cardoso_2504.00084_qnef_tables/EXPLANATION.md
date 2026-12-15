# 01 · Lo, Sabani & Cardoso (2025) — Kerr QNM excitation-factor tables

**Citation.** R. K. L. Lo, L. Sabani & V. Cardoso, "Quasinormal modes and
excitation factors of Kerr black holes", *Phys. Rev. D* **111**, 124002
(2025); arXiv:2504.00084. PDF: `references/papers/2504.00084.pdf`.
Tables: Center of Gravity data page,
https://the-center-of-gravity.com/documents/169/QNMQNEF_s-2.tar.gz
(extracted (2,2) files in `data/s-2/` here).

## What they did

A new generalized Sasaki–Nakamura (GN) formalism computes Kerr QNM
frequencies *and* excitation factors for scalar, EM and gravitational
perturbations, with wavefunctions finite at horizon and infinity (no
singular Coulomb/hypergeometric matching gymnastics as in MST).
Findings: agreement with previous calculations; QNEF spin-weight scaling
clarified; "avoided crossing" is not generic (only Re or Im parts repel,
not both). Public tables give, per (s,l,m,n) vs a/M:
ω_lmn, A_lmn, M^(−2s)·B_Teuk (Teukolsky-normalized excitation factor),
B_SN (Sasaki–Nakamura-normalized).

## Relation to the thesis

This is the modern single-convention replacement for the thesis's
weakest link: MST excitation factors calibrated piecemeal against
Zhang–Berti (2013) at χ=0.8 and Oshita (2021) tables. Lo et al.'s
B_Teuk/B_SN tables let one form complex source factors
T = C/E across spins without the thesis Eq. 48 conversion patchwork —
once the (n-dependent) normalization conversion to our E^(ZB)/E^(O) is
understood.

## Our reproduction (compare_lo.py → results/lo_comparison.csv)

- Interpolated Lo (2,2) tables at a = 0.7, 0.692085 (BBH:0305), 0.8.
  ω_22n agrees with `qnm`/stage-1 values to all printed digits
  (e.g. a=0.692085, n=0: 0.529123−0.081087i ✓).
- |B_Teuk| and |B_SN| vs our stage-2 Python E^(ZB): the ratios are
  smooth and (at fixed n) nearly spin-independent, but n-dependent:
  |B_Teuk/E^(ZB)| ≈ 0.060, 0.054, 0.049, 0.045, 0.041, 0.037, 0.034,
  0.030 for n=0…7 at a=0.692. |B_SN/E^(ZB)| falls from 0.59 (n=0) to
  0.016 (n=7). So B_Teuk/B_SN are *different normalizations* of the
  excitation factor (Ψ4/source-normalized), not a constant rescaling —
  exactly the convention minefield the thesis navigated with its
  phase factors P (Eqs. 44–46) and Oshita conversion (Eq. 48).
- Cross-identification: Lo's B_Teuk values coincide with the Motohashi
  dataset used by Kubota & Motohashi (stage 3.6) after their 1/16 unit
  conversion — three independent implementations (MST/Zhang–Berti,
  Motohashi/MST, Lo/GN) now cross-check each other.

## Status: REPRODUCED (cross-validation)

Next step (documented, not yet done): derive the analytic
B_Teuk ↔ E^(ZB) conversion from Lo et al.'s GN formalism (their
Eqs. for B_Teuk in terms of A_out^SN etc.) and verify the empirical
n-dependent ratio above; then rebuild complex T_n = C_n/E_n for
BBH:0305 using Lo's tables directly.
