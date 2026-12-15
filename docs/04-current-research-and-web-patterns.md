# Current state of ringdown research (Dec 2026) + web showcase patterns

**Task R1 report. Verification date: 14 Dec 2026.**
**Inputs read first:** `website/TABS_CONTRACT.md` (7 binding tabs),
`references/modern-papers-research.md` (18-paper verified catalog, Dec 2026),
`reproduction/03_modern_papers/README.md` (10 stage-3 reproductions),
plus the stage-3 `EXPLANATION.md` files for Lo et al., Gao et al., Pacilio et
al., LVK GW250114, and the SXS v3 catalog query.

**Verification standard for Part A.** Every arXiv ID below was verified by
fetching its `https://arxiv.org/abs/<id>` page (or, where marked, by an
arXiv abs page reproduced in search results) during this task. Journal DOIs
are given only where the abs page or the publisher page fetched states them.
Anything resting on a search snippet alone, or on secondary reporting, is
flagged **UNVERIFIED**. No IDs are invented.

**Local assets this report grounds its "next computations" in** (all present
on disk in this repo): `data/sxs/h0305.npz`; thesis sweep CSVs in
`data/sxs/thesis_sweep_2022/` (`Excitation_Coefficient_{0,5,10,15,20,25}M.csv`,
`qnmExF.csv`, `qnm_frequencies.csv`, `NuValues.csv`); stage-1 fits
(`reproduction/01_thesis_python_mathematica/results/tables/coeffs_0305.csv`,
`mismatch_scan.csv`, `results/investigation/mismatch_scan_nomemory_v3.csv`,
`mismatch_scan_raw_v3.csv`); stage-2 MST (`reproduction/02_thesis_python_only/src/mst_excitation.py`,
`results/tables/excitation_factors_python.csv`, `source_factor_ratios_python.csv`);
stage-3.1 Lo comparison (`reproduction/03_modern_papers/01_.../results/lo_comparison.csv`);
stage-3.2 robustness grid (`02_.../results/robustness_table.csv`);
stage-3.3 quadratic fit (`03_.../results/quadratic_fit_0305.csv`);
stage-3.6 Kubota benchmark data (`06_.../data/waveform/psi4_waveform_l2m2a0.700.csv`);
stage-3.7/3.8 surrogate checks (`07_.../results/postmerger_vs_stage1_0305.csv`);
stage-3.9 GW250114 Kerr frequencies (`09_.../results/gw250114_qnm_frequencies.csv`);
stage-3.10 SXS v3 query (`10_.../query_sxs_v3_catalog.py`); `qnm`, `postmerger`,
`surfinBH` installed in WSL venvs per the task brief.

---

# PART A — Current state, tab by tab

Tab order/IDs follow `TABS_CONTRACT.md`: `ringdown`, `excitation`,
`nonlinear`, `foundations`, `surrogates`, `detector`, `binary`.

## A1. Ringdown & overtones (`panel-ringdown`)

**Headline results since the Dec 2022 thesis**

