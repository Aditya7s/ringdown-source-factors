#!/usr/bin/env python
"""Stage-1 Mathematica verifiable tests (Windows Python).
Checks excitation_factors_mathematica.csv against Oshita (2021)
Tables I/IV and Zhang-Berti via Oshita Table VI."""
import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSV_PATH = (ROOT / "reproduction" / "01_thesis_python_mathematica"
            / "mathematica" / "results" / "excitation_factors_mathematica.csv")
fails = []


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))
    if not cond:
        fails.append(name)


rows = {(float(r["a"]), int(r["n"])): r for r in csv.DictReader(open(CSV_PATH, newline=""))}
check("20 rows", len(rows) == 20, f"{len(rows)}")

T1_07 = [0.136, 0.557, 1.29, 2.28, 3.26, 3.44, 2.77, 2.02]
errs = [abs(float(rows[(0.7, n)]["abs_EO"]) / T1_07[n] - 1) for n in range(8)]
check("a=0.7 |EO| vs Oshita Table I <1%", max(errs) < 0.01, f"max {max(errs):.3%}")

T4 = [0.135, 0.546, 1.26, 2.21, 3.13, 3.31, 2.69, 1.98]
errs = [abs(float(rows[(0.6920851868170296, n)]["abs_EO"]) / T4[n] - 1) for n in range(8)]
check("a=0.692085 |EO| vs Oshita Table IV <1%", max(errs) < 0.01, f"max {max(errs):.3%}")

ZBC = [0.28376, 2.1452, 9.9924, 38.437]
errs = [abs(float(rows[(0.8, n)]["abs_EZB"]) / ZBC[n] - 1) for n in range(4)]
check("a=0.8 |EZB| vs Zhang-Berti (Table VI) <0.5%", max(errs) < 0.005,
      f"max {max(errs):.3%}")

resids = [float(r["nu_resid"]) for r in rows.values()]
check("nu CF residuals <1e-9", max(resids) < 1e-9, f"max {max(resids):.2e}")

hdiffs = []
for r in rows.values():
    e1 = complex(float(r["EZB_re"]), float(r["EZB_im"]))
    e6 = complex(float(r["EZB_h1e-6_re"]), float(r["EZB_h1e-6_im"]))
    hdiffs.append(abs(abs(e6) / abs(e1) - 1))
check("delta-omega 1e-9 vs 1e-6 EZB agreement <1%", max(hdiffs) < 0.01,
      f"max {max(hdiffs):.3%}")

print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' FAILURES: ' + str(fails)}")
sys.exit(1 if fails else 0)
