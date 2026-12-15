# 04 · Baibhav et al. systematics — start-time bias × noise (arXiv:1710.02156 + 1809.03500)

**Status: PARTIAL (by design — a simplified bridge experiment, not a rerun of
either paper).** The qualitative claims of Baibhav et al. (2017) about
single-mode start-time bias and multimode improvement are reproduced
quantitatively on SXS:BBH:0305; the coloured-noise detectability machinery of
Baibhav & Berti (2018) is *not* reproduced (no PSD, no GLRT, no angular modes).

**Papers (PDFs in `references/papers/`, numbers below quoted from their text/tables):**

- V. Baibhav, E. Berti, V. Cardoso & G. Khanna, "Black Hole Spectroscopy:
  Systematic Errors and Ringdown Energy Estimates", arXiv:1710.02156 (2017),
  PRD 97, 044048 (2018).
- V. Baibhav & E. Berti, "Multi-mode black hole spectroscopy", arXiv:1809.03500
  (2018).

**Ours:** `noise_injection_test.py` (seeded, Windows numpy/scipy, ~2 min for the
default run; 131 s measured) → `results/` (CSVs, `summary.json`, 4 figures).

---

## 1. What the two papers actually did

### 1.1 Baibhav et al. (2017, 1710.02156) — noiseless systematics only

