# 03 · Gao et al. (2025) greedy QNM extraction — scoped implementation on BBH:0305 + qnmfits audit

**Citation.** Gao et al., "Robustness of extracting quasinormal mode
information from black hole merger simulations", arXiv:2502.15921v2
(16 Jul 2025). PDF: `references/papers/2502.15921_*.pdf` (26 pp.;
algorithm extracted with PyMuPDF in WSL at
`/home/adi/astroproject/ringdown-review/.venv`).
Companion code paper for the audit: Magaña Zertuche, Gao, Finch &
Cook, "Multimode ringdown modelling with `qnmfits` and
`KerrRingdown`", arXiv:2502.03155.

**Data/frequencies.** `data/sxs/h0305.npz` `h22`, peak-aligned
(`t=0` at peak `|h22|`, stage-1 convention); frequencies from stage 1
`qnm_omegas_0305.csv` (prograde (2,2,n,+), n=0..7, total-mass units,
M_f=0.95203, χ_f=0.69209). Fit window `[t0, 90]M` throughout (task /
stage-1). Builds on, and does not duplicate, the stage-3.2 threshold
diagnostic (`03_modern_papers/02_gao_etal_2502.15921_overtone_robustness/`).

## Status: PARTIAL (scoped single-spherical-mode implementation + completed qnmfits audit)

Done: Variant A/B1/B2 below, end-to-end (`greedy_extraction.py`),
all tables quoted from its outputs and cross-checked (see
Verification). Not done: Gao's multimode spheroidal fit over
signal modes (2..4,2) on the ExtCCE:0305 waveform, their nonlinear
greedy (Sec. IV), the quadratic-mode test in (4,2) (Sec. III F).
Those require the ℓ=3,4 signal modes with spheroidal mixing
coefficients and the super-rest-frame CCE waveform; we fit only
h22 with mixing coefficient 1 (deviation D1 below).

---

## 1. Paper algorithm, as extracted (with section references)

### 1.1 Setup (Sec. II A/B/E/F, III C.1)

- Simulation `SXS:BBH ExtCCE:0305` (CCE + super-rest frame),
  remnant `{δ, χ_f} = {0.9520177, 0.6920851}` (Sec. II F).
- Fit simultaneously to spherical signal modes `(ℓ,m)=(2..4,2)`
  a spheroidal QNM model `ψ_fit = Σ_k C_k ψ_k` (their Eq. 8) with
  `ω^+_{(2∼4)2(0∼N)}` (ordinary/prograde family, Eq. 3), plus
  mixing `-2A_{ℓ'ℓmn}(aω)` (Eqs. 5, 21–22). One QNM contributes to
  several signal modes (spherical–spheroidal mixing); Gao show
  omitting (4,2) degrades e.g. `C^+_{320}` Δ_min by ~100× and
  single-(2,2) fitting fails Criterion 1 for `C^+_{320}` entirely
  (Sec. III C.1, Table III).
- Linear ("eigenvalue") fit: extremize overlap ρ (Eqs. 12–19),
  `C⃗ = B⁻¹A⃗`, mismatch `ℳ = 1−ρ` (Eq. 20), end time `t_e=100M`
  (Sec. III A). Rescaling `ψ'_k = e^{−Im[ω_k]t_i}ψ_k` (Sec. II C,
  Eqs. 23–25) removes the `e^{Im[ω]t_i}` factor that makes B
  ill-conditioned at late `t_i` (App. A, Figs. 16–18).
- `t_peak` = max of the L2 norm of the full strain; times relative
  to it (Sec. II E). [Stage 1 uses peak `|h22|` — deviation D4.]
- Quadratic QNMs `ω = ω_1+ω_2` (Eq. 7) are treated with mixing
  `δ_{ℓ',ℓ1+ℓ2}`; the tentative `(2,1,0,+)×(2,1,0,+)` in signal
  mode (4,2) (amplitude/phase {0.0037, 1.02}, Sec. III F, Fig. 10)
  is outside our h22 scope.

### 1.2 The greedy algorithm (Sec. II D, III C.2) — precise form

Gao's "linear greedy" is **not** forward-stepwise selection by
mismatch. It is sequential fixing by overtone order:

1. Split the QNM set into fixed `{QNM}_f` and unknown `{QNM}_u`
   (Sec. II D, Eqs. 26–28). Fixed coefficients keep values
   *already determined* (see §1.3); unknowns solve the partial
   overlap (Eq. 29) as `uC⃗ = (uB)⁻¹(uA⃗ − cB†·fC⃗)` (Eq. 30) —
   i.e. subtract the fixed contribution, fit the rest.
