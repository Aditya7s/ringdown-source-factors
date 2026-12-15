# Task C — SXS catalog: new website, current version, programmatic access, and SXS:BBH:0305 data

**Date of research:** 14 Dec 2026 (environment date; web pages and local files fetched/inspected on this date)
**Deliverable:** new-site URLs, catalog version, exact download+read code for BBH:0305, metadata query code for the sweep, local-data inventory, pitfalls.
**Methods:** fetched live pages (black-holes.org news, data.black-holes.org old/new catalog pages, arXiv abstracts, PyPI `sxs`, GitHub `sxs-collaboration/sxs` and `sxscatalogdata` tags, Zenodo records, sxs readthedocs) + read-only local inspection (WSL `~/astroproject/reproduce/.sxs-cache/`, `~/astroproject/ringdown-review/.venv`, `D:\…\SXS_BBH_0305v2\`) + offline catalog queries against the cached `simulations_v3.0.0.bz2` with the local venv `sxs` package. **No waveform files were downloaded** (only catalog metadata from the pre-existing local cache was queried).

Items that could not be verified from an actual fetched page/file are marked **UNVERIFIED**.

---

## TL;DR (answer box)

| Question | Answer |
|---|---|
| New website | **https://data.black-holes.org/simulations/index.html** (root https://data.black-holes.org/ redirects there). Old pages https://data.black-holes.org/waveforms/catalog.html etc. now carry a “Deprecated: … Please visit the new catalog page” banner. |
| Current catalog version | **v3.0.0** (tag released 14 May 2025; catalog paper 19 May 2025). No newer catalog tag (`v3.0.1`+) was present on the `sxscatalogdata` tags page at fetch time — re-check at runtime (see §2). |
| Catalog paper | Scheel et al. 2025, “The SXS Collaboration’s third catalog of binary black hole simulations”, arXiv:2505.13378, *Class. Quantum Grav.* **42** 195017 (2025), DOI 10.1088/1361-6382/adfd34. Data DOI (catalog metadata archive): 10.5281/zenodo.15415231. |
| Python package | `sxs` on PyPI, latest fetched **2026.0.8** (24 Nov 2026), requires Python ≥3.12. Local venv already has exactly this version. |
| BBH:0305 highest-resolution file to fetch (v3) | **`Lev6:Strain_N2.h5`** (1,793,186 bytes, md5 `14922ac28898967cfe56ffc769738488`), via `sxs.load("SXS:BBH:0305")` (defaults to highest Lev) or direct CaltechDATA link in §4. Equivalent v2 (thesis-era) file: **`Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5`**, group `Extrapolated_N2.dir/Y_l2_m2.dat`. |
| Already exists locally? | **YES — no download needed.** WSL cache has the v3.0.0 catalog bz2 (4.0 MB) and `Lev6:Strain_N2.h5` (1.8 MB) for BBH:0305, plus derived `h0305.npz`. D: has the v2 Lev6 file (76,649,191 bytes). See §6 for full inventory. |
| χf∈[0.65,0.75] count (v3.0.0) | Depends on definition — see table in §5. Headlines: `remnant_dimensionless_spin_mag∈[0.65,0.75]`, BHBH: **1341 all rows / 1188 non-deprecated (≈ reported “1200”)**. Adding `initial_mass_ratio∈[1,2]` (all rows): **597 exactly**. `reference_mass_ratio∈[1,2]` + `reference_eccentricity≤0.01` (all rows): **590 exactly**. The saved local sweep list (1127 ids) is the `spin_z` variant. |

---

## 1. Websites: old vs new, what moved and when

### 1.1 Old (thesis-era, pre-2025) locations — still resolve, marked deprecated

- **https://www.black-holes.org/waveforms** — URL cited in the 2019 catalog paper (Boyle et al., arXiv:1904.04831: “publicly available at www.black-holes.org/waveforms”). Fetching it now returns a redirect stub to https://data.black-holes.org/ (verified).
- **https://data.black-holes.org/waveforms/catalog.html** — old searchable catalog page. Fetching it now shows verbatim:
  > **Deprecated:** This page describes an older version of the catalog. Please visit the [new catalog page](/simulations/index.html) instead.
  The same banner appears on https://data.black-holes.org/waveforms/news.html (verified). The news page is still useful history: e.g. “11 Feb. 2016: Added one new catalog entry (SXS:BBH:0305) corresponding to the data shown in Figs. 1 and 2 of *Observation of Gravitational Waves from a Binary Black Hole Merger* … performed with the most likely parameters of GW150914.”
- **https://data.black-holes.org/waveforms/** — old “SXS Gravitational Waveform Database” landing/documentation (extraction documentation, Ext-CCE catalog at `/waveforms/extcce_catalog.html`). **UNVERIFIED** whether every subpage redirects; the catalog search page above is explicitly deprecated.

So the Dec 2022 thesis-era pipeline that used e.g.
`https://data.black-holes.org/waveforms/catalog.json` / `…/waveforms/catalog` (this exact pair is still hard-coded in the local old `config.py`, §6.4) pointed at the pre-2025 layout. That layout is superseded.

### 1.2 New location (May 2025)

- **https://data.black-holes.org/** → redirects to **/simulations/index.html**. The SXS main site navigation labels this “Waveform Catalog” → https://data.black-holes.org/ (verified in black-holes.org page header fetched 14 Dec 2026).
- **https://data.black-holes.org/simulations/index.html** — the new catalog page. Raw HTML fetch shows it is a **marimo (Pyodide/WASM) app** titled “SXS Catalog”: it loads the latest release tag dynamically, builds a dataframe with the browser-safe `sxscatalog` package (`sxscatalog==3.0.26` pinned in the page, because full `sxs` needs `numba`/filesystem and cannot run in-browser), and tells the user to load the same data natively with:
  ```python
  import sxs
  df = sxs.load("dataframe", tag="{tag_name}")   # tag_name = latest release, e.g. "v3.0.0"
  ```
  This in-page source was verified by fetching the HTML; the rendered table itself is JS-generated, so its row contents are **UNVERIFIED** by static fetch (the same metadata was instead verified locally via the cached bz2, §5).
- Announcement: **https://www.black-holes.org/2025/05/19/catalog-update** (“Major SXS catalog update”, 19 May 2025): “…available via our data server (https://data.black-holes.org/) and through the `sxs` package for `python` (https://sxs.readthedocs.io/)… six years after our last catalog… Our catalog now has 3,756 simulations… Because we generated so much data, we needed a new waveform format, which is typically 6 times more compressed than before. The new format is handled seamlessly by the `sxs` package…”
- Also linked from the main site: Surrogate Waveforms (https://data.black-holes.org/surrogates/index.html), Waveform Explorer (https://data.black-holes.org/waveform-explorer/).

**When did it move?** The catalog *content* update (v2→v3) is May 2025 (below). The exact date the old `/waveforms/catalog.html` page gained its deprecated banner / the new marimo page went live is **UNVERIFIED** from fetched pages (the news page fetched shows no 2025 entries); empirically it is the same v3.0.0 release window (May 2025).

### 1.3 Current catalog version(s)

- **Catalog data version: v3.0.0**, GitHub tag `v3.0.0` in `sxs-collaboration/sxscatalogdata`, published **14 May 2025** (commit d844f68; tags page fetched and verified — the next tags down are pre-release `v3.0.0a12` … `v3.0.0a4`, Mar–May 2025). No `v3.0.1` or later release tag was listed at fetch time; treat “latest” as dynamic — always pin `tag="3.0.0"` for reproducibility and/or print `sxs.cite()` / the “Loading SXS simulations using latest tag …” message.
- Zenodo archive of that tag: **https://zenodo.org/records/15415231**, DOI **10.5281/zenodo.15415231**, “Version v3.0.0”, published 14 May 2025, single file `sxs-collaboration/sxscatalogdata-v3.0.0.zip` (5.6 MB, md5 `d872100489dae66242d3b9baa605ab19`) — i.e. this Zenodo record archives the *catalog metadata* repo, **not** the waveforms. Waveform files themselves live in per-simulation CaltechDATA/Zenodo records (§4), linked from the metadata.
- The `sxs` *code* package is versioned separately (calendar versioning, §2) — do not confuse `sxs==2026.0.8` (code) with catalog `tag="3.0.0"` (data).

### 1.4 Catalog papers / citation

| Version | Paper | Citation |
|---|---|---|
| v1 (2013) | Mroue et al., “Catalog of 174 Binary Black Hole Simulations…” | *Phys. Rev. Lett.* **111**, 241104 (2013) — referenced in fetched Giesler refs; **UNVERIFIED** beyond that snippet. |
| v2 (2019) — thesis era | Boyle et al., “The SXS Collaboration catalog of binary black hole simulations”, arXiv:1904.04831 (9 Apr 2019; v2 11 Sep 2019), 2,018 configurations | *Class. Quantum Grav.* **36**, 195006 (2019), DOI 10.1088/1361-6382/ab34e2. Ancillary metadata: `sxs_catalog.json` on arXiv. |
| **v3.0.0 (2025) — current** | **Scheel et al. (65+ authors, incl. Giesler), “The SXS Collaboration’s third catalog of binary black hole simulations”, arXiv:2505.13378 (19 May 2025; v2 23 May 2025)** | ***Class. Quantum Grav.* 42, 195017 (2025)**, DOI 10.1088/1361-6382/adfd34, open access. Key numbers (abstract, fetched): 2,018 → **3,756** configurations; precessing to q=8, |χ⃗|≤0.8 near-zero ecc.; >250 eccentric; median 22 orbits, longest 148; median inter-resolution waveform difference 4×10⁻⁴; waveforms corrected to centre-of-mass frame **and to exhibit gravitational-wave memory**; ~480M core-hours. §4: “As of the release of this paper, the catalog version is 3.0.0, and is archived on Zenodo” (via arXiv HTML search snippet — **partially UNVERIFIED** wording, DOI verified on Zenodo page itself). |

Recommended citation practice (from SXS docs, verified): cite the **specific data version** you used; `print(sxs.cite())` emits BibTeX for the installed `sxs` code version + latest catalog paper + catalog data; `print(sxs.cite("SXS:BBH:0305"))` adds that simulation’s introducing paper.

---

## 2. Python `sxs` package: version, install, API

### 2.1 What/where (verified by fetching PyPI + GitHub + readthedocs)

- PyPI: **https://pypi.org/project/sxs/** — latest fetched release **2026.0.8**, released **24 Nov 2026**, wheel 245.4 kB / sdist 9.9 MB, MIT, maintainer Michael Boyle, **Requires: Python >=3.12**. (Release history on the fetched page goes back through 2025.0.x, 2024.0.x, 2023.x, 2022.x … — the package uses calendar-style versions.)
- GitHub: https://github.com/sxs-collaboration/sxs (“Python code for manipulating data from the SXS collaboration”, homepage https://data.black-holes.org/).
- Docs: **https://sxs.readthedocs.io/en/main/** (note: `/en/latest/` returned **404** on fetch — use `/en/main/`). A newer minimal sibling package `sxscatalog` (PyPI search snippet: “minimal set of tools for interacting with the SXS catalog”, released 5 Aug 2026; and `sxs 2026.0.8` *requires* `sxscatalog`) powers the browser catalog page. Its PyPI page itself returned a bot-challenge on fetch → details **UNVERIFIED**; for native work use `sxs` as below.

Install (from PyPI/README, verified):
```bash
python -m pip install sxs
# or
mamba install -c conda-forge sxs
# optional one-time cache/download defaults:
python -c "import sxs; sxs.write_config(download=True, cache=True)"
```

### 2.2 Local environment (verified)

- Venv: `\\wsl.localhost\Ubuntu\home\adi\astroproject\ringdown-review\.venv` (⇔ `/home/adi/astroproject/ringdown-review/.venv`), Python **3.12.3**.
- `import sxs` → `sxs.__version__ == "2026.0.8"`, file `/home/adi/astroproject/ringdown-review/.venv/lib/python3.12/site-packages/sxs/__init__.py` — **exactly the current PyPI latest**. `pip show sxs`: Requires `bibtexparser, h5py, inflection, juliacall, numba, numpy, packaging, pandas, pytz, quaternionic, requests, scipy, spherical, sxscatalog, tqdm, urllib3`.
- Local work sets the cache explicitly (from `reproduce/code/fetch_sxs_0305.py`):
  ```python
  import os
  os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")
  import sxs
  ```
  i.e. config/cache live under `reproduce/.sxs-cache/` (with `cache/simulations_v3.0.0.bz2` inside). **Copy this env var** or downloads will go to the default `~/.local/share/sxs` (or wherever `sxs.sxs_directory("cache")` points) and the cached Lev6 file will be “missed”.

### 2.3 (a) Load/query catalog metadata — exact code

```python
import os
os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")
import sxs

# Pin the data version FIRST (docs best practice). Without tag= it loads the
# latest GitHub tag and prints e.g.  Loading SXS simulations using latest tag 'v3.0.0', ...
df = sxs.load("dataframe", tag="3.0.0")     # pandas DataFrame, index = SXS IDs
print(sxs.__version__, df.shape)            # local: 2026.0.8, (4170, 87)

# Columns you will filter on (verified present):
#   object_types ("BHBH"/"BHNS"/"NSNS"), deprecated (bool),
#   initial_mass_ratio, reference_mass_ratio,
#   initial_dimensionless_spin{1,2}[_x/_y/_z/_mag], reference_dimensionless_spin{1,2}[...],
#   reference_chi_eff, reference_chi{1,2}_perp, reference_chi{1,2}_mag,
#   remnant_mass, remnant_dimensionless_spin[_x/_y/_z/_mag], remnant_velocity_mag,
#   reference_eccentricity, number_of_orbits, relaxation_time, ...
print(df.loc["SXS:BBH:0305", ["reference_mass_ratio", "remnant_mass",
                              "remnant_dimensionless_spin_mag",
                              "reference_eccentricity", "deprecated"]])

# Heterogeneous per-simulation metadata (alternative entry point):
sims = sxs.load("simulations", tag="3.0.0")   # Simulations object; .dataframe is df above
```

Convenience subset attributes exist on the dataframe (`df.BBH`, `df.undeprecated`, `df.eccentric`, `df.noneccentric`, `df.precessing`, … — as used in the new website’s page source, verified). Offline use: if the bz2 is already cached (it is, §6), `sxs.load("dataframe", tag="3.0.0")` needs no network; add `download_file_info=False` when constructing a `Simulation` if you want to forbid network file-info lookups.

### 2.4 (b) Download a single waveform — BBH:0305 highest resolution

```python
import os
os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")
import sxs, numpy as np

sxs.load("dataframe", tag="3.0.0")                       # pin version first
sim = sxs.load("SXS:BBH:0305")                           # defaults: highest Lev available
print(sim)          # Simulation_v3("SXS:BBH:0305v3.0/Lev6")  # <-- verified locally
print(sim.location, sim.lev_number, sim.version)         # SXS:BBH:0305v3.0/Lev6, 6, v3.0
print(sim.files["Lev6:Strain_N2.h5"])
# {'checksum': 'md5:14922ac28898967cfe56ffc769738488', 'size': 1793186,
#  'link': 'https://data.caltech.edu/api/records/zggft-s0306/files/Lev6%3AStrain_N2.h5/content'}

h = sim.h          # WaveformModes, lazy: triggers download+cache of Lev6:Strain_N2.h5 only
meta = sim.metadata
print(meta.remnant_mass, meta.remnant_dimensionless_spin, meta.relaxation_time)
```

Options that matter (Simulation docstring, fetched):
- Explicit resolution/version: `sxs.load("SXS:BBH:0305v3.0/Lev5")` (must be `vX.Y` form; `Lev` defaults to max).
- Extrapolation order (pre-v3 formats only): `sxs.load("SXS:BBH:0305", extrapolation="N2"|"N3"|"N4"|"Outer")` — in v3 the strain file is already `Strain_N2` (see §7).
- Deprecated sims **raise by default**; use `ignore_deprecation=True`, an explicit version (`…v2.0`), or `auto_supersede=True`. BBH:0305 is **not** deprecated (`deprecated=False`, verified).
- `sim.h` is an alias of `sim.strain` (also `sim.Strain`, `sim.H`); `sim.psi4`, `sim.horizons` similarly lazy. Docs recommend `h` over `psi4` (computed by “entirely different methods”, not by differentiating `h`).

Direct (no-`sxs`) equivalent for the single file, from the metadata `link` verified above:
```
https://data.caltech.edu/api/records/zggft-s0306/files/Lev6%3AStrain_N2.h5/content
```
(Record `zggft-s0306` = CaltechDATA record for SXS:BBH:0305.) **Do not parse this file with raw h5py** — see §7.1.

### 2.5 (c) Read the waveform keys — what the objects actually expose

Via `sxs` (verified locally from cache, §3.3):
```python
h = sim.h
print(h.t.shape, h.t[0], h.t[-1])        # (13746,) 0.4802 … 3844.4210   [units of M]
print(h.data.shape, h.data.dtype)        # (13746, 77) complex128       [77 = sum_{l=2..8}(2l+1)]
print(h.LM[:5])                          # [[2,-2],[2,-1],[2,0],[2,1],[2,2]] … ordering by (ell,m)
print(h.ell_min, h.ell_max, h.spin_weight, h.data_type)  # 2, 8, -2, 'h'
i22 = h.index(2, 2)                      # -> 4 (verified)
h22 = h.data[:, i22]                     # complex128, dimensionless (r*h/M, see §7.3)
# slicing h[10:-20] returns a WaveformModes view (time-slice keeps all modes);
# extract plain arrays via h.data / h.t as above (local fetch_sxs_0305.py pattern).
h_no_mem = h.remove_memory(sim.metadata.relaxation_time)  # v3 memory removal (docs)
hlm = h.evaluate(theta, phi)             # observer-direction strain h+, hx (docs tutorial)
```

> **About “Out[1] fields (t, h_lm)”:** neither local file literally contains an `Out[1]` group. The v2 file exposes `Extrapolated_N2.dir/Y_l2_m2.dat` etc. [t, Re, Im] per mode (§7.1); the v3 file exposes a single opaque `data` dataset (§7.1); the `sxs` `WaveformModes` object exposes `.t` + `.data[:, index(l,m)]`. Any thesis-era code reading `Out[1]` was reading a different (older, e.g. scri/NRAR-converted or LVC-exported) layout — **UNVERIFIED** as an SXS-catalog-native key. Don’t write new code against `Out[1]`.

---

## 3. SXS:BBH:0305 specifics (verified)

### 3.1 Identity & provenance

- SXS ID **SXS:BBH:0305**; simulation_name `BBH_SKS_d14.3_q1.22_sA_0_0_0.330_sB_0_0_-0.440/Lev6`; alternative name `PRIVATE:BBH:0225`; directory `Public/No_BFI/CSUF15/Batch1/BBH_SKS_d14.3_q1.22_sA_0_0_0.330_sB_0_0_-0.440`; object types `BHBH`; DOI_versions `['', 'v1.1', …, 'v1.5', 'v2.0', 'v3.0']`; citation DOI in metadata `10.1088/1361-6382/ab34e2` (the 2019 catalog paper). Run Dec 2015, post-processed 27 Jan 2025 for v3 (from local `metadata_0305.json`, verified).
- Added to the public catalog 11 Feb 2016 with “the most likely parameters of GW150914” (old news page, verified) — i.e. it *is* the GW150914-discovery-paper (Figs. 1–2) simulation.

### 3.2 Physical parameters (v3.0.0 metadata — verified locally; cross-checked vs literature)

| Quantity | Value (v3.0.0) | Literature cross-check |
|---|---|---|
| Mass ratio q (initial) | `initial_mass_ratio = 1.2212121220112677` | 1.221 (analytic-family table, arXiv:1606.03952) ✓; 1.22 (Davis et al. table) ✓ |
| Mass ratio q (reference) | `reference_mass_ratio = 1.2212024489714988` | — |
| Initial masses (M=1 units) | m1=0.5497953689, m2=0.4502046442 | — |
| Initial spins χ⃗1, χ⃗2 | (0, 0, **0.3300000041**), (0, 0, **−0.4400000049**) | χ1z=0.330, χ2z=−0.439 (arXiv:1804.03704 Table I; −0.439 vs −0.44 is rounding/reference-time) ✓ |
| Reference spins (at relaxation ref. time) | χ1z=0.3299739970, χ2z=−0.4399431407, perp. ~1e-7–1e-8 (non-precessing) | — |
| χ_eff (reference) | **−0.0166477790** | −0.016 (1804.03704) ✓ (“moderate antiparallel spins, small effective spin”) |
| Eccentricity (reference) | **0.000961** (bound same) | essentially circular ✓ |
| Orbits | `number_of_orbits = 15.1688878850` (11.14 from reference time) | 15.2 (1804.03704) ✓ |
| Initial separation / Ω0 | 14.2600708008 / 0.016961605632 (ADM energy 0.9923541855) | — |
| **Remnant mass Mf/M** | **`remnant_mass = 0.9520329397043087`** | 0.9520 (1606.03952) ✓ |
| **Remnant spin χf** | **`remnant_dimensionless_spin = [5.25e-08, −2.46e-08, 0.6920851868170271]`, mag = 0.6920851868170296** | **0.6921 (1606.03952) ✓ — so the prompt’s “χf=0.692085?” and “q=1.221?” are both CONFIRMED** |
| Remnant velocity | |v| = 0.0004475469 (kick ~134 km/s if scaled, not needed) | — |
| Times (raw sim coordinates) | relaxation/reference 1375.5; common horizon 3685.496267868691 | — |
| Deprecated? | **False** | — |

### 3.3 Resolutions available & the exact files

- `lev_numbers = [0, 1, 2, 3, 4, 5, 6]` — seven resolutions Lev0–Lev6, **highest = Lev6** (verified in metadata files dict + `sim.lev_number==6` default load).
- Per-Lev v3 files (from verified local metadata; sizes in bytes): `Lev{k}:Strain_N2.h5` (Lev6: 1,793,186; Lev5: 1,893,203; Lev4: 1,989,875; Lev3: 2,071,343; Lev2: 2,012,295; Lev1: 2,193,881; Lev0: 2,134,549), each with a `Strain_N2.json` sidecar (~2.2 kB); `Lev{k}:Horizons.h5` (~1.48–1.56 MB); `Lev{k}:metadata.json` (~3.3 kB); `Lev{k}:ExtraWaveforms.h5` (Lev6: 16,673,898; others 17.5–20 MB) + `.json` (~17.4 kB). Total for the record is tens of MB in v3 (vs 26.5 GB for the old all-formats Zenodo record 13182440 — v2-era packaging, verified via search/fetch snippet).
- **Which file did the thesis / Giesler use?** Thesis-era (2022) = catalog v2 packaging: `Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5`, extrapolated strain (`Extrapolated_N2.dir`), CoM-corrected — exactly the file present locally on D: (§6.3), dated 15 May 2022. Giesler et al. (*Phys. Rev. X* **9**, 041060 (2019), arXiv:1903.08284) analyse “the GW150914-like NR waveform SXS:BBH:0305” — search-verified snippet: “…highest numerical resolution of the NR waveform. SXS:BBH:0305, but are truncated at a level such that the estimates agree with the next highest resolution.” The exact filename string inside Giesler et al. was **not** directly fetched → **UNVERIFIED** at filename level; at Lev level both thesis (local D: Lev6 file) and Giesler (highest resolution) ⇒ **Lev6, extrapolated N2 strain, (2,2) mode** is the consistent identification. The v3 successor of that same Lev6 data is `Lev6:Strain_N2.h5` (same underlying run, reprocessed: CoM + memory + truncation, §7 — peak |h22| agrees to ~0.05%: v3 loaded 0.389289 vs v2 file 0.389508, verified locally).

### 3.4 Verified loaded-waveform numbers (offline, from cache)

- `sim.h`: `t` (13746,) from 0.4802217394 to 3844.4210478262 (M units); `data` (13746, 77) complex128; `index(2,2)=4`; peak |h22| = 0.3892887 at raw t=3692.6469; late-time h22 mean (last 100 samples) ≈ (4.61e-05 − 1.256e-04j) — small but non-zero, consistent with v3 memory/truncation handling (memory is largest in (ℓ,0) modes; h22 here is the *loaded* object, which already reflects v3 processing — see §7.2 caveat about sample-count mismatch).
- Raw v3 file: `n_times=13869` (file attr / sidecar `validation.n_times`), ℓ∈[2,8]. Loaded object has 13746 samples starting at t≈0.48 vs raw-file/old-file t starting at −107.87 — i.e. the `sxs` loader drops/trims early samples (sidecar `modifications.truncate.tol=1e-10`; exact drop policy **UNVERIFIED** from docs fetched). **Pitfall:** never assume v2 and v3 `t` arrays are sample-identical; align on peak/strain, not index.

---

## 4. Direct file locations for BBH:0305

| Era | File | Where |
|---|---|---|
| v3.0.0 (current, use this) | `Lev6:Strain_N2.h5` (+ `Lev6:Strain_N2.json`) | `sxs.load("SXS:BBH:0305")` → CaltechDATA `https://data.caltech.edu/api/records/zggft-s0306/files/Lev6%3AStrain_N2.h5/content` (link verified in metadata/`sim.files`); any Lev: replace `Lev6`→`Lev{k}` in filename/link per `sim.files` dict. |
| v2.x (thesis) | `Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5` | Old per-simulation records (e.g. Zenodo pattern `…/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5`, ~76 MB at Lev6 for 0305 — size verified locally; Zenodo record URLs for sibling sims verified, 0305’s own v2 Zenodo page **UNVERIFIED** at fetch time — use the D: local copy or `sxs.load("SXS:BBH:0305v2.0/Lev6")` instead). |

---

## 5. χf filter counts on the current catalog (verified by running, §2.3 code)

Run locally 14 Dec 2026: `sxs 2026.0.8`, `df = sxs.load("dataframe", tag="3.0.0")` from cached bz2 → **df.shape (4170, 87)**; `object_types`: BHBH 4150, BHNS 10, NSNS 10; `deprecated`: False 3776 / True 394; **non-deprecated BHBH = 3756** — exactly the paper’s headline number ✓ (394 deprecated are included in the 4170 rows).

Definitions matter. All counts below are BHBH rows, χ∈[0.65,0.75] inclusive:

| Filter | All rows | Non-deprecated only |
|---|---|---|
| `remnant_dimensionless_spin_mag` ∈ [0.65,0.75] | **1341** | **1188** |
| └ + `reference_mass_ratio` ∈ [1,2] | 682 | 586 |
| └ + `initial_mass_ratio` ∈ [1,2] | **597** | 499 |
| └ + `reference_mass_ratio`∈[1,2] + `reference_eccentricity`≤0.01 | **590** | 529 |
| └ + `reference_mass_ratio`∈[1,2] + `reference_eccentricity`<0.1 | 614 | 549 |
| `remnant_dimensionless_spin_z` ∈ [0.65,0.75] | **1127** | 975 |
| └ + `reference_mass_ratio`∈[1,2] | 656 | 560 |
| └ + `initial_mass_ratio`∈[1,2] | 582 | 484 |

Reconciliation with the prompt’s reports:
- “χf∈[0.65,0.75] matches **1200** sims” ≈ **1188** (spin_mag, non-deprecated, BHBH) — plausible rounding, or a slightly different spin column/deprecation handling. **Not** 1341 (all incl. deprecated) and **not** 1127 (spin_z).
- “adding q∈[1,2] gives **597**” = **exactly** spin_mag + `initial_mass_ratio`∈[1,2], all rows incl. deprecated. (With reference q it’s 682/586 — so the earlier run must have used `initial_mass_ratio` and kept deprecated rows. **UNVERIFIED** which code produced the earlier report; the arithmetic match is exact.)
- Thesis “**~590**” (Dec 2022, catalog v2 with only 2,018 sims): on v3.0.0 the combination spin_mag + reference-q∈[1,2] + ecc≤0.01 (all rows) also gives **exactly 590** — suggestive but almost certainly coincidental across catalog versions; the thesis’s exact original filter (eccentricity definition, deprecated policy, v2 denominator) is **UNVERIFIED**. Do not force-fit: pick a definition, document it, pin `tag="3.0.0"`.
- The saved local list `sweep_ids_chi_065_075.json` has **1127** entries = spin_z all-rows count above (verified equality of counts; the file was confirmed to contain SXS:BBH:0305). So the existing Dec-2026 sweep list used `spin_z`, not `spin_mag`. For (near-)aligned remnant spins they coincide; for precessing remnants they differ materially (1341 vs 1127).

Exact sweep-selection code (choose ONE row of the table and stick to it):
```python
import os
os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")
import sxs
df = sxs.load("dataframe", tag="3.0.0")
bbh = df[df["object_types"] == "BHBH"]
sel = bbh[
    bbh["remnant_dimensionless_spin_mag"].between(0.65, 0.75)   # or ..._spin_z
    & bbh["initial_mass_ratio"].between(1, 2)                    # 597 (all) / 499 (non-deprecated)
    & (bbh["reference_eccentricity"] <= 0.01)                    # optional ecc cut -> 590-combo analogue
]
ids_all        = list(sel.index)
ids_undeprecated = list(sel[~sel["deprecated"]].index)
print(len(ids_all), len(ids_undeprecated))
# Then, per id (v3 strain is only ~2 MB/id at highest Lev):
#   sim = sxs.load(sid)          # may raise if deprecated -> handle/skip or ignore_deprecation=True
#   h22 = sim.h.data[:, sim.h.index(2, 2)]
```

---

## 6. Local-data inventory (read-only inspection — what already exists)

### 6.1 WSL sxs cache: `~/astroproject/reproduce/.sxs-cache/` (⇔ `\\wsl.localhost\Ubuntu\home\adi\astroproject\reproduce\.sxs-cache\`)

```
/home/adi/astroproject/reproduce/.sxs-cache/cache/simulations_v3.0.0.bz2     4.0 MB   md5 8adfa887ac8f69e4de5a28fa7c21957b
/home/adi/astroproject/reproduce/.sxs-cache/cache/SXS:BBH:0305v3.0/Lev6:Strain_N2.h5    1,793,186 B   md5 14922ac28898967cfe56ffc769738488  (= catalog value ✓)
/home/adi/astroproject/reproduce/.sxs-cache/cache/SXS:BBH:0305v3.0/Lev6:Strain_N2.json  2.2 kB
```
Sidecar json (verified) key facts: `sxs_format="rotating_paired_diff_multishuffle_bzip2"`, `data_type="h"`, `spin_weight=-2`, `ell_min=2, ell_max=8`, `m_is_scaled_out=true, r_is_scaled_out=true`, `validation.h5_file_size=1793186, n_times=13869, md5sum=14922ac2…`, creators `sxs 2024.0.25` (the version that *produced* the v3 files — older than the local reader 2026.0.8, fine), `spec_version_hist=[["ef51849…","Overall sign change in complex strain h."]]`, `modifications`: extrapolate over CoordRadii 0100…0600 (24 radii), CoM `space_translation=[-0.00149,-0.04668,3.05e-06]`, `boost_velocity≈[1.7e-07,8.4e-06,-2.2e-08]`, `add_memory.integration_start_time=1375.5`, `truncate.tol=1e-10`.

### 6.2 WSL reproduce project: `~/astroproject/reproduce/`

- `data/h0305.npz` (**1.3 MB**, 12 Dec 2026): keys `t, h22, h21, h33, h44, h20, h32`; `t` (13746,) float64, 0.4802217394…3844.4210478262; each h_lm (13746,) complex128. (Derived from the cached v3 Lev6 via `sxs` — t-range matches §3.4 loaded object exactly ✓.)
- `data/metadata_0305.json` (17 kB): full `metadata`/`dataframe`/`files` dump used for §3 (all values above are from this file).
- `data/sweep_ids_chi_065_075.json` (18 kB): JSON list, **1127 ids** (spin_z definition, §5), includes SXS:BBH:0305.
- `data/excitation_grid.h5` (800 B), `data/ringdown_coeffs.h5` (15 kB), `data/old_waveforms_timeseries.pkl` (28 kB) — derived products, not catalog downloads.
- `code/fetch_sxs_0305.py` (2.6 kB): the working v3 fetch script (`SXSCONFIGDIR` pattern in §2.2; dumps metadata json + npz with t/h22/h21/h33/h44/h20/h32). Reuse it; it is the proven local path.
- `results/repro_0305.json` (26 kB), `results/repro_0305.npz` (8.6 kB); `figures/`, `notes/` present.

### 6.3 Windows thesis-era tree: `D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\SXS_BBH_0305v2\`

```
Lev6/
  rhOverM_Asymptotic_GeometricUnits_CoM.h5    76,649,191 bytes   (mtime 15 May 2022)
```
(Only this one file in the tree — verified by recursive listing. WSL path: `/mnt/d/Adi ASUS PC Files/Documents/College/Research/2022 Summer Fellowship/SXS_BBH_0305v2/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5`.) This is the v2 Lev6 CoM extrapolated strain (§7.1): groups `Extrapolated_N2.dir/`, `Extrapolated_N3.dir/`, `Extrapolated_N4.dir/`, `OutermostExtraction.dir/`, each with `Y_l{L}_m{M}.dat` (13869, 3) float64 for ℓ=2..8, all m, plus `History.txt` and `VersionHist.ver` (verified via h5py listing).

### 6.4 Venv & stale config warning

- `ringdown-review/.venv`: Python 3.12.3, `sxs 2026.0.8` installed (§2.2) — **ready to use, no install needed**. UNC path from the prompt verified accessible.
- ⚠️ `reproduce/code/bbh-ringdown/config.py` still hard-codes the **retired** URLs `SXS_CATALOG_URL="https://data.black-holes.org/waveforms/catalog.json"`, `SXS_WAVEFORM_BASE="https://data.black-holes.org/waveforms/catalog"`. Any pipeline importing that config will fail/mislead — update it to the `sxs` API (§2) or delete those constants. (Noted, not edited — read-only task.)
- **Bottom line: no download is required for BBH:0305 at highest resolution in either v2 or v3.** Downloads would only be needed for (a) other Levs of 0305 for convergence checks (Lev0–5 Strain_N2.h5, ~2 MB each, via `sxs.load("SXS:BBH:0305v3.0/Lev{k}")`), (b) `Horizons.h5`/`ExtraWaveforms.h5` if wanted, or (c) sweep waveforms for the other ~500–1100 ids (~2 MB strain each in v3 — budget selectively, don’t pull ExtraWaveforms/finite-radii files).

---

## 7. File formats & pitfalls (v2 → v3, extrapolated vs CCE, units)

### 7.1 Two on-disk formats — do not mix readers

**v2 (thesis) — NRAR-like, human-readable with h5py:**
```python
import h5py, numpy as np
f = h5py.File("Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5", "r")
a = f["Extrapolated_N2.dir/Y_l2_m2.dat"][:]        # (13869, 3) float64
t, h22 = a[:, 0], a[:, 1] + 1j * a[:, 2]           # columns: t, Re(r*h_lm/M?), Im(...)
# also: Extrapolated_N3/N4.dir, OutermostExtraction.dir; "Outer" = outermost radius
#        corrected for time dilation + areal radius (Simulation docstring).
```
Verified locally: (13869,3), t −107.867…3844.422, peak |h22| 0.389508.

**v3 (current) — opaque compressed, must go through `sxs`:**
```
Lev6:Strain_N2.h5  →  single dataset "data" (void/compound, ~1.79 MB), attrs:
  ell_min=2, ell_max=8, n_times=13869, sxs_format="rotating_paired_diff_multishuffle_bzip2", shuffle_widths=[...]
```
Raw `h5py` reads garbage/opaque bytes — this is by design (“new waveform format, typically 6× more compressed… handled seamlessly by the `sxs` package” — catalog-update post). Reading code is §2.5 (`sim.h.t`, `sim.h.data[:, sim.h.index(l,m)]`). The `.json` sidecar is *not* data — only provenance (format string, versions, md5, modifications).

### 7.2 Differences v2→v3 that affect ringdown fits

1. **Memory added.** v3 waveforms “exhibit gravitational-wave memory” (paper + docs): ringdowns do **not** decay to 0, chiefly in (ℓ,0) modes for even ℓ, but also others if asymmetric. Evidence in sidecar: `add_memory.integration_start_time=1375.5` (= relaxation time). For (2,2)-only fits the effect is small (late h22 tail ~1e-4, §3.4) but for (2,0)/(3,0)/(4,0) source-factor work it is first-order. To compare with v2/Giesler-era (no memory): `h.remove_memory(sim.metadata.relaxation_time)`. Decide explicitly which convention the reproduction uses and document it.
2. **CoM correction (re-done).** v3 applies space translation + boost (sidecar values §6.1) putting the waveform in the binary centre-of-mass frame. v2 `_CoM` files already had a CoM correction — but **not necessarily the same numbers**. Don’t mix v2 `_CoM` with v3 for the same mode without checking.
3. **Truncation / time grids differ.** v3 sidecar `truncate.tol=1e-10`; loaded v3 `t` starts at 0.4802 with 13746 samples vs v2 13869 samples from −107.87. Re-derive t_peak from |h22| on whichever array you load; never reuse v2 indices on v3 arrays.
4. **Possible overall sign/phase convention change.** Sidecar `spec_version_hist` notes “Overall sign change in complex strain h” in the SpEC history for this file. Absolute phase/sign of h_lm may flip v2↔v3 — fits that absorb an overall complex amplitude per mode are immune; fits that compare phases across versions are not. **UNVERIFIED** whether the *published* v3 Strain_N2.h5 differs in sign from the D: v2 file (peak magnitudes agree; a sign check needs a phase-aligned comparison — do it before claiming agreement).
5. **Deprecation.** 282 of the 2,018 v2 sims were deprecated in v3 (394 deprecated rows total in the v3.0.0 dataframe incl. newly-uploaded-deprecated). BBH:0305 survived undeprecated. For sweep lists, deprecated rows still load only with explicit version/`ignore_deprecation=True` — decide policy up front (counts in §5 show it changes N by ~10–20%).

### 7.3 Extrapolated vs CCE vs finite-radii — use the right one

- **`Strain_N2.h5` (v3) / `rhOverM_Asymptotic_GeometricUnits_CoM.h5` with `Extrapolated_N2.dir` (v2) = extrapolated strain**: finite-radius extraction (v3 sidecar lists 24 CoordRadii 100…600) polynomially extrapolated in 1/r to infinity, order N=2. This is what Giesler/thesis-era work used, and what `sim.h` returns by default. Giesler et al.’s t_peak offsets (peak of h, then peak luminosity of h, Ψ4, … ~7M/10M/11M later) presuppose strain `h_lm`, not Ψ4.
- **CCE (Cauchy-characteristic extraction)** waveforms propagate to ℐ⁺ in Bondi gauge and natively include memory + correct BMS frame; SXS hosts a *separate* Ext-CCE comparison database (https://data.black-holes.org/waveforms/extcce_catalog.html — search-verified existence/purpose, contents **UNVERIFIED** by fetch). Recent literature (Mitman et al.-style, via fetched snippets) adds memory to extrapolated strains via BMS balance laws to match CCE. **CCE ≠ Strain_N2:** do not substitute one for the other in a reproduction of Giesler/thesis numbers.
- **`ExtraWaveforms.h5` (v3, ~17 MB/Lev): contents UNVERIFIED** from fetched pages/metadata listing alone (likely additional extraction/orders/Ψ4/CCE products — its `.json` sidecar would say; not downloaded/read here per no-download instruction, and not present locally beyond the filename in `sim.files`). Don’t assume it contains CCE h_lm without inspecting its sidecar/`sxs`-loaded keys.
- **Finite-radii files (`rh_FiniteRadii_CodeUnits.h5`, ~500 MB/Lev in v2 packaging)** are raw extraction-sphere data — never the thesis/Giesler input; avoid downloading them.
- `sim.psi4` is independently computed (not ¿dh/dt of sim.h) — docs explicitly recommend `h` unless Ψ4 is specifically required.

### 7.4 Units

- Catalog internal units: **geometric, total mass M=1** (`initial_mass1+initial_mass2=1` ADM-normalised-ish; `remnant_mass` is a fraction of M). Times/frequencies in units of M (and 1/M). `Strain_N2` data_info: `data_type="h"`, `r_is_scaled_out=true, m_is_scaled_out=true` ⇒ stored quantity is **r·h/M** (dimensionless, the standard `rhOverM` amplitude; peak |h22|≈0.389 is this quantity at ℐ⁺). v2 `Y_l2_m2.dat` columns are (t/M, Re, Im) of the same r·h/M quantity for `rhOverM_Asymptotic_*` files (old documentation table fetched: `Y_l[L]_m[M].dat = (t/M_Ch, Re[R_areal Q_lm], Im[…])` for asymptotic files; finite-radii variant uses code units — don’t confuse). For QNM fitting in M-units no rescaling is needed; only convert if comparing to a physical-mass (e.g. 65 M⊙ GW150914) axis.
- Mass ratio convention: q = m_heavier/m_lighter ≥ 1 (`initial_mass_ratio`, `reference_mass_ratio` both ≥1; some literature tables quote 1/q — always check).

---

## 8. Copy-paste recipes

### 8.1 Fresh machine (if cache were missing)
```bash
python3.12 -m venv .venv && .venv/bin/pip install sxs   # >=3.12 required by sxs 2026.0.8
```
```python
import os
os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")  # local cache location
import sxs
sxs.write_config(download=True, cache=True)   # optional, docs-recommended
df = sxs.load("dataframe", tag="3.0.0")
sim = sxs.load("SXS:BBH:0305")                # downloads ONLY Lev6:Strain_N2.h5 (+json) on .h access
print(sxs.cite("SXS:BBH:0305"))               # BibTeX for code + catalog + this sim
```

### 8.2 Offline from the existing local cache (this machine — verified)
```python
import os
os.environ["SXSCONFIGDIR"] = "/home/adi/astroproject/reproduce/.sxs-cache"
import sxs, numpy as np
df = sxs.load("dataframe", tag="3.0.0")       # uses cache/simulations_v3.0.0.bz2, no network
sim = sxs.load("SXS:BBH:0305")                # Simulation_v3 Lev6, from cache
h = sim.h
np.savez_compressed("h0305_check.npz", t=h.t,
                    h22=h.data[:, h.index(2, 2)], h21=h.data[:, h.index(2, 1)],
                    h33=h.data[:, h.index(3, 3)], h44=h.data[:, h.index(4, 4)],
                    h20=h.data[:, h.index(2, 0)], h32=h.data[:, h.index(3, 2)])
```
(This reproduces the existing `data/h0305.npz` keys/shape — verified.)

### 8.3 Reading the thesis-era v2 file (D: copy)
```python
import h5py, numpy as np
path = r"D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5"
with h5py.File(path, "r") as f:
    a = f["Extrapolated_N2.dir/Y_l2_m2.dat"][:]
t, h22 = a[:, 0], a[:, 1] + 1j * a[:, 2]
```

---

## 9. Sources fetched (verification trail)

1. https://www.black-holes.org/2025/05/19/catalog-update — v3 announcement, URLs, 3,756 count, new format.
2. https://data.black-holes.org/ → /simulations/index.html; https://data.black-holes.org/waveforms/catalog.html (`Deprecated: … new catalog page`); https://data.black-holes.org/waveforms/news.html (BBH:0305 added 11 Feb 2016, GW150914 params); raw HTML of new simulations page (marimo app, `sxscatalog==3.0.26`, dynamic latest tag, `sxs.load("dataframe", tag=…)` instructions).
3. https://arxiv.org/abs/2505.13378 (+ HTML via search) — v3 paper, CQG 42 195017, DOI, 3,756, memory/CoM corrections.
4. https://arxiv.org/abs/1904.04831 — v2 paper, CQG 36 195006, 2,018 sims, old URL www.black-holes.org/waveforms.
5. https://pypi.org/project/sxs/ — sxs 2026.0.8 (24 Nov 2026), Python≥3.12, install/API/memory note. https://github.com/sxs-collaboration/sxs — README API (`sxs.load("dataframe", tag="3.0.0")`, `sim.h`, `remove_memory`, cite).
6. https://github.com/sxs-collaboration/sxscatalogdata/tags — latest catalog tag v3.0.0 (14 May 2025). https://zenodo.org/records/15415231 — v3.0.0 archive DOI 10.5281/zenodo.15415231 (5.6 MB metadata zip).
7. https://sxs.readthedocs.io/en/main/ + /en/main/api/simulation/ — install, config (`SXSCONFIGDIR`, `write_config`), Simulation factory (version/Lev/extrapolation/deprecation semantics, `files` dict shape), WaveformModes (`h.t/data/index/LM`).
8. https://arxiv.org/abs/1903.08284 + PRX PDF search snippets — Giesler et al. 2019, GW150914-like SXS:BBH:0305, highest resolution.
9. arXiv:1606.03952 table (via search fetch) — BBH:0305 q=1.221, Mf=0.9520, χf=0.6921. arXiv:1804.03704 Table I — q=1.22, χ1z=0.330, χ2z=−0.439, χeff=−0.016, 15.2 orbits.
10. Local (read-only): WSL cache listing + md5s, `Lev6:Strain_N2.json` sidecar, `data/metadata_0305.json`, `code/fetch_sxs_0305.py`, `code/bbh-ringdown/config.py` (stale URLs), `data/h0305.npz` + `sweep_ids_chi_065_075.json` (1127) shapes via venv python; offline `sxs.load("dataframe", tag="3.0.0")` counts (§5) and `sxs.load("SXS:BBH:0305")` object inspection (§3.4); h5py key listing of both D: v2 file and WSL v3 file (§7.1).

**UNVERIFIED items (explicit):** exact date old catalog page was banner-deprecated; rendered (JS) contents of the new simulations web table; `sxscatalog` PyPI page details (bot challenge); contents of v3 `ExtraWaveforms.h5`; exact filename string used by Giesler et al. (Lev6/N2 identification is by highest-resolution statement + local thesis file); literal `Out[1]` key in any catalog-native file (absent in both local files); thesis’s exact original ~590 filter definition; whether any catalog tag newer than v3.0.0 exists after the fetch date (re-check via `sxs.load` latest-tag message); v2↔v3 overall-sign equality for BBH:0305 (needs phase-aligned comparison).
