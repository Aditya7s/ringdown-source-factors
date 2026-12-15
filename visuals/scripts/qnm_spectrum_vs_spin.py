#!/usr/bin/env python
"""Visual 5 — (2,2) QNM spectrum omega_22n(a) sweeping spin a = 0 -> 0.9.

Data: visuals/data/qnm_omega_22n_vs_spin.csv generated with Stein's qnm
0.4.4 in the WSL venv (see generate_qnm_cache_wsl.py); values are
M_f * omega_22n (complex, exp(-i omega t), Im omega < 0). Frequencies
between cache spins (step 0.025) are linearly interpolated for the
animation. This script needs only numpy/matplotlib (no qnm).
Run:  python visuals/scripts/qnm_spectrum_vs_spin.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.animation import FuncAnimation  # noqa: E402
from _ringdown_style import (setup, style_ax, source, read_csv, save_gif,  # noqa: E402
                             qa_frames, VISUALS, BG, TEXT, MUTED, OKABE, YELLOW)

setup()
rows = read_csv(VISUALS / "data" / "qnm_omega_22n_vs_spin.csv")
spins = sorted({float(r["a"]) for r in rows})
grid = np.array(spins)
W = np.zeros((8, len(grid)), dtype=complex)
for r in rows:
    j = spins.index(float(r["a"]))
    W[int(r["n"]), j] = complex(float(r["Mf_omega_re"]), float(r["Mf_omega_im"]))

CHI_0305, CHI_08 = 0.6920851868170296, 0.8


def wat(a, n):
    re = np.interp(a, grid, W[n].real)
    im = np.interp(a, grid, W[n].imag)
    return complex(re, im)


NFRAMES = 36
a_frames = np.linspace(0.0, 0.9, NFRAMES)

fig = plt.figure(figsize=(10, 6.2))
gs = fig.add_gridspec(1, 2, width_ratios=[1.35, 1.0], wspace=0.26,
                      left=0.075, right=0.975, top=0.86, bottom=0.12)
ax = fig.add_subplot(gs[0, 0])
ax_tau = fig.add_subplot(gs[0, 1])
fig.suptitle("Spin stretches the spectrum: overtones fan out in damping as $a\\rightarrow0.9$",
             fontsize=14.5, fontweight="bold", color=TEXT, x=0.075, ha="left")

# --- complex plane ---
for n in range(8):
    ax.plot(W[n].real, -W[n].imag, color=OKABE[n], lw=1.0, alpha=0.35)
trail_lines = [ax.plot([], [], color=OKABE[n], lw=2.2)[0] for n in range(8)]
markers = [ax.plot([], [], "o", color=OKABE[n], ms=10, mec="white", mew=1.0, zorder=6)[0]
           for n in range(8)]
n_labels = [ax.text(0, 0, f"$n={n}$", fontsize=10.5, color=OKABE[n], fontweight="bold")
            for n in range(8)]
# static reference points for n=0 only (others lie on the same trails)
w0 = wat(CHI_0305, 0)
ax.plot([w0.real], [-w0.imag], marker="*", ms=19, color="none", mec=YELLOW, mew=2.0, zorder=7)
ax.text(w0.real - 0.015, -w0.imag + 0.15, "BBH:0305\n$a=0.6921$", color=YELLOW,
        fontsize=11, ha="right", va="bottom")
w0 = wat(CHI_08, 0)
ax.plot([w0.real], [-w0.imag], marker="D", ms=11, color="none", mec=YELLOW, mew=2.0, zorder=7)
ax.text(w0.real + 0.02, -w0.imag - 0.20, "$a=0.8$", color=YELLOW, fontsize=11)
ax.set_xlim(0.02, 0.74); ax.set_ylim(-0.28, 1.95)
ax.set_xlabel(r"Re $(M_f\omega_{22n})$")
ax.set_ylabel(r"$-\,$Im $(M_f\omega_{22n})$  $\;[=M_f/\tau_n]$")
style_ax(ax, r"Complex plane $M_f\omega_{22n}$ (Im$\,\omega<0$)")
txt_w = ax.text(0.97, 0.96, "", transform=ax.transAxes, fontsize=11.5, color=TEXT, ha="right", va="top",
                bbox=dict(boxstyle="round,pad=0.35", fc=BG, ec=MUTED, alpha=0.92))

# --- damping times ---
for n in range(8):
    ax_tau.plot(grid, -1.0 / W[n].imag, color=OKABE[n], lw=1.2, alpha=0.45)
tau_dots = [ax_tau.plot([], [], "o", color=OKABE[n], ms=8, mec="white", mew=0.8, zorder=6)[0]
            for n in range(8)]
ax_tau.axvline(CHI_0305, color=YELLOW, ls="--", lw=1.3)
ax_tau.axvline(CHI_08, color=YELLOW, ls=":", lw=1.3)
ax_tau.text(CHI_0305 - 0.02, 15.2, "0.6921", color=YELLOW, fontsize=10.5, ha="right")
ax_tau.text(CHI_08 + 0.015, 13.4, "0.8", color=YELLOW, fontsize=10.5)
ax_tau.set_xlim(0, 0.92); ax_tau.set_ylim(0, 16.5)
ax_tau.set_xlabel(r"spin $a=\chi_f$")
ax_tau.set_ylabel(r"$\tau_n/M_f=-1/$Im$(M_f\omega_{22n})$")
style_ax(ax_tau, r"Damping times $\tau_n(a)$")
cur_tau = ax_tau.axvline(0, color="white", lw=1.6)
source(fig)


def update(i):
    a = a_frames[i]
    for n in range(8):
        m = grid <= a + 1e-12
        trail_lines[n].set_data(W[n].real[m], -W[n].imag[m])
        w = wat(a, n)
        markers[n].set_data([w.real], [-w.imag])
        dx, dy = (-0.062, -0.055) if n == 5 else (0.012, 0.03)
        n_labels[n].set_position((w.real + dx, -w.imag + dy))
        tau_dots[n].set_data([a], [-1.0 / w.imag])
    cur_tau.set_xdata([a, a])
    w0 = wat(a, 0)
    txt_w.set_text(f"$a={a:.3f}$   $M_f\\omega_{{220}}={w0.real:.3f}{w0.imag:+.3f}i$   "
                   f"$\\tau_0={-1/w0.imag:.2f}M_f$   $\\tau_7={-1/wat(a,7).imag:.2f}M_f$")
    return trail_lines + markers + tau_dots + n_labels + [cur_tau, txt_w]


anim = FuncAnimation(fig, update, frames=NFRAMES, interval=125, blit=False)
qa_frames(fig, update, [0, 12, 24, 35], "qnm_spectrum_vs_spin")
save_gif(fig, anim, VISUALS / "qnm_spectrum_vs_spin.gif", fps=8)
