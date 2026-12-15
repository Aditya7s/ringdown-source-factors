#!/usr/bin/env python
"""
Investigation 2 (task M1): residual late-time mismatch rise for SXS:BBH:0305
after memory removal. Prior stage: ../investigation/investigate_mismatch.py
(results/investigation) + docs/03a, docs/03b. This script COPIES that script's
core conventions (does not modify it):
  omegas from ../tables/qnm_omegas_0305.csv (total-mass units), linear lstsq
  amplitudes refit per t0, mismatch Eq.21 (Re form) over the fit window,
  t0 = linspace(-25,60,50), N=0..7, t aligned at peak |h22| per dataset.

Experiments here:
  1. EXTRACTION ORDER (v2 file Lev6 rhOverM...h5): mismatch scans for
     Extrapolated_N2/N3/N4 + OutermostExtraction Y_l2_m2; inter-order
     mismatch curves (N2-as-NR vs N3/N4-as-model, phase-maximised per window
     and global-phase-aligned, as in investigation/ resolution method).
  3. WINDOW/FIT VARIANTS on memory-removed v3 (sxs remove_memory as in 03b):
     (a) fixed-duration dT=20,40M; (b) fit[ t0,90]/eval[t0,t0+30] and
     fit[t0,t0+30]/eval[t0,90]; (c) fundamental-only = N=0 baseline column;
     (d) FREE (Mf,chi) refit (nonlinear least_squares, variable projection
     over C -- mathematically the joint optimum, inner C solved exactly by
     lstsq at each (Mf,chi)) for N=0,7 at t0=30,50,60, omegas via `qnm`;
     (e) constant d (thesis Eq.23) added on nomemory data, scan N=0,7 + exact.
  4. SIGNAL/NOISE BUDGET over [t0,90] at t0=0,30,50,60: RMS signal (nomem),
     RMS fit residual (N=0,7), RMS Lev5-Lev6 delta (phase-aligned global,
     raw v3 both Levs, as in investigation/), RMS inter-extrapolation delta
     (v2 N2-vs-N4 and N2-vs-N3, global-phase-aligned), implied scales
     (delta/signal)^2 AND orthogonal-component scale, plus the direct
     phase-max/global-phase mismatch floors (the honest mismatch-units
     floors; (delta/signal)^2 alone overestimates when delta is parallel
     to the signal -- see docs/03c).

Run (WSL): /home/adi/astroproject/ringdown-review/.venv/bin/python investigate2_main.py
(Giesler digitisation is digitize_giesler_fig1.py; final_mismatch_plot.csv is
assembled by assemble_final.py -- run order main -> digitize -> assemble.)
Outputs (this directory): CSVs listed in summary["outputs"], figs/*.png,
investigation2_summary.json. Does NOT modify any stage-1/investigation file.
"""
import csv
import json
import os
import platform
import sys
import time
from pathlib import Path

os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")

import numpy as np
from scipy.linalg import lstsq

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

_trapz = getattr(np, "trapezoid", None) or np.trapz

HERE = Path(__file__).resolve().parent                    # .../results/investigation2
RESULTS = HERE.parent                                     # .../01_thesis.../results
STAGE1 = RESULTS.parent                                   # .../01_thesis_python_mathematica
PROJECT = STAGE1.parents[1]                               # ringdown-source-factors
DATA_SXS = PROJECT / "data" / "sxs"
TABLES_STAGE1 = RESULTS / "tables"
INV1 = RESULTS / "investigation"
FIGS = HERE / "figs"
FIGS.mkdir(parents=True, exist_ok=True)

T0_SCAN = np.linspace(-25.0, 60.0, 50)
N_MAX = 7
EXACT_T0 = [0.0, 30.0, 50.0, 60.0]
WIN_END = 90.0
errors = {}


# ----------------------------------------------------------------- core utils
def load_omegas():
    rows = list(csv.DictReader(open(TABLES_STAGE1 / "qnm_omegas_0305.csv")))
    rows.sort(key=lambda r: int(r["n"]))
    return np.array([complex(float(r["omega_total_mass_re"]),
                              float(r["omega_total_mass_im"])) for r in rows])


OMEGAS = load_omegas()


def align_peak(t_abs, h):
    t_abs = np.asarray(t_abs, dtype=float)
    h = np.asarray(h, dtype=complex)
    i = int(np.argmax(np.abs(h)))
    return t_abs - t_abs[i], h, float(t_abs[i]), int(i)


def inner(a, b, x):
    return _trapz(a * np.conj(b), x=x)


def mismatch(h_nr, h_mod, t_seg):
    num = inner(h_nr, h_mod, t_seg)
    n1 = np.sqrt(np.real(inner(h_nr, h_nr, t_seg)))
    n2 = np.sqrt(np.real(inner(h_mod, h_mod, t_seg)))
    if n1 < 1e-14 or n2 < 1e-14 or not np.isfinite(num):
        return 1.0
    return 1.0 - float(np.real(num) / (n1 * n2))


def phasemax_mismatch(a, b, x):
    n1 = np.sqrt(np.real(inner(a, a, x)))
    n2 = np.sqrt(np.real(inner(b, b, x)))
    return 1.0 - float(abs(inner(a, b, x)) / (n1 * n2))


def design(t_seg, t0, omegas, offset=False):
    A = np.exp(-1j * np.outer(t_seg - t0, omegas))
    if offset:
        A = np.column_stack([np.ones(len(t_seg), dtype=complex), A])
    return A


def fit_window(t, h, t0, N, tfit_end, offset=False, omegas=None):
    """Linear lstsq fit on [t0, tfit_end]. Returns dict with C, model(seg),
    resid rms, mismatch on the fit window, cond."""
    m = (t >= t0) & (t <= tfit_end)
    t_seg, h_seg = t[m], h[m]
    om = OMEGAS[: N + 1] if omegas is None else np.asarray(omegas[: N + 1])
    A = design(t_seg, t0, om, offset=offset)
    C, *_ = lstsq(A, h_seg)
    mod = A @ C
    resid = h_seg - mod
    return {"C": C, "t_seg": t_seg, "h_seg": h_seg, "model_seg": mod,
            "mismatch_fitwindow": mismatch(h_seg, mod, t_seg),
            "resid_rms": float(np.sqrt(np.mean(np.abs(resid) ** 2))),
            "signal_rms": float(np.sqrt(np.mean(np.abs(h_seg) ** 2))),
            "cond": float(np.linalg.cond(A)), "n": int(len(t_seg)),
            "omegas_used": om}