*Simulation setup (§II).* Illustrative comparable-mass tests use **nonspinning
SXS waveforms with mass ratios q = 1 (SXS:BBH:0180) and q = 3 (SXS:BBH:0183)**,
plus point particles falling into a nonrotating BH. For comparable-mass SXS
waveforms they fit the Penrose scalar Ψ₄ ("known to yield slightly better QNM
fits"; conclusions unchanged for strain h); for point-particle evolutions they
fit strain h. The (2,2), (3,3), (2,1) modes are extrapolated to infinite
extraction radius with a second-order polynomial. There is **no detector
noise and no SNR anywhere in this paper** — it is a study of theoretical/
numerical systematics at effectively infinite SNR.

*Fits (two variants, §II).* Ringdown model Eq. (1),
`rΨ₄_lm = Θ(t−t⁰_lm) Σₙ B_lmn exp[i(ω_lmn(t−t⁰_lm)+φ_lmn)]`, fitted by
least squares from a start time `t⁰_lm` scan (Figs. 1–2: `t⁰₂₂−t²²_peak` from
0 to 20M):

- **Method (i)** — all `(ωʳ, ωⁱ, B, φ)` free: 4N parameters for an N-mode fit.
  Errors are the fractional differences of the recovered fundamental
  ω₂₂₀ from BH-perturbation-theory values (Fig. 1: thick δωʳ/ωʳ, thin δωⁱ/ωⁱ,
  N = 1, 2, 3 modes shown).
- **Method (ii)** — frequencies constrained to be Kerr functions of
  `(M_f, a_f)`: only 2N+2 parameters. Fig. 2 shows δa_f and δM_f/M_f.

*Quoted findings (text, not digitized from curves).*

- Abstract: "(i) a determination of the fundamental l = m = 2 quasinormal mode
  to within 1% or better requires the inclusion of at least the first
  overtone, and preferably of the first two or three overtones; (ii) a
  determination of the black hole mass and spin with precision better than 1%
  requires the inclusion of at least two quasinormal modes for any given
  angular harmonic mode (l, m)."
- "BHs are poor oscillators, so ωʳ is always easier to determine than ωⁱ, and
  δωʳ/ωʳ is typically an order of magnitude smaller than δωⁱ/ωⁱ" (§II).
- Including N = 4 modes "would not further improve the agreement" for SXS
  waveforms; for point particles into Schwarzschild, δωʳ/ωʳ ~ 10⁻⁴ and
  δωⁱ/ωⁱ ~ 10⁻³ are reached (§II).
- Mass/spin accuracy (Fig. 2, method ii) is "comparable to the accuracy in the
  poorest determined quantity (i.e., ωⁱ)"; errors "currently saturate at
  ~10⁻³" for comparable-mass SXS waveforms (§II) — the paper's motivation for
  worrying about LISA-band (SNR ~10³) systematics.
- Conclusions (§IV): "no precise tests of GR nor any accurate measurement of
  BH masses or spins are possible with single-mode templates: two or three
  modes are necessary."
- §II/Fig. 3 also report a *spurious* (3,3)-fundamental frequency contaminating
  the (2,2) component of unequal-mass SXS waveforms (fits to BBH:0183 q=3,
  BBH:0056 q=5, BBH:0063 q=8), and note (citing Zimmerman & Chen) a spurious
  (4,4)-fundamental contamination at q=1. They flag this as unresolved and
  possibly gauge/extraction-related.
- §III defines EMOP (energy-maximized orthogonal projection) ringdown energies
  and start times (Eq. 2), with spin-dependent fits Eq. (3)–(5) and coefficients
  in Table I (e.g. for (2,2): mean fit error 0.64%, max 3.63%). These EMOP
  energy fits are the input to the 2018 detectability paper ([25] there =
  this paper). EMOP energies themselves are **not** tested here.

### 1.2 Baibhav & Berti (2018, 1809.03500) — coloured-noise horizons, no injections

*Setup (§II).* A frequency-domain **Generalized Likelihood Ratio Test** for one
subdominant mode at a time (Eqs. 1–9): hypotheses H₁ (mode present with unknown
amplitude A) vs H₂ (noise only); detection if `ρ_crit = Â‖h_lm‖ > γ`, with
`ρ_crit = Q⁻¹(P_d) − Q⁻¹(P_f)` (Eq. 9). Example quoted in the paper:
`(P_f, P_d) = (10⁻⁶, 0.99)` gives ρ_crit = 7.08, "close to the threshold of 8
used by the LIGO Scientific Collaboration. We will follow the LIGO convention
and choose … ρ_crit = 8."

*SNR definitions.* The matched-filter SNR with coloured noise is
`ρ² = 4∫₀^∞ |h̃(f)|²/S_h(f) df` (Eq. 10), and for a fundamental (n=0) angular
mode, `ρ²_lm = (M A_lm Ω_lm/r)² τ_lm/(2 S_h(f_lm))` (Eq. 15), with amplitude
from the radiated energy via Eq. (16)–(17) using the 2017 EMOP fits. They
explicitly **abandon** the time-domain white-noise definition
`ρ = ‖Σ h_lm‖/σ` of Berti et al. (2007) [14] because "the simplifying
assumptions made in [14] lead to a detector-independent criterion" (§II-A).
PSDs used: **Advanced LIGO at design sensitivity, Voyager, ET-B** (footnote 1:
ET-B PSD URL), and **LISA** (Cornish & Robson model, 4 years of galactic
confusion; horizons depending on the uncertain low/high-frequency ends are
drawn dashed in Fig. 1).

*Scope limits stated in the paper:* only **fundamental (n=0) modes of each
angular multipole** (2,2), (3,3), (2,1), (4,4), …, up to (7,7) in Fig. 1 —
*not* overtones n>0 of (2,2). Dominant modes are assumed known and subtracted;
"we also ignore the parameter estimation noise that arises from subtracting
imperfectly estimated dominant modes" (§II). GR is assumed throughout (§IV).
There are **no time-domain noise injections and no start-time scans** in this
paper.

*Quoted numbers (Fig. 1 / Tables I–II / §III text).* Horizon = distance where
optimally-oriented ρ_opt = 8 (`z_h`, with median-sky response redshift `z_0.5`
at f_d = 0.5 in parentheses in the tables). Advanced LIGO design, nonspinning
q=1.5 (Table I):

| M_s (M☉, remnant source frame) | (2,2) z_h (z_0.5) | (3,3) | (2,1) | (4,4) |
|---|---|---|---|---|
| 50 | 0.21 (0.06) | 0.01 (0.01) | 0.01 (0.00) | 0.00 (0.00) |
| 100 | 0.80 (0.19) | 0.04 (0.02) | 0.03 (0.01) | 0.01 (0.00) |
| 500 | 1.25 (0.60) | 0.32 (0.15) | 0.12 (0.04) | 0.11 (0.04) |
| 1000 | 0.65 (0.40) | 0.30 (0.15) | 0.08 (0.03) | 0.16 (0.07) |

Text (§III): AdvLIGO design could see the dominant (2,2) from a
"≈60 M☉ GW150914-like binary out to redshifts z ≃ 0.36", but z ≃ 0.87 for two
~50 M☉ BHs; ET could see (3,3) and (2,1) from a GW150914-like binary out to
z ~ 0.1, and the (2,2) out to z ~ 15 (optimal orientation). Detection-probability
numbers (§III-B, Fig. 5): ρ_opt required for 50% (95%) detection probability is
24.5 (98) for (2,2), 17.8 (67.3) for (3,3), 20.8 (121.2) for (4,4); for (2,2),
f_d = 0.36, 0.63, 0.84, 0.95 at ρ_opt = 20, 30, 50, 100. LISA "can detect
ringdown modes from essentially all multipolar components … up to l = m = 7"
(Fig. 1, §III). The authors caution (§IV) that their EMOP-based excitations are
more conservative than matched-filtering-based estimates of Ref. [27] there.

### 1.3 Stage-3.2 (Gao et al.) context already in this repo

`reproduction/03_modern_papers/02_gao_.../EXPLANATION.md` ran a noiseless
supported-mode diagnostic on the stage-1 BBH:0305 mismatch grid (smallest N
reaching within 2× of the best mismatch at that t₀): **6 at t₀≈−0.7M, 3 at
+9.7M, 1 at +20.1M, 1 at +30.5M, 0 at +39.2M** (global floor 6.63×10⁻⁷). I.e.
noiseless data support many overtones only near/before the peak; by +20M only
the fundamental (+1) is supported. §3.3 below compares this with the *noisy*
coefficient-recovery limits found here.

---

## 2. Our simplified experiment (deviations are the point)

`noise_injection_test.py` (default: 20 realisations; seed 20261215):

| Item | Choice here |
|---|---|
| NR signal | SXS:BBH:0305 h₂₂ Lev6 (`data/sxs/h0305.npz`), peak-aligned (t=0 at peak \|h₂₂\|, t_peak=3692.6469M), segment t∈[0,90]M: 901 samples, dt≈0.09998M. Remnant M_f=0.9520329M, χ_f=0.6920852 (metadata_0305.json). |
| Synthetic control | Stage-1 N=7 sum `Σₙ Cₙ e^{−iωₙt}` at t₀=0, Cₙ from `01_.../results/tables/coeffs_0305.csv` (t₀=0 row) and ωₙ from `qnm_omegas_0305.csv` (total-mass units). RMS[0,90]M: NR 0.15463, synth 0.15463 (nearly identical, as expected: stage-1 N=7 mismatch at t₀=0 is 6.73×10⁻⁷). |
| Noise | **White** complex Gaussian, time domain, independent per sample. **SNR_rms ≡ RMS(signal)/RMS(noise) over the full [0,90]M window** ∈ {10, 20, 50, 100} + noiseless. Noise RMS is fixed per SNR across t₀, so the *in-window* effective RMS ratio falls at late t₀ (NR in-window signal RMS: 0.1546, 0.0993, 0.0503, 0.0236, 0.0110 at t₀=0,10,20,30,40; at SNR_rms=10 the in-window ratio at t₀=40M is 10×0.0110/0.1546 ≈ 0.71). Common random numbers: one standardised draw per realisation index (seed 20261215) is rescaled across SNRs/signals and shared across t₀ (one detector-data realisation analysed at several start times). |
| Fit (a) fundamental-only | (A, ω) both free, `scipy.optimize.least_squares` TRF with wide bounds (stage-1 used unbounded LM on noiseless data; bounds here never bind — `n_at_bound=0` in all 810 fundamental fits). Starts at true ω₂₂₀ / max\|h\|, as in stage-1. Windows [t₀,90]M, t₀∈{0,10,20,30,40}M. → bias/scatter of Re/Im ω₂₂₀, quoted as δReω/Reω₂₂₀ (= δf₂₂₀/f₂₂₀) and δImω/Imω₂₂₀, and M_fω. True M_fω₂₂₀ = 0.529123 − 0.081087i. |
| Fit (b) fixed-ω N=7 | Linear least squares (precomputed pseudo-inverse per t₀; same optimum as stage-1 `lstsq`), n=0..7. Reference amplitudes for relative errors = **peak-anchored coefficients propagated to t₀**, `Cₙ e^{−iωₙt₀}`, for *both* signals (exact truth for synth; physical excitation for NR). Using the NR refit-at-t₀ amplitudes as denominators instead would be misleading — they are ill-conditioned cancellation artefacts at late t₀ (stored separately as `abs_C_NR_noiseless_refit_at_t0` in `n7_summary.csv`; cond(N=7 design) ≈ 9.8×10⁴–1.05×10⁵). |
| Fit (c) multimode free-ω (supplemental) | Baibhav method (i) with k=2,3 modes, all (Aₙ,ωₙ) free, per-mode wide bounds anchored at true ωₙ (mode identity), amplitudes initialised from the linear fit at true ω. Noiseless at all t₀; noisy at SNR_rms=10,100 and t₀=0,10,20M. Bound hits are flagged (`n_at_bound`). |
| "Recoverable" criterion (ours) | rms\|Cₙ^rec − Cₙ^ref\|/\|Cₙ^ref\| < 1.0 (noise-dominated threshold; <0.5 also tabulated), contiguous from n=0 (`recoverable_summary.csv`). This is a *coefficient-recovery* criterion, **not** the 2018 GLRT ρ_crit=8 mode-detectability criterion. |

**Deviations from the papers (explicit):**

1. **White noise, not coloured.** No aLIGO/ET/LISA PSD was implemented
   (the optional FFT-colouring variant was not done). White noise is the
   Berti et al. (2007) assumption that 1809.03500 (§II-A) deliberately moves
   away from; with a coloured PSD each mode is weighted by S_h(f_mode)
   (their Eq. 15), so per-mode effective SNRs and scatter would differ.
   **Our SNR_rms must not be compared numerically with their ρ, ρ_opt or
   ρ_crit=8** — different definitions (per-sample RMS ratio here vs
   frequency-domain matched filter there).
2. **Single spinning sim** (BBH:0305: reference q=1.221, χ₁=+0.33, χ₂=−0.44)
   vs their nonspinning q=1/q=3 SXS + Schwarzschild point particles.
3. **Strain h₂₂**, not Ψ₄ (they checked conclusions are similar; our synth
   control confirms the [0,90]M NR segment is described by the N=7 model to
   stage-1 mismatch 6.73×10⁻⁷, but the raw v3 strain contains memory —
   stage-1/03b investigations — which may contribute at the ~0.4% level to
   the t₀=40M Im bias, see §3.1).
4. **Fixed long end window [t₀,90]M** for every fit (stage-1/Giesler
   convention); 1710.02156 §II specifies the start-time scan (Figs. 1–2:
   0–20M) in terms of fits from t₀ (Eq. 1) without our [+90M] convention.
5. **No Bayesian marginalisation, no Kerr-enforced (M_f,a_f) fit** (their
   method (ii) is therefore *not* tested), no GLRT/ρ_crit thresholding, no
   sky-location/inclination averaging, no EMOP energies.
6. Fits are **initialised at the true ω** (local fits, as in stage-1); a blind
   search could do worse. Fundamental fit uses bounded TRF instead of
   stage-1's unbounded LM (bounds never bind for fit (a); they do bind for
   some multimode fits at late t₀/low SNR, flagged in the CSVs).
