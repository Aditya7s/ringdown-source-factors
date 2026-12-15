# 03a — Why does our mismatch scan rise at late $t_0$ when Giesler Fig. 1 plateaus?

**Task:** literature audit of the discrepancy between (i) this project's
mismatch-vs-start-time scan for SXS:BBH:0305 (minimum $\sim6.6\times10^{-7}$
near $t_0\sim0$, rising steadily to $\sim10^{-3}$ by $t_0=+60M$) and
(ii) Giesler et al., *Phys. Rev. X* **9**, 041060 (2019), Fig. 1, which the
user believes shows a horizontal plateau at late $t_0$.

**Method:** read the local PDFs listed in §8; rendered Giesler p. 3 (Fig. 1)
and p. 4 (Fig. 2), and thesis Fig. 4 / Eq. (21)–(22) pages, to PNG with
PyMuPDF (`fitz`) in WSL venv
`/home/adi/astroproject/ringdown-review/.venv/bin/python` and **viewed the
renders** (crops in `docs/assets-giesler-fig1/`); extracted PDF text for
quotation. In addition, three read-only **audit calculations** on local
waveform files already on disk (no project files modified) were run to test
the ranked hypotheses quantitatively; they are labelled **[Audit-calc]** and
spelled out in §6.3 so they can be reproduced. Everything else is tagged
**[Lit]** (in the cited paper), **[Local]** (in a named project file), or
**UNVERIFIED**.

---

## TL;DR verdict

1. **Giesler Fig. 1 does not rise to $10^{-3}$, and it is not perfectly
   horizontal either.** After each curve's first minimum there is a shallow
   "turnover" bump (factor $\lesssim1.5$), then the curves are essentially
   flat to slightly declining out to the **plotted** right edge
   $t_0-t_{\rm peak}=+50M$, at levels $1.4\times10^{-7}$ (N=7) to
   $2.1\times10^{-6}$ (N=0) **[Lit, rendered Fig. 1, §2]**. The paper *text*
   says the scan extends to $+60M$; the *plot axis ends at $+50M$*.
2. **The thesis's own Fig. 4 does rise at late $t_0$** — all curves converge
   and climb together from $\sim30M$ to $\sim2$–$3\times10^{-5}$ at $+60M$
   **[Lit, rendered thesis Fig. 4, §3]**. So a late rise per se is not an
   artefact of this project; its *level* in our v3 scan ($\sim8\times10^{-4}$
   at $+60M$, N=7) is $\sim$40× the thesis/public-v2 level and
   $\sim$5000× the Giesler Fig. 1 level at $+50M$.
3. **Dominant cause of *our* extra rise: the SXS v3 memory correction.**
   `Lev6:Strain_N2.h5` (our input) contains gravitational-wave memory that
   the v2 extrapolated waveform used by Giesler/thesis does not
   **[Lit: Scheel et al. §3.6]**. In $h_{22}$ this leaves a late-time
   constant offset $|d|\approx1.34\times10^{-4}$ **[Audit-calc]**. A sum of
   damped sinusoids cannot fit a constant; as $t_0\to60M$ the QNM signal in
   the shrinking window $[t_0,90M]$ decays below that offset, so the
   *normalised* mismatch climbs $\propto(\text{offset}/\text{signal})^2$.
   Adding one constant (thesis Eq. 23) — or, preferably, removing memory —
   restores a $\sim10^{-7}$ plateau to $+60M$ **[Audit-calc, §5–§6]**.
4. **Secondary cause (explains the thesis/v2-level rise to $\sim2\times10^{-5}$):**
   a coherent late-time residual floor $\sim2\times10^{-5}$ in the public
   extrapolated waveform (NR noise + extraction/BMS offset + tail, in
   unknown proportions), amplified by the same shrinking window
   **[Audit-calc + Lit]**. Giesler's own waveform appears cleaner than the
   public v2 file at late times (Fig. 2 residual $\sim3\times10^{-6}$ at
   80–90M); *why* is **UNVERIFIED** — the paper does not specify the exact
   file/processing beyond "highest resolution".
5. **Ruled out as dominant:** definition differences (Eqs. identical, §1),
   power-law tail alone, and spherical–spheroidal mixing (§5).

**Recommended fix (§7):** for a Giesler comparison, rerun the scan on a
memory-removed waveform (`remove_memory()`, or the v2 `Extrapolated_N2`
file), keep the fixed endpoint $T=t_{\rm peak}+90M$, plot to $+50M$ (or
$+60M$ with a note), and annotate the post-minimum "turnover" regime per
Giesler's overfitting discussion. Keep the current v3-no-offset curve only
as a labelled diagnostic, not as the Giesler reproduction.

---

## 1. Giesler definition vs ours, side by side

### 1.1 The equations

Giesler et al. model (their Eq. 1, p. 2) **[Lit]**:

$$h^{N}_{\ell m}(t)=\sum_{n=0}^{N} C_{\ell mn}\,e^{-i\omega_{\ell mn}(t-t_0)},\qquad t\ge t_0,$$

with $\omega_{\ell mn}=\omega_{\ell mn}(M_f,\chi_f)$ from perturbation
theory. Mismatch and inner product (their Eqs. 2–3, p. 3, rendered):

$$\mathcal{M}=1-\frac{\langle h^{NR}_{22},h^{N}_{22}\rangle}
{\sqrt{\langle h^{NR}_{22},h^{NR}_{22}\rangle\langle h^{N}_{22},h^{N}_{22}\rangle}},
\qquad
\langle x(t),y(t)\rangle=\int_{t_0}^{T} x(t)\,\overline{y(t)}\,dt .$$

Verbatim on the fit and window (p. 3) **[Lit]**:

> "we begin by fixing the remnant properties to the final values provided by
> the NR simulation. With the mass $M_f$ and dimensionless spin $\chi_f$
> fixed, the set of frequencies $\omega_{22n}(M_f,\chi_f)$ is fully specified
> by perturbation theory. The only remaining free parameters in Eq. (1) are
> the complex coefficients $C_{22n}$ and the model start time $t_0$. For $N$
> included overtones, and a given choice of $t_0$, we determine the $(N+1)$
> complex $C_{22n}$'s using **unweighted linear least squares**, thus
> obtaining a model waveform given by Eq. (1)."

> "…the lower limit of the integral is the start time parameter $t_0$ in
> Eq. (1), and the upper limit of the integral $T$ is chosen to be a time
> **before the NR waveform has decayed to numerical noise**. For the
> aforementioned NR simulation, we set $T=t_{\rm peak}+90M$."

