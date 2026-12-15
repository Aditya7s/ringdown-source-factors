# P5 — BMS frames & CCE effects on ringdown fits (SXS:BBH:0305)

**Paper:** L. Magaña Zertuche et al., “High Precision Ringdown Modeling:
Multimode Fits and BMS Frames”, arXiv:2110.15922, *Phys. Rev. D* **105**, 104015 (2022).
Local PDF: `references/papers/2110.15922_High_Precision_Ringdown_Modeling_Multimode_Fits_and_BMS_Frames.pdf` (19 pp., text extracted with PyMuPDF in WSL).

**Task:** (1) inventory what the local BBH:0305 v3 `ExtraWaveforms.h5` and v2
Lev6 file actually contain (CCE or extrapolated?); (2) audit ExtCCE public
availability for BBH:0305 with exact access paths/sizes, download CCE if a
single file ≤50 MB is straightforward, and refit the stage-1 N=7 (2,2) scan
on CCE; (3) relate the paper’s frame/memory improvement factors to our
already-measured memory-offset effect (docs/03b/03c) without inventing
numbers; (4) if BBH:0305 has no public ExtCCE counterpart, identify the
closest public CCE sim as future work.

**Status: PARTIAL (quantitative CCE comparison obtained; see §6 for what is
and is not reproduced).** The v3/v2 inventories and the ExtCCE audit are
complete and verified on disk / live pages. A genuine CCE waveform for
BBH:0305 itself was obtained per-file (≤50 MB) from the CaltechDATA
“SXS BBH CCE Catalog” `GW150914.zip` container (Lev6, R=267) and refit with
stage-1 conventions (§5). A true superrest-frame mapping was additionally
completed with `scri` on a coarsened time grid (§5.3; the dense-grid
attempt timed out and is documented there).
What was **not** reproduced: the paper’s all-mode (100-mode, all-angles)
mismatches — our fits are (2,2)-only, exactly the subset the paper itself
says is “only slightly impacted” by frame fixing (see §4).

Environment: WSL `ringdown-review` venv (Python 3.12.3, sxs 2026.0.8) for
inventory/scans; WSL `bbh-simulation` venv (scri 2024.0.14, qnmfits 2025.3.1,
sxs 2025.0.23) for the superrest step. `SXSCONFIGDIR=/home/adi/astroproject/reproduce/.sxs-cache`
(config dir; note `sxs.sxs_directory("cache")` is `/home/adi/.cache/sxs` on
this machine — both locations were searched).

---

## 1. What Magaña Zertuche et al. (2022) claim [Lit — verified from local PDF text]

Headline numbers (abstract, p.1, and §§III–IV, conclusion p.16–17):

| Claim | Paper value | Context (essential qualifier) |
|---|---|---|
| All-mode strain mismatch, multimode vs (2,±2,n)-only | improves by **~10⁵** | 100-mode greedy model vs (2,±2) modes only; all angles (Figs.4,10) |
| All-mode strain mismatch, CCE mapped to **super rest frame** vs BMS frame not fixed | improves by **~10⁵** (avg.) | Fig.10 top; start time = peak of ‖news‖; 100 modes |
| Same, in **news** domain | improves by **factor ~4** (avg.) | Fig.10 bottom — no memory in news, gain is from reduced supertranslation mode-mixing |
| CCE superrest vs publicly-available **extrapolated** waveforms | **~4× better** on average | Abstract; Fig.10 bars (EXT vs CCE-super-rest) |
| Remnant (M_f,χ_f) recovery ε | >½ order of magnitude better with 40 modes vs (2,2) 7 overtones | Eq.(31), 86-sim NRHyb surrogate test (Fig.5) |
| (2,2)-only fits from extrapolated waveforms | **“only slightly impacted”** by superrest mapping | Conclusion, p.17 — verbatim |

Mechanism (Sec.II.B, Eqs.9–15, Fig.6): the QNM ansatz satisfies
lim_{u→+∞} h_Q^{ℓm}(u)=0, but a waveform carrying displacement memory
settles to a non-zero constant Δh = h(+∞)−h(−∞). The mismatch is a
**BMS-frame** statement, not merely a constant subtraction: a
supertranslation u′=u−α(θ,φ) changes the strain by
h′ = h − ð̄²α − α∂_u h + ½α²∂_u²h − … (their Eq.11), i.e. an
angle-dependent constant **plus mode-mixing** through the time-derivative
terms. Mapping to the super rest frame (Moreschi supermomentum → 0 at
late time; simultaneously CoM frame + remnant spin on +z) removes both.
Fig.6 (BBH:0305 (2,0) mode) is the pictorial proof: CoM-frame CCE decays to
a non-zero offset, superrest CCE decays to zero, and a constant-subtracted
CoM curve (red) is still far worse than the true superrest curve *because
of the mode-mixing* — constant subtraction ≠ supertranslation.
Fig.11: modes most affected in strain are (2,±2), (3,±2) and m=0 modes
((3,±2) via Y₂₀×Y₂,±₂ mixing from the dominant α₂₀ supertranslation);
in news, (3,±2),(4,±2),(2,±1). They also note (2,±2) CCE modes carry an
“unexpected initial offset due to transient effects arising in the CCE
evolution” (p.15) — this matters quantitatively in §5 below.

