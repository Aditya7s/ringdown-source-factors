#!/usr/bin/env python
"""
Stage 2 — Python-only reproduction of the thesis excitation/source factors.

Computes E_22n (Zhang-Berti and Oshita normalizations) for
  a = 0.7 (Oshita Table I), a = 0.692085186817 (BBH:0305, Table IV),
  a = 0.8, n<=3 (Zhang-Berti via Oshita Table VI)
with the pure-Python MST implementation in src/mst_excitation.py
(mpmath + qnm; no Mathematica), and compares against:
  * the stage-1 Mathematica driver output (../01.../mathematica/results/)
  * Oshita (2021) Tables I, IV, VI (digitized in docs/02 Sec. 9)
Then forms source-factor ratios |T_n|/|T_0| for SXS:BBH:0305 from the
stage-1 fresh fit coefficients C_22n (t0=0) and the Python E^(O).

Convergence spot-checks (a=0.7, n=0 and n=7): vary nf, Nfrac, delta-omega
finite-difference step, and continuation step count one at a time.

Run in the WSL bbh-simulation venv (has mpmath + qnm):
  /home/adi/google-antigravity/bbh-simulation/.venv/bin/python run_stage2.py
Outputs: results/tables/*.csv, results/stage2_summary.json,
         results/figures/*.png
"""
import csv
import json
import sys
import time
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import mpmath as mp

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "src"))
from mst_excitation import qnm_omega_A, excitation_factors  # noqa: E402

STAGE2 = HERE
STAGE1 = STAGE2.parent / "01_thesis_python_mathematica"
TABLES = STAGE2 / "results" / "tables"
FIGS = STAGE2 / "results" / "figures"
TABLES.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)

# Oshita (2021) reference values (docs/02 Sec. 9.1/9.2, from local PDF)
OSHITA_T1 = {  # j: (absE[0..7], argE[0..7])
    0.7: ([0.136, 0.557, 1.29, 2.28, 3.26, 3.44, 2.77, 2.02],
          [0.879, -1.31, 2.64, 0.155, -2.56, 0.825, -2.04, 1.49]),
    0.8: ([0.164, 0.725, 1.80, 3.50, 6.01, 6.75, 4.72, 2.93],
          [1.17, -0.917, -3.10, 0.885, -1.68, 1.70, -1.13, 2.62]),
}
OSHITA_T4_MAG = [0.135, 0.546, 1.26, 2.21, 3.13, 3.31, 2.69, 1.98]  # j=0.6921
ZBC_T6_MAG = [0.28376, 2.1452, 9.9924, 38.437]   # j=0.8, n=0..3
ZBC_T6_ARG = [2.584, -0.02289, -2.696, 0.8427]

TARGETS = [(0.7, range(8)), (0.6920851868170296, range(8)), (0.8, range(4))]

mma = {}
with open(STAGE1 / "mathematica" / "results"
          / "excitation_factors_mathematica.csv", newline="") as f:
    for row in csv.DictReader(f):
        mma[(float(row["a"]), int(row["n"]))] = row


def wrap_angle(x):
    return (x + np.pi) % (2 * np.pi) - np.pi


rows = []
t_start = time.time()
for a, ns in TARGETS:
    for n in ns:
        om, A = qnm_omega_A(a, n)
        t0 = time.time()
        res = excitation_factors(a, om, A)
        e_zb, e_o, nu = res["E_ZB"], res["E_O"], res["nu"]
        mrow = mma[(a, n)]
        mma_ezb = complex(float(mrow["EZB_re"]), float(mrow["EZB_im"]))
        mma_eo = complex(float(mrow["EO_re"]), float(mrow["EO_im"]))
        row = {
            "a": a, "n": n, "omega_re": om.real, "omega_im": om.imag,
            "nu_re": float(mp.re(nu)), "nu_im": float(mp.im(nu)),
            "EZB_re": float(mp.re(e_zb)), "EZB_im": float(mp.im(e_zb)),
            "abs_EZB": float(abs(e_zb)), "arg_EZB": float(mp.arg(e_zb)),
            "EO_re": float(mp.re(e_o)), "EO_im": float(mp.im(e_o)),
            "abs_EO": float(abs(e_o)), "arg_EO": float(mp.arg(e_o)),
            "mma_abs_EZB": abs(mma_ezb), "mma_abs_EO": abs(mma_eo),
            "resid_cf": float(res["residual"]),
            "crosscheck": float(res["crosscheck"]),
            "Binc_abs": float(abs(res["Binc_at_qnm"])),
            "seconds": round(time.time() - t0, 1),
        }
        rows.append(row)
        print(f"a={a} n={n}: |EZB|={row['abs_EZB']:.6f} (MMA {abs(mma_ezb):.6f}) "
              f"|EO|={row['abs_EO']:.6f} (MMA {abs(mma_eo):.6f}) "
              f"nu={complex(row['nu_re'], row['nu_im'])} "
              f"[{row['seconds']}s]", flush=True)

