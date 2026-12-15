#!/usr/bin/env python
"""
P1 -- Quadratic (second-order) QNM in the (4,4) harmonic of SXS:BBH:0305.

Papers:
  * Mitman et al., "Nonlinearities in Black Hole Ringdowns",
    arXiv:2208.07380, PRL 130, 081402 (2023).
  * Bucciotti, Juliano, Kuntz & Trincherini, "Quadratic Quasi-Normal
    Modes of a Schwarzschild Black Hole", arXiv:2405.06012,
    PRD 110, 104048 (2024); companion arXiv:2406.14611,
    JHEP 09 (2024) 119.

Task models (primary), fit to h44 over t_rel in [t0, t0+80] M
(t=0 at peak |h22|, as in stage 1), frequencies fixed, complex
linear least squares:
  (a) linear (4,4,0) only
  (b) linear (4,4,0) + (4,4,1)
  (c) (4,4,0) + quadratic (2,2,0)x(2,2,0) at omega_quad = 2*omega_220

Supplementary Mitman-like models (clearly labelled "supp_" in outputs,
for an apples-to-apples comparison with Mitman et al. Eqs. (4)-(5)):
  (dQ) (4,4,0)+(4,4,1)+quadratic      [Mitman Eq. (5)]
  (dL) (4,4,0)+(4,4,1)+(4,4,2)        [Mitman Eq. (4) with N=2]
Mitman et al. compare dQ vs dL (same number of free parameters);
the task models (a)-(c) each have fewer terms. Both comparisons are
reported so they are not conflated.

Coupling diagnostic: R = A_quad / (A_220^2), with A_220 refit on h22
over the SAME window [t0, t0+80] under three definitions:
  single : (2,2,0) only
  N1     : (2,2,0)+(2,2,1)   [Mitman et al.'s (2,2) model, N=1]
  N7     : (2,2,0..7)        [stage-1 style joint fit; cf. stage-1
                              coeffs_0305.csv C_220 at t0=0,10,20]
A_quad is taken from task model (c) and, separately, from supp. (dQ).

Frequencies: omega_220..omega_227 (total-mass units) are read from the
stage-1 table qnm_omegas_0305.csv. omega_44n are EMBEDDED constants
(below, with provenance) -- this script does NOT require the `qnm`
package at runtime. Units: qnm returns Mf*omega (remnant-mass units);
total-mass omega = (Mf*omega)/Mf with Mf = 0.9520329397043087.

Runs on Windows Python with numpy/scipy only for the computation;
matplotlib is used for figures only if importable (figures are then
skipped with a warning, CSVs/JSON are always written).

Data: data/sxs/h0305.npz (h22, h44, ...), SXS:BBH:0305 Lev6,
q = 1.2212, Mf = 0.95203 M, chi_f = 0.692085.
"""
import csv
import json
from pathlib import Path

import numpy as np
from scipy.linalg import lstsq

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
DATA = ROOT / "data" / "sxs" / "h0305.npz"
OMEGA22_CSV = (ROOT / "reproduction" / "01_thesis_python_mathematica"
               / "results" / "tables" / "qnm_omegas_0305.csv")
COEFF22_CSV = (ROOT / "reproduction" / "01_thesis_python_mathematica"
               / "results" / "tables" / "coeffs_0305.csv")
OUT = HERE / "results"
FIGS = OUT / "figures"
OUT.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)

MF = 0.9520329397043087          # remnant mass (total ADM mass = 1)
CHI_F = 0.6920851868170296       # remnant dimensionless spin
Q_MASS_RATIO = 1.2212121220112677

# ---------------------------------------------------------------------------
# Embedded omega_44n (remnant-mass units) -- provenance:
#   Computed 2026-12-15 in WSL with the bbh-simulation venv
#   (/home/adi/google-antigravity/bbh-simulation/.venv/bin/python,
#   qnm 0.4.4, scipy 1.17.0), following stage-2
#   src/mst_excitation.py:qnm_omega_A -- i.e. with the monkeypatch
#   scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence
#   applied before calling qnm -- at a = CHI_F, s = -2:
#     qnm.modes_cache(s=-2, l=4, m=4, n=0)(a) -> Mf*omega shown below
#   Cross-check in the same run: (2,2,0) gives
#     Mf*omega = 0.5291226866089597-0.0810868787371024j, identical to the
#     stage-1 qnm_omegas_0305.csv row n=0 to all printed digits after
#     division by MF, which validates the Mf conversion convention.
# Total-mass omega = (Mf*omega)/MF.
# ---------------------------------------------------------------------------
OMEGA44_MF = {
    0: 1.1357204251159034 - 0.08459811994958695j,   # (4,4,0)
    1: 1.131110498590462 - 0.2543237152950394j,     # (4,4,1)
    2: 1.1222075342142337 - 0.42558424589248756j,   # (4,4,2)
}
OMEGA44 = {n: w / MF for n, w in OMEGA44_MF.items()}  # total-mass units

