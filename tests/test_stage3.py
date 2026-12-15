#!/usr/bin/env python
"""Stage-3 verifiable tests (Windows Python, numpy only)."""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
S3 = ROOT / "reproduction" / "03_modern_papers"
fails = []


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))
    if not cond:
        fails.append(name)


# 3.10 SXS v3 counts
sxs = json.loads((S3 / "10_sxs_v3_scheel_etal_2505.13378" / "results"
                  / "sxs_v3_counts.json").read_text())
check("SXS v3 non-deprecated BHBH = 3756", sxs["bhbh_nondeprecated"] == 3756)
check("SXS v3 chi-band all = 1341", sxs["band_chi_065_075_all"] == 1341)
check("SXS v3 +initial q = 597", sxs["band_plus_initial_q_1_2_all"] == 597)
check("SXS v3 thesis filter = 590", sxs["band_plus_reference_q_1_2_ecc_le_001_all"] == 590)
check("BBH:0305 chi_f exact", abs(sxs["bbh0305"]["chi_f"] - 0.6920851868170296) < 1e-9)

# 3.2 Gao robustness
rob = json.loads((S3 / "02_gao_etal_2502.15921_overtone_robustness" / "results"
                  / "robustness_summary.json").read_text())
check("Gao: supported N at t0~0 >= 5", rob["selected_t0"]["0.0"]["minN_within_2x_best"] >= 5,
      f"{rob['selected_t0']['0.0']}")
check("Gao: supported N at t0~20 <= 1", rob["selected_t0"]["20.0"]["minN_within_2x_best"] <= 1)

# 3.3 quadratic modes
with open(S3 / "03_cheung_etal_2310.04489_nonlinear_qnms" / "results"
          / "quadratic_fit_0305.csv", newline="") as f:
    qrows = {float(r["t0_over_M"]): r for r in csv.DictReader(f)}
check("quadratic improves mismatch at t0=-10",
      float(qrows[-10.0]["mismatch_plus_quad220x220"]) < float(qrows[-10.0]["mismatch_linear_N7"]))
check("quadratic improves mismatch at t0=-5",
      float(qrows[-5.0]["mismatch_plus_two_quadratics"]) < float(qrows[-5.0]["mismatch_linear_N7"]))
check("quad amplitude decays with t0",
      float(qrows[-10.0]["abs_A_quad_ratio_to_C0"]) > float(qrows[0.0]["abs_A_quad_ratio_to_C0"]))

# 3.5 t_s sensitivity (PCHIP row)
with open(S3 / "05_oshita_cardoso_2407.02563_qnef_reconstruction" / "results"
          / "ts_sensitivity.csv", newline="") as f:
    tsrows = list(csv.DictReader(f))
perr = max(abs(float(r["relerr_pchip_pct_vs_mma"])) for r in tsrows)
lerr = max(abs(float(r["relerr_linear_pct_vs_mma"])) for r in tsrows)
check("t_s PCHIP vs linear: PCHIP <0.2%, linear >0.5%", perr < 0.2 and lerr > 0.5,
      f"pchip max {perr:.2f}%, linear max {lerr:.2f}%")

# 3.6 Kubota benchmark
kb = json.loads((S3 / "06_kubota_motohashi_2509.06411_benchmark" / "results"
                 / "benchmark_summary.json").read_text())
pred = {r["window"]: r["rel_L2_error"] for r in kb["prediction_rel_L2"]}
check("Kubota prediction [10,210] rel L2 < 0.01", pred["[10,210]"] < 0.01,
      f"{pred['[10,210]']:.2e}")
ext = {(r["window"], r["mode"]): r["rel_err"] for r in kb["extraction_rows"]}
check("Kubota LSQ extraction n=2 (window 0-200) <10%", ext[("[0,200]", "pro_n2")] < 0.10,
      f"{ext[('[0,200]', 'pro_n2')]:.3f}")

# 3.1 Lo omega agreement with stage-1 qnm table
lo = {(float(r["a"]), int(r["n"])): r
      for r in csv.DictReader(open(S3 / "01_lo_sabani_cardoso_2504.00084_qnef_tables"
                                   / "results" / "lo_comparison.csv", newline=""))}
om1 = {}
with open(ROOT / "reproduction" / "01_thesis_python_mathematica" / "results"
          / "tables" / "qnm_omegas_0305.csv", newline="") as f:
    for r in csv.DictReader(f):
        om1[int(r["n"])] = (float(r["Mf_omega_re"]), float(r["Mf_omega_im"]))
diffs = []
for n in range(8):
    r = lo[(0.6920851868170296, n)]
    diffs.append(abs(complex(float(r["omega_lo_re"]), float(r["omega_lo_im"]))
                     - complex(*om1[n])))
check("Lo omega_22n vs qnm (a=0.692) max abs diff < 5e-4", max(diffs) < 5e-4,
      f"max {max(diffs):.2e}")

# 3.9 GW250114 Kerr frequencies
with open(S3 / "09_lvk_gw250114_2509.08099" / "results"
          / "gw250114_qnm_frequencies.csv", newline="") as f:
    gw = {r["mode"]: r for r in csv.DictReader(f)}
check("GW250114 f_220 ~270 Hz", abs(float(gw["220"]["f_source_Hz"]) - 270.03) < 1.0,
      gw["220"]["f_source_Hz"])
check("GW250114 tau_220 ~3.79 ms", abs(float(gw["220"]["tau_source_s"]) * 1e3 - 3.789) < 0.05,
      gw["220"]["tau_source_s"])
check("GW250114 tau_221 ~1.25 ms", abs(float(gw["221"]["tau_source_s"]) * 1e3 - 1.253) < 0.05)

print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' FAILURES: ' + str(fails)}")
sys.exit(1 if fails else 0)