> "We construct such a model waveform for $t\ge t_0$ at many start times
> beginning at $t_0=t_{\rm peak}-25M$ and extending to times
> $t_0=t_{\rm peak}+60M$, where $t_{\rm peak}$ is the peak amplitude of the
> complex strain."

Remnant values used: $M_f=0.9520\,M$, $\chi_f=0.6921$ (their §III, p. 2)
**[Lit]** — matches the catalog values in our
`data/sxs/metadata_0305.json` ($M_f=0.9520329397$, $\chi_f=0.6920851868$)
**[Local]**.

### 1.2 Point-by-point comparison

| Item | Giesler et al. PRX 9, 041060 **[Lit]** | Thesis (Sharma 2022) **[Lit/Local]** | This project **[Local: `reproduction/01_thesis_python_mathematica/python/fit_bbh0305.py`]** |
|---|---|---|---|---|
| Model | Eq. (1): $\sum_{n=0}^N C_{22n}e^{-i\omega_{22n}(t-t_0)}$, no constant | Eq. (20) pure sum; Eq. (23) adds constant $d$ (see §3) | Eq. 20 form, `design()` lines 109–113; constant $d$ only in a $t_0=0$ test (line 153) |
| $C_{\ell mn}$ per $t_0$ | Unweighted **linear** least squares, refit at every $(N,t_0)$; $M_f,\chi_f$ fixed to NR values | "non-linear least squares minimization and a curve fit" (§2.2) for Fig. 2; sweep used Eq. (23) nonlinear fit (thesis text + local notebooks per docs/00). **Which optimiser reached the Fig. 4 values is UNVERIFIED** | Linear `scipy.linalg.lstsq` over $[t_0,90]M$ per $(N,t_0)$ (`fit_and_mismatch`, lines 125–132) — same optimum as Giesler's linear LSQ |
| Frequencies | $\omega_{22n}(M_f,\chi_f)$, $M_f=0.9520$, $\chi_f=0.6921$ | `qnm` package (§1.2), $\chi=0.69$ stated in §2.2 | `qnm` 0.4.4 ladder at $M_f=0.9520329$, $\chi_f=0.6920852$; stored in `results/fit_summary.json` **[Local]** |
| Mismatch | Eq. (2) as printed: **no explicit Re or modulus** on the numerator | Eq. (21) same form, no Re; Eq. (22) printed $\int_0^T$ (rendered, `thesis_p8.png`) with "$T$ is the time after $t_{\rm peak}$" — notation inconsistent with a $t_0$ scan; numeric $T$ **not stated in the thesis §2.2 text (UNVERIFIED)** | `1 − Re⟨h_NR,h_mod⟩/(‖h_NR‖‖h_mod‖)` with trapezoid integrals (lines 116–122) |
| Window | $[t_0,T]$, $T=t_{\rm peak}+90M$ **fixed** | UNVERIFIED from thesis text; thesis-era notebook README says window $t_0\ldots t_0+90M$ (docs/00 §1.4, **[Local]** provenance, not thesis text) | $[t_0,90M]$ relative to peak $\lvert h_{22}\rvert$, fixed end (`T_WIN=(-25,90)`, line 64) — **identical to Giesler** |
| $t_0$ scan | Text: $t_{\rm peak}-25M$ to $+60M$; **Fig. 1 axis plotted only to $+50M$** (§2) | Fig. 4 axis $-25\ldots+60M$ (rendered) | `linspace(-25,60,50)` (line 65) |
| $t_{\rm peak}$ | "peak amplitude of the complex strain" (p. 3); §II notes peak of $h$ precedes peak luminosity (7M), peak $\Psi_4$ (10M), peak luminosity of $\Psi_4$ (11M) | "peak strain amplitude" | Sample of max $\lvert h_{22}\rvert$ in the loaded array (line 86) |
| Waveform | SXS:BBH:0305, "highest resolution" (Fig. 2 caption, Table I text). **Exact filename / extraction order / post-processing not stated — UNVERIFIED.** Consistent identification is Lev6 extrapolated strain (docs/01 §3.3) | "highest resolution NR waveform" (§2.2); Fig. 1 titled "**Sliced Extrapolated Waveform** of the $l=2\,m=2$ Mode" (rendered `thesis_p8.png`) ⇒ extrapolated, not CCE. Local thesis-era file is v2 `Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5`, `Extrapolated_N2.dir` (docs/01 §6.3) **[Local]** | **SXS v3.0.0 `Lev6:Strain_N2.h5`** via `data/sxs/h0305.npz` (lines 22–25) — **memory-added** (see §4), CoM re-done, `truncate.tol=1e-10` sidecar (docs/01 §6.1) **[Local]** |

Two points often suspected as culprits can be closed immediately:

* **The `Re` in our mismatch is not a difference at the optimum.** When
  $C_{22n}$ comes from unweighted least squares over the *same* window as
  the mismatch integral, the residual is orthogonal to the model subspace,
  so $\langle h^{NR},h^{N}\rangle=\langle h^{N},h^{N}\rangle$ is real
  **[Audit-calc/derivation]**. Giesler's printed Eq. (2) without Re and our
  `Re` version therefore coincide at the fitted optimum.
* **Early-time agreement confirms the machinery.** Our scan at
  $t_0\approx0$–20M matches the *shape and order of magnitude* of Giesler
  Fig. 1 for every N (e.g. N=7 minimum $6.6\times10^{-7}$ at
  $t_0=-0.7M$ **[Local: `fit_summary.json`]**, vs $\sim2.5\times10^{-7}$
  read from Giesler Fig. 1 near $t_0\sim0$ **[Lit, visual read, §2]**).
  The divergence is a *late-time, version-dependent* effect, not a formula
  error. (Main-agent preliminary extraction — identical Eqs. (2)–(3),
  identical scan range in text, turnover paragraph on p. 3 — is hereby
  **verified independently** against the renders.)

The one real methodological difference in the table is therefore the
**waveform version**: Giesler/thesis-era public files are v2 extrapolated
strain with **no memory**; ours is v3 `Strain_N2` **with memory added**.
§4–§6 show this is not a cosmetic difference at late $t_0$.

---

## 2. What Giesler Fig. 1 actually shows (rendered p. 3)