# Fallback (2,2,n) total-mass omegas from stage-1 table, used only if the
# CSV cannot be read; the CSV is the primary source when present.
OMEGA22_FALLBACK = [
    0.5557819110474262 - 0.08517234578279005j,
    0.5435163893520376 - 0.25752438420640533j,
    0.5207951103789151 - 0.4348189509220246j,
    0.4904585927264002 - 0.616486168151215j,
    0.45795516611239634 - 0.7958302435290849j,
    0.4399113942407281 - 0.9701981115354754j,
    0.43963542456474514 - 1.158095364329708j,
    0.441047570736349 - 1.3606789958639876j,
]

try:
    om22 = []
    with open(OMEGA22_CSV, newline="") as f:
        for row in csv.DictReader(f):
            om22.append(complex(float(row["omega_total_mass_re"]),
                                float(row["omega_total_mass_im"])))
    om22 = np.array(om22, dtype=complex)
    omega22_source = str(OMEGA22_CSV)
except Exception:
    om22 = np.array(OMEGA22_FALLBACK, dtype=complex)
    omega22_source = "embedded fallback constants (stage-1 table values)"

OMEGA_220 = complex(om22[0])
OMEGA_221 = complex(om22[1])
OMEGA_QUAD = 2.0 * OMEGA_220                     # (220)x(220) in (4,4)

_trapz = getattr(np, "trapezoid", None) or np.trapz

# ---------------------------------------------------------------- data ----
_d = np.load(DATA)
_t_abs = np.asarray(_d["t"], dtype=float)
_h22_all = np.asarray(_d["h22"])
_h44_all = np.asarray(_d["h44"])
T_PEAK = float(_t_abs[int(np.argmax(np.abs(_h22_all)))])
T_REL = _t_abs - T_PEAK

T0_SCAN = [-10.0, -5.0, 0.0, 5.0, 10.0, 20.0]
WIDTH = 80.0

MODELS = {
    "a_440": [OMEGA44[0]],
    "b_440_441": [OMEGA44[0], OMEGA44[1]],
    "c_440_quad": [OMEGA44[0], OMEGA_QUAD],
    "supp_dQ_440_441_quad": [OMEGA44[0], OMEGA44[1], OMEGA_QUAD],
    "supp_dL_440_441_442": [OMEGA44[0], OMEGA44[1], OMEGA44[2]],
}
MODEL_COMPONENTS = {
    "a_440": ["440"],
    "b_440_441": ["440", "441"],
    "c_440_quad": ["440", "quad220x220"],
    "supp_dQ_440_441_quad": ["440", "441", "quad220x220"],
    "supp_dL_440_441_442": ["440", "441", "442"],
}
A220_VARIANTS = {
    "single_220": [OMEGA_220],
    "N1_220_221": [OMEGA_220, OMEGA_221],
    "N7_stage1style": list(om22[:8]),
}


def mismatch(h_nr, h_mod, t_seg):
    """Thesis Eq.21 / Mitman Eq.(8): 1 - Re<NR,mod>/(||NR|| ||mod||)."""
    num = _trapz(h_nr * np.conj(h_mod), x=t_seg)
    n1 = np.sqrt(np.real(_trapz(h_nr * np.conj(h_nr), x=t_seg)))
    n2 = np.sqrt(np.real(_trapz(h_mod * np.conj(h_mod), x=t_seg)))
    return 1.0 - float(np.real(num) / (n1 * n2))


def window(t0):
    m = (T_REL >= t0) & (T_REL <= t0 + WIDTH)
    return T_REL[m], _h22_all[m], _h44_all[m]


def fit(t_seg_abs, h_seg, t0, omegas):
    """Fit sum_k C_k exp(-i omega_k (t-t0)); return (C, mismatch, model)."""
    A = np.exp(-1j * np.outer(t_seg_abs - t0, np.asarray(omegas, dtype=complex)))
    C, *_ = lstsq(A, h_seg)
    model = A @ C
    return C, mismatch(h_seg, model, t_seg_abs), model