def model_on(t_eval, t0, C, omegas, offset=False):
    om = np.asarray(omegas)
    A = design(np.asarray(t_eval, dtype=float), t0, om, offset=offset)
    return A @ C


def mismatch_eval_on(t, h, t0, N, tfit_end, teval_end, offset=False):
    """Fit C on [t0,tfit_end], evaluate Eq.21 mismatch on [t0,teval_end]."""
    f = fit_window(t, h, t0, N, tfit_end, offset=offset)
    m = (t >= t0) & (t <= teval_end)
    mod = model_on(t[m], t0, f["C"], f["omegas_used"], offset=offset)
    return mismatch(h[m], mod, t[m]), f


def scan_fixed_end(t, h):
    grid = np.zeros((N_MAX + 1, len(T0_SCAN)))
    for N in range(N_MAX + 1):
        for j, t0 in enumerate(T0_SCAN):
            grid[N, j] = fit_window(t, h, float(t0), N, WIN_END)["mismatch_fitwindow"]
    return grid


def exact_fits(t, h, t0s=EXACT_T0, offset=False):
    out = {}
    for t0 in t0s:
        row = {}
        for N in range(N_MAX + 1):
            f = fit_window(t, h, float(t0), N, WIN_END, offset=offset)
            row[str(N)] = {"mismatch": f["mismatch_fitwindow"],
                           "resid_rms": f["resid_rms"], "signal_rms": f["signal_rms"]}
        out[str(int(t0))] = row
    return out


def interp_to(t_src, h_src, t_dst):
    return np.interp(t_dst, t_src, h_src.real) + 1j * np.interp(t_dst, t_src, h_src.imag)


def rms(x):
    return float(np.sqrt(np.mean(np.abs(np.asarray(x)) ** 2))) if len(x) else float("nan")


def pair_stats(t_ref, h_ref, t_other, h_other, t0):
    """Inter-waveform comparison over window [t0,90] on ref grid.
    h_other already interpolated onto t_ref and (for delta_phase) globally
    phase-aligned by caller. Returns dict with naive/phasemax mismatches and
    RMS deltas incl. orthogonal decomposition wrt h_ref on this window."""
    m = (t_ref >= t0) & (t_ref <= WIN_END)
    a, b, x = h_ref[m], h_other[m], t_ref[m]
    delta = a - b
    # projection of delta onto a (parallel = pure amplitude/phase rescaling,
    # which mismatch normalisation removes; perp is what mismatch sees)
    aa = np.real(inner(a, a, x))
    alpha = inner(delta, a, x) / aa if aa > 0 else 0.0
    delta_perp = delta - alpha * a
    sig = rms(a)
    return {
        "t0": float(t0),
        "mismatch_naive": mismatch(a, b, x),
        "mismatch_phasemax": phasemax_mismatch(a, b, x),
        "rms_signal_ref": sig,
        "rms_delta": rms(delta),
        "rms_delta_perp": rms(delta_perp),
        "delta_over_signal_sq": float((rms(delta) / sig) ** 2),
        "delta_perp_over_signal_sq": float((rms(delta_perp) / sig) ** 2),
        "half_delta_perp_over_signal_sq": float(0.5 * (rms(delta_perp) / sig) ** 2),
        "alpha_parallel_abs": float(abs(alpha)),
    }