Evidence: `docs/assets-giesler-fig1/giesler_p3.png` (full page) and
`giesler_fig1_crop.png` (400 dpi crop). Readings below are visual reads off
the log axis (accurate to roughly a factor $\sim1.5$); they are quoted to
establish *levels and shapes*, not digits.

* **Axes:** $\mathcal{M}$ from $10^{-7}$ to $10^{0}$; $t_0-t_{\rm peak}$
  from $\approx-25M$ (left edge) to **$+50M$ (right edge, last tick)**.
  The text's $+60M$ endpoint is **not plotted**.
* **Each curve falls steeply, then bottoms out at its own first minimum,**
  with higher N bottoming earlier and lower — exactly the caption's
  "minimum consistently shifting to earlier times". Approximate minima
  (visual): N=7 $\sim2.5\times10^{-7}$ near $t_0-t_{\rm peak}\approx0$;
  N=6 $\sim2.7\times10^{-7}$ near $+2M$; N=5 $\sim3\times10^{-7}$ near
  $+5$–10M; N=4 $\sim3.4\times10^{-7}$ near $+3$–5M; N=3
  $\sim4.3\times10^{-7}$ near $+8M$; N=2 $\sim6\times10^{-7}$ near
  $+11M$; N=1 $\sim1.7\times10^{-6}$ near $+18M$. N=0 has **no minimum in
  the plotted range** — it is still falling at $+50M$.
  Cross-check **[Lit]**: their Table I (p. 7) lists the fit time
  $t_{\rm fit}$ (earliest minimum) used per model as
  $t_{\rm fit}-t_{\rm peak}$ = 0.00, 1.50, 3.01, 5.04, 8.05, 11.85, 18.48,
  47.00M for N = 7, 6, 5, 4, 3, 2, 1, 0. (Note their Table I caption
  clarifies "truncated" refers to *rounding amplitude digits* so the two
  highest resolutions agree — not waveform truncation.)
* **After the minimum there is a shallow turnover, then a plateau.**
  E.g. N=2 rises from $\sim6\times10^{-7}$ at $+11M$ to
  $\sim1.1\times10^{-6}$ at $\sim+25M$ (factor $\lesssim1.8$), then eases
  down; N=1 rises $\sim1.7\to2.0\times10^{-6}$ between $+18M$ and
  $+26M$, then declines slowly. N=5–7 are flat to within tens of percent
  from $\sim+10M$ to $+50M$, drifting *downward* slightly
  (N=7: $\sim2.5\times10^{-7}\to1.4\times10^{-7}$).
* **At the right edge ($+50M$)** the ordering is preserved and the levels
  are approximately: N=7 $1.4\times10^{-7}$ < N=6 $1.9\times10^{-7}$ <
  N=5 $2.6\times10^{-7}$ < N=4 $3.4\times10^{-7}$ < N=3
  $4.6\times10^{-7}$ < N=2 $6.5\times10^{-7}$ < N=1
  $1.3\times10^{-6}$ < N=0 $2.1\times10^{-6}$. The curves "converge" only
  in the sense that N=0 (and, earlier, N=1) are still descending toward
  the others; the high-N curves do not climb to meet them.
* **No curve rises steadily to $10^{-3}$; no curve rises at all after
  $\sim+30M$.** A "horizontal plateau" is a fair description of
  $+20M\lesssim t_0-t_{\rm peak}\le+50M$ for N≥2, with the shallow
  turnover bump noted above.

### 2.1 The turnover / overfitting paragraph (verbatim, p. 3)

> "At face value, Fig. 1 provides us with a guide for determining the times
> where a linear ringdown model with $N$ QNM overtones is applicable.
> However, relying on the mismatch alone can be deceiving. The $n=7$
> overtone decays away very quickly, yet Fig. 1 shows that retaining this
> overtone still produces small mismatches at times beyond when this mode
> should no longer be numerically resolvable. This is due to overfitting
> to numerical noise after the higher overtones in each model have
> sufficiently decayed. We find that the turnover subsequent to the first
> mismatch minimum in Fig. 1 is a good approximation for when each
> overtone has a negligible amplitude." **[Lit]**

I.e. Giesler themselves warn that the flat late-time tail of Fig. 1 must
**not** be read as "N=7 is still physical at $t_0=+40M$": it is the fit
absorbing numerical noise with modes that have already decayed. Any honest
reproduction plot should carry this annotation (§7).

### 2.2 Fig. 2: the absolute residual floor (p. 4)

Evidence: `giesler_fig2_crop.png`. For the $t_0=t_{\rm peak}$, N=7 fit,
the lower panel shows $|h^{NR}_{22}-h^{N=7}_{22}|$ (purple, model residual)
and the resolution-difference estimate
$|h^{NR}_{22}-h^{\overline{NR}}_{22}|$ (teal; highest minus next-highest
resolution, aligned at $t_{\rm peak}$ in time and phase) **[Lit caption]**.
Visual reads: model residual peaks at $\sim2\times10^{-4}$ around
20–35M, falls to $\sim2\times10^{-5}$ at 55–65M and $\sim3\times10^{-6}$
at 80–88M (with node dips to $\sim2\times10^{-7}$); the resolution
difference is $\sim5\times10^{-5}$ at 10–20M, $\sim10^{-5}$ at $\sim40M$,
and $\sim3$–$7\times10^{-6}$ at 70–90M. So in Giesler's waveform the
*absolute* late-time floor is a few $\times10^{-6}$ — this is the floor
that, divided by the still-comparable signal in $[t_0,90M]$, produces the
$\sim10^{-7}$ mismatch plateau.

For scale, their separate parameter-recovery test (p. 4) quotes, for
N=7 at $t_0=t_{\rm peak}$, $\epsilon\equiv\sqrt{(\delta M_f/M)^2+
(\delta\chi_f)^2}\sim2\times10^{-4}$, versus $\epsilon\sim2\times10^{-5}$
estimated from the two highest resolutions
($\delta M_f\sim1.3\times10^{-5}M$, $\delta\chi_f\sim2.1\times10^{-5}$)
**[Lit]**. These are mass/spin errors, **not** a mismatch floor — do not
conflate them with the Fig. 2 residual levels above.

---

## 3. What the thesis Fig. 4 shows (rendered)

Evidence: `docs/assets-giesler-fig1/thesis_p11.png` (full page) and
`thesis_fig4_crop.png`; Eq. (21)–(22) on `thesis_p8.png`.

