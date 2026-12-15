#!/usr/bin/env python
"""
Stage 1 (Python part) — reproduce the thesis ringdown fits for SXS:BBH:0305.

Thesis: A. Sharma, "Extracting Source Factors from the Ringdown of Binary
Black Hole Mergers" (UT Austin, Dec 2022), Sec. 2 / Figs. 1-5, following
Giesler et al., PRX 9, 041060 (2019) [thesis ref 2].

Model (thesis Eq. 20/23), (l, m) = (2, 2):
    h_N(t) = sum_{n=0..N} C_n exp(-i omega_n (t - t0))        [+ d, tested]
with omega_n from Leo Stein's `qnm` package (thesis ref 7) at the remnant
spin, C_n fitted by linear least squares (the model is linear in C_n given
the frequencies; the thesis used nonlinear least squares with the same
optimum). Score: mismatch (thesis Eqs. 21-22).

Conventions (matching the thesis-era pipeline):
  * time aligned so t = 0 at peak |h22|
  * analysis window t in [-25, +90] M (total-mass units, ADM mass = 1)
  * omega_n = qnm_omega(chi_f) / M_f   (qnm returns M_f * omega)
  * t0 scan linspace(-25, 60, 50), N = 0..7 overtones

Data: data/sxs/h0305.npz — (2,2) strain extracted from the SXS v3.0.0
Lev6:Strain_N2.h5 file for SXS:BBH:0305 (already on disk; see
docs/01-sxs-catalog-new-site.md). Remnant mass/spin from
data/sxs/metadata_0305.json (SXS v3.0.0 catalog metadata).

Run (WSL venv with qnm installed):
  python fit_bbh0305.py
Outputs: ../results/tables/*.csv, ../results/fit_summary.json,
         ../results/figures/*.png
"""
import csv
import json
from pathlib import Path

import numpy as np
import scipy.optimize
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.linalg import lstsq
from scipy.optimize import least_squares

# qnm 0.4.4 + scipy>=1.17 compat shim (scipy.optimize.nonlin.NoConvergence
# was removed; qnm still references it on convergence-failure paths).
try:
    import scipy.optimize.nonlin
    if not hasattr(scipy.optimize.nonlin, "NoConvergence"):
        scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence
except Exception:
    pass
import qnm

_trapz = getattr(np, "trapezoid", None) or np.trapz

HERE = Path(__file__).resolve().parent
STAGE1 = HERE.parent
DATA = STAGE1.parents[1] / "data" / "sxs"
TABLES = STAGE1 / "results" / "tables"
FIGS = STAGE1 / "results" / "figures"
TABLES.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)

T_WIN = (-25.0, 90.0)
T0_SCAN = np.linspace(-25.0, 60.0, 50)
N_MAX = 7
SXS_ID = "SXS:BBH:0305"


def remnant_params():
    meta = json.loads((DATA / "metadata_0305.json").read_text())
    df = meta.get("dataframe", {})
    mf = float(df.get("remnant_mass") or meta["metadata"]["remnant_mass"])
    chi = float(df.get("remnant_dimensionless_spin_mag")
                or np.linalg.norm(json.loads(
                    meta["metadata"]["remnant_dimensionless_spin"]
                    .replace(" ", ",")) if False else
                    df["remnant_dimensionless_spin"]))
    return mf, chi


M_F, CHI_F = remnant_params()

d = np.load(DATA / "h0305.npz")
t_abs, h22_abs = d["t"], d["h22"]
t_peak = float(t_abs[np.argmax(np.abs(h22_abs))])
t = t_abs - t_peak
h22 = h22_abs
dt_med = float(np.median(np.diff(t)))


def qnm_omegas(chi, mf, n_max):
    """omega_n in total-mass units: qnm(a) gives M_f * omega."""
    ws = []
    for n in range(n_max + 1):
        ms = qnm.modes_cache(s=-2, l=2, m=2, n=n)
        w, _, _ = ms(a=chi)
        ws.append(complex(w) / mf)
    return np.array(ws)


OMEGAS = qnm_omegas(CHI_F, M_F, N_MAX)


def window_mask(t0, tmax=T_WIN[1]):
    return (t >= t0) & (t <= tmax)


def design(t_seg, t0, omegas, offset=False):
    A = np.exp(-1j * np.outer(t_seg - t0, omegas))
    if offset:  # thesis Eq. 23: constant d (tested thesis Sec. 2.2)
        A = np.column_stack([np.ones(len(t_seg), dtype=complex), A])
    return A


