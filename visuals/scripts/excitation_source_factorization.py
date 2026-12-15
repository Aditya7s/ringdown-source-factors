#!/usr/bin/env python
"""Visual 4 — excitation/source factorisation C = E x T (thesis Eq.24), a=0.6921.

|C_n| ratios: stage-1 joint N=7 fit at t0=0 (coeffs_0305.csv).
|E_n| : MST excitation factors, Oshita normalisation (EO columns),
         a=0.6920851868170296 rows of excitation_factors_mathematica.csv.
|T_n| = |C_n|/|E_n|.  Every series is normalised to its n=0 value, so
C_ratio(n) = E_ratio(n) * T_ratio(n) exactly (by construction here).
Run:  python visuals/scripts/excitation_source_factorization.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.animation import FuncAnimation  # noqa: E402
from _ringdown_style import (setup, style_ax, source, load_coeffs, read_csv,  # noqa: E402
                             MATH_RESULTS, save_gif, qa_frames, VISUALS, BG,
                             TEXT, MUTED, CYAN, ORANGE, GREEN, YELLOW)

setup()
CHI = 0.6920851868170296
C = np.abs(load_coeffs(0.0))
exc = [r for r in read_csv(MATH_RESULTS / "excitation_factors_mathematica.csv")
       if abs(float(r["a"]) - CHI) < 1e-12]
exc.sort(key=lambda r: int(r["n"]))
E = np.array([float(r["abs_EO"]) for r in exc])
T = C / E
Cr, Er, Tr = C / C[0], E / E[0], T / T[0]
print("|C| ratio:", np.round(Cr, 3))
print("|E| ratio (Oshita):", np.round(Er, 3))
print("|T| ratio:", np.round(Tr, 3))

series = [(Cr, ORANGE, r"$|C_n|/|C_0|$  NR fit ($t_0=0$)"),
          (Er, CYAN, r"$|E_n|/|E_0|$  Kerr-only (MST, Oshita norm.)"),
          (Tr, GREEN, r"$|T_n|/|T_0|$  source (merger-specific)")]
NFRAMES = 24  # 8 overtones x 3 sub-frames (bars grow)

fig = plt.figure(figsize=(10, 6.2))
gs = fig.add_gridspec(1, 2, width_ratios=[2.5, 1.0], wspace=0.24,
                      left=0.075, right=0.975, top=0.86, bottom=0.12)
ax = fig.add_subplot(gs[0, 0])
ax_side = fig.add_subplot(gs[0, 1])
fig.suptitle("The overtone hierarchy is mostly universal: $|T_n|$ stays flat while $|E_n|$ grows $\\times 25$",
             fontsize=14.5, fontweight="bold", color=TEXT, x=0.075, ha="left")

ns = np.arange(8)
width = 0.26
bars = []
for k, (vals, col, lab) in enumerate(series):
    b = ax.bar(ns + (k - 1) * width, np.zeros(8), width=width, color=col,
               edgecolor="white", linewidth=0.4, label=lab)
    bars.append(b)
ax.set_xticks(ns)
ax.set_xticklabels([f"$n={n}$" for n in ns])
ax.set_xlim(-0.6, 7.6); ax.set_ylim(0.07, 80)
ax.set_yscale("log")
ax.set_xlabel("overtone $n$  ($(l,m)=(2,2)$)")
ax.set_ylabel(r"ratio to $n=0$  (log scale)")
style_ax(ax, r"$|C_{22n}|$, $|E_{22n}|$, $|T_{22n}|$ at $a=0.6921$ — each normalised to $n=0$")
ax.legend(loc="upper left", framealpha=0.9, facecolor=BG, fontsize=10)
ax.axhline(1.0, color="white", ls=":", lw=1.0)
# annotations (revealed only once the bars they point at exist)
def _ann(text, xy, xytext, col):
    return ax.annotate(text, xy=xy, xytext=xytext, color=col, fontsize=12,
                       fontweight="bold",
                       arrowprops=dict(arrowstyle="->", color=col, lw=1.4),
                       bbox=dict(boxstyle="round,pad=0.3", fc=BG, ec=col, alpha=0.9))
ann_Tflat = _ann(r"$T$: 1.00 $\rightarrow$ 1.49 by $n=4$", (4 - width, Tr[4]), (0.7, 13), GREEN)
ann_Tdrop = _ann(r"$T$ drops to 0.20 at $n=7$", (7 - width, Tr[7]), (3.1, 0.10), GREEN)
ann_Cpeak = _ann(r"$C$ peaks at $n=4$ ($\times34.6$)", (4 + width, Cr[4]), (4.7, 58), ORANGE)
annotations = [(ann_Tflat, 4), (ann_Cpeak, 4), (ann_Tdrop, 7)]
val_texts = []
for k, (vals, col, lab) in enumerate(series):
    for n in range(8):
        val_texts.append((k, n, ax.text(n + (k - 1) * width, vals[n] * 1.22,
                                        f"{vals[n]:.1f}" if vals[n] >= 10 else f"{vals[n]:.2f}",
                                        ha="center", va="bottom", fontsize=9.5, color=col)))

ax_side.axis("off")
ax_side.set_xlim(0, 10); ax_side.set_ylim(0, 10)
ax_side.text(0.3, 9.6, r"$C_{22n}=E_{22n}\times T_{22n}$",
             fontsize=14.5, color=TEXT, fontweight="bold", va="top")
ax_side.text(0.3, 8.95, "(thesis Eq. 24)", fontsize=11.5, color=MUTED, va="top")
side_txt = ax_side.text(0.3, 8.05, "", fontsize=11.5, color=TEXT, va="top")
ax_side.text(0.3, 3.6,
             "$E_{22n}$: Kerr-only excitation\n"
             "factor (MST scattering;\n"
             "depends only on remnant\n"
             "$(M_f,\\chi_f)$).\n\n"
             "$T_{22n}$: source factor — how\n"
             "the merger plunge populates\n"
             "each tone (binary-specific).\n\n"
             "$C_n$: fitted NR amplitude\n"
             "at $t_0=0$, $a=0.6921$.",
             fontsize=11, color=MUTED, va="top")
source(fig)

NFRAMES_TXT = ("$C$: fit amplitudes (orange)\n$E$: universal Kerr factors (blue)\n"
               "$T=C/E$: what's left (green)\n\n")


def update(i):
    n_cur = i // 3
    grow = (0.3, 0.7, 1.0)[i % 3]
    for k, (vals, col, lab) in enumerate(series):
        heights = np.where(ns <= n_cur, vals, 0.0)
        if n_cur >= 0:
            heights = heights.copy()
            heights[n_cur] = vals[n_cur] * (grow if grow < 1 else 1.0)
            if grow < 1:
                heights[:n_cur] = vals[:n_cur]
        for rect, hv in zip(bars[k].patches, heights):
            rect.set_height(max(hv, 0.0))
    for (k, n, tx) in val_texts:
        tx.set_visible(n <= n_cur and (i % 3 == 2 or n < n_cur))
    for ann, n_req in annotations:
        ann.set_visible(n_cur >= n_req)
    side_txt.set_text(NFRAMES_TXT +
                      f"revealed through $n={n_cur}$:\n"
                      f"$|T|/|T_0|$ so far: {Tr[n_cur]:.2f} (at this $n$)\n"
                      f"range so far: [{Tr[:n_cur+1].min():.2f}, {Tr[:n_cur+1].max():.2f}]")
    return [b for bb in bars for b in bb.patches] + [tx for _, _, tx in val_texts] + [side_txt]


anim = FuncAnimation(fig, update, frames=NFRAMES, interval=140, blit=False)
qa_frames(fig, update, [0, 11, 17, 23], "excitation_source_factorization")
save_gif(fig, anim, VISUALS / "excitation_source_factorization.gif", fps=7)
