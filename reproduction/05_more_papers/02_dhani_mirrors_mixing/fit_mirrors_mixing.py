#!/usr/bin/env python
"""
Task P2 -- Dhani (2020, arXiv:2010.08602) mirror modes and
Dhani & Sathyaprakash (2021, arXiv:2107.14195) spherical-spheroidal
mode mixing, tested on SXS:BBH:0305 (h0305.npz).

Runnable with plain Windows python (numpy / scipy / matplotlib only).
NO qnm / postmerger imports: every QNM frequency and mixing coefficient
below is an embedded constant whose provenance is documented here and
was derived beforehand in the WSL venvs (see PROVENANCE).

Conventions (identical to stage-1 fit_bbh0305.py):
  * t_rel = t - t_peak, t_peak = argmax|h22|  (= 3692.6469, total-mass M=1 units)
  * model  h(t) = sum_k C_k exp(-i omega_k (t_rel - t0)),
    C_k = complex amplitude at the fit start time t0
  * omega_k in TOTAL-mass units:  omega_total = omega_{Mf=1} / M_f,
    because qnm returns M_f*omega and the data time is t/M_total.
  * mismatch (Dhani 2020 Eq. 3.1/3.2; Dhani & Sathyaprakash 2021 Eq. 3.1):
        M = 1 - Re<a|b> / sqrt(<a|a><b|b>),   <a|b> = int conj(a) b dt
    over the fit window.
  * fit window [t0, t0+80] (task specification; Dhani 2020 used t0..+90).

MIRROR FREQUENCY -- two distinct definitions are reported:
  (i) Dhani-correct (2020 Eq. 2.2, 2021 Eq. 2.2):
        omega'_lmn = -conj(omega_{l,-m,n})     (retrograde QNM)
      For (2,2,0): omega' = -conj(omega_{2,-2,0}).
      Basis function exp(-i omega' (t-t0)) = exp(+i conj(omega_{2,-2,0}) (t-t0)),
      cf. Dhani 2020 Eq. (2.10).  Retrograde damping is FASTER
      (Dhani 2020 Fig. 1).
  (ii) Literal "-conj(omega_220)" with omega_220 = prograde (2,2,0):
        omega'_lit = -conj(omega_{2,2,0}).
      This is the Schwarzschild symmetry, NOT a Kerr mirror frequency.
      It is fitted as a labelled supplementary variant so the two are
      never confused.

MIXING -- azimuthal selection rule: spheroidal (l,m,n) leaks only into
spherical (l',m) with the SAME m (Dhani 2021 Eq. 2.6: mu ~ delta_{m'm};
postmerger raises ValueError "lm and mode must have the same azimuthal
number m" for (3,3)<-(2,2,0)).  Therefore:
  * The task-specified h33 fit with a (2,2,0) basis function is run
    exactly as specified, and its fitted (2,2,0) coefficient is compared
    with mu_32_from_220 * A_220 -- but mu_32_from_220 is the coefficient
    for spherical (3,2) <- spheroidal (2,2,0), NOT for spherical (3,3).
    That comparison is expected to fail by the m-selection rule, and
    the failure itself is a result (see EXPLANATION.md).
  * The m-correct mixing test is spherical h32 <- spheroidal (2,2,0)
    with coefficient mu_32_from_220 (the task's "optional" experiment,
    promoted here to a headline test), plus the m-correct h33 partner
    (4,3,0) with mu_33_from_430.
  * postmerger mu values are SXS-convention (enforce_sxs_convention=True)
    and are the complex conjugates of Stein's C coefficients
    (arXiv:1908.10377); mu vs conj(mu) phase ambiguity is reported
    explicitly, magnitudes are the primary comparison.

PROVENANCE of embedded constants
  * Remnant: M_f = 0.9520329397043087, a_f = 0.6920851868170271
    (data/sxs/metadata_0305.json; task statement rounds these to
    0.95203 / 0.692085).
  * omega_{Mf=1} for (2,2,n), n=0..7: stage-1 table
    reproduction/01_thesis_python_mathematica/results/tables/
    qnm_omegas_0305.csv (Mf_omega columns), independently re-derived
    here with qnm 0.4.4 in WSL (/home/adi/google-antigravity/
    bbh-simulation/.venv/bin/python, scipy NoConvergence monkeypatch
    as in reproduction/02_thesis_python_only/src/mst_excitation.py
    qnm_omega_A) -- agreement to all printed digits.
  * omega_{Mf=1} for (3,3,0/1/2), (3,2,0/1), (4,4,0), (2,1,0/1),
    (4,3,0), (4,2,0), (2,-2,n) n=0..7: same WSL qnm 0.4.4 run at
    a = 0.6920851868170271 (values printed in EXPLANATION.md).
  * mu_32_from_220 etc.: postmerger.spherical_spheroidal_mixing
    (BK14 fits, qnm_method='interp', enforce_sxs_convention=True)
    evaluated directly at a = 0.6920851868170271 in the same WSL venv;
    cross-checked against website/data/mixing.json (coarse a-grid,
    linear interpolation at a=0.692085 gives 0.068388+0.011221j vs
    direct 0.068332+0.011224j; the script reads mixing.json at runtime
    and logs both).

Outputs (results/): mirror_fits.csv, mixing_h33.csv, mixing_h32.csv,
fit_amplitudes.csv, summary.json, fig_mirror_mismatch.png,
fig_h33_fit_t0_0.png, fig_h32_fit_t0_0.png
"""
import csv
import json
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]                      # ringdown-source-factors/
DATA_NPZ = ROOT / "data" / "sxs" / "h0305.npz"
MIXING_JSON = ROOT / "website" / "data" / "mixing.json"
RESULTS = HERE / "results"
RESULTS.mkdir(parents=True, exist_ok=True)

