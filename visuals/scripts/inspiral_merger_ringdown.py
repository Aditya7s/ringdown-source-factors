#!/usr/bin/env python
"""Visual 1 — inspiral -> merger -> ringdown story animation for SXS:BBH:0305 (2,2).

Reads data/sxs/h0305.npz (stage-1 extraction) and qnm_omegas_0305.csv only.
Peak |h22| defines t=0. Instantaneous frequency: omega_inst = -d/dt arg(h22)
(SXS convention h22 ~ |h| exp(i phi), phi decreasing), smoothed on a uniform
resample; the dashed line is Re(omega_220) = 0.5558/M (total-mass units).
Run:  python visuals/scripts/inspiral_merger_ringdown.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from scipy.signal import savgol_filter  # noqa: E402
from matplotlib.animation import FuncAnimation  # noqa: E402
from _ringdown_style import (setup, style_ax, source, load_h0305, load_omegas,  # noqa: E402
                             save_gif, qa_frames, VISUALS, BG, PANEL, TEXT, MUTED,
                             CYAN, ORANGE, PURPLE, YELLOW, RED)

setup()
t, h, t_peak = load_h0305()
omegas = load_omegas()
amp = np.abs(h)
w220_re = omegas[0].real  # 0.5558 /M_total

# instantaneous frequency on uniform grid (t >= -1000 M)
tu = np.arange(-1000.0, 58.0, 0.5)  # stop at +58M: beyond this |h22| hits the NR noise floor
phase = np.unwrap(np.angle(h))
win = (t >= -1100) & (t <= 100)
omega_raw = -np.gradient(phase[win], t[win])
omega_u = np.interp(tu, t[win], omega_raw)
omega_smooth = savgol_filter(omega_u, 31, 3)

# frame -> cursor time mapping (piecewise: linger on merger/ringdown)
NFRAMES = 44
ctrl_f = np.array([0.0, 0.15, 0.45, 0.65, 0.82, 0.88, 1.0])
ctrl_t = np.array([-3660.0, -600.0, -120.0, -15.0, 0.0, 12.0, 90.0])
t_frames = np.interp(np.linspace(0, 1, NFRAMES), ctrl_f, ctrl_t)

fig = fig = None
import matplotlib.pyplot as plt  # noqa: E402
fig = plt.figure(figsize=(10, 6.2))
gs = fig.add_gridspec(2, 2, height_ratios=[1.35, 2.0], width_ratios=[1.55, 1.0],
                      hspace=0.50, wspace=0.30, left=0.085, right=0.975, top=0.88, bottom=0.11)
ax_full = fig.add_subplot(gs[0, :])
ax_zoom = fig.add_subplot(gs[1, 0])
ax_freq = fig.add_subplot(gs[1, 1])
fig.suptitle("Chirp $\\rightarrow$ merger peak $\\rightarrow$ Kerr ringdown — one (2,2) waveform",
             fontsize=15, fontweight="bold", color=TEXT, x=0.085, ha="left")

# --- full amplitude (context + reveal) ---
ax_full.plot(t, amp, color=CYAN, lw=0.9, alpha=0.30)
ln_full, = ax_full.plot([], [], color=CYAN, lw=1.6)
ax_full.axvline(0, color=RED, ls="--", lw=1.2)
ax_full.axvspan(-25, 90, color="white", alpha=0.06)
ax_full.annotate(f"peak $|h_{{22}}|={amp.max():.3f}$ at $t=0$", xy=(0, amp.max()),
                 xytext=(-260, -28), textcoords="offset points", color=TEXT, fontsize=11,
                 arrowprops=dict(arrowstyle="->", color=TEXT, lw=1.2))
ax_full.set_xlim(-3700, 160); ax_full.set_ylim(0, 0.44)
ax_full.set_ylabel(r"$|h_{22}|$ (total-mass units)")
style_ax(ax_full, r"Full waveform: 15 orbits in the slow rise at left")
cur_full = ax_full.axvline(-3660, color=YELLOW, lw=2)
txt_full = ax_full.text(0.015, 0.86, "", transform=ax_full.transAxes, ha="left",
                        fontsize=12, color=YELLOW, fontweight="bold",
                        bbox=dict(boxstyle="round,pad=0.35", fc=BG, ec=YELLOW, alpha=0.9))

# --- zoomed real part ---
ax_zoom.plot(t, h.real, color=ORANGE, lw=0.9, alpha=0.28)
ax_zoom.plot(t, amp, color=MUTED, lw=0.8, alpha=0.5)
ax_zoom.plot(t, -amp, color=MUTED, lw=0.8, alpha=0.5)
ln_zoom, = ax_zoom.plot([], [], color=ORANGE, lw=1.8)
ax_zoom.axvline(0, color=RED, ls="--", lw=1.2)
ax_zoom.set_xlim(-250, 95); ax_zoom.set_ylim(-0.46, 0.46)
ax_zoom.set_xlabel(r"$t-t_{\rm peak}\ [M]$"); ax_zoom.set_ylabel(r"Re $h_{22}$,  $\pm|h_{22}|$ envelope")
style_ax(ax_zoom, r"Zoom: chirp, then ring at fixed $\omega_{220}$")
cur_zoom = ax_zoom.axvline(-3660, color=YELLOW, lw=2)

# --- instantaneous frequency ---
ax_freq.plot(tu, omega_smooth, color=PURPLE, lw=0.9, alpha=0.30)
ln_freq, = ax_freq.plot([], [], color=PURPLE, lw=2.0)
ax_freq.axhline(w220_re, color=YELLOW, ls="--", lw=1.4)
ax_freq.text(0.03, w220_re + 0.02, r"Re $\omega_{220}=0.556/M$", color=YELLOW, fontsize=11,
             transform=ax_freq.get_yaxis_transform())
ax_freq.axvline(0, color=RED, ls="--", lw=1.2)
ax_freq.set_xlim(-600, 58); ax_freq.set_ylim(0, 0.68)
ax_freq.set_xlabel(r"$t-t_{\rm peak}\ [M]$"); ax_freq.set_ylabel(r"$\omega_{\rm inst}=-d\arg h_{22}/dt\ [1/M]$")
style_ax(ax_freq, r"$\omega_{\rm inst}$ locks to Re $\omega_{220}$")
cur_freq = ax_freq.axvline(-3660, color=YELLOW, lw=2)
source(fig)


def phase_label(tc):
    if tc < -20:
        return "INSPIRAL — amplitude & frequency chirp upward"
    if tc < 3:
        return "MERGER — peak $|h_{22}|$ at $t=0$"
    return "RINGDOWN — damped Kerr QNM $e^{-i\\omega_{220}t}$"


def update(i):
    tc = t_frames[i]
    m = t <= tc
    ln_full.set_data(t[m], amp[m])
    ln_zoom.set_data(t[m], h.real[m])
    mf = tu <= tc
    ln_freq.set_data(tu[mf], omega_smooth[mf])
    for ln in (cur_full, cur_zoom, cur_freq):
        ln.set_xdata([tc, tc])
    txt_full.set_text(f"$t-t_{{\\rm peak}}={tc:+.0f}\\,M$   {phase_label(tc)}")
    if tc < -250:
        txt_full.set_text(f"$t-t_{{\\rm peak}}={tc:+.0f}\\,M$   INSPIRAL (zoom & frequency panels start at $t\\geq-600\\,M$)")
    return ln_full, ln_zoom, ln_freq, cur_full, cur_zoom, cur_freq, txt_full


anim = FuncAnimation(fig, update, frames=NFRAMES, interval=125, blit=False)
qa_frames(fig, update, [0, 14, 30, 43], "inspiral_merger_ringdown")
save_gif(fig, anim, VISUALS / "inspiral_merger_ringdown.gif", fps=8)
