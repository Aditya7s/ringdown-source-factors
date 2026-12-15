#!/usr/bin/env python
"""Generate the tabbed-site JSON datasets in this directory.

Run (WSL bbh-simulation venv -- has postmerger, qnm, mpmath, scipy):

    wsl bash -lc "/home/adi/google-antigravity/bbh-simulation/.venv/bin/python \
        /mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/website/data/generate_tab_data.py"

    # single dataset, e.g.:
    ... generate_tab_data.py --only fn      # chirp|mixing|surrogate|quadratic|lo|fn

The CSV-only sections (quadratic, lo) and chirp also run under plain
Windows python (numpy/scipy); mixing/surrogate/fn need the WSL venv
(postmerger / qnm+mpmath) and fail with a clear message if absent.

Datasets / schemas (see ../TABS_CONTRACT.md):
  mixing.json           {a, series:{mu_32_from_220, mu_22_from_320,
                         mu_42_from_220: [[re,im],...]}, note}
                        postmerger.spherical_spheroidal_mixing(lm, mode, spin)
                        (BK14 fits, SXS convention, default args).
                        Returns (mu_re, mu_im) floats, NOT a complex number.
  surrogate_pacilio.json {q, A221_rel, A330_rel, A221_rel_t0, chi1z, chi2z, note}
                        postmerger 3dq8_20M predict_amp at chi1z=0.3, chi2z=0.0.
                        IMPORTANT DEFINITION: predict_amp returns the native
                        relative amplitudes Atilde_mode = A_mode/A_220 for every
                        mode except (2,2,0), for which it returns absolute A_220
                        (postmerger example notebook; verified against the
                        stage-3.7 two-mode h22 fit: native 221 at BBH:0305 =
                        0.1252 vs two-mode fit ratio 0.1294). So the *_rel
                        series are the direct predict_amp returns -- do NOT
                        divide by predict_amp(2,2,0) again.
                        A221_rel_t0 uses start_time=0.0 (retrodiction;
                        _shift_amp removes the 220 decay, so the return is
                        the true A221/A220 ratio extrapolated to t=0).
  chirp_track.json      {t, f_inst, h_abs, note}  t rel. peak |h22|, SXS:BBH:0305
                        h22 from data/sxs/h0305.npz. f_inst = -(1/2pi) d(arg h22)/dt:
                        unwrapped phase -> Savitzky-Golay (window 51 native
                        samples ~5.1M, poly 3) -> np.gradient wrt native t ->
                        stride-5 downsample (<=1500 pts) in t_rel [-400,150].
                        |h22| falls below 1e-3 for t_rel >~ +80M; beyond that
                        f_inst is noise-floor dominated (values kept as-is).
  quadratic.json        {t0, linear, quad, two_quad, amp_ratio, note}
                        stage-3.3 quadratic_fit_0305.csv (5 rows).
  lo_comparison.json    {a, n, BTeuk_abs, EZB_abs, BSN_abs, ratio_BTeuk_EZB,
                         ratio (alias), note}  stage-3.1 lo_comparison.csv,
                        a=0.6920851868170296 rows only (n=0..7).
  fn_coeffs.json        {n, abs_f, a, omega:[re,im], nu:[re,im], note}
                        stage-2 MSTRecurrence.fn_coeffs at a=0.692085...,
                        omega_220 (Mf*omega, remnant-mass units) from
                        qnm_omegas_0305.csv, lambda = A - 2amw + (aw)^2 with
                        A from mst_excitation.qnm_omega_A, and the Mathematica
                        nu (excitation_factors_mathematica.csv, n=0). The
                        Python continuation branch (nu+1) is also computed
                        and reported in `note`; its |f_n| profile is
                        recentred (f0=1 normalisation), so the Mathematica
                        branch (peak at n=0) is the one written out.
"""
import argparse
import csv
import json
import sys
import warnings
from pathlib import Path

# Suppress sklearn InconsistentVersionWarning etc. from the pickled GPR fits.
warnings.filterwarnings("ignore")
try:
    from sklearn.exceptions import InconsistentVersionWarning
    warnings.filterwarnings("ignore", category=InconsistentVersionWarning)
