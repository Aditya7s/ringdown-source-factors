#!/usr/bin/env python
"""Stage-1 verifiable tests (Windows Python, numpy only).
Expected values: thesis Figs. 1-11 as reproduced (see stage-1 README)."""
import csv
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
T1 = ROOT / "reproduction" / "01_thesis_python_mathematica" / "results"
fails = []


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))
    if not cond:
        fails.append(name)


summ = json.loads((T1 / "fit_summary.json").read_text())
check("best mismatch N=7 ~6.6e-7", abs(summ["best_mismatch_N7"]["value"] / 6.625e-7 - 1) < 0.02,
      f"{summ['best_mismatch_N7']['value']:.3e}")
check("best t0 ~ -0.7M", abs(summ["best_mismatch_N7"]["t0"] + 0.71) < 0.3)
exp_mm = [0.18402, 0.021698, 0.002242, 2.37e-4, 2.59e-5, 3.05e-6, 8.06e-7, 6.73e-7]
got_mm = [summ["mismatch_t0_0_by_N"][str(n)] for n in range(8)]
check("mismatch@t0=0 by N", all(abs(g / e - 1) < 0.02 for g, e in zip(got_mm, exp_mm)),
      f"max relerr {max(abs(g/e-1) for g,e in zip(got_mm,exp_mm)):.2%}")
exp_C = [0.976, 4.279, 11.620, 23.596, 33.793, 29.904, 14.341, 2.893]
check("|C_n| t0=0", all(abs(g / e - 1) < 0.01 for g, e in zip(summ["abs_C_t0_0_N7"], exp_C)))
check("peak overtone t0=0 single-sim is n=4 (documented)", summ["peak_overtone_t0_0"] == 4,
      f"got {summ['peak_overtone_t0_0']}")
exp_r = [1.0, 4.38, 11.90, 24.17, 34.62, 30.63, 14.69, 2.96]
check("ratios t0=0", all(abs(g / e - 1) < 0.01 for g, e in zip(summ["ratios_t0_0_N7"], exp_r)))
check("chi_f BBH:0305", abs(summ["chi_f"] - 0.6920851868170296) < 1e-9,
      f"{summ['chi_f']}")
check("Mf*omega_220", abs(complex(summ["omegas_total_mass"][0]["re"],
                                  summ["omegas_total_mass"][0]["im"])
                          * summ["M_f"] - (0.5291226055 - 0.0810868855j)) < 1e-6)

sweep = json.loads((T1 / "sweep_summary.json").read_text())
for r in sweep["fig7_stats"]:
    check(f"sweep t0={r['t0']}M: 589 sims, peak n=5 (mean+median)",
          r["n_sims"] == 589 and r["peak_mean_bymax"] == 5 and r["peak_median_bymax"] == 5)
for b in sweep["spin_bins_t0_0"]:
    check(f"spin bin [{b['spin_lo']},{b['spin_hi']}): peak n=5, n={b['n_sims']}",
          b["peak_mean"] == 5 and b["n_sims"] > 100)
conv = sweep["qnmexf_conversion_0305"]["pct_error"]
check("qnmExF->Oshita conversion errs <1.5%", all(abs(e) < 1.5 for e in conv),
      f"max {max(abs(e) for e in conv):.2f}%")

with open(T1 / "tables" / "source_factor_ratios_bbh0305.csv", newline="") as f:
    rows = list(csv.DictReader(f))
t0_0 = [float(r["T_ratio_t0_0M"]) for r in rows]
tab4 = [float(r["oshita_tab4_T_ratio"]) for r in rows]
# tolerance is 10%: t0_0 here comes from the thesis-era sweep fit
# (2022 conventions), TabIV from Giesler's extraction — cross-pipeline
# systematics at the ~5-8% level are expected (worst point: n=7, 8.2%).
check("source ratios t0=0 within 10% of Oshita TabIV",
      all(abs(g / e - 1) < 0.10 for g, e in zip(t0_0, tab4)),
      f"max {max(abs(g/e-1) for g,e in zip(t0_0,tab4)):.1%}")
# t0 dependence: plateau at t0=0 (max/min over n<=5 < 1.6) but not at t0=20
t20 = [float(r["T_ratio_t0_20M"]) for r in rows]
check("flat-T is t0=0 slice only (t0=20 range wider)",
      (max(t20[:6]) / min(t20[:6])) > (max(t0_0[:6]) / min(t0_0[:6])),
      f"t0=0 range {max(t0_0[:6])/min(t0_0[:6]):.2f} vs t0=20 {max(t20[:6])/min(t20[:6]):.2f}")

print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' FAILURES: ' + str(fails)}")
sys.exit(1 if fails else 0)
