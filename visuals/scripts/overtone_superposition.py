#!/usr/bin/env python
"""Visual 2 — cumulative QNM overtone superposition at t0 = +20M.

Model (thesis Eq.20/23): h_N(t) = sum_{n=0..N} C_n exp(-i omega_n (t-t0)).
Coefficients C_n are the stage-1 joint N=7 fit at t0=20M
(coeffs_0305.csv) held FIXED; partial sums are NOT refits at each N.
Hence intermediate magnitudes overshoot wildly (huge cancelling
overtones) and collapse only at N=7 — the annotation shows both the
fixed-coefficient partial-sum mismatch (Eq.21 over [t0,90M]) and, for
comparison, the stage-1 refit-at-each-N mismatch from
mismatch_scan.csv interpolated to t0=20M. No fit is recomputed here.
Run:  python visuals/scripts/overtone_superposition.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.animation import FuncAnimation  # noqa: E402
from _ringdown_style import (setup, style_ax, source, load_h0305, load_omegas,  # noqa: E402
                             load_coeffs, mismatch, read_csv, TABLES, save_gif,
                             qa_frames, VISUALS, BG, TEXT, MUTED, OKABE, RED)

setup()
T0 = 20.0
t, h, _ = load_h0305()
omegas = load_omegas()
C = load_coeffs(T0)
tau = -1.0 / omegas.imag  # total-mass units

m = (t >= T0) & (t <= 90.0)
tt, hh = t[m], h[m]
tones = np.exp(-1j * np.outer(tt - T0, omegas)) * C[None, :]   # (nt, 8)
partial = np.cumsum(tones, axis=1)
part_mismatch = [mismatch(hh, partial[:, n], tt) for n in range(8)]
part_max = [float(np.max(np.abs(partial[:, n]))) for n in range(8)]

# refit-at-each-N mismatch (stage-1 scan) interpolated to t0=20M, for comparison
scan = read_csv(TABLES / "mismatch_scan.csv")
st0 = np.array([float(r["t0_over_M"]) for r in scan])
refit_mm = []
for n in range(8):
    col = np.array([float(r[f"mismatch_N{n}"]) for r in scan])
    refit_mm.append(float(np.exp(np.interp(T0, st0, np.log(col)))))

NFRAMES = 24  # 8 overtones x 3 sub-frames (fade-in of newest tone)

fig = plt.figure(figsize=(10, 6.2))
gs = fig.add_gridspec(2, 2, height_ratios=[1.9, 1.15], width_ratios=[1.25, 1.0],
                      hspace=0.70, wspace=0.30, left=0.075, right=0.975, top=0.84, bottom=0.11)
ax = fig.add_subplot(gs[0, :])
ax_env = fig.add_subplot(gs[1, 0])
ax_res = fig.add_subplot(gs[1, 1])
fig.suptitle("Overtones cancel hugely: only the full $N=7$ sum matches NR at $t_0=+20\\,M$",
             fontsize=15, fontweight="bold", color=TEXT, x=0.075, ha="left")

ax.plot(tt, hh.real, color="white", lw=1.1, alpha=0.85, label="NR data Re $h_{22}$")
ln_sum, = ax.plot([], [], color=RED, lw=2.6, label="partial sum $h_N$ (fixed $N{=}7$ coeffs)")
ln_new, = ax.plot([], [], color=OKABE[0], lw=1.5, ls="--", label="newest tone Re $C_n e^{-i\\omega_n(t-t_0)}$")
ax.set_xlim(T0, 90); ax.set_ylim(-0.30, 0.30)
ax.set_ylabel(r"Re $h_{22}$")
style_ax(ax, r"$h_N=\sum_{0}^{N}C_n e^{-i\omega_n(t-t_0)}$, $t_0=+20M$ (fixed $N{=}7$ coeffs)")
ax.legend(loc="upper right", framealpha=0.85, facecolor=BG)
txt = ax.text(0.36, 0.04, "", transform=ax.transAxes, fontsize=11.5, color=TEXT,
              bbox=dict(boxstyle="round,pad=0.4", fc=BG, ec=MUTED, alpha=0.92))

# envelopes of individual tones (log amplitude)
env_lines = []
for n in range(8):
    env = np.abs(C[n]) * np.exp(-(tt - T0) / tau[n])
    ln, = ax_env.plot([], [], color=OKABE[n], lw=1.6)
    env_lines.append((ln, env))
ax_env.set_xlim(T0, 90); ax_env.set_ylim(3e-4, 30)
ax_env.set_yscale("log")
ax_env.set_xlabel(r"$t-t_{\rm peak}\ [M]$")
ax_env.set_ylabel(r"$|C_n|\,e^{-(t-t_0)/\tau_n}$")
style_ax(ax_env, r"Tone envelopes: $\tau_n=-1/$Im$\,\omega_n$ (total $M$)")

ln_res, = ax_res.plot([], [], color=OKABE[0], lw=1.6)
ax_res.set_xlim(T0, 90); ax_res.set_ylim(2e-6, 3)
ax_res.set_yscale("log")
ax_res.set_xlabel(r"$t-t_{\rm peak}\ [M]$")
ax_res.set_ylabel(r"$|$NR$-h_N|$")
style_ax(ax_res, r"Residual $|$NR$-h_N|$ (log)")
source(fig)


def update(i):
    N = i // 3
    sub = i % 3
    alpha = (0.3, 0.65, 1.0)[sub]
    col = OKABE[N]
    ln_sum.set_data(tt, partial[:, N].real)  # red at all N: the sum, not the newest tone
    ln_new.set_data(tt, tones[:, N].real)
    ln_new.set_color(col)
    ln_new.set_alpha(alpha)
    for n in range(8):
        ln, env = env_lines[n]
        if n <= N:
            ln.set_data(tt, env)
            ln.set_alpha(1.0 if n == N else 0.45)
        else:
            ln.set_data([], [])
    resid = np.abs(hh - partial[:, N])
    ln_res.set_data(tt, resid)
    ln_res.set_color(col)
    off = ""
    if part_max[N] > 0.30:
        off = f"\npartial sum off-scale here: max$|h_N|$={part_max[N]:.2f}"
    txt.set_text(
        f"adding overtone $n={N}$  ($\\tau_{N}={tau[N]:.2f}M$, $|C_{N}|={abs(C[N]):.2f}$)\n"
        f"partial-sum mismatch (Eq.21) = {part_mismatch[N]:.3e}\n"
        f"refit-at-$N$ mismatch (scan)  = {refit_mm[N]:.3e}{off}")
    return ln_sum, ln_new, ln_res, txt


anim = FuncAnimation(fig, update, frames=NFRAMES, interval=140, blit=False)
qa_frames(fig, update, [0, 8, 15, 23], "overtone_superposition")
save_gif(fig, anim, VISUALS / "overtone_superposition.gif", fps=7)