except Exception:
    pass

import numpy as np

HERE = Path(__file__).resolve().parent            # website/data
ROOT = HERE.parents[1]                            # project root
SXS = ROOT / "data" / "sxs"
TABLES = ROOT / "reproduction" / "01_thesis_python_mathematica" / "results" / "tables"
MATH_RESULTS = ROOT / "reproduction" / "01_thesis_python_mathematica" / "mathematica" / "results"
LO_CSV = (ROOT / "reproduction" / "03_modern_papers"
          / "01_lo_sabani_cardoso_2504.00084_qnef_tables" / "results" / "lo_comparison.csv")
QUAD_CSV = (ROOT / "reproduction" / "03_modern_papers"
            / "03_cheung_etal_2310.04489_nonlinear_qnms" / "results" / "quadratic_fit_0305.csv")
MST_SRC = ROOT / "reproduction" / "02_thesis_python_only" / "src"
A_REM = 0.6920851868170296                        # SXS:BBH:0305 remnant spin


def write_json(name, obj, compact=False):
    path = HERE / name
    with open(path, "w", encoding="utf-8") as fh:
        if compact:
            json.dump(obj, fh, separators=(",", ":"), allow_nan=False)
        else:
            json.dump(obj, fh, indent=2, allow_nan=False)
        fh.write("\n")
    print(f"wrote {path}  ({path.stat().st_size} bytes)")
    return path


def _clean0(x):
    x = float(x)
    return 0.0 if x == 0.0 else x


# ------------------------------------------------------------------- mixing
def gen_mixing():
    try:
        import postmerger
    except ImportError as exc:
        raise SystemExit(
            f"mixing needs postmerger (WSL bbh-sim venv): {exc}") from exc
    a_grid = [round(0.05 * i, 10) for i in range(20)]          # 0..0.95
    specs = {
        "mu_32_from_220": ((3, 2), (2, 2, 0)),
        "mu_22_from_320": ((2, 2), (3, 2, 0)),
        "mu_42_from_220": ((4, 2), (2, 2, 0)),
    }
    series, failures = {}, []
    for key, (lm, mode) in specs.items():
        vals = []
        try:
            for a in a_grid:
                re_, im_ = postmerger.spherical_spheroidal_mixing(lm, mode, a)
                vals.append([_clean0(re_), _clean0(im_)])
            series[key] = vals
        except Exception as exc:                              # noqa: BLE001
            failures.append(f"{key} (lm={lm}, mode={mode}): {exc!r}")
    if not series:
        raise SystemExit(f"mixing: no series computable: {failures}")
    # sanity: README example spin 0.68 -> 0.06659+0.01105j (positive Im)
    re68, im68 = postmerger.spherical_spheroidal_mixing((3, 2), (2, 2, 0), 0.68)
    re692, im692 = postmerger.spherical_spheroidal_mixing((3, 2), (2, 2, 0), A_REM)
    print(f"mixing sanity: mu_32_from_220 @a=0.68 = {re68:+.5f}{im68:+.5f}j "
          f"(README 0.06659+0.01105j); @a={A_REM:.4f} = {re692:+.5f}{im692:+.5f}j "
          f"failures={failures}")
    note = (
        "postmerger.spherical_spheroidal_mixing(lm, mode, spin), BK14 fits "
        "(default method='BK14', qnm_method='interp', "
        "enforce_sxs_convention=True). mu_{spherical lm <- spheroidal mode} "
        "as [re,im] pairs; mu is the complex conjugate of C in "
        "arXiv:1908.10377. mu_32_from_220 at a=0.68 = "
        f"{re68:.5f}+{im68:.5f}j (postmerger README example "
        "0.06659+0.01105j, Im>0); at a=0.692085 (BBH:0305 remnant) = "
        f"{re692:.5f}+{im692:.5f}j. mu_22_from_320 is the reverse leakage "
        "(spheroidal (3,2,0) into spherical (2,2)). All requested series "
        "were computable on the full grid."
        + (f" FAILED: {failures}" if failures else "")
    )
    return write_json("mixing.json", {"a": a_grid, "series": series, "note": note})