MF = 0.9520329397043087
AF = 0.6920851868170271
DUR = 80.0

# ---------------- embedded QNM frequencies, M_f*omega units (M_remnant=1)
OMEGA_MF = {
    (2, 2, 0): 0.5291226866089598 - 0.08108687873710149j,
    (2, 2, 1): 0.517445505932292 - 0.24517169654156593j,
    (2, 2, 2): 0.4958140999176685 - 0.4139619640854386j,
    (2, 2, 3): 0.46693273583655304 - 0.5869151389520461j,
    (2, 2, 4): 0.4359884030467597 - 0.7576566062525906j,
    (2, 2, 5): 0.4188101378684215 - 0.9236605602206874j,
    (2, 2, 6): 0.418547405646524 - 1.10254493416075j,
    (2, 2, 7): 0.41989181531757036 - 1.295411224426299j,
    (3, 3, 0): 0.83854211897585 - 0.0831990864612741j,
    (3, 3, 1): 0.832211277893171 - 0.250495091660187j,
    (3, 3, 2): 0.820282153603751 - 0.420325715217866j,
    (3, 2, 0): 0.755962704632258 - 0.0844906734568365j,
    (3, 2, 1): 0.747698778159937 - 0.254714928133334j,
    (4, 4, 0): 1.1357204251159 - 0.0845981199495872j,
    (2, 1, 0): 0.453426541388388 - 0.0823266732503222j,
    (2, 1, 1): 0.438002588452918 - 0.250037437314904j,
    (4, 3, 0): 1.04811659849555 - 0.085513441347959j,
    (4, 2, 0): 0.970197596703575 - 0.0868155949792876j,
    (2, -2, 0): 0.310341926967395 - 0.0887321673661751j,
    (2, -2, 1): 0.272672669566198 - 0.277336626512995j,
    (2, -2, 2): 0.211430783040106 - 0.49974809150813j,
    (2, -2, 3): 0.158132262395864 - 0.758429215613229j,
    (2, -2, 4): 0.126715714189168 - 1.0307168315025j,
    (2, -2, 5): 0.110496017502233 - 1.30176570331208j,
    (2, -2, 6): 0.101448502652607 - 1.56816271114416j,
    (2, -2, 7): 0.0950119792878891 - 1.83056585151614j,
}