Simulations (Table I): the 13 public ExtCCE sims (q1/q4 families) **plus
SXS:BBH:0305 (GW150914), q=1.221, χ_A=(0,0,0.330), χ_B=(0,0,−0.440)** as the
in-depth case. The second column of their Table I is the preferred CCE
worldtube radius R (267 for 0305; e.g. 235/222/223/237 for q4_nospin/
aligned/antialigned/precessing — matching the `preferred_R` values in
qnmfits’ cce-catalog.json, §3). Fig.9 is the (2,2)-only comparison
(EXT curves from Giesler/Cook vs CCE-superrest solid curves) and explains
the Giesler-vs-Cook difference to *our* docs/03a–03c problem: Giesler
subtracted their waveform’s final value ad hoc; Cook did not.

Stage-3.8 context (repo): NRSur3dq8_RD (2408.05300) is built on CCE
superrest-frame waveforms — i.e. the surrogate in stage 3.8 already
inherits this frame choice, unlike our stage-1 extrapolated fits.

## 2. Local file inventories (verified on disk, this run)

Reproduction: `python bms_cce_check.py` (ringdown-review venv) →
`results/inventory.{json,txt}`, `v3_files.csv`, `v2_file_inventory.csv`,
`extra_waveforms_inventory.csv`, `extra_waveforms_json_summary.json`.

### 2.1 SXS v3.0.0 BBH:0305 Lev6 (`sxs.load("SXS:BBH:0305")`, tag v3.0.0)

`sim.files` has 42 entries (Lev0–Lev6 × 6 files each). Lev6:

| File | Bytes | md5 |
|---|---|---|
| `Lev6:Strain_N2.h5` | 1,793,186 | 14922ac28898967cfe56ffc769738488 |
| `Lev6:ExtraWaveforms.h5` | **16,673,898** | fcc563529f8aced120a29575f353bf49 |
| `Lev6:ExtraWaveforms.json` | 17,442 | 62cfada4240855619f2b2339123af01f |
| `Lev6:Horizons.h5` | 1,483,971 | 13a181e9d1c87478c4a1be76c5c5d546 |
| `Lev6:Strain_N2.json` / `Lev6:metadata.json` | 2,229 / 3,341 | (in v3_files.csv) |

Download (one file, ≤50 MB): `Lev6:ExtraWaveforms.h5` was fetched via the
`sxs` API (`sim.psi4` load path) from
`https://data.caltech.edu/api/records/zggft-s0306/files/Lev6%3AExtraWaveforms.h5/content`
and cached at `/home/adi/.cache/sxs/SXS:BBH:0305v3.0/Lev6:ExtraWaveforms.h5`
(md5 matches catalog ✓). It is **not** copied into this repo (manifest in
`results/cce_file_manifest.csv` style recording is in inventory.json).

**Contents verdict — extrapolated family only, no CCE, no finite-radii raw
data.** Raw h5py listing (v3 opaque `rotating_paired_diff_multishuffle_bzip2`
format; must be read via `sxs`, not raw h5py):

```
Psi4_N2.dir/data    Psi4_N3.dir/data    Psi4_N4.dir/data    Psi4_Outer.dir/data
Strain_N3.dir/data  Strain_N4.dir/data  Strain_Outer.dir/data
```
(7 groups, each ℓ∈[2,8], n_times=13869 in file attrs.) The `.json` sidecar
describes every group identically in structure: `data_type` ∈ {h, psi4},
spin_weight −2, r/m scaled out, and `modifications` =
{`extrapolate` over 24 CoordRadii 0100…0600, `transform`
(space_translation=[−0.001489724217237899, −0.04668056173259883,
3.048249267326582e-06], boost_velocity=[1.7124351276461603e-07,
8.408910854700792e-06, −2.2442897815766663e-08]), `add_memory`
(integration_start_time=1375.5), `truncate` tol=1e-10} — **the same
CoM transform and memory-addition as `Strain_N2.h5`**. So
`ExtraWaveforms.h5` = {Strain, Ψ4} × {N3, N4, Outer} plus Ψ4_N2
(Strain_N2 lives in its own file). There is no Bondi/CCE group, no
worldtube radius label, and no finite-radii dataset in the v3 Lev6 record.
(Consistent with `Simulation_v3` source: non-default extrapolation and
Ψ4 are loaded from `ExtraWaveforms`.)

