#!/usr/bin/env python
"""Generate the website JSON data files in this directory.

Provenance (project root = parents[2] of this file):
  * waveform.json      <- data/sxs/h0305.npz (keys t, h22), SXS:BBH:0305.
                          t_peak is the argmax |h22| sample (t = 3692.6469...).
                          Kept window: relative t in [-400, 200] M. Every
                          point is kept for t in [-50, 150] M (the full
                          +/-0.1 M sampling in the ringdown region of
                          interest); every 3rd point is kept for
                          t in [-400, -50) M, and all points for t > 150 M
                          (the source series ends at t_rel = 151.77 M).
                          Total kept points are < 4000.
  * coeffs.json        <- reproduction/01_thesis_python_mathematica/results/
                          tables/coeffs_0305.csv        (C_n at t0 = 0, 10, 20)
                          reproduction/01_thesis_python_mathematica/results/
                          tables/qnm_omegas_0305.csv    (omega_n, total-mass
                          units, and M_f*omega_n); mf/chi_f from
                          reproduction/.../results/fit_summary.json
                          (M_f = 0.9520329397043087, chi_f = 0.6920851868170296,
                          originally SXS metadata_0305.json remnant values).
  * mismatch.json      <- .../results/tables/mismatch_scan.csv
                          (50-point t0 scan, mismatch_N0..N7).
  * factorization.json <- C_ratio: fit_summary.json "ratios_t0_0_N7"
                          (|C_n|/|C_0| at t0 = 0, stage 1);
                          E_ratio: data/sxs/oshita_qnef_ratios_j06921_l2_m2.csv
                          (|E_22n|/|E_220| at j = 0.6921, Oshita 2021 Table IV,
                          as archived in that CSV);
                          T_ratio: recomputed consistently as C_ratio/E_ratio
                          (T_0 = 1 by construction, so it is already the
                          normalised ratio). NOTE: this differs by a few
                          percent from the T_ratio_t0_0M column of stage-1
                          source_factor_ratios_bbh0305.csv, which was computed
                          with unrounded QNEF E-factors rather than the
                          published (rounded) Table IV values above. The
                          C/E definition used here matches stage 2
                          (source_factor_ratios_python.csv) and Oshita
                          Table IV T ratios to ~2%.
  * qnm_spectrum.json  <- computed FRESH with Leo Stein's `qnm` package
                          (0.4.4) in the WSL venv: s=-2, l=2, m=2, n=0..7,
                          a = 0, 0.025, ..., 0.95 (39 points), M_f*omega
                          (M_f = 1 units). Sanity checks: a=0, n=0 against
                          0.373672-0.088962i and a=0.692085, n=0 (linear
                          interpolation on the grid) against
                          0.529123-0.081087i.

Run:
  Windows (waveform/coeffs/mismatch/factorization only; qnm not needed):
      python website/data/generate_data.py --skip-qnm
  WSL (everything, including a fresh qnm spectrum):
      /home/adi/google-antigravity/bbh-simulation/.venv/bin/python \
          /mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/website/data/generate_data.py
      ... generate_data.py --only-qnm      # only recompute qnm_spectrum.json

By default (no flags) the script also attempts the qnm spectrum; if `qnm`
cannot be imported it warns and leaves any existing qnm_spectrum.json
untouched instead of failing the other four files.
"""
import argparse
import csv
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent          # website/data
ROOT = HERE.parents[1]                          # project root
SXS = ROOT / "data" / "sxs"
TABLES = ROOT / "reproduction" / "01_thesis_python_mathematica" / "results" / "tables"
RESULTS = ROOT / "reproduction" / "01_thesis_python_mathematica" / "results"


def write_json(name, obj, compact=False):
    path = HERE / name
    with open(path, "w", encoding="utf-8") as fh:
        if compact:
            json.dump(obj, fh, separators=(",", ":"), allow_nan=False)
        else:
            json.dump(obj, fh, indent=2, allow_nan=False)
        fh.write("\n")
    print(f"wrote {path}  ({path.stat().st_size} bytes)")