def om(l, m, n):
    """QNM frequency in total-mass units (data time t/M_total)."""
    return OMEGA_MF[(l, m, n)] / MF


def mirror_om(l, m, n):
    """Dhani-correct mirror frequency omega' = -conj(omega_{l,-m,n})."""
    return -np.conj(om(l, -m, n))


OMEGA_MIRROR_LIT_220 = -np.conj(om(2, 2, 0))   # -conj(prograde 220), NOT Kerr mirror

# ---------------- embedded mixing coefficients (postmerger, BK14, SXS conv.)
MU_32_FROM_220 = 0.06833233745127076 + 0.011223839382247114j   # sph(3,2)<-sphd(2,2,0)
MU_22_FROM_220 = 0.99743358106281 + 0.00976989013905877j       # sph(2,2)<-sphd(2,2,0)
MU_32_FROM_320 = 0.9894940946500838 - 0.022702802511324373j    # sph(3,2)<-sphd(3,2,0)
MU_32_FROM_420 = -0.13170550755443644 - 0.007322784947977453j  # sph(3,2)<-sphd(4,2,0)
MU_33_FROM_330 = 0.995888759273154 - 0.0110574424202054j       # sph(3,3)<-sphd(3,3,0)
MU_33_FROM_430 = -0.11064781299018 - 0.00626912059388763j      # sph(3,3)<-sphd(4,3,0)

# mixing.json grid interpolation (runtime cross-check of direct value)
mu32_interp = None
if MIXING_JSON.exists():
    _mj = json.loads(MIXING_JSON.read_text())
    _a = np.array(_mj["a"], dtype=float)
    _mu = np.array([complex(re, im) for re, im in _mj["series"]["mu_32_from_220"]])
    mu32_interp = complex(np.interp(AF, _a, _mu.real) + 1j * np.interp(AF, _a, _mu.imag))

# ---------------- data
d = np.load(DATA_NPZ)
t_abs = d["t"]
i_peak = int(np.argmax(np.abs(d["h22"])))
t_peak = float(t_abs[i_peak])
t = t_abs - t_peak
H = {k: d[k] for k in ("h22", "h33", "h32", "h21", "h44", "h20")}
_trapz = getattr(np, "trapezoid", None) or np.trapz


def linear_fit(h, t0, basis):
    """basis = list of (label, omega_total). Returns dict with coeffs at t0,
    mismatch over [t0, t0+DUR], segment data, model, condition number."""
    m = (t >= t0) & (t <= t0 + DUR)
    ts, hs = t[m], h[m]
    omegas = np.array([w for _, w in basis], dtype=complex)
    A = np.exp(-1j * np.outer(ts - t0, omegas))
    C, *_ = np.linalg.lstsq(A, hs, rcond=None)
    hm = A @ C
    num = _trapz(np.conj(hs) * hm, x=ts)
    n1 = np.sqrt(np.real(_trapz(np.conj(hs) * hs, x=ts)))
    n2 = np.sqrt(np.real(_trapz(np.conj(hm) * hm, x=ts)))
    mismatch = 1.0 - float(np.real(num) / (n1 * n2)) if n1 > 0 and n2 > 0 else 1.0
    return {"labels": [lab for lab, _ in basis], "omegas": omegas, "C_t0": C,
            "mismatch": mismatch, "t_seg": ts, "h_seg": hs, "h_mod": hm,
            "cond": float(np.linalg.cond(A)), "npts": int(m.sum())}


def coeff_at(C_t0, omega, t0, t_target):
    """Time-evolve an amplitude fitted at t0 to t_target (same basis exp)."""
    return C_t0 * np.exp(-1j * omega * (t_target - t0))


def amp_dict(fit, t_target=0.0, t0=None):
    return {lab: coeff_at(C, w, t0, t_target)
            for lab, C, w in zip(fit["labels"], fit["C_t0"], fit["omegas"])}