* **Fig. 4 does rise at late $t_0$.** After minima of
  $\sim3\times10^{-7}$ (high N, near $t_0-t_{\rm peak}\approx0$–10M) the
  curves stay within $\sim3\times10^{-7}$–$2\times10^{-6}$ until
  $\sim30M$, then **all curves turn up together and converge**, reaching
  $\sim2$–$3\times10^{-5}$ at $+60M$. N=0 bottoms at
  $\sim6\times10^{-6}$ near $+40M$ and then *rises* to join the pack.
  This is a $\sim$100× rise from minimum to $+60M$ — qualitatively our
  behaviour, quantitatively $\sim$30–40× smaller than our v3 scan at
  $+60M$ ($8\times10^{-4}$). The thesis text (printed p. 8) states the
  observation: "the mismatches at the fundamental mode and various modes
  seemed to begin to converge at $t_0-t_{\rm peak}=30M$" **[Lit]**.
* **Thesis interpretation (printed p. 9, verbatim in substance):** after
  trying the offset model Eq. (23), $h^N_{\ell m}=d+\sum_n C_{\ell mn}
  e^{-i\omega_{\ell mn}(t-t_0)}$, "the mismatch model did not change from
  Figure 4. Thus, the convergence actually might most likely be due to
  the waveforms having some leftover noise from the NR simulation."
  **[Lit]** — Caveat: **[Audit-calc §6]** shows a constant $d$ *does*
  change the late-time mismatch by orders of magnitude when fitted by
  linear least squares on both v2 and v3 data. The thesis statement is
  therefore scope-limited (**UNVERIFIED** exactly what was tested —
  plausibly early-$t_0$ fits such as the $t_0=20M$ Figs. 2–3, where the
  $d$-effect is indeed small, or a nonlinear fit that did not reach the
  linear optimum). It should not be quoted as "offset cannot explain the
  rise" in general.
* **Thesis Eq. (22) as printed** is $\langle f,g\rangle=\int_0^T f\bar g\,dt$
  with "$T$ is the time after $t_{\rm peak}$" (rendered `thesis_p8.png`)
  **[Lit]**. Taken literally that is a fixed lower limit ($0$, presumably
  $t_{\rm peak}$ in shifted time), which contradicts the $t_0$ scan of
  Fig. 4; the operational window must be $[t_0,T]$ by analogy with
  Giesler, but the thesis **never states a numeric $T$ in §2.2
  (UNVERIFIED)**. Local thesis-era notebooks used a $t_0\ldots t_0+90M$
  window (docs/00 §1.4/§3.4 **[Local]**); whether Fig. 4 used a fixed end
  or a sliding end is **UNVERIFIED**. **[Audit-calc §6]**: on the public
  v2 file, a sliding $[t_0,t_0+90]$ window gives *larger* late mismatches
  (N=7 at $+60M$: $7.6\times10^{-5}$ sliding vs $1.7\times10^{-5}$ fixed),
  so the thesis Fig. 4 level ($\sim2\times10^{-5}$) sits closer to the
  fixed-end/public-v2 reproduction, but their nonlinear+$d$ fit prevents a
  unique identification.

---

## 4. SXS v3 memory: what changed, and the $(2,2)$ amplitude

Scheel et al., arXiv:2505.13378 (SXS v3 catalog paper), §3.6
"Memory correction" (PDF pp. 28–29) **[Lit]**:

> "Waveforms that are extracted at future null infinity from numerical
> relativity simulations using extrapolation, however, **fail to naturally
> capture memory**… these waveforms can be corrected to include memory by
> computing and adding certain contributions to the strain that seem to be
> missing by using the BMS balance laws… Consequently, we have updated the
> waveforms in our catalog to include memory, using the technique outlined
> in Ref. [95]. … For each of our simulations, we correct each waveform by
> computing $h_{\rm memory}$ via Eq. (11) and adding it to the strain.
> Note that we take the lower limit of integration to be the relaxation
> time of the simulation. We also correct $\Psi_4$ by adding
> $-\tfrac12\ddot h_{\rm memory}$."

And §4.1 **[Lit]**: the 2019 update introduced an overall sign change and
centre-of-mass corrections; "**The update of the catalog associated with
the current paper introduces memory corrections to the waveforms**… We
have applied memory corrections and center-of-mass corrections to **all**
simulations, not only newer ones." The abstract/§1 likewise state the v3
waveforms are "center-of-mass and gravitational-wave-memory corrected",
with a median inter-resolution waveform difference of $4\times10^{-4}$
(§1/§2.4) **[Lit]**.