7. Synth "inf" (noiseless) N=7 rows at t₀≥30M are not exactly zero-error:
   the pseudo-inverse truncates the (near-)null high-n directions at late
   t₀ (`n7_summary.csv`, snr_rms=inf). This is itself an ill-conditioning
   diagnostic, kept as-is.

Outputs: `fundamental_fits.csv` (810 rows), `n7_fits.csv` (6480),
`multimode_fits.csv` (500), `fundamental_summary.csv`,
`multimode_summary.csv`, `n7_summary.csv`, `recoverable_summary.csv`,
`summary.json`, figures `fundamental_bias_vs_t0.png`,
`multimode_bias_vs_t0_noiseless.png`, `n7_amplitude_scatter_vs_n.png`,
`waveform_noise_illustration.png`. Rerun (from repo root):
`C:\Python314\python.exe reproduction\05_more_papers\04_baibhav_systematics\noise_injection_test.py`
(script paths are relative to itself, so absolute-path invocation also works).

---

## 3. Results (all numbers from `results/` of the default 20-realisation run)

### 3.1 Fundamental-only fits: systematic bias dwarfs noise scatter early

Noiseless fractional biases (NR; synth in parentheses where different),
δRe ≡ δf₂₂₀/f₂₂₀:

| t₀ (M) | δReω/Reω₂₂₀ noiseless | δImω/Imω₂₂₀ noiseless | SNR_rms=10 δRe mean±std | SNR_rms=100 δRe mean±std | SNR_rms=10 δIm std |
|---|---|---|---|---|---|
| 0 | −12.81% | −29.67% | −12.79 ± 0.10% | −12.81 ± 0.01% | 0.37% |
| 10 | −4.26% (−4.26%) | −11.18% (−11.20%) | −4.29 ± 0.10% | −4.26 ± 0.01% | 0.61% |
| 20 | −0.93% (−0.97%) | −2.11% (−2.09%) | −0.97 ± 0.24% | −0.93 ± 0.02% | 1.31% |
| 30 | −0.20% (−0.19%) | −0.09% (−0.25%) | −0.10 ± 0.61% | −0.20 ± 0.06% | 3.72% |
| 40 | −0.00% (−0.03%) | −0.41% (−0.02%) | +0.05 ± 1.90% | +0.00 ± 0.19% | 9.82% |