# ---------------------------------------------------------------- surrogate
def gen_surrogate():
    try:
        import postmerger
    except ImportError as exc:
        raise SystemExit(
            f"surrogate needs postmerger (WSL bbh-sim venv): {exc}") from exc
    fit = postmerger.load_fit("3dq8_20M")     # t0 = 20M after (2,2) peak
    q = np.array([round(1.0 + 0.25 * i, 10) for i in range(21)])   # 1..6
    chi1z, chi2z = 0.3, 0.0

    def rel(lm, mode, start_time=None):
        kw = {} if start_time is None else {"start_time": start_time}
        out = fit.predict_amp(q, chi1z, chi2z, lm, mode, **kw)
        return [float(x) for x in np.asarray(out, dtype=float).ravel()]

    a221 = rel((2, 2), (2, 2, 1))                 # native Atilde = A/A220 @20M
    a330 = rel((3, 3), (3, 3, 0))                 # native Atilde @20M
    a221_t0 = rel((2, 2), (2, 2, 1), start_time=0.0)
    # sanity (stage-3.7 BBH:0305): native A221_rel@20M = 0.1252
    chk = float(np.asarray(fit.predict_amp(1.2212024489714988,
                                           0.32997399703936237,
                                           -0.4399431407122121,
                                           (2, 2), (2, 2, 1))).ravel()[0])
    i125 = int(np.argmin(np.abs(q - 1.25)))
    print(f"surrogate sanity: BBH:0305 native A221_rel@20M = {chk:.4f} "
          f"(stage-3.7: 0.1252); grid q=1.25 chi=(0.3,0): "
          f"A221_rel={a221[i125]:.4f} A330_rel={a330[i125]:.4f} "
          f"A221_rel_t0={a221_t0[i125]:.4f} (fit.t0={fit.t0})")
    note = (
        "postmerger 3dq8_20M (Pacilio et al. 2408.05276) predict_amp at fixed "
        "chi1z=0.3, chi2z=0.0, native start time t0=20M after the (2,2) peak "
        "unless stated. predict_amp returns NATIVE RELATIVE amplitudes "
        "Atilde_mode = A_mode/A_220 for all modes except (2,2,0) (absolute "
        "A_220), per the postmerger example notebook -- the *_rel series are "
        "these direct returns (NOT divided by predict_amp(2,2,0) again). "
        "Check: at BBH:0305 progenitors (q=1.2212, chi1z=0.330, chi2z=-0.440) "
        f"the same call gives {chk:.4f}, matching stage 3.7 (0.1252, and the "
        "two-mode h22 fit ratio 0.129). A221_rel_t0 uses start_time=0.0: "
        "postmerger._shift_amp removes the (2,2,0) decay, so the return is "
        "the true A221/A220 ratio retrodicted to t=0 (overtone >> fundamental "
        "there by construction; the fit itself is trained at 20M). "
        "A330_rel exceeds 1 for q>~1.9 in this chi slice -- that is the "
        "surrogate's native output, kept unedited."
    )
    obj = {"q": [float(x) for x in q], "A221_rel": a221, "A330_rel": a330,
           "A221_rel_t0": a221_t0, "chi1z": chi1z, "chi2z": chi2z, "note": note}
    return write_json("surrogate_pacilio.json", obj)


