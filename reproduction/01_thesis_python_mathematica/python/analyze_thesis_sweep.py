#!/usr/bin/env python
"""
Stage 1 (Python part, cont.) — thesis Figs. 6-7 sweep + source factors.

Uses the thesis-era sweep outputs archived in
data/sxs/thesis_sweep_2022/ (originally D:\\Personal\\Projects\\SourceFactors):
  * Excitation_Coefficient_{0,5,10,15,20,25}M.csv — 589 fits (one per SXS
    simulation, remnant spin 0.65-0.75), columns C_0..C_7 = |C_22n| at the
    named start time t0, phi_n = phases.
  * qnm_frequencies.csv — 595 rows of qnm-package omega_22n (M_f units).
  * MathematicaNB/qnmExF.csv — 595 rows of thesis Mathematica MST
    excitation factors E^(ZB) (Zhang-Berti normalization, raw).
  * MathematicaNB/NuValues.csv — 595 rows of MST nu values (branch -nu-1).

Analyses:
  1. Thesis Fig. 6/7: per-simulation amplitudes normalized by max_n |C_n|;
     mean/median profiles vs overtone n at each start time; peak location
     per spin bin (spin-independence claim).
  2. Thesis Eq. 48 conversion of the saved Mathematica E^(ZB) grid to
     Oshita normalization, E^(O) = E^(ZB) / [(2 omega)^2 exp(2i omega t_s)],
     checked at SXS:BBH:0305 against Oshita (2021) Table IV (j=0.6921).
  3. Source factors T = C/E (magnitudes) for BBH:0305 row at each sweep
     start time: the thesis's "approximately constant then drops" claim
     (Figs. 10-11) and its start-time dependence.

t_s(a) values are Oshita (2021) Table VI / thesis-notebook aVals table,
linearly interpolated here (Mathematica Interpolation[] default is a cubic
Hermite spline; linear already achieves <=1% at 0305 — see audit doc).

Pure numpy/csv: runs on Windows Python or the WSL venv.
"""
import csv
import json
import re
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent
STAGE1 = HERE.parent
ROOT = STAGE1.parents[1]
SWEEP = ROOT / "data" / "sxs" / "thesis_sweep_2022"
TABLES = STAGE1 / "results" / "tables"
FIGS = STAGE1 / "results" / "figures"
TABLES.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)

T0_FILES = {0: "Excitation_Coefficient_0M.csv", 5: "Excitation_Coefficient_5M.csv",
            10: "Excitation_Coefficient_10M.csv", 15: "Excitation_Coefficient_15M.csv",
            20: "Excitation_Coefficient_20M.csv", 25: "Excitation_Coefficient_25M.csv"}

# Oshita (2021) Table IV, j = 0.6921 (SXS:BBH:0305 remnant): |E_22n|
OSHITA_TAB4_E = np.array([0.135, 0.546, 1.26, 2.21, 3.13, 3.31, 2.69, 1.98])
# Oshita Table IV |T_n|/|T_0| implied by Giesler's NR fits (thesis-era audit)
OSHITA_TAB4_T_RATIOS = np.array([1.0, 1.071, 1.243, 1.442, 1.456, 1.215, 0.723, 0.204])
# t_s(a) from Oshita Table VI (= thesis notebook aVals table)
TS_TABLE = np.array([[0.3, 0.146100], [0.4, 0.262800], [0.5, 0.424605],
                     [0.6, 0.649046], [0.7, 0.962042], [0.8, 1.424616],
                     [0.9, 2.227500], [0.99, 4.778240]])


def parse_mma_complex(s):
    """Parse Mathematica 'a+b*I', 'a*^-6+b*I' / python '(a+bj)' strings."""
    s = s.strip().strip("()").replace(" ", "")
    s = s.replace("*^", "e").replace("*I", "j").replace("*J", "j")
    return complex(s)


def load_sweep(t0):
    path = SWEEP / T0_FILES[t0]
    names, spins, masses, C = [], [], [], []
    with open(path, newline="") as f:
        for row in csv.DictReader(f):
            names.append(row["Names"])
            spins.append(float(row["Spin"]))
            masses.append(float(row["Remnant_Mass"]))
            C.append([float(row[f"C_{n}"]) for n in range(8)])
    return names, np.array(spins), np.array(masses), np.array(C)