(Full means/medians/stds per SNR in `fundamental_summary.csv`; noiseless
M_fω₂₂₀ at t₀=0 is 0.4613 − 0.0570i vs true 0.5291 − 0.0811i.)

- **Bias is essentially SNR-independent; scatter ∝ 1/SNR_rms.** At t₀=0 the
  mean δRe bias moves by <0.03 percentage points from SNR_rms=10 to ∞, while
  the std falls 0.10% → 0.05% → 0.02% → 0.01% (SNR 10/20/50/100; exact 1/SNR
  scaling is partly built in by the common-random-numbers design, and the
  linearised estimator). Systematics/statistical ratio at t₀=0: ~128σ at
  SNR_rms=10, ~1280σ at SNR_rms=100. At t₀=20M: bias −0.93% vs std 0.24%
  (SNR 10) / 0.02% (SNR 100). The crossover where |bias| ≈ std lies between
  t₀=20–30M at SNR_rms=10 and between 30–40M at SNR_rms=100 — after that,
  noise (especially in Imω: std 9.8% at t₀=40M, SNR_rms=10) dominates.
- **NR ≡ synth control.** Noiseless Re biases agree to ≤0.04 percentage
  points at every t₀, and noisy means/stds/recoverable tables match at the
  same level. The early fundamental bias is therefore **omitted-overtone
  contamination**, not an NR-specific tail/gauge effect, at least over
  [0,90]M for this sim. The one exception: t₀=40M Im bias, NR −0.41% vs
  synth −0.02% (0.4% level; plausibly the raw-v3 memory/tail residual —
  cf. docs/03b — but not isolated here).