# -------------------------------------------------------------------- chirp
def gen_chirp():
    from scipy.signal import savgol_filter
    d = np.load(SXS / "h0305.npz")
    t_abs, h22 = np.asarray(d["t"], dtype=float), np.asarray(d["h22"])
    i_peak = int(np.argmax(np.abs(h22)))
    t_rel_all = t_abs - float(t_abs[i_peak])
    sel = (t_rel_all >= -400.0) & (t_rel_all <= 150.0)
    t_rel, hh = t_rel_all[sel], h22[sel]
    phase_sm = savgol_filter(np.unwrap(np.angle(hh)), 51, 3, mode="interp")
    f_inst = -np.gradient(phase_sm, t_rel) / (2.0 * np.pi)
    h_abs = np.abs(hh)
    stride = 5
    idx = np.arange(0, len(t_rel), stride)
    if idx[-1] != len(t_rel) - 1:
        idx = np.append(idx, len(t_rel) - 1)
    # noise-floor crossing for the note (first t>0 with |h22| < 1e-3)
    below = np.where((t_rel > 0) & (h_abs < 1e-3))[0]
    t_below = float(t_rel[below[0]]) if len(below) else float("nan")
    def med(lo, hi):
        m = (t_rel >= lo) & (t_rel < hi)
        return float(np.median(f_inst[m]))
    print(f"chirp: peak idx {i_peak} t_peak={t_abs[i_peak]:.4f}, native window "
          f"pts {len(t_rel)}, kept {len(idx)}, |h|<1e-3 first at t_rel={t_below:.1f}; "
          f"f_inst medians [-400,-300)={med(-400,-300):.4f} "
          f"[-10,0)={med(-10,0):.4f} [0,50)={med(0,50):.4f} [50,150)={med(50,150):.4f} "
          f"(ringdown asymptote Re(w220)/2pi = 0.0885, total-mass units)")
    note = (
        "SXS:BBH:0305 h22 (data/sxs/h0305.npz), t relative to argmax|h22| "
        f"(t_peak={float(t_abs[i_peak]):.4f}M, total-mass units). "
        "f_inst = -(1/2pi) d(arg h22)/dt: unwrapped phase Savitzky-Golay "
        "smoothed (window 51 native samples ~5.1M at dt~0.1M, polyorder 3, "
        "mode='interp'), differentiated with np.gradient on the native "
        "(near-uniform dt~0.1M) grid, then stride-5 downsampled. "
        f"|h22| first drops below 1e-3 at t_rel~{t_below:.0f}M; for larger "
        "t_rel f_inst is noise-floor dominated (still shown, unsanitised "
        "beyond the smoothing). Late ringdown should tend to "
        "Re(omega_220)/2pi = 0.0885 /Mtot."
    )
    obj = {"t": [round(float(x), 4) for x in t_rel[idx]],
           "f_inst": [round(float(x), 6) for x in f_inst[idx]],
           "h_abs": [round(float(x), 8) for x in h_abs[idx]],
           "note": note}
    return write_json("chirp_track.json", obj, compact=True)


# ---------------------------------------------------------------- quadratic
def gen_quadratic():
    cols = {"t0": "t0_over_M", "linear": "mismatch_linear_N7",
            "quad": "mismatch_plus_quad220x220",
            "two_quad": "mismatch_plus_two_quadratics",
            "amp_ratio": "abs_A_quad_ratio_to_C0"}
    obj = {k: [] for k in cols}
    with open(QUAD_CSV, newline="") as fh:
        for row in csv.DictReader(fh):
            for k, c in cols.items():
                obj[k].append(float(row[c]))
    print(f"quadratic: {len(obj['t0'])} rows t0={obj['t0']}")
    obj["note"] = ("stage-3.3 quadratic_fit_0305.csv: linear="
                   "mismatch_linear_N7, quad=mismatch_plus_quad220x220, "
                   "two_quad=mismatch_plus_two_quadratics, "
                   "amp_ratio=abs_A_quad_ratio_to_C0 (only 5 t0 rows in source).")
    return write_json("quadratic.json", obj)


