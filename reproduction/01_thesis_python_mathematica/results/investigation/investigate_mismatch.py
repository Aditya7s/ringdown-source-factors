#!/usr/bin/env python
"""
Task B investigation: late-time rise in ringdown mismatch curves for SXS:BBH:0305.

Experiments (conventions identical to stage-1 fit_bbh0305.py):
  omegas from ../tables/qnm_omegas_0305.csv (total-mass units),
  linear lstsq amplitudes refit per t0, mismatch Eq.21 over fit window,
  t0 = linspace(-25,60,50), N=0..7, t aligned at peak |h22|.

  1. BASELINE raw v3   : data/sxs/h0305.npz
  2. MEMORY-REMOVED v3 : sxs.load Lev6, h.remove_memory(relaxation_time)
  3. V2 FILE           : D: thesis-era rhOverM...h5 Extrapolated_N2 Y_l2_m2
  4. RESOLUTION FLOOR  : Lev5 vs Lev6 (each own-peak aligned, Lev5 interp)
  5. WINDOW VARIANTS   : on memory-removed v3, fixed-end 90 vs fixed-duration
                         dT=30,80 (tmax=t0+dT capped at data end)

Run (WSL):  /home/adi/astroproject/ringdown-review/.venv/bin/python investigate_mismatch.py
Outputs (this directory): mismatch_scan_{raw_v3,nomemory_v3,v2}.csv,
resolution_mismatch.csv, window_variants.csv, investigation_summary.json, figs/*.png
Does NOT modify any stage-1 file.
"""
import csv
import json
import os
import platform
import sys
import time
from pathlib import Path

# sxs cache must be set BEFORE importing sxs (see docs/01 §2.2).
os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")

import numpy as np
from scipy.linalg import lstsq

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

_trapz = getattr(np, "trapezoid", None) or np.trapz

HERE = Path(__file__).resolve().parent          # .../results/investigation
RESULTS = HERE.parent                            # .../01_thesis.../results
STAGE1 = RESULTS.parent                          # .../01_thesis_python_mathematica
PROJECT = STAGE1.parents[1]                      # ringdown-source-factors
DATA_SXS = PROJECT / "data" / "sxs"
TABLES_STAGE1 = RESULTS / "tables"
FIGS = HERE / "figs"
FIGS.mkdir(parents=True, exist_ok=True)

T0_SCAN = np.linspace(-25.0, 60.0, 50)
N_MAX = 7
EXACT_T0 = [0.0, 30.0, 60.0]
WIN_END = 90.0

errors = {}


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


def mismatch(h_nr, h_mod, t_seg):
    num = _trapz(h_nr * np.conj(h_mod), x=t_seg)
    n1 = np.sqrt(np.real(_trapz(h_nr * np.conj(h_nr), x=t_seg)))
    n2 = np.sqrt(np.real(_trapz(h_mod * np.conj(h_mod), x=t_seg)))
    if n1 < 1e-14 or n2 < 1e-14 or not np.isfinite(num):
        return 1.0
    return 1.0 - float(np.real(num) / (n1 * n2))


def fit_mismatch(t, h, t0, N, tmax):
    m = (t >= t0) & (t <= tmax)
    t_seg, h_seg = t[m], h[m]
    if len(t_seg) < N + 2:
        return 1.0, np.nan, len(t_seg)
    om = OMEGAS[: N + 1]
    A = np.exp(-1j * np.outer(t_seg - t0, om))
    C, *_ = lstsq(A, h_seg)
    mm = mismatch(h_seg, A @ C, t_seg)
    cond = float(np.linalg.cond(A))
    return mm, cond, len(t_seg)


def scan_fixed_end(t, h, tmax=WIN_END):
    grid = np.zeros((N_MAX + 1, len(T0_SCAN)))
    cond = np.zeros_like(grid)
    for N in range(N_MAX + 1):
        for j, t0 in enumerate(T0_SCAN):
            grid[N, j], cond[N, j], _ = fit_mismatch(t, h, float(t0), N, tmax)
    return grid, cond