amp_rows = []   # long-format amplitude log for fit_amplitudes.csv


def log_amps(exp, model, t0, fit):
    at0 = amp_dict(fit, t_target=t0, t0=t0)
    atp = amp_dict(fit, t_target=0.0, t0=t0)
    for lab in fit["labels"]:
        amp_rows.append({
            "experiment": exp, "model": model, "t0": t0,
            "mode_label": lab, "C_at_t0_re": fit["C_t0"][fit["labels"].index(lab)].real,
            "C_at_t0_im": fit["C_t0"][fit["labels"].index(lab)].imag,
            "abs_C_at_t0": abs(at0[lab]),
            "abs_C_at_peak_trel0": abs(atp[lab]),
            "mismatch": fit["mismatch"]})
    return at0, atp


# =====================================================================
# EXPERIMENT 1 -- mirror modes in h22
# =====================================================================
pro = [(f"22{n}", om(2, 2, n)) for n in range(8)]
mir_retro = [(f"22{n}_mirror_retro", mirror_om(2, 2, n)) for n in range(8)]
mir_lit = [("220_mirror_literal_-conj220", OMEGA_MIRROR_LIT_220)]

EXP1_MODELS = {
    "a_prograde_N0-7": pro,
    "a3_prograde_N0-3_only_baseline_for_b": pro[:4],
    "b_prograde_N0-3+mirror0_retro": pro[:4] + mir_retro[:1],
    "c_prograde_N0-7+mirror0_retro": pro + mir_retro[:1],
    "b_lit_prograde_N0-3+mirror0_literal": pro[:4] + mir_lit,
    "c_lit_prograde_N0-7+mirror0_literal": pro + mir_lit,
    "d_full_prograde_N0-7+mirror_N0-7_retro": pro + mir_retro,
}
# Dhani (2020) Table II, SXS:0305 (2,2): real amplitudes at t=t_peak,
# 8-tone mirror model fitted from t0=-10M.  Almn regular, Abar mirror.
DHANI_TAB2 = {0: (0.972455, 0.00195254), 1: (4.04150, 0.0571118),
              2: (9.93874, 0.535089), 3: (17.0806, 1.43902),
              4: (17.7877, 0.672877), 5: (8.58776, 0.0602107),
              6: (1.43898, 0.00153011), 7: (0.0674631, 1.37488e-05)}

mirror_rows = []
A220_by_t0 = {}       # Exp1 model-a fundamental amplitude (for Exp2/3 predictions)
exp1_fits = {}
for t0 in (-10.0, 0.0, 10.0, 20.0):
    for name, basis in EXP1_MODELS.items():
        fit = linear_fit(H["h22"], t0, basis)
        exp1_fits[(name, t0)] = fit
        at0, atp = log_amps("exp1_h22_mirror", name, t0, fit)
        if name == "a_prograde_N0-7":
            A220_by_t0[t0] = at0["220"]
        mir_labs = [lab for lab in fit["labels"] if "mirror" in lab]
        row = {"t0": t0, "model": name, "mismatch": fit["mismatch"],
               "cond": fit["cond"], "npts": fit["npts"],
               "abs_A220_at_t0": abs(at0["220"]),
               "abs_A220_at_peak": abs(atp["220"])}
        for ml in mir_labs:
            row[f"abs_{ml}_at_t0"] = abs(at0[ml])
            row[f"abs_{ml}_at_peak"] = abs(atp[ml])
            row[f"ratio_{ml}_to_220_at_t0"] = abs(at0[ml]) / abs(at0["220"])
            row[f"ratio_{ml}_to_220_at_peak"] = abs(atp[ml]) / abs(atp["220"])
        mirror_rows.append(row)

with open(RESULTS / "mirror_fits.csv", "w", newline="") as f:
    keys = sorted({k for r in mirror_rows for k in r})
    keys = ["t0", "model", "mismatch"] + [k for k in keys if k not in ("t0", "model", "mismatch")]
    w = csv.DictWriter(f, fieldnames=keys); w.writeheader()
    for r in mirror_rows: w.writerow(r)

