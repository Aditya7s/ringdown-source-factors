#!/usr/bin/env python
"""
Stage 3.8 — Magana Zertuche et al. (2024, arXiv:2408.05300) NRSur3dq8_RD
ringdown surrogate (via the `surfinBH` package, Fit3dq8_RD) test on
SXS:BBH:0305.

The model predicts remnant (M_f, chi_f) and complex QNM amplitudes
A_(l,m,n,p) at 20M after the peak, in the remnant superrest frame,
trained on non-precessing SXS simulations (q<=8, |chi_z|<=0.8).

Test: BBH:0305 progenitors (q=1.2212, chi1z=+0.330, chi2z=-0.440)
  * M_f, chi_f vs SXS v3.0.0 metadata (0.95203, 0.692085)
  * |(2,2,0,1)|, |(2,2,1,1)| amplitudes vs the stage-1 two-mode fit at
    t0=20M (|C0|=0.1782, |C1|=0.0231 from check_two_mode_fit.py in 07_*;
    recomputed here for self-containment)

Run in WSL bbh-simulation venv (surfinBH pip-installed; first load may
download the fit data file):
  /home/adi/google-antigravity/bbh-simulation/.venv/bin/python \
      test_nrsur3dq8rd_0305.py
"""
import csv
import json
from pathlib import Path

import numpy as np
from scipy.linalg import lstsq
import surfinBH

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = HERE / "results"
OUT.mkdir(parents=True, exist_ok=True)

Q = 1.2212024489714988
CHI_A = np.array([0.0, 0.0, 0.32997399703936237])
CHI_B = np.array([0.0, 0.0, -0.4399431407122121])
MF_SXS, CHF_SXS = 0.9520329397043087, 0.6920851868170296

fit = surfinBH.LoadFits("NRSur3dq8_RD")
mf, mf_err = fit.mf(Q, CHI_A, CHI_B)
chif, chif_err = fit.chif(Q, CHI_A, CHI_B)
print(f"M_f: RD={mf:.6f}+/-{mf_err:.6f}  SXS={MF_SXS:.6f}  "
      f"relerr={100*(mf/MF_SXS-1):+.3f}%")
print(f"chi_f: RD={chif:.6f}+/-{chif_err:.6f}  SXS={CHF_SXS:.6f}  "
      f"relerr={100*(chif/CHF_SXS-1):+.3f}%")

mf2, chif2, qnm, mf2e, chif2e, qnm_e = fit.all(
    Q, CHI_A, CHI_B, modes=[(2, 2, 0, 1), (2, 2, 1, 1)])
print("all(): mf", mf2, "chif", chif2)
print("QNM dict:", qnm)
print("QNM err dict:", qnm_e)

# stage-1 two-mode refit at t0=20M (self-contained)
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
m = (t >= 20.0) & (t <= 90.0)
A = np.exp(-1j * np.outer(t[m] - 20.0, omegas[:2]))
C, *_ = lstsq(A, h22[m])
print(f"stage1 two-mode t0=20: |C0|={abs(C[0]):.6f} |C1|={abs(C[1]):.6f} "
      f"ratio={abs(C[1])/abs(C[0]):.4f}")

def qnm_amp(mode):
    v = qnm.get(mode, qnm.get(str(mode)))
    return v

rows = []
for mode, cfit in [((2, 2, 0, 1), C[0]), ((2, 2, 1, 1), C[1])]:
    v = qnm_amp(mode)
    if v is None:
        print("mode", mode, "not in dict keys:", list(qnm.keys()))
        continue
    rows.append({"mode": str(mode), "RD_amp_re": float(np.real(v)),
                 "RD_amp_im": float(np.imag(v)),
                 "abs_RD": float(abs(v)), "abs_stage1_two_mode": float(abs(cfit)),
                 "rel_err_pct": float(100 * (abs(v) / abs(cfit) - 1))})
    print(mode, "RD |A|=", abs(v), "stage1 |C|=", abs(cfit),
          "relerr=", rows[-1]["rel_err_pct"], "%")

summary = {"mf_RD": float(mf), "mf_err": float(mf_err), "mf_SXS": MF_SXS,
           "chif_RD": float(chif), "chif_err": float(chif_err),
           "chif_SXS": CHF_SXS, "amplitudes": rows,
           "stage1_two_mode_C0_abs": float(abs(C[0])),
           "stage1_two_mode_C1_abs": float(abs(C[1]))}
(OUT / "nrsur_test_summary.json").write_text(json.dumps(summary, indent=1))
print("saved", OUT / "nrsur_test_summary.json")
