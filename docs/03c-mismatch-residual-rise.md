# 03c — Why the memory-removed mismatch curve still rises: residual-rise investigation and final plot specification

**Date:** 14 Dec 2026 (environment date) · **Task M1 (deep dive)**
**Question:** After removing SXS v3 gravitational-wave memory (docs/03b), the
BBH:0305 mismatch scan still rises from $\sim2.9\times10^{-7}$ (minimum,
$t_0\approx13M$) to $\sim2.1\times10^{-5}$ at $t_0=60M$ ($\sim74\times$, N=7),
while Giesler et al. 2019 Fig. 1 is flat at $\sim1.4\times10^{-7}$ to its
plotted $+50M$ edge (docs/03a). The Lev5–Lev6 phase-corrected resolution
floor at $60M$ is only $2.5\times10^{-6}$ (docs/03b). Is the residual rise
fitting noise? Fix the plot properly.

**Answer in one line:** No — it is not (white) fitting noise, extraction-order
error, resolution noise, window choice, or remnant-parameter error. The
memory-removed waveform (and, identically, the thesis-era v2 file) carries a
**coherent, quasi-constant residual offset $|d|\approx2.2\times10^{-5}$** in
$h_{22}$ that is common to both resolutions and all extrapolation orders;
adding one constant (thesis Eq. 23) collapses the $t_0=60M$, N=7 mismatch
from $2.12\times10^{-5}$ to $7.9\times10^{-8}$ ($\times268$). As the window
$[t_0,90M]$ shrinks and the QNM signal decays (RMS signal falls $\times9$
from $t_0=30M$ to $60M$), that fixed absolute offset is divided by a falling
signal, so $\mathcal M\sim \tfrac12(d/\sigma)^2$ rises for every $N$ together.
Giesler's waveform evidently had an effective offset $\lesssim3\times10^{-6}$
($\gtrsim7\times$ smaller); *why* is **UNVERIFIED** — the paper specifies
nothing beyond "highest resolution" (no extraction order, BMS frame,
filtering, or waveform truncation is ever mentioned).

---

## 1. Method and conventions

All scans copy the stage-1/`investigation/` conventions (docs/03b §1)
without modifying those files (`investigate2_main.py` copies the core
functions from `investigation/investigate_mismatch.py`):

- $\omega_n$ from `results/tables/qnm_omegas_0305.csv` (total-mass units,
  fixed remnant $M_f=0.9520329$, $\chi_f=0.6920852$ unless §5d says otherwise);
- linear `lstsq` amplitudes refit per $(N,t_0)$; mismatch Eq. 21
  ($1-\mathrm{Re}\langle h_{NR},h_{\rm mod}\rangle/\|h_{NR}\|\|h_{\rm mod}\|$,
  trapezoid) over the fit window;
- $t_0=\mathrm{linspace}(-25,60,50)$, $N=0\ldots7$, each dataset aligned at
  its own peak $|h_{22}|$;
- baseline window $[t_0,90]M$ (fixed end, as Giesler Eq. 3);
- memory-removed v3: `sxs.load("SXS:BBH:0305")` Lev6,
  `h.remove_memory(float(sim.metadata.relaxation_time))`,
  relaxation_time $=1375.5M$, on the raw Lev6 grid/raw-peak origin (as 03b).

Sanity checks: recomputed nomemory scan reproduces
`investigation/mismatch_scan_nomemory_v3.csv` with max abs diff $0.0$;
`qnm`-computed $\omega_n(M_f,\chi_f)$ in §5d reproduces the CSV to $0.0$;
raw v3 scan in `final_mismatch_plot.csv` is the 03b file (bit-identical to
stage-1, docs/03b §2).

Scripts/outputs (all under
`reproduction/01_thesis_python_mathematica/results/investigation2/`,
nothing outside it and this document was modified):

| Script | Role |
|---|---|
| `investigate2_main.py` (WSL) | §2 extraction, §4 windows/free/+d, §5 budget |
| `digitize_giesler_fig1.py` (WSL) | §6 Giesler Fig. 1 vector digitisation + PIL raster cross-check |
| `assemble_final.py` (Windows/WSL) | `final_mismatch_plot.csv`, overlay fig, `final_plot_spec.json` |
| `extract_giesler_text.py`, `probe_*.py`, `check_*.py`, `derive_report_numbers2.py` | provenance/diagnostics for §3, §6, numbers |

Environments: WSL `ringdown-review` venv (Python 3.12.3, sxs 2026.0.8,
numpy 2.5.5, scipy 1.18.1, h5py 3.16.0, PyMuPDF 1.28.6, PIL) with
`SXSCONFIGDIR=/home/adi/astroproject/reproduce/.sxs-cache`; Windows Python
3.14 for `assemble_final.py`/`derive_report_numbers2.py` only.

---

## 2. Extraction-order error (task §1): ruled out

### 2.1 What the v2 file contains

`SXS_BBH_0305v2/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5`
(WSL `/mnt/d/…`) contains exactly five top-level objects
(full listing: `v2_file_inventory.csv`, 313 datasets):

| Group | $Y_{l2m2}$ dataset | Notes |
|---|---|---|
| `Extrapolated_N2.dir` | `(13869, 3)` float64 (t, Re, Im) | peak index 12351, peak $|h_{22}|=0.38951$ |
| `Extrapolated_N3.dir` | `(13869, 3)` | peak index 12351, $0.38969$ |
| `Extrapolated_N4.dir` | `(13869, 3)` | peak index 12351, $0.38960$ |
| `OutermostExtraction.dir` | `(13869, 3)` | peak index 12350, $0.39045$; finite-radius, **not** extrapolated |
| `VersionHist.ver` | — | version history dataset |

There are **no FiniteRadii groups** in this Lev6 file. All four
$Y_{l2m2}$ share the *identical* absolute time grid (verified elementwise);
all groups carry identical `space_translation`/`boost_velocity` attributes
(CoM already applied). Inter-order global phase offsets (from the
$[0,60]M$ overlap, cf. the $14.09^\circ$ Lev5–Lev6 offset in 03b) are tiny:
N2–N3 $0.249^\circ$, N2–N4 $0.194^\circ$, N3–N4 $-0.054^\circ$
(N2–Outermost $-2.96^\circ$).

### 2.2 Per-order mismatch scans rise together

Exact $t_0$ fits, window $[t_0,90]M$ (`mismatch_scan_v2_extrapolation_orders.csv`
has the full scan; fig `figs/extraction_orders_mismatch.png`):

