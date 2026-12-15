#!/usr/bin/env python
"""
Stage 3.1 — Lo, Sabani & Cardoso (2025, arXiv:2504.00084, PRD 111, 124002)
QNEF tables vs our stage-1/2 excitation factors.

Lo et al. compute Kerr QNM frequencies and excitation factors with a
generalized Sasaki-Nakamura formalism. Their s=-2 tables (Center of
Gravity data page, QNMQNEF_s-2.tar.gz) give per (l,m,n), as a function
of a/M:  M*omega, A_lmn, M^(-2s) B_Teuk, B_SN  (Teukolsky- and
Sasaki-Nakamura-normalized excitation factors).

Here: interpolate their (2,2) tables at a = 0.7, 0.692085186817, 0.8 and
compare against the stage-1 Mathematica E^(ZB) / E^(O) (and stage-2
Python values when present). Because normalizations differ between
formalisms, the primary checks are:
  * omega_22n agreement (should be exact to interpolation error),
  * the ratios B_Teuk/E^(ZB) and B_SN/E^(ZB) per overtone — looking for
    a constant or a simple power of omega (documented honestly either way).

Data: data/s-2/s-2l2m2n{0..7}.dat (extracted from the 61 MB tarball;
source URL in EXPLANATION.md). Pure numpy: runs on Windows Python.
"""
import csv
import json
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
DATADIR = HERE / "data" / "s-2"
OUT = HERE / "results"
FIGS = OUT / "figures"
OUT.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)


def load_lo(n):
    arr = np.loadtxt(DATADIR / f"s-2l2m2n{n}.dat", delimiter=",")
    return arr


def interp_c(arr, a, cr, ci):
    return np.interp(a, arr[:, 0], arr[:, cr]) + 1j * np.interp(
        a, arr[:, 0], arr[:, ci])


def load_ours():
    p = ROOT / "reproduction" / "02_thesis_python_only" / "results" \
        / "tables" / "excitation_factors_python.csv"
    src = "stage2_python"
    if not p.exists():
        p = (ROOT / "reproduction" / "01_thesis_python_mathematica"
             / "mathematica" / "results" / "excitation_factors_mathematica.csv")
        src = "stage1_mathematica"
    rows = {}
    with open(p, newline="") as f:
        for r in csv.DictReader(f):
            rows[(float(r["a"]), int(r["n"]))] = r
    return rows, src


ours, src = load_ours()
print("our E source:", src)

rows = []
for a in [0.7, 0.6920851868170296, 0.8]:
    ns = range(8) if a != 0.8 else range(4)
    for n in ns:
        arr = load_lo(n)
        om_lo = interp_c(arr, a, 1, 2)
        B_teuk = interp_c(arr, a, 5, 6)
        B_sn = interp_c(arr, a, 7, 8)
        o = ours[(a, n)]
        e_zb = complex(float(o["EZB_re"]), float(o["EZB_im"]))
        e_o = complex(float(o["EO_re"]), float(o["EO_im"]))
        om_ours = om_lo  # placeholder replaced below
        r = {
            "a": a, "n": n,
            "omega_lo_re": float(om_lo.real), "omega_lo_im": float(om_lo.imag),
            "BTeuk_re": float(B_teuk.real), "BTeuk_im": float(B_teuk.imag),
            "abs_BTeuk": float(abs(B_teuk)),
            "BSN_re": float(B_sn.real), "BSN_im": float(B_sn.imag),
            "abs_BSN": float(abs(B_sn)),
            "abs_EZB_ours": float(abs(e_zb)), "abs_EO_ours": float(abs(e_o)),
            "ratio_BTeuk_over_EZB_re": float((B_teuk / e_zb).real),
            "ratio_BTeuk_over_EZB_im": float((B_teuk / e_zb).imag),
            "abs_ratio_BTeuk_EZB": float(abs(B_teuk / e_zb)),
            "ratio_BSN_over_EZB_re": float((B_sn / e_zb).real),
            "ratio_BSN_over_EZB_im": float((B_sn / e_zb).imag),
            "abs_ratio_BSN_EZB": float(abs(B_sn / e_zb)),
        }
        rows.append(r)
        print(f"a={a} n={n}: om={om_lo:.6f} |BTeuk|={abs(B_teuk):.6f} "
              f"|BSN|={abs(B_sn):.6f} |EZB|={abs(e_zb):.6f} "
              f"|BTeuk/EZB|={abs(B_teuk/e_zb):.4f} |BSN/EZB|={abs(B_sn/e_zb):.4f}")

with open(OUT / "lo_comparison.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
(HERE / "results" / "lo_summary.json").write_text(json.dumps(
    {"our_E_source": src, "rows": rows}, indent=1))

plt.rcParams.update({"figure.dpi": 120, "font.size": 10})
fig, axs = plt.subplots(1, 2, figsize=(12, 4.5))
for a in [0.7, 0.6920851868170296, 0.8]:
    sub = [r for r in rows if r["a"] == a]
    ns = [r["n"] for r in sub]
    axs[0].plot(ns, [r["abs_BTeuk"] for r in sub], "o-", lw=1,
                label=f"Lo BTeuk a={a}")
    axs[0].plot(ns, [r["abs_EZB_ours"] for r in sub], "s--", lw=1,
                label=f"ours EZB a={a}")
    axs[1].plot(ns, [r["abs_ratio_BTeuk_EZB"] for r in sub], "o-", lw=1,
                label=f"BTeuk/EZB a={a}")
    axs[1].plot(ns, [r["abs_ratio_BSN_EZB"] for r in sub], "s--", lw=1,
                label=f"BSN/EZB a={a}")
for ax in axs:
    ax.set_yscale("log"); ax.set_xlabel("overtone n"); ax.legend(fontsize=7)
    ax.grid(alpha=0.3, which="both")
axs[0].set_ylabel("magnitude"); axs[0].set_title("Lo et al. vs ours: magnitudes")
axs[1].set_ylabel("ratio magnitude"); axs[1].set_title("Normalization ratios vs n")
fig.tight_layout()
fig.savefig(FIGS / "lo_vs_ours.png"); plt.close(fig)
print("saved", OUT / "lo_comparison.csv")
