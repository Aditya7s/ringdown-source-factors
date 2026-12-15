#!/usr/bin/env python
"""
Stage 3.5 — Oshita & Cardoso (2024, arXiv:2407.02563) time-shift /
normalization-convention check, applied to our stage-2 E^(ZB) grid.

The conversion between Zhang-Berti-normalized excitation factors and
Oshita's strain-normalized ones is (verified numerically in
docs/02 Sec. 9.2):
    E^(O) = E^(ZB) / [(2 omega)^2 exp(2i omega t_s(a))]
where t_s(a) is Oshita Table VI's time-shift table. Oshita & Cardoso's
reconstruction program hinges on getting exactly this convention
(including t_s) right; here we quantify how much |E^(O)| depends on the
interpolation scheme for t_s(a) (linear vs PCHIP vs cubic spline),
comparing against the stage-1 Mathematica driver values (which used
Mathematica Interpolation[], default cubic Hermite) at a=0.692085.

Pure numpy/scipy: runs on Windows Python.
"""
import csv
import json
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = HERE / "results"
OUT.mkdir(parents=True, exist_ok=True)

TS_TABLE = np.array([[0.3, 0.146100], [0.4, 0.262800], [0.5, 0.424605],
                     [0.6, 0.649046], [0.7, 0.962042], [0.8, 1.424616],
                     [0.9, 2.227500], [0.99, 4.778240]])
A_TARGET = 0.6920851868170296
MF = 0.9520329397043087

variants = {
    "linear": lambda a: float(np.interp(a, TS_TABLE[:, 0], TS_TABLE[:, 1])),
    "pchip": lambda a: float(PchipInterpolator(TS_TABLE[:, 0],
                                               TS_TABLE[:, 1])(a)),
    "cubic_natural": lambda a: float(CubicSpline(
        TS_TABLE[:, 0], TS_TABLE[:, 1], bc_type="natural")(a)),
    "cubic_notaknot": lambda a: float(CubicSpline(
        TS_TABLE[:, 0], TS_TABLE[:, 1])(a)),
}
for name, f in variants.items():
    print(f"t_s({A_TARGET}) [{name}] = {f(A_TARGET):.6f}")

# stage-2 python E_ZB at a_target + stage-1 qnm omegas (total-mass units)
EZB = {}
with open(ROOT / "reproduction" / "02_thesis_python_only" / "results"
          / "tables" / "excitation_factors_python.csv", newline="") as f:
    for row in csv.DictReader(f):
        if float(row["a"]) == A_TARGET:
            EZB[int(row["n"])] = complex(float(row["EZB_re"]),
                                         float(row["EZB_im"]))
om_total = {}
with open(ROOT / "reproduction" / "01_thesis_python_mathematica"
          / "results" / "tables" / "qnm_omegas_0305.csv", newline="") as f:
    for row in csv.DictReader(f):
        om_total[int(row["n"])] = complex(
            float(row["omega_total_mass_re"]),
            float(row["omega_total_mass_im"])) * MF  # M=1 units

mma_EO = {}
with open(ROOT / "reproduction" / "01_thesis_python_mathematica"
          / "mathematica" / "results" / "excitation_factors_mathematica.csv",
          newline="") as f:
    for row in csv.DictReader(f):
        if float(row["a"]) == A_TARGET:
            mma_EO[int(row["n"])] = complex(float(row["EO_re"]),
                                            float(row["EO_im"]))

rows = []
for n in range(8):
    w = om_total[n]
    row = {"n": n, "abs_EO_mma": float(abs(mma_EO[n]))}
    for name, f in variants.items():
        eo = EZB[n] / ((2 * w) ** 2 * np.exp(2j * w * f(A_TARGET)))
        row[f"abs_EO_{name}"] = float(abs(eo))
        row[f"relerr_{name}_pct_vs_mma"] = float(
            100 * (abs(eo) / abs(mma_EO[n]) - 1))
    rows.append(row)
    print(f"n={n}: MMA |EO|={abs(mma_EO[n]):.6f} " +
          " ".join(f"{k}={row[f'relerr_{k}_pct_vs_mma']:+.2f}%"
                   for k in variants))

with open(OUT / "ts_sensitivity.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
(HERE / "results" / "ts_sensitivity.json").write_text(json.dumps({
    "t_s_at_target": {k: f(A_TARGET) for k, f in variants.items()},
    "rows": rows}, indent=1))
print("saved", OUT / "ts_sensitivity.csv")