| Extraction | $t_0{=}0$ N=0 | $t_0{=}0$ N=7 | $t_0{=}30$ N=0 | $t_0{=}30$ N=7 | $t_0{=}50$ N=0 | $t_0{=}50$ N=7 | $t_0{=}60$ N=0 | $t_0{=}60$ N=7 |
|---|---|---|---|---|---|---|---|---|
| Extrapolated_N2 | 0.18084 | 3.03e-7 | 2.97e-5 | 4.11e-7 | 9.19e-6 | 5.06e-6 | 3.23e-5 | 1.72e-5 |
| Extrapolated_N3 | 0.18051 | 3.04e-7 | 2.95e-5 | 4.35e-7 | 9.77e-6 | 5.41e-6 | 3.44e-5 | 1.83e-5 |
| Extrapolated_N4 | 0.18058 | 3.03e-7 | 2.95e-5 | 4.53e-7 | 1.02e-5 | 5.79e-6 | 3.67e-5 | 1.99e-5 |
| OutermostExtraction | 0.18311 | 2.90e-7 | 3.15e-5 | 3.80e-7 | 8.30e-6 | 4.66e-6 | 3.02e-5 | 1.57e-5 |

At $t_0=60M$ the four orders span only $1.57$–$1.99\times10^{-5}$ (N=7,
$\pm12\%$ about the mean). **Every order rises to $\sim2\times10^{-5}$** —
the rise is in the common-mode waveform, not in anything that varies with
extrapolation order. (This confirms the 03a audit-calc control with full
scans.)

### 2.3 Inter-order mismatch floors are 2–3 orders below the observed rise

Phase-aligned inter-order comparisons over $[t_0,90]M$
(`extraction_interorder_mismatch.csv`; phase-maximised per window and
global-phase variants, as in the 03b resolution method):

| Pair | $t_0$ | phasemax mismatch | $\mathrm{RMS}\,\Delta h$ (phased) | $\mathrm{RMS}\,\Delta h_\perp$ | $\tfrac12(\Delta h_\perp/\sigma)^2$ |
|---|---|---|---|---|---|
| N2 vs N3 | 30 | 1.7e-9 | 2.62e-5 | 1.37e-6 | 1.7e-9 |
| N2 vs N3 | 50 | 1.5e-8 | 6.17e-6 | 9.0e-7 | 1.5e-8 |
| **N2 vs N3** | **60** | **5.0e-8** | **3.15e-6** | **8.1e-7** | 5.0e-8 |
| N2 vs N4 | 30 | 4.5e-9 | 2.19e-5 | 2.23e-6 | 4.5e-9 |
| N2 vs N4 | 50 | 6.8e-8 | 5.39e-6 | 1.92e-6 | 6.6e-8 |
| **N2 vs N4** | **60** | **2.9e-7** | **3.09e-6** | **1.95e-6** | 2.8e-7 |
| N3 vs N4 | 60 | 1.1e-7 | 1.42e-6 | 1.21e-6 | 1.1e-7 |
| N2 vs Outermost | 60 | 2.9e-7 | 3.49e-5 | 1.98e-6 | 3.0e-7 |

Reference observed values at $t_0=60M$: v2 N2 scan $1.72\times10^{-5}$,
nomemory v3 $2.12\times10^{-5}$ (N=7). The widest extrapolated spread
(N2–N4) phasemax floor, $2.9\times10^{-7}$, is **73× below** the observed
v2 mismatch; N2–N3 is 340× below. Extraction error at $[60,90]M$ therefore
does **not** reach the $\sim10^{-5}$ mismatch level in the orthogonal
component that mismatch actually sees (perp RMS $\le2.0\times10^{-6}$ vs
fit-residual RMS $1.68\times10^{-5}$, §5).

Two traps to avoid (both visible in the table):

- The *total* phased RMS $\Delta h$ over $[60,90]M$ is $3.1\times10^{-6}$
  (N2–N4), and $(\Delta h/\sigma)^2=1.4\times10^{-6}$ — already 15× below
  observed, before removing the parallel (amplitude/phase-rescaling)
  component, which mismatch normalisation discards. The honest floor is
  the phasemax/perp number, $2.9\times10^{-7}$.
- OutermostExtraction looks alarming in total RMS ($\Delta h$ RMS
  $3.49\times10^{-5}$, naive $(\Delta h/\sigma)^2=1.84\times10^{-4}$) but
  almost entirely parallel ($\alpha=0.0136$, a 1.36% amplitude difference
  at finite radius; perp RMS only $2.0\times10^{-6}$); its phasemax floor is still $2.9\times10^{-7}$ and its
  own scan rises identically ($1.57\times10^{-5}$ at 60M). Nobody should
  use Outermost for this comparison, but it is a useful control: even a
  *finite-radius* waveform gives the same late rise.

**Did Giesler use a specific order?** The paper never says (§3: the words
"extrapolat*" occur **zero times**). It cannot matter for the discrepancy:
all orders agree to $\pm15\%$ at 60M, while Giesler is $\sim100\times$
below all of them (§6). The v3 `Strain_N2` file is by name the N=2
extrapolation, i.e. the same family as the v2 N2 file used here.

---

## 3. Giesler waveform provenance (task §2): unspecified beyond "highest resolution"

Full text extracted with PyMuPDF (`giesler_full_text.txt`, 12 pp.;
`extract_giesler_text.py`). Keyword audit of the entire paper:
`extrapolat*` **0 hits**; `CCE` 0; `filter*` 0; `junk` 0; `BMS` 0;
`memory` 0; `Lev5`/`Lev6` 0; `rhOverM` 0. The two hits for "extraction" are
about extracting *information/overtones from data*, not waveform
extraction. "Truncated/truncating" occurs only for (i) Table I amplitude
digits (below) and (ii) truncating the *overtone series* near $n=7$.
There is no statement about waveform truncation, windowing, filtering,
junk-radiation removal, BMS frame, or extraction order anywhere in the paper.

What the paper *does* specify, verbatim:

> "Throughout, we focus on the aforementioned astrophysically relevant NR
> waveform SXS:BBH:0305 in the SXS catalog, which is modeled after the
> GW150914 event. … The resulting remnant in this simulation has a final
> mass $M_f = 0.9520\,M$ and dimensionless spin $\chi_f = 0.6921$." (§III)