# ----------------------------------------------------------------- main
def main():
    t_start = time.time()
    summary = {"conventions": {
        "omegas_csv": str(TABLES_STAGE1 / "qnm_omegas_0305.csv"),
        "t0_scan": "linspace(-25,60,50)", "N": "0..7",
        "window_baseline": "[t0,90] M, t aligned at peak |h22| per dataset",
        "fit": "linear lstsq amplitudes refit per t0; mismatch Eq.21 (Re) over fit window",
        "copied_from": "results/investigation/investigate_mismatch.py (03b), unmodified",
        "exact_t0": EXACT_T0,
    }, "errors": errors}

    # ------------------------------------------------ datasets: raw v3 npz
    d = np.load(DATA_SXS / "h0305.npz")
    t_raw, h_raw, tpk_raw, _ = align_peak(d["t"], d["h22"])
    ds_raw = {"t_rel_max": float(t_raw.max()), "peak_abs": float(np.max(np.abs(h_raw)))}
    grid_raw = scan_fixed_end(t_raw, h_raw)
    summary["datasets"] = {"raw_v3_npz": ds_raw}
    print("[raw] done", ds_raw, flush=True)

    # ------------------------------------------------ v2 file inventory + orders
    v2_candidates = [
        Path("/mnt/d/Adi ASUS PC Files/Documents/College/Research/2022 Summer Fellowship/SXS_BBH_0305v2/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5"),
        Path(r"D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5"),
    ]
    v2_path = next((p for p in v2_candidates if p.exists()), None)
    v2_orders = {}   # name -> (t_rel, h_rel, info)
    order_labels = {"Extrapolated_N2": "N2", "Extrapolated_N3": "N3",
                    "Extrapolated_N4": "N4", "OutermostExtraction": "Outermost"}
    if v2_path is not None:
        try:
            import h5py
            with h5py.File(str(v2_path), "r") as f:
                inv_rows = []
                def _visit(name, obj):
                    if isinstance(obj, h5py.Dataset):
                        inv_rows.append([name, obj.shape[0] if len(obj.shape) else 1,
                                         "x".join(str(s) for s in obj.shape), str(obj.dtype)])
                f.visititems(_visit)
                with open(HERE / "v2_file_inventory.csv", "w", newline="") as fh:
                    w = csv.writer(fh); w.writerow(["dataset_path", "size0", "shape", "dtype"])
                    w.writerows(inv_rows)
                groups = list(f.keys())
                group_attrs = {}
                for g in groups:
                    try:
                        group_attrs[g] = {str(k): (v.tolist() if hasattr(v, "tolist") else str(v))
                                          for k, v in f[g].attrs.items()}
                    except Exception:
                        group_attrs[g] = {}
                for gname in order_labels:
                    a = f[f"{gname}.dir/Y_l2_m2.dat"][:]
                    t_rel, h_rel, tpk, ipk = align_peak(a[:, 0], a[:, 1] + 1j * a[:, 2])
                    v2_orders[gname] = (t_rel, h_rel, {
                        "t_peak_abs": float(tpk), "peak_idx": int(ipk),
                        "n_points": int(len(t_rel)), "peak_abs_h22": float(np.abs(h_rel[ipk])),
                        "t_rel_min": float(t_rel.min()), "t_rel_max": float(t_rel.max())})
            summary["v2_file"] = {"path": str(v2_path), "groups": groups,
                                  "group_attrs_Y_l2_m2_groups": group_attrs,
                                  "inventory_csv": "v2_file_inventory.csv",
                                  "inventory_n_datasets": int(len(inv_rows)),
                                  "orders_available": {order_labels[k]: k for k in v2_orders},
                                  "order_info": {order_labels[k]: v[2] for k, v in v2_orders.items()},
                                  "note_groups": "Only Extrapolated_N2/N3/N4.dir + OutermostExtraction.dir + VersionHist.ver; no FiniteRadii groups in this Lev6 file. All Y_l2_m2.dat share the identical absolute t grid (13869 pts)."}
            print("[v2] inventory", len(inv_rows), "datasets; groups", groups, flush=True)
        except Exception as e:
            import traceback; traceback.print_exc(); errors["v2_inventory"] = repr(e)
    else:
        errors["v2_file"] = f"not found in {v2_candidates}"; summary["v2_file"] = {"error": errors["v2_file"]}

    # scans per extraction order
    grids_v2 = {}
    if v2_orders:
        try:
            cols = ["t0_over_M"]
            for gname in order_labels:
                for N in range(N_MAX + 1):
                    cols.append(f"{order_labels[gname]}_mismatch_qnmN{N}")
            with open(HERE / "mismatch_scan_v2_extrapolation_orders.csv", "w", newline="") as fh:
                w = csv.writer(fh); w.writerow(cols)
                for gname in order_labels:
                    t_o, h_o, _ = v2_orders[gname]
                    grids_v2[gname] = scan_fixed_end(t_o, h_o)
                for j, t0 in enumerate(T0_SCAN):
                    row = [float(t0)]
                    for gname in order_labels:
                        row += list(grids_v2[gname][:, j])
                    w.writerow(row)
            summary["v2_extraction_scans_exact"] = {}
            for gname in order_labels:
                t_o, h_o, _ = v2_orders[gname]
                ex = exact_fits(t_o, h_o)
                summary["v2_extraction_scans_exact"][order_labels[gname]] = {
                    t0s: {N: ex[t0s][N]["mismatch"] for N in ["0", "7"]} for t0s in ex}
            print("[v2] order scans done", flush=True)
        except Exception as e:
            import traceback; traceback.print_exc(); errors["v2_order_scans"] = repr(e)

    # inter-order mismatch curves (phase-aligned as in investigation/ resolution)
    interorder = {}  # pair_key -> dict with arrays + stats fn data
    if len(v2_orders) >= 2:
        try:
            ref_name = "Extrapolated_N2"
            t_ref, h_ref, _ = v2_orders[ref_name]
            pairs = [("Extrapolated_N3", "N2_vs_N3"), ("Extrapolated_N4", "N2_vs_N4"),
                     ("OutermostExtraction", "N2_vs_Outermost")]
            # N3 vs N4 additionally, ref=N3
            pair_data = {}
            for other_name, key in pairs:
                t_o, h_o, _ = v2_orders[other_name]
                h_o_i = interp_to(t_o, h_o, t_ref)
                mg = (t_ref >= 0) & (t_ref <= 60)
                phi = float(np.angle(inner(h_ref[mg], h_o_i[mg], t_ref[mg])))
                pair_data[key] = {"t_other": t_o, "h_other_on_ref": h_o_i,
                                  "phi_global_deg": float(np.degrees(phi)),
                                  "h_other_phase": h_o_i * np.exp(1j * phi)}
            # N3 vs N4
            t3, h3, _ = v2_orders["Extrapolated_N3"]
            h4_on3 = interp_to(v2_orders["Extrapolated_N4"][0], v2_orders["Extrapolated_N4"][1], t3)
            mg = (t3 >= 0) & (t3 <= 60)
            phi34 = float(np.angle(inner(h3[mg], h4_on3[mg], t3[mg])))
            pair_data["N3_vs_N4"] = {"t_ref": t3, "h_ref": h3, "h_other_phase": h4_on3 * np.exp(1j * phi34),
                                     "phi_global_deg": float(np.degrees(phi34))}

            rows = []
            for j, t0 in enumerate(T0_SCAN):
                row = {"t0": float(t0)}
                for key, pd in pair_data.items():
                    tr = pd.get("t_ref", t_ref); hr = pd.get("h_ref", h_ref)
                    st_naive = pair_stats(tr, hr, tr, pd["h_other_phase"] * np.exp(-1j * np.radians(pd["phi_global_deg"])), float(t0))
                    st = pair_stats(tr, hr, tr, pd["h_other_phase"], float(t0))
                    row[f"{key}_phasemax"] = st["mismatch_phasemax"]
                    row[f"{key}_globalphase"] = mismatch(hr[(tr >= t0) & (tr <= WIN_END)],
                                                          pd["h_other_phase"][(tr >= t0) & (tr <= WIN_END)],
                                                          tr[(tr >= t0) & (tr <= WIN_END)])
                    row[f"{key}_naive_ownpeak"] = st_naive["mismatch_naive"]
                    row[f"{key}_rms_delta_phasealigned"] = st["rms_delta"]
                    row[f"{key}_rms_signal_ref"] = st["rms_signal_ref"]
                    row[f"{key}_delta_over_signal_sq"] = st["delta_over_signal_sq"]
                rows.append(row)
            cols = list(rows[0].keys())
            with open(HERE / "extraction_interorder_mismatch.csv", "w", newline="") as fh:
                w = csv.DictWriter(fh, fieldnames=cols); w.writeheader(); w.writerows(rows)
            summary["interorder_phi_global_deg"] = {k: v["phi_global_deg"] for k, v in pair_data.items()}
            # exact-t0 pair stats (orthogonal decomposition etc.)
            summary["interorder_exact"] = {}
            for key, pd in pair_data.items():
                tr = pd.get("t_ref", t_ref); hr = pd.get("h_ref", h_ref)
                summary["interorder_exact"][key] = {
                    str(int(t0)): pair_stats(tr, hr, tr, pd["h_other_phase"], float(t0))
                    for t0 in EXACT_T0}
            interorder = {"rows": rows, "pair_data_keys": list(pair_data.keys())}
            print("[v2] interorder done", summary["interorder_phi_global_deg"], flush=True)
        except Exception as e:
            import traceback; traceback.print_exc(); errors["v2_interorder"] = repr(e)

    # ------------------------------------------------ sxs: nomemory + Lev5/Lev6
    nomem = None; lev6 = None; lev5 = None; sxs_info = {}
    try:
        import sxs
        sxs_info["sxs_version"] = sxs.__version__
        sxs_info["SXSCONFIGDIR"] = os.environ.get("SXSCONFIGDIR")
        sim6 = sxs.load("SXS:BBH:0305")
        relax = float(sim6.metadata.relaxation_time)
        sxs_info["relaxation_time_lev6"] = relax
        h6obj = sim6.h
        i22 = h6obj.index(2, 2)
        t6_abs = np.array(h6obj.t, dtype=float)
        h6_raw = np.array(h6obj.data[:, i22], dtype=complex)
        t6, h6, tpk6, _ = align_peak(t6_abs, h6_raw)
        lev6 = (t6, h6, tpk6)
        print("[sxs] Lev6 loaded, remove_memory...", flush=True)
        h_nomem_obj = h6obj.remove_memory(relax)
        h6_nomem = np.array(h_nomem_obj.data[:, i22], dtype=complex)
        assert np.allclose(np.array(h_nomem_obj.t, dtype=float), t6_abs)
        t_nm = t6_abs - tpk6
        nomem = (t_nm, h6_nomem, tpk6)
        summary["datasets"]["nomemory_v3_Lev6"] = {"t_rel_max": float(t_nm.max()),
                                                   "peak_abs": float(np.max(np.abs(h6_nomem)))}
        sim5 = sxs.load("SXS:BBH:0305v3.0/Lev5")
        h5obj = sim5.h
        h5_raw = np.array(h5obj.data[:, h5obj.index(2, 2)], dtype=complex)
        t5, h5, tpk5, _ = align_peak(np.array(h5obj.t, dtype=float), h5_raw)
        lev5 = (t5, h5, tpk5)
        sxs_info["lev5_relaxation_time_raw"] = float(sim5.metadata.relaxation_time)
        sxs_info["lev5_t_peak_abs"] = float(tpk5); sxs_info["lev6_t_peak_abs"] = float(tpk6)
        print("[sxs] Lev5 loaded", flush=True)
    except Exception as e:
        import traceback; traceback.print_exc(); errors["sxs_nomem_lev5"] = repr(e)
    summary["sxs"] = sxs_info

    grid_nomem = None
    if nomem is not None:
        t_nm, h_nm, _ = nomem
        grid_nomem = scan_fixed_end(t_nm, h_nm)
        with open(HERE / "mismatch_scan_nomemory_v3_recomputed.csv", "w", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["t0_over_M"] + [f"mismatch_N{N}" for N in range(N_MAX + 1)])
            for j, t0 in enumerate(T0_SCAN):
                w.writerow([float(t0)] + list(grid_nomem[:, j]))
        # sanity vs investigation/ scan
        try:
            inv_rows = list(csv.DictReader(open(INV1 / "mismatch_scan_nomemory_v3.csv")))
            mx = 0.0
            for j, r in enumerate(inv_rows):
                for N in range(N_MAX + 1):
                    mx = max(mx, abs(float(r[f"mismatch_N{N}"]) - float(grid_nomem[N, j])))
            summary["nomem_recompute_vs_investigation_max_abs_diff"] = float(mx)
        except Exception as e:
            errors["nomem_sanity"] = repr(e)
        summary["nomemory_exact"] = exact_fits(t_nm, h_nm)
        print("[nomem] scan done; sanity maxdiff", summary.get("nomem_recompute_vs_investigation_max_abs_diff"), flush=True)

    # ------------------------------------------------ resolution pair (Lev5 vs Lev6 raw)
    res_rows = []; res_exact = {}
    lev_pair = None
    if lev6 is not None and lev5 is not None:
        try:
            t6, h6, _ = lev6; t5, h5, _ = lev5
            h5_on6 = interp_to(t5, h5, t6)
            mg = (t6 >= 0) & (t6 <= 60)
            phi = float(np.angle(inner(h6[mg], h5_on6[mg], t6[mg])))
            h5_phase = h5_on6 * np.exp(1j * phi)
            lev_pair = {"t6": t6, "h6": h6, "h5_phase": h5_phase, "phi_deg": float(np.degrees(phi))}
            for t0 in T0_SCAN:
                st = pair_stats(t6, h6, t6, h5_phase, float(t0))
                m = (t6 >= t0) & (t6 <= WIN_END)
                row = {"t0_over_M": float(t0),
                       "resolution_phasemax": st["mismatch_phasemax"],
                       "resolution_globalphase": mismatch(h6[m], h5_phase[m], t6[m]),
                       "resolution_naive_ownpeak": mismatch(h6[m], h5_on6[m], t6[m]),
                       "rms_signal_lev6": st["rms_signal_ref"],
                       "rms_delta_phasealigned": st["rms_delta"],
                       "rms_delta_perp": st["rms_delta_perp"],
                       "delta_over_signal_sq": st["delta_over_signal_sq"]}
                res_rows.append(row)
            with open(HERE / "resolution_floor2.csv", "w", newline="") as fh:
                w = csv.DictWriter(fh, fieldnames=list(res_rows[0].keys())); w.writeheader(); w.writerows(res_rows)
            res_exact = {str(int(t0)): pair_stats(t6, h6, t6, h5_phase, float(t0)) for t0 in EXACT_T0}
            summary["resolution_pair"] = {"phi_global_deg_0_60": float(np.degrees(phi)), "exact": res_exact}
            print("[res] done phi_deg", np.degrees(phi), flush=True)
        except Exception as e:
            import traceback; traceback.print_exc(); errors["resolution_pair"] = repr(e)

    # ------------------------------------------------ 3a/b/c window variants on nomemory
    if nomem is not None:
        t_nm, h_nm, _ = nomem
        try:
            variants = []  # (name, fit_end_fn, eval_end_fn)
            variants.append(("baseline_fit90_eval90", lambda t0: WIN_END, lambda t0: WIN_END))
            variants.append(("fixeddur20_fit_eval", lambda t0: min(t0 + 20.0, float(t_nm[-1])), lambda t0: min(t0 + 20.0, float(t_nm[-1]))))
            variants.append(("fixeddur40_fit_eval", lambda t0: min(t0 + 40.0, float(t_nm[-1])), lambda t0: min(t0 + 40.0, float(t_nm[-1]))))
            variants.append(("fit90_eval30", lambda t0: WIN_END, lambda t0: min(t0 + 30.0, WIN_END)))
            variants.append(("fit30_eval90", lambda t0: min(t0 + 30.0, WIN_END), lambda t0: WIN_END))
            variant_rows = []
            variant_exact = {}
            for vname, ffn, efn in variants:
                vexact = {}
                for t0 in EXACT_T0:
                    vexact[str(int(t0))] = {}
                    for N in [0, 7]:
                        mm, _f = mismatch_eval_on(t_nm, h_nm, float(t0), N, ffn(float(t0)), efn(float(t0)))
                        vexact[str(int(t0))][str(N)] = mm
                variant_exact[vname] = vexact
                # full scan only for N=0,7 (chart-relevant); all-N baseline already in grid_nomem
                for j, t0 in enumerate(T0_SCAN):
                    row = {"variant": vname, "t0_over_M": float(t0),
                           "tfit_end": float(ffn(float(t0))), "teval_end": float(efn(float(t0)))}
                    for N in [0, 7]:
                        mm, _f = mismatch_eval_on(t_nm, h_nm, float(t0), N, ffn(float(t0)), efn(float(t0)))
                        row[f"mismatch_N{N}"] = mm
                    variant_rows.append(row)
            with open(HERE / "window_fit_variants_nomemory.csv", "w", newline="") as fh:
                w = csv.DictWriter(fh, fieldnames=["variant", "t0_over_M", "tfit_end", "teval_end", "mismatch_N0", "mismatch_N7"])
                w.writeheader(); w.writerows(variant_rows)
            summary["window_fit_variants_exact"] = variant_exact
            summary["window_fit_variants_note"] = (
                "(c) fundamental-only at late t0 is the N=0 baseline column: nomem exact "
                "N0 vs N7 at 30/50/60M are in nomemory_exact; convergence of all N there "
                "(factor <2 at 60M) is itself the floor-dominated signature. "
                "fit90_eval30 isolates the late segment [t0+30,90]: if the rise is driven "
                "there, eval30 stays low while baseline rises. fit30_eval90 extrapolates a "
                "fit made only on the early (high-signal) segment into the late segment.")
            print("[windows] done", flush=True)
        except Exception as e:
            import traceback; traceback.print_exc(); errors["window_variants"] = repr(e)

        # ------------------------------------------------ 3e offset d on nomemory
        try:
            off_rows = []
            off_exact = {}
            for t0 in EXACT_T0:
                off_exact[str(int(t0))] = {}
                for N in range(N_MAX + 1):
                    f0 = fit_window(t_nm, h_nm, float(t0), N, WIN_END, offset=False)
                    fd = fit_window(t_nm, h_nm, float(t0), N, WIN_END, offset=True)
                    off_exact[str(int(t0))][str(N)] = {
                        "mismatch_no_d": f0["mismatch_fitwindow"],
                        "mismatch_with_d": fd["mismatch_fitwindow"],
                        "d_abs": float(abs(fd["C"][0])), "d_re": float(fd["C"][0].real), "d_im": float(fd["C"][0].imag)}
            for j, t0 in enumerate(T0_SCAN):
                row = {"t0_over_M": float(t0)}
                for N in [0, 7]:
                    f0 = fit_window(t_nm, h_nm, float(t0), N, WIN_END, offset=False)
                    fd = fit_window(t_nm, h_nm, float(t0), N, WIN_END, offset=True)
                    row[f"mismatch_no_d_N{N}"] = f0["mismatch_fitwindow"]
                    row[f"mismatch_with_d_N{N}"] = fd["mismatch_fitwindow"]
                    row[f"d_abs_N{N}"] = float(abs(fd["C"][0]))
                off_rows.append(row)
            with open(HERE / "offset_d_nomemory.csv", "w", newline="") as fh:
                w = csv.DictWriter(fh, fieldnames=list(off_rows[0].keys())); w.writeheader(); w.writerows(off_rows)
            summary["offset_d_nomemory_exact"] = off_exact
            print("[offset] done", flush=True)
        except Exception as e:
            import traceback; traceback.print_exc(); errors["offset_d"] = repr(e)

    # ------------------------------------------------ 3d free (Mf,chi) refit
    if nomem is not None:
        try:
            import scipy.optimize.nonlin
            if not hasattr(scipy.optimize.nonlin, "NoConvergence"):
                scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence
            import qnm
            from scipy.optimize import least_squares
            fit_sum = json.loads((RESULTS / "fit_summary.json").read_text())
            Mf0, chi0 = float(fit_sum["M_f"]), float(fit_sum["chi_f"])
            modes = [qnm.modes_cache(s=-2, l=2, m=2, n=n) for n in range(N_MAX + 1)]

            def omegas_qnm(Mf, chi, N):
                return np.array([complex(modes[n](a=float(chi))[0]) / float(Mf) for n in range(N + 1)])

            check = omegas_qnm(Mf0, chi0, N_MAX)
            summary["free_refit_qnm_check_vs_csv_max_abs"] = float(np.max(np.abs(check - OMEGAS)))
            t_nm, h_nm, _ = nomem
            free_rows = []
            free_exact = {}
            for t0 in [30.0, 50.0, 60.0]:
                for N in [0, 7]:
                    m = (t_nm >= t0) & (t_nm <= WIN_END)
                    ts, hs = t_nm[m], h_nm[m]
                    f_fixed = fit_window(t_nm, h_nm, t0, N, WIN_END, offset=False)
                    def resid(x, ts=ts, hs=hs, t0=t0, N=N):
                        om = omegas_qnm(x[0], x[1], N)
                        A = design(ts, t0, om, offset=False)
                        C, *_ = lstsq(A, hs)
                        r = A @ C - hs
                        return np.concatenate([r.real, r.imag])
                    r = least_squares(resid, x0=[Mf0, chi0], bounds=([0.85, 0.40], [1.05, 0.95]),
                                      x_scale=[Mf0, chi0], ftol=1e-14, xtol=1e-14, gtol=1e-14,
                                      max_nfev=400 if N == 7 else 400)
                    Mf_f, chi_f_ = float(r.x[0]), float(r.x[1])
                    om_f = omegas_qnm(Mf_f, chi_f_, N)
                    A_f = design(ts, t0, om_f, offset=False)
                    C_f, *_ = lstsq(A_f, hs)
                    mm_free = mismatch(hs, A_f @ C_f, ts)
                    resid_free = hs - A_f @ C_f
                    rec = {"t0_over_M": float(t0), "N_qnm": int(N),
                           "mismatch_fixed_Mf_chi": f_fixed["mismatch_fitwindow"],
                           "mismatch_free_Mf_chi": float(mm_free),
                           "ratio_fixed_over_free": float(f_fixed["mismatch_fitwindow"] / mm_free) if mm_free > 0 else float("nan"),
                           "Mf_fixed": Mf0, "chi_fixed": chi0, "Mf_free": Mf_f, "chi_free": chi_f_,
                           "dMf_rel_free_minus_fixed": float((Mf_f - Mf0) / Mf0),
                           "dchi_free_minus_fixed": float(chi_f_ - chi0),
                           "omega0_fixed_re": float(OMEGAS[0].real), "omega0_fixed_im": float(OMEGAS[0].imag),
                           "omega0_free_re": float(om_f[0].real), "omega0_free_im": float(om_f[0].imag),
                           "resid_rms_fixed": f_fixed["resid_rms"],
                           "resid_rms_free": float(np.sqrt(np.mean(np.abs(resid_free) ** 2))),
                           "signal_rms": f_fixed["signal_rms"],
                           "success": bool(r.success), "nfev": int(r.nfev), "status": int(r.status),
                           "cost": float(r.cost), "message": str(r.message)}
                    free_rows.append(rec)
                    free_exact[f"t0{int(t0)}_N{N}"] = rec
                    print(f"[free] t0={t0} N={N} fixed={rec['mismatch_fixed_Mf_chi']:.3e} free={mm_free:.3e} Mf={Mf_f:.6f} chi={chi_f_:.6f} nfev={r.nfev}", flush=True)
            with open(HERE / "free_remnant_refit.csv", "w", newline="") as fh:
                w = csv.DictWriter(fh, fieldnames=list(free_rows[0].keys())); w.writeheader(); w.writerows(free_rows)
            summary["free_remnant_refit"] = free_exact
            summary["free_remnant_refit_method"] = (
                "Variable projection: min over (Mf,chi) by scipy least_squares (trf, bounds "
                "Mf in [0.85,1.05], chi in [0.40,0.95], x0 = catalog Mf=0.9520329, chi=0.6920852); "
                "at each (Mf,chi) the complex C are solved exactly by linear lstsq, which is the "
                "joint (Mf,chi,C) least-squares optimum for that (Mf,chi). Omegas from qnm "
                "modes_cache(s=-2,l=2,m=2,n)/Mf; check vs qnm_omegas_0305.csv in summary.")
        except Exception as e:
            import traceback; traceback.print_exc(); errors["free_refit"] = repr(e)

    # ------------------------------------------------ 4 signal/noise budget
    if nomem is not None:
        try:
            t_nm, h_nm, _ = nomem
            budget_rows = []
            for t0 in EXACT_T0:
                m = (t_nm >= t0) & (t_nm <= WIN_END)
                sig_nm = rms(h_nm[m])
                row = {"t0_over_M": float(t0), "window": f"[{int(t0)},90]",
                       "rms_signal_nomemory": sig_nm}
                for N in [0, 7]:
                    f = fit_window(t_nm, h_nm, float(t0), N, WIN_END, offset=False)
                    row[f"mismatch_nomem_N{N}"] = f["mismatch_fitwindow"]
                    row[f"rms_resid_nomem_N{N}"] = f["resid_rms"]
                    row[f"resid_over_signal_N{N}"] = f["resid_rms"] / sig_nm
                    row[f"half_resid_over_signal_sq_N{N}"] = 0.5 * (f["resid_rms"] / sig_nm) ** 2
                # resolution delta (raw Lev5/6, global phase)
                if lev_pair is not None:
                    st = pair_stats(lev_pair["t6"], lev_pair["h6"], lev_pair["t6"], lev_pair["h5_phase"], float(t0))
                    row["rms_delta_resolution_phasealigned"] = st["rms_delta"]
                    row["rms_delta_resolution_perp"] = st["rms_delta_perp"]
                    row["floor_resolution_phasemax_mismatch"] = st["mismatch_phasemax"]
                    row["floor_resolution_globalphase_mismatch"] = mismatch(
                        lev_pair["h6"][m] if False else lev_pair["h6"][(lev_pair["t6"] >= t0) & (lev_pair["t6"] <= WIN_END)],
                        lev_pair["h5_phase"][(lev_pair["t6"] >= t0) & (lev_pair["t6"] <= WIN_END)],
                        lev_pair["t6"][(lev_pair["t6"] >= t0) & (lev_pair["t6"] <= WIN_END)])
                    row["implied_resolution_delta_over_signal_sq"] = (st["rms_delta"] / sig_nm) ** 2
                    row["implied_resolution_perp_half_sq"] = 0.5 * (st["rms_delta_perp"] / sig_nm) ** 2
                # extraction deltas (v2)
                if "interorder_exact" in summary:
                    for key in ["N2_vs_N4", "N2_vs_N3"]:
                        st = summary["interorder_exact"][key][str(int(t0))]
                        row[f"rms_delta_extraction_{key}_phasealigned"] = st["rms_delta"]
                        row[f"rms_delta_extraction_{key}_perp"] = st["rms_delta_perp"]
                        row[f"floor_extraction_{key}_phasemax"] = st["mismatch_phasemax"]
                        row[f"implied_extraction_{key}_delta_over_signal_sq"] = (st["rms_delta"] / sig_nm) ** 2
                        row[f"implied_extraction_{key}_perp_half_sq"] = 0.5 * (st["rms_delta_perp"] / sig_nm) ** 2
                # v2 signal rms for denominator cross-check
                if "Extrapolated_N2" in v2_orders:
                    tv2, hv2, _ = v2_orders["Extrapolated_N2"]
                    mv2 = (tv2 >= t0) & (tv2 <= WIN_END)
                    row["rms_signal_v2N2"] = rms(hv2[mv2])
                budget_rows.append(row)
            with open(HERE / "signal_noise_budget.csv", "w", newline="") as fh:
                w = csv.DictWriter(fh, fieldnames=list(budget_rows[0].keys())); w.writeheader(); w.writerows(budget_rows)
            summary["signal_noise_budget"] = budget_rows
            summary["signal_noise_budget_note"] = (
                "(delta/signal)^2 is an upper scale, NOT a mismatch floor: a delta parallel to the "
                "signal (pure amplitude/phase rescaling, the dominant character of both Lev5-Lev6 "
                "and inter-extrapolation differences) is removed by mismatch normalisation. "
                "The honest floors in mismatch units are the phasemax/global-phase mismatches "
                "between the two waveforms; half*(delta_perp/signal)^2 (orthogonal component only) "
                "is the corresponding RMS-based scale. Compare those, not (delta/signal)^2, to the "
                "observed nomemory mismatch.")
            print("[budget] done", flush=True)
        except Exception as e:
            import traceback; traceback.print_exc(); errors["budget"] = repr(e)

    summary["outputs"] = {
        "v2_file_inventory.csv": "every group/dataset in the v2 Lev6 file (shape/dtype)",
        "mismatch_scan_v2_extrapolation_orders.csv": "t0 x {N2,N3,N4,Outermost} x qnm N0..7 scans, window [t0,90]",
        "extraction_interorder_mismatch.csv": "per-t0 phasemax/global-phase/naive inter-order mismatches + RMS deltas (pairs N2-N3,N2-N4,N2-Outermost,N3-N4)",
        "mismatch_scan_nomemory_v3_recomputed.csv": "nomemory v3 scan recomputed (sanity vs investigation/)",
        "resolution_floor2.csv": "Lev5-vs-Lev6 phasemax/global/naive per t0 (raw Lev, global phase from [0,60])",
        "window_fit_variants_nomemory.csv": "baseline/dur20/dur40/fit90eval30/fit30eval90 for N=0,7 (full scan) ",
        "offset_d_nomemory.csv": "nomemory +/- constant d, N=0,7 full scan",
        "free_remnant_refit.csv": "free (Mf,chi) refits at t0=30,50,60 for N=0,7 (fixed vs free)",
        "signal_noise_budget.csv": "budget table at t0=0,30,50,60 over [t0,90]",
        "figs/extraction_orders_mismatch.png": "Fig: v2 order scans N=0,7",
        "figs/interorder_and_resolution_floors.png": "Fig: nomem N7 vs resolution/extraction floors",
        "figs/window_variants2.png": "Fig: window/fit-eval variants N=0,7",
        "figs/free_and_offset_exact.png": "Fig: exact-t0 bars fixed vs free vs +d",
        "figs/signal_noise_budget.png": "Fig: budget bars at t0=60 (mismatch units)",
    }

    # ------------------------------------------------ figures
    plt.rcParams.update({"figure.dpi": 140, "font.size": 10})
    try:
        if grids_v2:
            fig, axs = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
            styles = {"Extrapolated_N2": "k-", "Extrapolated_N3": "r--",
                      "Extrapolated_N4": "b--", "OutermostExtraction": "g:"}
            for ax, N in zip(axs, [0, 7]):
                for gname, g in grids_v2.items():
                    ax.plot(T0_SCAN, g[N], styles[gname], lw=1.3, label=order_labels[gname])
                ax.set_yscale("log"); ax.set_xlabel(r"fit start $t_0\ [M]$"); ax.set_ylabel("mismatch")
                ax.set_title(f"v2 Lev6, qnm N={N}, window [t0,90]M"); ax.grid(True, which="both", alpha=0.25)
                ax.axvspan(30, 60, color="0.9", zorder=0); ax.legend(fontsize=8)
            fig.suptitle("Extraction-order scans (v2 file): all orders rise together at late $t_0$")
            fig.tight_layout(); fig.savefig(FIGS / "extraction_orders_mismatch.png"); plt.close(fig)
    except Exception as e:
        errors["fig_extraction"] = repr(e)

    try:
        fig, ax = plt.subplots(figsize=(8, 5))
        if grid_nomem is not None:
            ax.plot(T0_SCAN, grid_nomem[7], "k-", lw=1.6, label="nomemory v3, qnm N=7 (observed)")
            ax.plot(T0_SCAN, grid_nomem[0], "k--", lw=1.1, label="nomemory v3, qnm N=0")
        if res_rows:
            ax.plot(T0_SCAN, [r["resolution_phasemax"] for r in res_rows], "b-", lw=1.4,
                    label="resolution floor: Lev5-vs-Lev6 phasemax")
            ax.plot(T0_SCAN, [r["resolution_globalphase"] for r in res_rows], "b--", lw=1.0,
                    label="resolution: global-phase aligned")
        if interorder.get("rows"):
            rows = interorder["rows"]
            ax.plot(T0_SCAN, [r["N2_vs_N4_phasemax"] for r in rows], "r-", lw=1.4,
                    label="extraction floor: v2 N2-vs-N4 phasemax")
            ax.plot(T0_SCAN, [r["N2_vs_N3_phasemax"] for r in rows], "r--", lw=1.0,
                    label="extraction: v2 N2-vs-N3 phasemax")
            ax.plot(T0_SCAN, [r["N2_vs_Outermost_phasemax"] for r in rows], "g:", lw=1.2,
                    label="v2 N2-vs-OutermostExtraction phasemax (finite radius, not extrapolated)")
        ax.set_yscale("log"); ax.set_xlabel(r"fit start $t_0\ [M]$"); ax.set_ylabel("mismatch over $[t_0,90]M$")
        ax.set_title("Observed nomemory mismatch vs resolution/extraction floors")
        ax.axvspan(30, 60, color="0.92", zorder=0); ax.text(45, 3e-3, "turnover /\nfloor regime", ha="center", fontsize=8)
        ax.grid(True, which="both", alpha=0.25); ax.legend(fontsize=8, loc="upper left")
        fig.tight_layout(); fig.savefig(FIGS / "interorder_and_resolution_floors.png"); plt.close(fig)
    except Exception as e:
        errors["fig_floors"] = repr(e)

    try:
        if nomem is not None:
            fig, axs = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
            wrows = list(csv.DictReader(open(HERE / "window_fit_variants_nomemory.csv")))
            styles = {"baseline_fit90_eval90": "k-", "fixeddur20_fit_eval": "r-",
                      "fixeddur40_fit_eval": "b--", "fit90_eval30": "g-", "fit30_eval90": "m--"}
            for ax, N in zip(axs, [0, 7]):
                seen = {}
                for r in wrows:
                    seen.setdefault(r["variant"], []).append((float(r["t0_over_M"]), float(r[f"mismatch_N{N}"])))
                for vname, pts in seen.items():
                    pts.sort(); ax.plot([p[0] for p in pts], [p[1] for p in pts], styles[vname], lw=1.3, label=vname)
                ax.set_yscale("log"); ax.set_xlabel(r"fit start $t_0\ [M]$"); ax.set_ylabel("mismatch (eval window)")
                ax.set_title(f"nomemory v3, qnm N={N}"); ax.grid(True, which="both", alpha=0.25); ax.legend(fontsize=7)
            fig.suptitle("Window / fit-eval variants on memory-removed v3")
            fig.tight_layout(); fig.savefig(FIGS / "window_variants2.png"); plt.close(fig)
    except Exception as e:
        errors["fig_windows"] = repr(e)

    try:
        if "free_remnant_refit" in summary and "offset_d_nomemory_exact" in summary:
            fig, axs = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
            t0s = [30, 50, 60]
            x = np.arange(len(t0s)); wdt = 0.25
            for axi, N in enumerate([0, 7]):
                ax = axs[axi]
                fixed = [summary["free_remnant_refit"][f"t0{t}_N{N}"]["mismatch_fixed_Mf_chi"] for t in t0s]
                free = [summary["free_remnant_refit"][f"t0{t}_N{N}"]["mismatch_free_Mf_chi"] for t in t0s]
                withd = [summary["offset_d_nomemory_exact"][str(t)][str(N)]["mismatch_with_d"] for t in t0s]
                ax.bar(x - wdt, fixed, wdt, label="fixed (Mf,chi)")
                ax.bar(x, free, wdt, label="free (Mf,chi)")
                ax.bar(x + wdt, withd, wdt, label="+ constant d (fixed Mf,chi)")
                ax.set_yscale("log"); ax.set_xticks(x); ax.set_xticklabels([str(t) for t in t0s])
                ax.set_xlabel(r"$t_0\ [M]$"); ax.set_title(f"qnm N={N}, window [t0,90]M")
                ax.grid(True, which="both", alpha=0.25); ax.legend(fontsize=8)
            axs[0].set_ylabel("mismatch")
            fig.suptitle("Late-$t_0$ remedies on memory-removed v3: freeing remnant vs adding constant $d$")
            fig.tight_layout(); fig.savefig(FIGS / "free_and_offset_exact.png"); plt.close(fig)
    except Exception as e:
        errors["fig_free_offset"] = repr(e)

    try:
        if "signal_noise_budget" in summary:
            rows = {int(r["t0_over_M"]): r for r in summary["signal_noise_budget"]}
            r60 = rows[60]
            labels = ["observed\nnomem N=7", "observed\nnomem N=0",
                      "resolution\nphasemax", "resolution\nglobal-phase",
                      "extraction N2-N4\nphasemax", "extraction N2-N3\nphasemax",
                      "(Δres/σ)²\nupper scale", "(Δextr/σ)²\nupper scale"]
            vals = [r60["mismatch_nomem_N7"], r60["mismatch_nomem_N0"],
                    r60.get("floor_resolution_phasemax_mismatch", np.nan),
                    r60.get("floor_resolution_globalphase_mismatch", np.nan),
                    r60.get("floor_extraction_N2_vs_N4_phasemax", np.nan),
                    r60.get("floor_extraction_N2_vs_N3_phasemax", np.nan),
                    r60.get("implied_resolution_delta_over_signal_sq", np.nan),
                    r60.get("implied_extraction_N2_vs_N4_delta_over_signal_sq", np.nan)]
            fig, ax = plt.subplots(figsize=(9, 4.5))
            cols = ["k", "0.5", "b", "b", "r", "r", "0.75", "0.85"]
            bars = ax.bar(range(len(labels)), vals, color=cols)
            ax.set_yscale("log"); ax.set_xticks(range(len(labels))); ax.set_xticklabels(labels, fontsize=8)
            ax.set_ylabel("mismatch / implied scale over $[60,90]M$")
            ax.set_title("Signal/noise budget at $t_0=60M$, window $[60,90]M$ (memory-removed v3 observed)")
            for b, v in zip(bars, vals):
                if np.isfinite(v):
                    ax.text(b.get_x() + b.get_width() / 2, v * 1.4, f"{v:.1e}", ha="center", fontsize=8)
            ax.grid(True, axis="y", which="both", alpha=0.25)
            fig.tight_layout(); fig.savefig(FIGS / "signal_noise_budget.png"); plt.close(fig)
    except Exception as e:
        errors["fig_budget"] = repr(e)

    summary["runtime_s"] = float(time.time() - t_start)
    summary["environment"] = {"python": sys.version, "platform": platform.platform(),
                              "numpy": np.__version__}
    (HERE / "investigation2_summary.json").write_text(json.dumps(summary, indent=1, default=str))
    print(json.dumps({"errors": errors,
                      "nomem_exact_N7": {k: summary.get("nomemory_exact", {}).get(k, {}).get("7") for k in ["30", "50", "60"]},
                      "free": {k: (v["mismatch_fixed_Mf_chi"], v["mismatch_free_Mf_chi"]) for k, v in summary.get("free_remnant_refit", {}).items()},
                      "offset60_N7": summary.get("offset_d_nomemory_exact", {}).get("60", {}).get("7"),
                      "budget60": [r for r in summary.get("signal_noise_budget", []) if r.get("t0_over_M") == 60.0],
                      "v2_order_exact_N7_60": {k: v.get("60", {}).get("7") for k, v in summary.get("v2_extraction_scans_exact", {}).items()},
                      }, indent=1, default=str))
    print("DONE in %.1fs -> %s" % (time.time() - t_start, HERE), flush=True)


if __name__ == "__main__":
    main()
