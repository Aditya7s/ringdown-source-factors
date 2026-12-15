# 08 · Magaña Zertuche et al. (2024) — NRSur3dq8_RD ringdown surrogate

**Citation.** L. Magaña Zertuche et al., "High-precision ringdown
surrogate model for non-precessing binary black holes",
arXiv:2408.05300 (2024). Code: `surfinBH` package (Fit3dq8_RD).

## What they did

Gaussian-process surrogate predicting remnant (M_f, χ_f) and complex
QNM amplitudes A_(l,m,n,p) at 20M after peak (remnant superrest
frame) from progenitor (q, χ_Az, χ_Bz), trained on SXS non-precessing
sims (q≤8, |χ_z|≤0.8) with SVD + GP regression and error estimates.
Modes modeled: (2,±2,0/1), (2,0,0), (4,±4,0), (3,±2,0) (p=±1
prograde/retrograde parity).

## Relation to the thesis

Like Pacilio (stage 3.7) but an independent surrogate/training set —
a second predictive benchmark for the thesis's catalog-fitting
program, and a check that amplitude extractions are surrogate-
independent. Its remnant prediction also replaces the thesis-era
catalog remnant values with a fit.

## Our reproduction (test_nrsur3dq8rd_0305.py → results/)

BBH:0305 progenitors (q=1.2212, χ1z=+0.330, χ2z=−0.440):

| quantity | NRSur3dq8_RD | SXS / stage-1 | diff |
|---|---|---|---|
| M_f | 0.952022 ± 0.000080 | 0.952033 (SXS) | −0.001% |
| χ_f | 0.692112 ± 0.000048 | 0.692085 (SXS) | +0.004% |
| \|A_220\| (20M) | 0.17696 | 0.17820 (2-mode fit) | −0.69% |
| \|A_221\| (20M) | 0.02256 | 0.02306 (2-mode fit) | −2.14% |

All within ~2% (amplitudes) and 1e-4 relative (remnant) — the
surrogate, built years later on a different training pipeline,
reproduces BBH:0305's ringdown content under matched (two-mode,
20M) extraction definitions, consistent with stage 3.7.

## Status: REPRODUCED

Next steps: (1) evaluate amplitudes over the thesis sweep grid
(q, χ from sweep metadata) and compare 3D amplitude-vs-spin maps
against thesis Fig. 6; (2) propagate surrogate uncertainties into
T = C/E error budgets.
