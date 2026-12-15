#!/usr/bin/env python
"""Build website/data/more_papers.json from reproduction/05_more_papers results.

The output is intentionally compact and chart-oriented. Every numeric series
is copied or directly derived from the stage-05 summary/CSV files; the few
inventory verdict strings are transcribed from the BMS/CCE audit, whose
source CSVs are listed in the output metadata.
"""
import csv
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
P5 = ROOT / "reproduction" / "05_more_papers"
OUT = ROOT / "website" / "data" / "more_papers.json"


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def load_csv(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def fnum(x):
    return float(x)


def series_from_rows(rows, x_key, y_key, y_scale=1.0):
    return [[fnum(r[x_key]), fnum(r[y_key]) * y_scale] for r in rows]


mitman = load_json(P5 / "01_mitman_bucciotti_44_quadratic" / "results" / "summary.json")
dhani = load_json(P5 / "02_dhani_mirrors_mixing" / "results" / "summary.json")
gao = load_json(P5 / "03_gao_greedy" / "results" / "summary.json")
baibhav = load_json(P5 / "04_baibhav_systematics" / "results" / "summary.json")
bms_exact = load_csv(P5 / "05_bms_cce_frames" / "results" / "mismatch_exact.csv")
bms_manifest = load_csv(P5 / "05_bms_cce_frames" / "results" / "cce_file_manifest.csv")

# --- Mitman / Bucciotti (4,4) quadratic mode ---------------------------------
mitman_rows = []
for r in mitman["rows"]:
    mitman_rows.append(
        {
            "t0": r["t0_over_M"],
            "linear_440": r["mismatch_a_440"],
            "linear_440_441": r["mismatch_b_440_441"],
            "task_440_quad": r["mismatch_c_440_quad"],
            "mitman_like_linear_440_441_442": r["mismatch_supp_dL_440_441_442"],
            "mitman_like_quad_440_441_quad": r["mismatch_supp_dQ_440_441_quad"],
            "peakref_Aquad_over_A440_mitman_like": r[
                "peakref_ratio_Aquad_over_A440_suppDQ"
            ],
        }
    )

# --- Dhani mirrors + mixing ---------------------------------------------------
def dhani_mismatch(t0_label, suffix):
    key = next(k for k in dhani["exp1_mismatch"] if k.startswith(t0_label + " " + suffix))
    return dhani["exp1_mismatch"][key]


mirror_rows = []
for t0, label in [(-10.0, "t0=-10"), (0.0, "t0=+0"), (10.0, "t0=+10"), (20.0, "t0=+20")]:
    mirror_rows.append(
        {
            "t0": t0,
            "prograde_N0_7": dhani_mismatch(label, "a_prograde_N0-7"),
            "prograde_N0_3": dhani_mismatch(label, "a3_prograde_N0-3_only_baseline_for_b"),
            "N0_3_plus_retro_mirror0": dhani_mismatch(label, "b_prograde_N0-3+mirror0_retro"),
            "N0_7_plus_retro_mirror0": dhani_mismatch(label, "c_prograde_N0-7+mirror0_retro"),
            "full_prograde_and_mirrors_N0_7": dhani_mismatch(
                label, "d_full_prograde_N0-7+mirror_N0-7_retro"
            ),
            "single_retro_mirror_ratio_at_peak_c": dhani["exp1_mirror0_retro_ratio_at_peak"][
                f"{label} c_prograde_N0-7+mirror0_retro"
            ],
        }
    )

full_mirror_rows = []
for n in range(8):
    d = dhani["exp1d_full_mirror_at_peak_vs_dhani_table2"][f"n{n}"]
    full_mirror_rows.append(
        {
            "n": n,
            "fit_mirror_abs_at_peak": d["fit_abs_at_peak"],
            "fit_prograde_abs_at_peak": d["fit_abs_pro_at_peak"],
            "fit_ratio_to_prograde220": d["fit_abs_at_peak"] / d["fit_abs_pro_at_peak"],
            "dhani_table2_mirror_Abar": d["dhani_table2_Abar"],
            "dhani_table2_prograde_A": d["dhani_table2_A"],
        }
    )

def dhani_series(exp_key, model_label, t0, fields):
    item = dhani[exp_key][f"t0={t0:+.0f} {model_label}"]
    return {"t0": t0, **{name: item[source] for name, source in fields}}


h32_rows = [
    dhani_series(
        "exp3_h32_mcorrect",
        "c_320+321+220",
        t0,
        [
            ("mismatch", "mismatch"),
            ("fit_over_pred_mag_ratio", "fit_over_pred_mag_ratio"),
            ("phase_diff_minus_conjpred_deg", "phase_diff_fit_minus_conjpred_deg"),
            ("phase_diff_minus_pred_deg", "phase_diff_fit_minus_pred_deg"),
        ],
    )
    for t0 in (0.0, 10.0, 20.0)
]
h33_rows = [
    dhani_series(
        "exp2_h33",
        "c_330+331+220",
        t0,
        [
            ("mismatch", "mismatch"),
            ("fit_over_mu32_pred_mag_ratio", "fit_over_pred_mag_ratio"),
            ("phase_diff_minus_pred_deg", "phase_diff_fit_minus_pred_deg"),
        ],
    )
    for t0 in (0.0, 10.0, 20.0)
]

# --- Gao greedy + qnmfits ------------------------------------------------------
gao_scan_rows = load_csv(P5 / "03_gao_greedy" / "results" / "robustness_scan.csv")
gao_scan = [
    {
        "t0": fnum(r["t0"]),
        "selected_order": r["selected_order"].split(";") if r["selected_order"] else [],
        "n_selected": int(r["n_selected"]),
        "mismatch_greedy": fnum(r["mismatch_greedy_stopped"]),
        "mismatch_fixed_N7": fnum(r["mismatch_fixedN7"]),
        "first_rejected": r["first_rejected"] or None,
    }
    for r in gao_scan_rows
]
gao_targets = []
for t in gao["paper_B2"]["targets"][:4]:
    deltas = [float(v) for v in t["Delta_min_by_model"].values()]
    gao_targets.append(
        {
            "n": t["target_n"],
            "label": t["target_label"],
            "verdict": t["verdict"],
            "A_recorded_peak": t["A_recorded"],
            "phi_recorded_peak": t["phi_recorded"],
            "Delta_min_min_over_models": min(deltas),
            "Delta_min_by_model": {k: float(v) for k, v in t["Delta_min_by_model"].items()},
            "fixed_for_later_stages": bool(t["fixed_for_later_stages"]),
        }
    )

qnmfits_mismatch = gao["qnmfits_audit"]["fit_regular_22n_n0_7"]["mismatch"]
our_mismatch_t0 = gao["scan_t0s"]["0"]["mismatch_fixedN7"]
qnmfits_mirror_amp = gao["qnmfits_audit"]["fit_regular_plus_mirror220"]["amplitudes"]["2,2,0,-"]["A"]

# --- Baibhav systematics --------------------------------------------------------
baibhav_fundamental = {}
for snr in (10, 20, 50, 100):
    points = []
    errors = []
    for t0 in (0.0, 10.0, 20.0, 30.0, 40.0):
        key = f"nr_SNR{snr}_t0{int(t0)}"
        # Summary keys use t00/t010/t020/t030/t040 (a literal t0 plus the numeric t0).
        d = baibhav["headline_fundamental"][key]
        points.append([t0, 100.0 * d["mean_frac_bias_re"]])
        errors.append([t0, 100.0 * d["std_frac_bias_re"]])
    baibhav_fundamental[str(snr)] = {"bias_re_percent": points, "std_re_percent_points": errors}

baibhav_noiseless = [
    [float(k.split("_t0")[1]), 100.0 * v["frac_bias_re"]] for k, v in baibhav["noiseless_fundamental"].items() if k.startswith("nr_")
]
baibhav_noiseless.sort()
recoverable_rows = load_csv(P5 / "04_baibhav_systematics" / "results" / "recoverable_summary.csv")
baibhav_recoverable = [
    {
        "snr_rms": r["snr_rms"],
        "t0": fnum(r["t0_over_M"]),
        "max_n_rms_rel_lt_0.5": int(r["max_recoverable_n_rmsrel_lt_0.5"]),
        "max_n_rms_rel_lt_1.0": int(r["max_recoverable_n_rmsrel_lt_1.0"]),
    }
    for r in recoverable_rows
    if r["signal"] == "nr"
]

# --- BMS / CCE ------------------------------------------------------------------
bms_scan_files = [
    ("extrapolated_v3_raw", "mismatch_scan_extrapolated_v3_raw.csv", "SXS v3 extrapolated, raw"),
    ("extrapolated_v3_nomemory", "mismatch_scan_extrapolated_v3_nomemory.csv", "SXS v3 extrapolated, memory removed"),
    ("cce_raw", "mismatch_scan_cce_raw.csv", "CCE (GW150914 Lev6 R0267), raw"),
    ("cce_const_subtracted", "mismatch_scan_cce_const_subtracted.csv", "CCE, late constant subtracted"),
    ("cce_remove_memory_540", "mismatch_scan_cce_remove_memory_540.csv", "CCE, remove_memory(540)"),
    ("cce_superrest", "mismatch_scan_cce_superrest.csv", "CCE superrest frame (scri, coarse grid)"),
]
bms_scans = {}
for key, fname, label in bms_scan_files:
    rows = load_csv(P5 / "05_bms_cce_frames" / "results" / fname)
    bms_scans[key] = {
        "label": label,
        "points_N7": series_from_rows(rows, "t0_over_M", "mismatch_N7"),
    }

bms_exact_rows = [
    {
        "dataset": r["dataset"],
        "variant": r["variant"],
        "t0": fnum(r["t0"]),
        "N": int(r["N"]),
        "mismatch": fnum(r["mismatch"]),
        "abs_d": fnum(r["abs_d"]) if r["abs_d"] else None,
    }
    for r in bms_exact
    if r["N"] == "7" and fnum(r["t0"]) in (0.0, 30.0, 60.0)
]

manifest_row = next(r for r in bms_manifest if r["key"] == "rhOverM")

data = {
    "metadata": {
        "sim": "SXS:BBH:0305",
        "Mf_total_mass_units": mitman["Mf"],
        "chi_f": mitman["chi_f"],
        "mass_ratio_q": mitman["mass_ratio_q"],
        "sources": [
            "reproduction/05_more_papers/01_mitman_bucciotti_44_quadratic/results/summary.json",
            "reproduction/05_more_papers/02_dhani_mirrors_mixing/results/summary.json",
            "reproduction/05_more_papers/03_gao_greedy/results/summary.json",
            "reproduction/05_more_papers/03_gao_greedy/results/robustness_scan.csv",
            "reproduction/05_more_papers/04_baibhav_systematics/results/summary.json",
            "reproduction/05_more_papers/04_baibhav_systematics/results/recoverable_summary.csv",
            "reproduction/05_more_papers/05_bms_cce_frames/results/mismatch_exact.csv",
            "reproduction/05_more_papers/05_bms_cce_frames/results/mismatch_scan_*.csv",
        ],
        "generated_by": "website/data/generate_more_papers_data.py",
    },
    "mitman_44_quadratic": {
        "window": mitman["window_rule"],
        "omega_440_Mf": mitman["omega_44n_Mf_embedded_qnm"]["0"],
        "omega_quad_Mf": mitman["omega_quad_Mf"],
        "rows": mitman_rows,
        "headline_t0_20": mitman["headline_t0_20"],
        "paper_values": mitman["paper_values_extracted_from_pdfs"],
        "status": "PARTIAL",
        "note": "Coupling ratio and phase reproduce at t0=20M; the paper's ~100x mismatch improvement is only partly reproduced (23.7x for the equal-parameter Mitman-like comparison).",
    },
    "dhani_mirrors_mixing": {
        "window": dhani["window"],
        "mu_32_from_220": dhani["mu_32_from_220_mixingjson_linear_interp_at_AF"],
        "omega_mirror_retro_total_mass": dhani["omega_mirror_retro_220_total"],
        "mirror_mismatch_rows": mirror_rows,
        "full_mirror_table2_rows": full_mirror_rows,
        "h32_mcorrect_rows": h32_rows,
        "h33_as_specified_rows": h33_rows,
        "full_mirror_improvement_at_t0_minus10": (
            dhani_mismatch("t0=-10", "a_prograde_N0-7")
            / dhani_mismatch("t0=-10", "d_full_prograde_N0-7+mirror_N0-7_retro")
        ),
        "status": "REPRODUCED for the full mirror set and h32 mixing magnitude; PARTIAL for phase convention; the as-specified h33<-220 test is m-forbidden",
        "note": "Dhani Eq. (2.2): omega'=-conj(omega_{2,-2,0}). Spherical (3,2), not (3,3), receives the (2,2,0) spheroidal contribution because mixing preserves m.",
    },
    "gao_greedy": {
        "scan": gao_scan,
        "paper_B2_targets_first4": gao_targets,
        "selection_counts": gao["scan_selection_counts"],
        "qnmfits_audit": {
            "our_fixed_N7_mismatch_t0_0": our_mismatch_t0,
            "qnmfits_mismatch_t0_0": qnmfits_mismatch,
            "relative_difference": (qnmfits_mismatch - our_mismatch_t0) / our_mismatch_t0,
            "qnmfits_mirror220_minus_amplitude": qnmfits_mirror_amp,
        },
        "status": "PARTIAL (h22-scoped implementation of Gao et al.; qnmfits package audit reproduced)",
        "note": "Gao greedy fixes robust lower-n coefficients determined by sliding-window bootstrap; it is not generic stepwise selection. In h22 only (2,2,0,+) passes both robustness criteria.",
    },
    "baibhav_systematics": {
        "definition": baibhav["definitions"],
        "caveats": baibhav["caveats"],
        "fundamental_NR": baibhav_fundamental,
        "fundamental_noiseless_NR": baibhav_noiseless,
        "multimode_noiseless_NR": {
            k: baibhav["multimode_free_omega"][k]
            for k in [
                "nr_SNRinf_t00_N2modes",
                "nr_SNRinf_t00_N3modes",
                "nr_SNRinf_t010_N2modes",
                "nr_SNRinf_t010_N3modes",
                "nr_SNRinf_t020_N2modes",
                "nr_SNRinf_t020_N3modes",
            ]
        },
        "recoverable_NR": baibhav_recoverable,
        "status": "PARTIAL (simplified white-noise bridge; coloured-PSD/GLRT machinery not reproduced)",
        "note": "SNR_rms is signal RMS/noise RMS in the time domain, not a matched-filter rho. Fundamental-only bias is omitted-overtone contamination and is nearly SNR-independent at early t0.",
    },
    "bms_cce_frames": {
        "status": "PARTIAL (quantitative (2,2) CCE comparison obtained; paper's 100-mode all-angle reproduction not attempted)",
        "scans_N7": bms_scans,
        "exact_N7_rows": bms_exact_rows,
        "cce_file": {
            "file": manifest_row["file"],
            "bytes": int(manifest_row["bytes"]),
            "md5": manifest_row["md5"],
            "url": manifest_row["url"],
        },
        "inventory": {
            "sxs_v3_extra_waveforms": "SXS v3 Lev6 ExtraWaveforms.h5 contains only extrapolated-family strain/Psi4 groups (Strain_N3/N4/Outer.dir and Psi4_N2/N3/N4/Outer.dir); no CCE and no finite-radii data.",
            "sxs_v2_lev6": "The v2 Lev6 file contains Extrapolated_N2/N3/N4 plus OutermostExtraction; no CCE group was found.",
            "public_extcce": "The public ExtCCE catalog lists ExtCCE:0001-0013 only; no BBH:0305 counterpart is publicly listed.",
            "closest_public_extcce": "ExtCCE:0001 (q1_nospin), with Mf=0.951619 and chi_f=0.686442 verified from Zenodo metadata in the audit.",
            "frame_vs_memory": "CCE remove_memory removes the (2,0) memory contribution but leaves the large (2,2) late offset; superrest mapping removes most of that offset. Memory removal is not BMS frame fixing.",
        },
    },
}

# Basic sanity checks before writing.
assert len(mitman_rows) == 6
assert len(mirror_rows) == 4 and len(full_mirror_rows) == 8
assert len(gao_scan) == 10 and len(gao_targets) == 4
assert all(math.isfinite(float(v)) for s in baibhav_fundamental.values() for pair in s["bias_re_percent"] for v in pair)
assert bms_scans["cce_superrest"]["points_N7"]

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)
    f.write("\n")
print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")