> "…we begin by fixing the remnant properties to the final values provided
> by the NR simulation. … For $N$ included overtones, and a given choice of
> $t_0$, we determine the $(N+1)$ complex $C_{22n}$'s using **unweighted
> linear least squares**… We construct such a model waveform for $t\ge t_0$
> at many start times beginning at $t_0=t_{\rm peak}-25M$ and extending to
> times $t_0=t_{\rm peak}+60M$… the upper limit of the integral $T$ is
> chosen to be a time before the NR waveform has decayed to numerical
> noise. For the aforementioned NR simulation, we set $T=t_{\rm peak}+90M$."
> (§IV A, Eqs. 1–3) — identical conventions to ours (docs/03a §1).

Fig. 2 caption (their NR-error definition):

> "For reference, the lower panel also shows an estimate of the error in
> the NR waveform, $|h^{\overline{NR}}_{22}-h^{NR}_{22}|$, where
> $h^{NR}_{22}$ refers to the **highest resolution waveform of
> SXS:BBH:0305** and $h^{\overline{NR}}_{22}$ refers to the **next highest
> resolution** waveform for this same system. The two NR waveforms are
> **aligned at $t_0=t_{\rm peak}$, in both time and phase**."

Table I caption (the only "truncated" in a waveform context):

> "The amplitude values are **truncated such that the last significant
> figure agrees with** [sic] **the two highest resolutions** for the NR
> simulation." — i.e. rounding of *amplitude digits*, confirmed in §IV B:
> "computed for the highest numerical resolution … but are truncated at a
> level such that the estimates agree with the next highest resolution."

Turnover warning (§IV A, relevant to plot annotation):

> "…retaining this overtone still produces small mismatches at times
> beyond when this mode should no longer be numerically resolvable. This
> is due to overfitting to numerical noise after the higher overtones in
> each model have sufficiently decayed. We find that the turnover
> subsequent to the first mismatch minimum in Fig. 1 is a good
> approximation for when each overtone has a negligible amplitude."

**Verdict:** the exact file (filename, Lev label, extraction order, BMS
frame, any internal processing) is **UNVERIFIED** from the paper. The
authors were Caltech/TAPIR insiders with access to internal SpEC waveforms
in 2019, so a cleaner-than-public internal waveform (different BMS-frame
cleaning, different catalog vintage, possibly CCE-based) is *plausible* —
but it is speculation and is marked UNVERIFIED. What is established: it is
not extraction order (§2), not resolution label (both papers-of-record use
the highest Lev; and Lev5–Lev6 perp floors are $\sim10^{-6}$, §5), and not
the mismatch definition/window (identical, docs/03a §1, and confirmed
numerically in §6: our $t_0=0$ values reproduce theirs to $\sim10\%$).

---

## 4. Window / fit variants on memory-removed v3 (task §3)

All on nomemory v3 (exact $t_0$ fits; full scans in
`window_fit_variants_nomemory.csv`, fig `figs/window_variants2.png`).
Baseline (fit+eval $[t_0,90]$) N=7: $4.75\times10^{-7}$ @30,
$6.19\times10^{-6}$ @50, $2.12\times10^{-5}$ @60. N=0: $3.02\times10^{-5}$,
$1.08\times10^{-5}$, $3.89\times10^{-5}$.

### 4a. Fixed-duration windows $\Delta T=20M, 40M$ ($t_{\max}=t_0+\Delta T$)

| Variant | $t_0{=}30$ N=7 (window) | $t_0{=}50$ N=7 | $t_0{=}60$ N=7 | $t_0{=}60$ N=0 |
|---|---|---|---|---|
| baseline $[t_0,90]$ | 4.75e-7 | 6.19e-6 | 2.12e-5 | 3.89e-5 |
| $\Delta T=20$ | 3.28e-8 ([30,50]) | 5.37e-7 ([50,70]) | 3.47e-6 ([60,80]) | 2.82e-5 |
| $\Delta T=40$ | 3.30e-7 ([30,70]) | 6.19e-6 ([50,90]) | 3.33e-5 ([60,100]) | 5.10e-5 |

A 20M window lowers the late mismatch (×6 at 60M) only by *excluding* the
$[80,90]M$ segment where signal/offset is worst; it still rises ×106 from
30→60M, and its early-$t_0$ values (e.g. $3.6\times10^{-8}$ at $t_0=0$,
$3.3\times10^{-8}$ @30) are overfit-prone (8 modes in a 20M window where
$n\ge2$ overtones die within a few $M$) — $\Delta T=20$ is a diagnostic,
not a fix. $\Delta T=40$ worsens 60M (×1.6) by reaching to 100M. Window
duration modulates the rise at the factor-few level; it is not its cause
(consistent with 03b §5 for $\Delta T=30,80$).

### 4b. Fit window ≠ evaluation window

| Variant | $t_0{=}30$ N=7 | $t_0{=}50$ N=7 | $t_0{=}60$ N=7 |
|---|---|---|---|
| fit $[t_0,90]$, eval $[t_0,t_0{+}30]$ | 2.03e-7 (eval [30,60]) | 4.04e-6 (eval [50,80]) | 2.12e-5 (eval [60,90] ≡ baseline) |
| fit $[t_0,t_0{+}30]$, eval $[t_0,90]$ | 4.93e-7 (fit [30,60]) | 6.27e-6 (fit [50,80]) | 2.12e-5 (≡ baseline) |

Reading: (i) Restricting *evaluation* to the first 30M of the window lowers
the mismatch only modestly (×0.43–0.65 at 30–50M) — the deviation from a
QNM sum is already present in $[t_0,t_0{+}30]$, not only in the $[80,90]M$
tail of the window. (ii) Fitting *only* on the early, high-signal segment
and extrapolating the model into $[t_0{+}30,90]$ reproduces the baseline
late mismatch almost exactly — the late rise is a property of the **data**
in the late segment (it deviates from *any* QNM model fitted earlier),
not an instability of fitting in the late segment. This is the cleanest
evidence against "fitting noise in the late window" as the mechanism.

### 4c. Fundamental-only at late $t_0$

Already in the baseline: nomemory exact N=0 vs N=7 — @30M:
$3.02\times10^{-5}$ vs $4.75\times10^{-7}$ (63× apart, overtones still
needed); @50M: $1.08\times10^{-5}$ vs $6.19\times10^{-6}$ (1.7×);
@60M: $3.89\times10^{-5}$ vs $2.12\times10^{-5}$ (1.8×). By $t_0=50M$ all
$N$ have converged to within a factor $\lesssim2$ (full scan:
`mismatch_scan_nomemory_v3_recomputed.csv`) — the signature of a common
floor, with the surviving signal essentially pure fundamental. Using
N=0-only later does not flatten anything; it inherits the same rise
(minimum $6.28\times10^{-6}$ at $\approx41M$ on the scan grid, then up).