2. Order: extract **n=0 fundamentals first** (all ℓ=2∼4 at that n
   simultaneously), then n=1, incrementing one overtone at a
   time (Sec. I, III C.2). Rationale: lower overtones decay
   slowest/are most robust; same-n spheroidal harmonics form a
   minimal set (London), different-n same-ℓ modes do not
   (Sec. I, III C.2).
3. Empirical rule (Sec. III C.2, Table IV): fix **all** robust
   QNMs with overtone < n when extracting n simultaneously.
   Fixing the dominant same-n coefficient does *not* generally
   help a same-n subdominant (for `C^+_{321}` it negates the
   benefit), but fixing all robust lower-n modes is "usually
   beneficial, and never detrimental".
4. Non-robust modes are *not* fixed subsequently: `C^+_{321}`
   is recorded as tentative and explicitly "not held fixed in
   subsequent iterations" (Sec. III D, Fig. 6 discussion).

There is **no mismatch-threshold stopping rule** in Gao et al.:
which modes exist at all is decided by the robustness criteria
below, applied per mode/fitting-model. (The task's natural
stepwise variant is therefore our Variant A, an addition — see §2;
it is also *not* qnmfits' greedy, which ranks spherical modes by
residual power, §4.3. Three different things are all called
"greedy" in this literature; we keep them separate.)

### 1.3 Robustness criteria (Sec. III A/D, Table I)

For a fitting model, `C_{ℓmn}(t_i)` is traced over start times
`t_i ∈ [t_0, t_f]` (`t_0=t_peak`, `t_e=100M`). Sliding windows
`[t_w, t_w+Δt)`, `Δt=10M` for `n≤1`, `5M` for `n≥2`. In each
window, 100 000 bootstrap resamples give median amplitude/phase
and 95% CI widths `δA, δφ`; joint relative uncertainty
`Δ(t_w)=√[(δA/Ã)²+(δφ/ϕ̃)²]` (Eq. 31). The best window gives
`Δ_min`, `t_{Δmin}`, and linear-fit estimates `estA, estϕ`.

- **Criterion 1:** `Δ_min < 0.01` (empirical, "clearly subjective").
- **Criterion 2:** additionally the model must have highest
  overtone `N > n` of the target; final values are *model-fit
  medians* over all models passing Criterion 1 with `N>n`
  (models with `N=n` are excluded — unmodelled higher overtones
  bias `estA_{221}` in their Fig. 5 example).
- **Criterion 3** (Sec. IV only, nonlinear greedy): analogous
  `Δ_NL<0.01` on correlated remnant-parameter sets. Not
  implemented here (linear scope).

### 1.4 Gao headline results (abstract; Sec. III B Table II, III E)

Robust (Criterion 1+2): `(2∼4,2,0,+)` and `(2,2,1∼2,+)`;
marginal/tentative: `(3,2,1,+)` (passes Criterion 1 only in the
N=1 greedy model, inconsistent across N, Sec. III D Fig. 6);
**no retrograde modes robust** (Sec. III B). The `(2,2,2,+)`
overtone is robust *only with greedy* — fixing
`C^+_{(2∼4)20}` and `C^+_{221}` reduces its `Δ_min` by ~10×
(Sec. III E, Figs. 8–9); `(2,2,n>2,+)` and `(3,2,n>1,+)` are not
robustly extractable from this dataset. Table II model-fit
medians (their ExtCCE multimode values):

| QNM | modA | modϕ |
|---|---|---|
| (2,2,0,+) | 0.97100 | 1.4822 |
| (3,2,0,+) | 0.037814 | −0.8288 |
| (4,2,0,+) | 0.00200 | −2.307 |
| (2,2,1,+) | 4.224 | −0.658 |
| (2,2,2,+) | 11.92 | 2.762 |
| (3,2,1,+) | 0.268 | −2.930 (tentative) |

Only the (2,2,n,+) rows are comparable to our h22 scope.

---

## 2. Our implementation (`greedy_extraction.py`, Windows python/numpy)