def cplx(z):
    return {"re": float(np.real(z)), "im": float(np.imag(z)),
            "abs": float(abs(z)), "phase_rad": float(np.angle(z))}


def peakref_amp(C_t0, omega, t0):
    """Amplitude referenced to t=0 (peak), Mitman et al. convention.

    Fitted term is C_t0 * exp(-i*omega*(t-t0)) = C_pk * exp(-i*omega*t)
    with C_pk = C_t0 * exp(+i*omega*t0).  |A_quad/A_440| at a common
    reference time depends on that reference (different decay rates);
    Mitman et al. quote peak amplitudes (their Eq.(4) exponent is
    (u-u_peak)), so peak-referenced ratios are reported alongside the
    t0-referenced ones.  R = A_quad/A_220^2 is invariant under this
    common shift because omega_quad = 2*omega_220."""
    return C_t0 * np.exp(1j * omega * t0)


# ----------------------------------------------------------------- fits ----
mismatch_rows = []
amplitude_rows = []
coupling_rows = []
fits_at_t0 = {}   # for figures / sanity

for t0 in T0_SCAN:
    t_seg, h22_seg, h44_seg = window(t0)
    res = {}
    for name, oms in MODELS.items():
        C, M, model = fit(t_seg, h44_seg, t0, oms)
        res[name] = (C, M, model)
        for comp, om, ck in zip(MODEL_COMPONENTS[name], oms, C):
            amplitude_rows.append({
                "t0_over_M": t0, "window": f"[{t0:g},{t0 + WIDTH:g}]",
                "model": name, "component": comp,
                "omega_total_re": float(np.real(om)),
                "omega_total_im": float(np.imag(om)),
                "omega_Mf_re": float(np.real(om * MF)),
                "omega_Mf_im": float(np.imag(om * MF)),
                "amp_re": float(np.real(ck)), "amp_im": float(np.imag(ck)),
                "amp_abs": float(abs(ck)),
                "amp_phase_rad": float(np.angle(ck)),
            })
    fits_at_t0[t0] = (t_seg, h44_seg, res)

    # A_220 variants on h22, same window
    a220 = {}
    for vname, oms in A220_VARIANTS.items():
        C, _M, _mod = fit(t_seg, h22_seg, t0, oms)
        a220[vname] = complex(C[0])

    def add_coupling(source, aquad):
        for vname, a22 in a220.items():
            R = aquad / (a22 ** 2)
            coupling_rows.append({
                "t0_over_M": t0, "window": f"[{t0:g},{t0 + WIDTH:g}]",
                "aquad_source_model": source,
                "Aquad_re": float(np.real(aquad)), "Aquad_im": float(np.imag(aquad)),
                "Aquad_abs": float(abs(aquad)),
                "A220_variant": vname,
                "A220_re": float(np.real(a22)), "A220_im": float(np.imag(a22)),
                "A220_abs": float(abs(a22)),
                "A220_phase_rad": float(np.angle(a22)),
                "R_re": float(np.real(R)), "R_im": float(np.imag(R)),
                "R_abs": float(abs(R)), "R_phase_rad": float(np.angle(R)),
            })

    aquad_c = complex(res["c_440_quad"][0][1])
    aquad_d = complex(res["supp_dQ_440_441_quad"][0][2])
    add_coupling("c_440_quad", aquad_c)
    add_coupling("supp_dQ_440_441_quad", aquad_d)

    Ma = res["a_440"][1]; Mb = res["b_440_441"][1]; Mc = res["c_440_quad"][1]
    MdQ = res["supp_dQ_440_441_quad"][1]; MdL = res["supp_dL_440_441_442"][1]
    row = {
        "t0_over_M": t0, "window_end_over_M": t0 + WIDTH,
        "mismatch_a_440": Ma,
        "mismatch_b_440_441": Mb,
        "mismatch_c_440_quad": Mc,
        "mismatch_supp_dQ_440_441_quad": MdQ,
        "mismatch_supp_dL_440_441_442": MdL,
        "factor_a_over_b": Ma / Mb if Mb > 0 else float("inf"),
        "factor_b_over_c": Mb / Mc if Mc > 0 else float("inf"),
        "factor_a_over_c": Ma / Mc if Mc > 0 else float("inf"),
        "factor_suppDL_over_suppDQ": MdL / MdQ if MdQ > 0 else float("inf"),
        "factor_b_over_suppDQ": Mb / MdQ if MdQ > 0 else float("inf"),
        "abs_A440_model_a": float(abs(res["a_440"][0][0])),
        "abs_A440_model_b": float(abs(res["b_440_441"][0][0])),
        "abs_A440_model_c": float(abs(res["c_440_quad"][0][0])),
        "abs_A441_model_b": float(abs(res["b_440_441"][0][1])),
        "abs_Aquad_model_c": float(abs(aquad_c)),
        "abs_Aquad_suppDQ": float(abs(aquad_d)),
        "abs_A440_suppDQ": float(abs(res["supp_dQ_440_441_quad"][0][0])),
        "abs_A441_suppDQ": float(abs(res["supp_dQ_440_441_quad"][0][1])),
        "ratio_Aquad_over_A440_model_c": float(abs(aquad_c) / abs(res["c_440_quad"][0][0])),
        "ratio_Aquad_over_A440_suppDQ": float(abs(aquad_d) / abs(res["supp_dQ_440_441_quad"][0][0])),
        "peakref_abs_A440_model_c": float(abs(peakref_amp(res["c_440_quad"][0][0], OMEGA44[0], t0))),
        "peakref_abs_Aquad_model_c": float(abs(peakref_amp(aquad_c, OMEGA_QUAD, t0))),
        "peakref_ratio_Aquad_over_A440_model_c": float(
            abs(peakref_amp(aquad_c, OMEGA_QUAD, t0))
            / abs(peakref_amp(res["c_440_quad"][0][0], OMEGA44[0], t0))),
        "peakref_abs_A440_suppDQ": float(abs(peakref_amp(res["supp_dQ_440_441_quad"][0][0], OMEGA44[0], t0))),
        "peakref_abs_A441_suppDQ": float(abs(peakref_amp(res["supp_dQ_440_441_quad"][0][1], OMEGA44[1], t0))),
        "peakref_abs_Aquad_suppDQ": float(abs(peakref_amp(aquad_d, OMEGA_QUAD, t0))),
        "peakref_ratio_Aquad_over_A440_suppDQ": float(
            abs(peakref_amp(aquad_d, OMEGA_QUAD, t0))
            / abs(peakref_amp(res["supp_dQ_440_441_quad"][0][0], OMEGA44[0], t0))),
        "peakref_abs_A220_N1": float(abs(peakref_amp(a220["N1_220_221"], OMEGA_220, t0))),
        "A220_single_abs": float(abs(a220["single_220"])),
        "A220_N1_abs": float(abs(a220["N1_220_221"])),
        "A220_N7_abs": float(abs(a220["N7_stage1style"])),
    }
    # headline couplings at this t0 (model c and supp dQ, N1 A220)
    for src, aq in (("c", aquad_c), ("suppDQ", aquad_d)):
        R = aq / (a220["N1_220_221"] ** 2)
        row[f"R_{src}_over_N1_abs"] = float(abs(R))
        row[f"R_{src}_over_N1_phase_rad"] = float(np.angle(R))
        row[f"R_{src}_over_N1_re"] = float(np.real(R))
        row[f"R_{src}_over_N1_im"] = float(np.imag(R))
    mismatch_rows.append(row)
    print(f"t0={t0:+.0f}M  a={Ma:.3e}  b={Mb:.3e}  c={Mc:.3e}  "
          f"suppDQ={MdQ:.3e}  suppDL={MdL:.3e}  b/c={Mb/Mc:.2f}  "
          f"DL/DQ={MdL/MdQ:.1f}  |Aquad_c|={abs(aquad_c):.4f}  "
          f"R_c/N1={abs(aquad_c/a220['N1_220_221']**2):.3f}"
          f"@{np.angle(aquad_c/a220['N1_220_221']**2):+.2f}rad  "
          f"R_DQ/N1={abs(aquad_d/a220['N1_220_221']**2):.3f}"
          f"@{np.angle(aquad_d/a220['N1_220_221']**2):+.2f}rad")