### 4d. Free $(M_f,\chi_f)$ refit per $t_0$: does not flatten the late rise

Nonlinear `least_squares` over $(M_f,\chi_f)$ with $C$ solved exactly by
linear lstsq at each $(M_f,\chi_f)$ (variable projection = joint
$(M_f,\chi_f,C)$ optimum; $\omega_n$ from `qnm`, bounds
$M_f\in[0.85,1.05]$, $\chi_f\in[0.40,0.95]$, start at catalog values;
`free_remnant_refit.csv`). Window $[t_0,90]M$ throughout.

| $t_0$, $N$ | fixed mismatch | free mismatch | ×gain | $M_f^{\rm free}$ | $\chi_f^{\rm free}$ | $\omega_0^{\rm free}$ vs fixed |
|---|---|---|---|---|---|---|
| 30, 0 | 3.02e-5 | 6.12e-6 | 4.9 | 0.95278 | 0.69042 | 0.55459−0.08517i (fixed 0.55578−0.08517i) |
| 30, 7 | 4.75e-7 | 4.10e-7 | 1.16 | 0.94887 | 0.68844 | 0.55598−0.08559i |
| 50, 0 | 1.08e-5 | 9.52e-6 | 1.13 | 0.95038 | 0.69035 | 0.55596−0.08539i |
| 50, 7 | 6.19e-6 | 5.64e-6 | 1.10 | 0.96398 | 0.70444 | 0.55457−0.08363i |
| 60, 0 | 3.89e-5 | 3.61e-5 | 1.08 | 0.95077 | 0.68958 | 0.55538−0.08538i |
| 60, 7 | 2.12e-5 | 1.56e-5 | 1.36 | **1.05000 (bound)** | 0.76048 | 0.53568−0.07434i |

At the two late start times, freeing the remnant gains almost nothing
(N=0: ×1.08–1.13 with $\omega_0$ essentially unchanged — the catalog
fundamental frequency is *right* for the late signal; N=7 at 60M gains
×1.36 only by running $M_f$ to its bound and distorting all frequencies
to partially mimic the offset/tail). Fixed-remnant inaccuracy amplified
by signal decay is therefore **ruled out** as the cause of the late rise.
(The ×4.9 gain for N=0 at 30M reflects residual overtone/nonlinear content
at 30M being partially absorbed by a small $\omega_0$ shift; it vanishes
by 50M.) Note the N=0 free fit has a near-degeneracy along constant
$\omega_0(M_f,\chi_f)$; the meaningful output there is $\omega_0^{\rm free}$,
which stays within 0.2% of the catalog value at all late $t_0$.

### 4e. Adding a constant $d$ (thesis Eq. 23) on nomemory data: removes the rise

| $t_0$ | $N$ | no-$d$ mismatch | with-$d$ mismatch | gain | $|d|$ fitted |
|---|---|---|---|---|---|
| 0 | 7 | 3.20e-7 | 3.09e-7 | 1.03 | 2.39e-5 |
| 30 | 7 | 4.75e-7 | 1.64e-7 | 2.9 | 2.08e-5 |
| 50 | 7 | 6.19e-6 | 1.09e-7 | 57 | 2.20e-5 |
| **60** | **7** | **2.12e-5** | **7.9e-8** | **268** | **2.18e-5** |
| 30 | 0 | 3.02e-5 | 3.02e-5 | 1.00 | 3.8e-6 (degenerate, see below) |
| 50 | 0 | 1.08e-5 | 2.19e-6 | 4.9 | 2.20e-5 |
| 60 | 0 | 3.89e-5 | 2.27e-6 | 17 | 2.24e-5 |

(`offset_d_nomemory.csv` full scan; fig `figs/free_and_offset_exact.png`.)
For N=7 the fitted $d$ is *stable* ($2.08$–$2.39\times10^{-5}$ for
$t_0=0$–60M) and one complex constant removes up to a factor 268 in
mismatch (16× in residual amplitude, since $\mathcal M\propto$ amplitude²)
— the residual over these windows is overwhelmingly **DC-like**, i.e. a
coherent offset, not incoherent noise (white noise cannot be removed
×268 by one parameter). The N=0 fit at $t_0=30M$ is degenerate (single
mode + constant over a still-overtone-contaminated window fits a spurious
small $d$ and gains nothing); by 50M, where the signal is fundamental-
dominated, N=0 finds the same $|d|\approx2.2\times10^{-5}$.

Consistency check: $\tfrac12(|d|/\sigma_{[t_0,90]})^2$ with $|d|=2.2\times10^{-5}$
predicts $3.9\times10^{-7}$ @30M (observed N=7: $4.75\times10^{-7}$),
$8.7\times10^{-6}$ @50M (observed $6.19\times10^{-6}$), $3.5\times10^{-5}$
@60M (observed N=0 $3.89\times10^{-5}$; N=7 lower because its modes
partially absorb the offset). The $t_0$ dependence needs no further
ingredients: fixed $|d|$, decaying $\sigma$.

**Physical identity of $d$:** the *same* $|d|\approx2\times10^{-5}$ and the
same collapse were found on the v2 file in the 03a audit (v2 N=7+$d$:
$8.2\times10^{-8}$ at 60M), and every v2 extrapolation order rises
identically (§2). So $d$ is a **common-mode property of the public
extrapolated waveforms** (v2 as-is and v3 after `remove_memory`), not a
v3-memory artefact (raw v3's memory offset is the separate, larger
$1.18\times10^{-4}$, docs/03b) and not an extraction-order effect. Whether
it is best described as a residual BMS/supertranslation offset of the
extrapolated waveform, an imperfect `remove_memory` remainder in v3
coincidentally matching v2's own offset, and/or the slowly-varying QNM
tail projected onto a constant over $[t_0,90]M$ is **UNVERIFIED** — a
constant basis cannot separate "true constant" from "tail ≈ constant over
this window". What is verified is its size, stability, coherence, and
common-mode character.

---

## 5. Signal / noise budget (task §4): which term accounts for $2\times10^{-5}$ at 60M?

Over windows $[t_0,90]M$ (`signal_noise_budget.csv`, fig
`figs/signal_noise_budget.png`; $\sigma$ = RMS $|h_{22}|$ of nomemory v3;
$\Delta h_\perp$ = component of the inter-waveform difference orthogonal
to the signal on that window — the only component mismatch sees):

