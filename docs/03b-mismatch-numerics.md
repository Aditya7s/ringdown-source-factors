# 03b — Late-time rise in ringdown mismatch curves: numerical experiments

**Date:** 14 Dec 2026 (environment date) · **Task B (numerical experiments)**
**Question:** Stage-1 scan (`fit_bbh0305.py`, SXS v3.0.0 Lev6 `Strain_N2`, data
`sxs/h0305.npz`) shows mismatch rising from ~6.6×10⁻⁷ at t₀≈0 to ~1×10⁻³ at
t₀=+60M for all N. Giesler et al. 2019 used the same window convention
(T = t_peak+90M) but v2-era waveforms and got near-horizontal plateaus.
Prime suspect: SXS v3 waveforms "exhibit gravitational-wave memory";
secondaries: NR noise floor, shrinking window [t₀,90].

**Answer in one line:** Memory is confirmed as the dominant cause — removing it
drops the t₀=60M, N=7 mismatch from 7.96×10⁻⁴ to 2.12×10⁻⁵ (×37.5 lower), and
the memory-removed v3 curve tracks the literal thesis-era v2 file to within
23% at the worst point. A residual rise to ~2×10⁻⁵ at t₀=60M remains in *both*
v2 and memory-removed v3 (dataset-common tail/systematics, ~8× above the
phase-aligned Lev5–Lev6 resolution floor of 2.5×10⁻⁶), so memory removal
restores a plateau only up to t₀≈30M.

---

## 1. Method

All scans use exactly the stage-1 conventions (`fit_bbh0305.py`):
ωₙ from `results/tables/qnm_omegas_0305.csv` (total-mass units, n=0..7),
linear `lstsq` amplitudes refit per t₀, mismatch Eq. 21 over the fit window,
t₀ = `linspace(-25,60,50)`, N=0..7, t aligned at peak |h₂₂|. In addition,
exact fits at t₀ = 0, 30, 60M are reported separately (the scan grid contains
60 exactly but not 0/30).

| # | Experiment | Dataset | Window |
|---|---|---|---|
| 1 | Baseline (sanity) | `data/sxs/h0305.npz` (v3.0.0 Lev6 Strain_N2) | [t₀,90] |
| 2 | Memory-removed | `sxs.load("SXS:BBH:0305")` Lev6, `h.remove_memory(float(sim.metadata.relaxation_time))`, relaxation_time = 1375.5M; (2,2) extracted on the **same absolute grid and raw-peak time origin** as raw Lev6 | [t₀,90] |
| 3 | v2 file (thesis era) | `D:\…\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5`, `Extrapolated_N2.dir/Y_l2_m2.dat` (t, Re, Im) | [t₀,90] |
| 4 | Resolution floor | Lev5 (`SXS:BBH:0305v3.0/Lev5`, downloaded/cached during run) vs Lev6; each own-peak aligned, Lev5 linearly interpolated (Re/Im) onto Lev6 rel-time grid; mismatch(Lev6 NR, Lev5 model) over [t₀,90]. **Plus phase diagnostics — see §4, they matter.** | [t₀,90] |
| 5 | Window variants | Memory-removed v3: fixed-end 90M (baseline) vs fixed-duration ΔT=30M, 80M, t_max=t₀+ΔT capped at data end (rel t = 151.8M) | varies |

Environment: WSL Ubuntu, `/home/adi/astroproject/ringdown-review/.venv/bin/python`
(Python 3.12.3, sxs 2026.0.8, numpy 2.5.5, scipy 1.18.1, h5py 3.16.0),
`SXSCONFIGDIR=/home/adi/astroproject/reproduce/.sxs-cache` (offline cache).
Lev6 loaded via `sxs` is bit-identical to `h0305.npz`
(max |Δh₂₂| = 0.0 on the shared grid).

`remove_memory` API (verified in this sxs version):
`WaveformModes.remove_memory(integration_start_time)` →
`sxs.waveforms.memory.remove_memory`; docstring explicitly recommends the
simulation's relaxation time and warns the process is not invertible
("will still be slightly altered"). That is exactly what was used.

Scripts (all under `results/investigation/`, nothing in stage-1 was modified):
`investigate_mismatch.py` (main, writes all CSVs/JSON/figs below),
`probe_env.py`, `probe_sxs.py`, `probe_resolution.py`,
`probe_resolution2.py` (resolution-alignment diagnostics, §4),
`derive_report_numbers.py` (ratios quoted here).

