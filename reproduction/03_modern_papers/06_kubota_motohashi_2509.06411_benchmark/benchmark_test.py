#!/usr/bin/env python
"""
Stage 3.6 — Kubota & Motohashi (2025) benchmark test (arXiv:2509.06411).

Their controlled benchmark: Teukolsky-equation waveforms sourced by
localized (delta-function) initial data, for which the QNM amplitudes
are given *solely* by excitation factors:
    Psi4(t) = sum_n (-B_n) exp(-i omega_n t) + (power-law tail),
with (omega_n, B_n) from Motohashi's QNEF dataset (2M=1 units; here
converted to M=1: omega /= 2, B = F/16, following their example notebook).

Tests performed on the a=0.7, (l,m)=(2,2) Psi4 waveform
(data/waveform/psi4_waveform_l2m2a0.700.csv, t in [-100,600]M):
  1. PREDICTION: sum of prograde (n=0..7) + retrograde mirror modes with
     the tabulated (-B_n) vs the numerical waveform (relative L2 error
     over windows; log-scale figure like their example).
  2. EXTRACTION: linear-least-squares fit of the same mode set to the
     waveform over several windows; compare fitted coefficients against
     the tabulated -B_n (relative errors per mode). Kubota & Motohashi
     use an iterative subtraction method and report <10% for the
     fundamental + first 3 overtones + mirror fundamental at (2,2);
     this plain-LSQ test is the baseline their method improves on.
  3. CROSS-CHECK vs stage-1 Mathematica strain-normalized E^(O) at
     a=0.7: ratio R_n = B_n / (omega_n^2 E^(O)_n) per overtone
     (Psi4 vs strain normalization conversion, empirical).

Data sources:
  * waveform + Motohashi dat files: github.com/keiichirokubota/
    Teukolsky-equation-solutions-for-delta-function-source (see
    EXPLANATION.md for exact URLs; Zenodo DOI 10.5281/zenodo.18511200
    hosts the full 10.3 GB dataset — only the a=0.700 (2,2) waveform
    and l=2 QNEF tables are mirrored in data/ here).
  * E^(O): ../../01_thesis_python_mathematica/mathematica/results/
    excitation_factors_mathematica.csv (a=0.7 rows).

Pure numpy/scipy/matplotlib: runs on Windows Python.
"""
import csv
import json
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.linalg import lstsq

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
DATA = HERE / "data"
OUT = HERE / "results"
FIGS = OUT / "figures"
OUT.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)

A_SPIN = 0.7
_trapz = getattr(np, "trapezoid", None) or np.trapz


def load_dat(path):
    arr = np.loadtxt(path, delimiter=",")
    return arr


def interp_col(arr, a, c_re, c_im):
    return np.interp(a, arr[:, 0], arr[:, c_re]) + 1j * np.interp(
        a, arr[:, 0], arr[:, c_im])


def motohashi_modes(m_signed, nmax=7):
    """omega (M=1), B for (l=2, m=m_signed), n=0..nmax, Motohashi -> M=1."""
    omegas, Bs = [], []
    for n in range(nmax + 1):
        arr = load_dat(DATA / "motohashi_qnef_l2m2"
                       / f"s-2l2m{m_signed}n{n}.dat")
        w2 = interp_col(arr, A_SPIN, 1, 2)      # 2M=1 units
        F = interp_col(arr, A_SPIN, 7, 8)       # raw excitation column
        omegas.append(w2 / 2)
        Bs.append(F / 16)
    return np.array(omegas), np.array(Bs)


om_pro, B_pro = motohashi_modes(2)
om_m2, B_m2raw = motohashi_modes(-2)
# retrograde (mirror) modes per their example notebook:
om_ret = -np.conj(om_m2)
B_ret = np.conj(B_m2raw)

# waveform
wf = np.genfromtxt(DATA / "waveform" / "psi4_waveform_l2m2a0.700.csv",
                   delimiter=",", names=True)
t = wf["tM"]
psi4 = wf["RePsi_4"] + 1j * wf["ImPsi_4"]


def model(tarr, omegas, Bs):
    return (-Bs) @ np.exp(-1j * np.outer(omegas, tarr))