# ------------------------------------------------------------- sanity ----
def peak_info(h):
    i = int(np.argmax(np.abs(h)))
    return {"peak_abs": float(abs(h[i])), "t_rel_of_peak": float(T_REL[i])}

h44_peak = peak_info(_h44_all)
h22_peak = peak_info(_h22_all)

def first_crossing_below(h, t_after, frac):
    pk = np.max(np.abs(h))
    idx = np.where((T_REL > t_after) & (np.abs(h) < frac * pk))[0]
    return float(T_REL[idx[0]]) if len(idx) else None

sanity = {
    "t_peak_abs_h22_argmax": T_PEAK,
    "h22_peak": h22_peak,
    "h44_peak": h44_peak,
    "h44_peak_over_h22_peak": h44_peak["peak_abs"] / h22_peak["peak_abs"],
    "h44_abs_at_t0": float(abs(_h44_all[int(np.argmin(np.abs(T_REL)))])),
    "h44_first_below_50pct_of_peak_t": first_crossing_below(_h44_all, h44_peak["t_rel_of_peak"], 0.5),
    "h44_first_below_10pct_of_peak_t": first_crossing_below(_h44_all, h44_peak["t_rel_of_peak"], 0.1),
    "h44_first_below_1pct_of_peak_t": first_crossing_below(_h44_all, h44_peak["t_rel_of_peak"], 0.01),
    "tau_440_total_M": float(-1.0 / OMEGA44[0].imag),
    "tau_quad_total_M": float(-1.0 / OMEGA_QUAD.imag),
    "tau_441_total_M": float(-1.0 / OMEGA44[1].imag),
    "tau_442_total_M": float(-1.0 / OMEGA44[2].imag),
    "dt_median_near_peak_M": float(np.median(np.diff(T_REL[(T_REL > -10) & (T_REL < 10)]))),
}

