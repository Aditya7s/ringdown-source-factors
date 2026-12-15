# HANDOFF — ringdown-source-factors (fresh-session context)

Written 2026-12-14; updated 2026-12-15 (realms redesign, Overview-as-tab, stage-05 papers
integrated). Anything not found on disk is marked **verify:**. Start here, then `README.md`.

## 1. What this is

Reproduction/extension of Sharma's UT Austin thesis (Dec 2022) *Extracting
Source Factors from the Ringdown of BBH Mergers* (`C=E×T`, thesis Eq. 24):
Stage 1 Python+Mathematica → Stage 2 Python-only → Stage 3 modern papers
(2022–26) → visuals → static website. Root:
`C:\Users\adiso\Documents\Projects\Opencode\ringdown-source-factors\`
(git repo, branch `main`, **no remote**, local checkpoint commits — see §7).

| Hash | Commit |
|---|---|
| `10bfc03` | Hero GPU optimisation: on-demand rendering + adaptive quality |
| `b1c9c5c` | Binary merger showcase: live shader page + captured GIFs in gallery |
| `3957743` | Website formatting audit fixes (28-issue audit, `website/AUDIT.md`) |
| `7199aff` | Website mismatch plot: memory-removed v3 scan (Giesler convention) |
| `ab24f34` | Checkpoint: stages 1-3 reproduction, website, visuals, mismatch investigation |

## 2. Map of the repo

| Path | Purpose (one line) |
|---|---|
| `README.md` | Project overview, headline results, env table, test cmds |
| `docs/00-thesis-and-local-code-audit.md` | Thesis extraction + local code/data inventory; provenance tags `[Thesis]/[Local]/UNVERIFIED` |
| `docs/01-sxs-catalog-new-site.md` | SXS v3.0.0 site/API/counts; BBH:0305 fetch code; cache env var |
| `docs/02-python-tooling-qnm-mst.md` | `qnm` 0.4.4 API audit, n=8 trap (§4.3), Python-MST port plan |
| `docs/03a-mismatch-literature.md` | Why Giesler Fig.1 plateaus but our scan rises; rendered-page evidence |
| `docs/03b-mismatch-numerics.md` | Numerical verdicts: memory / resolution / window (§§2–7) |
| `docs/assets-giesler-fig1/` | Rendered Giesler/thesis pages behind 03a |
| `references/bibliography.md` | Thesis refs [1]–[10] + modern papers, PDF inventory |
| `references/modern-papers-research.md` | Verified 18-paper post-thesis catalog |
| `references/papers/` (~35 PDFs) | Thesis, its refs, modern papers |
| `data/sxs/` | `h0305.npz`, `metadata_0305.json`, Oshita ratios, `thesis_sweep_2022/` (589-sim coeffs/qnm/Nu/qnmExF), `sweep_ids_chi_065_075.json` |
| `reproduction/01_thesis_python_mathematica/` | Stage 1: `python/fit_bbh0305.py`, `analyze_thesis_sweep.py`; `mathematica/*.wls` + Stein pkgs; `results/` incl. `investigation/` (03b) |
| `reproduction/02_thesis_python_only/` | Stage 2: pure-Python MST `src/mst_excitation.py` (mpmath+qnm) |
| `reproduction/03_modern_papers/` | Stage 3: 10 folders `01_lo_…`…`10_sxs_v3_…`, each `EXPLANATION.md` + scripts/results |
| `reproduction/04_foundations_mathematica/` | TABS_CONTRACT photon-orbit agent target (`photon_orbit.wls` appeared 23:29, untracked — **verify** completeness) |
| `visuals/` | 5 GIFs + 1 PNG, scripts, QA frames; physics guide = `visuals/README.md` |
| `website/` | Static site (no build/CDN): `index.html`, `css/`, `js/core.js`+`charts.js`+`gallery.js`, `hero/blackhole.js`, `binary/`, `data/*.json`, `assets/`, `tests/` |
| `website/AUDIT.md` / `TEST_REPORT.md` / `INTERFACE_CONTRACT.md` / `TABS_CONTRACT.md` | 28-issue formatting audit / test record / build contract / v2 tabs redesign (untracked, §7) |
| `tests/` | Top-level verifiable suites + `test_report.md` (run counts §6) |

## 3. Key results & numbers (verified headlines)

### Stage 1 — fits, Mathematica E (BBH:0305: Mf=0.9520329M, χf=0.6920852, t=0 at peak |h22|)
- Best mismatch (N=7): **6.63×10⁻⁷ at t0=−0.7M**, window [t0,+90M], linear LSQ refit per (t0,N).
  At t0=0 by N: [0.184, 0.0217, 0.00224, 2.37e-4, 2.59e-5, 3.05e-6, 8.06e-7, 6.73e-7] ✓ thesis Fig.4.
- |C22n| at t0=0 (N=7): [0.976, 4.279, 11.620, 23.596, 33.793, 29.904, 14.341, 2.893] (peaks n=4
  this sim; 589-sim sweep mean/median peak **n=5 at all 6 start times × 3 spin bins** ✓ Figs.6–7).
- Mathematica E^(O) vs Oshita: Table I (a=0.7) within +0.35%, Table IV (a=0.692085) within 0.4%
  (test bound ≤0.30%); E^(ZB) a=0.8 vs Zhang–Berti Table VI exact to 4 digits.
- Eq.23 offset-d test at t0=0: 6.73e-7 → 3.38e-7 (thesis "did not change" ≈ factor-2 at floor).

### Source-factor caveats (corrections to thesis — docs/00, stage-1 README)
1. **Flat-T is a t0=0 slice only** — T ladder changes shape qualitatively at t0=5…25M.
2. Thesis hardcoded E = Oshita **j=0.7 column** while χf=0.6921 (0.7–4.2% high).
3. Thesis-era T restates published Oshita/Giesler tables (≤2%); its Python MST backend was a
   `NotImplementedError` scaffold (tabulated lookup only).
4. **"n=8 zero/AS/Leaver-fails" is false** for ordinary branch: ω228(a=0.692)=0.41945−1.49463i
   (stage-1 README); ω228(a=0.7)=0.425259−1.485146i (docs/02 §4.3). qnm spin-sequence n=8 root
   is the *unconverged AS branch* — see gotchas.

### Stage 2 — Python-only MST (no Mathematica)
- |E^(ZB)| vs stage-1 Mathematica ~1e-5 rel; **|E^(O)| max dev 0.079% (PCHIP ts)**; vs Oshita
  Tables I/IV ≤~0.5%, Zhang–Berti exact to rounding. Convergence drifts ≤0.001% (nf 15→25 etc.).
- |T| ratios (t0=0): [1, 1.080, 1.270, 1.471, 1.486, 1.245, 0.735, 0.202] vs Oshita IV
  [1, 1.071, 1.243, 1.442, 1.456, 1.215, 0.723, 0.204] — within ~2.5%.
- Caveat: a=0.8,n=0 ν-continuation took **518 s once**; full run ~810 s (typical mode ~10 s). Cache ν(ω) per (a,n) before spin grids.

### Mismatch late-rise investigation (docs/03a+03b) — memory finding
- Root cause: **SXS v3 memory**. Removed component in h22 is an exactly constant offset
  **1.178×10⁻⁴** for t>60M (mean raw−nomem = 5.338e-5−1.051e-4j, |·|=RMS every bin).
  Late (>100M) |mean|: raw 1.301e-4 vs memory-removed 1.548e-5 vs v2 file 1.311e-5.
- Exact fits [t0,90]M, N=7 (t0=60): raw v3 **7.964e-4** → memory-removed **2.123e-5** (×37.5) → v2 1.723e-5.
  N=0 at 60: 1.319e-3 → 3.894e-5 (×33.9). Nomem↔v2 ratio ≤1.23 everywhere (plateau to t0≈30M restored).
- Residual rise to ~2e-5 at t0=60 remains in **both** v2 and nomem-v3 (dataset-common tail/systematics);
  Lev5–Lev6 phase-aligned floor over [60,90]M = **2.5e-6** (~8× below fit). Naive own-peak "floor" 3e-2
  is a phase-alignment artifact — never quote it. Fixed-duration windows don't fix it (ΔT=80 worse ×3.8).
- Website main curve already switched to nomem scan in `7199aff` (`website/data/mismatch.json` note +
  `make_mismatch_nomemory.py`). `remove_memory` input: `float(sim.metadata.relaxation_time)` = **1375.5M** for BBH:0305.

### Stage 3 — modern papers (status per `reproduction/03_modern_papers/README.md`)
| # | Paper | Status | Headline number |
|---|---|---|---|
| 3.1 | Lo et al. 2504.00084 | REPRODUCED (cross-val) | ω exact vs qnm (max diff 1.5e-7 in tests); B_Teuk/E^(ZB) n-dependent 0.060→0.030 (a=0.692) — different normalisation, not constant rescale |
| 3.2 | Gao et al. 2502.15921 | PARTIAL | Supported-mode diagnostic on stage-1 grid: ≥5 modes at t0≈0M, ≤1 at +20M |
| 3.3/3.4 | Cheung 2310.04489 / Giesler 2411.11269 | PARTIAL | +quadratic (220×220): t0=−10 mismatch 6.44e-7→4.03e-7 (→1.71e-7 w/ 2 quads); t0=−5: 1.31e-6→6.64e-7 (→2.17e-7); \|Aquad/C0\| 0.060/0.014 |
| 3.5 | Oshita&Cardoso 2407.02563 | REPRODUCED | ts interp: **PCHIP ≤0.08%** vs Mathematica; linear −1.2% (n=7) |
| 3.6 | Kubota&Motohashi 2509.06411 | PARTIAL | Prediction rel. L2 [10,210]M = 1.1e-3; plain-LSQ extraction n=2 err 4.4% (their iterative method <n=3 is next) |
| 3.7 | Pacilio 2408.05276 (`postmerger`) | REPRODUCED (2,2,0/1) | A220@20M −0.4% (0.1766 vs 0.1773); A221/A220 ✓ only under matched 2-mode extraction (0.129 vs 0.125±0.010; joint N=7 gives 0.381 — definition trap) |
| 3.8 | Magaña Zertuche 2408.05300 (NRSur3dq8_RD) | REPRODUCED | Mf −0.001%, χf +0.004%, \|A220\| −0.69%, \|A221\| −2.14% (all ≲2% amps, remnant ~1e-4) |
| 3.9 | LVK GW250114 2509.08099 | PARTIAL (scaffold) | Kerr freqs at remnant only: f220=270.03 Hz, τ220=3.789 ms, τ221=1.253 ms (Mf=62.7M☉, χf=0.68). No detector data/pipeline rerun |
| 3.10 | Scheel SXS v3 2505.13378 | REPRODUCED | Counts: 4,170 all rows / **3,756 non-deprecated** ✓; χf∈[0.65,0.75] BHBH 1,341 (1,188 non-depr.); +initial q∈[1,2] **597**; +ref q∈[1,2]&ecc≤0.01 **590 exactly** = thesis filter |

### Stage 5 — more papers (`reproduction/05_more_papers/`, integrated on website)
| # | Paper | Status | Headline number |
|---|---|---|---|
| 5.1 | Mitman 2208.07380 + Bucciotti 2405.06012/2406.14611 | PARTIAL | (4,4) quad coupling R=0.188e^(−0.008i) @t0=20M (Mitman band 0.15–0.20; Bucciotti Schwarzschild 0.154e^(−0.068i)); fair mismatch gain 23.7× not ~100× |
| 5.2 | Dhani 2010.08602 + Dhani & Sathyaprakash 2107.14195 | REPRODUCED (full mirror set) / PARTIAL (phase conv.) | Full mirror set 419× @t0=−10M; prograde Table-II amps ≤3%, mirrors ≤15.6%; h32 mixing ratio 0.9995 @20M. (3,3)←(2,2,0) is m-forbidden — correct channel is (3,2) |
| 5.3 | Gao 2502.15921 greedy + qnmfits 2502.03155 audit | PARTIAL (h22-scoped) | Greedy @t0=0 = fixed N=7 ladder (6.73e-7); B2 single-mode: only 220+ robust, 221+ Δmin=0.0103 borderline; qnmfits −0.08% |
| 5.4 | Baibhav 1710.02156 + 1809.03500 | PARTIAL (white-noise bridge) | Fundamental-only Re bias −12.8% @0M → −0.2% @30M, ~SNR-independent; recoverable n≤6@0M/SNR100, ≤1@10M, ≤0@≥20M. SNR_rms ≠ ρ; coloured-PSD/GLRT NOT reproduced |
| 5.5 | Magaña Zertuche 2110.15922 (BMS/CCE) | PARTIAL ((2,2)-only quantitative) | Superrest CCE 6.29e-6 @60M beats EXT-nomemory 2.16e-5; raw CCE offset \|d\|≈0.0301 persists under remove_memory. BBH:0305 has no public ExtCCE; CCE used = GW150914 Lev6 R0267 |

Website data for stage 5: `website/data/more_papers.json` (generator `generate_more_papers_data.py`).

## 4. Hard-won lessons / gotchas (do not re-fall-in)

1. **Mathematica kernel pin (fatal if missed):** bare `wolframscript` defaults to unactivated
   **15.0** → license error. Always:
   `wolframscript -local "C:\Program Files\Wolfram Research\Wolfram\14.3\wolfram.exe" -file <script.wls>`
   (early "data/license" errors were just default-kernel selection).
2. **Mathematica CFK indexing:** `ContinuedFractionK[f,g,{k,kmin,kmax}] = f(kmin)/(g(kmin)+f(kmin+1)/(…))`
   (verified CFK[1,1,{j,3,7}]=5/8). Off-by-one silently breaks ν/Binc; caught only via
   Binc(ω_QNM)≈0 and R·L−1≈0 diagnostics. (Stage-2 README.)
3. **ν spurious roots + continuation:** exact integer/half-integer CF poles are spurious roots —
   reject them; continue ν in ω from ω0=0.01 (seed ν=−2, 100 steps, adaptive subdivision).
   For a≥0.78 use fallback: ω-continuation at a=0.7 → spin continuation (a=0.8 n=1 branch loss).
   Our ν branch differs from Mathematica's by integer shift — **E invariant under ν→ν−1** (verified).
4. **qnm n=8 AS-branch trap:** default `modes_cache(s=-2,l=2,m=2,n=8)` spin-sequence root is the
   unconverged algebraically-special branch — do NOT use it as ordinary ω228 (docs/02 §4.3).
   Also monkeypatch needed for qnm+scipy≥1.17: set `scipy.optimize.nonlin.NoConvergence =
   scipy.optimize.NoConvergence` before importing/calling qnm (in `mst_excitation.py:458-463`).
5. **ts interpolation: PCHIP, not linear.** Linear ts(a) errs to 1.2% in E^(O); PCHIP (Mathematica
   `Interpolation[]` analogue) matches ≤0.08%. `recompute_EO_pchip.py` regenerates E^(O) exactly from stored E^(ZB).
6. **SXS v3 memory + version pins:** v3 `Strain_N2` *contains* memory (v2/Giesler-era files don't) —
   for Giesler comparisons use `h.remove_memory(float(sim.metadata.relaxation_time))` per-sim
   (non-invertible per sxs docs; ~18 s/sim measured — budget sweep). Always pin catalog
   `tag="3.0.0"` (code pkg `sxs==2026.0.8` is separate versioning) and set
   `SXSCONFIGDIR=/home/adi/astroproject/reproduce/.sxs-cache` or the offline cache is missed.
7. **`postmerger` sklearn warning:** GP pickles serialized with scikit-learn **1.3.2**; local env has
   1.8 → `InconsistentVersionWarning`, predictions may degrade subtly. Pin `sklearn==1.3.2` in a
   dedicated venv for production use (stage-3.7 EXPLANATION).
8. **Website serving:** must serve over HTTP (`fetch()` of JSON fails on `file://` — graceful error
   shown instead). **verify:** cache-bypass reloads were used in-session for stale-JS checks
   (parent brief; not documented in repo files found).
9. **Headless Edge screenshots:** SwiftShader/software WebGL; headless rAF uncapped (~240 fps measured,
   so adaptive tier never steps down in tests). **verify:** headless Edge has a min-window-size artifact
   for mobile screenshots — use CDP device emulation instead (parent brief; in-repo evidence only
   documents CDP `__BH_STATS__` drives in `website/hero/README.md`).
10. **WSL driving:** PowerShell→`bash -lc "…"` quoting mangles `$ | "` — write a `.sh` script file
    and run `wsl -d Ubuntu -- bash <script>` (docs/02 §1). Windows Python has no `h5py`/`qnm` stack.
11. **Peak-alignment trap:** |h22| top is flat to ~1e-5 over ±0.3M ⇒ `argmax` shifts ~0.5M between
    resolutions/versions, leaving ~14° phase offset. Lev5 vs Lev6 absolute peak times differ 6.771M.
    Never compare cross-resolution/version on absolute time or naive own-peak alignment (docs/03b §4).
12. **Extraction-definition matching:** surrogate amplitude comparisons only valid under matched
    extraction (Pacilio 2-mode vs joint N=7: 0.125 vs 0.381 for same sim/mode — §3.7).

## 5. Environments (exact invocation)

| Task | Environment | Invoke |
|---|---|---|
| Stage-1 fit (`qnm`), SXS counts, 03b investigation | WSL `ringdown-review` venv: Py3.12.3, qnm 0.4.4, sxs 2026.0.8, numpy 2.5.5, scipy 1.18.1 | `wsl -d Ubuntu -- /home/adi/astroproject/ringdown-review/.venv/bin/python /mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/<script>` |
| Stage-2 MST, postmerger/NRSur checks | WSL `bbh-simulation` venv: Py3.12.3, mpmath 1.3.0, qnm 0.4.4, scipy 1.17.0 (+`postmerger` git, `surfinBH` PyPI) | `/home/adi/google-antigravity/bbh-simulation/.venv/bin/python …` (via script file, gotcha 10) |
| Stage-1 sweep, lightweight stage-3, visuals, website data gen | Windows `C:\Python314\python.exe` (Py3.14.3, numpy/scipy/matplotlib only; **no qnm/h5py**) | `C:\Python314\python.exe <script>` from repo root |
| Mathematica MST driver | Wolfram **14.3** kernel pinned (gotcha 1) | `wolframscript -local "C:\Program Files\Wolfram Research\Wolfram\14.3\wolfram.exe" -file reproduction\01_thesis_python_mathematica\mathematica\02_mst_excitation_factors.wls` |
| Website | Static, no build. Server from `website/`: `python -m http.server 8000` (README) — QA this session used **8123** | http://localhost:8000/ (or :8123); binary page at `/binary/index.html`; hero diag via `window.__BH_STATS__` |

## 6. How to run / test everything

```powershell
# Top-level tests (each prints PASS/FAIL per check, nonzero exit on failure) — from repo root
C:\Python314\python.exe tests\test_stage1.py        # 19 checks
C:\Python314\python.exe tests\test_mathematica.py   #  6 checks
C:\Python314\python.exe tests\test_stage3.py        # 17 checks
wsl -d Ubuntu -- /home/adi/google-antigravity/bbh-simulation/.venv/bin/python /mnt/c/.../tests/test_stage2.py  # 10 checks (also runs on Windows Python; reads CSVs only)
```
All recorded **ALL PASS** 2026-12-14 (`tests/test_report.md`).

```powershell
# Website tests (from website/)
python tests\check_assets.py     # contract IDs/links/JSON/media + node --check x4 — ALL PASS
node tests\test_core.js          # RingdownCore unit tests — 7/7 PASS
# Browser QA record: website/TEST_REPORT.md (0 console errors; sliders; hero __BH_STATS__)
```
Charts agent also recomputed JSON→mismatches independently (6.7298e-7 @t0=0 etc.).

Stage entry points (full commands in each README): S1 `python/fit_bbh0305.py` (WSL ringdown-review),
`analyze_thesis_sweep.py` (Windows), `mathematica/02_*.wls` (pinned kernel);
S2 `run_stage2.py` (~13 min WSL bbh-simulation), `recompute_EO_pchip.py` (fast, from stored E^(ZB));
03b `results/investigation/investigate_mismatch.py` (~30 s + loads, WSL ringdown-review);
visuals `visuals/scripts/*.py` (Windows; QA stills → `visuals/frames/`).

## 7. Current status (updated 2026-12-15)

**Committed through `83ac78a`, plus this checkpoint:** stages 1–3 + stage 5, visuals, website
(realms tabs, Overview-tab restructure, light/dark scholar themes, math typography, flat paper,
1360px container). Recent commits: `fa5fa75` realms redesign · `4833c54` math typography ·
`83ac78a` remove ruling/enlarge hero/align tabs · this checkpoint (Overview-as-tab + stage-05
integration + papers.json 24 entries).

| Item | State |
|---|---|
| Binary no-disk shader + GIFs | **Done, committed** (`3aff140`, `ec4143c`); `website/binary/README.md` disk wording was scrubbed in `fa5fa75` |
| Website realms/tabs | **Done**: 12 realm/utility tabs + Overview = 13 panels; two-row header; panel-top landings; hero pause/resume across hide/show verified |
| Mismatch residual-rise | **Done**: docs/03a–c; website curve is memory-removed v3 (Giesler convention) |
| Stage-05 papers | **Done + integrated**: 6 new charts (Mitman44, Dhani mirror/mixing, BMS-CCE, Gao greedy, Baibhav bias); see §3 stage-5 table |
| New graphics (photon/ringdownviz/spectrogram/area) | **Done + integrated**: live pages `website/photon/`, `website/ringdownviz/` (?t=&still=1), 8 GIFs+posters, gallery 23 entries; QA raw frames regenerable, not committed |
| Five more 3D showcases | **Done + integrated**: `horizonsviz/` (3D horizon merger, below the kept 2D area GIF), `excitationviz/`, `nonlinearviz/`, `foundationsviz/`, `surrogatesviz/` (real postmerger grid `surrogate_grid.json`); 15 GIFs, gallery 38 entries, 8 shader iframes total |
| 3D quality round | **Done**: audit `docs/audit-3d-quality.md`; tidal lag deformation in binary+horizonsviz (δ→~32°, ε→0.27); ringdownviz→WebGL (limb rename, b_crit ref); photon caption, excitation disclaimer, hero/horizons copy fixes; back-links target=_top |
| Tab tops + captions | **Done**: intro → WIDE animation → charts (stacked; two-column tested + reverted per owner); `.card p{max-width:none}` adaptive captions, chips nowrap |
| Mergersync duo | **Done**: `website/mergersync/` synced binary+spectrogram/chirp (setT drive, u=0.66↔t_rel=0); embedded Detector (spec) + Binary (chirp); gallery 41 |
| Hero tiers + Threaded | **Done**: budgets 128/96/80 + radius step clamp (Medium/Low coherent); new Threaded (2D) preset (laminar arcs fallback) |
| Final audit + Rust docs | **Done**: `docs/FINAL_AUDIT.md` (inventory/checklist/defects), `docs/rust-conversion-plan.md` (egui native recommended; Tauri fallback; MST stays tables), `docs/rust-learning-roadmap.md` (10-week Rust+textbook plan) |
| Hero perf | Committed & measured under SwiftShader (paused +0 frames, slider +1, Low tier). Offscreen IO + adaptive step-down still only code-inspected headless; real-GPU drive outstanding |
| Known minor defects | Headless-only: hidden hero backing store falls back to window size (corrected on return); 1280px tab bar scrolls (by design); print hero canvas may be blank (pre-existing) |

## 8. Next steps / open items (priority order, 2026-12-15)

Done since the Dec-14 handoff: binary no-disk + GIF recapture; mismatch residual-rise plot
(docs/03c spec); realms/tabs redesign + Overview-as-tab; stage-05 papers + website integration.

1. **E_228 (ordinary branch) + full spin grid E(a)** (stage-2 README): needs ordinary ω228 in
   `qnm_omega_A`; cache ν(ω) per (a,n) or a=0.8-class modes cost ~500 s each. Compare vs Oshita
   Table I |E228|=1.48 (j=0.7), 1.92 (j=0.8).
2. **Sweep refit on v3.0.0 IDs:** rerun thesis 590-filter fits on v3 (with per-sim `remove_memory`),
   replacing thesis-era v2 sweep coefficients (stage-3.10 EXPLANATION). Budget remove_memory ~18 s/sim.
3. **GW250114 full reanalysis** (stage-3.9): currently Kerr-freq table only. Needs Zenodo
   strain (DOI 10.5281/zenodo.17018009) + Bayesian pipeline; apply Gao supported-mode logic;
   mirror-pair (2,2,n)+(2,2,−n) handling is open (EXPLANATION next-steps).
4. **Kubota iterative extraction** (stage-3.6): replace plain-LSQ baseline; target <10% through n=3.
5. **Gao multimode B2** (stage-5.3): extend the h22-scoped greedy to (2–4,2) spheroidal multimode
   fits as in the paper; test (3,2,1,+) marginality and quadratic (2,1,0)² in (4,2).
6. **BMS all-mode reproduction** (stage-5.5): 100-mode all-angle mismatch on ExtCCE:0001 (closest
   public CCE sim); BBH:0305 itself has no public CCE counterpart.
7. **Hero real-GPU verification:** drive offscreen pause + 45/55 fps adaptive windows on hardware
   GPU via CDP `__BH_STATS__` (SwiftShader evidence insufficient, §7).

## 9. Conventions

- **Units — THE recurring trap:** G=c=1. QNM ω from `qnm` are in **remnant-mass** units
  (Mfω: e.g. Mfω220 = 0.5291−0.0811i); fit times/coeffs tables are in **total-mass** units
  (M=1: ω220 = 0.5558/M; τ220 = 12.33 Mf = 11.74 M). Every file/figure must state which.
  BBH:0305: Mf=0.9520329M, χf=0.6920852, t_peak=3692.6469M (t=0 aligned to peak |h22|).
  Convention h ~ e^{−iωt}, Im ω<0, τ=−1/Im ω. Mismatch Eq.21 `1−Re⟨NR,model⟩/(‖NR‖‖model‖)`
  (Re ≡ modulus at LSQ optimum, docs/03a §1.2).
- **Window convention (Giesler):** fit+mismatch over [t0, t_peak+90M] fixed end; t0 scan −25…+60M.
- **File naming:** stage folders `NN_<topic>_<arxiv>`; docs `NN<letter>-<topic>.md`; results CSVs
  snake_case with dataset in name (e.g. `mismatch_scan_nomemory_v3.csv`); every number in docs
  tagged by provenance (docs/00 header) or marked UNVERIFIED.
- **Commits:** checkpoint commits at stable points only, **local only** (no remote configured);
  messages = short imperative summary (`Checkpoint: …`, `Website …: …`). Do not commit scratch
  QA PNGs / `__pycache__` (see `.gitignore`); untracked in-flight dirs above are deliberate.
- **Visuals style:** dark ink-navy, Okabe–Ito palette, claim-stating titles, units on axes,
  caption "Data: SXS:BBH:0305 Lev6 (SXS v3.0.0); fits: stage-1 reproduction" (`visuals/README.md`).
