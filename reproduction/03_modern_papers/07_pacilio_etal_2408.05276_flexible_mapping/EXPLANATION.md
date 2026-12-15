# 07 · Pacilio et al. (2024) — flexible mapping of ringdown amplitudes

**Citation.** C. Pacilio, S. Bhagwat, F. Nobili & D. Gerosa,
"postmerger: A flexible mapping of ringdown amplitudes for
non-precessing binary black holes", arXiv:2408.05276 (2024);
code: github.com/cpacilio/postmerger (Zenodo DOI 10.5281/zenodo.13220424).
Companion: Nobili et al. (2025), arXiv:2504.17021 (precessing version,
same package, models `Prec6dq10_20M`/`Prec7dq10_20M`).

## What they did

Gaussian-process surrogate `3dq8_20M` mapping progenitor parameters
(q, χ1z, χ2z) → ringdown mode amplitudes/phases at 20M after the
(2,2) peak, trained on SXS non-precessing simulations (q≤8),
16 emission modes including overtones. This is the predictive,
catalog-wide version of the thesis's fitting program: instead of
fitting each simulation, learn the map and predict C_lmn(q, χ).

## Relation to the thesis

The thesis asked whether source factors T_n are smooth enough to
model (finding them nearly flat at t0=0). Pacilio et al. model the
amplitudes directly with GP regression on progenitor parameters —
the natural benchmark for the thesis's open question "are T_n better
regression targets than C_n?" (still open; see stage-2 README).

## Our reproduction (test_postmerger_0305.py + check_two_mode_fit.py)

BBH:0305 progenitors (q=1.2212, χ1z=+0.330, χ2z=−0.440):

| quantity | postmerger | stage-1 fit | diff |
|---|---|---|---|
| A_220 (20M) | 0.1766 | 0.1773 (N=7) / 0.1782 (2-mode) | −0.4% |
| A_221/A_220 (20M) | 0.125±0.010 | 0.129 (2-mode) / 0.381 (N=7) | ✓ 2-mode |
| A_220 (t=0 retro.) | 0.9706 | 0.9762 | −0.6% |
| A_221/A_220 (t=0 retro.) | 3.936±0.303 | 4.383 (N=7) | −10.7% (~1.4σ) |

Key subtlety (verified by check_two_mode_fit.py): at t0=20M the
joint 8-overtone fit's C_221 ratio (0.381) disagrees with Pacilio
(0.125) because Pacilio's amplitudes come from a two-mode-style
extraction at 20M; refitting BBH:0305 with only n=0,1 at 20M gives
0.129 ✓. Amplitude comparisons are only meaningful under matched
extraction definitions — a Gao-style robustness lesson (stage 3.2).

Caveat: the pickled GP models were serialized with scikit-learn 1.3.2;
our environment has 1.8 (InconsistentVersionWarning). Predictions
may degrade subtly; pinning sklearn==1.3.2 in a dedicated venv is
recommended for production use.

## Status: REPRODUCED for (2,2,0/1) under matched definitions

Next steps: (1) predict all 16 modes for BBH:0305 and compare
higher multipoles (3,2), (4,4) against stage-1-style fits of the
h33/h44 modes in h0305.npz; (2) test the T-smoothness hypothesis:
divide Pacilio amplitudes by stage-2 E over the (q, χ) grid and
measure T variance vs shock-C variance; (3) Nobili precessing models
(require ~500 MB Zenodo downloads each).
