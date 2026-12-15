# 04 · Giesler et al. (2024) — overtones + second-order modes in (2,2)

**Citation.** M. Giesler et al., "Overtones and Nonlinearities in
Binary Black Hole Ringdowns", arXiv:2411.11269 (2024).
PDF: `references/papers/2411.11269_Giesler_et_al_*.pdf`.

## What they did

Extension of Giesler et al. (2019, thesis ref [2]) — the paper whose
overtone-superposition program the thesis recreates — now including
second-order (quadratic) QNMs in (2,2) ringdown fits, with
start-time stability analysis of overtone vs nonlinear content.

## Relation to the thesis

Direct sequel to thesis ref [2]: same fitting philosophy (superposition
of damped sinusoids from near the peak), enlarged basis. The thesis's
start-time scans (Fig. 4) and amplitude hierarchies (Figs. 5–7) are
the linear-mode part of this program; Giesler et al. 2024 ask how much
of the early signal is linear overtones vs genuinely nonlinear modes.

## Our reproduction

Shared with stage 3.3 (same computation, see
`../03_cheung_etal_2310.04489_nonlinear_qnms/fit_quadratic_modes.py`
and its results): adding the (220)×(220) quadratic mode improves
BBH:0305 fits at early start times (t0=−10M: mismatch
6.4×10⁻⁴ → 4.0×10⁻⁴; with (220)×(221) too: → 1.7×10⁻⁴) and is
negligible at t0≥0 (already at the 6.6×10⁻⁷ floor). Interpretation
in Giesler et al.'s framing: near the peak, linear overtones and
quadratic modes are partially degenerate; start-time scans (and
amplitude-stability checks) are needed to separate them — precisely
the discipline of stage 3.2.

## Status: PARTIAL

Done: quadratic-mode extension test on BBH:0305 (results in stage 3.3
folder). Next steps: (1) reproduce Giesler et al.'s start-time
stability plots for A_220, A_221 and A_quad jointly;
(2) test whether including quadratics changes the thesis's
source-factor flatness conclusion at t0=0 (it should not — quadratics
are <0.3% there — but verify with the sweep coefficients).
