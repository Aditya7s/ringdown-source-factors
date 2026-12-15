#!/usr/bin/env python
"""Visual 3 — mismatch vs fit start time t0, for N = 0..7 overtones.

Data: stage-1 mismatch_scan.csv (thesis Eq.21 mismatch over [t0, +90M],
recomputed/refit at each (t0, N); see fit_summary.json).
Best point annotated: N=7, t0=-0.71M, mismatch 6.63e-07 (stage-1 scan).
Run:  python visuals/scripts/mismatch_start_time.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.animation import FuncAnimation  # noqa: E402
from _ringdown_style import (setup, style_ax, source, read_csv, TABLES, save_gif,  # noqa: E402
                             qa_frames, VISUALS, BG, TEXT, MUTED, OKABE, YELLOW)

setup()
scan = read_csv(TABLES / "mismatch_scan.csv")
t0s = np.array([float(r["t0_over_M"]) for r in scan])
mm = np.array([[float(r[f"mismatch_N{n}"]) for n in range(8)] for r in scan]).T  # (8, nt0)
best_j = int(np.argmin(mm[7]))
best_t0, best_mm = float(t0s[best_j]), float(mm[7, best_j])

NFRAMES = 36  # 16 draw-in frames + 20 cursor-sweep frames

fig = plt.figure(figsize=(10, 6.2))
gs = fig.add_gridspec(1, 2, width_ratios=[2.35, 1.0], wspace=0.26,
                      left=0.075, right=0.975, top=0.86, bottom=0.12)
ax = fig.add_subplot(gs[0, 0])
ax_side = fig.add_subplot(gs[0, 1])
fig.suptitle("Early start needs overtones; late start needs only the fundamental",
             fontsize=14.5, fontweight="bold", color=TEXT, x=0.075, ha="left")

curve_lines = []
for n in range(8):
    ln, = ax.plot([], [], color=OKABE[n], lw=2.0, label=f"$N={n}$")
    curve_lines.append(ln)
dots = []
for n in range(8):
    d, = ax.plot([], [], "o", color=OKABE[n], ms=8, mec="white", mew=1.0, zorder=6)
    dots.append(d)
ax.axvspan(-25, -2, color="white", alpha=0.04)
ax.axvline(0, color=YELLOW, ls="--", lw=1.4)
ax.text(2.2, 3.6e-7, "$t_0=0$ (peak)", color=YELLOW, fontsize=11, va="center")
ax.plot([best_t0], [best_mm], marker="*", ms=20, color=YELLOW, mec=TEXT, mew=1.0, zorder=7)
ax.annotate(f"best: $N=7$, $t_0={best_t0:+.2f}M$\nmismatch $={best_mm:.2e}$",
            xy=(best_t0, best_mm), xytext=(-9.5, 2.2e-5), color=TEXT, fontsize=11,
            arrowprops=dict(arrowstyle="->", color=TEXT, lw=1.2),
            bbox=dict(boxstyle="round,pad=0.3", fc=BG, ec=YELLOW, alpha=0.9))
ax.text(-24, 0.42, "early $t_0$: fundamental fails\n($\\mathcal{M}\\approx0.18$ at $t_0=0$, $N=0$)", color=MUTED, fontsize=11.5,
        bbox=dict(boxstyle="round,pad=0.3", fc=BG, ec="none", alpha=0.8))
ax.text(33, 1.6e-3, "late start: all $N$ converge\n(NR noise floor $\\sim10^{-3}$)", color=MUTED, fontsize=11.5)
ax.set_xlim(-25, 60); ax.set_ylim(3e-7, 2.5)
ax.set_yscale("log")
ax.set_xlabel(r"fit start time $t_0\ [M]$   (fit window $[t_0,+90M]$)")
ax.set_ylabel("mismatch  $\\mathcal{M}=1-|\\langle h_{\\rm NR}|h_N\\rangle|$  (Eq. 21)")
style_ax(ax, r"Mismatch vs $t_0$: each curve adds one overtone ($N$)")
ax.legend(loc="upper right", ncol=2, framealpha=0.85, facecolor=BG, fontsize=10)
cur = ax.axvline(-25, color="white", lw=1.6, alpha=0.8)

ax_side.axis("off")
ax_side.set_xlim(0, 10); ax_side.set_ylim(0, 10)
side_txt = ax_side.text(0.3, 9.3, "", fontsize=12, color=TEXT, va="top")
ax_side.text(0.3, 4.3,
             r"$\mathcal{M}(t_0,N)$ refit at each $(t_0,N)$" "\n"
             r"(stage-1 scan, Eq. 21)." "\n\n"
             r"At $t_0=0$: $N=0$ gives" "\n"
             r"$\mathcal{M}\approx0.18$; $N=7$ gives" "\n"
             r"$6.7\times10^{-7}$." "\n\n"
             r"Rising branch at $t_0\gtrsim30M$:" "\n"
             r"shorter, noisier NR tail —" "\n"
             r"not new physics.",
             fontsize=11, color=MUTED, va="top")
source(fig)


def interp_mm(n, tq):
    return float(np.exp(np.interp(tq, t0s, np.log(mm[n]))))


def update(i):
    if i < 16:  # draw-in: reveal curves N=0..7 left->right, two frames each
        n_cur = i // 2
        frac = 0.25 if i % 2 == 0 else 1.0
        t_rev = -25 + 85 * frac
        cur.set_visible(False)
        for d in dots:
            d.set_data([], [])
        for n in range(8):
            if n < n_cur:
                curve_lines[n].set_data(t0s, mm[n])
            elif n == n_cur:
                m = t0s <= t_rev
                curve_lines[n].set_data(t0s[m], mm[n][m])
            else:
                curve_lines[n].set_data([], [])
        side_txt.set_text(f"drawing curves…\nnow adding $N={n_cur}$")
    else:  # cursor sweep
        frac = (i - 16) / 19.0
        tq = -25 + 85 * frac
        for n in range(8):
            curve_lines[n].set_data(t0s, mm[n])
            dots[n].set_data([tq], [interp_mm(n, tq)])
        cur.set_visible(True)
        cur.set_xdata([tq, tq])
        side_txt.set_text(
            f"$t_0={tq:+.1f}M$\n\n"
            f"$N=0$ (fundamental only):\n  $\\mathcal{{M}}={interp_mm(0, tq):.2e}$\n\n"
            f"$N=3$:\n  $\\mathcal{{M}}={interp_mm(3, tq):.2e}$\n\n"
            f"$N=7$ (8 tones):\n  $\\mathcal{{M}}={interp_mm(7, tq):.2e}$")
    return curve_lines + dots + [cur, side_txt]


anim = FuncAnimation(fig, update, frames=NFRAMES, interval=125, blit=False)
qa_frames(fig, update, [3, 15, 20, 35], "mismatch_start_time")
save_gif(fig, anim, VISUALS / "mismatch_start_time.gif", fps=8)
