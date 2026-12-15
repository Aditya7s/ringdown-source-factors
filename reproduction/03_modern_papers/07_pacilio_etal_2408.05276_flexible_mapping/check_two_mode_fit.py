#!/usr/bin/env python
"""Addendum: is the Pacilio-vs-stage1 (2,2,1) gap at 20M a definition
effect? Refit BBH:0305 h22 at t0=20M with ONLY n=0,1 (Pacilio-style
two-mode extraction window) vs the stage-1 joint N=7 fit."""
import csv
from pathlib import Path

import numpy as np
from scipy.linalg import lstsq

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
d = np.load(ROOT / "data" / "sxs" / "h0305.npz")
t_abs, h22 = d["t"], d["h22"]
t = t_abs - float(t_abs[np.argmax(np.abs(h22))])

omegas = []
with open(ROOT / "reproduction" / "01_thesis_python_mathematica"
          / "results" / "tables" / "qnm_omegas_0305.csv", newline="") as f:
    for row in csv.DictReader(f):
        omegas.append(complex(float(row["omega_total_mass_re"]),
                              float(row["omega_total_mass_im"])))
omegas = np.array(omegas)

for N in [1, 7]:
    for t0 in [20.0, 0.0]:
        m = (t >= t0) & (t <= 90.0)
        A = np.exp(-1j * np.outer(t[m] - t0, omegas[: N + 1]))
        C, *_ = lstsq(A, h22[m])
        print(f"N={N} t0={t0}: |C0|={abs(C[0]):.4f} |C1|={abs(C[1]):.4f} "
              f"ratio={abs(C[1])/abs(C[0]):.3f}")
print("Pacilio: t20 rel amp221 = 0.125 +/- 0.010 ; t0 rel = 3.936 +/- 0.303")