# ----------------------------------------------------------------------- lo
def gen_lo():
    rows = []
    with open(LO_CSV, newline="") as fh:
        for row in csv.DictReader(fh):
            if abs(float(row["a"]) - A_REM) < 1e-12:
                rows.append(row)
    rows.sort(key=lambda r: int(float(r["n"])))
    if not rows:
        raise SystemExit(f"lo: no rows at a={A_REM} in {LO_CSV}")
    def col(c):
        return [float(r[c]) for r in rows]
    bteuk, ezb, bsn, ratio = (col("abs_BTeuk"), col("abs_EZB_ours"),
                              col("abs_BSN"), col("abs_ratio_BTeuk_EZB"))
    recomputed = [b / e for b, e in zip(bteuk, ezb)]
    maxdiff = max(abs(x - y) for x, y in zip(ratio, recomputed))
    print(f"lo: a={A_REM} n={[int(float(r['n'])) for r in rows]}, "
          f"ratio vs |BTeuk|/|EZB| maxdiff={maxdiff:.2e}")
    note = ("stage-3.1 lo_comparison.csv filtered to a=0.6920851868170296 "
            "(BBH:0305 remnant; a=0.7/0.8 rows exist in source but are not "
            "included). BTeuk_abs=abs_BTeuk, EZB_abs=abs_EZB_ours (stage-2 "
            "MST, ZB normalisation), BSN_abs=abs_BSN, "
            "ratio_BTeuk_EZB=abs_ratio_BTeuk_EZB (alias key 'ratio' = same "
            "series, per TABS_CONTRACT wording).")
    obj = {"a": A_REM, "n": [int(float(r["n"])) for r in rows],
           "BTeuk_abs": bteuk, "EZB_abs": ezb, "BSN_abs": bsn,
           "ratio_BTeuk_EZB": ratio, "ratio": ratio, "note": note}
    return write_json("lo_comparison.json", obj)


# ----------------------------------------------------------------------- fn
def gen_fn():
    sys.path.insert(0, str(MST_SRC))
    try:
        import mst_excitation as mst
    except ImportError as exc:
        raise SystemExit(
            f"fn needs mpmath+qnm (WSL bbh-sim venv): {exc}") from exc
    a = A_REM
    # omega_220 in remnant-mass units (Mf*omega col, stage-1 qnm_omegas_0305.csv)
    omega_csv = None
    with open(TABLES / "qnm_omegas_0305.csv", newline="") as fh:
        for row in csv.DictReader(fh):
            if int(row["n"]) == 0:
                omega_csv = complex(float(row["Mf_omega_re"]),
                                    float(row["Mf_omega_im"]))
    # Mathematica nu (n=0, a=remnant) from excitation_factors_mathematica.csv
    nu_math = None
    with open(MATH_RESULTS / "excitation_factors_mathematica.csv", newline="") as fh:
        for row in csv.DictReader(fh):
            if abs(float(row["a"]) - a) < 1e-12 and int(float(row["n"])) == 0:
                nu_math = complex(float(row["nu_re"]), float(row["nu_im"]))
    if omega_csv is None or nu_math is None:
        raise SystemExit("fn: omega_220 / nu_math not found in source CSVs")
    om_qnm, A_qnm = mst.qnm_omega_A(a, 0)          # qnm package, M=1 units
    lam = A_qnm - 2 * a * 2 * omega_csv + (a * omega_csv) ** 2
    rec = mst.MSTRecurrence(a, omega_csv, lam)
    resid_math = float(abs(rec.cf_equation(nu_math)))
    ftab = rec.fn_coeffs(nu_math, nf=15)
    ns = list(range(-15, 16))
    abs_f = [float(abs(ftab[n])) for n in ns]      # f0 = 1 by construction
    # Python continuation branch (expected: nu_math + 1) -- computed for the
    # note only; the Mathematica branch above is written out.
    nu_py, diag = mst.find_nu_continuation(a, omega_csv, n_steps=100)
    ftab_py = rec.fn_coeffs(nu_py, nf=15)
    abs_py = [float(abs(ftab_py[n])) for n in ns]
    print(f"fn: omega_csv={omega_csv} om_qnm diff={abs(om_qnm - omega_csv):.2e} "
          f"A_qnm={A_qnm:.6f} lambda={lam:.6f} resid(nu_math)={resid_math:.2e}")
    print(f"fn: nu_math={nu_math} |f-15|={abs_f[0]:.3e} |f0|={abs_f[15]:.3f} "
          f"|f+15|={abs_f[-1]:.3e} max|f+-15|={max(abs_f[0], abs_f[-1]):.3e}")
    print(f"fn: nu_py={complex(nu_py)} (nu_py-nu_math={complex(nu_py) - nu_math:.3e}) "
          f"|f-15|={abs_py[0]:.3e} |f+15|={abs_py[-1]:.3e} "
          f"max={max(abs_py):.3f} at n={ns[int(max(range(31), key=lambda i: abs_py[i]))]}")
    note = (
        "Stage-2 MSTRecurrence.fn_coeffs (reproduction/02_thesis_python_only/"
        "src/mst_excitation.py) at a=0.6920851868170296, omega_220 = "
        f"{omega_csv.real:.10f}{omega_csv.imag:+.10f}j (Mf*omega from "
        "qnm_omegas_0305.csv; qnm.qnm_omega_A agrees to "
        f"{abs(om_qnm - omega_csv):.1e}), A=qnm_omega_A = "
        f"{A_qnm.real:.8f}{A_qnm.imag:+.8f}j, lambda=A-2amw+(aw)^2 = "
        f"{complex(lam).real:.8f}{complex(lam).imag:+.8f}j. "
        f"nu = Mathematica branch {nu_math.real:.6f}{nu_math.imag:+.6f}j "
        "(excitation_factors_mathematica.csv n=0; CF residual "
        f"{resid_math:.1e}); f0=1 by construction. Profile: |f_-15|="
        f"{abs_f[0]:.2e}, |f_+15|={abs_f[-1]:.2e} (max|f_pm15|="
        f"{max(abs_f[0], abs_f[-1]):.2e} vs |f0|=1 -- the thesis Fig.8 "
        "'drops to ~1e-15 by n=15' is order-of-magnitude only on the +n side). "
        f"Python continuation branch nu_py={complex(nu_py):.6f} "
        "(= nu_math + 1, the known integer shift) gives a recentred profile "
        f"(max |f|={max(abs_py):.3f} off n=0, |f_-15|={abs_py[0]:.2e}, "
        f"|f_+15|={abs_py[-1]:.2e}): |f_n| is branch-dependent under the "
        "f0=1 normalisation, so the Mathematica branch (peak at n=0) is used."
    )
    obj = {"n": ns, "abs_f": abs_f, "a": a,
           "omega": [omega_csv.real, omega_csv.imag],
           "nu": [nu_math.real, nu_math.imag], "note": note}
    return write_json("fn_coeffs.json", obj)


