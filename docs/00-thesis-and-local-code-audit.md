# 00 — Thesis and Local-Code Audit

**Project:** Black-hole ringdown reproduction (`ringdown-source-factors`)
**Document:** `C:\Users\adiso\Documents\Projects\Opencode\ringdown-source-factors\docs\00-thesis-and-local-code-audit.md`
**Audit date context:** December 2026 (file timestamps in inventories are as found on disk)
**Mode:** Read-only audit. No thesis/pipeline script was executed. CSV/JSON row counts, HDF5
key/shape listings, and notebook-cell parsing were done with read-only inspection commands
(WSL `~/personal/bbh-ringdown/.venv/bin/python`, Python 3.12.3 / h5py 3.15.1; Windows `python`
has no `h5py`). No file other than this report was created or edited by this audit.

> **How to read numbers:** Every number below is tagged by provenance: **[Thesis]** = in the
> Sharma thesis PDF; **[Note 10]** = in `notes/10-Thesis Review Findings.md`; **[Local file]** =
> read directly from the named local file in this audit; **[Audit-calc]** = arithmetic computed
> in this audit from a named local file (not printed in the thesis); **UNVERIFIED** = could not
> be verified from the inspected sources.

---

## Executive summary

1. **The thesis fit machinery is validated.** Note 10 re-ran the Eq. 23 fit on fresh SXS v3.0.0
   data: best mismatch `6.625×10⁻⁷` at `t0 = −0.7 M, N = 7`; `|C22n|` at `t0 = 0, N = 7` matches
   the thesis-era pickle to 3–4 significant figures; the `qnm` Leaver ladder matches exactly
   **[Note 10 §2]**. This audit verified the same numbers independently in
   `reproduce/results/repro_0305.json` and `…/source_factors/SXS_BBH_0305_source_factors_t0_N7.csv`
   **[Local file]**.

2. **Three headline claims do not hold as stated** **[Note 10]**:
   - "Flat source factors" is a `t0 = 0` slice only (the `T` ladder changes shape qualitatively
     with start time);
   - the hardcoded excitation table in the WSL recreation is Oshita's **j = 0.7** column while
     BBH:0305 has `χf = 0.6921` (0.7–4.2% too high);
   - "`n = 8` is zero / algebraically special / Leaver fails" is **false** (Oshita tabulates
     `|E228| = 1.92` at j = 0.8; `qnm` finds the mode at χ = 0.69–0.8).

3. **Provenance of `T`**: the thesis-era `T` ratios agree with *published* Oshita/Giesler tables
   to ≤2% — i.e. they restate published numbers rather than independently measuring BBH:0305,
   because the Python recreation's `E` is a hardcoded published table and its full MST backend
   is a `NotImplementedError` scaffold **[Note 10 §3; Local file: `utils/mst_solver.py`]**.

4. **Correction to Note 10 §6 found by this audit:** Note 10 says the ~590-simulation sweep
   behind thesis Figs. 6–7 left "no sweep output" in the repos it examined. That is true for
   the WSL recreations (`~/personal/sourcefactors/src/python/01_extract_coefficients.py` caps
   at `MAX_SIMS = 10`), **but the thesis-era archive at
   `D:\Personal\Projects\SourceFactors\` (and duplicates in the 2022 Summer Fellowship folder)
   does contain the sweep outputs**: `Excitation_Coefficient_{0,5,10,15,20,25}M.csv`, 589 rows
   each, spin range 0.6500047–0.7497340, including BBH:0305 **[Local file]**. Figs. 6–7 are
   therefore partially regenerable from local CSVs — just not from the WSL code.

5. **Mathematica:** the four named items split into (i) Sharma's `*Nu` packages/notebooks in
   `D:\Personal\Projects\SourceFactors\MathematicaNB\` (also copied to WSL and to
   `C:\Users\adiso\Documents\Personal\Learning\SourceFactors-master\`), and (ii) upstream
   Zimmerman reference files in Downloads (`KerrLeaver.m`, `KerrMST_testing.nb`,
   `QNMLeaverKerr.nb`). **`OshitaTimeShifts.nb` was not located** in any searched root
   (Downloads, `D:\Personal`, `C:\Users\adiso\Documents\…`, WSL `~/personal` +
   `~/astroproject`, 2022 Summer Fellowship, SourceFactors-master) — **UNVERIFIED / not found**.

---

## 1. The thesis

**File:** `D:\obsidian-vaults\ai\Lighthouse\Shared\Sources\Papers\Senior_Honors_Thesis_Aditya_Sharma.pdf`
(1,034,485 bytes; identical-size copy at
`\\wsl.localhost\Ubuntu\home\adi\astroproject\ringdown-review\references\papers\Senior_Honors_Thesis_Aditya_Sharma.pdf`).
**Title:** *Extracting Source Factors from the Ringdown of Binary Black Hole Mergers*,
Aditya Sharma, B.S. Physics & Astronomy, College of Natural Sciences, UT Austin, **December 2022**
[Thesis, title/abstract pages].

### 1.1 Research question

> "The goal is to improve our understanding of how exactly the modes of black hole ringdown are
> excited during merger… I fitted the amplitudes (also called the excitation coefficient) of
> ringdown waveforms from numerical simulations across many modes, following the methods laid
> out by Giesler [2]. The ringdown modes' excitation coefficients are made up of the source
> factor and excitation factor… My work builds upon the previous work of Zhang and Berti [3]
> and Oshita [4], who computed the factors for specific spins and various modes."
> — Thesis §1, printed p. 1 [Thesis]

Operational form of the question (§3, printed pp. 11–12): *"determine whether the excitation
coefficient's dominant overtones as seen in Figure 7 and 6 are due to the initial parameters of
the black hole (a.k.a. the source term) or due to the inherent modes and frequencies from the
excitation factors."* I.e. decompose each fitted amplitude `C = E·T` and ask what fraction of
the overtone hierarchy is universal Kerr physics (`E`, perturbation theory) vs merger-specific
source data (`T`).

### 1.2 Equations to reproduce

Background (§1, Eqs. 1–19, summarised): linearised Einstein eqs. (1–6); Kerr metric in
Boyer–Lindquist form (7–10); Newman–Penrose `Ψ4` (11); Teukolsky separation (12–13);
radial/angular Teukolsky eqs. (14–16) with potential `V(r)` (15); three-term recursion (17) and
Leaver continued fractions (18–19). QNM frequencies `ωlmn` were obtained from **Leo Stein's
`qnm` package [7]** (Leaver + Cook–Zalutskiy spectral angular solver [8]) [Thesis §1.2, p. 5].

#### Ringdown model — Eq. 20 (§2.1)

```
h^N_lm(t) = Σ_{n=0}^{N} C_lmn · exp[ −i ω_lmn (t − t0) ]          (20)
ω_lmn = ω_lmn(Mf, χf),   C_lmn = |A_lmn| · exp(i φ_lmn)
```

`t0` = model start time. Complex strain `h = h+ − i h×`.

#### Mismatch — Eqs. 21–22 (§2.2)

```
M = 1 − ⟨h^NR_22, h^M_22⟩ / sqrt( ⟨h^NR_22, h^NR_22⟩ ⟨h^M_22, h^M_22⟩ )   (21)
⟨f(t), g(t)⟩ = ∫_0^T f(t) · ḡ(t) dt                                      (22)
```

`T` = "time after `tpeak`" (thesis wording). The WSL recreation implements Eq. 21 as
`1 − Re⟨h_NR,h_model⟩/(‖h_NR‖‖h_model‖)` with trapezoid inner products
(`utils/fitting_diagnostics.py:31-51`) **[Local file]** — note the explicit `Re` there vs the
thesis printing (thesis Eq. 21 as extracted has no visible `Re`; the inner product of Eq. 22
with `f·ḡ` is in general complex — convention to pin down in fresh reproduction).

#### Offset model — Eq. 23 (§2.2)

```
h^N_lm(t) = d + Σ_{n=0}^{N} C_lmn · exp[ −i ω_lmn (t − t0) ]          (23)
```

Thesis text: adding `d` (after finding all mismatch curves converge near
`t0 − tpeak = 30 M`) left the Fig. 4 mismatches unchanged, so the convergence was attributed
to leftover NR noise; fits then proceeded with Eq. 23, `n = 0…7`. **Discrepancy to verify:**
the WSL recreation's `02_ringdown_fitting.py` model has **no constant `d`** (pure Eq. 20 form,
`ringdown_model`, lines 36–67), and neither does `reproduce/code/repro_fits.py`;
the thesis-era `D:\Personal\Projects\SourceFactors\README.md` *does* print the `d + …` form
**[Local file]**.

#### Factorisation — Eqs. 24–25 (§3)

```
C_lmn = E_lmn · T_lmn                                                (24)
T_lmn = C_lmn / E_lmn                                                (25)
```

`E` (QNEF) = source-independent, from QNM frequencies/wavefunctions; `T` = initial-data
dependent, "difficult to estimate" [Thesis §3, p. 11].

#### MST formalism — Eqs. 26–35 (§3.1)

Definitions: `ε = 2ω`, `κ = √(1−a²)`, `a = χ`, `τ = (ε − ma)/κ`.

```
R^in_lmω = e^{iεκx} (−x)^{−s − i(ε+τ)/2} (1−x)^{i(ε−τ)/2} · p_in(x)                    (26)
p_in(ε→0) = F(−l − iτ, l+1 − iτ; 1−s−iτ; x)                                            (27)
p^ν_in  = Σ_{n=−∞}^{∞} a^ν_n · p_{n+ν}(x)                                              (28)
p_{n+ν}(x) = F(n+ν+1−iτ, −n−ν−iτ; 1−s−iε−iτ; x)                                        (29)
α^ν_n a^ν_{n+1} + β^ν_n a^ν_n + γ^ν_n a^ν_{n−1} = 0                                     (30)
```

Eq. 31 gives `α, β, γ`. The PDF text layer garbles Eq. 31; the operational forms in
`KerrMSTNu.m` (`FindNuInterval`/`FindNuSeed`/`fnBuildUp`, identical in Downloads-era and
`*Nu` copies) are **[Local file]**:

```
α^ν_n = iεκ (n+ν+1+s+iε)(n+ν+1+s−iε)(n+ν+1+iτ) / [ (n+ν+1)(2n+2ν+3) ]
β^ν_n = −λ − s(s+1) + (n+ν)(n+ν+1) + ε² + ε(ε−ma) + ε(ε−ma)(s²+ε²)/[(n+ν)(n+ν+1)]
γ^ν_n = −iεκ (n+ν−s+iε)(n+ν−s−iε)(n+ν−iτ) / [ (n+ν)(2n+2ν−1) ]
λ = A_lm + (aω)² − 2amω
```

Convergence condition (continued fraction, Eq. 32): `β^ν_0` equals the sum of the downward
(`n<0`) and upward (`n>0`) continued fractions in `α, β, γ`; roots give `ν` (with `ν±1`, `−ν`
degeneracy noted). Then **[Thesis §3.1]**:

```
R^in = R^ν_0 + R^{−ν−1}_0                                                      (33)
R^ν_0 = e^{iεκx} (−x)^{−s−i(ε+τ)/2} (1−x)^{i(ε+τ)/2+ν} × Σ_n f^ν_n · [Γ-factors]
          × (1−x)^n F(−n−ν−iτ, −n−ν−s−iε; −2n−2ν; 1/(1−x))                    (34)