# ---------------------------------------------------------- 1. Fig 6/7 stats
stats_rows = []
profiles = {}
for t0 in T0_FILES:
    names, spins, masses, C = load_sweep(t0)
    by_max = C / C.max(axis=1, keepdims=True)
    by_c0 = C / C[:, [0]]
    mean_bm, med_bm = by_max.mean(axis=0), np.median(by_max, axis=0)
    med_bc0 = np.median(by_c0, axis=0)
    profiles[t0] = (mean_bm, med_bm, med_bc0)
    stats_rows.append({
        "t0": t0, "n_sims": int(len(names)), "spin_min": float(spins.min()),
        "spin_max": float(spins.max()),
        "peak_mean_bymax": int(np.argmax(mean_bm)),
        "peak_median_bymax": int(np.argmax(med_bm)),
        "mean_bymax": [float(x) for x in mean_bm],
        "median_bymax": [float(x) for x in med_bm],
        "median_byc0": [float(x) for x in med_bc0],
    })
    print(f"t0={t0:>2}M n={len(names)} spin[{spins.min():.4f},{spins.max():.4f}] "
          f"peak(mean)={np.argmax(mean_bm)} peak(median)={np.argmax(med_bm)}")

# spin bins at t0=0 (thesis Fig. 6 spin-independence)
names0, spins0, _, C0s = load_sweep(0)
by_max0 = C0s / C0s.max(axis=1, keepdims=True)
bin_rows = []
for lo, hi in [(0.65, 0.68), (0.68, 0.70), (0.70, 0.75)]:
    m = (spins0 >= lo) & (spins0 < hi)
    prof = by_max0[m].mean(axis=0)
    bin_rows.append({"spin_lo": lo, "spin_hi": hi, "n_sims": int(m.sum()),
                     "peak_mean": int(np.argmax(prof)),
                     "mean_bymax": [float(x) for x in prof]})
    print(f"spin [{lo},{hi}): n={m.sum()} peak(mean by-max)={np.argmax(prof)}")

with open(TABLES / "sweep_fig7_stats.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["t0", "n_sims", "spin_min", "spin_max", "peak_mean_bymax",
                "peak_median_bymax"] + [f"mean_bymax_n{n}" for n in range(8)]
               + [f"median_bymax_n{n}" for n in range(8)]
               + [f"median_byc0_n{n}" for n in range(8)])
    for r in stats_rows:
        w.writerow([r["t0"], r["n_sims"], r["spin_min"], r["spin_max"],
                    r["peak_mean_bymax"], r["peak_median_bymax"]]
                   + r["mean_bymax"] + r["median_bymax"] + r["median_byc0"])

with open(TABLES / "sweep_spin_bins.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["spin_lo", "spin_hi", "n_sims", "peak_mean"]
               + [f"mean_bymax_n{n}" for n in range(8)])
    for r in bin_rows:
        w.writerow([r["spin_lo"], r["spin_hi"], r["n_sims"], r["peak_mean"]]
                   + r["mean_bymax"])

plt.rcParams.update({"figure.dpi": 120, "font.size": 10})
fig, axs = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
ns = np.arange(8)
for t0 in T0_FILES:
    mean_bm, med_bm, _ = profiles[t0]
    axs[0].plot(ns, mean_bm, "o-", lw=1, label=f"t0={t0}M (peak n={np.argmax(mean_bm)})")
    axs[1].plot(ns, med_bm, "s-", lw=1, label=f"t0={t0}M (peak n={np.argmax(med_bm)})")
for ax, ttl in zip(axs, ["mean", "median"]):
    ax.set_xlabel("overtone n"); ax.set_title(f"Thesis Fig. 7 reproduction ({ttl}, by-max)")
    ax.legend(fontsize=7); ax.grid(alpha=0.3)
axs[0].set_ylabel(r"$|C_{22n}|/\max_n|C_{22n}|$")
fig.tight_layout()
fig.savefig(FIGS / "fig6_7_sweep_profiles.png"); plt.close(fig)

# ------------------------------------------------- 2. qnmExF Eq.48 conversion
def load_grid(fname, cols):
    rows = []
    with open(SWEEP / fname, newline="") as f:
        for row in csv.DictReader(f):
            rows.append(row)
    return rows


exf_rows = load_grid("qnmExF.csv", None)
freq_rows = load_grid("qnm_frequencies.csv", None)
assert len(exf_rows) == len(freq_rows) == 595, (len(exf_rows), len(freq_rows))
# align by (spin, remnant mass) rounded — same grid/order in thesis archive
freq_by_key = {(round(float(r["Spin"]), 9), round(float(r["Remnant Mass"]), 9)): r
               for r in freq_rows}

def t_s_of(a):
    return float(np.interp(a, TS_TABLE[:, 0], TS_TABLE[:, 1]))


def convert_row(exf_row):
    a = float(exf_row["Spin"])
    key = (round(a, 9), round(float(exf_row["Remnant Mass"]), 9))
    fr = freq_by_key[key]
    out = []
    for n in range(8):
        e_zb = parse_mma_complex(exf_row[f"ExF{n}"])
        w = parse_mma_complex(fr[f"N={n}"])  # M_f * omega (remnant M=1 units)
        e_o = e_zb / ((2 * w) ** 2 * np.exp(2j * w * t_s_of(a)))
        out.append(e_o)
    return np.array(out)


