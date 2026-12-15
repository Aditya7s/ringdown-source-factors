#!/usr/bin/env python
"""
Stage 3.10 — SXS catalog v3.0.0 (Scheel et al. 2025, arXiv:2505.13378):
reproduce the catalog-level numbers behind the thesis sweep.

  * new catalog site: https://data.black-holes.org/simulations/index.html
    (old data.black-holes.org/waveforms/catalog.html is deprecated)
  * python `sxs` package: df = sxs.load("dataframe", tag="3.0.0")
  * headline: 3756 non-deprecated BHBH simulations (paper)
  * thesis sweep filter reconciliation (chi_f in [0.65, 0.75]):
      all BHBH = 1341; non-deprecated = 1188 ("~1200" in earlier audits)
      + initial q in [1,2] (all) = 597
      + reference q in [1,2] and ecc <= 0.01 (all) = 590  <- thesis "~590"
  * SXS:BBH:0305 metadata: q=1.2212, M_f=0.95203, chi_f=0.692085, Lev6.

Offline: uses the pre-existing WSL cache
~/astroproject/reproduce/.sxs-cache (simulations_v3.0.0.bz2 + Lev6 files).
No waveform downloads. Run with the ringdown-review venv:
  SXSCONFIGDIR=/home/adi/astroproject/reproduce/.sxs-cache \
    ~/astroproject/ringdown-review/.venv/bin/python query_sxs_v3_catalog.py
(Windows invocation: run inside WSL with the /mnt/c/... path.)
"""
import json
import os
from pathlib import Path

os.environ.setdefault("SXSCONFIGDIR",
                      "/home/adi/astroproject/reproduce/.sxs-cache")

import sxs  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE / "results"
OUT.mkdir(parents=True, exist_ok=True)

df = sxs.load("dataframe", tag="3.0.0")
print(f"sxs {sxs.__version__}  dataframe shape={df.shape}")

bhbh = df[df["object_types"] == "BHBH"]
nondep = bhbh[~bhbh["deprecated"].astype(bool)]
print(f"BHBH total={len(bhbh)}  non-deprecated={len(nondep)} "
      f"(paper headline: 3756)")

chi_col = "remnant_dimensionless_spin_mag"
band = bhbh[(bhbh[chi_col] >= 0.65) & (bhbh[chi_col] <= 0.75)]
band_nd = band[~band["deprecated"].astype(bool)]
print(f"chi_f in [0.65,0.75]: all={len(band)} non-deprecated={len(band_nd)}")

f1 = band[(band["initial_mass_ratio"] >= 1) & (band["initial_mass_ratio"] <= 2)]
print(f"+ initial_mass_ratio in [1,2] (all): {len(f1)}")

f2 = band[(band["reference_mass_ratio"] >= 1)
          & (band["reference_mass_ratio"] <= 2)
          & (band["reference_eccentricity"] <= 0.01)]
print(f"+ reference_mass_ratio in [1,2] & ecc<=0.01 (all): {len(f2)}")

row = df.loc["SXS:BBH:0305"]
meta0305 = {
    "q_initial": float(row["initial_mass_ratio"]),
    "q_reference": float(row["reference_mass_ratio"]),
    "M_f": float(row["remnant_mass"]),
    "chi_f": float(row["remnant_dimensionless_spin_mag"]),
    "ecc_reference": float(row["reference_eccentricity"]),
    "chi1z_reference": float(row["reference_dimensionless_spin1_z"]),
    "chi2z_reference": float(row["reference_dimensionless_spin2_z"]),
    "deprecated": bool(row["deprecated"]),
}
print("SXS:BBH:0305:", meta0305)

summary = {
    "sxs_version": sxs.__version__,
    "catalog_tag": "3.0.0",
    "dataframe_rows": int(len(df)),
    "bhbh_total": int(len(bhbh)),
    "bhbh_nondeprecated": int(len(nondep)),
    "band_chi_065_075_all": int(len(band)),
    "band_chi_065_075_nondeprecated": int(len(band_nd)),
    "band_plus_initial_q_1_2_all": int(len(f1)),
    "band_plus_reference_q_1_2_ecc_le_001_all": int(len(f2)),
    "bbh0305": meta0305,
}
(OUT / "sxs_v3_counts.json").write_text(json.dumps(summary, indent=1))
print("wrote", OUT / "sxs_v3_counts.json")

assert len(nondep) == 3756, len(nondep)
assert len(band) == 1341, len(band)
assert len(f1) == 597, len(f1)
assert len(f2) == 590, len(f2)
assert abs(meta0305["chi_f"] - 0.6920851868170296) < 1e-9
print("ALL CHECKS PASSED")