# =====================================================================
# EXPERIMENT 2 -- task-specified h33 fits: (3,3,0) [+ (2,2,0)] [+ (3,3,1)]
# =====================================================================
EXP2_MODELS = {
    "a_330_only": [("330", om(3, 3, 0))],
    "b_330+220": [("330", om(3, 3, 0)), ("220", om(2, 2, 0))],
    "c_330+331+220": [("330", om(3, 3, 0)), ("331", om(3, 3, 1)), ("220", om(2, 2, 0))],
    "b2_330+430_mcorrect": [("330", om(3, 3, 0)), ("430", om(4, 3, 0))],
    "c2_330+331+430_mcorrect": [("330", om(3, 3, 0)), ("331", om(3, 3, 1)), ("430", om(4, 3, 0))],
}
h33_rows, h33_fits = [], {}
for t0 in (0.0, 10.0, 20.0):
    A220 = A220_by_t0[t0]                       # Exp1a, same t0
    pred_task = MU_32_FROM_220 * A220           # task-specified (m-violating) prediction
    pred_task_conj = np.conj(MU_32_FROM_220) * A220
    for name, basis in EXP2_MODELS.items():
        fit = linear_fit(H["h33"], t0, basis)
        h33_fits[(name, t0)] = fit
        at0, _atp = log_amps("exp2_h33_mixing", name, t0, fit)
        row = {"t0": t0, "model": name, "mismatch": fit["mismatch"],
               "cond": fit["cond"],
               "abs_A220_exp1a_at_t0": abs(A220),
               "abs_pred_mu32xA220": abs(pred_task)}
        for lab in fit["labels"]:
            row[f"abs_{lab}_in_h33_at_t0"] = abs(at0[lab])
        if "220" in fit["labels"]:
            D = at0["220"]
            row.update({
                "fit_220_in_h33_re": D.real, "fit_220_in_h33_im": D.imag,
                "pred_mu32xA220_re": pred_task.real, "pred_mu32xA220_im": pred_task.imag,
                "fit_over_pred_mag_ratio": abs(D) / abs(pred_task),
                "fit_over_pred_conjmu_mag_ratio": abs(D) / abs(pred_task_conj),
                "phase_diff_fit_minus_pred_deg": float(np.degrees(np.angle(D / pred_task))),
                "phase_diff_fit_minus_conjpred_deg": float(np.degrees(np.angle(D / pred_task_conj))),
            })
        h33_rows.append(row)

with open(RESULTS / "mixing_h33.csv", "w", newline="") as f:
    keys = sorted({k for r in h33_rows for k in r})
    keys = ["t0", "model", "mismatch"] + [k for k in keys if k not in ("t0", "model", "mismatch")]
    w = csv.DictWriter(f, fieldnames=keys); w.writeheader()
    for r in h33_rows: w.writerow(r)

