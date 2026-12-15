#!/usr/bin/env python
"""
Stage 3.2 — Overtone-extraction robustness diagnostic, in the spirit of
Gao et al. (2025), arXiv:2502.15921 ("Robustness of extracting quasinormal
mode information from black hole merger simulations").

Gao et al. ask: how much mode content can actually be extracted from a
ringdown waveform, and how do start-time choices bias the answer? Their
answer emphasizes start-time systematics and mode-count discipline over
any fixed "always fit N overtones" recipe.

This script applies that thinking to the stage-1 SXS:BBH:0305 scan
(mismatch_scan.csv from 01_thesis_python_mathematica): for each start
time t0 and each overtones-included count N, record the mismatch; then
report the minimal N needed to reach (a) absolute mismatch thresholds
1e-3 / 1e-4 / 1e-5, and (b) within a factor 2 of the best achievable
mismatch at that t0 ("supported mode count" at that start time).
It is a threshold diagnostic in the spirit of Gao et al., NOT a re-run
of their greedy extraction pipeline (see EXPLANATION.md).

Pure numpy/csv/matplotlib: runs on Windows Python.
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
SCAN = (ROOT / "reproduction" / "01_thesis_python_mathematica"
        / "results" / "tables" / "mismatch_scan.csv")
OUT = HERE / "results"
FIGS = OUT / "figures"
OUT.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)

data = np.genfromtxt(SCAN, delimiter=",", names=True)
t0s = data["t0_over_M"]
MM = np.column_stack([data[f"mismatch_N{n}"] for n in range(8)])  # [t0, N]
global_floor = float(MM.min())
print(f"global mismatch floor (proxy NR noise/resolution floor): {global_floor:.3e}")

THRESH = [1e-3, 1e-4, 1e-5]


def min_n(row, thresh):
    idx = np.where(row <= thresh)[0]
    return int(idx[0]) if len(idx) else None


rows = []
for j, t0 in enumerate(t0s):
    row = MM[j]
    best = float(row.min())
    r = {"t0_over_M": float(t0), "best_mismatch": best,
         "best_N": int(np.argmin(row))}
    for th in THRESH:
        r[f"minN_for_{th:g}"] = min_n(row, th)
    r["minN_within_2x_best"] = min_n(row, 2 * best)
    r["mismatch_N7"] = float(row[7])
    r["mismatch_N0"] = float(row[0])
    rows.append(r)

with open(OUT / "robustness_table.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)

summary = {"global_floor": global_floor,
           "selected_t0": {}}
for t0sel in [-20.0, -10.0, 0.0, 10.0, 20.0, 30.0, 40.0, 50.0, 60.0]:
    j = int(np.argmin(np.abs(t0s - t0sel)))
    r = rows[j]
    summary["selected_t0"][str(t0sel)] = r
    print(f"t0={t0s[j]:+.1f}M: best={r['best_mismatch']:.2e} (N={r['best_N']}) "
          f"minN(1e-3)={r['minN_for_0.001']} minN(1e-4)={r['minN_for_0.0001']} "
          f"minN(1e-5)={r['minN_for_1e-05']} minN(2xbest)={r['minN_within_2x_best']}")
(OUT / "robustness_summary.json").write_text(json.dumps(summary, indent=1))

plt.rcParams.update({"figure.dpi": 120, "font.size": 10})
fig, axs = plt.subplots(1, 2, figsize=(12, 4.5))
sel = [-20, -10, 0, 10, 20, 40]
for t0sel in sel:
    j = int(np.argmin(np.abs(t0s - t0sel)))
    axs[0].plot(range(8), MM[j], "o-", lw=1, label=f"t0={t0s[j]:+.0f}M")
for th in THRESH:
    axs[0].axhline(th, color="k", ls=":", lw=1)
    axs[0].text(7.05, th, f"{th:g}", va="center", fontsize=8)
axs[0].set_yscale("log"); axs[0].set_xlabel("highest overtone N included")
axs[0].set_ylabel("mismatch"); axs[0].legend(fontsize=8)
axs[0].set_title("Mismatch vs overtone count at fixed start time")
axs[0].grid(alpha=0.3, which="both")

for N in [0, 1, 3, 7]:
    axs[1].plot(t0s, MM[:, N], lw=1.2, label=f"N={N}")
axs[1].axhline(global_floor, color="k", ls=":", lw=1.2,
               label=f"global floor {global_floor:.1e}")
axs[1].axvline(0, color="r", ls="--", lw=0.8, label="peak |h22|")
axs[1].set_yscale("log"); axs[1].set_xlabel(r"start time $t_0$ [M]")
axs[1].set_ylabel("mismatch"); axs[1].legend(fontsize=8)
axs[1].set_title("Supported mode count grows at early start times")
axs[1].grid(alpha=0.3, which="both")
fig.tight_layout()
fig.savefig(FIGS / "overtone_robustness.png"); plt.close(fig)
print("saved", OUT / "robustness_table.csv", FIGS / "overtone_robustness.png")
