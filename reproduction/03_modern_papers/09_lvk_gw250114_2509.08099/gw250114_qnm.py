#!/usr/bin/env python
"""
Stage 3.9 — GW250114 Kerr QNM frequencies (LVK 2025, arXiv:2509.08099).

LVK's spectroscopy analysis fits the (2,2,0)+(2,2,1) overtone model to the
GW250114 ringdown and finds the mode frequencies consistent with Kerr at
the remnant (M_f, chi_f) inferred from the full IMR signal. This script
computes the Kerr predictions with the `qnm` package at the published
remnant parameters (Abac et al. 2025b, via the GW250114 discovery values:
M_f = 62.7 Msun, chi_f = 0.68, z = 0.09) for the modes LVK constrain:
(2,2,0), (2,2,1) and (4,4,0) — frequencies in source frame and
redshifted (observed) frame, damping times, and Q-factors.

Run in WSL bbh-simulation venv:
  /home/adi/google-antigravity/bbh-simulation/.venv/bin/python gw250114_qnm.py
"""
import csv
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE / "results"
OUT.mkdir(parents=True, exist_ok=True)

try:
    import scipy.optimize.nonlin
    if not hasattr(scipy.optimize.nonlin, "NoConvergence"):
        scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence
except Exception:
    pass
import qnm

MF_MSUN = 62.7
CHI_F = 0.68
Z = 0.09
TSUN = 4.925490947e-6  # seconds per solar mass (GM_sun/c^3)

rows = []
for (l, m, n) in [(2, 2, 0), (2, 2, 1), (4, 4, 0)]:
    ms = qnm.modes_cache(s=-2, l=l, m=m, n=n)
    w, A, _ = ms(a=CHI_F)  # M_f * omega, M=1 units
    w = complex(w)
    mf_sec = MF_MSUN * TSUN
    f_src = w.real / (2 * np.pi * mf_sec)
    tau_src = mf_sec / (-w.imag)
    rows.append({
        "mode": f"{l}{m}{n}", "Mf_omega_re": w.real, "Mf_omega_im": w.imag,
        "f_source_Hz": float(f_src), "tau_source_s": float(tau_src),
        "f_observed_Hz": float(f_src / (1 + Z)),
        "tau_observed_s": float(tau_src * (1 + Z)),
        "Q_quality_factor": float(abs(w.real / (2 * w.imag))),
    })
    print(f"({l},{m},{n}): Mf*omega={w:.6f} f_src={f_src:.2f} Hz "
          f"tau={tau_src*1e3:.3f} ms f_obs={f_src/(1+Z):.2f} Hz")

with open(OUT / "gw250114_qnm_frequencies.csv", "w", newline="") as f:
    wtr = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    wtr.writeheader()
    wtr.writerows(rows)
(OUT / "gw250114_summary.json").write_text(json.dumps({
    "Mf_Msun_source_frame": MF_MSUN, "chi_f": CHI_F, "z": Z,
    "modes": rows}, indent=1))
print("saved", OUT / "gw250114_qnm_frequencies.csv")
