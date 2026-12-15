# P2 — Dhani (2020) mirror modes + Dhani & Sathyaprakash (2021) mode mixing

**Papers:** Arnab Dhani, "Importance of mirror modes in binary black hole
ringdown waveform", arXiv:2010.08602 (11 pp., local PDF
`2010.08602_Importance_of_mirror_modes_...pdf`);
Arnab Dhani & B. S. Sathyaprakash, "Overtones, mirror modes, and
mode-mixing in binary black hole mergers", arXiv:2107.14195 (23 pp., local
PDF `2107.14195_Overtones_mirror_modes_...pdf`).
Text extracted with pymupdf in the WSL `ringdown-review` venv; page/figure
refs below are to the arXiv PDFs.

**Simulation:** SXS:BBH:0305, `data/sxs/h0305.npz`
(`h22,h33,h44,h21,h32,h20`), q = 1.221, M_f = 0.95203294,
a_f = 0.69208519, t_peak(|h22|) = 3692.6469 (total-mass M=1 units,
recomputed in-script and matching the task statement). Caveat: the
metadata initial spins are χ₁=+0.33, χ₂=−0.44 (χ_eff ≈ −0.017), whereas
Dhani & Sathyaprakash (2021) used genuinely non-spinning sims SXS:1143
(q=1.25), SXS:0187 (q=5.04), SXS:1107 (q=10) — their Table II, p.3.
SXS:BBH:0305 is, however, one of the two sims of Dhani (2020) itself (p.4),
so the mirror test below is on identical data to the paper's.

**Script:** `fit_mirrors_mixing.py` (plain Windows python, numpy +
matplotlib only; `results/` holds CSVs, `summary.json`, 3 figures).
Run: `python fit_mirrors_mixing.py`. All numbers quoted here are taken
from its CSV outputs.

## Verdict summary

