#!/usr/bin/env python
"""Generate QNM cache for visual 5 (and 6).

Run in WSL venv (has `qnm` 0.4.4):
  wsl -d Ubuntu -- bash -lc "/home/adi/google-antigravity/bbh-simulation/.venv/bin/python /mnt/c/.../visuals/scripts/generate_qnm_cache_wsl.py"

Writes visuals/data/qnm_omega_22n_vs_spin.csv with M_f*omega_22n(a) and the
spheroidal eigenvalue A_22n(a) for a = 0, 0.025, ..., 0.9 and n = 0..7,
(s, l, m) = (-2, 2, 2). If the cache already exists next to this script's
project tree it is (re)written deterministically; the animation script
(qnm_spectrum_vs_spin.py) only reads the CSV, so it runs on plain
Windows Python without qnm.
"""
import csv
import sys
from pathlib import Path

try:  # qnm 0.4.4 + scipy>=1.17 shim (see stage-1 fit_bbh0305.py)
    import scipy.optimize.nonlin
    if not hasattr(scipy.optimize.nonlin, "NoConvergence"):
        scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence
except Exception:
    pass

import qnm  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "data" / "qnm_omega_22n_vs_spin.csv"
OUT.parent.mkdir(parents=True, exist_ok=True)

SPINS = [round(0.025 * i, 10) for i in range(0, 37)]  # 0 .. 0.9
# ensure the exact remnant spin of BBH:0305 is in the grid
SPINS = sorted(set(SPINS) | {0.6920851868170296, 0.8})

rows = []
for a in SPINS:
    for n in range(8):
        ms = qnm.modes_cache(s=-2, l=2, m=2, n=n)
        w, A, E = ms(a=a)  # M_f*omega, A_lmn, excitation factor (qnm internal norm)
        w, A = complex(w), complex(A)
        rows.append([a, n, w.real, w.imag, A.real, A.imag, -1.0 / w.imag])
        print(f"a={a:.6f} n={n} Mf*w={w:.6f} tau/Mf={-1/w.imag:.3f}", flush=True)

with open(OUT, "w", newline="") as f:
    wr = csv.writer(f)
    wr.writerow(["a", "n", "Mf_omega_re", "Mf_omega_im", "A_re", "A_im", "tau_over_Mf"])
    wr.writerows(rows)
print("wrote", OUT, len(rows), "rows")