def mismatch(h_nr, h_mod, t_seg):
    num = _trapz(h_nr * np.conj(h_mod), x=t_seg)
    n1 = np.sqrt(np.real(_trapz(h_nr * np.conj(h_nr), x=t_seg)))
    n2 = np.sqrt(np.real(_trapz(h_mod * np.conj(h_mod), x=t_seg)))
    if n1 < 1e-14 or n2 < 1e-14:
        return 1.0
    return 1.0 - float(np.real(num) / (n1 * n2))


def fit_and_mismatch(t0, N, tmax=T_WIN[1], offset=False, omegas_extra=None):
    m = window_mask(t0, tmax)
    t_seg, h_seg = t[m], h22[m]
    om = OMEGAS[: N + 1] if omegas_extra is None else omegas_extra
    A = design(t_seg, t0, om, offset=offset)
    C, *_ = lstsq(A, h_seg)
    h_mod = A @ C
    return C, mismatch(h_seg, h_mod, t_seg), float(np.linalg.cond(A))


def ratios(C):
    return np.abs(C) / np.abs(C[0])


# --------------------------------------------------------------- scans
mismatch_grid = np.zeros((N_MAX + 1, len(T0_SCAN)))
cond_grid = np.zeros_like(mismatch_grid)
coeffs_at_t0 = {}
for N in range(N_MAX + 1):
    for j, t0 in enumerate(T0_SCAN):
        _, Mv, cd = fit_and_mismatch(float(t0), N)
        mismatch_grid[N, j], cond_grid[N, j] = Mv, cd
    C0, M0, _ = fit_and_mismatch(0.0, N)
    coeffs_at_t0[N] = (C0, M0)

C_10, M_10, cond_10 = fit_and_mismatch(10.0, N_MAX)
C_20, M_20, cond_20 = fit_and_mismatch(20.0, N_MAX)
# thesis Eq. 23 offset-d test at t0=0, N=7 (thesis: mismatch unchanged)
C_off, M_off, _ = fit_and_mismatch(0.0, N_MAX, offset=True)


def fundamental_fit(t0, tmax=90.0):
    """Thesis Fig. 2: single damped sinusoid, A and omega both free."""
    m = window_mask(t0, tmax)
    t_seg, h_seg = t[m], h22[m]

    def resid(p):
        A_ = p[0] + 1j * p[1]
        w_ = p[2] + 1j * p[3]
        dd = A_ * np.exp(-1j * w_ * (t_seg - t0)) - h_seg
        return np.concatenate([dd.real, dd.imag])

    w0 = OMEGAS[0]
    p0 = [float(np.max(np.abs(h_seg))), 0.0, w0.real, w0.imag]
    r = least_squares(resid, p0, method="lm", max_nfev=5000)
    A_ = r.x[0] + 1j * r.x[1]
    w_ = r.x[2] + 1j * r.x[3]
    h_mod = A_ * np.exp(-1j * w_ * (t_seg - t0))
    return (A_, w_), mismatch(h_seg, h_mod, t_seg), (t_seg, h_seg, h_mod)


(fund_A, fund_w), fund_M20, (t_f, h_f, hm_f) = fundamental_fit(20.0)
fund_scan = np.array([[float(t0), fundamental_fit(float(t0))[1]]
                      for t0 in np.linspace(-25.0, 60.0, 35)])

r_t0_0 = ratios(coeffs_at_t0[N_MAX][0])
r_10, r_20 = ratios(C_10), ratios(C_20)

# Oshita (2021) Table IV |E_22n| at j=0.6921 and Fig. 7 ratios (digitized
# in ringdown-review references/data/oshita_qnef_ratios_j06921_l2_m2.csv)
OSHITA_TAB4_E = np.array([0.01201, 0.01270, 0.01244, 0.01170,
                          0.01069, 0.00953, 0.00832, 0.00707])
OSHITA_FIG7_R = np.array([1.0, 4.06, 9.37, 16.4, 23.3, 24.6, 20.0, 14.7])

# ---------------------------------------------------------------- tables
with open(TABLES / "qnm_omegas_0305.csv", "w", newline="") as f:
    wtr = csv.writer(f)
    wtr.writerow(["n", "omega_total_mass_re", "omega_total_mass_im",
                  "Mf_omega_re", "Mf_omega_im", "tau_over_Mf"])
    for n in range(N_MAX + 1):
        w_ = OMEGAS[n]
        wtr.writerow([n, w_.real, w_.imag, (w_ * M_F).real,
                      (w_ * M_F).imag, -1.0 / (w_.imag * M_F)])