def scan_window(t, h, mode):
    """mode: ('fixed_end',90) or ('duration',dT). Returns grid, tmax_array."""
    grid = np.zeros((N_MAX + 1, len(T0_SCAN)))
    tmax_arr = np.zeros(len(T0_SCAN))
    t_end = float(t[-1])
    for j, t0 in enumerate(T0_SCAN):
        if mode[0] == "fixed_end":
            tmax = mode[1]
        else:
            tmax = min(float(t0) + mode[1], t_end)
        tmax_arr[j] = tmax
        for N in range(N_MAX + 1):
            grid[N, j], _, _ = fit_mismatch(t, h, float(t0), N, tmax)
    return grid, tmax_arr


def exact_fits(t, h, tmax_fn):
    """mismatch at exact t0=0,30,60 for all N, tmax_fn(t0)->tmax."""
    out = {}
    for t0 in EXACT_T0:
        tmax = tmax_fn(t0)
        out[str(int(t0))] = {str(N): float(fit_mismatch(t, h, t0, N, tmax)[0])
                              for N in range(N_MAX + 1)}
        out[str(int(t0))]["tmax"] = float(tmax)
    return out


def write_scan_csv(path, grid, cond):
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["t0_over_M"] + [f"mismatch_N{N}" for N in range(N_MAX + 1)]
                   + [f"cond_N{N}" for N in range(N_MAX + 1)])
        for j, t0 in enumerate(T0_SCAN):
            w.writerow([float(t0)] + list(grid[:, j]) + list(cond[:, j]))


def bin_stats(t, h, bins):
    out = {}
    for lo, hi in bins:
        m = (t >= lo) & (t < hi) if np.isfinite(hi) else (t >= lo)
        seg = h[m]
        if len(seg) == 0:
            continue
        mean = complex(np.mean(seg))
        out[f"{lo:g}..{hi:g}" if np.isfinite(hi) else f">{lo:g}"] = {
            "mean_re": float(mean.real), "mean_im": float(mean.imag),
            "mean_abs": float(abs(mean)),
            "rms": float(np.sqrt(np.mean(np.abs(seg) ** 2))),
            "abs_mean_rms": float(np.mean(np.abs(seg))),
            "n": int(len(seg)),
        }
    return out


def dataset_info(t_rel, h, t_peak_abs, label):
    i = int(np.argmax(np.abs(h)))
    return {"label": label, "t_peak_abs": float(t_peak_abs),
            "t_rel_min": float(t_rel.min()), "t_rel_max": float(t_rel.max()),
            "n_points": int(len(t_rel)),
            "peak_abs_h22": float(np.abs(h[i])),
            "peak_rel_t": float(t_rel[i])}


def plateau_metrics(grid):
    """grid[N, j] on T0_SCAN. Ratio mismatch(t0=60)/min over t0 in [0,60]."""
    sel = T0_SCAN >= 0
    out = {}
    for N in [0, 7]:
        row = grid[N]
        out[f"N{N}"] = {
            "mismatch_at_last_t0_60": float(row[-1]),
            "min_t0_ge0": float(np.min(row[sel])),
            "t0_at_min_ge0": float(T0_SCAN[sel][int(np.argmin(row[sel]))]),
            "ratio_60_over_min_ge0": float(row[-1] / np.min(row[sel])),
            "mismatch_t0_minus0p7_approx": float(row[int(np.argmin(np.abs(T0_SCAN)))]),
        }
    return out


