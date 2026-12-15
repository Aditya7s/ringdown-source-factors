#!/usr/bin/env python
"""
Stage 3.3/3.4 — Quadratic (second-order) QNM test on SXS:BBH:0305.

Cheung, Berti, Baibhav & Cotesta (2023), arXiv:2310.04489, and
Mitman et al. (2022), arXiv:2208.07380 / Cheung et al. arXiv:2208.07374,
showed that second-order perturbation theory predicts additional
damped-sinusoid contributions to the (2,2) ringdown at frequencies
  omega_quad = omega_a + omega_b
for pairs of linear QNMs (a, b) — dominantly (220)x(220) in h22.
Giesler et al. (2024), arXiv:2411.11269, extended the overtone program
to include such second-order modes and studied start-time stability.

Test here: refit the stage-1 SXS:BBH:0305 (2,2) waveform with the linear
N=7 overtone model PLUS one quadratic column exp(-i * 2*omega_220 * (t-t0))
(omega_220 from the stage-1 qnm table, total-mass units), at several
start times t0. Report mismatch with/without the quadratic mode and the
fitted quadratic amplitude relative to the fundamental. This is a
minimal linear-least-squares version of the Cheung/Giesler extraction —
see EXPLANATION.md for what their full pipelines add (simultaneous
linear+nonlinear fits over >500 sims, amplitude predictions from
second-order perturbation theory, start-time stability studies).

Pure numpy/scipy: runs on Windows Python. Data: data/sxs/h0305.npz and
stage-1 qnm_omegas_0305.csv (remnant M_f=0.9520329, chi_f=0.6920852).
"""
import csv
import json
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.linalg import lstsq

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
DATA = ROOT / "data" / "sxs" / "h0305.npz"
OMEGA_CSV = (ROOT / "reproduction" / "01_thesis_python_mathematica"
             / "results" / "tables" / "qnm_omegas_0305.csv")
OUT = HERE / "results"
FIGS = OUT / "figures"
OUT.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)

_trapz = getattr(np, "trapezoid", None) or np.trapz

omegas = []
with open(OMEGA_CSV, newline="") as f:
    for row in csv.DictReader(f):
        omegas.append(complex(float(row["omega_total_mass_re"]),
                              float(row["omega_total_mass_im"])))
omegas = np.array(omegas)  # n=0..7, total-mass units

d = np.load(DATA)
t_abs, h22_abs = d["t"], d["h22"]
t_peak = float(t_abs[np.argmax(np.abs(h22_abs))])
t = t_abs - t_peak
h22 = h22_abs

omega_quad = 2 * omegas[0]          # (220) x (220) quadratic mode
omega_quad2 = omegas[0] + omegas[1]  # (220) x (221), subdominant check


def mismatch(h_nr, h_mod, t_seg):
    num = _trapz(h_nr * np.conj(h_mod), x=t_seg)
    n1 = np.sqrt(np.real(_trapz(h_nr * np.conj(h_nr), x=t_seg)))
    n2 = np.sqrt(np.real(_trapz(h_mod * np.conj(h_mod), x=t_seg)))
    return 1.0 - float(np.real(num) / (n1 * n2))


def fit(t0, extra_omegas=(), N=7, tmax=90.0):
    m = (t >= t0) & (t <= tmax)
    t_seg, h_seg = t[m], h22[m]
    cols = list(omegas[: N + 1]) + list(extra_omegas)
    A = np.exp(-1j * np.outer(t_seg - t0, np.array(cols)))
    C, *_ = lstsq(A, h_seg)
    return C, mismatch(h_seg, A @ C, t_seg), (t_seg, h_seg, A @ C)


rows = []
for t0 in [-10.0, -5.0, 0.0, 10.0, 20.0]:
    C_lin, M_lin, _ = fit(t0)
    C_q, M_q, _ = fit(t0, extra_omegas=[omega_quad])
    C_q2, M_q2, _ = fit(t0, extra_omegas=[omega_quad, omega_quad2])
    rows.append({
        "t0_over_M": t0,
        "mismatch_linear_N7": M_lin,
        "mismatch_plus_quad220x220": M_q,
        "mismatch_plus_two_quadratics": M_q2,
        "abs_A_quad_ratio_to_C0": float(abs(C_q[-1]) / abs(C_q[0])),
        "A_quad_re": float(C_q[-1].real), "A_quad_im": float(C_q[-1].imag),
        "quad_freq_re_over_Mf": float((omega_quad * 0.9520329397043087).real),
        "quad_freq_im_over_Mf": float((omega_quad * 0.9520329397043087).imag),
    })
    print(f"t0={t0:+.0f}M linear={M_lin:.3e} +quad={M_q:.3e} "
          f"+2quad={M_q2:.3e} |A_quad/C0|={rows[-1]['abs_A_quad_ratio_to_C0']:.4f}")

with open(OUT / "quadratic_fit_0305.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
(OUT / "quadratic_summary.json").write_text(json.dumps({
    "omega_220_total_mass": {"re": float(omegas[0].real),
                             "im": float(omegas[0].imag)},
    "omega_quad_220x220_total_mass": {"re": float(omega_quad.real),
                                      "im": float(omega_quad.imag)},
    "rows": rows}, indent=1))

plt.rcParams.update({"figure.dpi": 120, "font.size": 10})
fig, ax = plt.subplots(figsize=(8, 4.5))
t0s = [r["t0_over_M"] for r in rows]
ax.plot(t0s, [r["mismatch_linear_N7"] for r in rows], "o-",
        label="linear N=7")
ax.plot(t0s, [r["mismatch_plus_quad220x220"] for r in rows], "s-",
        label="linear N=7 + (220)x(220) quadratic")
ax.plot(t0s, [r["mismatch_plus_two_quadratics"] for r in rows], "^-",
        label="+ (220)x(221) too")
ax.set_yscale("log"); ax.set_xlabel(r"start time $t_0$ [M]")
ax.set_ylabel("mismatch"); ax.legend(fontsize=8)
ax.set_title("Quadratic QNM test on SXS:BBH:0305 (2,2): does 2$\\omega_{220}$ help?")
ax.grid(alpha=0.3, which="both")
fig.tight_layout()
fig.savefig(FIGS / "quadratic_mismatch.png"); plt.close(fig)

# waveform comparison at t0=0
_, _, (t_seg, h_seg, hm_lin) = fit(0.0)
_, _, (_, _, hm_q) = fit(0.0, extra_omegas=[omega_quad])
fig, axs = plt.subplots(2, 1, figsize=(8, 5), sharex=True)
axs[0].plot(t_seg, h_seg.real, "k.", ms=2, label="NR data")
axs[0].plot(t_seg, hm_lin.real, "r-", lw=1, label="linear N=7")
axs[0].plot(t_seg, hm_q.real, "b--", lw=1, label="+ quadratic 220x220")
axs[0].set_ylabel(r"Re $h_{22}$"); axs[0].legend(fontsize=8)
axs[0].set_title("SXS:BBH:0305 fit at t0=0 with/without quadratic mode")
axs[1].plot(t_seg, np.abs(h_seg - hm_lin), "r-", lw=0.8, label="|resid| linear")
axs[1].plot(t_seg, np.abs(h_seg - hm_q), "b--", lw=0.8, label="|resid| +quad")
axs[1].set_ylabel("|residual|"); axs[1].set_xlabel(r"$t-t_{\rm peak}$ [M]")
axs[1].legend(fontsize=8)
fig.tight_layout()
fig.savefig(FIGS / "quadratic_waveform_t0_0.png"); plt.close(fig)
print("saved", OUT / "quadratic_fit_0305.csv")