# ------------------------------------------------------------------- verify
def verify(paths):
    print("\n--- verify ---")
    for p in paths:
        obj = json.loads(Path(p).read_text(encoding="utf-8"))
        size = Path(p).stat().st_size
        lens = {k: len(v) for k, v in obj.items()
                if isinstance(v, list)}
        print(f"{Path(p).name}: parse OK, {size} bytes, list lens={lens}")
        assert size < 300_000, f"{p} >= 300KB"
    mix = json.loads((HERE / "mixing.json").read_text())
    assert len(mix["a"]) == 20 and all(len(v) == 20 for v in mix["series"].values())
    sur = json.loads((HERE / "surrogate_pacilio.json").read_text())
    assert len(sur["q"]) == 21 and len(sur["A221_rel"]) == 21
    chi = json.loads((HERE / "chirp_track.json").read_text())
    assert len(chi["t"]) <= 1500 and len(chi["t"]) == len(chi["f_inst"]) == len(chi["h_abs"])
    assert all(x < y for x, y in zip(chi["t"], chi["t"][1:]))
    fn = json.loads((HERE / "fn_coeffs.json").read_text())
    assert fn["n"] == list(range(-15, 16)) and abs(fn["abs_f"][15] - 1.0) < 1e-12
    assert max(abs(fn["abs_f"][0]), abs(fn["abs_f"][-1])) < 1e-9
    lo = json.loads((HERE / "lo_comparison.json").read_text())
    assert lo["n"] == list(range(8))
    print("all structural checks PASS")


GENS = {"mixing": gen_mixing, "surrogate": gen_surrogate, "chirp": gen_chirp,
        "quadratic": gen_quadratic, "lo": gen_lo, "fn": gen_fn}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--only", choices=[*GENS, "all"], default="all")
    args = ap.parse_args(argv)
    names = list(GENS) if args.only == "all" else [args.only]
    paths = [GENS[n]() for n in names]
    if args.only == "all":
        verify(paths)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
