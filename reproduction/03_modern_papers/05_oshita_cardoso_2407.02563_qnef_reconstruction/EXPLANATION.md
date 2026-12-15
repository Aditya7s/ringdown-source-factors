# 05 · Oshita & Cardoso (2024) — ringdown reconstruction with QNEFs

**Citation.** N. Oshita & V. Cardoso, "Reconstruction of ringdown with
excitation factors", arXiv:2407.02563 (2024).
PDF: `references/papers/2407.02563_*.pdf`.

## What they did

Oshita & Cardoso revisit the thesis's core factorization
C_lmn = E_lmn × T_lmn as a *predictive* tool: given excitation factors
E (universal Kerr quantities) and a model for source factors T,
reconstruct the full ringdown waveform. They confront head-on the
normalization/time-shift conventions that make E comparable across
formalisms — the same minefield the thesis navigated with its phase
factors (Eqs. 44–46) and the Oshita conversion (Eq. 48, whose printed
form differs from Oshita's Eq. E2 by an i and a sign in the exponent;
thesis footnote 1).

## Relation to the thesis

Direct continuation of thesis ref [4] (Oshita 2021). Where the thesis
*extracts* T = C/E post-hoc, Oshita & Cardoso ask whether E×T can be
run forwards as a waveform model — the direction later taken by
Pacilio et al.'s surrogates (stage 3.7) and NRSur3dq8_RD (stage 3.8).

## Our reproduction (ts_sensitivity.py → results/)

The conversion E^(O) = E^(ZB)/[(2ω)² exp(2iω t_s(a))] (verified
numerically in docs/02 §9.2) depends on interpolating t_s(a) from
Oshita Table VI. Using stage-2 Python E^(ZB) at a=0.692085:

| t_s interpolation | max \|E^(O)\| error vs Mathematica driver |
|---|---|
| linear | −1.20% (n=7) |
| PCHIP cubic Hermite | −0.08% |
| cubic spline (natural) | +0.82% |
| cubic spline (not-a-knot) | +0.41% |

PCHIP reproduces Mathematica's default `Interpolation[]` (cubic
Hermite) to ≤0.08% — stage 2 now uses PCHIP (see
`02_thesis_python_only/recompute_EO_pchip.py`). Lesson, exactly
Oshita & Cardoso's point: at the few-percent level, *convention and
interpolation choices are part of the physics result* and must be
pinned down and reported.

## Status: REPRODUCED (convention/sensitivity check)

Next step: full forward reconstruction test — predict BBH:0305's
h22(t≥0) from E^(O) (stage 2) × a smooth T model fitted at t0=0,
and compare mismatch against the direct N=7 fit (6.7×10⁻⁷).