- δIm is always the larger error (bias and scatter), confirming the
  direction of Baibhav's "ωʳ easier than ωⁱ" remark, though for N=1 here
  the ratio is ~2–3×, not a full order of magnitude (see §3.2 for multimode).

### 3.2 Multimode free-ω fits: helps enormously for Re early; Im lags; hurts late/low-SNR

Noiseless NR fractional biases of ω₂₂₀ (method (i), cf. their Fig. 1):

| t₀ | N=1 δRe / δIm | N=2 δRe / δIm | N=3 δRe / δIm |
|---|---|---|---|
| 0M | −12.81% / −29.67% | **+0.37% / −25.07%** | **−0.25% / +12.46%** |
| 10M | −4.26% / −11.18% | **+0.44% / −2.21%** | **−0.14% / +0.26%** |
| 20M | −0.93% / −2.11% | −0.04% / +0.12% | +0.04% / −0.53% (bound hit) |

- With 1–2 overtones included, **Re bias at t₀=0 collapses from −12.8% to
  |δRe| ≤ 0.37%** (noiseless and at SNR_rms=100: N=2 +0.37±0.03%, N=3
  −0.20±0.22%), i.e. the "≥1 overtone, preferably 2–3" claim is confirmed
  for f₂₂₀ in this setup. At t₀=10M, N=3 is best (δRe −0.14%, δIm +0.26%
  noiseless; SNR_rms=100: −0.09±0.15%, +0.53%).