# Cross-check N7 A220 against stage-1 coeffs_0305.csv (t0 = 0, 10, 20)
stage1_check = {}
try:
    with open(COEFF22_CSV, newline="") as f:
        for r in csv.DictReader(f):
            if int(r["n"]) == 0 and float(r["t0_over_M"]) in (0.0, 10.0, 20.0):
                stage1_check[str(float(r["t0_over_M"]))] = {
                    "stage1_C220": cplx(complex(float(r["C_re"]), float(r["C_im"]))),
                }
    for t0 in (0.0, 10.0, 20.0):
        t_seg, h22_seg, _ = window(t0)
        C, _M, _mod = fit(t_seg, h22_seg, t0, list(om22[:8]))
        key = str(t0)
        if key in stage1_check:
            stage1_check[key]["our_N7_refit_window_t0_plus_80"] = cplx(C[0])
            stage1_check[key]["abs_diff_vs_stage1"] = float(
                abs(C[0] - complex(stage1_check[key]["stage1_C220"]["re"],
                                   stage1_check[key]["stage1_C220"]["im"])))
except Exception as exc:  # pragma: no cover
    stage1_check = {"error": str(exc)}

# --------------------------------------------------------------- output ----
def write_csv(path, rows):
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

write_csv(OUT / "h44_mismatch_by_t0.csv", mismatch_rows)
write_csv(OUT / "h44_amplitudes.csv", amplitude_rows)
write_csv(OUT / "coupling_ratio.csv", coupling_rows)