# =====================================================================
# EXPERIMENT 3 -- m-correct mixing in h32: (3,2,0) + mu_32_from_220*(2,2,0)
# (task "optional" experiment; promoted because it is the m-conserving test)
# =====================================================================
EXP3_MODELS = {
    "a_320_only": [("320", om(3, 2, 0))],
    "b_320+220": [("320", om(3, 2, 0)), ("220", om(2, 2, 0))],
    "c_320+321+220": [("320", om(3, 2, 0)), ("321", om(3, 2, 1)), ("220", om(2, 2, 0))],
    "b2_320+220+420": [("320", om(3, 2, 0)), ("220", om(2, 2, 0)), ("420", om(4, 2, 0))],
}
h32_rows, h32_fits = [], {}
for t0 in (0.0, 10.0, 20.0):
    A220_sph = A220_by_t0[t0]                            # spherical h22 coeff
    C220_sphd = A220_sph / MU_22_FROM_220                # spheroidal amplitude
    pred = MU_32_FROM_220 * C220_sphd                    # coeff of 220 basis in sph h32
    pred_raw = MU_32_FROM_220 * A220_sph                 # task-style (no /mu22_220)
    pred_conj = np.conj(MU_32_FROM_220) * C220_sphd
    for name, basis in EXP3_MODELS.items():
        fit = linear_fit(H["h32"], t0, basis)
        h32_fits[(name, t0)] = fit
        at0, _atp = log_amps("exp3_h32_mixing_mcorrect", name, t0, fit)
        row = {"t0": t0, "model": name, "mismatch": fit["mismatch"],
               "cond": fit["cond"],
               "abs_A220_sph_h22_at_t0": abs(A220_sph),
               "abs_pred_mu32xC220sphd": abs(pred),
               "abs_pred_mu32xA220raw": abs(pred_raw)}
        for lab in fit["labels"]:
            row[f"abs_{lab}_in_h32_at_t0"] = abs(at0[lab])
        if "220" in fit["labels"]:
            D = at0["220"]
            row.update({
                "fit_220_in_h32_re": D.real, "fit_220_in_h32_im": D.imag,
                "pred_re": pred.real, "pred_im": pred.imag,
                "fit_over_pred_mag_ratio": abs(D) / abs(pred),
                "fit_over_predraw_mag_ratio": abs(D) / abs(pred_raw),
                "phase_diff_fit_minus_pred_deg": float(np.degrees(np.angle(D / pred))),
                "phase_diff_fit_minus_conjpred_deg": float(np.degrees(np.angle(D / pred_conj))),
            })
        h32_rows.append(row)

with open(RESULTS / "mixing_h32.csv", "w", newline="") as f:
    keys = sorted({k for r in h32_rows for k in r})
    keys = ["t0", "model", "mismatch"] + [k for k in keys if k not in ("t0", "model", "mismatch")]
    w = csv.DictWriter(f, fieldnames=keys); w.writeheader()
    for r in h32_rows: w.writerow(r)