R^ν_0 = K_ν · R^ν_C   (K_ν = matching function to Coulomb-series solution)     (35)
```

Thesis: "`K_ν` and `K_{−ν−1}` … is given by Eq. (146) from Sasaki and Tagoshi [5]" — **Eq. 146
is not reproduced in the thesis**; the operational `Knu` is in `KerrMSTNu.m` **[Local file]**.
Thesis Fig. 8 claim: `f^ν_n` "drops down to 10⁻¹⁵" by 15 iterations (§3.1).

#### Scattering amplitudes and excitation factor — Eqs. 36–43 (§3.2)

```
B_trans = (εκ/ω)^{2s} e^{iε+lnκ} Σ_n a^ν_n                                       (36)  †
B_inc   = ω^{−1} [ K_ν − i e^{−iπν} sinπ(ν−s+iε)/sinπ(ν+s−iε) · K_{−ν−1} ]
          · A^ν_+ e^{−iε lnε}                                                    (37)
B_ref   = ω^{−1−2s} [ K_ν + i e^{iπν} K_{−ν−1} ] · A^ν_− e^{iε lnε}               (38)
A^ν_+   = e^{−(π/2)ε} e^{(π/2)i(ν+1−s)} 2^{−1+s−iε} Γ(ν+1−s+iε)/Γ(ν+1+s−iε)
          · Σ_n a^ν_n                                                           (39)
A^ν_−   = e^{−(π/2)ε} e^{−(π/2)i(ν+1+s)} 2^{−1−s+iε}
          · Σ_n (−1)^n (ν+1+s−iε)_n/(ν+1−s+iε)_n · a^ν_n                        (40)