---

## 2. Headline numbers (exact t₀ fits, window [t₀,90]M)

| Dataset | t₀=0, N=0 | t₀=0, N=7 | t₀=30, N=0 | t₀=30, N=7 | t₀=60, N=0 | t₀=60, N=7 |
|---|---|---|---|---|---|---|
| **raw v3** (stage-1) | 0.18402 | 6.730×10⁻⁷ | 4.169×10⁻⁵ | 1.311×10⁻⁵ | **1.319×10⁻³** | **7.964×10⁻⁴** |
| **memory-removed v3** | 0.18415 | 3.196×10⁻⁷ | 3.023×10⁻⁵ | 4.748×10⁻⁷ | **3.894×10⁻⁵** | **2.123×10⁻⁵** |
| **v2 file** (thesis era) | 0.18084 | 3.033×10⁻⁷ | 2.965×10⁻⁵ | 4.109×10⁻⁷ | **3.234×10⁻⁵** | **1.723×10⁻⁵** |

- Memory removal at t₀=60M: **×37.5 lower (N=7), ×33.9 lower (N=0)**.
  The v2 file is ×46.2 lower than raw v3 at t₀=60M (N=7).
- Memory-removed v3 vs v2: ratio 1.05 at t₀=0, 1.16 at t₀=30, **1.23 at t₀=60**
  (N=7) — i.e. after memory removal, current v3 data reproduce the
  thesis-era file's mismatch curves to ≲25% everywhere.
- Sanity (Exp. 1): `mismatch_scan_raw_v3.csv` reproduces stage-1
  `mismatch_scan.csv` **exactly** (max abs diff = 0.0).

Plateau metric, mismatch(t₀=60)/min over t₀≥0 on the scan grid (N=7):
raw v3 **1120×** (min 7.11×10⁻⁷ at t₀≈1M) → memory-removed v3 **73.7×**
(min 2.88×10⁻⁷ at t₀≈13M) → v2 **63.5×** (min 2.71×10⁻⁷ at t₀≈13M).
For N=0: raw 31.6× (min 4.18×10⁻⁵ @30.5M) → nomem 6.2× → v2 5.6×.
So memory removal does **not** produce a perfectly horizontal curve to
t₀=60M; it produces a near-plateau (≈3–5×10⁻⁷, within ×1.5) from t₀=0 to
≈30M (N=7), then a residual rise to ~2×10⁻⁵ at 60M that is present in v2 too.

![Overlay raw vs nomemory vs v2](../reproduction/01_thesis_python_mathematica/results/investigation/figs/mismatch_overlay_raw_nomem_v2.png)

## 3. Memory in h₂₂ itself (Exp. 2 quantification)

Late-time h₂₂ means (complex; |mean| and RMS in the table):

| Dataset | t_rel>100M mean | \|mean\| | RMS | t_rel>120M \|mean\| | RMS |
|---|---|---|---|---|---|
| raw v3 Lev6 | (4.99×10⁻⁵ − 1.201×10⁻⁴j) | 1.301×10⁻⁴ | 1.455×10⁻⁴ | 1.327×10⁻⁴ | 1.336×10⁻⁴ |
| memory-removed v3 | (−3.4×10⁻⁶ − 1.51×10⁻⁵j) | 1.548×10⁻⁵ | 6.70×10⁻⁵ | 2.138×10⁻⁵ | 2.615×10⁻⁵ |
| v2 file | (−4.4×10⁻⁶ − 1.23×10⁻⁵j) | 1.311×10⁻⁵ | 6.60×10⁻⁵ | 1.917×10⁻⁵ | 2.431×10⁻⁵ |

The removed component itself (raw − nomem, same grid) is, for t_rel>60M, an
**exactly constant** complex offset: mean = (5.338×10⁻⁵ − 1.051×10⁻⁴j),
|·| = RMS = 1.178×10⁻⁴ in *every* bin 60–90, 90–120, >100, >120M
(identical to 4+ digits). By t_rel>120M the raw waveform's RMS
(1.336×10⁻⁴) is essentially just this constant. After removal, the
>100M mean collapses to the v2 level (~1.3–1.5×10⁻⁵, consistent with the
decaying QNM tail averaging down, not a constant). This is the mechanism:
a constant 1.18×10⁻⁴ offset is negligible against the signal at t₀≲20M
but is ~4.5% of the RMS signal over [60,90]M (RMS 2.61×10⁻³) and grows in
relative terms as the exponential decays — hence a mismatch ∝ (offset/
signal)² rising steeply with t₀, for every N (no QNM combination can fit
a DC offset; cf. stage-1 offset-d test only at t₀=0).