# 1. prediction ------------------------------------------------------------
pred = model(t, om_pro, B_pro) + model(t, om_ret, B_ret)
pred_rows = []
for lo, hi in [(0, 200), (10, 210), (50, 250), (0, 600)]:
    m = (t >= lo) & (t <= hi)
    rel = float(np.sqrt(_trapz(np.abs(psi4[m] - pred[m]) ** 2, x=t[m])
                        / _trapz(np.abs(psi4[m]) ** 2, x=t[m])))
    pred_rows.append({"window": f"[{lo},{hi}]", "rel_L2_error": rel})
    print(f"prediction window [{lo},{hi}]: rel L2 error = {rel:.4e}")

# 2. extraction (plain LSQ baseline) ---------------------------------------
extract_rows = []
for lo, hi in [(0, 200), (10, 210), (0, 100)]:
    m = (t >= lo) & (t <= hi)
    t_seg, y = t[m], psi4[m]
    cols = list(om_pro) + list(om_ret[:4])          # pro n0..7 + retro n0..3
    labels = ([f"pro_n{n}" for n in range(8)]
              + [f"retro_n{n}" for n in range(4)])
    truth = np.concatenate([-B_pro, -B_ret[:4]])
    A_mat = np.exp(-1j * np.outer(t_seg, np.array(cols)))
    C_fit, *_ = lstsq(A_mat, y)
    for lab, cf, ct in zip(labels, C_fit, truth):
        extract_rows.append({
            "window": f"[{lo},{hi}]", "mode": lab,
            "C_fit_re": float(cf.real), "C_fit_im": float(cf.imag),
            "C_truth_re": float(ct.real), "C_truth_im": float(ct.imag),
            "rel_err": float(abs(cf - ct) / abs(ct)) if abs(ct) > 0 else None,
            "cond": float(np.linalg.cond(A_mat)),
        })
    pro_err = [r["rel_err"] for r in extract_rows
               if r["window"] == f"[{lo},{hi}]" and r["mode"].startswith("pro")]
    print(f"extract window [{lo},{hi}]: prograde rel errs "
          f"{[round(float(e),3) for e in pro_err]}")

with open(OUT / "benchmark_extraction.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(extract_rows[0].keys()))
    w.writeheader()
    w.writerows(extract_rows)

# 3. cross-check vs stage-1 Mathematica E^(O) ------------------------------
mma_path = (ROOT / "reproduction" / "01_thesis_python_mathematica"
            / "mathematica" / "results" / "excitation_factors_mathematica.csv")
EO = {}
with open(mma_path, newline="") as f:
    for row in csv.DictReader(f):
        if float(row["a"]) == 0.7:
            EO[int(row["n"])] = complex(float(row["EO_re"]),
                                        float(row["EO_im"]))
xrows = []
for n in range(8):
    R = B_pro[n] / (om_pro[n] ** 2 * EO[n])
    xrows.append({"n": n, "B_motohashi_re": float(B_pro[n].real),
                  "B_motohashi_im": float(B_pro[n].imag),
                  "abs_B": float(abs(B_pro[n])),
                  "R_B_over_omega2_EO_re": float(R.real),
                  "R_B_over_omega2_EO_im": float(R.imag),
                  "abs_R": float(abs(R))})
    print(f"n={n}: |B|={abs(B_pro[n]):.6f}  B/(omega^2 E_O)={R}  |R|={abs(R):.4f}")
with open(OUT / "motohashi_vs_stage1_EO.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(xrows[0].keys()))
    w.writeheader()
    w.writerows(xrows)

(HERE / "results" / "benchmark_summary.json").write_text(json.dumps({
    "prediction_rel_L2": pred_rows,
    "extraction_rows": extract_rows,
    "crosscheck_B_vs_EO": xrows}, indent=1, default=float))

plt.rcParams.update({"figure.dpi": 120, "font.size": 10})
fig, ax = plt.subplots(figsize=(8, 4.5))
m = (t >= 10) & (t <= 300)  # QNM sum valid after the initial burst decays
ax.semilogy(t[m], np.abs(psi4[m].real), "k-", lw=0.8, label="Psi4 waveform (a=0.7)")
ax.semilogy(t[m], np.abs(pred[m].real), "r--", lw=0.8,
            label="sum of QNMs (Motohashi B, n=0..7 pro+retro)")
ax.set_xlabel(r"$t/M$"); ax.set_ylabel(r"$|{\rm Re}\,\Psi_4|$")
ax.set_title("Kubota-Motohashi benchmark: waveform vs QNM sum (a=0.7)")
ax.legend(fontsize=8); ax.grid(alpha=0.3, which="both")
fig.tight_layout()
fig.savefig(FIGS / "benchmark_prediction.png"); plt.close(fig)
print("saved", OUT)