### 2.2 Thesis-era v2 Lev6 (D: copy)

`D:\Adi ASUS PC Files\…\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5`
(76,649,191 B; WSL `/mnt/d/…`). Top level (317 entries total):
`Extrapolated_N2.dir`, `Extrapolated_N3.dir`, `Extrapolated_N4.dir`,
`OutermostExtraction.dir` (each: `Y_l{L}_m{M}.dat` (13869,3) float64,
ℓ=2..8, + `History.txt`), and `VersionHist.ver`. **No CCE group, no
FiniteRadii groups in this file.** All four strain groups carry identical
CoM attrs: space_translation=[−1.57648855e-04, −3.81182374e-02,
3.21417134e-06], boost_velocity=[−3.81713812e-07, 5.07850704e-06,
−2.25136206e-08] (`results/v2_file_inventory.csv`).

CoM comparison (task step 3 input): v3 vs v2 space translations differ
mainly in y: −0.04668 (v3) vs −0.03812 (v2) — i.e. the v3 re-correction
moved the origin by ~0.0086M more in y; boosts agree to ~1e-5. Both files
are already CoM-corrected (ℓ=1 supertranslation subgroup); neither is in
the superrest frame (ℓ≥2 supertranslations + memory treatment differ:
v2 has no memory, v3 has Mitman-style memory *added*).

## 3. ExtCCE availability audit for BBH:0305

Three distinct public routes exist; they must not be conflated.
(`results/extcce_catalog_audit.csv` = the 13-sim table.)

**(a) Old Ext-CCE catalog page** —
https://data.black-holes.org/waveforms/extcce_catalog.html (fetched; now
carries “Deprecated: … visit the new catalog page”). Lists **exactly 13**
sims, `SXS:BBH_ExtCCE:0001`…`0013` (q1_nospin … q4_precessing; q∈{1,4}
only), each linked to a Zenodo DOI (10.5281/zenodo.4734835 … 4735477).
**BBH:0305 is not listed; no GW150914 entry exists on this page.**
Page documentation (fetched): RPXM/scri compression; CCE worldtubes at
4 radii, “second smallest radius recommended” (best Bianchi identities);
extrapolated companions also provided with memory added (Mitman+ 2021)
and CoM correction (Woodford+ 2019); optimal extrapolated h order N=5.

