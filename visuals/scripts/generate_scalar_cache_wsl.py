#!/usr/bin/env python
"""Scalar (s=0) fundamental QNM cache for the teukolsky_potential figure.

Run in the WSL venv (has qnm):
  wsl -d Ubuntu -- bash -lc "/home/adi/google-antigravity/bbh-simulation/.venv/bin/python /mnt/c/.../visuals/scripts/generate_scalar_cache_wsl.py"
Writes visuals/data/qnm_scalar_fundamental.csv:
  a, Mf_omega_scal_re/im, A_scal_re/im  for (s,l,m,n)=(0,2,2,0).
"""
import csv
from pathlib import Path

try:
    import scipy.optimize.nonlin
    if not hasattr(scipy.optimize.nonlin, "NoConvergence"):
        scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence
except Exception:
    pass
import qnm  # noqa

OUT = Path(__file__).resolve().parent.parent / "data" / "qnm_scalar_fundamental.csv"
ms = qnm.modes_cache(s=0, l=2, m=2, n=0)
rows = []
for a in (0.0, 0.5, 0.6920851868170296, 0.8, 0.9):
    w, A, E = ms(a=a)
    w, A = complex(w), complex(A)
    rows.append([a, w.real, w.imag, A.real, A.imag])
    print(f"a={a} scalar w={w:.6f} A={A:.6f}", flush=True)
with open(OUT, "w", newline="") as f:
    wr = csv.writer(f)
    wr.writerow(["a", "Mf_omega_re", "Mf_omega_im", "A_re", "A_im"])
    wr.writerows(rows)
print("wrote", OUT)