with open(TABLES / "mismatch_scan.csv", "w", newline="") as f:
    wtr = csv.writer(f)
    wtr.writerow(["t0_over_M"] + [f"mismatch_N{N}" for N in range(N_MAX + 1)]
                 + [f"cond_N{N}" for N in range(N_MAX + 1)])
    for j, t0 in enumerate(T0_SCAN):
        wtr.writerow([float(t0)] + list(mismatch_grid[:, j])
                     + list(cond_grid[:, j]))

with open(TABLES / "coeffs_0305.csv", "w", newline="") as f:
    wtr = csv.writer(f)
    wtr.writerow(["t0_over_M", "mismatch_N7", "n", "C_re", "C_im", "abs_C",
                  "abs_C_ratio_to_n0"])
    for t0, C in [(0.0, coeffs_at_t0[N_MAX][0]), (10.0, C_10), (20.0, C_20)]:
        Mv = {0.0: coeffs_at_t0[N_MAX][1], 10.0: M_10, 20.0: M_20}[t0]
        for n in range(N_MAX + 1):
            wtr.writerow([t0, Mv, n, C[n].real, C[n].imag, abs(C[n]),
                          abs(C[n]) / abs(C[0])])

# ---------------------------------------------------------------- figures
plt.rcParams.update({"figure.dpi": 120, "font.size": 10})

fig, ax = plt.subplots(figsize=(7, 3.5))
ax.plot(t, np.abs(h22), lw=0.8, color="k", label=r"$|h_{22}|$ SXS:BBH:0305")
ax.axvspan(*T_WIN, color="0.85", zorder=0, label="fit window [-25,+90] M")
ax.axvline(0, color="r", ls="--", lw=0.8, label="peak |h22|")
ax.set_xlabel(r"$t-t_{\rm peak}\ [M]$"); ax.set_ylabel(r"$|h_{22}|$")
ax.set_title("Thesis Fig. 1 reproduction: SXS:BBH:0305 (2,2) waveform")
ax.legend(); fig.tight_layout()
fig.savefig(FIGS / "fig1_waveform_window.png"); plt.close(fig)

fig, axs = plt.subplots(2, 1, figsize=(7, 5), sharex=True,
                        gridspec_kw={"height_ratios": [3, 1]})
axs[0].plot(t_f, h_f.real, "k.", ms=2, label="NR data")
axs[0].plot(t_f, hm_f.real, "r-", lw=1, label="fundamental fit")
axs[0].set_ylabel(r"Re $h_{22}$"); axs[0].legend()
axs[0].set_title(f"Thesis Fig. 2 reproduction: fundamental only, t0=+20M, "
                 f"mismatch={fund_M20:.2e}")
axs[1].plot(t_f, np.abs(h_f - hm_f), "b-", lw=0.8)
axs[1].set_ylabel("|residual|"); axs[1].set_xlabel(r"$t-t_{\rm peak}\ [M]$")
fig.tight_layout()
fig.savefig(FIGS / "fig2_fundamental_fit.png"); plt.close(fig)

m20 = window_mask(20.0)
t20, h20 = t[m20], h22[m20]
A20 = design(t20, 20.0, OMEGAS); hm20 = A20 @ C_20
fig, axs = plt.subplots(2, 1, figsize=(7, 5), sharex=True,
                        gridspec_kw={"height_ratios": [3, 1]})
axs[0].plot(t20, h20.real, "k.", ms=2, label="NR data")
axs[0].plot(t20, hm20.real, "r-", lw=1, label="N=7 overtone fit")
axs[0].set_ylabel(r"Re $h_{22}$"); axs[0].legend()
axs[0].set_title(f"Thesis Fig. 3 reproduction: N=7 overtones, t0=+20M, "
                 f"mismatch={M_20:.2e}")
axs[1].plot(t20, np.abs(h20 - hm20), "b-", lw=0.8)
axs[1].set_ylabel("|residual|"); axs[1].set_xlabel(r"$t-t_{\rm peak}\ [M]$")
fig.tight_layout()
fig.savefig(FIGS / "fig3_overtone_fit_n7.png"); plt.close(fig)

fig, ax = plt.subplots(figsize=(7, 4))
for N in range(N_MAX + 1):
    ax.plot(T0_SCAN, mismatch_grid[N], lw=1.2, label=f"N={N}")
ax.plot(fund_scan[:, 0], fund_scan[:, 1], "k--", lw=1.5,
        label="fundamental only (nonlinear)")
ax.set_yscale("log"); ax.set_xlabel(r"fit start time $t_0$ [M]")
ax.set_ylabel("mismatch"); ax.legend(fontsize=8, ncol=2)
ax.set_title("Thesis Fig. 4 reproduction: mismatch vs start time")
fig.tight_layout()
fig.savefig(FIGS / "fig4_mismatch_scan.png"); plt.close(fig)

