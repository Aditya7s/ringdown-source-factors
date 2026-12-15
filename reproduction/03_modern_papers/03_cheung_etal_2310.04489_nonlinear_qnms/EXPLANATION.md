# 03 · Cheung, Berti, Baibhav & Cotesta (2023) — nonlinear QNMs

**Citation.** "Extracting linear and nonlinear quasinormal modes from
black hole merger simulations", arXiv:2310.04489 (2023).
Companions: Cheung et al., arXiv:2208.07374; Mitman et al.,
arXiv:2208.07380 (nonlinear effects in ringdown, PRLs 2022).
PDFs: `references/papers/2310.04489_*.pdf`, `2208.0737*.pdf`.

## What they did

Second-order perturbation theory predicts that the merger's nonlinear
dynamics radiate *quadratic* QNMs at combination frequencies
ω_quad = ω_a + ω_b (dominantly (220)×(220) in h22). Cheung et al.
extract linear + nonlinear modes simultaneously from >500 SXS
simulations (their `jaxqualin` pipeline is public) and show the
quadratic amplitudes follow second-order predictions — the ringdown
is not purely linear near the peak.

## Relation to the thesis

The thesis fits a purely linear overtone superposition. Quadratic
modes are the first correction beyond that model, and they matter
exactly where the thesis's fits are most ambitious (early t0).
They also offer a competing explanation for residual early-time
mismatch that start-time scans alone can't resolve.

## Our reproduction (fit_quadratic_modes.py → results/)

Added one basis column exp(−i·2ω_220·(t−t0)) (and optionally
ω_220+ω_221) to the stage-1 linear N=7 fit of BBH:0305:

| t0 (M) | linear mismatch | +quad 220×220 | +2 quadratics | \|A_quad/C_0\| |
|---|---|---|---|---|
| −10 | 6.44×10⁻⁴ | 4.03×10⁻⁴ | 1.71×10⁻⁴ | 0.060 |
| −5 | 1.31×10⁻⁵ | 6.64×10⁻⁶ | 2.17×10⁻⁶ | 0.014 |
| 0 | 6.73×10⁻⁷ | 5.67×10⁻⁷ | 5.05×10⁻⁷ | 0.0023 |
| +20 | 3.07×10⁻⁶ | 3.00×10⁻⁶ | 2.99×10⁻⁶ | 0.0030 |

Quadratic modes improve early-start fits by up to ~4× and are
negligible by t0≳10M (they decay twice as fast). Amplitude ~6% of the
fundamental at t0=−10M, consistent with quadratic modes being a
near-peak effect.

## Status: PARTIAL

Done: minimal linear-least-squares quadratic-mode test on BBH:0305.
Next steps: (1) adopt `jaxqualin` (public) for simultaneous
linear+nonlinear extraction across the sweep spins;
(2) compare fitted A_quad against second-order perturbation-theory
predictions (Cheung et al. 2208.07374 formulas);
(3) check spherical–spheroidal mixing contributions to h22
((3,2) spheroidal leaking into spherical (2,2)).