# ---------------------------------------------------------------- waveform
def gen_waveform():
    d = np.load(SXS / "h0305.npz")
    t_abs, h22 = d["t"], d["h22"]
    i_peak = int(np.argmax(np.abs(h22)))
    t_peak = float(t_abs[i_peak])
    t_rel = t_abs - t_peak

    keep = []
    for i, tt in enumerate(t_rel):
        if tt < -400.0 or tt > 200.0:
            continue
        if -50.0 <= tt <= 150.0:
            keep.append(i)                      # full resolution
        elif tt < -50.0:
            if i % 3 == 0:                      # stride-3 inspiral tail
                keep.append(i)
        else:                                   # tt > 150: keep all
            keep.append(i)
    keep = np.array(keep, dtype=int)
    assert i_peak in set(keep.tolist()), "peak sample must be kept"
    assert len(keep) <= 4000, f"too many points: {len(keep)}"
    hh = h22[keep]
    obj = {
        "t_peak_M": t_peak,
        "dt_note": (
            "t is relative to t_peak (argmax |h22|, dt~0.1 M in source, "
            "13746 pts). Kept t in [-400,200] M: every point in [-50,150] M, "
            "every 3rd point in [-400,-50) M, all points above 150 M "
            "(source ends at 151.77 M). h22 values rounded to 8 decimals."
        ),
        "t": [round(float(x), 6) for x in t_rel[keep]],
        "h22_re": [round(float(x), 8) for x in hh.real],
        "h22_im": [round(float(x), 8) for x in hh.imag],
        "h22_abs": [round(float(x), 8) for x in np.abs(hh)],
    }
    print(f"waveform: peak idx {i_peak}, t_peak {t_peak}, kept {len(keep)} "
          f"pts, t range [{obj['t'][0]}, {obj['t'][-1]}]")
    write_json("waveform.json", obj, compact=True)


# ------------------------------------------------------------------- coeffs
def gen_coeffs():
    omegas_total = {}
    with open(TABLES / "qnm_omegas_0305.csv", newline="") as fh:
        for row in csv.DictReader(fh):
            n = int(row["n"])
            omegas_total[str(n)] = [float(row["omega_total_mass_re"]),
                                    float(row["omega_total_mass_im"])]
    coeffs = {}
    with open(TABLES / "coeffs_0305.csv", newline="") as fh:
        for row in csv.DictReader(fh):
            key = str(int(float(row["t0_over_M"])))
            coeffs.setdefault(key, {})[str(int(row["n"]))] = \
                [float(row["C_re"]), float(row["C_im"])]
    fit = json.loads((RESULTS / "fit_summary.json").read_text(encoding="utf-8"))
    obj = {
        "omegas_total": {k: omegas_total[k] for k in sorted(omegas_total, key=int)},
        "coeffs": {k: {kk: coeffs[k][kk] for kk in sorted(coeffs[k], key=int)}
                   for k in sorted(coeffs, key=int)},
        "mf": float(fit["M_f"]),
        "chi_f": float(fit["chi_f"]),
    }
    write_json("coeffs.json", obj)


# ----------------------------------------------------------------- mismatch
def gen_mismatch():
    t0, series = [], {str(n): [] for n in range(8)}
    with open(TABLES / "mismatch_scan.csv", newline="") as fh:
        for row in csv.DictReader(fh):
            t0.append(float(row["t0_over_M"]))
            for n in range(8):
                series[str(n)].append(float(row[f"mismatch_N{n}"]))
    write_json("mismatch.json", {"t0": t0, "series": series})