Deviation/choice list (D# referenced in §3):

- **D1 Scope:** single spherical mode h22, mixing coefficient = 1
  for (2,2,n,+) (no spheroidal ℓ-mixing, no (3,2)/(4,2) signals).
  This removes exactly the effect Gao show is essential for
  subdominant-mode robustness (Sec. III C.1).
- **D2 Candidate set:** prograde `22n+` n=0..7 (stage-1 CSV) plus
  two mirror fundamentals, kept distinct:
  `220m`: ω⁻₂₂₀ = −conj(ω⁺_{2,−2,0}) = −0.325978−0.093203i
  (total-mass; qnm package at the same M_f,χ_f in the WSL audit
  venv — the true mirror term in h₂₂ by Gao Eq. 32 / qnmfits
  (2,2,0,−)); and `220-`: −conj(ω⁺₂₂₀) = −0.555782−0.085172i
  (the task shorthand; by Eq. 32 this is ω⁻_{2,−2,0}, belonging
  to h_{2,−2}, included only so the branch is tested, not assumed).
- **D3 Fit/window:** linear least squares on
  `exp(−iω_k(t−t0))` over `[t0,90]` (Gao rescaling, Sec. II C:
  unit basis magnitude at window start); mismatch with trapezoidal
  inner products (stage-1 convention). Gao use `t_e=100M`.
- **D4 Time origin:** stage-1 peak-|h22| alignment, not Gao's
  L2-norm `t_peak` (Sec. II E). Sub-M shifts would move phases.
- **D5 Variant A (task natural stepwise):** each step, try every
  remaining candidate, refit *all* by LSQ, keep lowest mismatch;
  stop *without accepting* a candidate improving mismatch by
  <10% relative (our threshold; first mode always accepted).
  Full unstopped trajectories also recorded (`greedy_trajectory.csv`).
- **D6 Variant B1 (paper ordering at fixed t0, adaptation):**
  stage n fits absorber `{n..min(7,max(4,n+2))}` with <n fixed
  (Eq. 30 subtraction), records target peak-origin coefficient,
  fixes it unconditionally. Gao instead determine fixed values
  by the window/model-median procedure of §1.3 (our B2) — B1
  tests what happens if one does not.
- **D7 Variant B2 (paper-faithful determination, scoped):**
  per target n, absorber models `N=n+1..n+3` (capped 7;
  Criterion 2 built in except n=7, which cannot pass it in this
  candidate set), `t_i∈[0,40]` step 0.25M, windows 10M/5M as in
  Gao, bootstrap B=2000 (Gao: 100 000), seed fixed. Only robust
  modes are fixed for later stages (Gao's C321 rule). Practical
  caps added: window starts restricted to where the mode envelope
  `exp(Im ω_n·t_w)>10⁻²` (otherwise peak-origin conversion of
  ill-conditioned late fits explodes); phases branch-aligned to
  the circular mean per window (needed near φ≈±π, e.g. n=2).
  Note Eq. 31's `δφ/ϕ̃` term makes Δ_min artificially large when
  ϕ̃≈0 (our n=3, ϕ̃≈−0.26) — a property of Gao's definition,
  retained deliberately.

Outputs: `results/{greedy_trajectory,fixed_ladder,robustness_scan,
paper_greedy_fixedt0,paper_robustness_models,paper_robustness_targets}.csv`,
`results/summary.json`, figures
`greedy_mismatch_trajectory.png`, `selected_amplitudes_vs_t0.png`
(segment-origin amplitudes; peak-origin values at late t0 are
exponentially amplified ill-conditioned numbers — see §3.1),
`paper_robustness_delta.png`; audit in `results/qnmfits_audit.{py,json}`.

---

## 3. Results

### 3.1 Variant A (natural stepwise): main start times

Stopping rule D5 (10% relative). "Fixed N=7" = simultaneous
prograde ladder 22(0..7)+ (stage-1 comparison).

| t0 (M) | Greedy stopped order | ℳ greedy | ℳ fixed N=7 | First rejected (rel. gain) |
|---|---|---|---|---|
| 0 | 220+,221+,222+,223+,224+,225+,226+,227+ | 6.730×10⁻⁷ | 6.730×10⁻⁷ | 220m (0.49%) |
| 10 | 220+,221+,222+,**226+** | 1.360×10⁻⁶ | 1.082×10⁻⁶ | 220m (1.6%) |
| 20 | 220+,221+,222+,223+ | 3.856×10⁻⁶ | 3.072×10⁻⁶ | 227+ (1.4%) |

- **t0=0:** stepwise selection *is* the fixed ladder, step by step
  (full trajectory ℳ: 1.840×10⁻¹ → 2.170×10⁻² → 2.242×10⁻³ →
  2.368×10⁻⁴ → 2.589×10⁻⁵ → 3.045×10⁻⁶ → 8.057×10⁻⁷ →
  6.730×10⁻⁷). The 227+ step still gains 16.5%; both mirror
  candidates then gain <0.5% and are rejected. Greedy ≡ fixed-N=7
  here, exactly.
- **t0=10:** after the ladder 220,221,222 (ℳ=1.970×10⁻⁶), the
  best 4th addition is **226+ out of order** (31% gain to
  1.360×10⁻⁶, beating the same-count ladder {0..3} at
  1.467×10⁻⁶), after which every candidate gains ≲2% except a
  late full-trajectory 227+ step (11.5% of a ~10⁻⁶ floor — noise
  fitting, rejected in the stopped run because the rule stops at
  the *first* sub-10% step, 220m). Stopped ℳ is 26% above N=7.
- **t0=20:** ladder 220..223 (gains 99.2%, 19.6%, 17.4%), then
  227+ gains only 1.4% → stop. ℳ 3.856×10⁻⁶ vs N=7 3.072×10⁻⁶.

Segment-origin amplitudes `|C_n(t0)|` of the stopped sets
(stage-1 convention; at t0=0 these equal peak-origin values):

| t0 | set | \|C\| segment-origin |
|---|---|---|
| 0 | 220+..227+ | 0.976, 4.279, 11.620, 23.596, 33.793, 29.904, 14.341, 2.893 |
| 10 | 220+,221+,222+,226+ | 0.417, 0.320, 0.108, 0.0065 |
| 20 | 220+,221+,222+,223+ | 0.177, 0.0202, 0.0198, 0.0112 |

(Sharp warning, verified in outputs: converting late-t0 segment
coefficients to peak origin multiplies mode n by
`exp(−Im ω_n·t0)`; e.g. fixed-N=7 at t0=20 gives peak-origin
|C₂₂₇|=7.8×10¹¹. Those numbers are ill-conditioning artefacts,
not physics. Gao's peak-origin amplitudes are window medians
from early `t_i` where the conversion is controlled.)

### 3.2 Robustness scan (Variant A, t0=−5..40 step 5)

| t0 | Selected order (stopped) | ℳ greedy | ℳ fixed N=7 |
|---|---|---|---|
| −5 | 220+ 221+ 222+ 223+ 224+ 225+ 226+ 227+ 220m 220− | 9.459×10⁻⁶ | 1.312×10⁻⁵ |
| 0 | 220+…227+ (ladder) | 6.730×10⁻⁷ | 6.730×10⁻⁷ |
| 5 | 220+ 221+ 222+ 223+ 224+ | 9.379×10⁻⁷ | 7.586×10⁻⁷ |
| 10 | 220+ 221+ 222+ 226+ | 1.360×10⁻⁶ | 1.082×10⁻⁶ |
| 15 | 220+ 221+ 222+ | 2.594×10⁻⁶ | 1.766×10⁻⁶ |
| 20 | 220+ 221+ 222+ 223+ | 3.856×10⁻⁶ | 3.072×10⁻⁶ |
| 25 | 220+ 221+ | 9.154×10⁻⁶ | 6.491×10⁻⁶ |
| 30 | 220+ 221+ 222+ | 1.584×10⁻⁵ | 1.311×10⁻⁵ |
| 35 | 220+ 222+ | 3.466×10⁻⁵ | 2.710×10⁻⁵ |
| 40 | 220+ | 7.516×10⁻⁵ | 5.714×10⁻⁵ |

Selection frequencies (10 start times): first selected is
220+ in **10/10**; included: 221+ 8/10, 222+ 8/10, 223+ 4/10,
224+ 3/10, 226+ 3/10, 225+ 2/10, 227+ 2/10, mirrors 1/10 each
(**only at t0=−5**, pre-peak, where both mirror branches gain
>10% sequentially and jointly beat N=7 by 28% — absorbing
pre-peak non-QNM content, not a retrograde detection).
Selected count declines 9→1 overall but non-monotonically
(t0=35 picks {220,222}, skipping 221). Extends stage-3.2:
its "supported count" (min N within 2× best) is 6/3/1 at
t0≈0/10/20M, while stepwise keeps 8/4/4 modes — the 10%
*sequential* rule chains small gains (e.g. t0=20 ladder steps
of 20%→17%) that a within-2×-of-best threshold would cut.

### 3.3 Variant B1 (paper ordering at fixed t0)

Final cumulative-fixed mismatch (all 8 modes fixed sequentially,
no refit): **2.381×10⁻⁵ at t0=0** (35× the simultaneous N=7
6.730×10⁻⁷), 1.320×10⁻⁶ at t0=10, 3.811×10⁻⁶ at t0=20.
At t0=0 the absorber-stage values already diverge from the
simultaneous ladder (e.g. stage-2 target |C₂₂₂|=6.99 vs
simultaneous 11.62) and fixing cascades the truncation error.
Lesson: Gao's procedure does *not* fix single-window
absorber-stage values; the fixed values are the §1.3
window/model-median robust estimates in a multimode fit.
B1 is thus a cautionary adaptation, not a reproduction of
Gao's estimator — B2 below is the faithful part.

### 3.4 Variant B2 (paper-faithful robustness, scoped to h22)

Δ_min per target/absorber-model (Criterion 1 threshold 0.01):

| target | models N | Δ_min | best window(s) t_w | verdict (Crit. 1+2) |
|---|---|---|---|---|
| (2,2,0,+) | 1,2,3 | 0.00073, 0.00050, 0.00078 | 23.0, 7.5, 9.0 | **robust** |
| (2,2,1,+) | 2,3,4 | 0.0103, 0.0169, 0.0204 | 7.5, 5.0, 1.0 | tentative (misses by 3%*) |
| (2,2,2,+) | 3,4,5 | 0.0400, 0.0399, 0.0415 | 6.0, 2.0, 0.0 | tentative |
| (2,2,3,+) | 4,5,6 | 0.197, 0.346, 0.744 | — | tentative |
| (2,2,4,+) | 5,6,7 | 0.207, 1.089, 1.090 | — | tentative |
| (2,2,5,+) | 6,7 | 1.25, 1.26 | — | tentative |
| (2,2,6,+) | 7 | 1.68 | — | tentative |
| (2,2,7,+) | 7 | 2.17 | — | tentative (Crit. 2 impossible) |

Only `220+` is fixed for later stages in B2 (A=0.9775, φ=1.5288).
Tentative recorded values (best model): 221+ A=4.120, φ=−0.664;
222+ A=9.42, φ=2.837; n≥5 tentative amplitudes are
ill-conditioned explosions (Δ>1) and carry no meaning.

**Comparison with Gao's claims.** Scoped to h22-only, the
verdict *tightens* by one tier vs Gao's multimode result:
221+ is borderline-marginal here (Δ_min=0.0103 in the best
model, vs Gao robust) and 222+ does not pass (Δ≈0.04, ~4×
threshold, vs Gao robust-under-greedy). This is the expected
direction given D1: Gao's Sec. III C.1/E show multimode
ℓ=2∼4 fitting + greedy fixing is what buys the 221/222
robustness; single-mode h22 cannot. The *values* nonetheless
agree well where they should:

| mode | Gao Table II | ours B2 | ours simultaneous t0=0 |
|---|---|---|---|
| 220+ A / φ | 0.9710 / 1.4822 | 0.9775 / 1.5288 (robust) | 0.9762 / 1.5317 |
| 221+ A / φ | 4.224 / −0.658 | 4.120 / −0.664 (tent.) | 4.279 / −0.6172 |
| 222+ A / φ | 11.92 / 2.762 | 9.42 / 2.837 (tent.) | 11.620 / 2.9237 |

(φ₂₂₀ differs by ~0.05 rad — plausibly D4 time-origin and
ExtCCE-vs-strain differences; not pursued.) No retrograde
mode is selected at any t0≥0 in Variant A and none is robust
in B2 — consistent with Gao's "no retrograde modes robustly
fit". (3,2,0,+), (4,2,0,+), (3,2,1,+) and the quadratic
(2,1,0,+)×(2,1,0,+) are **untestable in this scope** (they
live in h32/h42), neither confirmed nor contradicted.

### 3.5 qnmfits audit (arXiv:2502.03155) — completed

Repo/PyPI: `github.com/sxs-collaboration/qnmfits`, PyPI
`qnmfits 2025.3.1` (deps: `qnm>=0.4.4`, `scri`, `tqdm`; Zenodo
DOI 10.5281/zenodo.14806974). **Installed successfully** with
`pip install qnmfits` into the WSL bbh-simulation venv only
(`~/google-antigravity/bbh-simulation/.venv`, python 3.12;
qnmfits 2025.3.1 + scri 2024.0.14 added; system python
untouched). API (README + `inspect.signature(qnmfits.fit)`):
`fit(data: WaveformModes, chif, Mf, t0, qnms=[(ℓ,m,n,sign)], spherical_modes, T=100, t_ref)` → dict with
`mismatch`, spheroidal `amplitudes`, `frequencies`. Their
greedy (`pick_nmodes_greedy`) ranks spherical (ℓ,m) by
residual (news) power and adds the next overtone of the
loudest mode (`add_modes`), refitting each time — a third,
distinct "greedy" (§2).

Run (`results/qnmfits_audit.py`, t0=0, T=90, (2,2) only):

- Regular ladder (2,2,n,+) n=0..7 (their "Set 2"):
  **ℳ = 6.7248×10⁻⁷** vs ours 6.7299×10⁻⁷ (relative difference
  −0.08%). Frequencies identical to stage-1 CSV to 6 decimals.
  Phases identical to ours to ≲10⁻⁵ rad (e.g. φ₂₂₂ both
  2.92372). Amplitudes are larger by factors
  1.0025, 1.0028, 1.0036, 1.0049, 1.0067, 1.0091, 1.0125,
  1.0169 (n=0..7): qnmfits reports *spheroidal* amplitudes
  (design weighted by mixing coefficients, real-positive in
  Cook normalization), ours are spherical-basis coefficients
  (mixing = 1, D1). Mismatch/phase agreement validates the
  underlying LSQ fit.
- Plus mirror (2,2,0,−) (ω=−0.325978−0.093203i): ℳ=6.6916×10⁻⁷,
  mirror amplitude A=1.06×10⁻⁴ — negligible, as in Variant A.
- Their greedy at t0=0 (incremental `pick_nmodes_greedy`,
  num_modes_max=1..8): adds ladder modes in order
  (2,2,0,+), (2,2,1,+), …, (2,2,7,+) with mismatches
  1.840×10⁻¹, 2.169×10⁻², 2.238×10⁻³, 2.360×10⁻⁴,
  2.575×10⁻⁵, 3.024×10⁻⁶, 8.033×10⁻⁷, 6.725×10⁻⁷ —
  matching our Variant A t0=0 ladder ℳs to ~0.1%. (The
  kmax=9 step adds a zero-power (2,1,0,+) — an artefact of
  our ell_max=2 WaveformModes container; disregard.)

## 4. Verification

- Fixed-N=7 at t0=0 reproduces stage-1 exactly:
  6.729890235090963×10⁻⁷ (stage-1 `coeffs_0305.csv`); t0=10/20:
  1.08227×10⁻⁶ / 3.07244×10⁻⁶, also matching stage 1.
- All numbers above were read back from `results/summary.json`
  / CSVs after a final end-to-end rerun; B2 bootstrap is seeded
  (12345) and deterministic across reruns.
- qnmfits audit independently reproduces ladder mismatch to
  0.08% and phases to ~10⁻⁵ rad (§3.5).

## 5. Bottom line vs Gao claims

| Gao claim | Scoped verdict |
|---|---|
| (2∼4,2,0,+), (2,2,1∼2,+) robust | 220+ robust ✓; 221+ borderline (Δ=0.0103 vs 0.01); 222+ tentative (Δ≈0.04) — multimode fitting (D1) is the missing ingredient, as Gao themselves show |
| (3,2,1,+) marginal | untestable in h22 scope |
| Greedy enhances (2,2,2,+) robustness | B1 shows naive single-window fixing *hurts* (35× worse ℳ at t0=0); Gao's window/model-median fixing is essential (our B2) |
| No retrograde robust | ✓ (mirrors selected only pre-peak t0=−5, both branches) |
| Quadratic (2,1,0,+)² in (4,2) | untestable in h22 scope |
| qnmfits ≡ KerrRingdown (their claim) | qnmfits audited: agrees with our LSQ to 0.08% in ℳ; spheroidal-vs-spherical amplitude convention explains ≤1.7% amplitude offsets |

**Next steps (not done):** multimode spheroidal B2 over
(2..4,2) signals on an ExtCCE:0305 hℓm dataset with
Cook & Zalutskiy mixing data; then Sec. III F quadratic test.