- **Imω does *not* come along at t₀=0:** N=2 leaves δIm = −25%, N=3 leaves
  +12% (noiseless NR; synth nearly identical: −25.0%, +11.6%). Only by
  t₀=10M do N=2/N=3 bring δIm to ~2%/0.3%. This is stronger ωⁱ-lagging than
  Baibhav's Fig. 1 suggests ("typically an order of magnitude smaller" for
  δωʳ — here δIm/δRe ≈ 68 for N=2 at t₀=0). Possible reasons (not
  disentangled here): our long [t₀,90]M window weights the fundamental's
  late-time phase heavily while the unmodelled n≥3 modes live in the first
  ~1M; per-mode bounds; initialisation at true ω (synth N=2/N=3 biases are
  then mostly the effect of the *omitted* n≥k modes, by construction).
  Treat the t₀=0 Im numbers as setup-specific, not as a contradiction of
  their Fig. 1 (different sims q=1/3 nonspinning, Ψ₄, fit windows).
- **Multimode free-ω can hurt when overtones are absent.** At t₀=20M,
  SNR_rms=10: N=2/N=3 fits hit bounds in 13/20 and 18/20 realisations with
  Re std 3.5%/5.4% (medians −0.45%/−0.12% — the mean/std, not the median,
  is the honest summary), far worse than fundamental-only (std 0.24%).
  At t₀=10M, SNR_rms=10, N=3 hits bounds in 14/20 (std 5.9%). At
  SNR_rms=100 the multimode fits are well-behaved (few/no bound hits at
  t₀=0,10M). Lesson identical in spirit to Gao/stage-3.2: adding modes the
  window no longer supports trades bias for variance/instability.
- Synth multimode noiseless biases at t₀≥20M are ~0.000% because the fit
  starts at the true ω and the omitted modes have decayed — do not quote
  those as accuracy; the NR column is the meaningful one.

### 3.3 Fixed-ω N=7 amplitudes: when do overtones become unrecoverable?

`recoverable_summary.csv` (max contiguous n with rms relative coefficient
error < 1.0; <0.5 in parentheses). NR and synth agree on the whole tested
grid:

| t₀ | SNR_rms=10 | 20 | 50 | 100 | noiseless |
|---|---|---|---|---|---|
| 0M | n≤2 (n≤2) | n≤3 (n≤2) | n≤6 (n≤4) | n≤7 (n≤6) | NR n≤7 / synth n≤7 |
| 10M | n≤0 (n≤0) | n≤1 (n≤0) | n≤1 (n≤1) | n≤1 (n≤1) | NR n≤1 / synth n≤7 |
| 20M | n≤0 | n≤0 | n≤0 | n≤0 | NR n≤0 / synth n≤7 |
| 30M | n≤0 | n≤0 | n≤0 | n≤0 | NR n≤0 / synth n≤5 |
| 40M | n≤0 (even n=0 fails <0.5: rms_rel=0.62) | n≤0 | n≤0 | n≤0 | NR n≤0 / synth n≤4 |

Crossing SNR_rms values (where rms_rel = 1), from rms_rel×SNR_rms ≈ const
(exact for this linear estimator with common random numbers; crossings
≤100 are interpolations on the tested grid, >100 are 1/SNR extrapolations,
labelled as such):

