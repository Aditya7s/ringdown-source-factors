#!/usr/bin/env python
"""Two website GIFs: (1) BBH:0305 spectrogram, (2) horizons area theorem.

Outputs (owned by this script):
  website/assets/detector_spectrogram.gif            (80 fr, 8 fps, ~9.6 s)
  website/assets/horizons_area_theorem.gif           (80 fr, 8 fps, ~9.6 s)
  website/assets/posters/detector_spectrogram.png    (final-frame poster)
  website/assets/posters/horizons_area_theorem.png   (final-frame poster)
  visuals/media_entries.json                         (paste-ready media.json entries)

Style: scholarly paper theme matching website/css/style.css "soft paper"
(warm cream #faf6ee, ink #292420, burnt-sienna #b3502e, slate #4f6d8f),
claim-stating titles, units on every axis, source-caption convention
"Data: SXS:BBH:0305 Lev6 (SXS v3.0.0); fits: stage-1 reproduction".
The spectrogram panel itself is dark viridis inside the light figure
(a light colormap would wash out the time-frequency ridge); the figure
caption on screen states this.

Data sources (read only, nothing refit):
  data/sxs/h0305.npz                 h22, peak t = 3692.6469 M
  website/data/chirp_track.json      f_inst(t) = -(1/2pi) d(arg h22)/dt
  reproduction/.../qnm_omegas_0305.csv   omega_220 (remnant line)
  website/data/area_theorem.json     A1, A2, Ai, Af (BBH:0305 + GW250114)

Spectrogram honesty note: STFT of conj(h22) on a uniform dt=0.1M grid,
Hann window 1024 samples = 102.4M, hop 64 samples = 6.4M (93.75% overlap),
nfft=2048. A 102M window is long in time (smears the sweep near merger)
and its Hann main lobe is ~0.02/M wide in frequency, so the coloured
ridge is broad; the white curve is the exact f_inst phase track from
chirp_track.json, NOT the spectrogram ridge. Displayed power is
10*log10(P/Pmax) clipped at -28 dB. f_inst is shown only to t=+58M
(beyond that |h22| reaches the NR noise floor), as in
inspiral_merger_ringdown.py.

Run:  python visuals/scripts/make_spectrogram_horizons_gifs.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
import matplotlib  # noqa: E402
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import Circle, Rectangle  # noqa: E402
from matplotlib.animation import FuncAnimation, PillowWriter  # noqa: E402
from scipy.signal import stft  # noqa: E402
try:
    from numpy.lib.stride_tricks import sliding_window_view
except ImportError:  # very old numpy fallback
    sliding_window_view = None
from _ringdown_style import load_h0305, load_omegas, VISUALS, ROOT  # noqa: E402

ASSETS = ROOT / "website" / "assets"
POSTERS = ASSETS / "posters"
POSTERS.mkdir(parents=True, exist_ok=True)
SOURCE = "Data: SXS:BBH:0305 Lev6 (SXS v3.0.0); fits: stage-1 reproduction"

# --- soft-paper palette (website/css/style.css) ---
PAPER = "#faf6ee"
CARD = "#fffdf7"
INK = "#292420"
INK_SOFT = "#4a4238"
MUTED = "#756a5a"
CLAY = "#b3502e"
SLATE = "#4f6d8f"
SAGE = "#3f7a5e"
GRID = "#d8cfc0"


def setup_paper():
    plt.rcParams.update({
        "figure.facecolor": PAPER,
        "axes.facecolor": PAPER,
        "savefig.facecolor": PAPER,
        "text.color": INK,
        "axes.edgecolor": INK_SOFT,
        "axes.labelcolor": INK,
        "xtick.color": INK_SOFT,
        "ytick.color": INK_SOFT,
        "font.family": "DejaVu Sans",
        "font.size": 10,
        "axes.titlesize": 12,
        "axes.labelsize": 10.5,
        "xtick.labelsize": 9.5,
        "ytick.labelsize": 9.5,
    })


def style_ax(ax, title=None):
    for s in ax.spines.values():
        s.set_color(INK_SOFT)
        s.set_linewidth(1.0)
    ax.tick_params(colors=INK_SOFT, length=4)
    if title:
        ax.set_title(title, color=INK, loc="left", fontsize=12, fontweight="bold")


def footnote(fig, lines, y_top=0.095):
    """Three short source lines stacked from y_top downward (va='top')."""
    for k, ln in enumerate(lines):
        fig.text(0.07, y_top - 0.033 * k, ln, fontsize=8, color=INK_SOFT,
                 va="top")


# ======================================================================
# Data
# ======================================================================
t_rel, h22, t_peak = load_h0305()
print(f"[data] h0305 peak t_peak={t_peak:.4f} M (expect 3692.6469)")
amp_pk = float(np.abs(h22).max())

omegas = load_omegas()
w220 = omegas[0]                       # total-mass units, exp(-i w t)
F220 = float(w220.real / (2 * np.pi))  # 0.08846 /M -> labelled 0.0885/M
print(f"[data] omega_220={w220:.4f}/M  Re/2pi={F220:.5f}/M")

chirp = json.loads((ROOT / "website" / "data" / "chirp_track.json").read_text())
ct_all = np.asarray(chirp["t"]); cf_all = np.asarray(chirp["f_inst"])
sel = (ct_all >= -120.0) & (ct_all <= 58.0)   # truncate at +58M noise floor
ct, cf_raw = ct_all[sel], cf_all[sel]
# 5-point running median plotted track: removes single-sample phase-derivative
# glitches in the JSON series (largest at t=-113.0M, 0.0265 -> 0.0190/M) while
# leaving sample-time values elsewhere unchanged (<1e-5/M; verified below).
if sliding_window_view is not None:
    cf = np.median(sliding_window_view(np.pad(cf_raw, (2, 2), mode="edge"), 5), axis=1)
else:
    cf = cf_raw.copy()
print("[data] f_inst samples from chirp_track.json (plotted track):")
for tq in [-120, -100, -60, -20, 0, 20, 40, 58]:
    print(f"   t={tq:+4d}M  f_inst(raw)={np.interp(tq, ct, cf_raw):.5f}/M "
          f"f_inst(plotted)={np.interp(tq, ct, cf):.5f}/M")

areas = json.loads((ROOT / "website" / "data" / "area_theorem.json").read_text())
bbh = areas["bbh0305"]; gw = areas["gw250114"]
A1, A2 = float(bbh["A1_initial"]), float(bbh["A2_initial"])
AI, AF = float(bbh["A_initial_total"]), float(bbh["A_final"])
RATIO = float(bbh["ratio_final_over_initial"])
GW_AI, GW_AF = float(gw["A_initial_total"]), float(gw["A_final"])
GW_RATIO = float(gw["ratio_final_over_initial"])
def rad(A):
    return float(np.sqrt(A / np.pi))
r1, r2, rf = rad(A1), rad(A2), rad(AF)
print(f"[data] BBH0305 A1={A1:.3f} A2={A2:.3f} Ai={AI:.3f} Af={AF:.3f} "
      f"ratio={RATIO:.6f}  radii r1={r1:.3f}M r2={r2:.3f}M rf={rf:.3f}M")
print(f"[data] GW250114 Ai={GW_AI:.1f} Af={GW_AF:.1f} ratio={GW_RATIO:.6f} Msun^2")

setup_paper()

# ======================================================================
# 1. Spectrogram GIF
# ======================================================================
DT = 0.1
FS = 1.0 / DT                      # samples per M = 10 /M
NPERSEG, HOP, NFFT = 1024, 64, 2048
DR_DB = 28.0
tu = np.arange(-260.0, 240.0 + DT / 2, DT)
hu = np.interp(tu, t_rel, h22.real) + 1j * np.interp(tu, t_rel, h22.imag)
freqs, tt_hop, Z = stft(np.conj(hu), fs=FS, window="hann", nperseg=NPERSEG,
                        noverlap=NPERSEG - HOP, nfft=NFFT,
                        boundary=None, padded=False)
tt = tt_hop + tu[0]                # window-centre times, t_rel units
f_sel = (freqs >= 0) & (freqs <= 0.25)
t_sel = (tt >= -120.0) & (tt <= 90.0)
P = (np.abs(Z) ** 2)[f_sel][:, t_sel]
tt_d, f_d = tt[t_sel], freqs[f_sel]
Pdb = 10 * np.log10(P / P.max() + 1e-12)
Pdb = np.clip(Pdb, -DR_DB, 0.0)
df_bin = float(f_d[1] - f_d[0]); hop_M = HOP * DT
print(f"[spec] window={NPERSEG*DT:.1f}M hop={hop_M:.1f}M df_bin={df_bin:.5f}/M "
      f"cols={len(tt_d)} rows={len(f_d)} Pmax={P.max():.4g}")

# ridge check (printed for the report; white track itself is exact JSON data)
for tq in [-100, -60, -20, 0, 20, 40]:
    j = int(np.argmin(np.abs(tt_d - tq)))
    mm = (f_d >= 0.005) & (f_d <= 0.2)
    ridge = float(f_d[mm][np.argmax(P[mm, j])])
    print(f"   ridge t={tq:+4d}M centre={tt_d[j]:+.1f}M ridge_f={ridge:.4f} "
          f"f_inst={np.interp(tq, ct, cf):.4f}")

N_SPEC = 80
ctrl_f = np.array([0.0, 0.28, 0.42, 0.58, 0.78, 1.0])
ctrl_t = np.array([-120.0, -30.0, 0.0, 18.0, 48.0, 90.0])
t_frames = np.interp(np.linspace(0, 1, N_SPEC), ctrl_f, ctrl_t)

fig = plt.figure(figsize=(6.4, 4.8))
fig.text(0.07, 0.985, "Chirp sweeps up, ringdown locks onto one tone",
         fontsize=15, fontweight="bold", color=INK, ha="left", va="top")
fig.text(0.07, 0.932,
         r"Spectrogram of SXS:BBH:0305 $h_{22}$ $\cdot$ merger at $t=0$",
         fontsize=10.5, color=INK_SOFT, va="top")
ax = fig.add_axes([0.115, 0.24, 0.755, 0.62])
ax.set_facecolor("#440154")
im = ax.imshow(Pdb, extent=[tt_d[0] - hop_M / 2, tt_d[-1] + hop_M / 2,
                            f_d[0] - df_bin / 2, f_d[-1] + df_bin / 2],
               origin="lower", aspect="auto", cmap="viridis",
               vmin=-DR_DB, vmax=0.0, interpolation="bilinear", zorder=1)
# noise-floor region (revealed with the data)
ax.add_patch(Rectangle((58, 0), 32, 0.25, fc="white", ec="none", alpha=0.16, zorder=2))
ax.axvline(58, color="white", ls=":", lw=1.4, zorder=3)
ax.axhline(F220, color="#F0E442", ls="--", lw=1.5, zorder=3)
ax.axvline(0, color="#FF8A75", ls="--", lw=1.5, zorder=3)
# instantaneous-frequency track: dark underlay + white line (exact JSON values)
ln_f_dark, = ax.plot([], [], color="#0E1626", lw=4.2, zorder=5, solid_capstyle="round")
ln_f, = ax.plot([], [], color="white", lw=2.0, zorder=6, solid_capstyle="round")
dot_f, = ax.plot([], [], "o", ms=8, mfc="white", mec="#0E1626", mew=1.4, zorder=7)
# reveal patch (paper colour) + playhead
reveal = Rectangle((-120, 0), 0, 0.25, fc=PAPER, ec="none", zorder=10)
ax.add_patch(reveal)
ph_dark, = ax.plot([], [], color=INK, lw=4.5, zorder=11)
ph_main, = ax.plot([], [], color="#F0E442", lw=2.2, zorder=12)

ax.set_xlim(-120, 90); ax.set_ylim(0, 0.25)
ax.set_xticks([-120, -90, -60, -30, 0, 30, 60, 90])
ax.set_yticks([0, 0.05, 0.10, 0.15, 0.20, 0.25])
ax.set_xlabel(r"Time from merger peak, $t-t_{\rm peak}$ [$M$]  (total-mass units)")
ax.set_ylabel(r"Frequency $f$ [$1/M$]  (total-mass units)")
style_ax(ax, None)
for s in ax.spines.values():
    s.set_color(INK); s.set_linewidth(1.2)

ax.text(3, 0.175, "merger  $t=0$", fontsize=9.5, color=INK, va="center",
        bbox=dict(boxstyle="round,pad=0.3", fc=CARD, ec=INK_SOFT, alpha=0.95), zorder=13)
ax.text(88, F220 + 0.012, f"remnant (2,2,0):  Re $\\omega_{{220}}/2\\pi$={F220:.4f}/M",
        fontsize=9.5, color=INK, ha="right", va="bottom",
        bbox=dict(boxstyle="round,pad=0.3", fc=CARD, ec=INK_SOFT, alpha=0.95), zorder=13)
ax.text(88, 0.243, "t $\\geq$ +58M: $f_{inst}$ stops\n$|h_{22}|$ at NR noise floor",
        fontsize=9, color="white", ha="right", va="top",
        bbox=dict(boxstyle="round,pad=0.35", fc=INK, ec="none", alpha=0.88), zorder=13)
ax.text(-117, 0.145, "white: $f_{inst}(t)$ (phase track)",
        fontsize=9, color=INK, va="bottom",
        bbox=dict(boxstyle="round,pad=0.3", fc=CARD, ec=INK_SOFT, alpha=0.95), zorder=13)
readout = ax.text(0.015, 0.965, "", transform=ax.transAxes, fontsize=9.5,
                  color=INK, va="top", fontweight="bold",
                  bbox=dict(boxstyle="round,pad=0.35", fc=CARD, ec=INK_SOFT, alpha=0.97),
                  zorder=14)

cax = fig.add_axes([0.888, 0.24, 0.024, 0.62])
cb = fig.colorbar(im, cax=cax, ticks=[-28, -21, -14, -7, 0])
cb.set_label("STFT power\n[dB rel. peak]", fontsize=9.5)
cb.ax.tick_params(labelsize=9)
cb.outline.set_edgecolor(INK_SOFT)

footnote(fig, [
    SOURCE,
    "Dark viridis panel (contrast): STFT power of conj($h_{22}$), Hann 102.4M window, 6.4M hop.",
    "White curve: $f_{inst}$ from chirp_track.json (median de-glitched), to +58M only. | $G=c=1$",
])


def phase_of(tc):
    if tc < -15:
        return "INSPIRAL"
    if tc < 12:
        return "MERGER"
    if tc <= 58:
        return "RINGDOWN"
    return "NOISE FLOOR"


def update_spec(i):
    tc = float(t_frames[i])
    m = (ct >= -120) & (ct <= min(tc, 58.0))
    ln_f_dark.set_data(ct[m], cf[m]); ln_f.set_data(ct[m], cf[m])
    if -120 <= tc <= 58:
        fv = float(np.interp(tc, ct, cf))
        dot_f.set_data([tc], [fv])
        txt_f = f"f={fv:.4f}/M"
    elif tc > 58:
        dot_f.set_data([], []); txt_f = "f=-- (stopped)"
    else:
        dot_f.set_data([], []); txt_f = f"f={cf[0]:.4f}/M"
    reveal.set_x(tc); reveal.set_width(max(0.0, 90.0 - tc))
    for ln in (ph_dark, ph_main):
        ln.set_data([tc, tc], [0, 0.25])
    readout.set_text(f"$t={{{tc:+.0f}}}$M  |  {txt_f}  |  {phase_of(tc)}")
    return [ln_f_dark, ln_f, dot_f, reveal, ph_dark, ph_main, readout]


anim_spec = FuncAnimation(fig, update_spec, frames=N_SPEC, interval=125, blit=False)
gif_spec = ASSETS / "detector_spectrogram.gif"
anim_spec.save(str(gif_spec), writer=PillowWriter(fps=8))
POSTER_SPEC = N_SPEC - 1   # final frame: complete reveal is the static fallback
update_spec(POSTER_SPEC)
poster_spec = POSTERS / "detector_spectrogram.png"
fig.savefig(poster_spec, dpi=100)
plt.close(fig)
print(f"[spec] saved {gif_spec.name} ({gif_spec.stat().st_size/1e6:.2f} MB) "
      f"poster frame {POSTER_SPEC}/{N_SPEC-1} t={t_frames[-1]:+.0f}M -> {poster_spec.name}")

# ======================================================================
# 2. Horizons area-theorem GIF
# ======================================================================
N_HOR = 80
u_frames = np.linspace(0, 1, N_HOR)
SPIRAL_END, MERGE_END = 0.58, 0.74


def prog_pos(u):
    """Centres of the two progenitors at phase u (schematic orbit)."""
    p = min(max(u / SPIRAL_END, 0.0), 1.0)
    s = min(max((u - SPIRAL_END) / (MERGE_END - SPIRAL_END), 0.0), 1.0)
    theta = 0.7 + 2 * np.pi * (2.25 * p ** 1.35 + 0.35 * s)
    sep = (9.6 + (4.55 - 9.6) * p ** 1.6) if s == 0 else (4.55 + (2.6 - 4.55) * s)
    c = np.array([np.cos(theta), np.sin(theta)]) * (sep / 2)
    return c, -c


def smooth01(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


fig2 = plt.figure(figsize=(6.4, 4.8))
fig2.text(0.065, 0.985, f"Horizons merge and area grows: $A_f = {RATIO:.3f}\\,A_i$",
          fontsize=14, fontweight="bold", color=INK, ha="left", va="top")
fig2.text(0.065, 0.93,
          "SXS:BBH:0305 — Hawking area theorem check ($A_f > A_i$)",
          fontsize=10.5, color=INK_SOFT, va="top")
gs = fig2.add_gridspec(1, 2, width_ratios=[1.12, 1.0], wspace=0.30,
                       left=0.065, right=0.975, top=0.84, bottom=0.245)
ax_orb = fig2.add_subplot(gs[0, 0])
gs_r = gs[0, 1].subgridspec(2, 1, height_ratios=[1.3, 1.0], hspace=0.62)
ax_bar = fig2.add_subplot(gs_r[0, 0])
ax_gw = fig2.add_subplot(gs_r[1, 0])

# --- orbit panel (no trails: spiral motion is clear frame-to-frame, and
#     trail rings otherwise clutter the settled-remnant frame) ---
rem_circ = Circle((0, 0), rf, fc=INK, ec=INK, lw=1.4, alpha=0.0, zorder=2)
ax_orb.add_patch(rem_circ)
c1_circ = Circle((0, 0), r1, fc=SLATE, ec=INK, lw=1.2, alpha=1.0, zorder=3)
c2_circ = Circle((0, 0), r2, fc=CLAY, ec=INK, lw=1.2, alpha=1.0, zorder=3)
ax_orb.add_patch(c1_circ); ax_orb.add_patch(c2_circ)
ring1 = Circle((0, 0), rf, fill=False, ec=SAGE, lw=1.6, alpha=0.0, zorder=4)
ring2 = Circle((0, 0), rf, fill=False, ec=SAGE, lw=1.6, alpha=0.0, zorder=4)
ax_orb.add_patch(ring1); ax_orb.add_patch(ring2)
lab1 = ax_orb.text(0, 0, f"A1\n{A1:.2f} $M^2$", fontsize=9.5, color="white",
                   ha="center", va="center", fontweight="bold", zorder=5)
lab2 = ax_orb.text(0, 0, f"A2\n{A2:.2f} $M^2$", fontsize=9.5, color="white",
                   ha="center", va="center", fontweight="bold", zorder=5)
labf = ax_orb.text(0, 0, f"REMNANT\n$A_f$={AF:.2f} $M^2$", fontsize=10,
                   color="white", ha="center", va="center", fontweight="bold",
                   alpha=0.0, zorder=5)
phase_txt = ax_orb.text(0.02, 0.97, "", transform=ax_orb.transAxes, fontsize=10,
                        color=INK, va="top", fontweight="bold",
                        bbox=dict(boxstyle="round,pad=0.35", fc=CARD, ec=INK_SOFT, alpha=0.97))
ax_orb.set_xlim(-7.6, 7.6); ax_orb.set_ylim(-7.6, 7.6)
ax_orb.set_aspect("equal")
ax_orb.set_xticks([]); ax_orb.set_yticks([])
ax_orb.set_xlabel("Schematic orbital plane\n($r=\\sqrt{A/\\pi}$; separation compressed)",
                  fontsize=9)
style_ax(ax_orb, "Horizon disks, drawn to area scale")

# --- BBH:0305 stacked bars ---
ax_bar.set_facecolor(CARD)
# faint full-length outlines (targets)
ax_bar.barh(1, AI, height=0.5, fc="none", ec=MUTED, lw=1.0, alpha=0.7)
ax_bar.barh(0, AF, height=0.5, fc="none", ec=MUTED, lw=1.0, alpha=0.7)
b_a1 = ax_bar.barh(1, 0, height=0.5, fc=SLATE, ec=INK, lw=0.8)[0]
b_a2 = ax_bar.barh(1, 0, height=0.5, left=A1, fc=CLAY, ec=INK, lw=0.8)[0]
b_af = ax_bar.barh(0, 0, height=0.5, fc=SAGE, ec=INK, lw=0.8)[0]
t_a1 = ax_bar.text(0, 1, "", fontsize=9, color="white", va="center", fontweight="bold")
t_a2 = ax_bar.text(0, 1, "", fontsize=9.5, color="white", va="center", ha="center",
                   fontweight="bold")
t_a2v = ax_bar.text(0, 1, "", fontsize=9.5, color=INK, va="center", fontweight="bold")
t_af = ax_bar.text(0, 0, "", fontsize=9.5, color="white", va="center", fontweight="bold")
ax_bar.text(0.7, 1.42, f"initial  $A_i$={AI:.2f} $M^2$", fontsize=10, color=INK)
ax_bar.text(0.7, 0.42, f"final  $A_f$={AF:.2f} $M^2$", fontsize=10, color=INK)
ratio_txt = ax_bar.text(AF - 0.8, 0, f"$A_f/A_i$ x{RATIO:.3f}", fontsize=10.5,
                        color="white", va="center", ha="right", fontweight="bold",
                        alpha=0.0)
ax_bar.set_xlim(0, 46); ax_bar.set_ylim(-0.55, 1.75)
ax_bar.set_yticks([])
ax_bar.set_xlabel(r"Area $A$ [$M^2$] ($M=1$ initial total mass)", fontsize=9.5)
ax_bar.grid(axis="x", color=GRID, lw=0.7); ax_bar.set_axisbelow(True)
style_ax(ax_bar, "BBH:0305 areas")

# --- GW250114 inset bars (own units) ---
ax_gw.set_facecolor(CARD)
ax_gw.barh(1, GW_AI, height=0.5, fc="none", ec=MUTED, lw=1.0, alpha=0.7)
ax_gw.barh(0, GW_AF, height=0.5, fc="none", ec=MUTED, lw=1.0, alpha=0.7)
g_ai = ax_gw.barh(1, 0, height=0.5, fc=SLATE, ec=INK, lw=0.8)[0]
g_af = ax_gw.barh(0, 0, height=0.5, fc=SAGE, ec=INK, lw=0.8)[0]
t_gai = ax_gw.text(0, 1, "", fontsize=9, color="white", va="center", fontweight="bold")
t_gaf = ax_gw.text(0, 0, "", fontsize=9, color="white", va="center", fontweight="bold")
ax_gw.text(4000, 1.42, "initial  $A_i$", fontsize=9.5, color=INK)
ax_gw.text(4000, 0.42, "final  $A_f$", fontsize=9.5, color=INK)
gw_ratio = ax_gw.text(GW_AF - 4000, 0, f"x{GW_RATIO:.3f}", fontsize=10.5,
                      color="white", va="center", ha="right", fontweight="bold",
                      alpha=0.0)
ax_gw.set_xlim(0, 195000); ax_gw.set_ylim(-0.55, 1.75)
ax_gw.set_yticks([])
ax_gw.set_xticks([0, 50000, 100000, 150000])
ax_gw.set_xticklabels(["0", "50", "100", "150"])
ax_gw.set_xlabel(r"$A$ [$10^3\,M_\odot^2$] (baseline $\chi_i=0$)", fontsize=9.5)
ax_gw.grid(axis="x", color=GRID, lw=0.7); ax_gw.set_axisbelow(True)
style_ax(ax_gw, "GW250114 (observed)")

footnote(fig2, [
    "Data: SXS:BBH:0305 Lev6 (SXS v3.0.0); areas: isolated-Kerr estimates via area_theorem.json",
    "Not measured Horizons.h5 apparent-horizon areas.  Disk radii $r=\\sqrt{A/\\pi}$; orbit schematic.",
    "GW250114 inset: $A_i$=108,865, $A_f$=171,248 $M_{\\odot}^2$, baseline $\\chi_i$=0.  |  $G=c=1$",
])


def update_hor(i):
    u = float(u_frames[i])
    c_a, c_b = prog_pos(u)
    pa = 1.0 - smooth01((u - 0.62) / 0.12)
    ra = smooth01((u - 0.60) / 0.14)
    c1_circ.set_center(c_a); c2_circ.set_center(c_b)
    c1_circ.set_alpha(pa); c2_circ.set_alpha(pa)
    rem_circ.set_alpha(ra)
    lab1.set_position(c_a); lab2.set_position(c_b)
    lab1.set_alpha(pa); lab2.set_alpha(pa)
    labf.set_alpha(ra)
    # schematic settling rings after merger
    p2 = min(max((u - MERGE_END) / 0.26, 0.0), 1.0)
    ring1.set_radius(rf + 2.0 * p2); ring1.set_alpha(0.55 * (1 - p2) if p2 > 0 else 0.0)
    p3 = min(max((p2 - 0.35) / 0.65, 0.0), 1.0)
    ring2.set_radius(rf + 1.5 * p3); ring2.set_alpha(0.45 * (1 - p3) if p3 > 0 else 0.0)
    if u < SPIRAL_END:
        phase_txt.set_text("Inspiral — two horizons orbit")
    elif u < MERGE_END:
        phase_txt.set_text("Merger — common horizon forms")
    else:
        phase_txt.set_text("Remnant — one larger horizon")
    # bars
    gi = smooth01(u / 0.28); gf = smooth01((u - SPIRAL_END) / 0.22)
    b_a1.set_width(A1 * gi)
    b_a2.set_width(A2 * gi); b_a2.set_x(A1 * gi)
    b_af.set_width(AF * gf)
    t_a1.set_x(1.0); t_a1.set_text(f"A1 {A1:.2f}" if gi > 0.85 else "")
    t_a2.set_x(A1 * gi + A2 * gi / 2); t_a2.set_text("A2" if gi > 0.7 else "")
    t_a2v.set_x(AI * gi + 0.8); t_a2v.set_text(f"A2={A2:.2f}" if gi > 0.85 else "")
    t_af.set_x(1.2); t_af.set_text(f"$A_f$ {AF:.2f}" if gf > 0.5 else "")
    ratio_txt.set_alpha(smooth01((u - 0.80) / 0.08))
    gai = smooth01((u - 0.62) / 0.22); gaf = smooth01((u - 0.72) / 0.22)
    g_ai.set_width(GW_AI * gai); g_af.set_width(GW_AF * gaf)
    t_gai.set_x(5000); t_gai.set_text("108,865" if gai > 0.65 else "")
    t_gaf.set_x(5000); t_gaf.set_text("171,248" if gaf > 0.65 else "")
    gw_ratio.set_alpha(smooth01((u - 0.90) / 0.08))
    return [rem_circ, c1_circ, c2_circ, ring1, ring2,
            lab1, lab2, labf, phase_txt, b_a1, b_a2, b_af, t_a1, t_a2, t_a2v, t_af,
            ratio_txt, g_ai, g_af, t_gai, t_gaf, gw_ratio]


anim_hor = FuncAnimation(fig2, update_hor, frames=N_HOR, interval=125, blit=False)
gif_hor = ASSETS / "horizons_area_theorem.gif"
anim_hor.save(str(gif_hor), writer=PillowWriter(fps=8))
POSTER_HOR = N_HOR - 1
update_hor(POSTER_HOR)
poster_hor = POSTERS / "horizons_area_theorem.png"
fig2.savefig(poster_hor, dpi=100)
plt.close(fig2)
print(f"[hor] saved {gif_hor.name} ({gif_hor.stat().st_size/1e6:.2f} MB) "
      f"poster frame {POSTER_HOR}/{N_HOR-1} -> {poster_hor.name}")

# ======================================================================
# media_entries.json (paste-ready media.json entries)
# ======================================================================
f58 = float(np.interp(58, ct, cf))
entries = [
    {
        "title": "Spectrogram: chirp sweeps up, ringdown locks onto one tone",
        "src": "assets/detector_spectrogram.gif",
        "caption": (
            "Time-frequency spectrogram of SXS:BBH:0305 h22 from t=-120M to +90M: "
            "the power sweeps from f~0.016/M up to the remnant (2,2,0) tone at "
            "Re omega_220/2pi=0.0885/M, where the white instantaneous-frequency "
            "track settles after merger at t=0; the track stops at +58M, where "
            "|h_22| reaches the NR noise floor."
        ),
        "details": (
            "Data: SXS:BBH:0305 Lev6 (SXS v3.0.0); fits: stage-1 reproduction. The "
            "panel is an STFT of conj(h22) interpolated onto a uniform dt=0.1M grid "
            "(so positive frequency is f_inst = -(1/2pi) d(arg h22)/dt in the SXS "
            "phase convention), Hann window 1024 samples = 102.4M, hop 64 samples = "
            "6.4M (93.75% overlap), nfft=2048, power shown as 10*log10(P/Pmax) "
            "clipped 28 dB below the peak, frequency axis 0-0.25/M in total-mass "
            "units. The long window is needed to resolve frequencies down to "
            "0.016/M at all, but it smears time by +-51M and broadens the ridge "
            "by ~0.02/M (Hann main lobe), so the coloured ridge is a broad band "
            "especially near merger; the white curve is not that ridge but the "
            "exact f_inst track from website/data/chirp_track.json (unwrapped-phase "
            "Savitzky-Golay derivative, with a 5-point running median applied to the "
            "plotted curve to remove single-sample glitches such as the 0.0265/M "
            "spike at t=-113M; values at sample times elsewhere are unchanged), "
            f"truncated at +58M where f_inst={f58:.4f}/M "
            "and |h22| reaches the NR noise floor. The dashed line is the remnant "
            "(2,2,0) mode from qnm_omegas_0305.csv (M_f omega_220=0.5291-0.0811i, "
            "M_f=0.9520M, Re omega_220/2pi=0.0885/M); merger is the |h22| peak "
            "(|h22|=0.389) at t=0. Poster PNG is the final (complete-reveal) frame."
        ),
        "kind": "animation",
    },
    {
        "title": "Horizon area theorem: the remnant horizon is larger",
        "src": "assets/horizons_area_theorem.gif",
        "caption": (
            f"The two BBH:0305 horizon areas A1={A1:.2f}M^2 and A2={A2:.2f}M^2 "
            f"(total Ai={AI:.2f}M^2) merge into a remnant of Af={AF:.2f}M^2, "
            f"ratio Af/Ai={RATIO:.3f}x, consistent with Hawking's area theorem; "
            f"the inset shows the same growth for GW250114 "
            f"(108,865 -> 171,248 Msun^2, x{GW_RATIO:.3f})."
        ),
        "details": (
            "Areas are isolated-Kerr estimates A=4pi(r_+^2+a^2)m^2 evaluated per "
            "black hole from the SXS:BBH:0305 Lev6 metadata (initial mass fractions "
            "0.5498/0.4502, chi_z=+0.33/-0.44; remnant M_f=0.9520M, chi_f=0.6921), "
            "as tabulated in website/data/area_theorem.json (Ai=24.437M^2, "
            "Af=39.222M^2, ratio 1.605x). They are analytic initial-data estimates, "
            "NOT apparent-horizon areas measured from Horizons.h5 in the "
            "simulation, so Af>Ai is a consistency check of Hawking's area theorem "
            "for this estimate, not a measurement. Disks are drawn to area scale "
            "(r=sqrt(A/pi): 2.17M, 1.75M -> 3.53M) but orbital separations are "
            "compressed and the merger crossfade is schematic. GW250114 inset: "
            "m1=33.6, m2=32.2, M_f=62.7 Msun, chi_f=0.68, areas in geometric "
            "Msun^2 with baseline chi_i=0 because the component spins are unknown "
            "(sensitivity case |chi_i|=0.25 gives Ai=107,137 Msun^2, ratio 1.598x), "
            "also analytic estimates rather than measured horizon areas. "
            "Poster PNG is the final (settled-remnant) frame."
        ),
        "kind": "animation",
    },
]
out_entries = VISUALS / "media_entries.json"
out_entries.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + "\n",
                       encoding="utf-8")
print(f"[media] wrote {out_entries} ({len(entries)} entries)")
print("[done] spectrogram + horizons GIFs, posters, media_entries.json")