Local confirmation (docs/01, **[Local]**): the `Lev6:Strain_N2.json`
sidecar for BBH:0305 records `add_memory.integration_start_time=1375.5`
(the relaxation time), a CoM space translation/boost, and
`truncate.tol=1e-10` (§6.1); the loaded v3 $h_{22}$ has a small non-zero
late-time mean, last 100 samples $\approx(4.61\times10^{-5}-
1.256\times10^{-4}j)$ (§3.4); memory removal is available as
`h.remove_memory(sim.metadata.relaxation_time)` (§2.5, §7.2: "To compare
with v2/Giesler-era (no memory): `h.remove_memory(...)`").

**Answers to the task's key question:**

* *Did Giesler/thesis-era (v2) waveforms contain the $(2,2)$ memory offset
  that v3 `Strain_N2` adds?* **No.** Extrapolated v2 strain fails to
  capture memory **[Lit: Scheel §3.6]**; memory was only added in the v3
  update **[Lit: Scheel §4.1]**. (CCE waveforms naturally contain memory,
  but neither Giesler Fig. 1 nor thesis Fig. 4 is identified as CCE in the
  papers — thesis Fig. 1 says "Extrapolated" **[Lit]**.)
* *At what amplitude in $h_{22}$ late-time?* **[Audit-calc, §6.3]** on the
  local v3 `h0305.npz`: $h_{22}$ settles to a constant
  $d\approx(4.5\text{–}4.8)\times10^{-5}-(1.24\text{–}1.29)\times10^{-4}j$,
  $|d|\approx1.34\times10^{-4}$, stable for all fit starts
  $t_0\in[20,60]M$; in the 120–200M bin, ${\rm rms}\,|h_{22}|\approx
  |\langle h_{22}\rangle|\approx1.33\times10^{-4}$ (i.e. the signal *is*
  the constant). For contrast the same file's $h_{20}$ settles to
  $\approx0.0802$ (real) — memory is $\sim$600× larger in $(2,0)$ than in
  $(2,2)$, consistent with docs/01 §7.2 ("memory is largest in $(\ell,0)$
  modes… For $(2,2)$-only fits the effect is small (late $h_{22}$ tail
  $\sim10^{-4}$)"). "Small" in absolute terms — but at $t_0=60M$ the QNM
  signal itself is only $\sim$6×10⁻³ at window start and decaying, so a
  $1.3\times10^{-4}$ constant is a few-percent-level contaminant, i.e.
  $\mathcal{M}\sim10^{-3}$ after squaring (see §5, H1/H3).

---

## 5. Ranked hypotheses for *our* late-time rise

| Rank | Hypothesis | Verdict |
|---|---|---|
| H1 | v3 memory ⇒ constant offset in $h_{22}$ | **DOMINANT** for the rise beyond thesis level ($2\times10^{-5}\to8\times10^{-4}$) |
| H2 | NR residual floor (noise/extraction/BMS offset) in extrapolated waveform | **SECONDARY** — explains thesis/v2 rise to $\sim2\times10^{-5}$ and Giesler's shallow turnover |
| H3 | Shrinking fit window $[t_0,90M]$ | **AMPLIFIER / cofactor** — explains the steep, all-N-convergent shape, not the floor itself |
| H4 | Power-law tail | **MINOR/UNRESOLVED** sub-component of H2; ruled out as dominant for v3 |
| H5 | Spherical–spheroidal mixing | **RULED OUT** as dominant late cause |
| H0 | Definition/window/fit differences vs Giesler | **RULED OUT** (§1) |

### H1 — Memory-induced constant offset in v3 $h_{22}$ (DOMINANT)

*For:* (i) Scheel §3.6/§4.1: memory absent in extrapolated v2, added in v3
**[Lit]**. (ii) Local v3 $h_{22}$ is a pure constant
$|d|\approx1.34\times10^{-4}$ at late times **[Audit-calc]**.
(iii) Adding a single constant $d$ (thesis Eq. 23) to the fit on the
*same* v3 data collapses the $t_0=60M$ N=7 mismatch from
$7.96\times10^{-4}$ to $7.8\times10^{-8}$, and flattens the whole scan to
$\sim1$–$3\times10^{-7}$ **[Audit-calc, Table 2]**. (iv) The identical
procedure on the public v2 file (no memory) rises only to
$1.7\times10^{-5}$ at $+60M$ — 47× lower in mismatch
**[Audit-calc, Table 2]**. (v) Mode dependence matches memory physics:
$h_{20}$ offset 0.0802 vs $h_{22}$ offset $1.34\times10^{-4}$
**[Audit-calc]**.

*Limits/caveats:* constant-$d$ is a proxy for memory, which is
time-dependent before saturation; the fitted $d$ is nevertheless stable
for $t_0\ge20M$ **[Audit-calc]**, indicating saturation well before the
rise region. The definitive test — rerunning after `remove_memory()` —
has **not** yet been run in the main pipeline (**UNVERIFIED** in that
exact form); §7 recommends it. v2↔v3 overall sign/phase equality is
**UNVERIFIED** (docs/01 §7.2), so only offset *magnitudes* are compared.

### H2 — NR numerical / extraction residual floor (SECONDARY)

*For:* Giesler Fig. 2 resolution-difference floor $\sim5\times10^{-5}$
(10–20M) falling to a few $\times10^{-6}$ (70–90M) **[Lit]**; Giesler's
own turnover paragraph attributes the post-minimum behaviour to
"overfitting to numerical noise" **[Lit]**; thesis attributes its
convergence to "leftover noise from the NR simulation" **[Lit]**;
Baibhav et al. 2017 find comparable-mass SXS frequency errors saturate at
$\sim10^{-3}$ and report spurious modes in SXS $(2,2)$ (fundamental
$(4,4)$ in $\Psi_4$ for $q=1$; $(3,3)$ contamination for unequal masses),
speculating gauge/extraction origin **[Lit]**; Gao et al. 2025 note
fitting damped exponentials is ill-conditioned "in the presence of even
small amounts of noise" **[Lit, §6.2]**.
**[Audit-calc]:** on public v2 data the $t_0=0$ N=7 residual is
$\sim2\times10^{-5}$ (mean $|{\rm residual}|$, 60–90M bins) and a fitted
constant $|d_{v2}|\approx2.0\times10^{-5}$ removes most of the late rise
($1.7\times10^{-5}\to8.2\times10^{-8}$ at $t_0=60M$). So in v2 the floor
is already largely *coherent/offset-like* over $[t_0,90M]$ windows, not
white noise — white noise at $2\times10^{-5}$ rms against a
$\sim2\times10^{-3}$ signal rms in $[60,90]M$ would by itself give
$\mathcal{M}\sim5\times10^{-5}$, the right order for the v2/thesis rise.

*Against as explanation of the v3 level:* incoherent noise at
Giesler/Gao-quoted floors ($10^{-6}$–$10^{-7}$ on their processed
waveforms, §6) is 10–100× smaller in amplitude than the v3 offset
($1.3\times10^{-4}$), i.e. 100–10⁴× smaller in mismatch. Noise explains
the thesis-level rise and Giesler's shallow turnover; it does not explain
$8\times10^{-4}$.

### H3 — Shrinking window $[t_0,90M]$ (AMPLIFIER)

Mismatch is normalised by $\|h^{NR}\|_{[t_0,T]}$. With $T$ fixed at
$t_{\rm peak}+90M$, as $t_0$ grows the window shortens (30M left at
$t_0=60M$) *and* the signal decays $\sim e^{-(t-t_0)/\tau_{220}}$ with
$\tau_{220}=1/0.08517\approx11.7M$ (total-mass units, from our stored
$\omega_{220}$ **[Local/Audit-calc]**). Any fixed absolute floor $f$
(offset, noise, tail) therefore contributes
$\mathcal{M}\sim(f/\text{signal rms})^2$ growing roughly exponentially —
exactly the observed pattern: **all N converge** once $f$ dominates, by
$+35M$ in v3 (spread across N=0…7 < factor 2) **[Local scan]**.
**[Audit-calc]** confirmations: extending the end to $T=120M$ *worsens*
the $t_0=60M$ v3 mismatch ($2.1\times10^{-3}$ vs $8.0\times10^{-4}$ at
$T=90M$) because the added segment is pure constant; a sliding window
$[t_0,t_0+90M]$ worsens it further ($3.4\times10^{-3}$). Conversely, with
$+d$ included, the *same* shrinking window gives a flat plateau, and
Giesler with the same $T=90M$ window plateaus because their floor is
$\approx0$ in their frame. Hence H3 sets the *shape/steepness*; H1/H2 set
the *floor height*. (Shortening $T$ to 70M at $t_0=60M$ drops the
no-$d$ mismatch to $3\times10^{-8}$ **[Audit-calc]** — a short-window
overfitting artefact of fitting 8 modes over $\sim$1 QNM period, not a
fix.)

### H4 — Power-law tail (MINOR / unresolved sub-component)

*For:* late-time decay is polynomial, so "a description using
exponentially damped sinusoids must eventually break down"
(Baibhav et al. 2017, Conclusions **[Lit]**); Gao et al. frame the QNM
regime as lying "before the onset of power-law tails" **[Lit]**.
A tail is slowly varying and partially constant-like over a 30M window,
so it could contribute to the v2 fitted $d\approx2\times10^{-5}$.

*Against dominant:* **[Audit-calc]** on v3 at $t_0=60M$, adding a tail
basis $(t+20)^{-4}$ or $(t+20)^{-7}$ alone improves the mismatch only to
$2.7\times10^{-5}$ / $7.5\times10^{-5}$, whereas a constant alone reaches
$7.8\times10^{-8}$, and constant+tail barely improves on constant alone
(basis-shift caveat noted in §6.3). No inspected paper quotes a
$h_{22}$ tail amplitude at 60–90M for BBH:0305 (**UNVERIFIED**). Verdict:
tail may be part of the v2-level floor (H2); it cannot produce the v3
rise, whose residual is constant-like to high precision over $[60,90]M$.

### H5 — Spherical–spheroidal mixing (RULED OUT as dominant)

Giesler (p. 3): for BBH:0305 "the amplitudes of the spheroidal and
spherical $\ell=m=2$ modes differ by a maximum of only **0.4%**, which
occurs roughly $15M$ after the peak of $h$. This difference is
significantly smaller at the peak" **[Lit]**. Baibhav et al. 2017 note
mixing only couples same-$m$, different-$\ell$, and judge the spurious
SXS modes "unlikely to come from spherical-spheroidal mode mixing"
**[Lit]**. Gao et al. 2025 do show mixing matters for *coefficient
robustness* (e.g. $(3,2,0)$ amplitude 0.038 vs $(2,2,0)$ 0.971 in their
Table II, and wrong-BMS-frame mixing of $(3,3,0)$ into $(2,2)$
**[Lit]**), but the contaminating modes decay faster than $(2,2,0)$, so
their relative contribution *falls* at late $t_0$; and identical mixing
is present in Giesler's plateau, the thesis rise, and both v2/v3 files,
so it cannot explain the version-dependent difference. Verdict:
negligible at $t_0\gtrsim40M$ for this scan; relevant to early-time
coefficient extraction (Gao), not to the late rise.

---

## 6. Supporting literature detail + audit numbers

### 6.1 Baibhav et al. 1710.02156 (2017) **[Lit]**

*Spectral systematics paper.* Abstract poses exactly the tail question
("What error do we incur by only including quasinormal modes, and not
tails?"). Introduction: "it is well known that (even at the level of
linearized perturbation theory) the late-time decay of BH fluctuations
is not exponential but polynomial… When does the exponential (QNM)
falloff give way to the polynomial tail?" Fits use SXS waveforms
"extrapolated to infinite extraction radius using a second-order
polynomial" (their §II — i.e. the same pre-memory extrapolated family).
Findings relevant here: (i) including $N\ge1$–3 overtones is required
for $\lesssim1\%$ fundamental-mode accuracy; (ii) relative errors for
comparable-mass SXS "currently saturate at $\sim10^{-3}$", with spurious
$(4,4)$/$(3,3)$ content in SXS $(2,2)$ components (§III); (iii) poorly
excited modes "tend to be dominated by numerical noise" (only
$E^{\rm EMOP}\ge10^{-4}M$ modes retained, Table I caption); (iv)
Conclusions: "the late-time behavior of any BH perturbation should be a
power-law decay. Thus, a description using exponentially damped
sinusoids must eventually break down." Their start-time scans span only
$t_0-t_{\rm peak}\approx0$–20M (Figs. 1–2) — **no statement about a
mismatch floor at $t_0$ up to +60M**; do not over-cite them for the
plateau level.

### 6.2 Baibhav & Berti arXiv:1809.03500 (2018) **[Lit]**

*Multi-mode spectroscopy detectability paper* (SNR/horizon calculations
for ET/LISA). It contains **no mismatch-vs-$t_0$ scan and no
late-time floor measurement**. Its only directly relevant remark is
generic: LISA "could detect multiple ringdown modes… Even modes whose
amplitude is comparable to numerical noise in current simulations — such
as the (8,8) mode — could be observable" (Conclusions). Treat as weak,
contextual evidence that NR noise floors matter for weakly excited
modes; **not** evidence about the BBH:0305 $(2,2)$ floor.

### 6.3 Gao et al. arXiv:2502.15921 (2025) **[Lit]**

*Robustness-of-extraction paper*, using **SXS:BBH ExtCCE:0305** — a
Cauchy-characteristic-extraction waveform mapped to the super-rest BMS
frame — explicitly *not* the extrapolated v2/v3 `Strain_N2` family
(§II F). Relevant points:

* Fit window: end time fixed at $t_e=100M$ "late enough that the fitting
  results are not sensitive to $t_e$" (§III A); robustness assessed by
  constancy of $C_{\ell mn}$ over sliding windows of
  $\Delta t=10M$ ($n<2$) / $5M$ ($n\ge2$), criterion
  $\Delta_{\min}<0.01$ (their Criterion 1, §III A/Table I).
* Greedy algorithm: fix low overtones (longest-lived, most robust)
  first, then progress upward (§II D/§I). Motivation quoted: "While the
  extra QNMs tend to be **overfitted**, unconsidered effects might be fit
  away by the QNMs included during the fitting" (§I); and "the difficulty
  in finding stable higher overtones is due to the ill-conditioned
  nature of fitting damped exponentials in the presence of even small
  amounts of noise" (attributed there to ref. [14]).
* Result: for ExtCCE:0305, $(2,2,1)$ and $(2,2,2)$ are the last
  robust/marginally-robust $(2,2)$ overtones; $n>2$ cannot be extracted
  robustly (§III). This supports Giesler's turnover warning: post-minimum
  high-N mismatches are overfitting artefacts.
* Residuals: "After subtracting the $h^{+}_{(\ell\sim4)20}$ contributions
  from the signal, the numerical noise settles around $10^{-7}$ at late
  times for $h^{NR}_{(3\sim4)2}$" (§III B) — an ExtCCE super-rest-frame
  floor, **not** directly a $(2,2)$ extrapolated-strain floor
  (**UNVERIFIED** for $(2,2)$ from that sentence). It does show that
  *processing choice (CCE + super-rest frame) can lower the late floor
  by orders of magnitude* relative to public extrapolated files — the
  same lesson as H1/H2, in the opposite direction.
* Their mismatch definition $M=1-\rho$ with
  $\rho^2=|\langle\psi_{\rm fit}|\psi_{NR}\rangle|^2/
  (\langle\psi_{NR}|\psi_{NR}\rangle\langle\psi_{\rm fit}|\psi_{\rm fit}\rangle)$
  over $[t_i,t_e]$ (Eqs. 12–13, 20) is the modulus-squared analogue of
  Giesler Eq. (2); at the LSQ optimum it coincides with ours
  (**[Audit-calc/derivation]**, §1.2).

### 6.4 Audit calculations (this audit; local files, read-only)

Reproduction inputs: `data/sxs/h0305.npz` (v3, keys
`t,h22,h21,h33,h44,h20,h32`) **[Local]**; QNM frequencies from
`reproduction/01_thesis_python_mathematica/results/fit_summary.json`
**[Local]**; public v2 file
`D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5`,
group `Extrapolated_N2.dir/Y_l2_m2.dat` (docs/01 §6.3/§8.3 **[Local]**),
peak-aligned per file. Same linear-LSQ + fixed-$T$ procedure as
`fit_bbh0305.py`. Headline **Table 2** numbers (mismatch, fixed $T=90M$):

| $t_0$ [$M$] | v3 N=7 | v3 N=7+$d$ | v3 N=0 | v3 N=0+$d$ | v2 N=7 | v2 N=7+$d$ | v2 N=0 |
|---|---|---|---|---|---|---|---|
| 0 | 6.73e-7 | 3.38e-7 | 1.84e-1 | 1.81e-1 | 3.03e-7 | 2.95e-7 | 1.81e-1 |
| 20 | 3.07e-6 | 2.37e-7 | 7.17e-4 | 6.94e-4 | 2.83e-7 | 2.30e-7 | 6.82e-4 |
| 40 | 5.71e-5 | 1.19e-7 | 7.52e-5 | 5.39e-6 | 1.40e-6 | 1.24e-7 | 6.28e-6 |
| 60 | 7.96e-4 | 7.8e-8 | 1.32e-3 | 2.25e-6 | 1.72e-5 | 8.2e-8 | 3.23e-5 |

Fitted constants: v3 $d\approx(4.5\text{–}4.8)\times10^{-5}-
(1.24\text{–}1.29)\times10^{-4}j$ for $t_0=10$–60M (N=7);
v2 $d\approx-8\times10^{-6}-1.8\times10^{-5}j$, $|d|\approx2\times10^{-5}$.
(At $t_0=0$, N=0, the $d$ fit is degenerate and meaningless:
$d\approx-1.0\times10^{-2}-3.9\times10^{-3}j$ on v3 — do not interpret
early-$t_0$ low-N $+d$ fits.) Extraction-order control on v2
(N2/N3/N4/OutermostExtraction): N=7 at $t_0=60M$ =
$1.72,1.83,1.99,1.57\times10^{-5}$ respectively — extraction order does
**not** explain the Giesler-vs-public-v2 difference. Our shipped v3 scan
sampled values **[Local `mismatch_scan.csv`]**: N=7 =
$7.11\times10^{-7}$ ($t_0\approx1M$), $1.07\times10^{-6}$ (9.7M),
$2.55\times10^{-6}$ (18.4M), $8.35\times10^{-6}$ (27M),
$2.99\times10^{-5}$ (35.7M), $1.04\times10^{-4}$ (44.4M),
$3.33\times10^{-4}$ (53.1M), $7.96\times10^{-4}$ (60M), with all N
converged by $\sim$35M.

*Why is Giesler's curve cleaner than the public v2 file?* Public-v2
audit: minimum $2.8\times10^{-7}$ at 10–20M rising to
$1.7\times10^{-5}$ at 60M (thesis-like), vs Giesler Fig. 1
$\sim1.4\times10^{-7}$ flat at 50M, and Giesler Fig. 2 late residual
$\sim3\times10^{-6}$ vs public-v2 $t_0=0$-fit residual
$\sim2\times10^{-5}$ (60–90M bins) **[Audit-calc]**. The paper specifies
only "highest resolution" **[Lit]**; filename, extraction, BMS frame,
filtering/truncation of the waveform itself are **UNVERIFIED**. Candidate
mechanisms (internal waveform version/BMS cleaning) are speculation —
do not assert. What is established: it is *not* extraction order
(audit above), *not* Lev (both highest), and *not* the mismatch
definition (§1).

---

## 7. Recommended fix and honest plotting convention

**Primary fix (to match Giesler):**

1. **Remove memory before fitting.** Load via `sxs`, apply
   `h.remove_memory(sim.metadata.relaxation_time)` (docs/01 §2.5/§7.2
   **[Local]**), *then* extract $h_{22}$, re-align on peak $|h_{22}|$,
   and rerun the identical scan (fixed $T=t_{\rm peak}+90M$, linear LSQ
   per $(N,t_0)$). Expected outcome (from the constant-$d$ proxy,
   **[Audit-calc]**): a plateau at $\sim10^{-7}$–$10^{-6}$ out to
   $\sim$40–50M with at most a thesis-level rise thereafter — exact
   curve **UNVERIFIED** until run, because `remove_memory` subtracts the
   full time-dependent memory, not a constant.
   *Alternative equivalent:* use the local public v2
   `Extrapolated_N2` Lev6 file (docs/01 §8.3) — audit shows this
   reproduces the *thesis* Fig. 4 shape/level
   ($2.8\times10^{-7}$ min → $1.7\times10^{-5}$ at 60M) rather than
   Giesler's flatter curve. Prefer `remove_memory` on v3 for the
   headline figure (single, documented, current-catalog provenance) and
   show v2 as the thesis-era cross-check.
2. **Keep the fixed endpoint** $T=t_{\rm peak}+90M$ (Giesler Eq. 3).
   Do not use a sliding $[t_0,t_0+90M]$ window for the Giesler
   comparison: audit shows it worsens the late rise (more pure-offset
   segment) **[Audit-calc]**.
3. **Plot range:** show $t_0-t_{\rm peak}\in[-25,+50]M$ for direct
   overlay with the printed Giesler Fig. 1, and if extending to $+60M$
   (text range), mark $+50$–$60M$ as "beyond Giesler Fig. 1 plotted
   range". State window length $90-t_0$ in the caption (30M at $t_0=60M$).

**If v3-with-memory is retained** (e.g. to document the version effect):
4. Add thesis Eq. (23) constant $d$, fitted jointly at every $t_0$, and
   label the panel explicitly "+$d$ (late-time memory offset)". Do not
   present $+d$ curves as pure-QNM Giesler reproductions. Note the
   early-$t_0$/low-N degeneracy of $d$ (audit §6.4) — restrict
   interpretation to N=7 / late $t_0$, or show $+d$ only as an overlay
   diagnostic. Best presentation: three labelled curves/panels —
   (a) v3 as-is, no $d$ (current scan, rises to $\sim10^{-3}$);
   (b) v3 memory-removed (primary Giesler analogue);
   (c) public v2 extrapolated (thesis analogue, $\sim2\times10^{-5}$ at
   60M). This separates waveform-version physics from fit procedure.

**Annotating the turnover regime (honest convention, following Giesler p. 3):**

5. Mark each curve's **first minimum** (tick or dotted vertical per N;
   Giesler Table I $t_{\rm fit}$ values 0, 1.5, 3.0, 5.0, 8.1, 11.9, 18.5,
   47M for N=7…0 **[Lit]** are the reference). Shade/annotate the region
   beyond the minima, e.g. caption text: *"Past the first minimum
   (Giesler et al. p. 3: 'the turnover subsequent to the first mismatch
   minimum … is a good approximation for when each overtone has a
   negligible amplitude'), retained overtones overfit the waveform
   residual floor; late-time mismatch levels and all-N convergence there
   diagnose the floor (noise/tail/offset), not overtone content."*
   Do not truncate curves at the minimum (Giesler does not), and do not
   claim high-N coefficients are measured at late $t_0$ (cf. Gao:
   $n>2$ not robust even on ExtCCE **[Lit]**).
6. **Show the absolute floor alongside the normalised mismatch**
   (Giesler Fig. 2 style): for the $t_0=t_{\rm peak}$ N=7 fit, plot
   $|h^{NR}-h^{\rm model}|$ vs $t-t_{\rm peak}$ and, for v3,
   $|h^{Lev6}-h^{Lev5}|$ (Lev5 via `sxs.load("SXS:BBH:0305v3.0/Lev5")`,
   docs/01 §2.4 **[Local]**; not computed in this audit — local cache
   holds Lev6 only per docs/01 §6.1). This makes the
   floor/signal² argument visible instead of asserted.
7. In the main pipeline, extend the existing $+d$ test (currently only
   $t_0=0$, `fit_bbh0305.py` line 153) to the full $t_0$ scan, and report
   fitted $|d(t_0)|$ — its stability ($\approx1.3\times10^{-4}$ on v3)
   is itself a clean diagnostic plot.

---

## 8. Sources and evidence inventory

**Papers (local PDFs in `references/papers/`):**

* Giesler, Isi, Scheel & Teukolsky, "Black hole ringdown: the importance
  of overtones", PRX 9, 041060 (2019) — local file
  `Black hole ringdown, the importance of overtones, Matthew Giesler et al., 2019, v2.pdf` (12 pp.).
* Sharma, "Extracting Source Factors from the Ringdown of Binary Black
  Hole Mergers", UT Austin senior thesis (Dec 2022) —
  `Senior_Honors_Thesis_Aditya_Sharma.pdf` (24 pp.).
* Baibhav, Berti, Cardoso & Khanna, arXiv:1710.02156 —
  `1710.02156.pdf` (7 pp.).
* Baibhav & Berti, arXiv:1809.03500 — `1809.03500.pdf` (11 pp.).
* Gao et al., arXiv:2502.15921 —
  `2502.15921_Robustness_of_extracting_quasinormal_mode_information_from_black_hole_merger_simulations.pdf` (26 pp.).
* Scheel et al. (SXS v3 catalog), arXiv:2505.13378 —
  `2505.13378.pdf` (62 pp.); §3.6 memory, §4.1 versioning.

**Project files:** `docs/01-sxs-catalog-new-site.md` (§§2.5, 3.4, 6.1–6.3,
7.2, 8.3); `docs/00-thesis-and-local-code-audit.md` (§§1.2–1.4, 3.4);
`reproduction/01_thesis_python_mathematica/python/fit_bbh0305.py`;
`.../results/fit_summary.json`; `.../results/tables/mismatch_scan.csv`;
`data/sxs/h0305.npz`; public v2 Lev6 file on D: (path in docs/01 §8.3).

**Rendered evidence (`docs/assets-giesler-fig1/`, this audit):**

* `giesler_p3.png` — Giesler p. 3 full page (Fig. 1 + Eqs. 2–3 + turnover paragraph).
* `giesler_fig1_crop.png` — Fig. 1 crop at 400 dpi.
* `giesler_fig2_crop.png` — Fig. 2 crop (residual vs resolution difference).
* `thesis_p8.png` — thesis printed p. 7 (Fig. 1 "Sliced Extrapolated Waveform", Eqs. 21–22).
* `thesis_p11.png` / `thesis_fig4_crop.png` — thesis printed p. 10 (Fig. 4).

**UNVERIFIED items (explicit):** exact Giesler waveform filename,
extraction order, BMS-frame/post-processing, and the mechanism of its
extra late-time cleanliness vs the public v2 file; thesis operational
numeric $T$, optimiser convergence, and whether Fig. 4 used Eq. (20) or
Eq. (23); exact `remove_memory()` scan curves (constant-$d$ proxy only);
literature-quoted $h_{22}$ tail amplitude at 60–90M for BBH:0305;
Lev5-vs-Lev6 v3 late difference (not computed here); Gao $(2,2)$-specific
late noise floor (quoted $10^{-7}$ is for $(3,2)$/$(4,2)$ signal modes);
v2↔v3 overall sign/phase equality; factor-$\sim$1.5 read accuracy of all
visual Fig. 1/Fig. 2 level estimates.