row20 = [r for r in mismatch_rows if r["t0_over_M"] == 20.0][0]
summary = {
    "sim": "SXS:BBH:0305",
    "mass_ratio_q": Q_MASS_RATIO,
    "Mf": MF, "chi_f": CHI_F,
    "t_peak_argmax_abs_h22": T_PEAK,
    "window_rule": "[t0, t0+80] M, t_rel = t - t_peak(|h22|)",
    "mismatch_definition": "1 - Re<NR,model>/(||NR|| ||model||) over fit window (thesis Eq.21; Mitman Eq.8)",
    "omega_220_total_mass": cplx(OMEGA_220),
    "omega_221_total_mass": cplx(OMEGA_221),
    "omega_quad_220x220_total_mass": cplx(OMEGA_QUAD),
    "omega_quad_Mf": cplx(OMEGA_QUAD * MF),
    "omega_44n_total_mass": {str(n): cplx(w) for n, w in OMEGA44.items()},
    "omega_44n_Mf_embedded_qnm": {str(n): cplx(w) for n, w in OMEGA44_MF.items()},
    "omega_44n_provenance": (
        "qnm 0.4.4 modes_cache(s=-2,l=4,m=4,n) at a=0.6920851868170296, "
        "WSL bbh-simulation venv, scipy NoConvergence monkeypatch per "
        "stage-2 mst_excitation.qnm_omega_A; computed 2026-12-15; "
        "total-mass = (Mf units)/0.9520329397043087"),
    "omega_22_source": omega22_source,
    "sanity": sanity,
    "stage1_N7_C220_check": stage1_check,
    "headline_t0_20": {
        "mismatch_a_440": row20["mismatch_a_440"],
        "mismatch_b_440_441": row20["mismatch_b_440_441"],
        "mismatch_c_440_quad": row20["mismatch_c_440_quad"],
        "mismatch_supp_dQ": row20["mismatch_supp_dQ_440_441_quad"],
        "mismatch_supp_dL": row20["mismatch_supp_dL_440_441_442"],
        "factor_b_over_c_task_models": row20["factor_b_over_c"],
        "factor_suppDL_over_suppDQ_mitman_fair": row20["factor_suppDL_over_suppDQ"],
        "abs_Aquad_over_A440_suppDQ_at_t0_ref": row20["ratio_Aquad_over_A440_suppDQ"],
        "peakref_abs_Aquad_over_A440_suppDQ": row20["peakref_ratio_Aquad_over_A440_suppDQ"],
        "peakref_abs_Aquad_over_A440_model_c": row20["peakref_ratio_Aquad_over_A440_model_c"],
        "peakref_abs_A440_suppDQ": row20["peakref_abs_A440_suppDQ"],
        "peakref_abs_Aquad_suppDQ": row20["peakref_abs_Aquad_suppDQ"],
        "peakref_abs_A220_N1": row20["peakref_abs_A220_N1"],
        "R_model_c_over_A220_N1_abs": row20["R_c_over_N1_abs"],
        "R_model_c_over_A220_N1_phase_rad": row20["R_c_over_N1_phase_rad"],
        "R_suppDQ_over_A220_N1_abs": row20["R_suppDQ_over_N1_abs"],
        "R_suppDQ_over_A220_N1_phase_rad": row20["R_suppDQ_over_N1_phase_rad"],
        "R_suppDQ_over_A220_N1": cplx(complex(row20["R_suppDQ_over_N1_re"],
                                              row20["R_suppDQ_over_N1_im"])),
        "note_on_R_definitions": (
            "Mitman et al. factor spheroidal-spherical mixing out of "
            "A_(2,2,0) (their A_quad keeps the nonlinear angular "
            "structure); Bucciotti et al. R is the TT-strain spherical "
            "amplitude ratio A^(2)_44/(A^(1)_220)^2 for Schwarzschild "
            "(a=0, reflection symmetry), companion Eq.(5.6). Our R uses "
            "spherical NR coefficients with no mixing factoring. "
            "R is invariant under a common time-origin/r* shift when "
            "omega_quad = 2*omega_220."),
    },
    "paper_values_extracted_from_pdfs": {
        "mitman_2208.07380": {
            "ratio_Aquad_over_A220sq_range_u0_15_30M": "0.15 to 0.20 (p.3, text and Fig.1)",
            "phase_R_within_rad_of_0": "0.4 rad, u0 in [15M,30M] (p.3, footnote 4)",
            "Aquad_vs_A440": "comparable to or larger than linear (4,4,0), by factor ~4 for q~1 cases (p.4)",
            "mismatch_improvement": "~2 orders of magnitude at u0~20M for SXS:BBH:0305, quadratic vs linear (4,4) models (p.4-5, Fig.3); abstract: up to 2 orders",
            "models": "Eq.(5) quadratic: (4,4,0)+(4,4,1)+quad; Eq.(4) linear N=2: (4,4,0)+(4,4,1)+(4,4,2); (2,2) N=1 (p.2-3)",
            "window": "u in [u0, uf=100M]; stable amplitudes u0>=15M (p.3, p.5)",
            "sims": "17 sims q in [1,8], chi_f~0.5 and ~0.7 families plus SXS:BBH:0305 q=1.22 chi_f=0.69 (Table I, p.3)",
        },
        "bucciotti_2405.06012_2406.14611": {
            "R_44_220x220_schwarzschild": "0.154 * exp(-0.068 i) (2405.06012 abstract p.1 and p.4 text; 2406.14611 Eq.5.6 p.21)",
            "R_definition": "R = A^(2)_{44,(220+)x(220+)} / (A^(1)_{220+})^2, TT strain amplitudes, reflection symmetry assumed (2405 p.4; 2406 Eq.5.6); ~10% above a Kerr semi-analytic calc, in agreement with NR fits at zero spin (2405 p.4)",
            "spin_extrapolation_note": "Letter Fig.2 extrapolates R to spinning GW150914-like case neglecting spin dependence, 'approximately supported by NR' (2405 p.5); companion warns R generically depends on linear-mode polarizations kappa_i (2406 Sec.3.4-5.1)",
        },
    },
    "rows": mismatch_rows,
}
(OUT / "summary.json").write_text(json.dumps(summary, indent=1))
print("wrote", OUT / "h44_mismatch_by_t0.csv")
print("wrote", OUT / "h44_amplitudes.csv")
print("wrote", OUT / "coupling_ratio.csv")
print("wrote", OUT / "summary.json")
print("sanity h44 peak", sanity["h44_peak"], "h22 peak", sanity["h22_peak"])