1. **Overtones early in ringdown confirmed with the right control, and
   second-order modes found inside (2,2) itself.** Giesler et al.,
   *Overtones and Nonlinearities in Binary Black Hole Ringdowns*,
   arXiv:2411.11269, PRD 111, 084041 (2025), DOI 10.1103/PhysRevD.111.084041.
   On high-accuracy NR waveforms, (2,2) overtone amplitudes are stable across
   fit start times (ruling out "linear modes spuriously fitting a nonlinear
   waveform"), and previously unidentified subdominant second-order QNMs are
   identified *in the (2,2) mode itself*. This validates the thesis's core
   claim with the control the thesis lacked, and simultaneously corrects its
   mode content.
2. **Codified robustness discipline + reusable greedy fitters.**
   Gao et al., arXiv:2502.15921 (2025) — robustness = constancy over time
   *plus* consistency across fitting models, with an iterative "greedy" fit
   that fixes already-determined coefficients. Verdict: (2–4,2,0,+) and
   (2,2,1–2,+) robust, (3,2,1,+) marginal, (2,2,2,+) enhanced by greedy
   fitting. Companion tools paper: Magaña Zertuche, Gao, Finch & Cook,
   *Multimode ringdown modelling with qnmfits and KerrRingdown*,
   arXiv:2502.03155, CQG 42, 197001 (2025), DOI 10.1088/1361-6382/ae0233 —
   two cross-verified codes (Python `qnmfits`, Mathematica `KerrRingdown`)
   with a greedy mode-selection algorithm; both demonstrated on
   SXS:BBH:0305 itself.
3. **Catalog-wide Bayesian audit (2026).** Dyer & Moore, *Quasinormal mode
   content of binary black hole ringdowns*, arXiv:2510.13954, PRL 136,
   191403 (2026), DOI 10.1103/ptmd-rz1t; methods companion arXiv:2510.11783,
   PRD 113, 104031 (2026). Fully Bayesian GP-uncertainty likelihood (not
   least squares) applied to all 13 public CCE simulations x many start
   times: multiple high overtones confirmed near merger, retrograde and
   nonlinear modes up to cubic order identified, mode content tabulated as a
   public reference (site described in Part B). Late-time tails absent in CCE,
   as expected.
4. **Detector-side settlement begins: GW250114 needs ≥2 modes** (see A6) —
   (2,2,0)+(2,2,1) Kerr-consistent to tens of percent at multiple post-peak
   times; the NR-side overtone picture now has a detector counterpart.

**Consensus vs contested**

- *Consensus (NR):* many (2,2,n) overtones are physically present from near
  the peak; fundamental-only fits are biased unless started late. This is now
  supported by three independent method families (least-squares stability,
  greedy fitting, Bayesian evidence).
- *Contested:* the **overtone start-time systematics**. How early a pure
  linear QNM sum is valid, how many overtones are genuinely supported at a
  given t0, and whether high-n coefficients fitted near the peak are free
  oscillations or partly driven/merger leakage. Our own stage-3.2 diagnostic
  on BBH:0305 already shows the pattern: ~6 overtones supported at/before
  the peak, only n=0 (+1) by t0≈+20M. The 2026 "direct wave / horizon mode"
  debate (A6) is the newest form of this question.
- *Contested:* exact mode lists per harmonic (which high overtones and
  retrograde modes survive Bayesian evidence cuts) — Dyer & Moore's tables
  are now the reference to audit against, not any single least-squares run.

**Reproducible next computations (local assets)**

1. **Supported-mode-count map on the thesis sweep.** Extend
   `reproduction/03_modern_papers/02_gao_etal_2502.15921_overtone_robustness/overtone_robustness.py`
   from BBH:0305 to the archived sweep in `data/sxs/thesis_sweep_2022/`
   (spins χ≈0…0.95 via the 0M/5M/…/25M files): for each spin and t0, report
   minimal N reaching mismatch 10⁻³/10⁻⁴/10⁻⁵ and N within 2× of best
   (the stage-3.2 "supported mode count"). Output: one CSV + the
   `panel-ringdown` mismatch explorer data. Pure `qnm` + least squares; no
   new data needed.
2. **Greedy vs fixed-N comparison on BBH:0305.** Re-run the stage-1 fit
   (`fit_bbh0305.py` / `mismatch_scan_nomemory_v3.csv`) with a Gao-style
   iterative greedy addition (fix determined coefficients, stop on a
   pre-declared criterion) and cross-check against `qnmfits` (installed) on
   the same `h0305.npz` (2,2) data, memory-removed. Publish the full
   t0×N mismatch grid — this is exactly the contract's "mismatch explorer
   (memory-removed)" and settles which `T_22n` (n≥5–6) deserve belief.

## A2. Excitation & source factors (`panel-excitation`)

**Headline results since Dec 2022**

1. **Lo, Sabani & Cardoso replace the thesis's weakest link.**
   *Quasinormal modes and excitation factors of Kerr black holes*,
   arXiv:2504.00084, PRD 111, 124002 (2025), DOI 10.1103/PhysRevD.111.124002.
   New generalized Sasaki–Nakamura formalism; public tables of ω, A_lmn,
   M^(−2s)·B_Teuk and B_SN for s=0,±1,±2, ℓ≤7, n≤7 (gravitational), a/M∈[0,0.9999]
   (CSV release + interactive plots, Part B §B3). Clarifies spin-weight
   scaling of QNEFs and that "avoided crossing" is not generic (only Re or
   Im parts repel). **Adoption:** INSPIRE listed 58 citations in Dec 2026
   (search snippet — **UNVERIFIED** as a live count); the tables are already
   the cross-check standard — our stage-3.1 found Lo's B_Teuk coincide with
   the Motohashi dataset (after the 1/16 unit conversion) and ratios
   |B_Teuk/E^(ZB)| are smooth, nearly spin-independent at fixed n, but
   n-dependent (≈0.060→0.030 for n=0…7 at a=0.692085), i.e. a
   normalization-conversion problem, not a constant rescaling.
2. **QNEF-weighted reconstruction gives start time a meaning.**
   Oshita & Cardoso, arXiv:2407.02563, PRD 111, 104043 (2025). Ringdown
   reconstructed from ~tens of QNMs weighted by excitation factors (delta
   source): ~20 prograde (2,2) overtones and ~5 retrograde needed for
   mismatch <O(10⁻³) at moderate/large spin; the Green-function time shift
   is mode-independent for delta sources but nontrivial sources can break
   that. Our stage-3.5 reproduced their t_s machinery (PCHIP ≤0.08% vs
   Mathematica).
3. **Cleanest possible unit test exists.** Kubota & Motohashi,
   arXiv:2509.06411, PRD 113, 043053 (2026), dataset DOI
   10.5281/zenodo.18511200. Waveforms whose QNM amplitudes are QNEFs *by
   construction*; iterative extraction recovers (2,2) fundamental + first
   3 overtones + fundamental mirror mode to <10% for a mild resonance;
   resonances near exceptional points can amplify *or* suppress QNEFs.
4. **Source-factor flatness hint strengthened, with a boundary.**
   ML extraction study (2025, DOI 10.1103/qq1g-jlnw, fetched abstract):
   across quasicircular nonprecessing parameter space, "the source of
   remnant perturbations is roughly independent of overtone index in a
   given angular harmonic … at least for overtones with n≲2" — i.e. the
   thesis's flat-T observation survives for low n and is openly bounded
   beyond it. Bibliographic details beyond the DOI **UNVERIFIED** here.

**Consensus vs contested**

- *Consensus:* a single-convention complex E_lmn(χ) table now exists
  (Lo et al.); MST (thesis), Motohashi/MST, and Lo/GN cross-check each
  other. The thesis's piecemeal Zhang–Berti/Oshita calibration is obsolete
  as a method (kept only as a reproduction target).
- *Contested:* the analytic B_Teuk↔E^(ZB) conversion (our stage-3.1 next
  step, still undone); mirror-mode and exceptional-point resonance effects
  on recovered E near χ→1; how many overtones a QNEF reconstruction truly
  needs for a *binary-merger* (non-delta) source.

**Reproducible next computations**

1. **Complex T = C/E rebuild for BBH:0305 with Lo tables.** Use stage-1
   complex C_22n at a=0.692085 (`coeffs_0305.csv`) divided by Lo B_Teuk
   interpolated in `reproduction/03_modern_papers/01_.../results/lo_comparison.csv`
   (extend that script to all n=0…7 with phases, not just magnitudes).
   Deliverable: |T_n/T_0| and arg(T_n/T_0) vs n — the contract's
   `lo_comparison.json` — plus a check of the empirical n-dependent ratio
   against Lo's own B^T↔B^SN conversion formulas.
2. **Pipeline unit test on Kubota–Motohashi.** Run the full C→T pipeline
   (stage-1 fitter + Lo E) on `06_.../data/waveform/psi4_waveform_l2m2a0.700.csv`
   and require recovery of known E to <10% (their (2,2) result; our stage-3.6
   baseline already gives prediction rel. L2 1.1×10⁻³). This is the cheapest
   falsification check in the whole program and belongs in the excitation tab
   as a "show your work" panel.

## A3. Nonlinear ringdown (`panel-nonlinear`)

**Headline results since Dec 2022**

1. **Quadratic modes are now NR-consensus and catalog-tabulated.**
   Cheung et al., arXiv:2310.04489, PRD 109, 044069 (2024; v4 Jul 2025):
   >500 SXS sims, prograde+retrograde+second-order extraction, published
   amplitude/phase fitting formulas, public `jaxqualin`. Mitman et al.
   (arXiv:2208.07380, PRL 130, 081402) and Cheung et al. companion
   (arXiv:2208.07374, PRL 130, 081401) remain the foundational (4,4)
   evidence: quadratic (2,2,0)² scales quadratically with its parent and can
   exceed the linear (4,4) mode; mismatches improve up to ~100×.
   Dyer & Moore (A1) extend this to cubic order in CCE data, with the
   (6,6) cubic (2,2,0,+)³ identified stably (amplitude ≲35% variation for
   t0≲20M).
2. **First detector evidence claimed (2026) — the missing catalog paper.**
   Wang, Ma, Khera, Su & Yang, *A nonlinear voice from GW250114 ringdown*,
   arXiv:2601.05734 (v2 Sep 2026; LIGO-P2500804; code/data:
   github.com/yi-fan-wang/nonlinear-ringdown-GW250114). Quadratic coupling
   of (2,2,n), n≤3: Bayes factor 62 at t_start=4M_f; zero-amplitude rejected
   at 3.4σ; amplitude/frequency consistent with GR. **Not yet journal-published
   as of Dec 2026 (UNVERIFIED beyond arXiv).**
3. **First measurement of a quadratic coupling coefficient (2026).**
   Yang, Shi & Hu, arXiv:2609.28953 (accepted ApJ per abs page): Bayesian
   inference of the 220×220 amplitude-coupling coefficient from GW250114
   (220+221+220×220 model); consistent with NR fits and second-order
   perturbation theory, no deviation >1.3σ; current data cannot yet
   distinguish spin-dependent predictions.
4. **Theory catches up for Kerr.** Khera & Yang, *Nonlinear Quasinormal
   Modes of Kerr Black Holes*, arXiv:2612.13626 (submitted 8 Dec 2026 —
   six days before this report): first-principles Kerr framework predicting
   each driven nonlinear-mode amplitude as parent-product × coupling
   coefficient (M_f, χ_f), applied to third order including remnant
   mass/spin backreaction. Complements Bucciotti et al. Schwarzschild
   theory (arXiv:2405.06012 / 2406.14611; ratio R≈0.154 e^(−0.068i) for the
   leading ℓ=4 quadratic mode) and the Penrose-limit analytics
   (Perrone, Kehagias & Riotto, arXiv:2507.01919, JCAP 10 (2025) 024;
   Schwarzschild companion arXiv:2503.09350).

**Consensus vs contested**

- *Consensus (NR):* quadratic modes exist, scale as products of parents,
  and must be included for early-time/high-accuracy fits; cubic modes are
  detectable in the best CCE data.
- *Contested:* **nonlinear mode identifications in detector data** —
  Wang et al.'s Bayes-factor-62 claim vs the competing explanations for the
  same early-time excess (second overtone, direct wave/horizon mode, A6).
  Also contested: analytic Kerr coupling coefficients (Penrose-limit
  eikonal results vs full second-order Kerr numerics; Bucciotti et al.
  already dispute one Penrose-limit prediction in the eikonal regime,
  arXiv:2501.17950).

**Reproducible next computations**

1. **Quadratic-in-(2,2) audit on BBH:0305.** Extend stage-3.3
   (`fit_quadratic_modes.py`, `results/quadratic_fit_0305.csv` — already:
   +220×220 improves early-t0 mismatch ×4) to the Giesler et al. mode set:
   add the second-order (2,2) modes and the (4,4) 220×220 term, then test
   whether Sharma's n=4–5 overtone hierarchy survives once second-order
   (2,2) modes are included. Feeds contract `quadratic.json` directly.
2. **Coupling-coefficient consistency check.** From the stage-3.3 fit,
   form R = A_quad/A_220² analogue for BBH:0305 at χ_f=0.692085 and compare
   against Bucciotti's Schwarzschild number (as a=0 limit sanity check only)
   and Khera & Yang's Kerr coefficient at that spin (arXiv:2612.13626,
   tables to be read off — **UNVERIFIED** until extracted). One number, one
   plot, directly reusable in the nonlinear tab.