CONV = {}
for r in exf_rows:
    CONV[float(r["Spin"])] = convert_row(r)

# row nearest chi=0.692085186817 (SXS:BBH:0305)
a0305 = min(CONV, key=lambda a: abs(a - 0.692085186817))
E_o_0305 = CONV[a0305]
err_pct = (np.abs(E_o_0305) / OSHITA_TAB4_E - 1.0) * 100.0
print(f"\nqnmExF conversion at a={a0305:.9f} (BBH:0305 row):")
for n in range(8):
    print(f"  n={n}: |E_O|={abs(E_o_0305[n]):.4f}  Oshita TabIV="
          f"{OSHITA_TAB4_E[n]:.3f}  err={err_pct[n]:+.2f}%")

with open(TABLES / "qnmexf_conversion_0305.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["n", "abs_E_O_from_qnmExF", "arg_E_O", "oshita_tab4_abs_E",
                "pct_error"])
    for n in range(8):
        w.writerow([n, abs(E_o_0305[n]), float(np.angle(E_o_0305[n])),
                    OSHITA_TAB4_E[n], float(err_pct[n])])

# ------------------------------------------- 3. source factors vs start time
name_idx = {nm.lstrip("0").zfill(4) if nm.isdigit() else nm: i
            for i, nm in enumerate(names0)}
# sweep Names are zero-padded ids like "0001"; 0305 row:
idx305 = None
for i, nm in enumerate(names0):
    if int(nm) == 305:
        idx305 = i
        break
print(f"\nBBH:0305 sweep row index={idx305} (Name={names0[idx305]}), "
      f"spin={spins0[idx305]:.9f}")

src_rows = []
for t0 in T0_FILES:
    nm_, sp_, _, C_ = load_sweep(t0)
    c305 = C_[idx305]
    T_ = c305 / np.abs(E_o_0305)
    Trat = T_ / T_[0]
    src_rows.append((t0, c305, Trat))
    print(f"t0={t0:>2}M |T| ratios: {[round(float(x), 3) for x in Trat]}")

with open(TABLES / "source_factor_ratios_bbh0305.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["t0", "source"] + [f"T{t0}_n{n}" for t0 in T0_FILES for n in range(8)])
    # one row per n below instead (tidy)
with open(TABLES / "source_factor_ratios_bbh0305.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["n"] + [f"T_ratio_t0_{t0}M" for t0 in T0_FILES]
               + ["oshita_tab4_T_ratio"])
    for n in range(8):
        w.writerow([n] + [float(Trat[n]) for _, _, Trat in src_rows]
                   + [float(OSHITA_TAB4_T_RATIOS[n])])

fig, ax = plt.subplots(figsize=(8, 4.5))
for t0, _, Trat in src_rows:
    e_lab = r" (thesis Fig. 10 slice)" if t0 == 0 else ""
    ax.plot(ns, Trat, "o-", lw=1, label=f"t0={t0}M{e_lab}")
ax.plot(ns, OSHITA_TAB4_T_RATIOS, "k--", lw=1.5,
        label="Oshita Table IV |T| ratios")
ax.set_yscale("log"); ax.set_xlabel("overtone n")
ax.set_ylabel(r"$|T_{22n}|/|T_{220}|$")
ax.set_title("Thesis Figs. 10-11 reproduction: source-factor ratios "
             "(BBH:0305 sweep row)")
ax.legend(fontsize=8); ax.grid(alpha=0.3, which="both")
fig.tight_layout()
fig.savefig(FIGS / "fig10_11_source_factor_ratios.png"); plt.close(fig)

summary = {
    "sweep_n_sims_per_t0": {str(t0): int(len(load_sweep(t0)[0]))
                            for t0 in T0_FILES},
    "fig7_stats": stats_rows,
    "spin_bins_t0_0": bin_rows,
    "qnmexf_conversion_0305": {
        "spin": a0305,
        "abs_E_O": [float(x) for x in np.abs(E_o_0305)],
        "oshita_tab4_abs_E": [float(x) for x in OSHITA_TAB4_E],
        "pct_error": [float(x) for x in err_pct],
    },
    "source_factor_ratios_0305_by_t0": {
        str(t0): [float(x) for x in Trat] for t0, _, Trat in src_rows},
    "oshita_tab4_T_ratios": [float(x) for x in OSHITA_TAB4_T_RATIOS],
}
(TABLES.parent / "sweep_summary.json").write_text(json.dumps(summary, indent=1))
print("\nsaved sweep tables/figures to", TABLES, FIGS)