E^(ZB)_lmn = − A^T_out(ω_lmn) / ( 2i ω_lmn α_lmn )                               (41)
α_lmn ≡ i (dA^T_in/dω)_{ω=ω_lmn}                                                 (42)
A^T_in ≡ B_inc/B_trans ,  A^T_out ≡ B_ref/B_trans                                (43)
```

† Eq. 36's exponent is ambiguous in the PDF text layer (`e^{iϵ+lnκ}` as extracted);
**UNVERIFIED** typographic grouping — use `KerrMSTNu.m` `Btrans` as the operational definition
in a fresh reproduction and cross-check against Sasaki–Tagoshi [5].

#### Calibration phase factors — Eqs. 44–47 (§3.3)

```
P_trans(a,s,m,ω) = 2^{−2s} exp[ −iκp + i p lnκ · (1−κ)/(1+κ) ],  p = (ε+τ)/2      (44) †
P_ref(a,s,ω)     = 2^{−1−2s} exp[ i(1−κ)ε/2 ]                                     (45)
P_inc(a,ω)       = exp[ −i(1−κ)ε/2 ] / 2                                          (46)
```

† Eq. 44 bracket grouping is ambiguous in the text layer. The Mathematica notebooks implement
`PhaseCorrectTrans[a,s,m,omega]` with `εp·Log[κ]·((1−κ)/(1+κ))` terms
(`ExcitationFactors.nb`, `SourceFactorsOptimized.nb`, `NeededFunctions.nb`) **[Local file]**;
exact bracket **UNVERIFIED** from the PDF text layer alone.

Eq. 47 (calibrated `E`): as extracted,
`E_lmn = [B_ref · P_ref] / [(P_inc · 2ω) · (dB_inc/dω)^{−1}]`_grouping UNVERIFIED_.
The operational form in the WSL Mathematica driver
`src/mathematica/02_generate_theory_grid.m` (all lines commented out, §3.2 below) is:
`E_val = BrefVal / (2·I·omega·derivAin[BincShift, BincVal])`, with
`BincVal = Binc[…]·PhaseCorrectInc`, `BrefVal = Bref[…]·PhaseCorrectRef`,
finite-difference `derivAin` with shift `10^-8`, and the comment *"we return the ZB value…
Apply Oshita Conversion Factor (Thesis Eq 48)… For now"* — i.e. no Eq. 48 conversion applied
there **[Local file]**.

Calibration targets stated in thesis §3.3: match **Zhang & Berti Table I** `[3]`
(`s=−2, l=m=2, χ=0.8`, `n≤3`) "using Mathematica's built-in functions such as solving
Spheroidal eigenvalues… inputting a spin of χ = 0.8"; then cross-check **Oshita** `[4]`
(`n≤20` tabulated; Zhang–Berti only to `n=3`).

#### Oshita conversion — Eq. 48 (§3.3), and footnote 1

```
E^(O)_lmn = E_lmn / [ e^{i ω_lmn a_s} (2ω_lmn)² ]        (48, as extracted)  †
```

† **Grouping UNVERIFIED from the text layer.** Note 07 renders the inverse
`E^(O) = E · e^{iω a_s} (2ω)²`. Thesis footnote 1 (p. 17): *"I found a conversion factor that
differed from Oshita's in Eq. E2 [4]. There is an extra i factor and the sign in the exponent
is flipped."* Thesis §3.3: "`a_s` is the start parameter that is twice the `t_s` given in
Oshita [4]", obtained by *"spline interpolation… to the given start times `t_s` from Oshita in
Table VI [4] and doubled… These origin of these values of `a_s` are not known"*, with a
hypothesised origin in the tortoise-coordinate shift (Eq. 49, `dr*/dr ≡ (r²+a²)/Δ`).
**This is an open discrepancy (§5 below).** The WSL recreation's `config.py` hardcodes
`OSHITA_AS_DATA = (χ, a_s)`: `(0.60,2.15),(0.65,2.18),(0.70,2.21),(0.75,2.25),(0.80,2.28),
(0.85,2.32),(0.90,2.35)` **[Local file: `config.py:96-104`]** — provenance vs Oshita Table VI
**UNVERIFIED**.

### 1.3 Figures 1–11 — what each claims

Page citations give the thesis section and the printed folio preceding the caption in the PDF
text layer; Note 10's PDF-page citations are noted where it gives them.

| Fig | Location | Caption (abridged verbatim) / claim |
|---|---|---|
| 1 | §2.2, caption following printed p. 6 | "*Waveform of BBH:0305 for the l=2, m=2 mode plotted as a function of time. Notice how the frequency increases over time — alongside amplitude — until the peak where there is a sharp drop off.*" The highest-resolution NR waveform was used [Thesis §2.2]. |
| 2 | §2.2, following printed p. 7 | "*The fitting for the fundamental mode at t0 = 20M. The model of damped sinusoids is prevalent here.*" Text: "a little mismatch" vs NR. Fundamental-only (`N=0`) fit. |
| 3 | §2.2, following printed p. 8 | "*The fitting for n = 7 overtones at t0 = 20M.*" Same window as Fig. 2, `N=7`, tracks NR closely. |
| 4 | §2.2, following printed p. 9 | "*The mismatches for various start time plotted for the fundamental mode and up to the 7th overtone.*" Claim: mismatches decrease at earlier `t0` as `N` grows; all curves appear to converge at `t0−tpeak = 30M` (later attributed to NR noise, §2.2). |
| 5 | §2.2, following printed p. 10; Note 10 cites PDF p. 12 | "*Amplitude \|A22n\| for each overtone n for BBH:0305. Notice there is a peak at n = 5.*" Claim: dominant overtone at `n=5` for this simulation. **See §5: at `t0=0` the peak is at `n=4`** in both fresh and thesis-era data. |
| 6 | §2.2, following printed p. 11; Note 10 cites PDF p. 13 | "*3D Plot for the amplitudes as a function of overtone for each spin. Notice how there is a peak near overtone 5 and it is not dependent on the spins.*" Amplitudes normalised to the largest `A22n` over `n` per simulation (text, §2.2). |
| 7 | §2.2, following printed p. 12; Note 10 cites PDF p. 14 | "*The mean and median amplitude coefficients plotted at each overtone at t = 0M.*" Text: computed "for every spin near χ = 0.69" [sic] to check outlier dependence; "Clearly there is a peak toward the 5th overtone across the simulations." **Thesis cross-reference slip:** the §2.2 text calls the 3D plot "Figure 7" before describing the mean/median plot as "Figure 7" again (Fig. 6 is the 3D plot per its caption). |
| 8 | §3.1, following printed p. 15; Note 10 cites PDF p. 17 | "*The expansion coefficients from Eq. (30). Notice how steep the falloff is at low number of iterations.*" Claim (§3.1 text): coefficient drops to `10⁻¹⁵` at 15 iterations. |
| 9 | §3.3, following printed p. 18; Note 10 cites PDF p. 20 | "*The Quasinormal Excitation Factors plotted as a function of overtones for χ = 0.8.*" Via Eq. 48; text claims it matches "the figures found in [4]" (Oshita). |
| 10 | §3.4, following printed p. 19; Note 10 cites PDF p. 20 | "*The Source Factors plotted as a function of overtones for χ = 0.68.*" Claim (§3.4): "approximately constant value that then steeply drops off"; "when taken the natural log of, the source factors should [sic] are shown as an approximately horizontal line". |
| 11 | §3.4, following printed p. 20; Note 10 cites PDF p. 21 | "*The Source Factors, QNEFs, and Excitation Coefficients plotted as a function of overtones for χ = 0.68*" (log scale per §3.4 text). Claim: `T` horizontal vs rising `C`/`E` ⇒ hierarchy mostly carried by `E`. Spin in captions is **χ = 0.68** vs χ = 0.69 in §2.2 text and χf = 0.6921 in the data (see §5). |

Thesis-figure image files survive locally at
`\\wsl.localhost\Ubuntu\home\adi\astroproject\ringdown-review\references\papers\figures_thesis\`
(`fig1_bbh0305_waveform_…png` … `fig7_mean_median_amplitudes.png`; Figs. 1–7 only) **[Local file]**,
and plausibly-generating figures in
`D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\Figures\`
(`FullWaveform*.png`, `Mismatches*.png`, `AmplitudesBBH0305.png`, `AmplitudeCoef.png`,
`AmplitudeCoefwSpin.png`, `PAPERACTUALAmplitudeN7Evolution.png`, `RingdownWaveformFitted*.png`) —
mapping to thesis figures is **UNVERIFIED** beyond filenames.

### 1.4 Data used [Thesis §2.2 unless noted]

- **SXS:BBH:0305** (GW150914-like), *highest-resolution* NR waveform; remnant spin stated as
  **χ = 0.69** in thesis text. Local/modern metadata: `Mf = 0.9520329397043087`,
  `χf,z = 0.6920851868170271`, `q_ref = 1.2212024489714988`, `χ1z = +0.329974`,
  `χ2z = −0.439943`, `ecc_ref = 0.000961`, Lev6 present
  (`reproduce/data/metadata_0305.json:41-42,55-60`) **[Local file]**.
- **~590 SXS simulations** with `χf ∈ [0.65, 0.75]`, each fitted to `N = 7` overtones
  (fundamental + 7) **[Thesis §2.2]**. Fit window in the thesis-era notebook: `t0 … t0+90M`
  (`D:\Personal\Projects\SourceFactors\README.md`) **[Local file]**.
- No other simulation set, mode `(l,m)≠(2,2)`, or detector data is used in the thesis results.
  (The 2022 Fellowship folder contains GW150914 LOSC `.hdf5` files — `GW150914 Data\H-H1_LOSC_*`
  125–518 MB — but these are not thesis NR inputs; **UNVERIFIED** role.)

### 1.5 Python vs Mathematica division of labour

Explicit in thesis: **Python** — `qnm` package for `ωlmn` (Leaver + Cook–Zalutskiy angular,
§1.2); SXS download + nonlinear least-squares fitting of Eq. 23 (`scipy`/`lmfit`-style;
`D:\Personal\Projects\SourceFactors\README.md` and `SourceFactors.ipynb` use `lmfit`
`Model/minimize/Parameters`) **[Local file]**. **Mathematica** — spheroidal eigenvalues
(`SpheroidalEigenvalue`) and MST excitation factors (`KerrMSTNu` packages), calibration to
Zhang–Berti Table I at χ = 0.8 (§3.3) **[Thesis]**; pipeline summary in
`D:\Personal\Projects\SourceFactors\README.md`: *"Excitation Coefficient… [Python notebook]…
Excitation and Source Factors are obtained within the MathematicaNB… which utilizes the
KerrMST packages"* **[Local file]**. The review's explanation for the split ("Python tooling
and the Windows environment were inconvenient", `FIELD_REVIEW_AND_ROADMAP.md` §Thesis
Limitations) is the review's, not the thesis's.

### 1.6 References [1]–[10] (full, Thesis pp. 22–23)

1. B. P. Abbott *et al.* "Observation of Gravitational Waves from a Binary Black Hole Merger".
   *Physical Review Letters* 116.6 (2016). doi:10.1103/physrevlett.116.061102.
2. Matthew Giesler *et al.* "Black Hole Ringdown: The Importance of Overtones".
   *Physical Review X* 9.4 (2019). doi:10.1103/physrevx.9.041060.
3. Zhongyang Zhang, Emanuele Berti, and Vitor Cardoso. "Quasinormal ringing of Kerr black
   holes. II. Excitation by particles falling radially with arbitrary energy".
   *Physical Review D* 88.4 (2013). doi:10.1103/physrevd.88.044018.
4. Naritaka Oshita. "Ease of excitation of black hole ringing: Quantifying the importance of
   overtones by the excitation factors". *Physical Review D* 104.12 (2021).
   doi:10.1103/physrevd.104.124032.
5. Misao Sasaki and Hideyuki Tagoshi. "Analytic Black Hole Perturbation Approach to
   Gravitational Radiation". *Living Reviews in Relativity* 6.1 (2003).
   doi:10.12942/lrr-2003-6.
6. Edward W. Leaver. "Spectral decomposition of the perturbation response of the Schwarzschild
   geometry". *Phys. Rev. D* 34(2) (1986), 384–408. doi:10.1103/PhysRevD.34.384.
7. Leo C. Stein. "qnm: A Python package for calculating Kerr quasinormal modes, separation
   constants, and spherical-spheroidal mixing coefficients". *J. Open Source Softw.* 4.42
   (2019), 1683. doi:10.21105/joss.01683. arXiv:1908.10377 [gr-qc].
8. Gregory B. Cook and Maxim Zalutskiy. "Gravitational perturbations of the Kerr geometry:
   High-accuracy study". *Physical Review D* 90.12 (2014). doi:10.1103/physrevd.90.124021.
9. S. Mano, H. Suzuki, and E. Takasugi. "Analytic Solutions of the Teukolsky Equation and
   Their Low Frequency Expansions". *Progress of Theoretical Physics* 95.6 (1996), 1079–1096.
   doi:10.1143/ptp.95.1079.
10. Aaron Zimmerman and Yanbei Chen. "New generic ringdown frequencies at the birth of a Kerr
    black hole". *Physical Review D* 84.8 (2011). doi:10.1103/physrevd.84.084012.

### 1.7 Stated conclusions and future work (Thesis §4, pp. 20–21)

Conclusions: ringdown = QNM superposition set by `(Mf, χf)`; NR fits give `C`; MST gives `E`;
`T = C/E` (Eq. 25) is plotted vs overtone; `C` hierarchy (peak near mid-overtones) is largely
explained by `E`, with `T` flatter then dropping (Figs. 10–11). Future work, verbatim items:
(i) simulations with `χf ≈ 0`, then reduced-mass analysis for the prior masses;
(ii) high-mass-ratio simulations, varying final spin;
(iii) spin-dependence including oppositely-spinning holes;
(iv) "creating an accurate model of the source factors" to model mergers from `E` alone.

---

## 2. Prior review notes (WSL `ringdown-review`)

Root: `\\wsl.localhost\Ubuntu\home\adi\astroproject\ringdown-review\`
(`notes\`, `figures\`, `code-excerpts\`, `references\`, `scripts\`, `.work\`, `.venv\`).

### 2.1 Note 06 — *Ringdown Fits and Overtones* (`notes\06-Ringdown Fits and Overtones.md`)

TL;DR: Giesler-style overtone superposition (Eq. 20), mismatch Eq. 21–22, start-time trade
(early start needs `N≈4–7`; late start fundamental suffices), amplitude hierarchy peaking
near `n≈5` and "remarkably spin-independent", caveats (multi-mode, NR systematics, overfitting).
Synthetic (review's own) mismatch demo: σ=10⁻⁵ noise, early `t0=5M`: `M(N=1)≈0.15 → M(N=4)≈6×10⁻⁶`;
late `t0=40M`: `N=1` already at noise floor `≈3×10⁻⁶` (Note 06 §4). **Note:** Note 06 was
written before Note 10's corrections; its "peak near n≈5" and spin-independence statements
should be read subject to Note 10 §§6–7.

### 2.2 Note 07 — *Excitation and Source Factors* (`notes\07-Excitation and Source Factors.md`)

TL;DR: `C = E·T` decomposition; QNEF/MST route (§3, Eqs. 36–43); calibration phase factors
Eqs. 44–46 + Oshita conversion Eq. 48 (§4, with a convention warning box); result at
`χf=0.6921` from Oshita Table IV ratios `|E_n|/|E_0| = [1, 4.06, 9.37, 16.4, 23.3, 24.6, 20.0,
14.7]` giving `|T_n|/|T_0| ≈ [1, 1.08, 1.27, 1.47, 1.49, 1.25, 0.73, 0.20]` (§5);
§6 "n=8 zero" as originally written. **Postscript (2026-12-12) corrects §5–§6**: j=0.7 vs 0.6921
table error, `T` not independent, flatness is the `t0=0` slice, `n=8` claim wrong (§6
correction box). Local paper trail (§8): Oshita ratios CSV at
`references\data\oshita_qnef_ratios_j06921_l2_m2.csv` (verified in this audit: `n,qnef_ratio`
= 1.0, 4.06, 9.37, 16.4, 23.3, 24.6, 20.0, 14.7, sourced to Oshita Table IV, j=0.6921).

### 2.3 Note 10 — *Thesis Review Findings* (`notes\10-Thesis Review Findings.md`) — critical findings

**Reproduction verdict numbers (§2):**

| Quantity | Re-run (SXS v3.0.0) | Comparison |
|---|---|---|
| Best mismatch (`N=7`) | `6.625×10⁻⁷ @ t0=−0.7 M` | "reproduces the thesis best fit" |
| `\|C22n\| @ t0=0, N=7` | `[0.976, 4.28, 11.6, 23.6, 33.8, 29.9, 14.3, 2.89]` | thesis pkl, 3–4 sig figs |
| `\|ωn\|, n=0…7` | `qnm` Leaver ladder | thesis pkl, exact match |
| 0305 metadata | `χf=0.692085, q=1.221` | pkl/catalog ✓ |

Method (§1): fresh `sxs` download (v3.0.0), `t0` scan −25…+60 M, `N=0…7`; `qnm` 0.4.4 ladder;
Oshita Tables I/IV/VI digitised from local PDF; ~590 count re-derived from v3.0.0 catalog.
Thesis repo code was never executed (read-only review).

**Provenance of `T` (§3):** (1) `config.py` L60–104 hardcodes
`|E22n| = [0.136, 0.557, 1.29, 2.28, 3.26, 3.44, 2.77, 2.02]` — digit-exact Oshita **Table I,
j=0.7** column (Oshita p. 9). (2) Both pipelines' `T` ratios within ~1–2% of Oshita **Table IV**
(j=0.6921, Giesler NR) `|T_n|/|T_0| = [1, 1.071, 1.243, 1.442, 1.456, 1.215, 0.723, 0.204]`:
old pkl (÷ j=0.7 `E`): `[1, 1.070, 1.255, 1.442, 1.444, 1.211, 0.721, 0.200]`;
CSV pipeline: `[1, 1.080, 1.270, 1.474, 1.486, 1.245, 0.735, 0.202]`.
(3) Fitted `|C_n|/|C_0|` vs Giesler Table I best-fit A: fit `[1, 4.38, 11.9, 24.2, 34.6, 30.6,
14.7, 2.96]` vs Giesler `[1, 4.35, 11.6, 23.7, 34.3, 30.0, 14.6, 2.99]` (1–3%).
Verdict: "flat `T`" = published tables agreeing with each other, not an independent `T`
measurement of 0305.

**Spin bookkeeping (§4):** catalog/pkl `χf = 0.692085`; thesis text χ = 0.69; **Figs. 10/11
captions χ = 0.68**; `config.py` `E` at **j = 0.7** (overestimates `|E|` for 0.6921 by
0.7–4.2%, worst n=4: 3.26 vs 3.13). Correct 0305 table is Oshita Table IV (j=0.6921).

**n=8 claim (§5):** thesis §3.3 quoted verbatim ("*value of zero… algebraically special…
cannot be found by Leaver's method*"). Both halves fail: Oshita Table I gives
`|E228| = 1.48 (j=0.7), 1.92 (j=0.8)`; `qnm` 0.4.4 finds (`ℓ=m=2, n=8`, `a_max=0.9`):
`a=0.6921: ωM = 0.0088−2.9301i`; `a=0.70: 0.0090−2.9635i`; `a=0.80: 0.0272−3.5721i`.
Sequence fails only at `a≈0.935`; algebraically-special warning at `a=0`. Honest difficulty:
period ~700 M, decay `τ≈0.34 M` — barely fittable in ~80 M windows.

**Figure provenance (§6):** Fig. 5 regenerable from fit CSV but caption contradicted at
`t0=0` (peak n=4); **Figs. 6–7: "❌ no sweep output"** in the repos examined, because
`01_extract_coefficients.py` caps `MAX_SIMS = 10`; Fig. 8 not found (regenerable from
`utils/mst_solver.py` per Note 10 — this audit notes that file's MST backend is in fact a
scaffold, §3.1); Fig. 9 artifact missing; Figs. 10–11 from `t0=0` scan CSV. Sweep count:
χf∈[0.65,0.75] alone matches **1200** sims on v3.0.0 (code filter also adds `ecc<0.05`);
adding `q∈[1,2]` gives **597 ≈ "~590"** — plausible, but catalog-version/cut dependent.
**This audit's correction:** see Executive Summary (4) and §4.2 — thesis-era sweep CSVs with
exactly 589 fits do exist under `D:\Personal\Projects\SourceFactors\`.

**Flat-`T` `t0` artifact (§7):** from `SXS_BBH_0305_source_factor_scan_N7.csv`:

| t0 (M) | `T_n/T_0`, n=0…7 | Shape |
|---|---|---|
| 0 | `[1, 1.08, 1.27, 1.47, 1.49, 1.25, 0.74, 0.20]` | plateau ≤1.5× then drop ← Figs. 10/11 |
| 2 | `[1, 0.76, 0.59, 0.35, 0.15, 0.33, 0.35, 0.14]` | monotonic falling, no plateau |
| 6 | `[1, 0.37, 0.04, 0.28, 0.53, 0.61, 0.45, 0.15]` | n=2 dips to 0.04 |
| 20 | `[1, 0.09, 0.31, 0.87, 1.52, 1.80, 1.36, 0.45]` | peak at n=5 (1.8×) |

Also: `n=8` recipe (`qnm.modes_cache(-2,2,2,8, compute_pars={'a_max':0.9})` + NoConvergence
monkeypatch); §8 AI-generation traces (`[cite:230]`, `[web:1]`, `[web:417]`, `[web:328]` in
code comments, e.g. `01_extract_coefficients.py` L55, `01_sxs_data_acquisition.py` L79);
§9 open items (Eq. 48 convention + doubled `t_s`, missing Fig. 9 artifact, independent `T`
via `KerrMSTNu.m` port, 590 sweep, Fig. 5 caption); §10 paper trail (sweep IDs
`reproduce/data/sweep_ids_chi_065_075.json`; scan CSVs under
`reproduce/code/bbh-simulation/results/source_factors/`; catalog cache
`reproduce/.sxs-cache/cache/simulations_v3.0.0.bz2`).

### 2.4 FIELD_REVIEW_AND_ROADMAP.md — headings skim

`references\source-docs\FIELD_REVIEW_AND_ROADMAP.md` (dated 2026-05-04). Headings:
*Executive Summary; Thesis Review* (*What the Thesis Did Well* — incl. the 0305 normalisation
table `|C|/|C0|`, `|E|/|E0|`, `|T|/|T0|` which matches Note 10's CSV pipeline; *Thesis
Limitations That Matter Now*, 6 items incl. Python/Mathematica split, magnitude-only `T`,
no catalog-wide test); *Current Field Progress Since the Thesis* §§1–7 (overtone stability;
excitation-factor reconstruction revival; BMS/CCE/multi-mode frame issues; mirror/quadratic
modes; surrogates/catalog maps; precession reference problem; detector/GW250114 relevance —
2025–26 arXiv IDs cited, several downloads rate-limited); *What Was Implemented Now*
(`source_factor_analysis.py`, Oshita j=0.6921 CSV, single-fit + `t0`-scan outputs);
*Downloaded Literature* (manifest path, rate-limited list); *Recommended Scientific Next
Steps* Steps 1–7 (complex `E(χ)` Python layer; spin-binned catalog sweep; `t0`/model-content
robustness scans `t0/M∈[−10,40]`, `N=0..7`, ends 60/80/90/120 M; higher `(l,m)`; compare to
`postmerger`/`NRSur3dq8_RD`; nonlinear-mode check; detector pipeline fix for `inject_sxs.py`);
*Priority Order* (Python `E` tables → batch sweep → stability → multimode → regression →
nonlinear → detector).

---

## 3. Code inventory

> "Runnable?" is a **static** judgement (not executed in this audit): ✅ = appears runnable
> given its stated deps/data; ⚠ = runnable only with fixes/inputs noted; ❌ = placeholder/
> inert/blocked as saved. WSL paths are `\\wsl.localhost\Ubuntu\home\adi\…`; Linux equivalents
> in parentheses where useful.

### 3.1 WSL `~/personal/bbh-ringdown/` (thesis-recreation pipeline, 2026-02-10 timestamps)

| Path | Lang | What it does | Runnable? | Dependencies / blockers |
|---|---|---|---|---|
| `config.py` (4241 B) | Python | Paths, `PRIMARY_SXS_ID=SXS:BBH:0305`, spin 0.65–0.75, `N_MAX_OVERTONES=7`, `t0` scan −25…60 (50 pts), window −25…+90 M; **hardcoded Zhang–Berti χ=0.8** (`E220..223` magnitudes/phases, L71–77) and **Oshita χ=0.7** (`E220..227`, L82–92) tables; `OSHITA_AS_DATA` spline table (L96–104); sets matplotlib style + creates dirs at import | ⚠ imports `seaborn-v0_8-paper` style (needs seaborn/matplotlib config); side-effect dir creation | numpy, matplotlib (+seaborn style) |
| `01_sxs_data_acquisition.py` (8403 B) | Python | `SXSWaveformLoader`: catalog download/cache (`sxs_metadata.pkl`), spin filter on `relaxed_dimensionless_spin[2]`, `sxs.load(auto_supersede=True)` → `h22` windowed `[tpeak−25, tpeak+90]` + metadata dict → `waveforms_timeseries.pkl`; interactive re-download prompt | ⚠ interactive `input()`; downloads **all** spin-filtered sims (no cap); catalog URL is the retired `…/waveforms/catalog.json` layout per `repro_fits.py` docstring | numpy, requests, h5py, tqdm, sxs |
| `02_ringdown_fitting.py` (8842 B) | Python | Eq. 20-form model (no `d`), `scipy least_squares(method='lm')` over `t≥t0`; for 0305: QNM table, mismatch grid `N=0..7 × t0` scan (50 pts), coeffs at `t0=0`; saves `results/fits/primary_fit_results_SXS_BBH_0305.pkl` (5812 B present) + Figs. analogs of thesis Figs. 4–5 | ⚠ requires 01's pkl; LM on a linear-in-`C` model | numpy, scipy, matplotlib, qnm (via utils) |
| `03_mst_excitation_factors.py` (2181 B) | Python | Drives `ExcitationFactorCalculator(backend="tabulated")` at χ=0.7, 0.8; saves `results/mst/excitation_factors_chi_{0.700,0.800}.pkl` (451 B each, present) + log plots (present in `figures/mst/`) | ✅ (tabulated only) | numpy, matplotlib, pickle |
| `04_source_factor_extraction.py` (4299 B) | Python | `T=C/E` at `t0=0`, `N=7` for 0305 → `results/source_factors/source_factors_SXS_BBH_0305.pkl` (866 B present); log10 `C/E/T` plot (thesis Fig. 11 analog, present) | ⚠ requires 02 pkl + `data/sxs_waveforms/waveforms_timeseries.pkl` (relative path) | numpy, matplotlib |
| `05_visualization.py`, `06_neural_surrogate_integration.py` | Python | **0 bytes each** | ❌ empty placeholders | — |
| `utils/qnm_wrapper.py` (3285 B) | Python | `QNMCalculator.get_qnm_sequence(χ,Mf,n_max)` via `qnm.modes_cache(s=-2,l=2,m=2,n)`, divides `ω` by `Mf`; `__main__` test uses `χ=0.692, Mf=68.5` (solar-mass units — convention trap, see §5) | ✅ | qnm, numpy |
| `utils/mst_solver.py` (7954 B) | Python | `ExcitationFactorCalculator`: `'tabulated'` backend (χ≈0.7 Oshita / χ=0.8 Zhang–Berti lookup + crude interpolation + `0.7^k` extrapolation) or `'mst'` backend | ❌ for MST: `_E_mst_full` raises `NotImplementedError` (L191–194); `_convert_to_strain_norm` applies only `exp(i·Re(ω)·a_s)` (missing `(2ω)²` magnitude vs Eq. 48) | numpy |
| `utils/waveform_processing.py` (3704 B), `utils/fitting_diagnostics.py` (1903 B) | Python | Peak alignment (`t=0` at max `\|h22\|`), windowing, `dt`; mismatch Eq. 21 with `Re` (see §1.2) | ✅ | numpy |
| `requirements.txt` (50 B), `setup_bbh_ringdown.sh` (1530 B) | — | deps: numpy/scipy/matplotlib/h5py/requests/tqdm/qnm/sxs. Setup script **embeds a full copy of an older `config.py` via heredoc** (diverges from shipped `config.py`) | ⚠ setup script stale | — |
| `data/sxs_waveforms/` | Data | `waveforms_timeseries.pkl` (28,038 B; same size as `reproduce/data/old_waveforms_timeseries.pkl`), `sxs_metadata.pkl` (26,335,433 B) | — | — |
| `results/{qnm,fits,mst,source_factors}/`, `figures/{fits,mst,source}/` | Data/figs | `qnm_table_SXS_BBH_0305.txt` (536 B, χ=0.6921, Mf=0.9520 — table in §4.1), fit/source pkls, 5 PNGs | — | — |

### 3.2 WSL `~/personal/sourcefactors/` (decoupled Python/Mathematica recreation)

| Path | Lang | What it does | Runnable? | Dependencies / blockers |
|---|---|---|---|---|
| `src/python/01_extract_coefficients.py` (5293 B) | Python | SXS dataframe filter `SPIN_RANGE=(0.60,0.80)` + `ecc<0.05`, **`MAX_SIMS=10` (L76)**, linear `lstsq` fit `t0=tpeak+10`, window 80 M, `N_OVERTONES=8` (`n=0..7`) → `data/processed/ringdown_coeffs.h5` | ⚠ as saved produces only 10 sims, wrong spin band/`t0` vs thesis; needs network/`sxs` | sxs, qnm, h5py, scipy, tqdm |
| `src/python/03_analyze_results.py` (3837 B) | Python | Loads `ringdown_coeffs.h5` + `excitation_grid.h5`, cubic-interpolates `E(a,n)`, computes `T=C/E`, plots mean±sd `ln\|T\|` vs `n` ("Figure 11 Recreation") → `figures/figure_11_recreation.pdf` | ❌ as saved: `excitation_grid.h5` is **800 B with no datasets** (verified) → interpolation fails; `seaborn` import not in requirements | h5py, numpy, matplotlib, seaborn, scipy, pandas |
| `src/mathematica/02_generate_theory_grid.m` (2573 B) | Mathematica | Intended driver: spins `Range[0.60,0.80,0.005]`, `nMax=7`; `PhaseCorrectInc/Ref` (= Eqs. 46/45), finite-diff `derivAin` (shift 10⁻⁸), `CalcExciteFactor` = Leaver `ω` → `FindNu` → `Binc/Bref` → `E=Bref/(2iω·dBinc/dω)`, returns ZB value (Eq. 48 conversion explicitly deferred); export `excitation_grid.h5` | ❌ **every line is commented out** `(* … *)` as saved; also `outFile` path contains literal `"ParentDirectory[]"` string (L12) | Mathematica + `KerrMSTNu`/`KerrLeaverNu` packages |
| `src/mathematica/packages/KerrMSTNu.m` (13,853 B) | Mathematica | MST package: `FindNu/FindNuInterval/FindNuSeed` (continued-fraction `ν`, Eqs. 30–32), `fn` series coeffs, `Knu`, `Btrans/Binc/Bref` (Eqs. 36–38 operational forms) | ⚠ needs Mathematica + `KerrLeaverNu`/`KerrWKBFrequenciesNu` siblings; `FindNu` interval seeding hardcoded `{{0,1},{0,1}}` | Mathematica |
| `src/mathematica/packages/KerrLeaverNu.m` (13,998 B) | Mathematica | Leaver package: `Alm/sAlm/sAlmExpansion`, `LeaverSearchInv[spin,s,l,m,n,…]` (**internal `a=spin/2`** — M=2-unit convention flag, §5), `LeaverSearchInvS`, ZDM/high-spin variants | ⚠ needs `KerrWKBFrequenciesNu` | Mathematica |
| `src/mathematica/packages/KerrWKBFrequenciesNu.m` (1523 B) | Mathematica | WKB seeds: `ΩWKB[a,l,m,n]`, `rpeak`, potential-peak polynomial | ⚠ dependency of LeaverNu | Mathematica |
| `src/mathematica/testing_import.nb` (2265 B) | Notebook | 2 cells: `FileExistsQ["packages/KerrWKBFrequenciesNu.m"]` → `True`; `Get[…]` — import smoke test only (Wolfram 14.3) | ✅ trivial | Mathematica |
| `README.md`, `requirements.txt` (37 B: sxs/qnm/h5py/numpy/scipy/pandas/tqdm) | — | Describes decoupled workflow + Mathematica grid χ∈[0.5,0.9] claim (driver actually 0.60–0.80) | — | — |
| `data/processed/ringdown_coeffs.h5` (14,888 B) | Data | Datasets `coefficients (10,8) complex128`, `metadata (10,2) float32`, `sxs_ids (10,)` = BBH:0001,0002,0003,0004,0005,0006,0007,0008,0011,0013 **[Local file]**; rows 0/1 `\|C\|` identical in this audit's read — anomaly **UNVERIFIED** cause | — | — |
| `data/theory_grids/excitation_grid.h5` (800 B) | Data | **Empty** (no datasets) — the Mathematica grid was never written here | — | — |

Numbering gaps: no `02_*.py` in `src/python/` (02 is the `.m` driver); no `04_*`.

### 3.3 WSL `~/astroproject/reproduce/` (Note-10 fresh reproduction + copies)

| Path | Lang | What it does | Runnable? | Dependencies |
|---|---|---|---|---|
| `code/repro_fits.py` (12,995 B) | Python | **Fresh thesis-fit reproduction** on `data/h0305.npz`: peak-aligned, window `[−25,+90]`, linear-`lstsq` Eq. 20 fits, `t0` scan `linspace(−25,60,50)`, `N=0..7`, cond. numbers, `t0=+10` sourcefactors-convention fit, nonlinear fundamental-only + `N=7` at `t0=+20` (Figs. 2–3 style); writes `results/repro_0305.{json,npz}` + 9 figures | ✅ (produced the artifacts listed §4) | numpy, scipy, matplotlib, qnm; reads catalog zip for remnant params |
| `code/fetch_sxs_0305.py` (2565 B) | Python | Downloads BBH:0305 via modern `sxs` (v3.0.0, `SXSCONFIGDIR=.sxs-cache`); writes `data/metadata_0305.json` + `data/h0305.npz` (`t,h22,h21,h33,h44,h20,h32`) | ✅ (already run; artifacts present) | sxs, numpy |
| `code/bbh-simulation/ringdown_analysis.py` (14,627 B) | Python | Standalone SXS→`h22`→overtone-fit library (`DEFAULT_SXS_ID=0305`, `T_END=90`, `MAX_OVERTONE=7`, `fit_window/get_qnm_frequencies/run_waveform/run_giesler/run_excitation`) | ✅ | sxs, qnm, scipy, numpy, matplotlib |
| `code/bbh-simulation/source_factor_analysis.py` (14,039 B) | Python | `QNEFTable` loader (ratio/abs/complex CSV), `T=C/E`, single-fit + `t0`-scan CSV/PNGs (Figs. 10–11 analogs present) | ✅ | above + Oshita ratios CSV |
| `code/bbh-simulation/inject_sxs.py` (5499 B) | Python | NR→detector-noise injection sketch (gwpy/pycbc/gwosc) | ⚠ FIELD_REVIEW Step 7: time/strain scaling + antenna/PSD handling incomplete — not science-ready | gwpy, pycbc, gwosc |
| `code/bbh-simulation/{waveform-check,source-factor-coeff,excitation-factors}.py` (~90 B each) | Python | 4-line wrappers calling `ringdown_analysis` runners | ✅ trivial | — |
| `code/bbh-simulation/{ringdown_analysis,source_factor_analysis,inject_sxs}.py` copies | — | verbatim-read-only copies also in `ringdown-review/code-excerpts/` (14,627 / 14,039 / 5499 B; README says DO NOT EXECUTE there) | — | — |
| `code/bbh-ringdown/`, `code/sourcefactors/` | — | **Byte-size-identical copies** of `~/personal/bbh-ringdown` and `~/personal/sourcefactors` (verified by listings/sizes in this audit) | as §3.1–3.2 | — |
| `results/repro_0305.json` (26,460 B), `repro_0305.npz` (8803 B: `omegas(8,)`, `mismatch_grid(8,50)`, `cond_grid`, `t0_scan(50,)`, `C_t0_0..7`) | Data | Note-10 fresh-fit numbers (§4.1) | — | — |
| `figures/` (9 PNGs, 41–186 KB) | Figs | `repro_fig{1_window,2_fundamental,3_overtone,4_mismatch_scan,5_amplitude_ratios}_0305.png`, `SXS_BBH_0305_h22.png`, `recreation_{waveform_fit,giesler_fig1,oshita_excitation}.png` | — | — |

### 3.4 Windows `D:\Personal\Projects\SourceFactors\` (thesis-era original archive; git repo present)

| Path | Lang | What it does | Runnable? | Dependencies |
|---|---|---|---|---|
| `SourceFactors.ipynb` (65,933 B, 32 cells) | Python nb | **Thesis fitting notebook:** loops `range(2300)` over SXS catalog selecting `χ≈0.69±0.05`, `qnm` `ωn` (`n=0..7`) per sim, `lmfit` nonlinear fit of Eq. 23 (`d+Σ…`, `t0=max_norm_time+T`, to `t0+90M`) → sweep CSVs | ⚠ old `sxs` API (`sxs.load("…/Lev/rhOverM")` style in siblings), notebook state/output-dependent; not re-run here | sxs, h5py, numpy, pandas, lmfit, qnm, matplotlib |
| `ExcitationFactors.ipynb` (99,087 B, 11 cells) | Python nb | Variant of above (catalog loop `range(20)`) adding **PyTorch LBFGS** re-implementation of the fit (`funcBoth`, `torch.optim.LBFGS`) | ⚠ exploratory duplicate; torch not in any requirements.txt found | + torch |
| `FileTypeConversion.ipynb` (1,108,314 B, 24 cells) | Python nb | Merges/validates sweep lists: loads `Unorganized_files/All_Coefficients_{0,5,10,15,20,25}M.txt`, set-differences names vs fresh catalog loop; comments reference "589 lists" / "595 lists" | ⚠ notebook-state dependent | sxs, json |
| `README.md` (1988 B) | — | Thesis-era method statement (Eq. 23 with `d`, `t0+90M` window, χ=0.69±0.05) — quotable provenance for thesis Python side | — | — |
| `MathematicaNB/KerrLeaverNu.m` (14,165 B), `KerrMSTNu.m` (14,070 B), `KerrWKBFrequenciesNu.m` (1562 B) | Mathematica | Same `*Nu` packages as WSL (sizes differ by ~100–200 B from WSL copies — near-duplicates, diff **UNVERIFIED**) | ⚠ Mathematica + sibling deps | Mathematica |
| `MathematicaNB/ExcitationFactors.nb` (701,685 B, Mathematica 13.2) | Notebook | **Thesis MST driver:** imports `qnm_frequencies.csv`, `FindNu`×30, `NuValues`×31, `Binc/Bref`, `PhaseCorrect*`, text cell claims agreement with *"Table VI from Oshita's paper, which display the values of Zhang and Berti's Excitation factors"* (keyword counts **[Local file]**); produces `NuValues.csv`, `qnmExF.csv`, `Values/*` | ⚠ Mathematica 13.2 notebook with saved state; absolute paths (`C:\Users\adiso\Documents\Research\SourceFactors\MathematicaNB`) in outputs | Mathematica + `*Nu` |
| `MathematicaNB/SourceFactorsOptimized.nb` (219,759 B, 13.0) | Notebook | Optimised driver variant: `Needs["KerrMSTNu`"]`, defining `PhaseCorrectTrans/Ref` (Eqs. 44–45 forms), `Import`×12 | ⚠ as above | Mathematica |
| `MathematicaNB/NeededFunctions.nb` (129,960 B, 13.2) | Notebook | Scratch definitions: `Alm/Aseed` via `SpheroidalEigenvalue`, `sAlm`, `Knu/fnBuild`, `Binc/Bref/Btrans`, `PhaseCorrect*` | ⚠ reference only | Mathematica |
| `MathematicaNB/Reading_Data.nb` (3,184,768 B, 13.2) | Notebook | Imports `Excitation_Coefficients.csv` into Mathematica (large embedded output) — data-inspection notebook, no MST keywords | ⚠ reference only | Mathematica |
| `Excitation_Coefficient_{0,5,10,15,20,25}M.csv` (~200 KB each) | Data | **589-row sweep fits** (§4.2) | — | — |
| `Excitation_Coefficients.csv` (977 B) | Data | Only **5 rows** (0001, 0002, 0003, 0007, 0008) — early test subset | — | — |
| `qnm_frequencies.csv` (218,254 B) | Data | **595-row** `ωn` table (spin, mass, N=0..7 complex) feeding Mathematica | — | — |
| `MathematicaNB/{NuValues,qnmExF}.csv` (212,952 / 210,484 B) | Data | **595-row** MST outputs: `Nu0..Nu7` per sim / `ExF0..ExF7` excitation factors per sim | — | — |
| `MathematicaNB/NuSeedValues.csv` (3320 B), `Values/{All_Spins,only_amplitudes,only_phases,all_qnm_freq}.txt`, `Values/NuValues.mx` | Data | Seeds (χ=0.65…0.74 grid), spin list (595 values), amplitudes/phases (4712 tokens = 589×8) | — | — |
| `Unorganized_files/All_Coefficients_{0,5,10,15,20,25}M.txt` (~212 KB each) + `All_Coefficients.txt` (1794 B, 5 entries) | Data | JSON `[[name, [17 numbers]], …]` sweep dumps (589 entries; 17 = 8 amp + 8 phase + 1 small trailing value — exact field order **UNVERIFIED** beyond README/notebook usage) | — | — |
| `.venv\`, `.conda\` | Env | Broken Windows venvs: `.venv\Scripts\python.exe` points at missing `C:\Users\adiso\AppData\Local\Programs\Python\Python311\python.exe`; `.conda\python.exe` absent **[Local file]** | ❌ do not reuse | — |

Duplicate copy: `C:\Users\adiso\Documents\Personal\Learning\SourceFactors-master\` holds the same
notebook/CSV tree (sizes within ~1% — e.g. `ExcitationFactors.nb` 688,029 vs 701,685 B);
which copy is canonical is **UNVERIFIED**.

### 3.5 Mathematica files named in the task (located)

| File (as searched) | Found at | What it computes |
|---|---|---|
| `KerrLeaver.m` | `D:\Adi ASUS PC Files\Downloads\KerrLeaver.m` (13,991 B) | Upstream Leaver package (`BeginPackage["KerrLeaver`"]`, depends on `KerrWKBFrequencies``): `sAlm` continued fraction, `sAlmExpansion` (Berti–Cardoso–Casals series, Zhang code), `LeaverSearchInv/Scaled/HS`, `ΩZDM`. Note `LeaverSearchInv` internal `a=spin/2` and returns `ω/2` — M=2-unit convention **[Local file]**. Distinct (non-`Nu`) sibling of `KerrLeaverNu.m`. |
| `KerrMST_testing.nb` | `D:\Adi ASUS PC Files\Downloads\KerrMST_testing.nb` (313,383 B, Mathematica 11.0) | **Upstream test notebook:** Title *"Testing MST package"*, Chapter *"Aaron Zimmerman, Nov 3, 2016"*, `Needs["KerrMST`"]` from `/Users/aaron/Documents/Research/UsefulNotebooks`; exercises `FindNu`×15, `Knu`×9, `Btrans`×16, `Binc`×17, `Bref`×10, `PhaseCorrect*`×12. Reference implementation the `*Nu` packages derive from — not Sharma-authored output. |
| `QNMLeaverKerr.nb` | `D:\Adi ASUS PC Files\Downloads\QNMLeaverKerr.nb` (51,066 B, Mathematica 13.0) | Standalone Leaver QNM notebook: *"compute the quasinormal modes of Kerr black holes… We use Leaver's units: M = 1/2 here"*; example `ar=0.200` (⇒ a=0.4 in M=1 units under that convention), angular+radial functions. No `KerrMST/LeaverSearch` package keywords (self-contained). Authorship **UNVERIFIED** (no Zimmerman/Aaron string found). |
| `OshitaTimeShifts.nb` | **NOT FOUND** in Downloads, `D:\Personal`, `C:\Users\adiso\Documents\…` (incl. `Wolfram\` — folder exists, no files at depth ≤3), WSL `~/personal` + `~/astroproject`, 2022 Summer Fellowship, SourceFactors-master | **UNVERIFIED existence.** The only `Oshita` hit in Sharma's notebooks is the Table VI agreement text cell in `ExcitationFactors.nb` (above). Eq. 48/`a_s` handling in surviving code is in `config.py` (`OSHITA_AS_DATA`) + `mst_solver._as_value` (linear interp) — see §5. |

### 3.6 Thesis-era notebooks in the 2022 Summer Fellowship folder (bonus provenance)

At `D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\` **[Local file]**:
`Ringdown.ipynb` (45 cells; `sxs.load("SXS:BBH:0305/Lev/rhOverM", extrapolation_order=2)`),
`Ringdown_v1.ipynb`…`Ringdown_v9.ipynb` (v9: 61 cells, 2300-catalog loop — closest sibling of
`SourceFactors.ipynb`), `Ringdown_organized.ipynb` (32 cells, same cell count/head as
`SourceFactors.ipynb` — likely its direct ancestor/copy), `Ringdown_LinearLeasSqFit.ipynb`
(23 cells; mismatch-vs-`N` experiment), `Check.ipynb` (6 cells, trivial plots).
Data siblings here duplicate §3.4: `All_Coefficients_{0..25}M.txt`, `All_Omegas.txt` +
`All_Omegas_Mathematica.txt` (202,895 B each), `All_Masses.txt`, `All_Spins.txt`,
`only_amplitudes.txt`, `only_phases.txt`, `Amplitude.txt`. Runnable judgement: ⚠ historical
notebooks (old `sxs` API, saved state); authoritative thesis-era *results* are the CSVs in §4.2.

---

## 4. Data inventory

### 4.1 BBH:0305 waveform + metadata (all sources)

| Source | Path | Contents / Lev / metadata? |
|---|---|---|
| WSL fresh (v3.0.0) | `~/astroproject/reproduce/data/h0305.npz` (1,342,549 B) | `t (13746,) float64`, range 0.480–3844.421; `h22,h21,h33,h44,h20,h32 (13746,) complex128` **[Local file]**. Peak-aligned in fits; `t_peak_abs=3692.647`, `dt_med=0.1000` (`repro_0305.json`) |
| WSL fresh cache | `~/astroproject/reproduce/.sxs-cache/cache/SXS:BBH:0305v3.0/Lev6:Strain_N2.h5` (1,793,186 B) + `Lev6:Strain_N2.json` (2229 B) | sxs-format (`sxs_format=rotating_paired_diff_multishuffle_bzip2`, `ell 2..8`, `n_times=13869`, single void `data` dataset) — read via `sxs` package, not raw h5py **[Local file]** |
| WSL catalog | `~/astroproject/reproduce/.sxs-cache/cache/simulations_v3.0.0.bz2` (4,189,421 B) | Actually a zip containing `simulations.json` (`repro_fits.py` docstring/code) **[Local file]** |
| WSL metadata | `~/astroproject/reproduce/data/metadata_0305.json` (17,252 B) | `Mf=0.9520329397043087`, `χf=[~0,~0,0.6920851868170271]`, `q_ref=1.2212024489714988`, `ecc_ref=0.000961`, `χ1z=0.329974`, `χ2z=−0.439943`, `Lev6` (`lev_numbers [0..6]`, full Lev0–6 file manifest with sizes/checksums) **[Local file]** |
| Old v2 archive | `D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5` (76,649,191 B) — **only file in that folder** | Groups `Extrapolated_N2/N3/N4.dir` + `OutermostExtraction.dir`, each `Y_l{L}_m{M}.dat (13869,3) float64` (L=2..8) + `History.txt`; root attrs empty. **No `metadata.txt`/Horizons in this folder** — remnant `Mf/χf` must come from catalog/metadata elsewhere (thesis used χ=0.69). Lev = **Lev6** by path. **[Local file]** |
| WSL old pkls | `~/personal/bbh-ringdown/data/sxs_waveforms/waveforms_timeseries.pkl` (28,038 B) = size-identical copy at `~/astroproject/reproduce/data/old_waveforms_timeseries.pkl`; `sxs_metadata.pkl` (26,335,433 B) | Windowed `h22` time series dict (01 output) + catalog pickle. Contents beyond size **UNVERIFIED** (pickle not loaded in this audit) |
| WSL sweep-id list | `~/astroproject/reproduce/data/sweep_ids_chi_065_075.json` (18,034 B) | JSON list, **1127 ids** (`SXS:BBH:0001`…`SXS:BBH:4434`, includes 0305) **[Local file]** — filter that produced 1127 is **UNVERIFIED** from the file alone (cf. Note 10's 1200 / 597 counts) |

**New-fit reference values (fresh reproduction targets, §5):** QNM ladder at
`χf=0.6921, Mf=0.9520` (`results/qnm/qnm_table_SXS_BBH_0305.txt`, `ω` in 1/M units as stored,
i.e. dimensionless `ω/(Mf)` with total mass = 1):

| n | Re ω | Im ω | A_lm (stored) |
|---|---|---|---|
| 0 | 0.55578191 | −0.08517235 | 2.92453722+0.18115385j |
| 1 | 0.54351639 | −0.25752438 | 2.97097170+0.54531993j |
| 2 | 0.52079511 | −0.43481895 | 3.06115854+0.91312795j |
| 3 | 0.49045859 | −0.61648617 | 3.18998566+1.27996776j |
| 4 | 0.45795517 | −0.79583024 | 3.34348117+1.63146596j |
| 5 | 0.43991139 | −0.97019811 | 3.48539948+1.97226797j |
| 6 | 0.43963542 | −1.15809536 | 3.62312954+2.34672771j |
| 7 | 0.44104757 | −1.36067900 | 3.79593063+2.74753610j |

Mismatch at `t0=0` vs `N` (`repro_0305.json:mismatch_t0_0`):
`N=0: 0.18402, 1: 0.021698, 2: 0.0022420, 3: 2.368e-4, 4: 2.589e-5, 5: 3.045e-6, 6: 8.057e-7,
7: 6.730e-7`. Best grid point: `6.625168732510289e-07` at `t0=−0.7142857…, N=7`.
`cond_grid` at `N=7` ≈ 9.8×10⁴–1.09×10⁵ (design-matrix ill-conditioning scale).
`\|C22n\|` at `t0=0, N=7` (`…_source_factors_t0_N7.csv:coeff_abs`):
`[0.9761788, 4.2790785, 11.6203393, 23.5963448, 33.7926826, 29.9040549, 14.3413858, 2.8933949]`;
ratios to `C0`: `[1, 4.3834988, 11.9039048, 24.1721551, 34.6173091, 30.6337892, 14.6913518,
2.9640010]`; `\|T\|/\|T0\|` (÷ Oshita Table IV): `[1, 1.0796795, 1.2704274, 1.4739119,
1.4857214, 1.2452760, 0.7345676, 0.2016327]`.

### 4.2 Thesis-era sweep (the "~590 simulations")

At `D:\Personal\Projects\SourceFactors\` **[Local file, row-counted in this audit]**:

- `Excitation_Coefficient_{0,5,10,15,20,25}M.csv` — **589 data rows each**, columns
  `Names,Spin,Remnant_Mass,C_0…C_7,phi_0…phi_7`; spin range **0.650004723558–0.749734045686**;
  ids `0001…2157` incl. `0305`. BBH:0305 rows: at 0M `C=[0.960066,4.075689,10.762901,21.374645,
  30.217190,26.673374,12.857267,2.616633]` (peak n=4); at 5M peak n=5 (`9.575043` vs `7.273321`);
  (full rows in §5 targets).
- `qnm_frequencies.csv` — **595 rows** (same spin range; 6 more than fits — dropped-fit
  discrepancy **UNVERIFIED** cause).
- `MathematicaNB/NuValues.csv`, `qnmExF.csv` — **595 rows** (`Nu0..7` / `ExF0..7` per sim);
  `Values/All_Spins.txt` — 595 values incl. `0.692085186818`; `Values/only_amplitudes.txt` /
  `only_phases.txt` — 4712 numeric tokens = 589×8.
- `Unorganized_files/All_Coefficients_{0,5,10,15,20,25}M.txt` — 589-entry JSON dumps
  (17 numbers/entry); `All_Coefficients.txt` — 5 entries (matches the 5-row test CSV).
- Audit-calc from `Excitation_Coefficient_0M.csv` (normalised per-sim by max `C_n`, thesis
  Fig. 6–7 convention): mean `[0.0160,0.0653,0.1846,0.4679,0.8754,0.9696,0.5584,0.1310]`,
  median `[0.0127,0.0481,0.1196,0.3792,0.8397,1.0000,0.5967,0.1423]` for n=0…7 —
  **mean and median both peak at n=5** (supports thesis Fig. 7 claim; these are this audit's
  numbers, not thesis-printed values). Normalised by `C0` instead, mean peaks n=5 but is
  outlier-dominated (means n=2…5: 22.1, 85.8, 194.9, 235.0 vs medians 12.8, 33.5, 69.0, 78.6).

### 4.3 `Simulations_Adi` — **actual path differs from task brief**

Task brief path `…\2022 Summer Fellowship\Simulations_Adi\` does **not** exist. Actual:
`D:\Adi ASUS PC Files\Documents\College\Research\NR_Research\Simulations_Adi\` (plus a
1,612,466,854 B `Simulations Adi.zip` beside it) **[Local file]**. **13 non-spinning SXS-style
sims**, `q = 3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,9.5`, each with `rhOverM_…_CoM.h5`
(common v2 format above; e.g. q4: 18528×3 per mode), `Horizons.h5` (AhA/AhB/AhC groups),
`metadata.txt` (v2-style, with remnant mass/spin). Lev5 except q9.5 = Lev4 (per
`simulation-name`). Remnant values from `metadata.txt` **[Local file]**:

| q | Mf | χf,z |
|---|---|---|
| 3.5 | 0.97500574158 | 0.504220700351 |
| 4 | 0.97775751277 | 0.471669658728 |
| 4.5 | 0.980357108004 | 0.442599383137 |
| 5 | 0.982303352015 | 0.416612635488 |
| 5.5 | 0.984105231321 | 0.393346745589 |
| 6 | 0.985453796322 | 0.372497269014 |
| 6.5 | 0.98664224218 | 0.353648734054 |
| 7 | 0.987775696265 | 0.336512184516 |
| 7.5 | 0.988496511477 | 0.32091093589 |
| 8 | 0.989389340581 | 0.306752291318 |
| 8.5 | 0.990211260022 | 0.293686855243 |
| 9 | 0.990829874498 | 0.281748034983 |
| 9.5 | 0.991167021977 | 0.270763904491 |

These are **not** thesis sweep data (χf 0.27–0.50, outside 0.65–0.75); they match the thesis
§4 future-work direction (mass-ratio scan) but thesis-era use is **UNVERIFIED**.

---

## 5. Reproduction targets (concrete) and discrepancies to verify

### 5.1 Target list for the fresh reproduction

| # | Target | Expected value (source) |
|---|---|---|
| T1 | BBH:0305 remnant | `Mf=0.9520329397, χf=0.6920851868, q=1.2212024490` [metadata_0305.json] |
| T2 | QNM ladder n=0…7 (χ=0.6921) | Table §4.1 (stored 1/M units) [Local file]; n=8: `ωM=0.0088−2.9301i` at χ=0.6921 [Note 10 §5] |
| T3 | Best mismatch | `6.625×10⁻⁷ @ t0=−0.71M, N=7` [Note 10 §2; repro_0305.json] |
| T4 | Mismatch @t0=0 by N | `[0.18402, 0.021698, 0.0022420, 2.368e-4, 2.589e-5, 3.045e-6, 8.057e-7, 6.730e-7]` [Local file] |
| T5 | `\|C22n\|` @t0=0,N=7 (fresh) | `[0.9762, 4.2791, 11.6203, 23.5963, 33.7927, 29.9041, 14.3414, 2.8934]`; ratios `[1,4.3835,11.9039,24.1722,34.6173,30.6338,14.6914,2.9640]` [Local file] |
| T6 | `\|C22n\|` @0M (thesis-era CSV) | `[0.9601,4.0757,10.7629,21.3746,30.2172,26.6734,12.8573,2.6166]`, ratios `[1,4.245,11.211,22.264,31.474,27.783,13.392,2.725]` [Local file + audit-calc]; peak **n=4** |
| T7 | Giesler Table I A/A0 cross-check | Published `[1,4.35,11.6,23.7,34.3,30.0,14.6,2.99]` vs fresh fit T5 ratios (1–3%) [Note 10 §3] |
| T8 | `E` tables | Oshita j=0.7 abs `[0.136,0.557,1.29,2.28,3.26,3.44,2.77,2.02]` + phases `config.py:84-91` [Local]; Oshita Table IV j=0.6921 ratios `[1,4.06,9.37,16.4,23.3,24.6,20.0,14.7]` [Note 07 §5]; Zhang–Berti χ=0.8 n≤3: `0.164e^{i1.17}, 0.725e^{i0.917}, 1.80e^{i3.10}, 3.50e^{i0.885}` (`config.py:73-76`) [Local] — thesis calibration target = Zhang–Berti Table I [3] |
| T9 | `\|T\|/\|T0\|` @t0=0 | Oshita Table IV published `[1,1.071,1.243,1.442,1.456,1.215,0.723,0.204]`; fresh CSV `[1,1.0797,1.2704,1.4739,1.4857,1.2453,0.7346,0.2016]` [Note 10 §3; Local file]. Agreement ≤2% = **restatement check, not independent T** |
| T10 | `T` `t0`-scan shapes | Table in §2.3 (t0=0/2/6/20) [Note 10 §7] — fresh repro must reproduce shape change, incl. n=2 dip 0.04 @t0=6 |
| T11 | Sweep Figs. 6–7 | 589 fits @0M; by-max mean/median peak n=5 (audit-calc §4.2); thesis-claim qualitative [Thesis §2.2]. Fresh: regenerate from catalog with stated cuts and compare counts (589 thesis-era vs 595 qnm rows vs 1127-file vs Note-10 1200/597) |
| T12 | MST Fig. 8 | `f^ν_n` → `10⁻¹⁵` by iteration 15 [Thesis §3.1] — no surviving artifact found; regenerate via `KerrMSTNu.m fn` **UNVERIFIED** |
| T13 | QNEF Fig. 9 (χ=0.8) | `\|E228\|=1.92` (j=0.8), `1.48` (j=0.7) [Note 10 §5, Oshita Table I]; full j=0.8 ladder **UNVERIFIED** in this audit (Oshita PDF not digitised here) |
| T14 | n=8 mode | `qnm` finds it (T2); thesis "zero/algebraically special" claim is the **negative control** — fresh repro must show non-zero `E228` |

### 5.2 Known discrepancies / checks for the fresh reproduction

1. **Spin bookkeeping (four spins, one sim):** 0.692085 (catalog) vs thesis text 0.69 vs
   Figs. 10/11 captions 0.68 vs `config.py` j=0.7 `E` vs Fig. 9 χ=0.8. Fresh `T` must use
   `E(χf=0.6921)` (Oshita Table IV or independent MST), and quantify the j=0.7 error
   (0.7–4.2%, worst n=4) [Note 10 §4].
2. **Independent `T`:** WSL Python `mst` backend is unimplemented; Mathematica `02_…modegrid.m`
   is fully commented out and its `excitation_grid.h5` is empty. An independent `T` requires
   porting `KerrMSTNu.m` (or equivalent) — until then `T` only restates Oshita/Giesler
   [Note 10 §§3,9]. The thesis-era `qnmExF.csv` (595 rows, `D:\Personal\…\MathematicaNB\`)
   is the surviving independent-MST artifact to validate against.
3. **Eq. 48 convention:** numerator/denominator grouping, `i` factor, exponent sign
   (thesis footnote 1 vs Oshita Eq. E2), and doubled `t_s→a_s` spline (origin "not known",
   thesis §3.3). `config.py:OSHITA_AS_DATA` values vs Oshita Table VI **UNVERIFIED**.
   `mst_solver._convert_to_strain_norm` (phase-only) does **not** implement Eq. 48.
4. **Flat-`T` is a `t0=0` artifact** [Note 10 §7, table §2.3]; any `T`-flatness claim in the
   fresh repro must be stated per-`t0` (and per-`N`, window end).
5. **Fig. 5 caption vs data:** caption "peak at n=5"; single-sim 0305 peaks at n=4 @0M in
   both fresh (T5) and thesis-era (T6) data, at n=5 by 5–20M. Sweep by-max mean/median
   peaks at n=5 @0M (§4.2). Fresh repro must state `t0` + normalisation for every
   "peak overtone" claim. (Thesis §2.2 text also swaps Fig. 6/7 cross-references.)
6. **Sweep provenance/counts:** thesis "~590" vs thesis-era files 589 fits / 595 ω-rows vs
   `sweep_ids…json` 1127 ids vs Note-10 v3.0.0 counts 1200 (χ only) / 597 (+q∈[1,2]).
   2022 catalog ≠ v3.0.0; cuts (`ecc<0.05` in WSL code; thesis-era notebook χ=0.69±0.05
   loop over 2300) differ. **Note 10 §6 "no sweep output" is superseded for the
   `D:\Personal\…` archive** (§4.2) but stands for the WSL repos. 589-vs-595 drop reason
   **UNVERIFIED**.
7. **Model-form mismatches:** thesis Eq. 23 has offset `d`; WSL `02_…` and `repro_fits.py`
   omit it (README/notebooks include it). Mismatch Eq. 21 `Re` placement differs
   (thesis print vs `fitting_diagnostics.py`). Fit windows differ across artifacts:
   thesis-era `t0…t0+90M`; WSL bbh-ringdown `[−25,+90]` rel. peak; WSL sourcefactors
   `t0=+10`, 80 M window; `repro_fits` `[−25,+90]` + scan. Pin one convention and scan others.
8. **Mass-unit conventions:** `qnm_wrapper` divides by `Mf` — correct for `Mf≈0.952`
   (total-mass units) but its `__main__` test passes `Mf=68.5` (solar). Mathematica
   `LeaverSearchInv` uses `a=spin/2`, returns `ω/2` (M=2 units; `QNMLeaverKerr.nb` says
   M=1/2). Any cross-code `ω`/`E` comparison must convert explicitly.
9. **Eq. text-layer ambiguities:** Eqs. 31 (use `KerrMSTNu.m`), 34, 36, 44, 47, 48 groupings
   **UNVERIFIED** from PDF text alone — check against PDF page images / Sasaki–Tagoshi [5]
   Eq. 146 / Oshita Eq. E2 before coding.
10. **WSL artifact anomalies:** `ringdown_coeffs.h5` rows 0001/0002 identical `\|C\|`
    (read in this audit; cause **UNVERIFIED** — possible supersede duplicates);
    `excitation_grid.h5` empty; `05_…`/`06_…` zero-byte; `setup_bbh_ringdown.sh` embeds a
    stale `config.py`. AI-drafting traces `[cite:…]`/`[web:…]` in WSL comments [Note 10 §8]
    (observed e.g. `01_sxs…py:79`, `01_extract…py:55`, `mst_solver.py` header,
    `fitting_diagnostics.py:35`).
11. **Missing artifacts (UNVERIFIED regeneration required):** thesis Fig. 8 coefficients,
    Fig. 9 χ=0.8 QNEF plot, any `OshitaTimeShifts.nb`, canonical copy among the three
    `SourceFactors` trees (`D:\Personal\…` vs WSL copies vs `SourceFactors-master`).

---

## Appendix — audit trail (paths inspected)

Thesis PDF (above); `ringdown-review\notes\{06,07,10}-*.md`,
`references\source-docs\FIELD_REVIEW_AND_ROADMAP.md`,
`references\data\oshita_qnef_ratios_j06921_l2_m2.csv`,
`references\papers\figures_thesis\` (listing), `code-excerpts\README.md`;
WSL `~/personal/bbh-ringdown/{config,01,02,03,04,05,06,requirements,setup}` +
`utils/{qnm_wrapper,mst_solver,waveform_processing,fitting_diagnostics}` + `data/results/figures`
listings; WSL `~/personal/sourcefactors/{README,requirements,src/python/01,03,src/mathematica/02,testing_import,packages/*,data}` list;
WSL `~/astroproject/reproduce/{data,results,figures,.sxs-cache,code}` listings +
`code/{repro_fits,fetch_sxs_0305}.py` heads, `code/bbh-simulation/*` heads;
`D:\Personal\Projects\SourceFactors\` tree + `README.md`, CSV heads/counts,
`MathematicaNB\*.nb` keyword counts/context, `Values\*` heads/counts;
`D:\Adi ASUS PC Files\Downloads\{KerrLeaver.m,KerrMST_testing.nb,QNMLeaverKerr.nb}`;
`D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\` tree +
notebook cell-heads; `…\NR_Research\Simulations_Adi\q*\metadata.txt` remnant grep;
`C:\Users\adiso\Documents\Wolfram\` (empty at depth ≤3),
`C:\Users\adiso\Documents\Personal\Learning\SourceFactors-master\` tree.

*End of report.*