## A4. Perturbation foundations (`panel-foundations`)

**Headline results since Dec 2022**

1. **The community toolkit is now a maintained, versioned library.**
   Black Hole Perturbation Toolkit (bhptoolkit.org, fetched Dec 2026):
   26 packages organised by physics problem (geodesics, spheroidal
   harmonics, radial equations, second-order perturbations, QNMs,
   self-force, waveforms…). New since the thesis era: a Mathematica `QNM`
   paclet (frequencies *and* radial functions, Beta), `KerrGeodesics`
   v0.9.0 (hyperbolic orbits added; plunging in PR), `BHPTNRSurrogate`,
   and the Python `qnm` package listed as Stable. Companion paper:
   *Black Hole Perturbation Toolkit: Low frequency and post-Newtonian
   expansions*, arXiv:2609.25281 (Teukolsky v1.2 / SWSH v1.1 expose MST
   coefficients, renormalized angular momentum, PN expansions on a laptop).
2. **Teukolsky-equation mathematics advanced.** *Natural polynomials for
   Kerr quasinormal modes*, PRD (Feb 2026; DOI 10.1103/nn8t-p14d per APS
   fetch): a polynomial basis tridiagonalising Teukolsky's radial equation
   (verified against fetched abstract; arXiv ID **UNVERIFIED** here).
   Also: greybody-factor frequency-domain ringdown model at O(10⁻⁵)
   mismatch on comparable-mass SXS waveforms (PRD, Mar 2026,
   DOI 10.1103/jqgb-mfg1 per APS fetch; arXiv ID **UNVERIFIED**).
3. **Second-order infrastructure.** BHPT second-order packages
   (`PerturbationEquations`, `SecondOrderRicci`, `Punctures`; Upton et al.
   arXiv:2508.00087 cited on the Nottingham toolkit update) aim to release
   the full second-order Schwarzschild pipeline — the foundations future
   Kerr quadratic-mode calculations (A3) will build on.
4. **Photon-orbit/light-ring picture is now load-bearing language**, not
   just intuition: eikonal QNMs ↔ unstable photon orbits underlies both
   the Penrose-limit nonlinear analytics (A3) and the 2026 reinterpretation
   of the early-time excess as light-ring-related rather than
   horizon-related (arXiv:2610.25176, A6). This is why the contract's
   Bardeen-formula `photon_orbit.json` (r₊, r_ph,pro, r_ISCO,pro, b_crit vs
   a) belongs in this tab.

**Consensus vs contested**

- *Consensus:* Teukolsky + MST/GN/Leaver implementations agree where they
  overlap (Lo et al. cross-checks); `qnm` (Stein) remains the Python
  reference for frequencies and spherical–spheroidal mixing.
- *Contested:* completeness/orthogonality of QNM expansions (the natural-
  polynomials paper explicitly targets prospective completeness); behaviour
  near extremality (a/M→1) and at exceptional points; how far eikonal/
  Penrose-limit formulas can be trusted at ℓ=2.

**Reproducible next computations**