**(b) Zenodo ExtCCE records v2 (2024-03-05)** — e.g.
https://zenodo.org/records/10783245 (ExtCCE:0001, concept DOI
10.5281/zenodo.4734835). Per-sim file lists are segmented (Lev3/4/5 ×
radii × {rhOverM, rMPsi4, r2Psi3, r3Psi2OverM, r4Psi1OverM2, r5Psi0OverM3,
r2News} × {_BondiCce_R####, _BondiCce_R####_CoM, _Extrapolated_N#_CoM…}),
individual `.h5` files ~2–18 MB (record total ~1.3 GB for 0001).
qnmfits’ loader (`qnmfits/cce.py` + `data/cce-catalog.json`, fetched from
GitHub main) downloads exactly: Lev5 (default), preferred radius R,
the 6 BondiCce files + jsons, via
`https://zenodo.org/records/<id>/files/Lev5:<type>_BondiCce_R<R:04d>.h5?download=1`,
then `scri.SpEC.create_abd_from_h5(file_format='RPDMB', …)`.
Its catalog JSON contains **only 0001–0013** (preferred_R:
292,261,250,236,274,273,270,305,270,235,222,223,237).
`qnmfits.cce.load(305)` therefore has no catalog entry to download —
there is no `SXS:BBH_ExtCCE:0305` Zenodo record in this system.
(A Zenodo API search for “BBH_ExtCCE” returned no 0305 record; the
main-catalog record 13182440 “SXS:BBH:0305” is the extrapolated v3 record
of §2.1, not CCE.)

**(c) CaltechDATA “SXS BBH CCE Catalog”** (Mitman, 2022-07-20,
DOI 10.22002/D1.20236, record `dg36q-8nm21`; API metadata fetched):
14 zip files, 18.9 GB total — the 13 ExtCCE families as
`bbh_q1_*.zip`/`bbh_q4_*.zip` (~0.94–1.88 GB each) **plus `GW150914.zip`
(1,341,878,760 B, md5 f9b9b8b2c869e7f657dae8cc4a25a4be)**.
The CaltechDATA **zip-container preview** for `GW150914.zip` (fetched)
lists its contents and exposes per-file download URLs, e.g.
`https://data.caltech.edu/api/records/dg36q-8nm21/files/GW150914.zip/container/GW150914/Lev6/bondi_cce/rhOverM_BondiCce_R0267.h5`
(15.6 MB displayed; exact 15,643,412 B). Structure:
`GW150914/Lev{5,6}/bondi_cce/{rhOverM,rMPsi4,r2Psi3,r3Psi2OverM,
r4Psi1OverM2,r5Psi0OverM3,r2News}_BondiCce_R{0100,0267,0433,0600}.h5`
(+ Horizons, metadata.txt/json). R=267 is the second-smallest worldtube
and matches 2110.15922 Table I for 0305 (§1) — this is the CCE waveform
behind the paper’s GW150914 figures (same group/authors; the paper’s
extrapolated comparison is the public catalog waveform).

Corroboration that a 0305 CCE waveform exists but was not on the public
ExtCCE website: Gao et al. (2502.15921, §II.F, local PDF) — “we
investigated a CCE waveform that corresponds to the GW150914 event and
is mapped to the super rest frame. We labeled this simulation as
SXS:BBH ExtCCE:0305 by following the naming convention in [58],
although this simulation is not available on that public website yet.
The remnant parameters … are {0.9520177, 0.6920851}” (Bondi remnant;
cf. catalog 0.9520329/0.6920852). And Scheel et al. 2025 (SXS v3 paper)
announce a future full-catalog CCE release (“in the near term we will
release a catalog of all of the simulations presented here, but using
CCE”) — not yet the v3.0.0 files inventoried in §2.

**Verdict for step 2/4:** BBH:0305 has **no entry in the public ExtCCE
catalog (a/b)**, but its CCE waveform **is public per-file via (c)**,
inside `GW150914.zip`, Lev5/Lev6 × 4 worldtubes. That route satisfies
the ≤50 MB single-file rule for the strain file (and each Weyl file).

## 4. Frame effects: paper factors vs our measured memory effect (step 3, no invented numbers)

Three different “frame” operations must be kept apart:

1. **CoM correction** (ℓ=1 supertranslations + boost): already applied in
   both v2 (_CoM file, §2.2) and v3 (sidecar transform, §2.1). Values in
   §2. Numbers above. This fixes the Poincaré frame only.
2. **Memory addition/removal** (v3 `add_memory` / `remove_memory`):
   extrapolated strain does not naturally contain displacement memory;
   v3 adds it via BMS balance laws (integration start = relaxation
   1375.5 in v3 coordinates). In (2,2) for BBH:0305 this is the constant
   offset measured in docs/03b: removed component = exactly constant
   1.178×10⁻⁴ for t_rel>60M; raw late |mean| 1.30×10⁻⁴ vs nomem 1.55×10⁻⁵.
   In (2,0) it is ~0.08 (600× larger; docs/03a §4: h₂₀ settles ≈0.0802).
3. **Supertranslation to superrest** (2110.15922): angle-dependent
   u-shift + ð̄²α constant + mode-mixing (Eq.11). Removes the memory
   *offset in the superrest sense* (strain →0 at ℐ⁺) and the mixing,
   for **all modes simultaneously**. It is not equivalent to (2), and
   not equivalent to subtracting a constant from one mode (Fig.6).

Our measured (2,2)-only effect (docs/03b, recomputed in §5):
memory removal lowers the t₀=60M, N=7 mismatch ×37.5 in their alignment
(×36.9 in this run’s own-peak alignment, §5) and the t₀=0 mismatch only
×2.1 — because a fixed absolute offset is negligible against the signal
early and dominates as the window [t₀,90M] shrinks and the signal decays
(docs/03c mechanism, M≈½(d/σ)²). The residual nomem offset
|d|≈2.2×10⁻⁵ (common to v2 and nomem-v3, docs/03c §4e) is a separate,
smaller floor.

Comparison to the paper, carefully:
- The paper’s **~10⁵** is an **all-mode, all-angles strain mismatch**
  (100 modes, start at news peak) for CCE-superrest vs CCE-unfixed.
  Our ×37 is a **(2,2)-only, fixed-end-window mismatch at late t₀** for
  extrapolated-v3 memory-added vs memory-removed. Different numerator,
  different denominator, different waveform family. They are the same
  *mechanism* (a QNM sum →0 cannot fit a non-zero late constant; Eq.9)
  at vastly different amplitudes because all-mode strain includes (2,0)
  memory ~0.08 vs (2,2) memory ~10⁻⁴. **Neither number predicts the
  other; they are not additive.**
- The paper’s **~4×** (CCE-superrest vs extrapolated, all-mode) and its
  conclusion that (2,2)-only extrapolated fits are “only slightly
  impacted” by frame fixing are the relevant calibrations for our
  stage-1 (2,2) scan: expect frame/extraction changes at the
  factor-few level for early t₀, growing at late t₀ only through the
  fixed-offset/shrinking-window amplifier — which is exactly what §5
  measures (including the much larger raw-CCE offset, a CCE-frame
  artefact the paper flags for (2,±2), §1).

## 5. Quantitative CCE comparison (this run)

Files downloaded (each ≤50 MB; cache dir outside repo,
`/home/adi/astroproject/reproduce/.sxs-cache/cce-gw150914-lev6-r0267/`):
Lev6 R0267 `rhOverM_BondiCce_R0267.h5` (15,643,412 B,
md5 519cab44dce7d39f5eea55a486c94949 — matches its sidecar validation
md5sum ✓; sidecar: `rotating_paired_xor_multishuffle_bzip2`, data_type h,
spin −2, ℓ∈[0,8], m/r scaled out, n_times=148554, modifications =
{truncate 1e-10} only — **no CoM transform, no add_memory listed**) plus
`metadata.txt/.json` (simulation_name
`BBH_SKS_d14.3_q1.22_sA_0_0_0.330_sB_0_0_-0.440/Lev6`, alternative_names
∋ SXS:BBH:0305, remnant 0.952032939704 / 0.692085186818,
relaxation_time=540.0 in this metadata vintage — cf. v3 catalog field
1375.5, §2; reference eccentricity 0.0008382). For the superrest attempt
the five Lev6 R0267 Weyl files were also fetched (rMPsi4 29.1 MB,
r2Psi3 21.6 MB, r3Psi2OverM 16.6 MB, r4Psi1OverM2 27.8 MB,
r5Psi0OverM3 28.5 MB displayed sizes; exact bytes+md5 in
`results/cce_file_manifest.csv`). Full manifest + URLs:
`results/cce_file_manifest.csv`.

Loading: `sxs.load(<rhOverM path>)` (ringdown venv) → WaveformModes
t∈[−267.000, 4188.818], 148554 times, data (148554, 81), ℓ∈[0,8],
index(2,2)=8. Own-peak alignment: raw t_peak=3697.9437 (cf. extrapolated
v3 3692.6469; +5.30M), peak |h₂₂|=0.407035 (cf. EXT 0.389289, +4.6%),
peak phase +77.76° (cf. EXT −25.75°; absolute phase/sign conventions
differ — fits absorb per-mode complex amplitude, direct EXT–CCE phase
comparison needs an explicit alignment, done only as a diagnostic in
the earlier probe, not used for mismatches).

### 5.1 Late-time offsets (the frame signature)

| Dataset (2,2) | bin 60–90M \|mean\| | bin 200–400M \|mean\| | RMS 200–400M |
|---|---|---|---|
| EXT v3 raw | (docs03b: offset 1.33e-4 late) | — | — |
| EXT v3 nomem | ~1.5e-5 level (docs03b) | — | — |
| **CCE raw** | **3.059e-02** | **3.013e-02** | **3.013e-02** (= pure constant) |
| CCE raw (2,0) | 8.545e-02 (real) | 8.546e-02 | 8.546e-02 |

CCE (2,2) late constant = (−4.262e-03 + 2.982e-02j), |·|=0.03013 —
≈230× the EXT-v3 memory offset and 7.4% of peak. This is **not** physical
(2,2) memory (EXT memory in (2,2) is ~10⁻⁴); it is the CCE/BMS-frame
offset the paper warns about for (2,±2). CCE (2,0) late 0.08547 vs EXT
v3 (2,0) ≈0.0802: the physical memory agrees to ~7% (different frames/
extractions), as expected.

### 5.2 Stage-1 (2,2) refits (omegas `qnm_omegas_0305.csv`, window [t₀,90M])

Full scans: `results/mismatch_scan_<dataset>.csv`; exact fits:
`results/mismatch_exact.csv`; figure: `results/mismatch_comparison.png`.
Nomem EXT here is re-aligned on its own peak (docs/03b used the raw
grid/raw-peak origin; the 60M values differ by 1.7%: 2.159e-05 here vs
2.123e-05 in 03b — alignment convention only).

Exact-t₀ mismatches, N=7 (window [t₀,90]M):

| Dataset | t₀=0 | t₀=30 | t₀=60 |
|---|---|---|---|
| EXT v3 raw (memory in) | 6.73e-07 | 1.31e-05 | 7.96e-04 |
| EXT v3 memory-removed | 3.20e-07 | 4.82e-07 | 2.16e-05 |
| **CCE raw (arbitrary BMS frame)** | **1.17e-02** | **1.91e-01** | **3.43e-01** |
| CCE raw + fitted constant d | 1.70e-05 | 1.67e-07 | 8.92e-10 |
| CCE − late constant (t>300M mean) | 1.77e-05 | 3.14e-07 | 2.76e-06 |
| CCE `remove_memory(540)` | 1.18e-02 | 1.92e-01 | 3.43e-01 |
| **CCE superrest-frame (scri, §5.3)** | **2.27e-07** | **3.34e-07** | **6.29e-06** |

(N=0 exact values in the CSV; e.g. CCE+d N=0 at 60M: 3.46e-08.)

Reading, with the paper’s Fig.6/8–9 in mind:
- Raw CCE in its native frame is **catastrophically** worse than EXT for
  (2,2) ringdown fitting (×1.7e4 at t₀=0, ×430 at 60M vs EXT raw) —
  entirely the 0.0301 constant that no QNM sum can fit. This is the
  (2,2) manifestation of the paper’s “wrong BMS frame” problem, amplified
  for CCE by the transient (2,±2) offset.
- Removing that one constant (per-window fit d, |d|=0.02984–0.03012,
  stable across t₀=0–60M, or fixed late-constant subtraction) collapses
  CCE (2,2) to the EXT-nomem ballpark late (even below it at 60M:
  8.9e-10 with per-window d overfits a pure-fundamental+constant window —
  do not read physics into that digit; const-subtracted 2.76e-06 is the
  honest fixed-prescription number, 7.8× below EXT-nomem at 60M).
- At **t₀=0** the constant does not fully cure CCE: CCE+d / const-sub
  N=7 = 1.7e-05 vs EXT-nomem 3.2e-07 (**~53× worse**). The residual is
  what a constant cannot represent: supertranslation mode-mixing /
  angle-dependent time shift and early CCE transients. This is
  precisely the paper’s Fig.6 lesson (superrest ≫ constant subtraction),
  now measured in (2,2) at t₀=0. The true superrest test is §5.3.
- `remove_memory` on CCE (sxs, integration_start_time=540.0 from the
  CCE metadata.txt relaxation_time; ran in 137 s despite ℓ_min=0):
  (2,0) late mean collapses 0.08547 → 0.00407 (balance-law memory
  removed, ~95%), but (2,2) late mean is **unchanged** 0.03013 → 0.03025
  and the mismatches are identical to raw CCE (above). Memory removal
  ≠ BMS frame fixing — measured, not just argued. (The remaining
  (2,0) 0.00407 after removal vs superrest 1.4e-06 also shows the
  balance-law removal is not the superrest map.)
- True superrest mapping (§5.3) at t₀=0 beats constant subtraction by
  ×78 — the paper’s Fig.6 mode-mixing point, measured in (2,2).

### 5.3 Superrest-frame CCE (scri mapping)

Procedure (qnmfits README recipe, scri 2024.0.14 in bbh-simulation venv):
build ABD from the six Lev6 R0267 files with
`scri.SpEC.create_abd_from_h5(file_format='RPXMB', …)` (RPXMB = the
sidecars’ `rotating_paired_xor_multishuffle_bzip2`; first attempt failed
only because sidecars must be named `<file>.json` not `<file>.h5.json` —
renamed, then loaded OK, 148554 times, scri trims h to ℓ∈[2,8]);
shift t to peak-|h₂₂| (qnmfits window step), interpolate to t>−100M
(23,702 times), `abd.map_to_superrest_frame(t_0=300)` (= qnmfits
`utils.to_superrest_frame(abd, t0=300)` without its pickle cache).
Result saved as `cce_superrest_h22_h20.npz` in the CCE cache dir and
scanned by `bms_cce_check.py` under the name `cce_superrest`
(own-peak re-aligned; shift documented in inventory.json).

Dense-grid attempt (23,702 windowed times, dt≈0.031M): **timed out** —
killed after >28 min wall-time / 39 min CPU (RSS up to ~27 GB), no
completion. Coarse-grid attempt (uniform dt=0.5M, 1,180 times over
[−100,490]M in peak-shifted coordinates; still >20 samples per QNM
period): ABD load 58 s, interpolate 11 s, mapping **253 s**, total 322 s.
Frame-finding on a coarsened grid determines the same BMS transformation
(α, rotation, boost are time-independent); the output modes are on the
coarse grid, which is the documented caveat for the scan below
(stage-1 EXT data themselves have dt≈0.3–0.9M near peak).

Mapping result (scri `print_conv`, transformation saved in the CCE cache
`superrest_transformation.txt`): relative errors reached CoM 7.44e-03
(max iterations — the one quantity that did **not** meet the 1e-12
tolerance), rotation 1.85e-09, supermomentum/supertranslation 1.72e-08.
Supertranslation α (ℓ≤2 coefficients, scri ordering): dominant
α₂₀=0.017446 (real), ℓ=1 components |(0.01319, 0.02701j)|-scale,
ℓ=2,m=±2 ~6e-03; boost_velocity=[−2.785e-04, −2.998e-04, −2.23e-08];
frame rotation ≈ identity (quaternion ≈1+1.8e-08 i+3.8e-08 j) — the
remnant spin was already on +z, as expected for this aligned-spin sim.

Frame effect on the waveform (peak-shifted coordinates, t>300M late):
(2,2) mean 0.03013 → **5.9e-07** (RMS 2.67e-06), (2,0) mean
0.08547 → **1.39e-06** — i.e. the supertranslation removes ~5×10⁴ of
the late offset in *every* mode simultaneously, including physical
memory (which does not vanish in the CoM frame). Superrest (2,2) peak:
|h|=0.389211 at t=+5.5M (shifted coords; own-peak scan alignment absorbs
this), phase −28.39° — cf. EXT v3 peak 0.389289, −25.75°: after proper
frame fixing, CCE and EXT (2,2) peaks agree to 0.02% in amplitude.

Superrest (2,2) refits (table in §5.2; N=0 rows in the CSV):
N=7: 2.27e-07 (t₀=0), 3.34e-07 (30), 6.29e-06 (60);
N=0: 0.1808, 2.41e-05, 1.44e-05.
Versus EXT-nomem: superrest is better by ×1.41 (t₀=0), ×1.44 (30),
×3.43 (60) at N=7 — i.e. (2,2)-only EXT-nomem and CCE-superrest agree
within a factor ≲3.5, consistent with the paper’s “(2,2) extrapolated
only slightly impacted” (all-mode ~4× CCE-vs-EXT is a different
statistic). Versus raw CCE the same-t₀ gains are ×5.2e4 / ×5.7e5 /
×5.5e4 — numerically near the paper’s ~10⁵, but **not the same
quantity** (single-mode (2,2) with a huge CCE-frame offset vs all-mode
strain); do not conflate. Versus constant-subtracted CCE: superrest
wins ×78 at t₀=0 (mode-mixing matters early), ties at 30M, and loses
×2.3 at 60M (late window = fundamental+constant, where per-window
constant fitting overfits; superrest retains a ~few×10⁻⁶ floor from
the coarse mapping / CoM rel-err 7.4e-03 / tail — see inventory bins:
superrest (2,2) 200–400M own-peak |mean|=3.49e-06, RMS=4.29e-06).

## 6. Status and precise blockers

**PARTIAL.** Reproduced/verified:
- 2110.15922 headline mechanisms in our (2,2) subset: BMS/memory offset
  cannot be fit by QNMs (Eq.9 ↔ docs03b mechanism); constant subtraction
  helps late but not early (Fig.6 analogue measured, §5.2); CCE-superrest
  vs EXT (2,2) comparison attempted directly (§5.3).
- ExtCCE public availability for BBH:0305: **absent from the ExtCCE
  catalog (0001–0013 only)**, but **present per-file in CaltechDATA
  `GW150914.zip`** (Lev6 R0267 = Table-I preferred radius), downloaded
  and refit here.

Not reproduced (precise blockers, not vague “unavailable”):
- All-mode/100-mode mismatches (paper Figs.4,10,11): requires
  multimode greedy fitting over all angles with spherical–spheroidal
  mixing — a different code (qnmfits `fit` with 100 QNMs) and a
  superrest ABD for all modes. Our (2,2)-only scans cannot validate
  the ~10⁵ all-mode factor; §4 explains why our ×37 (EXT memory) and
  the CCE raw→const factors must not be compared to it numerically.
- A superrest mapping for the *extrapolated* v3 waveform (2110 Fig.10
  EXT bar is the pre-memory public extrapolated waveform mapped only by
  CoM; the paper’s EXT-vs-CCE-superrest ~4× is all-mode). We map CCE→
  superrest (§5.3); EXT stays CoM+memory-removed (the stage-1 analogue).
- Dense-grid (dt=0.031M) superrest mapping: timed out in this
  environment (>28 min wall, killed — §5.3). The coarse-grid (dt=0.5M)
  mapping used for §5.3 is the documented substitute; a production
  dense mapping should be run offline with the same recipe
  (`--make-superrest` in `bms_cce_check.py`, bbh-simulation venv).
  `sxs remove_memory` on CCE was run and **fails as a frame fix**
  (§5.2: (2,2) offset unchanged) — that is a result, not a blocker.

Access recipe for a future full reproduction (exact URLs, all ≤50 MB
per file except the zip containers themselves):
```
CaltechDATA record dg36q-8nm21, GW150914.zip container:
  https://data.caltech.edu/api/records/dg36q-8nm21/files/GW150914.zip/container/GW150914/Lev6/bondi_cce/<file>
  Lev6 (preferred) or Lev5; radii R0100/R0267/R0433/R0600, use R0267.
EXT v3:  sxs.load("SXS:BBH:0305v3.0/Lev6")  (Strain_N2 default;
         Strain_N3/N4/Outer + all Psi4 in Lev6:ExtraWaveforms.h5)
Superrest: scri ABD (RPXMB) -> map_to_superrest_frame(t_0=300M after peak)
           [bbh-simulation venv; qnmfits.utils.to_superrest_frame equivalent]
```

## 7. Closest public ExtCCE sim to BBH:0305 (future work; not downloaded here)

No public ExtCCE sim has q≈1.22 (all q=1 or 4; §3a). By remnant
(ringdown frequencies depend only on M_f,χ_f), the closest are the
q=1 non-precessing cluster with χ_f≈0.685–0.686 (vs 0305:
M_f=0.952033, χ_f=0.692085):

| ID | alt name | q | χ₁z,χ₂z | M_f | χ_f | source |
|---|---|---|---|---|---|---|
| **SXS:BBH_ExtCCE:0001** | q1_nospin | 1.0 | 0, 0 | **0.951619189699** | **0.686441922817** | Zenodo 10783245 Lev5/metadata.json (fetched) |
| SXS:BBH_ExtCCE:0005 | q1_antialigned_chi0_2 | 1.0 | +0.2,−0.2 | 0.951587720863 | 0.686299702021 | Zenodo 10783547 Lev5/metadata.json (fetched) |

0001 is the nomination (closest χ_f; Δχ_f=−0.00564, ΔM_f/M_f=−0.043%):
its Lev5 preferred-radius files are segmented Zenodo downloads
(R=292; e.g. Lev5 rhOverM_BondiCce_R0292 files are a few MB each in the
v2 record listing) loadable with the identical qnmfits `cce.load(1)` +
superrest recipe — **not downloaded in this task** (per instructions;
BBH:0305’s own CCE via route (c) superseded the need). 0005 is the
closest spin-configuration analogue (antialigned pair, χ_eff=0 vs
0305 χ_eff=−0.0166) if progenitor fidelity matters more than remnant
proximity. Either would test the superrest pipeline on a *catalog*
ExtCCE sim where EXT companions are also published — a clean
Fig.10-style EXT-vs-CCE-superrest check that BBH:0305 (no catalog
ExtCCE entry) cannot provide.

## 8. Outputs in this folder

| File | Contents |
|---|---|
| `bms_cce_check.py` | runnable inventory + scans (+ optional downloads/superrest/remove_memory-on-CCE) |
| `results/inventory.{json,txt}` | full machine/human inventory incl. errors={} |
| `results/v3_files.csv` | all 42 v3 BBH:0305 files (size/md5/link) |
| `results/extra_waveforms_inventory.csv` + `extra_waveforms_json_summary.json` | ExtraWaveforms.h5 groups + sidecar modifications per group |
| `results/v2_file_inventory.csv` | every entry of the v2 Lev6 file |
| `results/extcce_catalog_audit.csv` | 13-sim ExtCCE table (progenitor, DOIs, preferred_R, verified remnants for 0001/0005) |
| `results/cce_file_manifest.csv` | downloaded CCE files (bytes/md5/URL/sidecar match) |
| `results/mismatch_scan_*.csv` | stage-1 scans per dataset (N=0..7 × 50 t₀) |
| `results/mismatch_exact.csv` | exact t₀=0/30/60 fits (+CCE +d variant) |
| `results/mismatch_comparison.png` | overlay log plot (N=7 curves) |

Re-run:
```bash
wsl -d Ubuntu -- /home/adi/astroproject/ringdown-review/.venv/bin/python \
  /mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/reproduction/05_more_papers/05_bms_cce_frames/bms_cce_check.py
# superrest (bbh-simulation venv, scri+qnmfits), then rerun the line above:
wsl -d Ubuntu -- /home/adi/google-antigravity/bbh-simulation/.venv/bin/python \
  /mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/reproduction/05_more_papers/05_bms_cce_frames/bms_cce_check.py --make-superrest
```

**UNVERIFIED / caveats:** (i) identity of CaltechDATA `GW150914` with the
exact CCE Lev6/R0267 files behind 2110.15922’s figures — strongly
supported (R=267 = Table I, Lev6 = highest, same simulation_name/
alternative_names in metadata, Mitman authorship of both) but the paper
does not state a file hash; treat as “the public CCE for BBH:0305 at the
paper’s preferred radius”, not a bit-identical claim. (ii) CCE absolute
phase/time origin vs EXT (peak phases differ by ~103.5° before any
alignment; t_peak_raw differs by 5.30M) — mismatches are per-dataset
stage-1 fits (own-peak aligned), so this does not affect §5.2, but any
direct EXT–CCE waveform subtraction must align time *and* phase first
(cf. docs/03b §4 trap). (iii) Relaxation-time vintages differ
(metadata.txt 540.0 vs v3 catalog 1375.5); remove_memory start-time
choice is documented per dataset in the script. (iv) The superrest
mapping’s t₀=300M-after-peak choice follows qnmfits’ ringdown
recommendation; 2110 use late-time supermomentum minimisation — small
t₀-dependence of the resulting frame is expected and not scanned here.
