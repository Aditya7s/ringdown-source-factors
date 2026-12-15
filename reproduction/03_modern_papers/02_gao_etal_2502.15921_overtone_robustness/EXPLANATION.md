# 02 · Gao et al. (2025) — robustness of QNM extraction

**Citation.** "Robustness of extracting quasinormal mode information
from black hole merger simulations", arXiv:2502.15921 (2025).
PDF: `references/papers/2502.15921_*.pdf`.

## What they did

Systematic study of how reliably quasinormal-mode content can be
extracted from NR ringdown waveforms: start-time choices, overtone
overfitting, and mode-count selection dominate the error budget.
Their message: start-time systematics must be scanned and reported;
claims about mode content need stability checks across start times
and model orders (a theme running from Baibhav et al. 2017 through
the 2025 overtone-robustness cluster).

## Relation to the thesis

The thesis (following Giesler et al. 2019) already scans (t0, N)
jointly (thesis Fig. 4) — Gao et al. formalize exactly the discipline
that scan embodies, and post-date the thesis. Our stage-1 scan is the
testbed.

## Our reproduction (overtone_robustness.py → results/)

Threshold diagnostic on the stage-1 BBH:0305 mismatch grid
(global floor 6.6×10⁻⁷): minimal overtone count N needed to reach
10⁻³/10⁻⁴/10⁻⁵ mismatch, and to come within 2× of the best mismatch at
that start time ("supported mode count"):

| t0 (M) | best mismatch | min N (10⁻⁵) | min N (within 2× best) |
|---|---|---|---|
| −19.8 | 5.1×10⁻² | — (unreachable) | 6 |
| −9.4 | 4.1×10⁻⁴ | — | 7 |
| −0.7 | 6.6×10⁻⁷ | 5 | 6 |
| +9.7 | 1.1×10⁻⁶ | 2 | 3 |
| +20.1 | 3.1×10⁻⁶ | 1 | 1 |
| +30.5 | 1.4×10⁻⁵ | — | 1 |
| +39.2 | 5.0×10⁻⁵ | — | 0 |

Reading: at/before the peak the data genuinely support ~6 overtones;
by t0≈+20M only the fundamental (+1) is supported; very late windows
degrade again (short/noisy tail). This is the Gao et al. picture in
miniature, and it also explains the thesis's t0-dependent source-factor
shapes (stage 1): coefficients fitted at late t0 with many overtones
are unconstrained, not physical.

## Status: PARTIAL

Done: start-time/mode-count robustness diagnostic on BBH:0305.
Not done: Gao et al.'s full greedy/iterative extraction pipeline and
their multi-simulation statistics. Next steps: (1) implement greedy
mode addition with a stopping criterion on the stage-1 grid;
(2) repeat the supported-mode-count analysis across the thesis sweep
spins using the archived sweep coefficients.