1. **Independent photon-orbit panel.** Produce `data/photon_orbit.json`
   exactly as contracted (Bardeen formulas, a∈[0,0.99]) and cross-check
   r_ph,pro and r_ISCO,pro against `KerrGeodesics` (Mathematica paclet,
   installable per bhptoolkit.org) at a=0, 0.692085, 0.99. Two independent
   implementations, one CSV of differences — a foundations-tab "two codes
   agree" panel.
2. **Mixing-coefficient audit.** Generate `data/mixing.json`
   (postmerger `spherical_spheroidal_mixing`, a=0…0.95 step 0.05) and
   verify against `qnm`'s mixing coefficients for (ℓ,m)=(3,2),(4,3) at
   a=0.692085; state the spherical-vs-spheroidal basis explicitly in the
   panel (the thesis did not — the 2024 catalog notes flag this as a
   required correction).

## A5. Surrogates & catalogs (`panel-surrogates`)

**Headline results since Dec 2022**

1. **Ringdown-specific surrogates are now standard infrastructure.**
   Pacilio et al., arXiv:2408.05276, PRD 110, 103037 (2024): GP surrogate
   `postmerger` (`3dq8_20M`, 16 modes incl. overtones+quadratics, errors
   ~100× below detector errors). Magaña Zertuche et al., arXiv:2408.05300,
   PRD 112, 024077 (2025): `NRSur3dq8_RD` on CCE/superrest-frame waveforms
   (mixing + BMS frame handled correctly), median amplitude errors
   10⁻²–10⁻³, via public `surfinBH`. Nobili et al., arXiv:2504.17021,
   PRD 112, 044058 (2025): first GPR fits for *precessing* ringdown
   amplitudes (remnant-spin-aligned frame, energy-maximised reference
   time — explicitly not the (2,2)-peak convention).
2. **Full-waveform surrogates leapfrogged in 2026.**
   Ravishankar et al., *NRSur7dq4v2*, arXiv:2609.07873 (Sep 2026):
   multi-domain precessing surrogate, modes to ℓ=5, remnant M/χ recovery
   from QNM fits improved ×3–10 over NRSur7dq4, runtime cost/accuracy knob.
   Two neural precessing surrogates also appeared (arXiv:2607.24960 and
   arXiv:2608.09978, both fetched abstracts; mutually similar claims —
   treat as competing preprints, details **UNVERIFIED** beyond abstracts).
3. **SXS catalog v3 is the new dataset of record.** Scheel et al.,
   arXiv:2505.13378, CQG 42, 195017 (2025), DOI 10.1088/1361-6382/adfd34:
   3,756 configurations (was 2,018; 282 deprecated, 2,020 added), precessing
   to q=8, |χ|≤0.8, >250 eccentric, median inter-resolution difference
   4×10⁻⁴, **all waveforms CoM- and memory-corrected**, public via the `sxs`
   package and an in-browser marimo/Pyodide catalog interface (Part B §B2).
   CCE usage: Dyer & Moore + NRSur3dq8_RD + qnmfits superrest workflows all
   assume CCE/superrest data; **CCE is now the reference standard for
   precision ringdown work**, extrapolated waveforms acceptable only with
   stated frame corrections (cf. Magaña Zertuche et al. arXiv:2110.15922:
   superrest mapping improves all-mode mismatch ~10⁵×).
4. **Precessing ringdown goes to data (2025).** arXiv:2512.05193: Nobili-style
   precessing amplitude model in a ringdown-only analysis of GW190521 —
   modest systematic shifts, no strong precession evidence from ringdown alone.

**Consensus vs contested**

- *Consensus:* GP/surrogate amplitude maps (Pacilio/Nobili) and
  CCE-based surrogates (NRSur3dq8_RD) are the benchmark targets for any
  C_lmn extraction; SXS v3 supersedes the thesis's ~590-sim subset (our
  stage-3.10 confirms the thesis filter reproduces "590 exactly" inside v3).
- *Contested:* extraction-definition matching — our stage-3.7 shows
  Pacilio's A_221/A_220 at 20M (0.125) vs our 8-overtone fit (0.381) agree
  only under matched two-mode extraction (0.129 ✓). Amplitude comparisons
  without matched definitions are meaningless. Also: sklearn pickle
  version fragility in `postmerger` (1.3.2 pickles vs 1.8 runtime warning
  in our venv).

**Reproducible next computations**

1. **All-16-mode Pacilio audit on BBH:0305.** Extend stage-3.7
   (`test_postmerger_0305.py`) beyond (2,2,0/1): predict all 16 modes at
   20M and compare (3,2)/(4,4) against stage-1-style fits of h33/h44 in
   `h0305.npz`; pin sklearn==1.3.2 in a dedicated venv first. Feeds
   `surrogate_pacilio.json` (contract) with documented spins.