fig, ax = plt.subplots(figsize=(7, 4))
ns = np.arange(N_MAX + 1)
ax.plot(ns, r_t0_0, "o-", label=r"fitted $|C_{22n}|/|C_{220}|$, $t_0=0$")
ax.plot(ns, r_10, "s-", label=r"$t_0=+10M$")
ax.plot(ns, r_20, "^-", label=r"$t_0=+20M$")
ax.plot(ns, OSHITA_FIG7_R, "k--", label="Oshita 2021 Fig. 7 ratios")
ax.set_yscale("log"); ax.set_xlabel("overtone n")
ax.set_ylabel("ratio to n=0")
ax.set_title("Thesis Fig. 5 reproduction: overtone amplitude ratios, BBH:0305")
ax.legend(fontsize=8); fig.tight_layout()
fig.savefig(FIGS / "fig5_amplitude_ratios.png"); plt.close(fig)

# ---------------------------------------------------------------- summary
summary = {
    "sxs_id": SXS_ID,
    "catalog": "SXS v3.0.0 Lev6:Strain_N2.h5 (h0305.npz on disk)",
    "M_f": M_F, "chi_f": CHI_F,
    "t_peak_abs": t_peak, "dt_med": dt_med, "n_points": int(len(t)),
    "omegas_total_mass": [{"re": float(w_.real), "im": float(w_.imag)}
                          for w_ in OMEGAS],
    "mismatch_t0_0_by_N": {str(N): float(coeffs_at_t0[N][1])
                           for N in range(N_MAX + 1)},
    "best_mismatch_N7": {"value": float(mismatch_grid[N_MAX].min()),
                         "t0": float(T0_SCAN[int(np.argmin(
                             mismatch_grid[N_MAX]))])},
    "abs_C_t0_0_N7": [float(x) for x in np.abs(coeffs_at_t0[N_MAX][0])],
    "ratios_t0_0_N7": [float(x) for x in r_t0_0],
    "ratios_t0_10_N7": [float(x) for x in r_10],
    "ratios_t0_20_N7": [float(x) for x in r_20],
    "mismatch_t0_0_N7_with_offset_d": float(M_off),
    "mismatch_t0_10_N7": float(M_10), "mismatch_t0_20_N7": float(M_20),
    "fundamental_nonlinear_t0_20": {
        "A_re": float(fund_A.real), "A_im": float(fund_A.imag),
        "w_re": float(fund_w.real), "w_im": float(fund_w.imag),
        "mismatch": float(fund_M20)},
    "cond_number_N7_t0_0": float(fit_and_mismatch(0.0, N_MAX)[2]),
    "peak_overtone_t0_0": int(np.argmax(np.abs(coeffs_at_t0[N_MAX][0]))),
    "peak_overtone_t0_20": int(np.argmax(np.abs(C_20))),
}
(TABLES.parent / "fit_summary.json").write_text(json.dumps(summary, indent=1))

print(f"{SXS_ID}: M_f={M_F:.7f} chi_f={CHI_F:.7f} t_peak={t_peak:.4f} "
      f"dt_med={dt_med:.4f} Npts={len(t)}")
for n in range(N_MAX + 1):
    w_ = OMEGAS[n]
    print(f"  n={n}: Mf*omega = {w_.real * M_F:+.6f} {w_.imag * M_F:+.6f}i"
          f"  tau={-1.0 / (w_.imag * M_F):.3f} Mf")
print("mismatch at t0=0 by N:",
      {N: f"{coeffs_at_t0[N][1]:.3e}" for N in range(N_MAX + 1)})
print(f"best N=7 mismatch {summary['best_mismatch_N7']['value']:.3e} "
      f"at t0={summary['best_mismatch_N7']['t0']:+.2f} M")
print(f"|C| t0=0 N=7: {[round(float(x), 3) for x in np.abs(coeffs_at_t0[N_MAX][0])]}")
print(f"ratios t0=0: {[round(float(x), 2) for x in r_t0_0]}")
print(f"ratios t0=20: {[round(float(x), 2) for x in r_20]}")
print(f"offset-d test t0=0 N=7 mismatch: {M_off:.3e} "
      f"(without d: {coeffs_at_t0[N_MAX][1]:.3e})")
print(f"fundamental nonlinear t0=20: omega={fund_w} mismatch={fund_M20:.3e}")
print("saved tables/figures to", TABLES, FIGS)