with open(TABLES / "excitation_factors_python.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)

# ------------------------------------------------------------ comparisons
def cmp_table():
    out = []
    for r in rows:
        a, n = r["a"], r["n"]
        entry = {"a": a, "n": n,
                 "relerr_vs_mma_EO_pct": 100 * (r["abs_EO"] / r["mma_abs_EO"] - 1),
                 "relerr_vs_mma_EZB_pct": 100 * (r["abs_EZB"] / r["mma_abs_EZB"] - 1)}
        if a in OSHITA_T1:
            mags, args = OSHITA_T1[a]
            entry["oshita_T1_abs_EO"] = mags[n]
            entry["relerr_vs_oshitaT1_pct"] = 100 * (r["abs_EO"] / mags[n] - 1)
            entry["argdiff_vs_oshitaT1"] = float(
                wrap_angle(r["arg_EO"] - args[n]))
        if abs(a - 0.6920851868170296) < 1e-9:
            entry["oshita_T4_abs_EO"] = OSHITA_T4_MAG[n]
            entry["relerr_vs_oshitaT4_pct"] = 100 * (
                r["abs_EO"] / OSHITA_T4_MAG[n] - 1)
        if a == 0.8 and n <= 3:
            entry["zbc_T6_abs_EZB"] = ZBC_T6_MAG[n]
            entry["relerr_vs_zbcT6_pct"] = 100 * (r["abs_EZB"] / ZBC_T6_MAG[n] - 1)
            entry["argdiff_vs_zbcT6"] = float(
                wrap_angle(r["arg_EZB"] - ZBC_T6_ARG[n]))
        out.append(entry)
    return out


cmp_rows = cmp_table()
with open(TABLES / "excitation_comparison.csv", "w", newline="") as f:
    keys = sorted({k for r in cmp_rows for k in r})
    w = csv.DictWriter(f, fieldnames=keys)
    w.writeheader()
    w.writerows(cmp_rows)

# ------------------------------------------------------------ convergence
conv_rows = []
for a, n in [(0.7, 0), (0.7, 7)]:
    om, A = qnm_omega_A(a, n)
    base = [r for r in rows if r["a"] == a and r["n"] == n][0]
    variants = {
        "nf25_Nfrac60": dict(nf=25, Nfrac=60),
        "h1e-6": dict(h=mp.mpf("1e-6")),
        "h1e-8": dict(h=mp.mpf("1e-8")),
        "steps50": dict(n_steps=50),
    }
    for name, kw in variants.items():
        r2 = excitation_factors(a, om, A, **kw)
        conv_rows.append({
            "a": a, "n": n, "variant": name,
            "abs_EO": float(abs(r2["E_O"])),
            "drift_pct_vs_base": 100 * (float(abs(r2["E_O"]))
                                        / base["abs_EO"] - 1)})
        print(f"conv a={a} n={n} {name}: |EO|={conv_rows[-1]['abs_EO']:.6f} "
              f"drift={conv_rows[-1]['drift_pct_vs_base']:+.3f}%", flush=True)

with open(TABLES / "convergence_checks.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(conv_rows[0].keys()))
    w.writeheader()
    w.writerows(conv_rows)

# ------------------------------------------------------------ source factors
coeffs = {}
with open(STAGE1 / "results" / "tables" / "coeffs_0305.csv", newline="") as f:
    for row in csv.DictReader(f):
        if float(row["t0_over_M"]) == 0.0:
            coeffs[int(row["n"])] = complex(float(row["C_re"]),
                                            float(row["C_im"]))
E0305 = {r["n"]: complex(r["EO_re"], r["EO_im"]) for r in rows
         if abs(r["a"] - 0.6920851868170296) < 1e-9}
T_ratios = []
for n in range(8):
    Tn = coeffs[n] / E0305[n]
    T0 = coeffs[0] / E0305[0]
    T_ratios.append(abs(Tn) / abs(T0))
OSHITA_T4_T = [1.0, 1.071, 1.243, 1.442, 1.456, 1.215, 0.723, 0.204]
print("\nPython-only source-factor ratios |T_n|/|T_0| (BBH:0305, t0=0):")
print("  python:", [round(float(x), 3) for x in T_ratios])
print("  Oshita Table IV (Giesler NR):", OSHITA_T4_T)
with open(TABLES / "source_factor_ratios_python.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["n", "abs_T_ratio_python", "oshita_tab4_T_ratio",
                "relerr_pct"])
    for n in range(8):
        w.writerow([n, float(T_ratios[n]), OSHITA_T4_T[n],
                    100 * (float(T_ratios[n]) / OSHITA_T4_T[n] - 1)])

# ------------------------------------------------------------ figures
plt.rcParams.update({"figure.dpi": 120, "font.size": 10})
fig, axs = plt.subplots(1, 3, figsize=(13, 4))
for ax, (a, ref_mag, style) in zip(axs, [
        (0.7, OSHITA_T1[0.7][0], "Oshita Table I"),
        (0.6920851868170296, OSHITA_T4_MAG, "Oshita Table IV"),
        (0.8, OSHITA_T1[0.8][0], "Oshita Table I")]):
    ns = [r["n"] for r in rows if r["a"] == a]
    py = [r["abs_EO"] for r in rows if r["a"] == a]
    mm = [r["mma_abs_EO"] for r in rows if r["a"] == a]
    ax.plot(ns, py, "o-", label="Python MST (stage 2)")
    ax.plot(ns, mm, "s--", label="Mathematica (stage 1)")
    ax.plot(ns, ref_mag[:len(ns)], "k:", label=style)
    ax.set_yscale("log"); ax.set_xlabel("overtone n")
    ax.set_ylabel(r"$|E^{(O)}_{22n}|$"); ax.grid(alpha=0.3, which="both")
    ax.legend(fontsize=7)
    ax.set_title(f"a = {a}")
axs[0].set_ylabel(r"$|E^{(O)}_{22n}|$")
fig.suptitle("Excitation factors: Python-only vs Mathematica vs Oshita")
fig.tight_layout()
fig.savefig(FIGS / "fig_excitation_factors_python.png"); plt.close(fig)

fig, ax = plt.subplots(figsize=(8, 4.5))
ns = np.arange(8)
ax.plot(ns, T_ratios, "o-", label="Python-only E, stage-1 C (t0=0)")
ax.plot(ns, OSHITA_T4_T, "k--", label="Oshita Table IV |T| ratios")
ax.set_yscale("log"); ax.set_xlabel("overtone n")
ax.set_ylabel(r"$|T_{22n}|/|T_{220}|$")
ax.set_title("Source-factor ratios for SXS:BBH:0305 (Python-only pipeline)")
ax.legend(); ax.grid(alpha=0.3, which="both")
fig.tight_layout()
fig.savefig(FIGS / "fig_source_factor_ratios_python.png"); plt.close(fig)

summary = {
    "targets": [{"a": r["a"], "n": r["n"], "abs_EO": r["abs_EO"],
                 "abs_EZB": r["abs_EZB"], "nu_re": r["nu_re"],
                 "nu_im": r["nu_im"], "seconds": r["seconds"]}
                for r in rows],
    "comparison": cmp_rows,
    "convergence": conv_rows,
    "source_factor_ratios_python_t0_0": [float(x) for x in T_ratios],
    "oshita_tab4_T_ratios": OSHITA_T4_T,
    "total_seconds": round(time.time() - t_start, 1),
    "max_abs_relerr_vs_mma_EO_pct": float(max(
        abs(c["relerr_vs_mma_EO_pct"]) for c in cmp_rows)),
}
(TABLES.parent / "stage2_summary.json").write_text(
    json.dumps(summary, indent=1, default=float))
print(f"\nDone in {summary['total_seconds']}s. "
      f"max |rel err| vs Mathematica E_O: {summary['max_abs_relerr_vs_mma_EO_pct']:.3f}%")
print("saved to", TABLES, FIGS)