2. **T-smoothness hypothesis test (the thesis's open question).**
   Divide Pacilio amplitudes by stage-2/Lo E over a (q,χ) grid and compare
   variance of T vs variance of C as regression targets. Cheap (surrogate
   evaluation only), directly answers a question the thesis posed and the
   surrogates tab can display as a single scatter/variance panel.

## A6. Detector spectroscopy (`panel-detector`)

**Headline results since Dec 2022**

1. **GW250114 official spectroscopy (Sep 2025 / PRL 2026).**
   LVK, arXiv:2509.08099, PRL 136, 041403 (2026), DOI 10.1103/6c61-fm1n
   (journal ref per LIGO page fetched; catalog §1 flagged it UNVERIFIED —
   now confirmed via ligo.org). Loudest event to date (≈34+32 M☉,
   M_f≈62.7 M☉, χ_f≈0.68): post-merger data require ≥2 QNMs; (2,2,0)+(2,2,1)
   Kerr-consistent to tens of percent at multiple post-peak times;
   amplitudes/phases agree with a nearby NR simulation; (4,4,0) constrained
   to tens of percent via full IMR. Companion area-law paper:
   arXiv:2509.08054, PRL 135, 111403 (2025), DOI 10.1103/kw5g-d732
   (fetched abs page). Data: Zenodo 10.5281/zenodo.17018009; GWOSC event page.
2. **Follow-up scrutiny strengthens *and* fragments the claim (2026).**
   - Suzuki et al., arXiv:2605.03576, PRD 114, 044099 (2026): orthonormalised
     QNM basis raises 221 significance 82.5%→99.9% (6M_f, 3-mode model);
     no Kerr deviation.
   - Wang et al. quadratic-mode claim (A3, arXiv:2601.05734) and
     Yang et al. coupling measurement (arXiv:2609.28953) reinterpret part
     of the early excess as nonlinear.
   - Li, arXiv:2604.17558: finite-window "trust region" analysis — accepted
     windows form an intermediate post-peak band; earlier windows are
     start-time/nuisance sensitive.
3. **The direct-wave / horizon debate (2026) — must be presented as contested.**
   Lu et al., arXiv:2510.01001, *Nature* 655, 71–75 (2026),
   DOI 10.1038/s41586-026-10696-0 (fetched abs + publisher):
   direct-wave evidence in GW250114 (matched-filter SNR ≈15.8 H / 17.1 L),
   frequency near 2Ω_H, interpreted as a horizon probe.
   **Counter-evidence within months:** Dyer, Chung & Moore, arXiv:2606.25021
   (PRL 137, 241404, 8 Dec 2026 per APS/press fetch — journal details
   **UNVERIFIED** on the arXiv page): direct wave exists in NR but its
   frequency deviates from the horizon value (drifts 10–20%), limiting its
   use as a horizon probe. Kankani & McWilliams, arXiv:2607.02380 (PRL
   Nov 2026 per secondary reporting — **UNVERIFIED**): direct-wave frequency
   uncorrelated with horizon quantities except an incidental crossing at
   χ_f≈0.7 — GW250114's spin; apparent area-law violations can be artefacts.
   Dyer et al., arXiv:2610.25176 (Oct 2026, fetched): early-time non-QNM
   component is real but tied to the *light ring*, not the horizon.
   Abedi & Afshordi, arXiv:2611.26591 (19 Nov 2026, fetched): opposite
   emphasis — horizon-mode ladder ω=mΩ_H−ijκ; 220+first-horizon-mode
   preferred over 220+221 by Bayes factors 2–30 in GW250114, reproduced by
   zero-noise NR-calibrated injections. **Net: the early-time excess is
   real; its label (overtone vs quadratic vs direct/horizon vs light-ring
   prompt) is unresolved.**
4. **Catalog context moved.** GWTC-5.0 (May 2026; arXiv:2605.27223-25
   per LIGO pages): 161 new O4b signals, 390 cumulative; GW250114 now also a
   GWTC-5.0 event (GWOSC v2 page, SNR 78.6). The blackhole.org Research
   Atlas assessment (fetched, evidence cutoff 2026-08-20) summarises the
   field's own verdict: overtone identification "supported in particular
   high-information events, not established as an event-independent fact";
   GW150914's claim does not survive full time+sky marginalisation
   (Correia et al. 2024; Wang et al. 2025 gating/inpainting).

**Consensus vs contested**

- *Consensus:* GW250114 needs ≥2 post-merger components; 220+221 match Kerr
  to tens of percent over ~1 cycle; area law holds in the official
  QNM-based analysis.
- *Contested:* uniqueness of the overtone label (vs quadratic/direct-wave/
  horizon-mode competitors); significance statements' dependence on basis
  (orthogonal vs non-orthogonal), priors, start-time selection, and
  time/sky marginalisation. Any site copy must say "model-conditional"
  (the Atlas's phrase) rather than "overtones detected" flatly.

**Reproducible next computations**

1. **Kerr f–τ calculator already done — publish it.** Stage-3.9
   (`gw250114_qnm.py`) computed (M_f,χ_f)=(62.7 M☉,0.68) targets:
   220: f_obs≈248 Hz, τ≈3.79 ms; 221: ≈242 Hz, τ≈1.25 ms; 440: ≈532 Hz.
   Extend the script to a small (M_f,χ_f) grid and ship as the contract's
   detector f–τ chart data; label redshift handling (z=0.09) explicitly.
2. **Supported-mode-count on detector-like windows.** Apply the stage-3.2
   Gao diagnostic to synthetic 220+221+noise at GW250114 SNR (using
   `results/gw250114_qnm_frequencies.csv` frequencies): show which mode
   counts are supported vs start time. This reproduces, in miniature and
   without detector data, why only n=0,1 survive in data while NR supports
   ~6 — the single most honest panel for this tab. (Full LVK Bayesian
   rerun remains LOW tractability / out of scope, as catalogued.)

## A7. Binary dynamics (`panel-binary`)

**Headline results since Dec 2022**

1. **Eccentric modelling matured from absence to industry.**
   SEOBNRv5EHM (PRD Aug 2025, DOI 10.1103/jxrc-z298 per APS fetch);
   SEOBNRv6EHM, arXiv:2605.28715 (2026): mismatches <~2% even at e~0.9,
   validated on 592 QC + 319 eccentric SXS waveforms; IMRPhenomXE
   (PRD 113, 083044, 2026). Eccentric NR surrogates: Nee et al.,
   arXiv:2510.00106 / PRResearch 8, 023362 (2026) — radial-phase
   decomposition, NRSurE_q4NoSpin_22, median mismatch 4×10⁻⁵ on 156 SXS
   waveforms; remnant/dynamics companions arXiv:2605.00124. Long-duration
   eccentric surrogates via mean-anomaly parametrisation (PRL Jul 2026,
   DOI 10.1103/1thz-h7zt per APS fetch; arXiv ID **UNVERIFIED**).
2. **Precession is now modelled at every level:** pSEOBNRv5PHM
   (arXiv:2504.10130, fetched abstract): parametrized precessing IMR model;
   neglecting precession can fake GR deviations; GWTC-3 hierarchical
   δf_220=0.00⁺⁰·⁰⁶₋₀.₀₆, δτ_220=0.15⁺⁰·²⁶₋₀.₂₄. Ringdown-only precessing
   templates applied to GW190521 (arXiv:2512.05193).
3. **Population scale changed the context.** GWTC-5.0: 390 candidates,
   ~267-significant-event population analyses (secondary summary
   **partially UNVERIFIED**); the binary-dynamics questions (formation
   channels, eccentricity, precession) are now population questions.
   For our site the relevance is framing: the vacuum-merger dynamics in
   the shader (no disk — contract) is the same physics the detectors see;
   eccentricity/precession are the two documented ways real binaries
   depart from the quasicircular aligned-spin default.
4. **SXS v3 coverage:** >250 eccentric sims, precessing to q=8 — the
   catalog now contains the departing-from-default regimes above (A5).

**Consensus vs contested**

- *Consensus:* quasicircular-aligned-spin is the wrong default for a
  growing minority (eccentric/precessing) of signals; ignoring either
  biases ringdown GR tests.
- *Contested:* specific eccentric events' evidence levels; surrogate
  accuracy at high e and high q (SEOBNRv6EHM claims <2% — independent
  replication **UNVERIFIED** here).

**Reproducible next computations**

1. **Eccentricity stress-test of the (2,2) fit.** From SXS v3 via the
   `sxs` package (stage-3.10 query script pattern): take 3–5 eccentric
   sims (e_ref≈0.1–0.3), extract h22, run the stage-1 overtone fit, and
   report how C_22n/T_22n drift vs the quasicircular BBH:0305 baseline.
   No new surrogate code needed; one CSV + panel note. (Exact sim IDs to
   be chosen from the v3 dataframe query — not pre-claimed here.)
2. **Chirp-track honesty panel.** Ship contract `chirp_track.json`
   (smoothed d(arg h22)/dt from `h0305.npz`) with the binary shader:
   instantaneous frequency rising through merger into the 220 ringdown
   frequency (0.529−0.081i/M at a=0.692085), annotated "vacuum merger —
   no accretion disk; disk brightness would be an environment, not GR
   dynamics." Directly supports the no-disk shader change.

## A8. 2026 papers missing from the 18-paper catalog (add these)

Verified by abs-page fetch in this task unless marked:

| arXiv | Paper | Tab | Why it belongs |
|---|---|---|---|
| 2502.03155 | Magaña Zertuche et al., qnmfits/KerrRingdown (CQG 2025) | ringdown, foundations | The reusable greedy fitters; demonstrated on BBH:0305 |
| 2601.05734 | Wang et al., nonlinear voice from GW250114 | nonlinear, detector | First quadratic-mode detector claim (BF 62) |
| 2609.28953 | Yang, Shi & Hu, quadratic coupling in GW250114 | nonlinear, detector | First coupling-coefficient measurement |
| 2612.13626 | Khera & Yang, Nonlinear QNMs of Kerr (8 Dec 2026) | nonlinear, foundations | First-principles Kerr quadratic/cubic amplitudes |
| 2510.01001 | Lu et al., GW250114 horizon signatures (Nature 2026) | detector, foundations | Direct-wave claim — required for honest contested framing |
| 2606.25021 | Dyer, Chung & Moore, Modeling Direct Waves (PRL 2026) | detector | NR refutation of horizon-locking |
| 2607.02380 | Kankani & McWilliams, Direct wave not a horizon test | detector | Incidental χ_f≈0.7 crossing argument |
| 2610.25176 | Dyer et al., Moving Beyond QNMs (Oct 2026) | detector, foundations | Light-ring reinterpretation of early-time excess |
| 2611.26591 | Abedi & Afshordi, horizon modes (19 Nov 2026) | detector, foundations | Competing horizon-mode model, BF 2–30 |
| 2509.08054 | LVK area-law companion (PRL 135, 111403) | detector | The other half of the official GW250114 result |
| 2605.03576 | Suzuki et al., orthonormal modes (PRD 114, 044099) | detector | Basis-dependence of overtone significance |
| 2604.17558 | Li, trust regions for GW250114 spectroscopy | detector | Finite-window robustness framing (arXiv ID from fetched abs) |
| 2510.00106 | Nee et al., eccentric NR surrogates (PRResearch 2026) | binary, surrogates | First eccentric NR surrogate framework |
| 2605.28715 | SEOBNRv6EHM eccentric model | binary | State-of-art eccentric IMR (ID from fetched HTML; re-verify on abs before citing) |
| 2609.07873 | Ravishankar et al., NRSur7dq4v2 | surrogates, binary | Precessing surrogate ×3–10 ringdown-remnant improvement |
| 2609.25281 | BHPT low-frequency/PN expansions | foundations | Toolkit companion; MST coefficients public |
| 2605.27225 | GWTC-5.0 results (series 2605.27223–27227) | detector, binary | 390-event catalog context |

Also worth a catalog footnote (fetched abstracts): pSEOBNRv5PHM
arXiv:2504.10130 (binary/detector); GW190521 precessing ringdown
arXiv:2512.05193 (binary); Penrose-limit Kerr nonlinearities
arXiv:2507.01919 (nonlinear/foundations). The two neural precessing
surrogates (arXiv:2607.24960, arXiv:2608.09978) should be listed as
**competing preprints, UNVERIFIED beyond abstracts** if listed at all.

---

# PART B — Web showcase patterns (sites actually fetched, Dec 2026)

Eight sites were fetched/inspected for this section. For each: what it
does, what to steal, what to avoid.

## B1. Black Hole Perturbation Toolkit — https://bhptoolkit.org/tools/

**What it does.** A filterable card catalogue of 26 packages organised
*by physics problem* ("Find a tool by the problem you're solving, not the
language"), each card carrying language, one-line description, stability
badge (Stable/Beta/Deprecated), a copy-paste install command
(`pip install qnm`, `PacletInstall["Teukolsky"]`), and Docs/Code links.
Homepage leads with install commands and "Explore by physics" anchors.
Publications page is a numbered, arXiv-linked bibliography (~314 entries).

**Steal.** (a) Tabs-as-physics-problems with a stability/status badge per
panel — our tabs can carry a "evidence status" chip in exactly this style.
(b) The copy-paste install/run snippet on every card. (c) Deprecation is
visible, not hidden (EMRISurrogate marked "superseded by BHPTNRSurrogate")
— honesty as a design element.

**Avoid.** It is a developer catalogue, not a learning narrative; no
intuition layer, no figures. Steal the cards, not the flatness.

## B2. SXS Catalog — https://data.black-holes.org/simulations/index.html

**What it does.** The v3 catalog browser is a **marimo notebook running
via Pyodide — a simplified `sxs` Python package executes in the browser**
(per the catalog paper text fetched). Users filter a dataframe of 3,756
simulations by subset-selection buttons; the same data loads via
`sxs.load("SXS:BBH:0305")` in Python, with lazy fetching and local caching.
The (deprecated-but-linked) predecessor pages spell out file contracts,
"take files ending in CoM", and per-simulation BibTeX acknowledgement.

**Steal.** (a) *Same object, web and code*: the ID a visitor sees
(SXS:BBH:0305) is the ID they type. Our panels should print the exact
local file/script names behind every chart. (b) Version pinning as a
first-class UI element (`tag="3.0.0"`). (c) Lazy-load heavy data on demand
— the performance model for our JSON panels.

**Avoid.** The deprecated-page sprawl (old `/waveforms/` tree still live
with banners) shows what happens without a redirect/cleanup policy.

## B3. Lo et al. QNM/QNEF data release — https://ricokaloklo.github.io/kerr-qnm-qnef/

**What it does.** A single-page paper companion: citation block at top,
a coverage table (s, ℓ, m, n ranges; a/M∈[0,0.9999]), the CSV column
schema spelled out, then **paired interactive plots** (QNM frequencies
left, Teukolsky excitation factors right, vs a/M) driven by s/ℓ/m
selector buttons, legend toggling per overtone, and zoom toolbox.
Last-updated date in the footer.

**Steal.** (a) The coverage table + column schema *before* the plots —
provenance first, eye-candy second. (b) Paired ω and E panels sharing one
selector: exactly the excitation tab's "C = E·T" story. (c) Selector
buttons beat free-form inputs for seismology-style exploration.

**Avoid.** Plots "require internet connections to display/work properly"
(their own note) — CDN dependence is a fragility we must not copy; our
charts must work from local JSON. Also no keyboard/screen-reader story.

## B4. Dyer & Moore QNM-content site — https://bgp-qnm-fits.github.io/bgp_qnm_content/sim_0010.html

**What it does.** The PRL's living supplement: one page per simulation
(0001–0013, left-nav tree), each opening with a metadata table (ID, name,
q, spins, M_f, χ_f), the exact fit configuration (spherical harmonics in
fits, target harmonics, the full candidate-mode tuple list), then
templated figure sections — Mode Content (t0 bands, hatched retrograde),
Amplitude Stability (median + 90% band per harmonic), Fits+residuals,
Epsilon (posteriors vs NR star), even Power-Law-Tail corner plots and
alternative-model comparison panels. Sphinx/Alabaster, page source linked.

**Steal.** This is the closest existing artefact to our contract:
**paper↔figure linkage with config transparency**. Steal (a) the metadata
table per panel, (b) "poor fit times" grey shading as a first-class visual
device (our mismatch explorer should shade unsupported t0), (c) the
alternatives panel (same figure, B_i/B_ii/D mixing predictions side by
side) — our contested claims should get the same treatment, (d) per-page
source link.

**Avoid.** Figure walls without narrative glue; raw tuple dumps are
provenance, not pedagogy. We need the intuition layer on top.

## B5. blackhole.org Research Atlas — https://blackhole.org/research/binaries-radiation/ringdown-overtone-identifiability/

**What it does.** A long-form "research atlas" page (SXS-affiliated site)
structured as: dated evidence cutoff ("at 2026-08-20"), an assessment
table (Question status / Evidence status / Confidence / Domain / What
could change the conclusion), claim-by-claim tables ("supports / does not
establish"), strongest competing interpretations, counterexamples and
null results, an "entry project" box with a frozen, preregisterable
reproduction prescription, a research checklist, and a source-and-data map
linking every claim to exact public products (Zenodo DOIs, DCC ids).
On-page anchor nav, scrollable-table wrappers for small screens.

**Steal.** Almost everything about voice: (a) **dated, hedged assessment
tables** ("Supported — model-conditional") instead of binary claims;
(b) the three-level hierarchy (component needed → Kerr-consistent →
label stable) as a template for every contested panel; (c) "What would
change the assessment" — each tab gets one such box; (d) the entry-project
pattern = our "reproducible next computation" in A1–A7, verbatim in spirit.

**Avoid.** Dense academic prose with no interactive element; steal the
structure, keep our live charts.

## B6. LIGO GW250114 page — https://ligo.org/detections/gw250114-10-years-of-gravitational-wave-astronomy/

**What it does.** Event landing page: one-paragraph plain-language
summary, then a Publications & Documentation block (paper PDF, arXiv,
press release, science summary + PDF flyer), then a captioned media
gallery — signal-comparison plot (GW150914 vs GW250114, data vs GR curve),
infographic, factsheet, audio chirp comparison (plays at original pitch
and +30%), NR simulation movie with mode-separated ringdown ("First tone"
= 220, "Second tone" = 221, predicted 440 outline), ten-year discovery
chart. Every image carries an unusually specific caption with credits.

**Steal.** (a) **Mode-separated animation**: showing 220 and 221 as
separate visual channels is the single best intuition device for our
ringdown tab hero. (b) The audio comparison (original + pitch-shifted) —
our chirp track could offer the same courtesy copy. (c) Captions that
state what the reader is looking at *and* what was actually measured vs
predicted (their 440 caption: "predicted third tone … data place limits on").

**Avoid.** Gallery sprawl (13+ media blocks, several decorative); our
budget is one hero visual per tab, each earning its place.

## B7. GWOSC Event Portal — https://gwosc.org/eventapi/html/GWTC-5.0/GW250114_082203/v2/ (+ https://gwosc.org/eventportaldocs)

**What it does.** A data-first event page: version-aware (v1 discovery
paper vs v2 GWTC-5.0, both linked), IDs/GPS/UTC/GraceDB/GCN/Timeline/DOI
header block, per-detector strain cards with **Q-transform thumbnail
plots**, download tables (duration × sample rate × format), PE summaries
with 90% intervals, frame-channel provenance, and a JSON API view of the
same page. Portal docs explain versions, snapshots (Zenodo-archived),
and per-file technical details.

**Steal.** (a) The header block pattern: every panel on our site gets an
ID + version + provenance line ("BBH:0305 · h0305.npz · stage-1 fit ·
2026-12"). (b) Thumbnail-first data cards (small plot, big download
button) for the surrogates/catalogs tab. (c) Explicit versioning with old
versions still reachable — our "thesis (2022) vs now" framing needs both
versions visible, never overwritten.

**Avoid.** Portal density is for specialists; we keep the provenance
discipline, drop the table sprawl.

## B8. NASA Scientific Visualization Studio — https://svs.gsfc.nasa.gov/13197

**What it does.** Each visualisation is a durable record page: plain-
language description with physical scales spelled out ("orbital period
65 ms, ~15% c", "whole event <0.25 s"), full credits (visualizer,
scientist, producer, science writers), and a **download ladder** — every
asset at every resolution, including a text-on-screen version, SRT/VTT
captions, a complete transcript page, frame sets, and stills. Hyperwall
(.hwshow) variants included. "Please give credit as indicated" per item.

**Steal.** (a) The **asset ladder with transcripts/captions as standard**:
our GIFs/posters/shader need caption files and text descriptions by
default, not as afterthoughts (the contract's poster regeneration is the
local instance). (b) Scales-in-prose: every visual states its physical
scale in the caption. (c) Per-item credit lines.

**Avoid.** Download-page UX (a wall of 65 MB–45 GB files) — steal the
metadata discipline, keep our single right-sized asset per slot.

## B9. Einstein Online (MPG/AEI) — https://www.einstein-online.info/en/explandict/ringdown

**What it does.** A two-layer reference: a >400-entry hyperlinked
dictionary (every technical term links to its entry; "ringdown" and
"quasi-normal modes" are each a 2–3 sentence bell analogy) feeding
longer "Spotlights"/elementary-tour articles. AEI Hannover's news item
on GW190521 multimode spectroscopy (fetched via search) shows the same
house style: bell analogy → agnostic-search description → what was found
(two tones, 63 Hz/98 Hz) → no-hair statement → publication + supplementary
data link.

**Steal.** (a) The **inline glossary**: first use of every term
(overtone, QNEF, superrest, CCE) links to a one-paragraph definition —
cheap to implement, transformative for learners. (b) The bell analogy,
used consistently (LIGO, Einstein Online, and the Atlas all converge on
it) — our intuition layer should adopt the same metaphor so visitors
transfer between sources. (c) News-item structure (analogy → method →
numbers → paper+data) as the per-tab opener template.

**Avoid.** Static text only; no explorers. And bilingual maintenance cost
is real — we ship English only.

---

# PART C — Adaptation plan for OUR site

## C1. Tab navigation UX

- Role=tablist under hero/story, exactly per contract (IDs binding,
  keyboard arrows, aria-selected, redraw-after-visible for canvases).
- Add three borrowed elements:
  1. **Evidence-status chip per tab** (BHPT badges + Atlas assessment
     table): e.g. Ringdown "NR consensus · detector contested";
     Nonlinear "NR consensus · detector claimed 2026"; Detector
     "Supported, model-conditional (2026-08-20-style cutoff)". Chip text
     carries its own as-of date.
  2. **Provenance line per panel** (GWOSC header block): sim/code/data,
     stage, version. One line under every chart title.
  3. **"Open questions / what would change this"** footer box per tab
     (Atlas pattern), linking to the A-section next computations.
- Hash-deeplinkable tabs (`#panel-excitation` etc.) so paper links and
  citations land on the right panel — Dyer & Moore's per-simulation URL
  pattern, flattened to tabs.

## C2. Per-tab layout template (intuition → equations → evidence → papers → open questions)

Every panel follows the same five beats (contract order), with the
borrowed devices slotted in:

1. **Intuition** (≤120 words, bell analogy, Einstein-Online register):
   what is happening physically, with the physical scale stated
   (NASA-SVS style). First-use terms glossary-linked.
2. **Key equations** (2–4 only): the QNM sum, C=E·T factorisation,
   quadratic frequency ω_a+ω_b, Kerr f–τ map — typeset, numbered,
   one-line "read it as…" gloss each.
3. **Reproduced evidence** (the live chart(s) from contract data JSONs):
   metadata/provenance line on top (B4/B7), unsupported regions shaded
   grey (B4's "poor fit times"), matched-definition notes where the
   literature requires them (A5 lesson). Two-code agreement callouts
   where available (photon orbit, mixing).
4. **Key papers**: compact cards (B1 style) — authors, year, arXiv/DOI,
   one-sentence claim, "our reproduction: stage X, status" badge.
   Contested claims listed as *pairs* (claim + strongest counter),
   Atlas-style, never as singletons.
5. **Open questions**: 1–2 bullets + the reproducible next computation
   from Part A, stated as a frozen protocol (inputs, files, deliverable)
   in the Atlas "entry project" format.

Tab-specific first moves: `ringdown` opens with the mode-separated
animation idea (B6) as a poster-frame + caption; `excitation` opens with
Lo's paired ω/E selector pattern (B3) rebuilt on local JSON;
`surrogates` opens with GWOSC-style data cards (B7) for postmerger /
NRSur / SXS v3; `detector` opens with the Atlas assessment table
verbatim in structure; `binary` opens with the no-disk honesty caption
(contract) + chirp-track chart (A7.2).

## C3. Visual identity cues

- Dark "lab notebook" field-guide register (contract goal): near-black
  ground, one accent per tab used consistently for that tab's modes
  (e.g. 220 = cyan across every panel, 221 = amber, quadratics = magenta)
  — mode colours must never change meaning between tabs (B6's
  first-tone/second-tone device, systematised).
- Hairline rules + numbered sections (B4/B5) instead of card-soup;
  typography carries the hierarchy, colour carries physics only.
- Every figure: title stating the claim, provenance line, axis units in
  physical units *and* geometric units where both matter (M_f-scaled and
  Hz/ms for the detector tab), grey unsupported-region shading.
- Hero keeps the existing story; tabs are the field guide. No asset
  without a caption, transcript/description, or reduced-motion fallback
  (B8 ladder, right-sized).

## C4. Accessibility & performance rules (concrete)

- Tabs: full APG pattern (roving tabindex, ←/→/Home/End, aria-selected/
  controls/labelledby); charts redrawn after panel visible (contract),
  with an accompanying data table/`aria-describedby` summary per canvas.
- All animation: `prefers-reduced-motion` → poster frame + static
  caption; GIFs get text descriptions and a pause control; shader iframe
  lazy-loaded on first tab activation, never autoplayed silently.
- Colour: mode palette colourblind-checked (colour never the only
  channel — line style/marker varies too); contrast ≥4.5:1 for body text;
  focus-visible outlines on every interactive element; scrollable-table
  wrappers on small screens (B5 pattern) with visible scroll hints.
- Performance: local JSON only (no CDN charts — B3's warning); canvas
  charts over WebGL except the binary shader; binary assets (GIF/video)
  poster-first, media fetched on demand; total initial payload target
  <1 MB excl. shader; `qnm`/surrogate data precomputed to the contract
  schemas, never computed client-side.
- Provenance/perf footnote per tab (B2 lesson): data version + generator
  script path printed in the panel footer, so a reader can rerun exactly
  what they see.

## C5. Top-5 steal-able patterns (summary)

1. **Dated assessment tables with "what would change the conclusion"**
   (blackhole.org Atlas) — the honest-contested-claims device.
2. **Per-panel metadata + config transparency** (Dyer & Moore site;
   GWOSC header block) — sim/code/version on every chart.
3. **Paired ω/E selector explorer** (Lo et al.) — one selector driving
   two linked plots; reuse for C=E·T.
4. **Mode-separated media with measured-vs-predicted captions**
   (LIGO GW250114 page) — 220/221 as separate visual channels.
5. **Card catalogue with status badges + copy-paste run commands**
   (BHPT Toolkit) — papers/tools as installable, versioned cards.

*End of report. Only this file was written, per the contract's ownership
rule for the research agent.*