# ------------------------------------------------------------- factorization
def gen_factorization():
    fit = json.loads((RESULTS / "fit_summary.json").read_text(encoding="utf-8"))
    c_ratio = [float(x) for x in fit["ratios_t0_0_N7"]]
    e_ratio = []
    with open(SXS / "oshita_qnef_ratios_j06921_l2_m2.csv", newline="") as fh:
        for row in csv.DictReader(fh):
            e_ratio.append(float(row["qnef_ratio"]))
    assert len(c_ratio) == len(e_ratio) == 8
    t_ratio = [c / e for c, e in zip(c_ratio, e_ratio)]  # T0 = 1/1 = 1
    obj = {"n": list(range(8)), "C_ratio": c_ratio,
           "E_ratio": e_ratio, "T_ratio": t_ratio}
    write_json("factorization.json", obj)


# -------------------------------------------------------------- qnm spectrum
def _interp_complex(a_grid, vals, a):
    """Linear interpolation of a complex series vals[i] at spin a."""
    if a <= a_grid[0]:
        return complex(vals[0])
    if a >= a_grid[-1]:
        return complex(vals[-1])
    for i in range(len(a_grid) - 1):
        if a_grid[i] <= a <= a_grid[i + 1]:
            f = (a - a_grid[i]) / (a_grid[i + 1] - a_grid[i])
            return complex(vals[i]) * (1 - f) + complex(vals[i + 1]) * f
    raise ValueError(a)


def gen_qnm_spectrum():
    # qnm 0.4.4 + scipy compat shim (see stage-1 fit_bbh0305.py header).
    try:
        import scipy.optimize
        import scipy.optimize.nonlin
        if not hasattr(scipy.optimize.nonlin, "NoConvergence"):
            scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence
    except Exception:
        pass
    import qnm  # noqa: F401  (raises here if unavailable; caller decides)

    a_grid = [round(0.025 * i, 10) for i in range(39)]  # 0 .. 0.95
    omega = {}
    for n in range(8):
        ms = qnm.modes_cache(s=-2, l=2, m=2, n=n)
        vals = []
        for a in a_grid:
            w, _, _ = ms(a=a)          # M_f * omega (M_f = 1 units)
            vals.append([round(float(w.real), 9), round(float(w.imag), 9)])
        omega[str(n)] = vals
        print(f"qnm n={n}: done ({len(vals)} spins)", flush=True)

    obj = {"a": a_grid, "omega": omega}
    write_json("qnm_spectrum.json", obj)

    # Sanity checks (printed; failures are warnings, data still written).
    def om(n, a):
        vals = [complex(re, im) for re, im in omega[str(n)]]
        return _interp_complex(a_grid, vals, a)

    checks = [
        ("a=0, n=0 vs 0.373672-0.088962i", om(0, 0.0),
         0.373672 - 0.088962j, 1e-4),
        ("a=0.692085, n=0 (interp) vs 0.529123-0.081087i", om(0, 0.692085),
         0.529123 - 0.081087j, 5e-3),
    ]
    for label, got, want, tol in checks:
        err = abs(got - want)
        status = "PASS" if err <= tol else "WARN"
        print(f"qnm sanity {status}: {label}: got {got:.6f}, |err|={err:.2e} (tol {tol})")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--skip-qnm", action="store_true",
                    help="only generate waveform/coeffs/mismatch/factorization")
    ap.add_argument("--only-qnm", action="store_true",
                    help="only (re)compute qnm_spectrum.json; qnm required")
    args = ap.parse_args(argv)

    if not args.only_qnm:
        gen_waveform()
        gen_coeffs()
        gen_mismatch()
        gen_factorization()
    if not args.skip_qnm:
        try:
            gen_qnm_spectrum()
        except ImportError as exc:
            if args.only_qnm:
                raise SystemExit(f"qnm unavailable (required for --only-qnm): {exc}")
            print(f"WARNING: qnm unavailable ({exc}); skipping qnm_spectrum.json "
                  f"(existing file, if any, left untouched). Run in WSL venv.",
                  file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
