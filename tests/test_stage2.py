#!/usr/bin/env python
"""Stage-2 (Python-only MST) verifiable tests.
Run in WSL bbh-simulation venv (numpy only actually needed):
  /home/adi/google-antigravity/bbh-simulation/.venv/bin/python tests/test_stage2.py
Checks results tables against Mathematica driver + Oshita/Zhang-Berti."""
import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TAB = ROOT / "reproduction" / "02_thesis_python_only" / "results" / "tables"
fails = []


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))
    if not cond:
        fails.append(name)


rows = {(float(r["a"]), int(r["n"])): r
        for r in csv.DictReader(open(TAB / "excitation_factors_python.csv", newline=""))}
check("20 python modes", len(rows) == 20, f"{len(rows)}")

ezb_err = max(abs(float(r["abs_EZB"]) / float(r["mma_abs_EZB"]) - 1) for r in rows.values())
check("EZB vs Mathematica <0.1%", ezb_err < 0.001, f"max {ezb_err:.4%}")
eo_err = max(abs(float(r["abs_EO"]) / float(r["mma_abs_EO"]) - 1) for r in rows.values())
check("EO (PCHIP t_s) vs Mathematica <0.2%", eo_err < 0.002, f"max {eo_err:.3%}")

T1_07 = [0.136, 0.557, 1.29, 2.28, 3.26, 3.44, 2.77, 2.02]
T4 = [0.135, 0.546, 1.26, 2.21, 3.13, 3.31, 2.69, 1.98]
ZBC = [0.28376, 2.1452, 9.9924, 38.437]
e1 = max(abs(float(rows[(0.7, n)]["abs_EO"]) / T1_07[n] - 1) for n in range(8))
check("a=0.7 EO vs Oshita Table I <1%", e1 < 0.01, f"max {e1:.3%}")
e4 = max(abs(float(rows[(0.6920851868170296, n)]["abs_EO"]) / T4[n] - 1) for n in range(8))
check("a=0.692085 EO vs Oshita Table IV <1%", e4 < 0.01, f"max {e4:.3%}")
ez = max(abs(float(rows[(0.8, n)]["abs_EZB"]) / ZBC[n] - 1) for n in range(4))
check("a=0.8 EZB vs Zhang-Berti Table VI <0.5%", ez < 0.005, f"max {ez:.3%}")

# Binc(omega_qnm) should vanish; judge relative to the mode's EZB scale
# (absolute values grow with n because amplitudes reach ~10^2)
rel_binc = max(float(r["Binc_abs"]) / float(r["abs_EZB"]) for r in rows.values())
check("Binc(omega_qnm)/|EZB| ~ 0 (<1e-5)", rel_binc < 1e-5, f"max {rel_binc:.2e}")
check("CF residuals <1e-20",
      max(float(r["resid_cf"]) for r in rows.values()) < 1e-20,
      f"max {max(float(r['resid_cf']) for r in rows.values()):.2e}")

conv = list(csv.DictReader(open(TAB / "convergence_checks.csv", newline="")))
check("convergence drifts <0.1%",
      max(abs(float(r["drift_pct_vs_base"])) for r in conv) < 0.1,
      f"max {max(abs(float(r['drift_pct_vs_base'])) for r in conv):.3f}%")

src = list(csv.DictReader(open(TAB / "source_factor_ratios_python.csv", newline="")))
serr = max(abs(float(r["relerr_pct"])) for r in src)
check("python source ratios vs Oshita TabIV <3%", serr < 3.0, f"max {serr:.2f}%")

print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' FAILURES: ' + str(fails)}")
sys.exit(1 if fails else 0)