| $t_0$ | $\sigma$ (nomem) | resid RMS N=7 | resid RMS N=0 | observed $\mathcal M$ N=7 / N=0 | $\Delta h_{\rm res}$ RMS (perp) | resolution phasemax floor | $\Delta h_{\rm extr}^{N2-N4}$ RMS (perp) | extraction phasemax floor |
|---|---|---|---|---|---|---|---|---|
| 0 | 0.15475 | 1.24e-4 | 8.98e-2 | 3.20e-7 / 0.18415 | 3.15e-4 (2.76e-4) | 1.59e-6 | 7.51e-5 (7.51e-5) | 1.18e-7 |
| 30 | 0.02358 | 2.29e-5 | 1.84e-4 | 4.75e-7 / 3.02e-5 | 9.32e-5 (6.10e-6) | 3.4e-8 | 2.19e-5 (2.23e-6) | 4.5e-9 |
| 50 | 5.279e-3 | 1.85e-5 | 2.44e-5 | 6.19e-6 / 1.08e-5 | 2.21e-5 (5.84e-6) | 6.19e-7 | 5.39e-6 (1.92e-6) | 6.8e-8 |
| **60** | **2.591e-3** | **1.68e-5** | **2.28e-5** | **2.12e-5 / 3.89e-5** | **1.15e-5 (5.78e-6)** | **2.48e-6** | **3.09e-6 (1.95e-6)** | **2.9e-7** |

(Resolution $\Delta h$: raw Lev5–Lev6, global-phase-aligned as in 03b;
extraction $\Delta h$: v2 N2 vs N4, §2.)

**The smoking gun is the second column block:** the N=7 fit-residual RMS
is $2.29, 1.85, 1.68\times10^{-5}$ at $t_0=30,50,60M$ — roughly *constant
in absolute terms* ($\approx|d|$) — while $\sigma$ falls
$0.02358\to0.005279\to0.002591$. Hence
$\mathcal M\approx\tfrac12(\mathrm{resid}/\sigma)^2$ (verified numerically:
$\tfrac12(\mathrm{resid}/\sigma)^2$ reproduces the observed mismatches to
$\lesssim1\%$ at every $t_0$ in the CSV) rises $\propto\sigma^{-2}$.

**Term-by-term accounting at $t_0=60M$** (observed: $2.12\times10^{-5}$):

- Resolution perp RMS $5.78\times10^{-6}$ → floor $2.48\times10^{-6}$
  (**8.5× below** observed; 12% of the residual variance). At 50M:
  $6.19\times10^{-7}$ vs observed $6.19\times10^{-6}$ (10× below); at 30M:
  $3.4\times10^{-8}$ vs $4.75\times10^{-7}$ (14× below). Subdominant at all
  $t_0\le60M$; it is the only floor that survives if the offset were removed.
- Extraction (N2–N4) perp RMS $1.95\times10^{-6}$ → floor $2.9\times10^{-7}$
  (**73× below**). Negligible.
- Residual offset/tail (common-mode, §4e): RMS $\approx|d|\approx2.2\times10^{-5}$
  before fitting; after the QNM fit absorbs part of it, the orthogonal
  remainder is $1.68\times10^{-5}$ — i.e. **this term accounts for
  essentially all of the observed residual** ($\sqrt{1.68^2-0.58^2-0.20^2}
  \times10^{-5}\approx1.57\times10^{-5}$ in quadrature after removing the
  resolution/extraction perp contributions).

**Warning on $(\Delta h/\sigma)^2$:** the task-requested raw scale
$(\Delta h_{\rm res}/\sigma)^2$ at 60M is $1.95\times10^{-5}$, coincidentally
equal to the observed mismatch — but it is **not** a floor. Lev5–Lev6 (and
inter-order) differences are dominated by the component *parallel* to the
signal (coherent amplitude/phase error $\propto h$ itself), which mismatch
normalisation removes; only $\Delta h_\perp$ counts. At 30M the raw scale
is $1.56\times10^{-5}$ vs a true phasemax floor of $3.4\times10^{-8}$
(460× overestimate) and observed $4.75\times10^{-7}$. Any budget that
quotes $(\Delta h/\sigma)^2$ without the perp decomposition will
misidentify resolution noise as the cause. (The CSV carries both, plus
$\tfrac12(\Delta h_\perp/\sigma)^2$, which tracks phasemax to $\sim1\%$.)

---

## 6. Digitised Giesler Fig. 1 (task §5): precise levels, divergence after $\sim$25M

**Method (better than raster sampling):** the publisher PDF contains Fig. 1
as native **vector strokes** (page 3 has no raster images; each $N$ curve
is a stroked polyline, legend colours in `giesler_digitized_meta.json`).
`digitize_giesler_fig1.py` extracts every vertex with PyMuPDF and calibrates
from the major-tick *vector segments themselves* (x ticks $-20\ldots50$,
y ticks $10^{-7}\ldots10^{0}$): linear fits give axis limits
$t_0\in[-25.00,+50.00]M$, $\mathcal M\in[10^{-7},10^{0}]$ (confirming the
printed axis really ends at $+50M$), with max tick residuals
$1.5\times10^{-4}M$ (x) and $1.9\times10^{-5}$ dex (y). Vertex spacing is
$\sim0.8M$; stroke half-width contributes $\sim0.015$ dex ($\sim3.5\%$).
Total geometric uncertainty $\sim5\%$ — far inside the $\pm30$–50% raster
tolerance. A PIL cross-check on a fresh 300-dpi render (nearest matching
colour pixel to the vector prediction, $\pm5$ px search) agrees with the
vector values to 2–13% at all sampled points (`raster_check_*` columns in
`giesler_digitized_at_t0s.csv`), validating the mapping end-to-end.
Outputs: `giesler_fig1_vector_xy.csv` (all vertices, all $N$),
`giesler_digitized_at_t0s.csv`, `giesler_digitized_scan_grid.csv`,
`giesler_digitized_meta.json`, overlay fig below.

