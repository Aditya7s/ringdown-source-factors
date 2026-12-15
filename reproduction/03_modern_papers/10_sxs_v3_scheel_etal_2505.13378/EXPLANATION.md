# 10 · Scheel et al. (2025) — SXS catalog v3.0.0 (the new website)

**Citation.** H. P. Scheel et al. (SXS Collaboration), "The SXS
Collaboration's third catalog of binary black hole simulations",
arXiv:2505.13378 (2025), *Class. Quantum Grav.* **42**, 195017.
Data DOI: 10.5281/zenodo.15415231. **New catalog site:**
https://data.black-holes.org/simulations/index.html (announced
19 May 2025; the old data.black-holes.org/waveforms pages are
deprecated). Programmatic access: `sxs.load("dataframe", tag="3.0.0")`.

## What changed since the thesis (Dec 2022)

- Catalog version 3.0.0 (tag 14 May 2025): 4,170 dataframe rows,
  3,756 non-deprecated BHBH simulations (paper headline).
- Waveform files are now per-simulation `Lev{k}:Strain_N2.h5`
  (extrapolated, N=2) records on CaltechDATA, loaded via the `sxs`
  Python package (`sxs.load("SXS:BBH:0305")` → highest Lev);
  the thesis-era `Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5`
  (Extrapolated_N2.dir/Y_l2_m2.dat) is the v2 equivalent.
- v3 adds gravitational-wave memory handling (`remove_memory`);
  Strain_N2 is extrapolated ≠ CCE waveforms.

## Relation to the thesis

All thesis data (BBH:0305 Lev6, the ~590-sim sweep) must be
re-derived — and version-pinned — against v3.0.0. This folder
reconciles the thesis's "~590 simulations, χ_f∈[0.65,0.75]" with
the current catalog (see below).

## Our reproduction (query_sxs_v3_catalog.py → results/sxs_v3_counts.json)

Verified offline against the local cache
(`~/astroproject/reproduce/.sxs-cache`, sxs 2026.0.8):

| query (BHBH, v3.0.0) | count |
|---|---|
| all rows | 4,170 |
| non-deprecated | **3,756** (= paper headline ✓) |
| χ_f ∈ [0.65, 0.75] | 1,341 (1,188 non-deprecated) |
| + initial q ∈ [1,2] | **597** |
| + reference q ∈ [1,2] & ecc ≤ 0.01 | **590** (= thesis "~590" ✓) |

BBH:0305 (v3): q=1.2212, M_f=0.95203, χ_f=0.692085186817, χ1z=+0.330,
χ2z=−0.440, e=9.61×10⁻⁴, Lev0–6; highest resolution
`Lev6:Strain_N2.h5` (1,793,186 B) — already on disk locally;
our stage-1 data file `h0305.npz` derives from it. No download
was needed ("pull from the new catalog only if not already here").

## Status: REPRODUCED

Next steps: (1) Lev-convergence check for BBH:0305 fits (Lev4/5/6
Strain_N2, ~2 MB each via `sxs.load`); (2) regenerate the thesis
sweep filter on v3.0.0 IDs (590-set above) and refit — the archived
2022 coefficients used the v2 catalog/filters.