def main():
    t_start = time.time()
    summary = {"conventions": {
        "omegas_csv": str(TABLES_STAGE1 / "qnm_omegas_0305.csv"),
        "omegas_total_mass": [{"re": float(w.real), "im": float(w.imag)} for w in OMEGAS],
        "t0_scan": "linspace(-25,60,50)", "N": "0..7",
        "window_baseline": "[t0,90] M, t aligned at peak |h22|",
        "fit": "linear lstsq amplitudes refit per t0; mismatch Eq.21 over fit window",
        "exact_t0_fits": "separate fits at t0=0,30,60 (scan grid does not contain 0/30 exactly; 60 is last scan point)",
    }, "errors": errors}

    # ---------------------------------------------------------- 1. raw v3 npz
    d = np.load(DATA_SXS / "h0305.npz")
    t_raw, h_raw, tpk_raw, _ = align_peak(d["t"], d["h22"])
    ds_raw = dataset_info(t_raw, h_raw, tpk_raw, "raw_v3_npz_SXS_v3.0.0_Lev6_Strain_N2")
    print("[1] raw v3 npz", ds_raw, flush=True)
    grid_raw, cond_raw = scan_fixed_end(t_raw, h_raw)
    write_scan_csv(HERE / "mismatch_scan_raw_v3.csv", grid_raw, cond_raw)

    # sanity vs stage-1 scan
    sanity = {}
    stage1_path = TABLES_STAGE1 / "mismatch_scan.csv"
    if stage1_path.exists():
        rows = list(csv.DictReader(open(stage1_path)))
        assert len(rows) == len(T0_SCAN)
        max_abs, max_rel = 0.0, 0.0
        for j, r in enumerate(rows):
            for N in range(N_MAX + 1):
                ref = float(r[f"mismatch_N{N}"]); ours = float(grid_raw[N, j])
                max_abs = max(max_abs, abs(ours - ref))
                if ref > 0:
                    max_rel = max(max_rel, abs(ours - ref) / ref)
        sanity = {"stage1_csv": str(stage1_path), "max_abs_diff_mismatch": float(max_abs),
                  "max_rel_diff_mismatch": float(max_rel)}
    summary["sanity_baseline_vs_stage1"] = sanity
    print("[1] sanity vs stage1:", sanity, flush=True)

    # ---------------------------------------------------------- 2/4. sxs Lev6 (+memory) and Lev5
    lev6 = None; nomem = None; lev5 = None
    sxs_info = {}
    try:
        os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")
        import sxs
        sxs_info["sxs_version"] = sxs.__version__
        sxs_info["SXSCONFIGDIR"] = os.environ.get("SXSCONFIGDIR")
        try:
            df = sxs.load("dataframe", tag="3.0.0")
            sxs_info["dataframe_shape"] = [int(x) for x in df.shape]
            sxs_info["dataframe_tag"] = "3.0.0 (pinned, from cache)"
        except Exception as e:
            sxs_info["dataframe_load_note"] = repr(e)
        sim6 = sxs.load("SXS:BBH:0305")
        sxs_info["sim6_repr"] = str(sim6)
        relax = float(sim6.metadata.relaxation_time)
        sxs_info["relaxation_time"] = relax
        h6obj = sim6.h
        i22 = h6obj.index(2, 2)
        t6_abs = np.array(h6obj.t, dtype=float)
        h6_raw = np.array(h6obj.data[:, i22], dtype=complex)
        t6, h6, tpk6, _ = align_peak(t6_abs, h6_raw)
        lev6 = (t6, h6, tpk6)
        sxs_info["lev6_vs_npz_max_abs_h22_diff_same_grid"] = (
            float(np.max(np.abs(h6_raw - d["h22"]))) if len(h6_raw) == len(d["h22"]) and np.allclose(t6_abs, d["t"]) else None)
        print("[2] Lev6 via sxs", sxs_info, flush=True)

        print("[2] remove_memory(relaxation_time=%s) ..." % relax, flush=True)
        h_nomem_obj = h6obj.remove_memory(relax)
        h6_nomem_raw = np.array(h_nomem_obj.data[:, i22], dtype=complex)
        # same t grid promised by API; verify
        assert np.allclose(np.array(h_nomem_obj.t, dtype=float), t6_abs)
        # Same absolute grid AND same rel-time origin as raw Lev6 (raw peak):
        # task says "same t grid"; re-peaking nomem would shift rel time by ~0.1M.
        t_nm = t6_abs - tpk6
        h_nm = h6_nomem_raw
        tpk_nm = tpk6
        nomem = (t_nm, h_nm, tpk_nm, h6_raw, h6_nomem_raw, t6_abs)
        sxs_info["remove_memory"] = ("h.remove_memory(sim.metadata.relaxation_time) "
                                     "with relaxation_time=float(sim.metadata.relaxation_time); "
                                     "WaveformModes.remove_memory(integration_start_time)")
        print("[2] nomem done", dataset_info(t_nm, h_nm, tpk_nm, "nomemory"), flush=True)

        # Lev5
        print("[4] loading Lev5 ...", flush=True)
        sim5 = sxs.load("SXS:BBH:0305v3.0/Lev5")
        sxs_info["sim5_repr"] = str(sim5)
        h5obj = sim5.h
        h5_raw = np.array(h5obj.data[:, h5obj.index(2, 2)], dtype=complex)
        t5, h5, tpk5, _ = align_peak(np.array(h5obj.t, dtype=float), h5_raw)
        lev5 = (t5, h5, tpk5)
        sxs_info["lev5_relaxation_time"] = float(sim5.metadata.relaxation_time)
        print("[4] Lev5", dataset_info(t5, h5, tpk5, "lev5"), flush=True)
    except Exception as e:
        import traceback; traceback.print_exc()
        errors["sxs_lev6_nomem_lev5"] = repr(e)
    summary["sxs"] = sxs_info

    datasets = {}
    datasets["raw_v3"] = (t_raw, h_raw, tpk_raw)
    summary["datasets"] = {"raw_v3_npz": ds_raw}

    grid_nomem = cond_nomem = None
    if nomem is not None:
        t_nm, h_nm, tpk_nm, h6_raw_, h6_nm_raw_, t6_abs_ = nomem
        datasets["nomemory_v3"] = (t_nm, h_nm, tpk_nm)
        summary["datasets"]["nomemory_v3_Lev6"] = dataset_info(t_nm, h_nm, tpk_nm, "nomemory_v3_Lev6")
        grid_nomem, cond_nomem = scan_fixed_end(t_nm, h_nm)
        write_scan_csv(HERE / "mismatch_scan_nomemory_v3.csv", grid_nomem, cond_nomem)
        # memory component on the (shared) absolute grid, own-peak (raw) rel time
        mem = h6_raw_ - h6_nm_raw_
        summary["memory_component_h22_raw_minus_nomem"] = {
            "note": "complex h22 difference, sxs Lev6 grid, rel time = raw-peak aligned",
            "bins": bin_stats(t6, mem, [(60, 90), (90, 120), (100, np.inf), (120, np.inf), (0, 30)]),
            "rms_all_rel_gt60": float(np.sqrt(np.mean(np.abs(mem[t6 > 60]) ** 2))),
        }

    # ---------------------------------------------------------- 3. v2 file
    v2_candidates = [
        Path("/mnt/d/Adi ASUS PC Files/Documents/College/Research/2022 Summer Fellowship/SXS_BBH_0305v2/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5"),
        Path(r"D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5"),
    ]
    v2_path = next((p for p in v2_candidates if p.exists()), None)
    grid_v2 = None
    if v2_path is not None:
        try:
            import h5py
            with h5py.File(str(v2_path), "r") as f:
                a = f["Extrapolated_N2.dir/Y_l2_m2.dat"][:]
            t_v2_abs, h_v2_raw = a[:, 0], a[:, 1] + 1j * a[:, 2]
            t_v2, h_v2, tpk_v2, _ = align_peak(t_v2_abs, h_v2_raw)
            datasets["v2"] = (t_v2, h_v2, tpk_v2)
            summary["datasets"]["v2_Lev6_Extrapolated_N2"] = dataset_info(t_v2, h_v2, tpk_v2, "v2")
            summary["datasets"]["v2_Lev6_Extrapolated_N2"]["path"] = str(v2_path)
            grid_v2, cond_v2 = scan_fixed_end(t_v2, h_v2)
            write_scan_csv(HERE / "mismatch_scan_v2.csv", grid_v2, cond_v2)
            print("[3] v2 done", summary["datasets"]["v2_Lev6_Extrapolated_N2"], flush=True)
        except Exception as e:
            import traceback; traceback.print_exc()
            errors["v2"] = repr(e)
    else:
        errors["v2"] = f"v2 file not found in {v2_candidates}"

    # ---------------------------------------------------------- late-time means
    bins = [(60, 90), (90, 120), (100, np.inf), (120, np.inf)]
    late = {}
    for name in ["raw_v3", "nomemory_v3", "v2"]:
        if name in datasets:
            tt, hh, _ = datasets[name]
            late[name] = bin_stats(tt, hh, bins)
    if lev5 is not None:
        late["lev5_raw_v3"] = bin_stats(lev5[0], lev5[1], bins)
    if lev6 is not None:
        late["lev6_raw_v3_sxs"] = bin_stats(lev6[0], lev6[1], bins)
    summary["late_time_h22_means"] = late

    # ---------------------------------------------------------- exact-t0 fits (fixed-end 90)
    exact = {}
    for name in ["raw_v3", "nomemory_v3", "v2"]:
        if name in datasets:
            tt, hh, _ = datasets[name]
            exact[name] = exact_fits(tt, hh, lambda t0: WIN_END)
    summary["mismatch_exact_t0_fixed90"] = exact
    summary["plateau_metrics_fixed90"] = {}
    for name, g in [("raw_v3", grid_raw), ("nomemory_v3", grid_nomem), ("v2", grid_v2)]:
        if g is not None:
            summary["plateau_metrics_fixed90"][name] = plateau_metrics(g)

    # ---------------------------------------------------------- 4. resolution floor
    res_summary = {}
    if lev6 is not None and lev5 is not None:
        t6, h6, tpk6 = lev6
        t5, h5, tpk5 = lev5
        summary["datasets"]["lev5_raw_v3"] = dataset_info(t5, h5, tpk5, "lev5")
        summary["datasets"]["lev6_raw_v3_sxs"] = dataset_info(t6, h6, tpk6, "lev6")
        # interpolate Lev5 (own-peak rel time) onto Lev6 rel grid
        h5_on6 = np.interp(t6, t5, h5.real) + 1j * np.interp(t6, t5, h5.imag)
        valid = (t6 >= t5.min()) & (t6 <= t5.max())
        delta = h6 - h5_on6
        # --- alignment diagnostic (added after probe_resolution*.py) ---
        # Own-peak alignment is ill-conditioned BETWEEN resolutions: |h22| near
        # peak varies only ~1e-5 over +-0.3M (flat quartic top), so argmax can
        # shift ~0.5M between Lev5/Lev6, leaving a near-constant phase offset
        # (~14 deg). The naive Eq.21 mismatch is then ~3% at ALL t0 (coherent
        # alignment artifact, NOT a noise floor). Phase-maximised overlap and a
        # global-phase-aligned Delta give the true shape-difference floor.
        def _ov(a, b, x):
            return _trapz(a * np.conj(b), x=x)
        def _phasemax_mm(a, b, x):
            n1 = np.sqrt(np.real(_trapz(a * np.conj(a), x=x)))
            n2 = np.sqrt(np.real(_trapz(b * np.conj(b), x=x)))
            return 1.0 - float(abs(_ov(a, b, x)) / (n1 * n2))
        mg = valid & (t6 >= 0) & (t6 <= 60)
        phi_opt = float(np.angle(_ov(h6[mg], h5_on6[mg], t6[mg])))
        h5_phase = h5_on6 * np.exp(1j * phi_opt)
        delta_phase = h6 - h5_phase
        # best pure time-shift (diagnostic): scan shifts minimizing RMS delta on [0,60]
        best_shift, best_rms = 0.0, np.inf
        for sh in np.arange(-1.0, 1.0001, 0.05):
            h5s = (np.interp(t6 - sh, t5, h5.real) + 1j * np.interp(t6 - sh, t5, h5.imag))
            r = float(np.sqrt(np.mean(np.abs((h6 - h5s)[mg]) ** 2)))
            if r < best_rms:
                best_rms, best_shift = r, float(sh)
        rows = []
        for t0 in T0_SCAN:
            m = (t6 >= float(t0)) & (t6 <= WIN_END) & valid
            mm = mismatch(h6[m], h5_on6[m], t6[m])
            mm_pm = _phasemax_mm(h6[m], h5_on6[m], t6[m])
            mm_pa = mismatch(h6[m], h5_phase[m], t6[m])
            rms_h = float(np.sqrt(np.mean(np.abs(h6[m]) ** 2))) if m.any() else np.nan
            rms_d = float(np.sqrt(np.mean(np.abs(delta[m]) ** 2))) if m.any() else np.nan
            rms_dp = float(np.sqrt(np.mean(np.abs(delta_phase[m]) ** 2))) if m.any() else np.nan
            rows.append([float(t0), float(mm), float(mm_pm), float(mm_pa), rms_h, rms_d,
                         rms_dp, rms_d / rms_h if rms_h else np.nan,
                         rms_dp / rms_h if rms_h else np.nan, WIN_END, float(WIN_END - t0)])
        with open(HERE / "resolution_mismatch.csv", "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["t0_over_M", "resolution_mismatch_lev6_vs_lev5_ownpeak_naive",
                        "resolution_mismatch_phasemax_perwindow",
                        "resolution_mismatch_phase_aligned_global",
                        "rms_h22_lev6", "rms_delta_h22_naive", "rms_delta_h22_phase_aligned",
                        "relative_rms_delta_naive", "relative_rms_delta_phase_aligned",
                        "window_end_over_M", "window_duration_over_M"])
            w.writerows(rows)
        # binned envelope stats
        bbins = [(-25, 0), (0, 10), (10, 30), (30, 60), (60, 90), (90, 120), (120, 152)]
        binned = {}
        for lo, hi in bbins:
            m = valid & (t6 >= lo) & (t6 < hi)
            rh6 = float(np.sqrt(np.mean(np.abs(h6[m]) ** 2)))
            rd = float(np.sqrt(np.mean(np.abs(delta[m]) ** 2)))
            rdp = float(np.sqrt(np.mean(np.abs(delta_phase[m]) ** 2)))
            binned[f"{lo}..{hi}"] = {
                "rms_h6": rh6,
                "rms_h5interp": float(np.sqrt(np.mean(np.abs(h5_on6[m]) ** 2))),
                "rms_delta_naive": rd,
                "mean_abs_delta_naive": float(np.mean(np.abs(delta[m]))),
                "max_abs_delta_naive": float(np.max(np.abs(delta[m]))),
                "rel_rms_delta_naive": rd / rh6,
                "rms_delta_phase_aligned": rdp,
                "mean_abs_delta_phase_aligned": float(np.mean(np.abs(delta_phase[m]))),
                "rel_rms_delta_phase_aligned": rdp / rh6,
                "n": int(m.sum()),
            }
        # exact t0 resolution mismatches, three alignment definitions
        res_exact = {}
        for t0 in EXACT_T0:
            m = valid & (t6 >= t0) & (t6 <= WIN_END)
            res_exact[str(int(t0))] = {
                "naive_ownpeak": float(mismatch(h6[m], h5_on6[m], t6[m])),
                "phasemax_perwindow": float(_phasemax_mm(h6[m], h5_on6[m], t6[m])),
                "phase_aligned_global": float(mismatch(h6[m], h5_phase[m], t6[m])),
            }
        res_summary = {
            "alignment": ("each Lev aligned at its own peak |h22|; Lev5 linearly "
                          "interpolated (Re/Im) onto Lev6 rel-time grid; mismatch Eq.21 "
                          "with Lev6 as NR, Lev5 as model, over [t0,90] (naive column). "
                          "Plus phase-maximised and global-phase-aligned variants (see below)."),
            "lev6_t_peak_abs": float(tpk6), "lev5_t_peak_abs": float(tpk5),
            "peak_time_diff_lev5_minus_lev6_M": float(tpk5 - tpk6),
            "note_on_peak_shift": ("Lev5 absolute peak time differs from Lev6 by the "
                                   "amount above; absolute-time comparison would be "
                                   "meaningless, hence own-peak (rel) alignment as in the scans."),
            "phase_offset_deg_global_0_60": float(np.degrees(phi_opt)),
            "peak_phases_deg": "Lev6 -25.75, Lev5 -39.69 (probe_resolution.py); difference ~14 deg = phi_opt",
            "best_pure_time_shift_M_over_0_60": float(best_shift),
            "best_pure_time_shift_rms_delta_0_60": float(best_rms),
            "alignment_warning": ("Naive own-peak Delta is dominated by a coherent ~14deg "
                                  "phase offset (rel RMS ~0.245 at ALL times, inspiral "
                                  "included) because |h22| top is flat to ~1e-5 over "
                                  "+-0.3M so argmax shifts ~0.5M between resolutions. "
                                  "Naive 3% mismatch is NOT a noise floor. Use "
                                  "phasemax / phase-aligned columns as the floor."),
            "mismatch_exact_t0": res_exact,
            "mismatch_at_scan_t0_60_naive": float(rows[-1][1]),
            "binned_rms": binned,
        }
        summary["resolution_lev5_vs_lev6"] = res_summary
        # keep for figure
        fig_res = (t6, h6, h5_on6, delta, delta_phase, valid)
    else:
        fig_res = None
        summary["resolution_lev5_vs_lev6"] = {"error": errors.get("sxs_lev6_nomem_lev5", "lev5/lev6 unavailable")}
        # still write an (empty-headed) csv so the failure is visible
        with open(HERE / "resolution_mismatch.csv", "w", newline="") as f:
            w = csv.writer(f); w.writerow(["t0_over_M", "resolution_mismatch_lev6_vs_lev5"])

    # ---------------------------------------------------------- 5. window variants (nomemory)
    win_summary = {}
    grid_win = {}
    if nomem is not None:
        t_nm, h_nm, tpk_nm = datasets["nomemory_v3"]
        variants = [("fixed_end_90", ("fixed_end", 90.0)),
                    ("fixed_duration_30", ("duration", 30.0)),
                    ("fixed_duration_80", ("duration", 80.0))]
        with open(HERE / "window_variants.csv", "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["dataset", "variant", "t0_over_M", "tmax_over_M", "duration_over_M"]
                       + [f"mismatch_N{N}" for N in range(N_MAX + 1)])
            for vname, mode in variants:
                g, tmax_arr = scan_window(t_nm, h_nm, mode)
                grid_win[vname] = g
                for j, t0 in enumerate(T0_SCAN):
                    w.writerow(["nomemory_v3", vname, float(t0), float(tmax_arr[j]),
                                float(tmax_arr[j] - t0)] + list(g[:, j]))
                # exact fits under same rule
                if mode[0] == "fixed_end":
                    fn = lambda t0, mode=mode: 90.0
                else:
                    fn = lambda t0, mode=mode: min(t0 + mode[1], float(t_nm[-1]))
                win_summary[vname] = {"exact": exact_fits(t_nm, h_nm, fn),
                                      "plateau": plateau_metrics(g)}
        summary["window_variants_nomemory_v3"] = win_summary
    else:
        errors["window_variants"] = "nomemory dataset unavailable"
        with open(HERE / "window_variants.csv", "w", newline="") as f:
            csv.writer(f).writerow(["dataset", "variant", "t0_over_M", "tmax_over_M"])

    # ---------------------------------------------------------- plateau verdict (programmatic)
    cand = []
    for name, g in [("raw_v3_fixed90", grid_raw), ("nomemory_v3_fixed90", grid_nomem), ("v2_fixed90", grid_v2)]:
        if g is not None:
            cand.append((f"{name}_N7", plateau_metrics(g)["N7"]["ratio_60_over_min_ge0"]))
    for vname in grid_win:
        cand.append((f"nomemory_v3_{vname}_N7",
                     win_summary[vname]["plateau"]["N7"]["ratio_60_over_min_ge0"]))
    cand_sorted = sorted(cand, key=lambda x: x[1])
    summary["plateau_ranking_ratio60_over_min_t0ge0_N7"] = [
        {"variant": n, "ratio": float(r)} for n, r in cand_sorted]
    summary["best_plateau_variant_by_this_metric"] = cand_sorted[0][0] if cand_sorted else None

    # ---------------------------------------------------------- figures
    plt.rcParams.update({"figure.dpi": 140, "font.size": 10})
    # fig A: overlay raw vs nomem vs v2, N=0 and N=7
    fig, axs = plt.subplots(1, 2, figsize=(10, 4), sharey=False)
    series = [("raw_v3 (stage-1 npz)", grid_raw, "k-", "raw v3"),
              ("nomemory_v3", grid_nomem, "r-", "nomem v3"),
              ("v2", grid_v2, "g--", "v2 file")]
    for ax, N in zip(axs, [0, 7]):
        for _, g, style, lab in series:
            if g is not None:
                ax.plot(T0_SCAN, g[N], style, lw=1.4, label=lab)
        ax.set_yscale("log"); ax.set_xlabel(r"fit start $t_0\ [M]$")
        ax.set_ylabel("mismatch"); ax.set_title(f"N={N}"); ax.grid(True, which="both", alpha=0.25)
        ax.legend(fontsize=8)
    fig.suptitle("BBH:0305 mismatch vs $t_0$: raw v3 vs memory-removed v3 vs v2 file (window [t0,90]M)")
    fig.tight_layout(); fig.savefig(FIGS / "mismatch_overlay_raw_nomem_v2.png"); plt.close(fig)

    # fig B: |h22| and |delta h22| (Lev6-Lev5) vs t, log; naive vs phase-aligned delta
    if fig_res is not None:
        t6, h6, h5_on6, delta, delta_phase, valid = fig_res
        fig, axs = plt.subplots(2, 1, figsize=(8, 6), sharex=True)
        mplot = valid & (t6 >= -25) & (t6 <= 152)
        axs[0].plot(t6[mplot], np.abs(h6[mplot]), "k-", lw=0.9, label=r"$|h_{22}|$ Lev6")
        axs[0].plot(t6[mplot], np.abs(h5_on6[mplot]), "-", color="0.6", lw=0.7, label=r"$|h_{22}|$ Lev5 (interp, own-peak)")
        axs[0].set_yscale("log"); axs[0].set_ylabel(r"$|h_{22}|$")
        axs[0].set_title("Lev6 vs Lev5 h22 (own-peak aligned): signal (top) and resolution difference (bottom)")
        axs[0].axvline(90, color="b", ls="--", lw=0.8, label="window end +90M")
        axs[0].grid(True, which="both", alpha=0.25); axs[0].legend(fontsize=8)
        axs[1].plot(t6[mplot], np.abs(delta[mplot]), "r-", lw=0.5, alpha=0.55, label=r"$|\Delta h_{22}|$ naive own-peak")
        axs[1].plot(t6[mplot], np.abs(delta_phase[mplot]), "g-", lw=0.5, alpha=0.8, label=r"$|\Delta h_{22}|$ phase-aligned (global, [0,60]M)")
        edges = np.arange(-25, 152, 5.0); centres, brms, brmsp = [], [], []
        for lo, hi in zip(edges[:-1], edges[1:]):
            m = valid & (t6 >= lo) & (t6 < hi)
            if m.sum() > 3:
                centres.append(0.5 * (lo + hi))
                brms.append(np.sqrt(np.mean(np.abs(delta[m]) ** 2)))
                brmsp.append(np.sqrt(np.mean(np.abs(delta_phase[m]) ** 2)))
        axs[1].plot(centres, brmsp, "go-", ms=3, lw=1., label=r"RMS $\Delta h_{22}$ phase-aligned (5M bins)")
        axs[1].plot(centres, brms, "ro-", ms=3, lw=1., label=r"RMS $\Delta h_{22}$ naive (5M bins)")
        axs[1].set_yscale("log"); axs[1].set_xlabel(r"$t-t_{\rm peak}\ [M]$"); axs[1].set_ylabel(r"$|\Delta h_{22}|$")
        axs[1].axvline(90, color="b", ls="--", lw=0.8)
        axs[1].grid(True, which="both", alpha=0.25); axs[1].legend(fontsize=8)
        fig.tight_layout(); fig.savefig(FIGS / "h22_and_delta_vs_t_log.png"); plt.close(fig)

    # fig C: window variants (nomemory)
    if grid_win:
        fig, axs = plt.subplots(1, 2, figsize=(10, 4))
        styles = {"fixed_end_90": "k-", "fixed_duration_30": "r-", "fixed_duration_80": "b--"}
        for ax, N in zip(axs, [0, 7]):
            for vname, g in grid_win.items():
                ax.plot(T0_SCAN, g[N], styles.get(vname, "-"), lw=1.4, label=vname)
            ax.set_yscale("log"); ax.set_xlabel(r"fit start $t_0\ [M]$"); ax.set_ylabel("mismatch")
            ax.set_title(f"nomemory v3, N={N}"); ax.grid(True, which="both", alpha=0.25); ax.legend(fontsize=8)
        fig.suptitle("Window variants on memory-removed v3: fixed-end 90M vs fixed-duration 30M/80M")
        fig.tight_layout(); fig.savefig(FIGS / "window_variants_nomemory.png"); plt.close(fig)

    summary["runtime_s"] = float(time.time() - t_start)
    summary["environment"] = {"python": sys.version, "platform": platform.platform(),
                                "numpy": np.__version__}
    (HERE / "investigation_summary.json").write_text(json.dumps(summary, indent=1, default=str))
    print(json.dumps({
        "exact_raw": exact.get("raw_v3"), "exact_nomem": exact.get("nomemory_v3"),
        "exact_v2": exact.get("v2"), "res_exact": res_summary.get("mismatch_exact_t0"),
        "best_plateau": summary.get("best_plateau_variant_by_this_metric"),
        "plateau_ranking": summary.get("plateau_ranking_ratio60_over_min_t0ge0_N7"),
        "late_raw_gt100": late.get("raw_v3", {}).get(">100"),
        "late_nomem_gt100": late.get("nomemory_v3", {}).get(">100"),
        "late_v2_gt100": late.get("v2", {}).get(">100"),
        "errors": errors}, indent=1, default=str))
    print("DONE in %.1fs -> %s" % (time.time() - t_start, HERE), flush=True)


if __name__ == "__main__":
    main()