| $t_0-t_{\rm peak}$ [M] | Giesler N=0 | Giesler N=7 | ours nomem N=0 (exact/scan*) | ours nomem N=7 (exact/scan*) | ratio ours/Giesler N=0 | ratio N=7 |
|---|---|---|---|---|---|---|
| 0 | 1.82e-1 | 2.93e-7 | 0.18415 | 3.20e-7 | 1.01 | 1.09 |
| 10 | 1.74e-2 | 2.61e-7 | 1.93e-2* | 3.04e-7* | 1.11* | 1.17* |
| 20 | 7.15e-4 | 2.37e-7 | 6.82e-4* | 3.07e-7* | 0.95* | 1.30* |
| 30 | 3.09e-5 | 1.71e-7 | 3.02e-5 | 4.75e-7 | 0.98 | 2.77 |
| 40 | 5.61e-6 | 1.27e-7 | 7.74e-6* | 1.46e-6* | 1.38* | 11.5* |
| 50 | 2.27e-6 | 1.56e-7 | 1.08e-5 | 6.19e-6 | 4.75 | 39.8 |

(*nearest scan-grid point, since no exact fit was run at 10/20/40M;
0/30/50 are exact fits. Giesler values are log-interpolated at the exact
$t_0$.)

![Ours (nomemory) vs Giesler digitized](../reproduction/01_thesis_python_mathematica/results/investigation2/figs/overlay_ours_vs_giesler_digitized.png)

Reading: for $t_0\le20M$ our memory-removed curves and Giesler's agree to
$\sim10$–30% at *both* N=0 and N=7 — the machinery, windows, frequencies
and (Lev6, N2-family) waveform all match. The curves diverge only after
$\sim25M$, first in N=7 (2.8× at 30M, 40× at 50M), later in N=0 (still
1.0× at 30M, 4.7× at 50M; Giesler N=0 keeps falling $\propto$ signal decay
to $2.27\times10^{-6}$ at 50M with no bottoming, while ours bottoms at
$6.28\times10^{-6}$ near 41M and rises). This is exactly the pattern of a
smaller absolute offset in their waveform: an offset $d_G$ contributes
$\tfrac12(d_G/\sigma)^2$; staying at $\mathcal M\approx1.5\times10^{-7}$
(N=7) out to $t_0=50M$ ($\sigma=5.28\times10^{-3}$) requires
$|d_G|\lesssim\sqrt{2\mathcal M}\,\sigma\approx2.9\times10^{-6}$, vs our
$|d|=2.2\times10^{-5}$ ($\gtrsim7\times$ larger). Their N=0 curve at 50M
($2.27\times10^{-6}$) similarly bounds any offset in their data to
$\lesssim8\times10^{-6}$ even if all of it were offset-driven. **Why their
waveform was cleaner is UNVERIFIED** (§3); that it was cleaner, by this
factor, at late times only, is now measured rather than eyeballed.

Note also, from the vector data (all $N$ in `giesler_digitized_at_t0s.csv`):
Giesler's curves are *not* perfectly flat — N=7 drifts
$2.93\to1.27\to1.56\times10^{-7}$ (0→40→50M), N=2 rises to a
$\sim1.1\times10^{-6}$ turnover bump near 25M then falls — the shallow
"turnover" of docs/03a §2, now quantified. The honest statement is
"flat to within a factor $\sim2$ to $+50M$", vs our nomemory N=7 rise of
$\sim20\times$ from its 13M minimum to 50M ($3.1\times10^{-7}\to6.2\times10^{-6}$).

---

## 7. Ranked verdict

**What causes the residual rise in our memory-removed curve?**

| Rank | Cause | Verdict | Key numbers |
|---|---|---|---|
| 1 | **Common-mode quasi-constant residual offset** $|d|\approx2.2\times10^{-5}$ in $h_{22}$ (both v2 and nomemory v3; all extraction orders, both resolutions) | **DOMINANT — accounts for the observed $2.1\times10^{-5}$ at 60M** | +$d$ fit: $2.12\times10^{-5}\to7.9\times10^{-8}$ (×268) @60M N=7; $|d|$ stable 2.08–2.39e-5 for $t_0=0$–60M; resid RMS $\approx$ const $\approx|d|$ while $\sigma$ falls ×9 (30→60M) |
| 2 | **Shrinking window / decaying signal** $[t_0,90]M$, $\sigma$: 0.1547→0.0236→0.00528→0.00259 at $t_0=$ 0/30/50/60M | **Amplifier (sets the shape)** | $\mathcal M\approx\tfrac12(d/\sigma)^2$ tracks observed to $\sim$factor 1–2; window variants move late values by factors ≲6 (§4a/b), fit-eval tests show the deviation is in the data, not the fit (§4b) |
| 3 | Resolution noise (Lev5–Lev6 perp component) | Subdominant | Floor $2.48\times10^{-6}$ @60M = 8.5× below observed (12% of residual variance); $6.2\times10^{-7}$ @50M (10× below) |
| 4 | Extraction-order error (v2 N2/N3/N4) | **Ruled out** | Scans agree ±15% @60M; inter-order phasemax floor $2.9\times10^{-7}$ = 73× below observed; perp RMS ≤2.0e-6 vs resid 1.68e-5 |
| 5 | Fixed-remnant inaccuracy | **Ruled out** | Free $(M_f,\chi_f)$: ×1.08–1.36 gains at 50–60M for both N; N=0 $\omega_0^{\rm free}$ within 0.2% of catalog; N=7 @60M free fit hits $M_f$ bound for its ×1.36 |
| 6 | Incoherent fitting noise / overtone overfitting as the *mechanism* | **Ruled out as mechanism** (interpretation caveat only) | One coherent parameter ($d$) removes ×268; fit-on-early/eval-on-late reproduces the rise (§4b). Overfitting is real for *short* windows (ΔT=20 early values) and for reading physics into post-minimum N=7 coefficients (Giesler's own warning) — it does not create the rise |
| 7 | Fundamental-only vs overtones at late $t_0$ | Irrelevant to the rise | All $N$ converge within ×2 by 50M; N=0 rises the same way (§4c) |

**What explains Giesler's flatness?** Their waveform's effective late-time
offset/floor was $\gtrsim7\times$ smaller in amplitude
($|d_G|\lesssim3\times10^{-6}$ vs our $2.2\times10^{-5}$), with identical
conventions, frequencies, window, and (to the precision testable)
resolution. The paper documents nothing else about the waveform (§3), so
the mechanism — internal vs public catalog vintage, BMS-frame cleaning,
CCE vs extrapolation, or other processing — is **UNVERIFIED**. It is
*not* extraction order (§2: all orders identical), *not* memory (v2-era
waveforms had none, docs/03a §4, and our v2 file rises the same way),
*not* window choice (§4a/b), and *not* remnant freedom (§4d).

**Is our curve "wrong"?** No. The memory-removed v3 curve faithfully
reproduces the thesis-era public v2 curve to $\lesssim25\%$ (03b) and
reproduces Giesler's Fig. 1 quantitatively for $t_0\lesssim20M$ (≤30%,
§6). The residual rise is a real property of the *public* waveforms'
$h_{22}$ at the $2\times10^{-5}$ level, amplified by the fixed-end window
convention. The plot fix is therefore about **presentation** —
which curve is primary, where floors are drawn, how far to plot, and what
the caption claims — not about recomputing anything differently (§8).