## 4. Resolution floor (Exp. 4) — naive number is an alignment artifact

Literal spec implementation (own-peak aligned Lev5 interpolated onto Lev6,
Eq. 21, no phase freedom): mismatch = **3.01×10⁻² (t₀=0), 3.09×10⁻² (30),
3.08×10⁻² (60)** — flat ~3% at all t₀, with |Δh₂₂|/|h₂₂| RMS ≈ 0.245 in
*every* time bin including the inspiral. That cannot be a noise floor
(fits to Lev6 alone reach 3×10⁻⁷). Diagnosis (probe_resolution*.py):

- Lev5 and Lev6 absolute peak times differ by **6.771M** (3699.418 vs
  3692.647M; each Lev's t-array must be peak-aligned, as done).
- But |h₂₂| near peak is flat to ~10⁻⁵ over ±0.3M (0.38923→0.38929), so
  `argmax|h₂₂|` shifts ~0.5M between resolutions, leaving a near-constant
  phase offset: peak phases −25.75° (Lev6) vs −39.69° (Lev5).
- Phase-maximised overlap over [0,60]M: offset **14.09°**, residual
  mismatch **1.59×10⁻⁶**. A pure time-shift scan minimises RMS Δ at
  +0.55M but is worse (phase rotation is the better description in-ringdown).

Resolution floor with phase handled (columns in `resolution_mismatch.csv`):

| t₀ | naive own-peak | phase-max per window | global-phase-aligned |
|---|---|---|---|
| 0 | 3.008×10⁻² | 1.592×10⁻⁶ | 1.592×10⁻⁶ |
| 30 | 3.085×10⁻² | 3.378×10⁻⁸ | 4.988×10⁻⁶ |
| 60 | 3.084×10⁻² | **2.483×10⁻⁶** | 7.267×10⁻⁶ |

Phase-aligned |Δh₂₂| RMS by bin (signal RMS in brackets):

| Bin (M) | RMS Δ (phase-aligned) | rel. to signal | RMS Δ (naive) |
|---|---|---|---|
| −25..0 | 1.927×10⁻³ (0.354) | 0.54% | 8.50×10⁻² |
| 0..10 | 5.727×10⁻⁴ (0.368) | 0.16% | 8.98×10⁻² |
| 10..30 | 5.065×10⁻⁴ (0.194) | 0.26% | 4.80×10⁻² |
| 30..60 | 1.313×10⁻⁴ (0.0332) | 0.40% | 8.25×10⁻³ |
| 60..90 | 1.145×10⁻⁵ (0.00261) | 0.44% | 6.47×10⁻⁴ |
| 90..120 | 5.476×10⁻⁶ (0.000243) | 2.3% | 5.96×10⁻⁵ |
| 120..152 | 5.387×10⁻⁶ (0.000134) | 4.0% | 3.06×10⁻⁵ |

**Floor level:** absolute Lev5–Lev6 difference falls to ~1.1×10⁻⁵ by
60–90M and saturates at **≈5.4×10⁻⁶ after 90M**. As a mismatch over
[60,90]M it is 2.5×10⁻⁶ (phase-max) — **8.5× below** the memory-removed
fit mismatch at t₀=60M (2.12×10⁻⁵). Resolution noise is therefore
subdominant for t₀≤60M with window end 90M; it only becomes the limiting
factor for windows extending well past 90M (see §5, ΔT=80 variant).

![|h22| and |Δh22| vs t](../reproduction/01_thesis_python_mathematica/results/investigation/figs/h22_and_delta_vs_t_log.png)

## 5. Window variants on memory-removed v3 (Exp. 5)

Exact-t₀ N=7 mismatches (N=0 at t₀=60 in brackets):

| Variant | t₀=0 | t₀=30 | t₀=60 |
|---|---|---|---|
| fixed-end 90M (baseline) | 3.196×10⁻⁷ | 4.748×10⁻⁷ | 2.123×10⁻⁵ [3.894×10⁻⁵] |
| fixed-duration ΔT=30M | 1.539×10⁻⁷ (t_max=30) | 1.895×10⁻⁷ (t_max=60) | 2.123×10⁻⁵ [3.894×10⁻⁵] (t_max=90) |
| fixed-duration ΔT=80M | 3.185×10⁻⁷ (t_max=80) | 6.249×10⁻⁷ (t_max=110) | 8.149×10⁻⁵ [9.932×10⁻⁵] (t_max=140) |

- ΔT=30 **cannot** remove the late rise: at t₀=60M its window [60,90]M is
  identical to baseline by construction, mismatch identical. It only
  lowers mid-time values (×0.40 at t₀=30) by excluding the 60–90M segment.
  (Its plateau-ratio metric, 162×, looks worse than baseline's 74× only
  because its minimum is lower, 1.31×10⁻⁷ — cross-window ratio comparisons
  are misleading; compare absolute values at fixed t₀.)
- ΔT=80 makes late t₀ **worse** (×3.8 at t₀=60) by extending into
  t>90M where the exponential has decayed below the ~10⁻⁵-level
  residual/noise (signal RMS[90,120]M = 2.4×10⁻⁴ and falling,
  Δh floor ≈5×10⁻⁶, tail systematics similar).
- Conclusion: window choice modulates the rise at the factor-few level;
  it is not its cause. The [t₀,90] convention with shrinking duration is
  inherently a moving-into-the-noise measurement as t₀→60.

![Window variants](../reproduction/01_thesis_python_mathematica/results/investigation/figs/window_variants_nomemory.png)

## 6. Verdict per hypothesis

| Hypothesis | Verdict | Evidence |
|---|---|---|
| **Memory (v3-added constant offset in h₂₂)** | **CONFIRMED — primary cause of the ~10⁻³ rise** | Removed component is a constant 1.178×10⁻⁴ offset for t>60M; raw late mean 1.30×10⁻⁴ vs 1.55×10⁻⁵ (nomem) and 1.31×10⁻⁵ (v2); removal drops t₀=60 mismatch ×37.5 (N7) / ×33.9 (N0) and brings v3 into ≤23% agreement with the v2 thesis-era file at all t₀. Better by plateau ratio: 1120× → 74×. |
| **NR resolution noise floor** | **Subdominant at t₀≤60, [t₀,90]; dominates only t≳90M** | Phase-aligned Lev5–Lev6 mismatch at t₀=60 is 2.5×10⁻⁶ (8.5× below the nomem fit mismatch); absolute Δ floors at ≈5.4×10⁻⁶ after 90M. ⚠️ The naive own-peak 3% value is a peak-alignment phase artifact (flat |h| top), **not** a floor — do not quote it as one. |
| **Shrinking window [t₀,90]** | **Secondary / modulating** | Fixed-duration ΔT=30 leaves t₀=60 mismatch unchanged (identical window); ΔT=80 worsens it ×3.8 by reaching past 90M. Window changes move late values by factors ≲4, vs ×37 for memory. |
| **QNM tail / common residual** | **Explains the residual rise that remains after memory removal** | Nomem *and* v2 (no memory in either) both rise from ~3×10⁻⁷ (t₀≈13M min) to 1.7–2.1×10⁻⁵ at 60M, agreeing within 23%. Absolute fit residual over [60,90]M ≈ √(2·2.12×10⁻⁵)×RMS ≈ 1.7×10⁻⁵, i.e. ~10⁻⁵-level dataset-common systematics (tail and/or extrapolation/memory-removal imperfections — `remove_memory` is documented non-invertible) increasingly exposed as exp(−t/τ₀), τ₀≈11.7M, decays. Not separable further with these experiments; bounded below by the 2.5×10⁻⁶ resolution floor. |

**Does memory removal flatten the late-time rise?** It lowers it by
×37.5 at t₀=60M (N=7: 7.96×10⁻⁴ → 2.12×10⁻⁵; N=0: 1.32×10⁻³ → 3.89×10⁻⁵)
and flattens the curve to a genuine plateau (≈3–5×10⁻⁷) out to t₀≈30M,
matching v2. It does not flatten all the way to 60M — a ×45 rise from
t₀=30→60M (N=7) remains, common to v2. Best "horizontal plateau" variant:
**memory-removed v3, fixed-end 90M** (v2 statistically the same curve;
plateau ratios 74× vs 64×, both ≪ raw 1120×).

## 7. Recommended website fix

1. **Plot `mismatch_scan_nomemory_v3.csv`** (this folder) as the main
   mismatch-vs-t₀ curve — i.e. regenerate stage-1/website data from
   memory-removed waveforms. For the sweep this means applying
   `sim.h.remove_memory(float(sim.metadata.relaxation_time))` per
   simulation before extracting h₂₂ (per-sim relaxation_time from its own
   metadata; measured ~18s for this sim in this environment — budget/optimise
   before running the full sweep, and note the non-invertibility caveat).
   Keep raw v3 as a dashed grey comparison if shown at all.
2. **Annotation (suggested verbatim):**
   *"SXS v3.0.0 Lev6 with gravitational-wave memory removed
   (relaxation_time = 1375.5M; raw v3 contains a constant h₂₂ offset of
   1.18×10⁻⁴ that inflates late-start mismatches to ~10⁻³ — dashed).
   Memory-removed curve agrees with the thesis-era v2 file to ≲25%.
   Residual rise beyond t₀≈30M to ~2×10⁻⁵ at t₀=60M is common to v2 and
   v3-nomemory and lies ~8× above the Lev5–Lev6 resolution floor
   (2.5×10⁻⁶ over [60,90]M): tail/low-amplitude systematics, not memory."*
3. Optionally shade t₀≳30M or cap the plotted mismatch interpretation
   there ("signal <1% of peak; floor-dominated"), and do not extend fit
   windows beyond t_rel=90M (ΔT=80 variant shows ×3.8 penalty at t₀=60M).

## 8. Outputs

All in `reproduction/01_thesis_python_mathematica/results/investigation/`:

| File | Contents |
|---|---|
| `mismatch_scan_raw_v3.csv` | Exp.1 baseline (bit-identical to stage-1 scan) |
| `mismatch_scan_nomemory_v3.csv` | Exp.2 memory-removed scan — **recommended main curve** |
| `mismatch_scan_v2.csv` | Exp.3 v2 thesis-era file scan |
| `resolution_mismatch.csv` | Exp.4 per-t₀: naive own-peak, phase-max, global-phase-aligned mismatches + RMS Δ (naive & phase-aligned) |
| `window_variants.csv` | Exp.5 nomem: fixed-end 90 / ΔT=30 / ΔT=80 scans |
| `investigation_summary.json` | All key numbers above (exact-t₀ fits, late means, plateau metrics, resolution bins, window variants, errors={}) |
| `figs/mismatch_overlay_raw_nomem_v2.png` | Fig. §2 (N=0, N=7) |
| `figs/h22_and_delta_vs_t_log.png` | Fig. §4 (\|h₂₂\| top; naive vs phase-aligned \|Δh₂₂\| bottom) |
| `figs/window_variants_nomemory.png` | Fig. §5 |
| `investigate_mismatch.py` (+ `probe_*.py`, `derive_report_numbers.py`) | Reproduction scripts |

Re-run:
```bash
wsl -d Ubuntu -- /home/adi/astroproject/ringdown-review/.venv/bin/python \
  /mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/reproduction/01_thesis_python_mathematica/results/investigation/investigate_mismatch.py
```
(Lev5 Strain_N2 ~1.9MB is fetched via `sxs` on first run if not cached;
Lev6 is in the offline cache. Runtime ≈30s + loads.)

**Caveats:** (i) `remove_memory` is not exactly invertible per sxs docs —
nomem↔v2 agreement at 5–23% bounds, but does not eliminate, this effect.
(ii) The h₂₂ memory offset here (1.18×10⁻⁴) is small compared with
(ℓ,0)-mode memory; other modes/sims will differ — always use each sim's
own relaxation_time. (iii) Lev5 absolute peak-time offset (+6.771M)
means cross-resolution comparisons must never use absolute time.
(iv) Exact-t₀ numbers in §2 differ slightly from nearest scan-grid points
(e.g. raw N=7 at scan t₀=−0.71M is 6.63×10⁻⁷ vs exact t₀=0: 6.73×10⁻⁷).
