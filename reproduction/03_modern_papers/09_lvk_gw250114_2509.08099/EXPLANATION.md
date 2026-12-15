# 09 · LVK (2025) — GW250114 black-hole spectroscopy

**Citation.** LIGO Scientific, Virgo & KAGRA Collaborations,
"Black Hole Spectroscopy and Tests of General Relativity with
GW250114", arXiv:2509.08099 (2025), *Phys. Rev. Lett.* **136**,
041403 (2026). Companion: Abac et al., arXiv:2509.08054 (area law).
Data release: Zenodo DOI 10.5281/zenodo.17018009.

## What they did

GW250114 (14 Jan 2025, SNR ~77–80, the loudest BBH detection to
date; progenitors ≈33.6 + 32.2 M☉, remnant M_f = 62.7⁺¹·⁰₋₁·₁ M☉,
χ_f = 0.68±0.01, z ≈ 0.09) is analyzed with a (2,2,0)+(2,2,1)
overtone ringdown model: at least two QNMs are required, the
first overtone is statistically significant for ~one cycle, and
the measured (f, τ) of 220+221 match Kerr predictions to tens of
percent at multiple post-peak times. A parameterized IMR model
constrains the (4,4,0) fundamental to tens of percent
(δf̂_440 = −0.06⁺⁰·²⁵₋₀.₃₅ in the paper's deviation parameterization).
This is the first single-event overtone spectroscopy consistent
with Kerr at this significance.

## Relation to the thesis

The thesis's program (overtone fits → excitation coefficients →
E×T factorization) is NR-side machine-building; GW250114 is the same
physics on detector data, where start-time/mode-count robustness
(stage 3.2) is the limiting systematic. The thesis's finding that
early-time fits need ~5–7 overtones in NR does *not* transfer to
detector data — only the fundamental + first overtone survive the
noise, exactly the Gao-style supported-mode-count logic.

## Our reproduction (gw250114_qnm.py → results/)

Kerr predictions at (M_f, χ_f) = (62.7 M☉, 0.68) with `qnm`:

| mode | M_f·ω | f_src (Hz) | τ_src (ms) | f_obs (Hz, z=0.09) |
|---|---|---|---|---|
| (2,2,0) | 0.523975−0.081513i | 270.0 | 3.79 | 247.7 |
| (2,2,1) | 0.511941−0.246529i | 263.8 | 1.25 | 242.1 |
| (4,4,0) | 1.125432−0.085118i | 580.0 | 3.63 | 532.1 |

These are the Kerr targets LVK's posteriors are compared against;
the 221 damping time (1.25 ms ≈ ⅓ cycle at 264 Hz) explains why
overtone claims at multiple start times with tens-of-percent errors
are the realistic precision frontier in data.

## Status: PARTIAL (Kerr predictions reproduced; data analysis scaffolded)

Not rerun: the LVK Bayesian ringdown analysis (needs GWOSC/Zenodo
strain data + nested-sampling pipelines; data release DOI above).
Steps to full reproduction: (1) download GW250114 strain from Zenodo
10.5281/zenodo.17018009 / GWOSC; (2) heterodyne/condition around
peak time; (3) fit (220)+(221) with free (f, τ) per mode at several
start times t0 ∈ [3,9]M_f (LVK convention) via nested sampling;
(4) compare posteriors to the table above; (5) repeat supported-mode
analysis (stage 3.2) on the detector-window data volume.