# -------------------------------------------------------------- figures ----
try:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    plt.rcParams.update({"figure.dpi": 120, "font.size": 10})

    # Fig 1: h44 overlay at t0=0
    t_seg, h_seg, res0 = fits_at_t0[0.0]
    fig, axs = plt.subplots(2, 1, figsize=(8, 5.2), sharex=True)
    axs[0].plot(t_seg, np.abs(h_seg), "k-", lw=1.2, label="NR $|h_{44}|$")
    for name, style in [("a_440", "r:"), ("b_440_441", "g--"),
                        ("c_440_quad", "b--"), ("supp_dQ_440_441_quad", "m-")]:
        axs[0].plot(t_seg, np.abs(res0[name][2]), style, lw=1, label=name)
    axs[0].set_ylabel(r"$|h_{44}|$"); axs[0].legend(fontsize=7, ncol=3)
    axs[0].set_title("SXS:BBH:0305 $h_{44}$ fits at $t_0=0$, window $[0,80]M$ "
                     "(peak $|h_{44}|=0.0221$ at $t=+3.4M$)")
    axs[0].grid(alpha=0.3)
    for name, style in [("a_440", "r:"), ("b_440_441", "g--"),
                        ("c_440_quad", "b--"), ("supp_dQ_440_441_quad", "m-")]:
        axs[1].plot(t_seg, np.abs(h_seg - res0[name][2]), style, lw=1, label=name)
    axs[1].set_yscale("log")
    axs[1].set_ylabel(r"$|h_{44}^{\rm NR}-h_{44}^{\rm model}|$")
    axs[1].set_xlabel(r"$t-t_{\rm peak}$ [$M$]"); axs[1].legend(fontsize=7, ncol=3)
    axs[1].grid(alpha=0.3, which="both")
    fig.tight_layout()
    fig.savefig(FIGS / "h44_fit_overlay_t0_0.png")
    plt.close(fig)

    # Fig 2: mismatch vs t0
    t0s = [r["t0_over_M"] for r in mismatch_rows]
    fig, ax = plt.subplots(figsize=(8, 4.6))
    ax.plot(t0s, [r["mismatch_a_440"] for r in mismatch_rows], "o-",
            label="(a) (4,4,0)")
    ax.plot(t0s, [r["mismatch_b_440_441"] for r in mismatch_rows], "s-",
            label="(b) +(4,4,1)")
    ax.plot(t0s, [r["mismatch_c_440_quad"] for r in mismatch_rows], "^-",
            label="(c) +quad 220x220")
    ax.plot(t0s, [r["mismatch_supp_dQ_440_441_quad"] for r in mismatch_rows], "m--",
            label="supp (dQ) Mitman Eq.(5)")
    ax.plot(t0s, [r["mismatch_supp_dL_440_441_442"] for r in mismatch_rows], "c--",
            label="supp (dL) Mitman linear")
    ax.set_yscale("log"); ax.set_xlabel(r"start time $t_0$ [$M$] (window $[t_0,t_0+80]M$)")
    ax.set_ylabel("mismatch (Eq. 21)"); ax.legend(fontsize=8)
    ax.set_title(r"$h_{44}$ mismatch vs $t_0$ for SXS:BBH:0305: does $2\omega_{220}$ help?")
    ax.grid(alpha=0.3, which="both")
    fig.tight_layout()
    fig.savefig(FIGS / "mismatch_vs_t0.png")
    plt.close(fig)
    print("wrote figures to", FIGS)
except ImportError:
    print("WARNING: matplotlib not available; figures skipped (CSVs/JSON written)")