---

## 8. Final plot specification (for the website / animation)

Chart-ready data: **`final_mismatch_plot.csv`** in `investigation2/`
(columns defined in `final_plot_spec.json`):
`t0_over_M, nomemory_N0..N7, raw_N7, floor_resolution, floor_extraction,
giesler_digitized_N0, giesler_digitized_N7` (+ trailing extras `raw_N0`,
`v2_N2_N7`, `floor_resolution_globalphase`). $t_0$ grid
$\mathrm{linspace}(-25,60,50)$; Giesler columns blank beyond $+50M$.

### 8.1 Axes

- $x$: $t_0-t_{\rm peak}\ [M]$, **main panel $-25$ to $+50$** (exact overlay
  with Giesler Fig. 1 as printed). Data to $+60M$ are in the file; if the
  website extends the axis to $+60M$, draw a vertical dotted line at
  $+50M$ labelled "end of Giesler Fig. 1 plotted range (text scan to +60M
  not plotted)" and keep the $>50M$ segment visually secondary.
  Do **not** silently truncate the nomemory curves at 50M in the data —
  the animation/slider may use the full range, the static comparison
  panel should match Giesler's axis.
- $y$: mismatch, log scale, $[10^{-7},\,1]$ (same as Giesler Fig. 1).
  Note the floors dip to $\sim3\times10^{-8}$ near $t_0\approx23M$;
  either extend the floor lines only (ylim $3\times10^{-8}$) or clip them
  with a note — do not let the floor lines silently disappear mid-panel.

### 8.2 Curves

- **Main (solid, 8 curves):** `nomemory_N0..N7` — memory-removed v3,
  fixed remnant, window $[t_0,90]M$. Use the Giesler Fig. 1 colour order
  (N=0 cornflower blue, N=1 brown, N=2 orange, N=3 purple, N=4 teal,
  N=5 grey, N=6 salmon, N=7 black) for direct comparability.
- **Diagnostic (dashed grey, N=7 only):** `raw_N7` — raw v3 *with* memory.
  Label explicitly "raw v3 with memory (diagnostic)". It is not a
  modelling failure; it visualises the $1.18\times10^{-4}$ memory offset
  (docs/03b). (`raw_N0` is in the file if wanted.)
- **Floors (dotted lines or a light band = max of the two):**
  `floor_resolution` (Lev5–Lev6 phasemax; use `floor_resolution_globalphase`
  only if a second, higher resolution line is wanted — and **never** the
  naive own-peak column, a 3% alignment artefact, docs/03b §4) and
  `floor_extraction` (v2 N2–N4 phasemax). Label: "NR floor: resolution /
  extraction (orthogonal component)". The band between them is
  $3\times10^{-9}$–$2.5\times10^{-6}$ across the range — draw as lines,
  not a filled band, or the band will read as uncertainty on the data.
- **Giesler overlay (comparison panel only):** `giesler_digitized_N0/N7`
  as dashed lines/markers in the same colours, captioned as digitised
  from the published Fig. 1 (vector-stroke extraction, $\sim5\%$), blank
  beyond $+50M$. Do not present digitised values as our computed data,
  and do not use them as an animation target.
- Optional cross-check curve: `v2_N2_N7` (thesis-era file) — recommended
  *off* by default, available for a "thesis-era file agrees to ≲25%"
  toggle.

### 8.3 Annotations

1. **Shade $t_0>+30M$** ("turnover / floor regime — all-$N$ convergence
   diagnoses the waveform residual floor, not overtone content"). This is
   Giesler's own warning (quote in §3); per-$N$ first-minimum ticks from
   their Table I ($t_{\rm fit}-t_{\rm peak}=$ 47.0, 18.5, 11.9, 8.1, 5.0,
   3.0, 1.5, 0.0M for N=0…7) are a good optional overlay.
2. Mark the nomemory N=7 minimum: $2.88\times10^{-7}$ at $t_0\approx13.2M$
   (scan grid; exact-fit minimum region $3.0$–$3.3\times10^{-7}$,
   $t_0=0$–20M), and the 60M value $2.12\times10^{-5}$ if the axis extends.
3. State the window in the caption: every point is a *different* window
   $[t_0,90]M$ (30M long at $t_0=60M$); signal RMS there is
   $2.6\times10^{-3}$, i.e. $<1\%$ of peak.

### 8.4 Exact caption numbers (use these; exact $t_0$ fits unless labelled scan)

| Quantity | Value |
|---|---|
| nomemory N=7: $t_0=0/30/50/60M$ (exact) | 3.20e-7 / 4.75e-7 / 6.19e-6 / 2.12e-5 |
| nomemory N=7 scan minimum ($t_0\ge0$) | 2.88e-7 at $t_0=13.2M$; ratio 60M/min = 73.7× |
| nomemory N=0: $t_0=0/30/50/60M$ (exact) | 0.18415 / 3.02e-5 / 1.08e-5 / 3.89e-5 |
| raw v3 (with memory) N=7 @60M (exact = scan) | 7.96e-4 |
| resolution floor (phasemax) @0/30/50/60M (exact windows) | 1.59e-6 / 3.4e-8 / 6.19e-7 / 2.48e-6 |
| extraction floor N2–N4 (phasemax) @30/50/60M | 4.5e-9 / 6.8e-8 / 2.9e-7 |
| +$d$ on nomemory N=7 @60M | 7.9e-8 (from 2.12e-5), $\|d\|=2.18\times10^{-5}$ |
| Giesler digitised N=7 @0/10/20/30/40/50M | 2.93e-7 / 2.61e-7 / 2.37e-7 / 1.71e-7 / 1.27e-7 / 1.56e-7 |
| Giesler digitised N=0 @0/10/20/30/40/50M | 0.1819 / 0.01745 / 7.15e-4 / 3.09e-5 / 5.61e-6 / 2.27e-6 |

Suggested verbatim caption:

> SXS:BBH:0305 (2,2), SXS v3.0.0 Lev6 with gravitational-wave memory
> removed (`remove_memory`, relaxation_time = 1375.5M); fixed remnant
> ($M_f,\chi_f$), linear least-squares amplitudes refit at each start time
> $t_0$, mismatch over $[t_0,t_{\rm peak}+90M]$. Dashed: raw v3 with memory
> (constant $h_{22}$ offset $1.18\times10^{-4}$; diagnostic only). Dotted:
> Lev5–Lev6 resolution and inter-extrapolation (N2–N4) floors. The
> memory-removed curve plateaus at $\sim3\times10^{-7}$ (N=7) to
> $t_0\approx30M$, then rises to $2.1\times10^{-5}$ at $+60M$, $\sim8\times$
> above the resolution floor: a residual quasi-constant offset
> ($|d|\approx2.2\times10^{-5}$, common to the v2 and v3-nomemory public
> waveforms; adding thesis Eq. 23's constant reduces the 60M mismatch to
> $8\times10^{-8}$) divided by the decaying signal in the shrinking
> window — not resolution noise, extraction error, window choice, or
> remnant error (docs/03c). Past each curve's first minimum (shaded,
> $>+30M$) retained overtones overfit this floor (Giesler et al. 2019,
> p. 3); Giesler et al.'s Fig. 1 (digitised, dashed in comparison panel)
> stays flat to its plotted $+50M$ edge, implying their waveform's
> effective offset was $\lesssim3\times10^{-6}$ (mechanism unspecified in
> the paper).