- **t₀=0M:** n=0: ~0.1, n=1: ~1, n=2: ~4, n=3: ~12, n=4: ~22, n=5: ~33,
  n=6: ~45, n=7: ~58. (Synth SNR_rms=10 rms_rel by n:
  0.013, 0.103, 0.443, 1.161, 2.174, 3.290, 4.502, 5.796.)
- **t₀=10M:** n=1 crosses at SNR_rms ≈ 18; n=2 would need ≈ 451
  (extrapolated, untested).
- **t₀=20M:** n=1 would need ≈ 199 (extrapolated, untested).

Mechanism: the *absolute* coefficient noise floor from the pseudo-inverse is
roughly t₀-independent (columns are localised within ~τₙ after t₀; e.g.
synth SNR_rms=10 std|C₂| = 3.58 at t₀=0 vs 3.38 at t₀=10M), while the
physical amplitude at t₀ decays as `|Cₙ|e^{−t₀/τₙ}` (n=1: 4.28 → 0.33 → 0.025
at t₀=0/10/20M). Relative error therefore explodes with t₀ even at
SNR_rms=100.

*Comparison with stage-3.2 Gao counts* (noiseless, mismatch-based min N
within 2× of best: 6, 3, 1, 1, 0 at t₀≈−0.7, +9.7, +20.1, +30.5, +39.2M):
the *pattern* matches — overtone support collapses by t₀≈20M in both
diagnostics — but the definitions differ (Gao: smallest N whose *waveform
mismatch* is within 2× of the best; here: largest n whose *coefficient*
matches the propagated physical amplitude). Two differences are worth
noting: (i) at t₀≈10M Gao's noiseless diagnostic still *needs* N=3 modes for
the waveform, whereas noisy coefficient recovery at SNR_rms≤100 fails
already at n=2 (physical |C₂(10M)| = 0.15 vs absolute noise ≫ that); the
waveform can still be fit well by coefficients that are individually
meaningless. (ii) NR noiseless "recoverable vs propagated" fails at
n≥2 already at t₀=10M (n≤1) — the NR refit-at-t₀ coefficients differ from
the propagated peak-anchored ones by ≫100% for n≥2 (e.g. |C₂|: refit 0.64
vs propagated 0.15 at t₀=10M, from stage-1 `coeffs_0305.csv`) because
cond≈10⁵ amplifies the ~10⁻⁶-mismatch NR-vs-model residual into the
null-ish high-n directions. Late-t₀ high-n NR coefficients should not be
interpreted physically (the stage-1/Gao lesson), with or without noise.

### 3.4 Verdict vs the papers' claims

| Claim | Verdict here |
|---|---|
| 1710: single-mode fundamental is biased ≫1% at early t₀; bias falls as t₀ increases and overtones decay. | **Confirmed, stronger:** −12.8% (Re) / −29.7% (Im) at t₀=0M → −0.2%/−0.1% at 30M for BBH:0305, window [t₀,90]M. Bias is SNR-independent (systematic ≫ statistical until t₀≈30M at SNR_rms=100, ≈20–30M at SNR_rms=10). NR≡synth control ⇒ omitted-overtone contamination, not NR artefacts, drives it. |
| 1710: ≥1 overtone (preferably 2–3) needed for ω₂₂₀ to ~1%. | **Confirmed for Re, qualified for Im:** N=2,3 free-ω fits give \|δRe\|≤0.44% at t₀=0,10M (noiseless and SNR_rms=100). δIm at t₀=0 remains −25% (N=2) / +12% (N=3) in *our* long-window setup — Im needs more modes and/or later t₀ (by 10M, N=3: δIm≈+0.3%). Setup differences (sim, window, Ψ₄ vs h, bounds/init) preclude a direct Fig. 1 number-for-number comparison; we do not digitize their curves. |
| 1710: δωʳ typically ~10× smaller than δωⁱ. | **Confirmed in direction, magnitude varies:** N=1 bias ratio δIm/δRe ≈ 2.3–2.6 at t₀≤20M; multimode N=2 at t₀=0 ratio ≈ 68. Scatter ratio (SNR_rms=10, t₀=0): 0.37%/0.10% ≈ 3.7. |
| 1710 method (ii): (M_f,a_f) to <1% needs ≥2 modes. | **Not tested** (no Kerr-enforced fit implemented). Indirectly consistent: fundamental-only ω errors of 4–13% (t₀≤10M) would map to ≳% (M_f,a_f) errors. |
| 1710: SXS systematics saturate ~10⁻³. | **Not tested as stated** (different sim/window; saturation is a claim about NR-vs-theory residuals at high SNR). For scale only: our NR multimode Re residuals at t₀=30M are ~0.1% (N=2: −0.12%), the same order — not evidence for/against their saturation claim. |
| 1809: ρ_crit=8 GLRT detectability with coloured PSDs; AdvLIGO design cannot see subdominant angular modes of stellar-mass binaries; ET/LISA progressively can. | **Not tested** (no PSD, no angular modes (3,3)/(2,1)/(4,4), no GLRT, no sky averaging). Bridge lesson only: SNR *definitions* matter — our per-sample SNR_rms=10 already yields 0.10% Re-scatter at t₀=0 because ~900 samples / many cycles average down, so SNR_rms=10 here ≠ ρ=10 in their Eq. (10) sense, and neither maps onto ρ_crit=8 without a PSD and a total mass. |
| Gao/stage-3.2: overtone support collapses with t₀. | **Confirmed in noisy coefficient-recovery form:** max recoverable n falls from 7 (t₀=0, SNR_rms=100) to 1 (t₀=10M, SNR_rms≥20) to 0 (t₀≥20M, all tested SNRs ≤100), tracking the noiseless supported-N collapse (6 → 3 → 1 → 0) but stricter at intermediate t₀. |