with open(RESULTS / "fit_amplitudes.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(amp_rows[0].keys())); w.writeheader()
    for r in amp_rows: w.writerow(r)

# ---------------- figures
plt.rcParams.update({"figure.dpi": 120, "font.size": 10})

fig, ax = plt.subplots(figsize=(7, 4.2))
style = {"a_prograde_N0-7": ("k-o", "a prograde N=0..7 (baseline)"),
         "b_prograde_N0-3+mirror0_retro": ("b-s", "b prograde N=0..3 + mirror0 retro"),
         "c_prograde_N0-7+mirror0_retro": ("r-^", "c prograde N=0..7 + mirror0 retro"),
         "d_full_prograde_N0-7+mirror_N0-7_retro": ("g-<", "d full: prograde+mirror N=0..7 retro (Dhani 2020 model)"),
         "c_lit_prograde_N0-7+mirror0_literal": ("m--v", "c-lit prograde N=0..7 + mirror0 literal -conj(220)")}
t0s = [-10.0, 0.0, 10.0, 20.0]
for name, (st, lab) in style.items():
    ys = [exp1_fits[(name, x)]["mismatch"] for x in t0s]
    ax.plot(t0s, ys, st, ms=5, lw=1.2, label=lab)
ax.set_yscale("log"); ax.set_xlabel(r"fit start $t_0$ [$M$, rel. peak $|h_{22}|$]")
ax.set_ylabel("mismatch"); ax.set_xticks(t0s); ax.grid(alpha=0.3, which="both")
ax.set_title("Exp.1 h22 mirror modes, SXS:BBH:0305, window [t0,t0+80]M")
ax.legend(fontsize=8); fig.tight_layout()
fig.savefig(RESULTS / "fig_mirror_mismatch.png"); plt.close(fig)


def overlay_fig(hkey, fits_by_name, title, fname, labels_legend):
    fig, axs = plt.subplots(2, 1, figsize=(7, 5), sharex=True,
                            gridspec_kw={"height_ratios": [3, 1]})
    fit0 = list(fits_by_name.values())[0]
    axs[0].plot(fit0["t_seg"], np.abs(fit0["h_seg"]), "k-", lw=1.2, label=f"|{hkey}| NR data")
    for nm, ft in fits_by_name.items():
        axs[0].plot(ft["t_seg"], np.abs(ft["h_mod"]), lw=1.0,
                    label=f"{labels_legend[nm]} (M={ft['mismatch']:.2e})")
    axs[0].set_yscale("log"); axs[0].set_ylabel(f"|{hkey}|"); axs[0].legend(fontsize=8)
    axs[0].set_title(title); axs[0].grid(alpha=0.3, which="both")
    for nm, ft in fits_by_name.items():
        axs[1].plot(ft["t_seg"], np.abs(ft["h_seg"] - ft["h_mod"]), lw=0.8, label=nm)
    axs[1].set_yscale("log"); axs[1].set_ylabel("residual |data-model|")
    axs[1].set_xlabel(r"$t-t_{\rm peak}\ [M]$"); axs[1].grid(alpha=0.3, which="both")
    fig.tight_layout(); fig.savefig(RESULTS / fname); plt.close(fig)


overlay_fig("h33", {k: h33_fits[(k, 0.0)] for k in
                     ("a_330_only", "b_330+220", "c_330+331+220", "b2_330+430_mcorrect")},
            "Exp.2 h33 fits at t0=0, window [0,80]M (task models a/b/c + m-correct b2)",
            "fig_h33_fit_t0_0.png",
            {"a_330_only": "a (330)", "b_330+220": "b (330+220)",
             "c_330+331+220": "c (330+331+220)", "b2_330+430_mcorrect": "b2 (330+430)"})

overlay_fig("h32", {k: h32_fits[(k, 0.0)] for k in
                     ("a_320_only", "b_320+220", "b2_320+220+420")},
            "Exp.3 h32 fits at t0=0, window [0,80]M (m-correct mixing test)",
            "fig_h32_fit_t0_0.png",
            {"a_320_only": "a (320)", "b_320+220": "b (320+220)",
             "b2_320+220+420": "b2 (320+220+420)"})

# ---------------- summary.json
def _row(rows, t0, model):
    return next(r for r in rows if r["t0"] == t0 and r["model"] == model)


mir_amp_peak_d = {}
fitd = exp1_fits[("d_full_prograde_N0-7+mirror_N0-7_retro", -10.0)]
_at0, atp_d = log_amps("exp1d_table2_check", "d_full", -10.0, fitd) if False else (None, amp_dict(fitd, 0.0, -10.0))
for n in range(8):
    mir_amp_peak_d[f"n{n}"] = {"fit_abs_at_peak": abs(atp_d[f"22{n}_mirror_retro"]),
                               "fit_abs_pro_at_peak": abs(atp_d[f"22{n}"]),
                               "dhani_table2_Abar": DHANI_TAB2[n][1],
                               "dhani_table2_A": DHANI_TAB2[n][0]}

summary = {
    "sxs_id": "SXS:BBH:0305", "M_f": MF, "a_f": AF, "t_peak": t_peak,
    "window": "[t0, t0+80] M (total-mass units)",
    "omega_Mf_embedded": {f"{k[0]}{k[1]}{k[2]}": {"re": v.real, "im": v.imag}
                          for k, v in sorted(OMEGA_MF.items())},
    "omega_mirror_retro_220_total": {"re": mirror_om(2, 2, 0).real, "im": mirror_om(2, 2, 0).imag},
    "omega_mirror_literal_total": {"re": OMEGA_MIRROR_LIT_220.real, "im": OMEGA_MIRROR_LIT_220.imag},
    "mu_32_from_220_direct_postmerger": {"re": MU_32_FROM_220.real, "im": MU_32_FROM_220.imag},
    "mu_32_from_220_mixingjson_linear_interp_at_AF": (
        None if mu32_interp is None else {"re": mu32_interp.real, "im": mu32_interp.imag}),
    "exp1_mismatch": {f"t0={r['t0']:+.0f} {r['model']}": r["mismatch"] for r in mirror_rows},
    "exp1_mirror0_retro_ratio_at_peak": {
        f"t0={r['t0']:+.0f} {r['model']}": r.get("ratio_220_mirror_retro_to_220_at_peak")
        for r in mirror_rows if "retro" in r["model"] and "mirror0" in r["model"]},
    "exp1d_full_mirror_at_peak_vs_dhani_table2": mir_amp_peak_d,
    "exp2_h33": {f"t0={r['t0']:+.0f} {r['model']}": {
        "mismatch": r["mismatch"],
        **({k: r[k] for k in ("abs_220_in_h33_at_t0", "abs_pred_mu32xA220",
                              "fit_over_pred_mag_ratio", "phase_diff_fit_minus_pred_deg")
            if k in r})} for r in h33_rows},
    "exp3_h32_mcorrect": {f"t0={r['t0']:+.0f} {r['model']}": {
        "mismatch": r["mismatch"],
        **({k: r[k] for k in ("abs_220_in_h32_at_t0", "abs_pred_mu32xC220sphd",
                              "fit_over_pred_mag_ratio", "phase_diff_fit_minus_pred_deg",
                              "phase_diff_fit_minus_conjpred_deg") if k in r})}
        for r in h32_rows},
}
(RESULTS / "summary.json").write_text(json.dumps(summary, indent=1))

# ---------------- console report
print(f"SXS:BBH:0305 Mf={MF} af={AF} t_peak={t_peak:.4f} mu32_direct={MU_32_FROM_220} "
      f"mu32_interp={mu32_interp}")
print("\nEXP1 h22 mirrors (window [t0,t0+80]):")
for r in mirror_rows:
    extra = ""
    for k in ("ratio_220_mirror_retro_to_220_at_t0", "ratio_220_mirror_retro_to_220_at_peak",
              "ratio_220_mirror_literal_-conj220_to_220_at_peak"):
        if k in r: extra += f" {k}={r[k]:.4g}"
    print(f" t0={r['t0']:+.0f} {r['model']:<42s} M={r['mismatch']:.4e} cond={r['cond']:.3g}{extra}")
print("\nEXP1d full mirror (t0=-10) amplitudes at peak vs Dhani Table II:")
for n in range(8):
    v = mir_amp_peak_d[f"n{n}"]
    print(f" n={n} pro fit={v['fit_abs_pro_at_peak']:.6g} (Dhani {v['dhani_table2_A']:.6g}) "
          f"mirror fit={v['fit_abs_at_peak']:.6g} (Dhani {v['dhani_table2_Abar']:.6g})")
print("\nEXP2 h33 (task models):")
for r in h33_rows:
    s = f" t0={r['t0']:+.0f} {r['model']:<28s} M={r['mismatch']:.4e}"
    if "fit_over_pred_mag_ratio" in r:
        s += (f" |220in33|={r['abs_220_in_h33_at_t0']:.4g} pred={r['abs_pred_mu32xA220']:.4g} "
              f"ratio={r['fit_over_pred_mag_ratio']:.4g} dphi={r['phase_diff_fit_minus_pred_deg']:+.1f}deg")
    print(s)
print("\nEXP3 h32 (m-correct mixing):")
for r in h32_rows:
    s = f" t0={r['t0']:+.0f} {r['model']:<24s} M={r['mismatch']:.4e}"
    if "fit_over_pred_mag_ratio" in r:
        s += (f" |220in32|={r['abs_220_in_h32_at_t0']:.4g} pred={r['abs_pred_mu32xC220sphd']:.4g} "
              f"ratio={r['fit_over_pred_mag_ratio']:.4g} dphi={r['phase_diff_fit_minus_pred_deg']:+.1f}deg "
              f"dphi_conj={r['phase_diff_fit_minus_conjpred_deg']:+.1f}deg")
    print(s)
print("\nwrote", RESULTS)