### 8.5 What not to do

- Do not plot the raw-v3-with-memory curve as the headline scan (it is the
  pre-03b bug, now understood), and do not add the Eq. 23 constant $d$ to
  the headline curves (it changes the model being compared to Giesler;
  show it only as the diagnostic in §4e).
- Do not "fix" the rise with a short fixed-duration window: $\Delta T=20M$
  values at early $t_0$ are overfit-prone and at 60M still rise ×106.
- Do not quote $(\Delta h/\sigma)^2$ or the naive own-peak Lev5–Lev6
  mismatch as floors (§5 warning; docs/03b §4).
- Do not extend the Giesler digitised curves beyond $+50M$ by extrapolation,
  and do not describe the digitisation as "$\pm50\%$ pixel reads" — it is a
  $\sim5\%$ vector extraction (§6).

---

## 9. Outputs and reproducibility

All in `reproduction/01_thesis_python_mathematica/results/investigation2/`:

| File | Contents |
|---|---|
| `investigation2_summary.json` | all machine-readable numbers above (+ Giesler meta, final spec) |
| `final_mismatch_plot.csv` | **chart-ready final data (§8)** |
| `final_plot_spec.json` | axis/curve/annotation spec + caption numbers (same as §8) |
| `v2_file_inventory.csv` | every group/dataset in the v2 Lev6 file |
| `mismatch_scan_v2_extrapolation_orders.csv` | $t_0\times\{$N2,N3,N4,Outermost$\}\times$ qnm N0–7 |
| `extraction_interorder_mismatch.csv` | inter-order phasemax/global/naive + RMS deltas per $t_0$ |
| `mismatch_scan_nomemory_v3_recomputed.csv` | nomemory scan (sanity-identical to 03b) |
| `resolution_floor2.csv` | Lev5–Lev6 phasemax/global/naive per $t_0$ |
| `window_fit_variants_nomemory.csv` | baseline/ΔT20/ΔT40/fit90eval30/fit30eval90, N=0,7 scans |
| `offset_d_nomemory.csv` | ±constant $d$ scan, N=0,7 (+ exact all-$N$ in JSON) |
| `free_remnant_refit.csv` | free-$(M_f,\chi_f)$ refits, $t_0=30,50,60M$, N=0,7 |
| `signal_noise_budget.csv` | §5 budget table (0/30/50/60M) |
| `giesler_fig1_vector_xy.csv` | all Fig. 1 curve vertices (all $N$), data coordinates |
| `giesler_digitized_at_t0s.csv` | all $N$ at $t_0=0,10,\ldots,50M$ + PIL raster cross-check N=0,7 |
| `giesler_digitized_scan_grid.csv` | all $N$ on the project scan grid (blank $>50M$) |
| `giesler_digitized_meta.json` | calibration, colours, uncertainty, axis limits |
| `giesler_full_text.txt` | extracted Giesler paper text (§3 audit) |
| `figs/extraction_orders_mismatch.png` | §2.2 |
| `figs/interorder_and_resolution_floors.png` | §2.3/§5 floors vs observed |
| `figs/window_variants2.png` | §4a/b |
| `figs/free_and_offset_exact.png` | §4d vs §4e bars |
| `figs/signal_noise_budget.png` | §5 budget bars @60M |
| `figs/overlay_ours_vs_giesler_digitized.png` | §6 (also the basis for §8) |

Re-run (in order):
```bash
wsl -d Ubuntu -- /home/adi/astroproject/ringdown-review/.venv/bin/python \
  /mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/reproduction/01_thesis_python_mathematica/results/investigation2/investigate2_main.py
wsl -d Ubuntu -- /home/adi/astroproject/ringdown-review/.venv/bin/python \
  /mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/reproduction/01_thesis_python_mathematica/results/investigation2/digitize_giesler_fig1.py
python "…/investigation2/assemble_final.py"   # Windows Python is fine
```
(`investigate2_main.py` needs the offline sxs cache for Lev6/Lev5 and the
v2 file on D:; Lev5 was already cached by the 03b run.)

**Caveats / UNVERIFIED:** (i) physical decomposition of the
$2.2\times10^{-5}$ offset (BMS/extrapolation common-mode vs
`remove_memory` remainder vs tail-projection) — §4e; (ii) Giesler's exact
waveform file/processing and hence the mechanism of their smaller floor —
§3; (iii) free-fit N=7 @60M hits the $M_f$ bound, so its ×1.36 gain is a
lower bound on "even desperate overfitting gains little", not a physical
remnant estimate; (iv) digitised Giesler values are the *plotted* curves
(authors' decimation, if any, included; vertex spacing $\sim0.8M$),
uncertainty $\sim5\%$ geometric + interpolation smoothing at sharp minima;
(v) the resolution pair uses raw (memory-bearing) Lev5/Lev6 as in 03b —
memory cancels in the aligned difference to the precision shown
(perp RMS at 60–90M is $5.8\times10^{-6}$, well below the offset in
question), but a memory-removed Lev5–Lev6 pair was not recomputed here.

**Files not modified:** `website/`, `visuals/`, all stage-1 and
`investigation/` files (read/copied-from only, per task scope).
