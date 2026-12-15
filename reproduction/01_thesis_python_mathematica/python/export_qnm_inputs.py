#!/usr/bin/env python
"""Export qnm frequencies (and thesis nu seeds) for the Mathematica MST driver.

Thesis workflow (Sec. 3.3): Python `qnm` package -> omega_lmn table ->
Mathematica (spheroidal eigenvalues sAlm + MST nu/B amplitudes -> E_lmn).
This script reproduces that handoff for a = 0.7 (Oshita Table I check),
a = 0.692085186817 (SXS:BBH:0305 remnant; checked against the thesis's
saved qnmExF.csv row 305) and a = 0.8, n = 0..3 (Zhang-Berti check).

nu seeds: nearest-spin rows of the thesis archive NuValues.csv
(data/sxs/thesis_sweep_2022/), stored on the (-nu-1) branch exactly as the
thesis Mathematica driver consumed them.

Outputs: ../mathematica/data/qnm_inputs.csv, ../mathematica/data/nu_seeds.csv
Run in the WSL venv with qnm:
  python export_qnm_inputs.py
"""
import csv
import re
from pathlib import Path

import numpy as np
import scipy.optimize
try:
    import scipy.optimize.nonlin
    if not hasattr(scipy.optimize.nonlin, "NoConvergence"):
        scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence
except Exception:
    pass
import qnm

HERE = Path(__file__).resolve().parent
STAGE1 = HERE.parent
ROOT = STAGE1.parents[1]
OUT = STAGE1 / "mathematica" / "data"
OUT.mkdir(parents=True, exist_ok=True)

TARGETS = [(0.7, 7), (0.6920851868170296, 7), (0.8, 3)]


def parse_mma_complex(s):
    s = s.strip().strip("()").replace(" ", "")
    s = s.replace("*^", "e").replace("*I", "j")
    return complex(s)


# thesis nu grid
nu_rows = []
with open(ROOT / "data" / "sxs" / "thesis_sweep_2022" / "NuValues.csv",
          newline="") as f:
    for row in csv.DictReader(f):
        nu_rows.append((float(row["Spin"]),
                        [parse_mma_complex(row[f"Nu{n}"]) for n in range(8)]))
nu_rows.sort(key=lambda r: r[0])


def nu_seed(a, n):
    spin, nus = min(nu_rows, key=lambda r: abs(r[0] - a))
    return spin, nus[n]


# seed-spin omegas (for Mathematica nu continuation fallback when a target
# spin lies outside the thesis nu grid, e.g. a=0.8 seeded from a=0.7497)
SEED_SPINS = sorted({min(nu_rows, key=lambda r: abs(r[0] - a))[0]
                     for a, _ in TARGETS})
with open(OUT / "omega_seedspins.csv", "w", newline="") as f3:
    w3 = csv.writer(f3)
    w3.writerow(["a", "n", "omega_re", "omega_im"])
    for a in SEED_SPINS:
        for n in range(3 + 1):
            ms = qnm.modes_cache(s=-2, l=2, m=2, n=n)
            om, _, _ = ms(a=a)
            w3.writerow([a, n, complex(om).real, complex(om).imag])

with open(OUT / "qnm_inputs.csv", "w", newline="") as f, \
        open(OUT / "nu_seeds.csv", "w", newline="") as f2:
    w = csv.writer(f)
    w.writerow(["a", "n", "omega_re", "omega_im"])
    w2 = csv.writer(f2)
    w2.writerow(["a", "n", "nu_seed_re", "nu_seed_im", "seed_spin"])
    for a, nmax in TARGETS:
        for n in range(nmax + 1):
            ms = qnm.modes_cache(s=-2, l=2, m=2, n=n)
            om, alm, _ = ms(a=a)
            om = complex(om)
            w.writerow([a, n, om.real, om.imag])
            sspin, nu = nu_seed(a, n)
            w2.writerow([a, n, nu.real, nu.imag, sspin])
            print(f"a={a} n={n}: omega={om} A={complex(alm)} "
                  f"nu_seed={nu} (spin {sspin})")
print("wrote", OUT / "qnm_inputs.csv", OUT / "nu_seeds.csv")