**Bottom line.** Baibhav et al.'s central warning survives contact with
noise: at early start times the fundamental-mode *systematic* (omitted
overtones) is one to three orders of magnitude larger than the statistical
scatter even at SNR_rms=100, and including 1–2 overtones removes the Re-frequency
bias — provided the fit window still contains the overtones. At late start
times the situation inverts: overtones have decayed below the (t₀-independent)
coefficient noise floor, multimode fits become unstable, and fundamental-only
is both adequate (bias ≲0.2% by t₀=30M) and better (smallest scatter).
Start-time choice is thus a bias–variance tradeoff, exactly the systematic
the two Baibhav papers bracket from opposite ends (infinite-SNR systematics
in 2017; finite-SNR detectability thresholds in 2018) — but a quantitative
comparison with 1809.03500 requires coloured PSDs and matched-filter SNRs,
which this simplified white-noise test deliberately does not implement.

## 4. Files

- `noise_injection_test.py` — seeded experiment (this folder). Default run
  writes everything below; `--nreal`/`--snrs`/`--outdir` options exist for
  quick tests (e.g. `--nreal 3 --outdir results/prototype`).
- `results/fundamental_summary.csv`, `multimode_summary.csv`,
  `n7_summary.csv`, `recoverable_summary.csv` — aggregated tables quoted above.
- `results/fundamental_fits.csv` (810), `n7_fits.csv` (6480),
  `multimode_fits.csv` (500) — per-realisation rows.
- `results/summary.json` — config, definitions, noiseless biases, headline
  per-(signal,SNR,t₀) numbers, recoverable table, caveats.
- `results/figures/fundamental_bias_vs_t0.png` — required fundamental-bias
  figure (mean ± 1σ vs t₀, per SNR_rms, NR top / synth bottom).
- `results/figures/multimode_bias_vs_t0_noiseless.png` (N=1/2/3 comparison),
  `n7_amplitude_scatter_vs_n.png` (coefficient scatter vs n),
  `waveform_noise_illustration.png` (one realisation, SNR_rms=10/50).

**Next steps if pursued:** (1) colour the noise with an aLIGO-design-like PSD
via FFT filtering at an assumed total mass and re-express SNR as matched-filter
ρ (Eq. 10 of 1809.03500), checking whether the 1/SNR scatter scalings and
crossing SNRs survive; (2) add the Kerr-enforced (M_f,a_f) multimode fit
(1710.02156 method ii); (3) repeat on a nonspinning q=1 sim (their BBH:0180
setup) and on Ψ₄ to isolate window/observable effects on the t₀=0 δIm lag.