| Experiment | Verdict |
|---|---|
| 1. Mirrors in h22, task models (a/b/c: single fundamental mirror) | **PARTIAL** — small effect, largest at t₀=−10, negligible by t₀=0; qualitatively as expected for q=1.22, (2,2) |
| 1d. Mirrors in h22, Dhani (2020)'s actual full model (prograde+mirror n=0..7) | **REPRODUCED** — 419× mismatch improvement at t₀=−10 (Dhani: ~240× best-fit-grid, "roughly 3 orders" p.4); Table II amplitudes matched to 0.2–3% (prograde) and 4–16% (mirror) |
| 2. Mixing in h33 as specified, (3,3,0)+μ·(2,2,0) with μ=μ₃₂←₂₂₀ | **PARTIAL (formulation flawed)** — fits run, but the predicted component is absent at late t₀ (fit/prediction → 0.02–0.04) and its phase wanders: it is early-time absorption, not mixing. μ₃₂←₂₂₀ is forbidden in h₃₃ by the m-selection rule (below) |
| 3. Mixing, m-correct test in h32 (task's "optional"): (3,2,0)+μ₃₂←₂₂₀·(2,2,0) | **REPRODUCED in magnitude** (fit/prediction = 1.006 at t₀=10, 0.9995 at t₀=20, model c); **phase PARTIAL** — matches conj(μ) (Stein C) to +2.9° at t₀=20, not μ itself (−15.8°) |

Mirror fundamental amplitude found (full model, t₀=−10 fit evolved to
peak): |Ā₂₂₀/A₂₂₀| = 1.70×10⁻³ (Dhani Table II: 2.01×10⁻³). Single-mirror
model (c) at t₀=0 gives only 1.08×10⁻⁴ — effectively an upper bound
consistent with "mirrors have decayed by the peak" for this (2,2) case.

## Two specification corrections (read first)

The task text contains two definitions that conflict with the papers.
Both variants were fitted; the paper-correct one is primary.

1. **Mirror frequency.** Dhani (2020) Eq. (2.2), p.2 (and 2021 Eq. (2.2)):
   ω′_{lmn} = −ω*_{l,−m,n} — the mirror of (2,2,0) is built from the
   **retrograde** (2,−2,0) QNM. The task's literal "−conj(ω₂₂₀)" with
   ω₂₂₀ prograde is the Schwarzschild symmetry, not a Kerr mirror mode.
   In total-mass units: retrograde mirror ω′₂₂₀ = −0.325978 − 0.093203i
   (τ = 10.73M) vs literal −0.555782 − 0.085172i (τ = 11.74M).
   Dhani (2020) Fig. 1 (p.3) stresses retrograde damping is always faster.
   Below, "retro" = Dhani-correct, "lit" = literal supplementary variant.
2. **Mixing into h33.** Spherical–spheroidal mixing conserves m
   (Dhani 2021 Eq. (2.6), p.2: μ ∝ δ_{m′m}). μ₃₂←₂₂₀ multiplies the
   spheroidal (2,2,0) in spherical **(3,2)**, i.e. h32 — it cannot appear
   in spherical (3,3). `postmerger.spherical_spheroidal_mixing((3,3),(2,2,0),a)`
   raises `ValueError: lm and mode must have the same azimuthal number m`
   (verified in the WSL bbh-simulation venv). Exp. 2 therefore runs the
   task-specified h33 fits verbatim (and shows they fail as a prediction),
   while Exp. 3 — the task's "optional" h32 test — is the m-correct
   headline mixing test. The m-correct partner in h33 is spheroidal
   (4,3,0) (μ₃₃←₄₃₀, fitted as models b2/c2).

## Papers' claims

**Dhani (2020).** Model Eq. (2.10), p.3: h_lm(t) = Σ_n [C_lmn e^{−iω_lmnt} +
C′_lmn e^{+iω*_{l,−m,n}t}] — i.e. prograde **and mirror overtones for every
n**, fitted by linear least squares at fixed GR (M_f,a_f), window
t₀…t_peak+90M, mismatch Eq. (3.1). Claims: (i) mismatch always lower with
mirrors (Fig. 3, p.5), "betterment … roughly 3 orders of magnitude for an
8-tone model at t₀∼−10M" (p.4); (ii) best-fit (M_f,a_f) log₁₀ mismatch for
SXS:0305 (2,2): at t₀=t_peak reference −6.51 vs mirror −6.84 (similar), at
t₀=t_peak−10M −3.73 vs −6.11 (Table I, p.6) — mirrors help *before* the
peak, and for (2,2) at the peak the reference model is as good/better
because mirrors "decay to numerical noise by the time h22 peaks" (pp.6–9,
Fig. 6); (iii) mirror modulation visible in (2,1) amplitude/frequency but
"not visible to the eye" in (2,2) (Fig. 2, p.4); mirror/regular amplitude
ratios larger for q=10 than q=1.22 and for m=1 than m=2 (p.6);
(iv) Table II (p.9): regular/mirror amplitudes for SXS:0305 (2,2), fitted
from t₀=−10M, quoted at t_peak — reproduced in Table 3 below.

**Dhani & Sathyaprakash (2021).** Simultaneous fits of same-m mode sets
{(2,2),(3,2),(4,2)}, {(2,1),(3,1),(4,1)}, {(3,3),(4,3)} to fundamental
(F), +mirror (FM), +overtone (FO), +both (FMO) models (Table I, p.3),
with/without mixing (Eq. (2.6) vs δ_{l′l}). Headline findings (p.2 and
§V, p.12): first overtone matters most for the leading mode of each m;
fundamental mirror most significant for m=1 and grows with q, but does not
significantly improve remnant-parameter systematics; **mode-mixing is the
dominant effect for sub-leading modes and minimally affects the leading
mode** (Figs. 1–3, pp.4–7: for m=2,3 the F≈FM and FO≈FMO curves overlay;
mixing (green) vs no-mixing (orange) differ strongly for (3,2),(4,2),(4,3)
but not for (2,2),(3,3)). Appendix A (p.14) works the (3,2) example:
μ³₂₂₀∼10⁻² with C′/C∼10¹ gives ∼10% amplitude modulations at ω₃₂₀−ω₂₂₀.

## Method and constants

Linear least squares (complex) of h(t)=Σ_k C_k e^{−iω_k(t−t₀)} on
[t₀,t₀+80]M at fixed GR frequencies — same conventions as stage-1
(`fit_bbh0305.py`): t aligned at peak |h22|, ω_total = ω_{Mf=1}/M_f,
mismatch M = 1 − Re⟨h_NR|h_fit⟩/√(⟨h_NR|h_NR⟩⟨h_fit|h_fit⟩) (Dhani Eq. 3.1).
Amplitudes C_k are quoted at the fit start t₀, and also evolved to
t_rel=0 where noted. Cross-check: Exp.1a at t₀=0 gives |C₂₂₀|=0.97618,
identical to stage-1's coeffs_0305.csv (0.976179); mismatch 6.309×10⁻⁷
vs stage-1 6.730×10⁻⁷ (stage-1 window ran to +90M, here t₀+80).

**QNM frequencies** (embedded in the script as M_f·ω values,
`/home/adi/google-antigravity/bbh-simulation/.venv/bin/python`, qnm 0.4.4,
scipy NoConvergence monkeypatch per `mst_excitation.qnm_omega_A`;
(2,2,n) reproduced stage-1 `qnm_omegas_0305.csv` to all printed digits):

| mode | M_f·ω | mode | M_f·ω |
|---|---|---|---|
| (3,3,0) | 0.838542119 − 0.083199086i | (3,3,1) | 0.832211278 − 0.250495092i |
| (3,2,0) | 0.755962705 − 0.084490673i | (3,2,1) | 0.747698778 − 0.254714928i |
| (4,4,0) | 1.135720425 − 0.084598120i | (2,1,0) | 0.453426541 − 0.082326673i |
| (4,3,0) | 1.048116598 − 0.085513441i | (4,2,0) | 0.970197597 − 0.086815980i |
| (2,−2,0) | 0.310341927 − 0.088732167i | (2,−2,1..7) | in script/summary.json |

**Mixing** (`postmerger.spherical_spheroidal_mixing`, BK14, interp,
SXS convention, direct call at a=0.69208519; μ are conjugates of Stein's
C, arXiv:1908.10377):
μ₃₂←₂₂₀ = 0.068332337 + 0.011223839i, |μ| = 0.069248, arg = +9.33°.
Cross-check vs `website/data/mixing.json`: linear interpolation on its
0.05-spaced grid at a=0.692085 gives 0.068388 + 0.011221i (script logs
both; Δ=5.5×10⁻⁵, immaterial). Also used:
μ₂₂←₂₂₀ = 0.997434 + 0.009770i (spheroidal↔spherical correction for
A₂₂₀, 0.25% in magnitude), μ₃₂←₃₂₀ = 0.989494 − 0.022703i,
μ₃₂←₄₂₀ = −0.131706 − 0.007323i, μ₃₃←₃₃₀ = 0.995889 − 0.011057i,
μ₃₃←₄₃₀ = −0.110648 − 0.006269i.

## Results

### Experiment 1 — mirrors in h22 (Fig. `fig_mirror_mismatch.png`)

Models: (a) prograde n=0..7; (a3) prograde n=0..3 (baseline for b);
(b) prograde 0..3 + mirror₀; (c) prograde 0..7 + mirror₀; (d) full
prograde+mirror n=0..7 (supplementary, Dhani 2020's actual model);
lit variants use −conj(ω₂₂₀^pro). Window [t₀,t₀+80].

| t₀ | (a) N=0..7 | (a3) N=0..3 | (b) +mir₀ ret | (c) N=0..7+mir₀ ret | (c-lit) | (d) full |
|---|---|---|---|---|---|---|
| −10 | 6.439×10⁻⁴ | 3.407×10⁻² | 3.016×10⁻² | 5.367×10⁻⁴ | 5.798×10⁻⁴ | 1.536×10⁻⁶ |
| 0 | 6.309×10⁻⁷ | 2.367×10⁻⁴ | 1.957×10⁻⁴ | 6.276×10⁻⁷ | 6.304×10⁻⁷ | 4.068×10⁻⁷ |
| +10 | 1.082×10⁻⁶ | 1.467×10⁻⁶ | 1.416×10⁻⁶ | 1.036×10⁻⁶ | 1.058×10⁻⁶ | 6.608×10⁻⁷ |
| +20 | 3.591×10⁻⁶ | 4.371×10⁻⁶ | 4.318×10⁻⁶ | 3.497×10⁻⁶ | 3.558×10⁻⁶ | 2.701×10⁻⁶ |

Single fundamental mirror: improvement (a)/(c) = 1.20 at t₀=−10, 1.005 at
0, 1.044 at +10, 1.027 at +20; within the 4-overtone family (a3)/(b) =
1.13, 1.21, 1.04, 1.01. Retro beats literal modestly ((c)/(c-lit) =
0.93–0.99). Fitted |A_mirror₀/A₂₂₀| (model c): at t₀=−10, 0.01088 at t₀
(0.01004 evolved to peak); at t₀=0, 1.08×10⁻⁴; at +10/+20 ≤6.3×10⁻⁴/1.1×10⁻³
(at peak). Model (b) at t₀=−10 gives the larger contaminated value 0.0487
(it also absorbs missing prograde overtones 4–7). **The fundamental mirror
alone is a ≤20% effect in (2,2) at q=1.22, concentrated before the peak —
exactly Dhani's qualitative picture** (mirrors matter most for m=1, high q,
early times; p.4 Fig. 2, p.6). Our case should be small, and it is.

Full model (d): (a)/(d) = 419× (2.62 dex) at t₀=−10, 1.6×/1.6×/1.3× at
0/+10/+20. Dhani's Table I best-fit-grid values at t₀=−10 differ by
2.38 dex (240×) — same scale; ours is at fixed true (M_f,a_f) with an
80M window vs his 90M, so exact equality is not expected. Table 3 —
amplitudes at peak from t₀=−10 fits vs Dhani Table II (condition number
of (d) is 1.68×10⁸, so treat the smallest entries with care):

| n | A_pro fit | Dhani | Ā_mir fit | Dhani | Ā/A fit | Dhani |
|---|---|---|---|---|---|---|
| 0 | 0.970577 | 0.972455 (−0.2%) | 0.00164816 | 0.00195254 (−15.6%) | 0.001698 | 0.002008 |
| 1 | 4.03325 | 4.04150 (−0.2%) | 0.0505326 | 0.0571118 (−11.5%) | 0.01253 | 0.01413 |
| 2 | 9.86133 | 9.93874 (−0.8%) | 0.494925 | 0.535089 (−7.5%) | 0.05019 | 0.05384 |
| 3 | 16.8069 | 17.0806 (−1.6%) | 1.36068 | 1.43902 (−5.4%) | 0.08096 | 0.08425 |
| 4 | 17.3836 | 17.7877 (−2.3%) | 0.642093 | 0.672877 (−4.6%) | 0.03694 | 0.03783 |
| 5 | 8.35909 | 8.58776 (−2.7%) | 0.0577177 | 0.0602107 (−4.1%) | 0.006905 | 0.007011 |
| 6 | 1.3977 | 1.43898 (−2.9%) | 0.00147074 | 0.00153011 (−3.9%) | 0.001052 | 0.001063 |
| 7 | 0.0654464 | 0.0674631 (−3.0%) | 1.32394×10⁻⁵ | 1.37488×10⁻⁵ (−3.7%) | 2.02×10⁻⁴ | 2.04×10⁻⁴ |

This is a straightforward **reproduction of Dhani (2020) Table II and the
Fig. 3/Table I headline**, including the peak-and-fall of both regular and
mirror amplitudes with n. (Only mirror₀ ratios at t₀ are physically
meaningful in `mirror_fits.csv` for model d at t₀≥0; backward-evolving
fast-decaying mirror overtones gives meaningless huge numbers there —
the Table-II protocol is fit at t₀=−10, quote at peak.)

### Experiment 2 — task-specified h33 fits (Fig. `fig_h33_fit_t0_0.png`)

| t₀ | (a) (330) | (b) (330)+(220) | (c) (330)+(331)+(220) | (b2) (330)+(430)† | (c2) (330)+(331)+(430)† |
|---|---|---|---|---|---|
| 0 | 4.180×10⁻¹ | 1.398×10⁻¹ | 3.401×10⁻² | 3.046×10⁻¹ | 5.995×10⁻² |
| +10 | 4.694×10⁻² | 2.154×10⁻² | 6.171×10⁻⁴ | 2.612×10⁻² | 1.026×10⁻³ |
| +20 | 1.826×10⁻³ | 1.658×10⁻³ | 3.576×10⁻⁵ | 7.263×10⁻⁴ | 3.673×10⁻⁴ |

† m-correct partner. Prediction tested: D₂₂₀(h33) ≟ μ₃₂←₂₂₀·A₂₂₀(t₀)
with A₂₂₀ from Exp.1(a) at the same t₀ (0.97618/0.41620/0.17729 at
t₀=0/10/20; predicted |D| = 0.06760/0.02882/0.01228):

| model | t₀=0 | t₀=+10 | t₀=+20 |
|---|---|---|---|
| (b) |D_fit| = 0.02608, ratio 0.386, Δφ −23.6° | 0.005825, 0.202, −126.4° | 2.311×10⁻⁴, 0.0188, +117.6° |
| (c) |D_fit| = 0.01772, ratio 0.262, Δφ −56.6° | 0.001716, 0.0595, −154.7° | 4.626×10⁻⁴, 0.0377, −136.9° |

A genuine mixing component would keep D/prediction constant in magnitude
*and* phase across t₀. Instead the ratio collapses by 10–20× and the
phase swings by >100°: the (2,2,0) basis is absorbing early-time
nonlinear/overtone residuals in h33 (note (a) alone is terrible at t₀=0,
and even the physical (430) basis is beaten by the (220) basis as an
absorber at t₀=0/10). At late t₀ the fitted (220)-in-h33 coefficient is
∼2–4% of the (m-forbidden) prediction, i.e. consistent with zero physical
mixing. This is consistent with Dhani & Sathyaprakash (2021) for the
leading m=3 mode (3,3): minimally affected by mixing (their Fig. 3);
at t₀=+20 (330)-only already achieves 1.8×10⁻³ and the m-correct (430)
coefficient is only 6.68×10⁻⁴ vs |(330)|=0.01123 in h33 (model b2).
No μ-prediction for (430) is possible from this npz (needs h43, absent).

### Experiment 3 — m-correct mixing in h32 (Fig. `fig_h32_fit_t0_0.png`)

Spherical h32 = Σ_l μ³₂←_{l20} C_{l20} e^{−iω_{l20}t} + overtones…
Fitting bases (320),(220) gives coefficients D₃₂₀=μ₃₂←₃₂₀C₃₂₀ and
D₂₂₀=μ₃₂←₂₂₀C₂₂₀^sphd, with C₂₂₀^sphd = A₂₂₀^{h22}/μ₂₂←₂₂₀ from Exp.1(a).

| t₀ | (a) (320) | (b) (320)+(220) | (c) (320)+(321)+(220) | (b2) (320)+(220)+(420) |
|---|---|---|---|---|
| 0 | 8.956×10⁻¹ | 6.520×10⁻² | 2.034×10⁻² | 4.742×10⁻² |
| +10 | 3.240×10⁻¹ | 5.762×10⁻³ | 1.920×10⁻³ | 4.733×10⁻³ |
| +20 | 3.402×10⁻¹ | 1.053×10⁻³ | 9.168×10⁻⁵ | 6.553×10⁻⁴ |

That (320)-only fails even at t₀=+20 (M=0.34) while +(220) reaches
∼10⁻³ is Dhani & Sathyaprakash's "mixing dominant for sub-leading modes"
in its starkest form. Coefficient test D₂₂₀ vs μ₃₂←₂₂₀·C₂₂₀^sphd
(predicted |D| = 0.06777/0.02889/0.01231 at t₀=0/10/20):

| model | t₀=0: ratio, Δφ(μ), Δφ(conj μ) | t₀=+10 | t₀=+20 |
|---|---|---|---|
| (b) | 0.706, −45.6°, −26.9° | 1.004, −32.6°, −14.0° | 0.955, −18.0°, +0.7° |
| (c) | 0.937, −47.0°, −28.3° | 1.006, −25.6°, −6.9° | 0.9995, −15.8°, +2.9° |
| (b2) | 0.758, −46.5°, −27.9° | 1.000, −31.3°, −12.7° | 0.967, −17.5°, +1.1° |

**Magnitude: reproduced.** With the (3,2,1) overtone included (model c),
fit/prediction = 0.937 (t₀=0, still contaminated), 1.006 (t₀=10),
0.9995 (t₀=20). **Phase: convention-dependent.** Δφ vs conj(μ) shrinks
toward zero at late t₀ (+2.9° at t₀=20, −6.9° at t₀=+10), while vs μ it
sits at ≈ −2·arg μ = −18.7° (the μ↔conj(μ) offset is exactly 2×9.33°).
So in this SXS-data convention the effective coefficient is
conj(postmerger μ) = Stein's C (1908.10377) to within a few degrees at
late t₀; the residual early-t₀ phase error (−28° even for conj μ at
t₀=0) tracks the nonlinear contamination that also spoils the t₀=0
magnitude. Following the task guidance, magnitude is the primary
comparison; the phase is reported with this caveat, not claimed as
exact. (Dropping the /μ₂₂←₂₂₀ correction changes ratios by <0.3% —
see `abs_pred_mu32xA220raw` in `mixing_h32.csv`.)

## Limitations

Fixed (M_f,a_f) only — no (M_f,a_f)-grid/ε reproduction (Dhani 2020
Figs. 4–7, 2021 §IV not attempted); single-mode fits rather than
Dhani & Sathyaprakash's simultaneous same-m fits (shared spheroidal
amplitudes); 80M window vs Dhani's 90M; q=1.22 (2,2) mirrors are near
the noise floor by construction, and model (d) is ill-conditioned
(cond ∼10⁸); no second NR resolution in the npz, so no NR-noise-floor
comparison; SXS:BBH:0305 initial spins ≠ 2021 paper's non-spinning set.

## Files

- `fit_mirrors_mixing.py` — script (embedded constants + provenance above)
- `results/mirror_fits.csv`, `results/mixing_h33.csv`,
  `results/mixing_h32.csv`, `results/fit_amplitudes.csv` (all fitted
  coefficients at t₀ and at peak), `results/summary.json`
- `results/fig_mirror_mismatch.png` (Exp.1 mismatch vs t₀),
  `results/fig_h33_fit_t0_0.png` (task-required h33 overlay at t₀=0),
  `results/fig_h32_fit_t0_0.png` (m-correct mixing overlay)
