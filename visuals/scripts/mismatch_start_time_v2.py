#!/usr/bin/env python
"""Visual 3 v2 — mismatch vs fit start time t0, memory-removed data.

Regeneration of visuals/mismatch_start_time.gif (original script
mismatch_start_time.py, left untouched) on the corrected scan: SXS v3
h22 with gravitational-wave memory removed. The raw-v3 scan is shown
only in the final frame as faint dashed grey (N=0 and N=7) to teach
the memory effect (docs/03b-mismatch-numerics.md).

Outputs (this script writes only these):
  visuals/mismatch_start_time.gif                    (OVERWRITE, v2 content)
  website/assets/mismatch_start_time.gif             (identical copy)
  website/assets/posters/mismatch_start_time.png     (final frame, Pillow)
  visuals/frames_mismatch_v2/frame_*.png             (QA stills)

Data (no invented numbers):
  reproduction/.../results/investigation/mismatch_scan_nomemory_v3.csv
      t0 = -25..60 M (50 pts), mismatch for N=0..7, window [t0, 90M]
  reproduction/.../results/investigation/mismatch_scan_raw_v3.csv
      same grid; raw v3 with memory (final-frame comparison only)
  Memory offset 1.18e-4 (raw - nomemory, constant for t > 60M): docs/03b §3.

Design / pacing (factorization-v2 lessons: larger canvas, holds, declutter):
  * Canvas 13x8 in @150 dpi = 1950x1200 px; dark ink-navy Okabe-Ito
    palette imported from _ringdown_style.py (BG/PANEL/TEXT/MUTED/OKABE).
    No side panel, no cursor sweep. One annotation at a time; fonts
    >=14 pt (ticks 15, labels 17, narration 16.5, in-plot boxes 15.5).
  * Curves build ONE tone-count at a time (N=0->7): each draws in over
    2 frames x130 ms, then HOLDS 650 ms with a one-line narration.
    Previous curves dim; a progress strip (dots 0..7) tracks the build
    and hides for the synthesis frames.
  * Synthesis: (a) minimum annotation — star at the true scan minimum
    of the N=7 nomemory curve (2.88e-7 at t0=13.2M; 3.3e-7 at t0=0);
    (b) late-time annotation — plateau to t0~30M then shallow rise to
    ~2e-5 at 60M (residual NR systematics, Giesler turnover regime);
    (c) final frame — raw v3 dashed grey curves + memory note.
  * Pacing math (assembled with Pillow per-frame durations, as in
    factorization v2; holds are single long-duration frames):
      intro 1200 ms + 8 x (2x130 ms draw + 650 ms hold)
      + minimum 1200 ms + late 1400 ms + final 1800 ms
      = 1200 + 7280 + 4400 = 12880 ms (~12.9 s), 28 unique frames.
    Equivalent to ~8 fps playback of the same reveal/hold structure.

Run:  C:\\Python314\\python.exe visuals\\scripts\\mismatch_start_time_v2.py
"""
import hashlib
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402
from _ringdown_style import BG, PANEL, GRID, TEXT, MUTED, OKABE, YELLOW, VISUALS, ROOT, read_csv  # noqa: E402

INV = ROOT / "reproduction" / "01_thesis_python_mathematica" / "results" / "investigation"
NOMEM_CSV = INV / "mismatch_scan_nomemory_v3.csv"
RAW_CSV = INV / "mismatch_scan_raw_v3.csv"
GIF_VISUALS = VISUALS / "mismatch_start_time.gif"
GIF_WEBSITE = ROOT / "website" / "assets" / "mismatch_start_time.gif"
POSTER = ROOT / "website" / "assets" / "posters" / "mismatch_start_time.png"
QA_DIR = VISUALS / "frames_mismatch_v2"

FIGSIZE = (13, 8)
DPI = 150  # -> 1950 x 1200 px per frame

# --- data, exactly as scanned (docs/03b) ---
def load_scan(path):
    rows = read_csv(path)
    t = np.array([float(r["t0_over_M"]) for r in rows])
    mm = np.array([[float(r[f"mismatch_N{n}"]) for n in range(8)] for r in rows]).T
    return t, mm

t0s, mm = load_scan(NOMEM_CSV)
t_raw, mm_raw = load_scan(RAW_CSV)
assert len(t0s) == 50 and mm.shape == (8, 50)
assert np.allclose(t0s, t_raw) and t0s[0] == -25.0 and t0s[-1] == 60.0

best_j = int(np.argmin(mm[7]))
best_t0, best_mm = float(t0s[best_j]), float(mm[7, best_j])


def interp_mm(arr, n, tq):
    return float(np.exp(np.interp(tq, t0s, np.log(arr[n]))))


def fmt_mm(v):
    e = int(np.floor(np.log10(v)))
    return rf"${v / 10**e:.1f}\times10^{{{e}}}$"


def fmt_mm_inner(v):
    """fmt_mm without the surrounding $...$ (for embedding in one math span)."""
    e = int(np.floor(np.log10(v)))
    return rf"{v / 10**e:.1f}\times10^{{{e}}}"


val0 = {n: interp_mm(mm, n, 0.0) for n in range(8)}
print(f"nomemory N=7 minimum {best_mm:.3e} at t0={best_t0:.2f}M; "
      f"at t0=0: N=0 {val0[0]:.3e}, N=7 {val0[7]:.3e}")
print(f"at t0=60: nomemory N=7 {mm[7, -1]:.3e}, raw N=7 {mm_raw[7, -1]:.3e} "
      f"(ratio {mm_raw[7, -1] / mm[7, -1]:.1f}x)")

plt.rcParams.update({
    "figure.facecolor": BG,
    "axes.facecolor": PANEL,
    "savefig.facecolor": BG,
    "text.color": TEXT,
    "axes.edgecolor": MUTED,
    "axes.labelcolor": TEXT,
    "xtick.color": TEXT,
    "ytick.color": TEXT,
    "axes.grid": True,
    "grid.color": GRID,
    "grid.alpha": 0.35,
    "grid.linewidth": 0.6,
    "font.family": "DejaVu Sans",
    "font.size": 12,
})

fig = plt.figure(figsize=FIGSIZE, dpi=DPI)
fig.patch.set_facecolor(BG)

# --- title block ---
fig.text(0.085, 0.955, "With memory removed, eight tones fit from the peak",
         fontsize=26, fontweight="bold", color=TEXT, va="center", ha="left")
fig.text(0.085, 0.910,
         r"the fundamental suffices late  ·  "
         r"$\mathcal{M}=1-|\langle h_{\rm NR}|h_N\rangle|$ over $[t_0,\,90M]$",
         fontsize=17.5, color=MUTED, va="center", ha="left")
narration_txt = fig.text(0.085, 0.852, "", fontsize=16.5, style="italic",
                         color=TEXT, va="center", ha="left")
takeaway_txt = fig.text(
    0.085, 0.852,
    r"Memory removed: the $\sim10^{-3}$ raw rise collapses to $\sim2\times10^{-5}$ at $60M$.",
    fontsize=18.5, fontweight="bold", color=TEXT, va="center", ha="left",
    visible=False)

# --- progress strip on the narration row: dots 0..7 ---
ax_prog = fig.add_axes([0.795, 0.820, 0.185, 0.060])
ax_prog.set_facecolor("none")
ax_prog.axis("off")
ax_prog.set_xlim(-0.6, 7.6)
ax_prog.set_ylim(-0.88, 1.45)
prog_dots = ax_prog.scatter(range(8), np.ones(8) * 0.45, s=170, zorder=5)
prog_labels = [ax_prog.text(n, -0.62, str(n), fontsize=11.5, color=MUTED,
                            ha="center", va="center") for n in range(8)]

# --- main axes ---
ax = fig.add_axes([0.085, 0.175, 0.895, 0.605])
ax.set_facecolor(PANEL)
for s in ax.spines.values():
    s.set_color(MUTED)
ax.tick_params(colors=TEXT, labelsize=15)

late_shade = ax.axvspan(30, 61, facecolor="white", alpha=0.05,
                        edgecolor="none", zorder=0)
late_shade.set_visible(False)
peak_line = ax.axvline(0, color=YELLOW, ls="--", lw=1.4, zorder=1)
peak_label = ax.text(1.2, 0.95, r"$t_0=0$ peak", color=YELLOW, fontsize=14.5,
                     va="center", ha="left", zorder=5)

curve_lines = []
for n in range(8):
    ln, = ax.plot([], [], color=OKABE[n], lw=2.4, zorder=3)
    curve_lines.append(ln)
tip_dot, = ax.plot([], [], "o", color="white", ms=11, mec=BG, mew=1.4, zorder=7)
peak_dot, = ax.plot([], [], "o", color="white", ms=10, mec=BG, mew=1.4, zorder=7)

# raw v3 comparison (final frame only): N=0 and N=7, faint dashed grey
raw_lines = []
for n in (0, 7):
    rl, = ax.plot([], [], color=MUTED, lw=2.4, ls=(0, (5, 3)), alpha=0.55, zorder=2)
    raw_lines.append(rl)
raw_label = ax.text(59, 2.4e-3, "raw v3 (with memory)", fontsize=14.5,
                    color=MUTED, style="italic", ha="right", va="center",
                    zorder=6, visible=False)

ax.set_xlim(-26, 61)
ax.set_ylim(1.2e-7, 2.2)
ax.set_yscale("log")
ax.set_xticks([-25, -10, 0, 10, 20, 30, 40, 50, 60])
ax.set_yticks([1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1])
ax.set_yticklabels([r"$10^{-6}$", r"$10^{-5}$", r"$10^{-4}$", r"$10^{-3}$",
                    r"$10^{-2}$", r"$10^{-1}$", "1"], fontsize=14.5)
ax.set_xlabel(r"fit start time $t_0\ [M]$   (window $[t_0,\,90M]$, refit at each $t_0$)",
              fontsize=16.5)
ax.set_ylabel(r"mismatch $\mathcal{M}=1-|\langle h_{\rm NR}|h_N\rangle|$",
              fontsize=17)

legend = ax.legend(curve_lines, [rf"$N={n}$" for n in range(8)],
                   loc="upper right", bbox_to_anchor=(0.995, 0.995), ncol=2,
                   fontsize=14, framealpha=0.92, facecolor=BG,
                   edgecolor=MUTED, handlelength=2.2, labelspacing=0.35)
legend.get_frame().set_linewidth(1.0)
legend.set_visible(False)

# --- minimum star + annotation ---
star, = ax.plot([best_t0], [best_mm], marker="*", ms=27, color=YELLOW,
                mec=TEXT, mew=1.2, zorder=8)
star.set_visible(False)
min_ann = ax.annotate(
    f"minimum $N=7$: {fmt_mm(best_mm)} at $t_0\\approx{best_t0:.0f}M$\n"
    f"({fmt_mm(val0[7])} already at $t_0=0$)",
    xy=(best_t0, best_mm), xytext=(19, 1.6e-5),
    fontsize=15.5, fontweight="bold", color=TEXT, ha="center", va="center",
    zorder=8, arrowprops=dict(arrowstyle="->", color=YELLOW, lw=1.8),
    bbox=dict(boxstyle="round,pad=0.35", fc=BG, ec=YELLOW, alpha=0.94))
min_ann.set_visible(False)

# --- late-time annotation ---
late_ann = ax.annotate(
    "Plateau to $t_0\\approx30M$, then a shallow\n"
    "rise to $\\sim2\\times10^{-5}$ at $60M$ — residual\n"
    "NR systematics (Giesler turnover regime;\n"
    "also in v2), not new physics",
    xy=(56, 2.6e-5), xytext=(40, 1.4e-3),
    fontsize=15, fontweight="bold", color=TEXT, ha="center", va="center",
    zorder=8, arrowprops=dict(arrowstyle="->", color=TEXT, lw=1.6),
    bbox=dict(boxstyle="round,pad=0.35", fc=BG, ec=MUTED, alpha=0.94))
late_ann.set_visible(False)

# --- memory note (final frame) ---
mem_ann = ax.annotate(
    "In raw v3 (dashed grey), a\n"
    "constant memory offset\n"
    "($1.2\\times10^{-4}$) drives this\n"
    "rise to $\\sim10^{-3}$ by $60M$ —\n"
    "removed here (docs/03b)",
    xy=(49, 3e-4), xytext=(24, 0.18),
    fontsize=14.5, fontweight="bold", color=TEXT, ha="center", va="center",
    zorder=8, arrowprops=dict(arrowstyle="->", color=MUTED, lw=1.6),
    bbox=dict(boxstyle="round,pad=0.35", fc=BG, ec=MUTED, alpha=0.94))
mem_ann.set_visible(False)

# --- intro overlay (inside the axes, before any curve appears) ---
intro_items = [
    ax.text(0.5, 0.74, r"$\mathcal{M}=1-|\langle h_{\rm NR}|h_N\rangle|$",
            transform=ax.transAxes, fontsize=36, fontweight="bold", color=TEXT,
            ha="center", va="center", zorder=8),
    ax.text(0.5, 0.58, "SXS v3 $h_{22}$ with gravitational-wave memory removed",
            transform=ax.transAxes, fontsize=20, color="#56B4E9",
            ha="center", va="center", zorder=8),
    ax.text(0.5, 0.45, "Each curve refits $N{+}1$ tones at every start time $t_0$",
            transform=ax.transAxes, fontsize=20, color=TEXT,
            ha="center", va="center", zorder=8),
    ax.text(0.5, 0.34, "N = 0 fundamental only  →  N = 7 eight tones",
            transform=ax.transAxes, fontsize=20, color=MUTED,
            ha="center", va="center", zorder=8),
    ax.text(0.5, 0.19, "Adding one tone-count at a time — watch the early starts improve.",
            transform=ax.transAxes, fontsize=18.5, style="italic", color=MUTED,
            ha="center", va="center", zorder=8),
]

# --- source caption ---
fig.text(0.085, 0.020,
         "Data: SXS:BBH:0305 v3.0.0 Lev6, memory removed (docs/03b) · "
         "mismatch_scan_nomemory_v3.csv  |  G=c=1, t in M",
         fontsize=12.5, color=MUTED, ha="left", va="center")


def narration_hold(n):
    if n == 0:
        return (rf"$N=0$ fundamental only — $\mathcal{{M}}(0)={fmt_mm_inner(val0[0])}$ "
                rf"at the peak; late, it suffices.")
    if n == 1:
        return rf"$N=1$ — first overtone: $\mathcal{{M}}(0)={fmt_mm_inner(val0[1])}$."
    if n == 2:
        return rf"$N=2$ — early starts improve; late starts barely change."
    if n == 3:
        return r"$N=3$ — by $t_0\approx10M$ the higher tones have decayed."
    if n == 4:
        return r"$N=4$ — the near-peak drop continues; the tail barely moves."
    if n == 5:
        return r"$N=5$ — late-start curves are already converged."
    if n == 6:
        return r"$N=6$ — only the first few $M$ after the peak still improve."
    return rf"$N=7$ eight tones — $\mathcal{{M}}(0)={fmt_mm_inner(val0[7])}$ at the peak."


NARR_MIN = r"Minimum reached from the peak onward — about $3\times10^{-7}$."
NARR_LATE = r"After $30M$: a shallow residual rise — systematics, not new physics."


def update(phase, n_cur=-1, frac=1.0):
    is_final = phase == "final"
    is_synth = phase in ("minimum", "late", "final")
    for n in range(8):
        ln = curve_lines[n]
        if phase == "intro" or n > n_cur:
            ln.set_data([], [])
            ln.set_alpha(0.0)
        elif is_synth:
            ln.set_data(t0s, mm[n])
            ln.set_alpha(0.95)
            ln.set_linewidth(2.6)
        elif n < n_cur:
            ln.set_data(t0s, mm[n])
            ln.set_alpha(0.45)
            ln.set_linewidth(2.0)
        else:  # active curve, growing or holding
            ln.set_alpha(1.0)
            ln.set_linewidth(3.4)
            if phase == "grow":
                t_rev = -25 + 85 * frac
                m = t0s <= t_rev
                tt = np.append(t0s[m], t_rev)
                vv = np.append(mm[n][m], np.exp(np.interp(t_rev, t0s, np.log(mm[n]))))
                ln.set_data(tt, vv)
            else:
                ln.set_data(t0s, mm[n])

    # active-curve tip (grow) and t0=0 point (hold)
    if phase == "grow":
        t_rev = -25 + 85 * frac
        tip_dot.set_data([t_rev], [interp_mm(mm, n_cur, t_rev)])
        tip_dot.set_color(OKABE[n_cur])
        peak_dot.set_data([], [])
    elif phase == "hold":
        tip_dot.set_data([], [])
        peak_dot.set_data([0.0], [val0[n_cur]])
        peak_dot.set_color(OKABE[n_cur])
    else:
        tip_dot.set_data([], [])
        peak_dot.set_data([], [])

    for rl in raw_lines:
        rl.set_visible(is_final)
    for rl, n in zip(raw_lines, (0, 7)):
        if is_final:
            rl.set_data(t0s, mm_raw[n])
    raw_label.set_visible(is_final)
    peak_line.set_visible(phase != "intro")
    peak_label.set_visible(phase != "intro")
    legend.set_visible(phase != "intro")
    star.set_visible(phase in ("minimum", "late", "final"))
    min_ann.set_visible(phase in ("minimum", "final"))
    late_ann.set_visible(phase == "late")
    mem_ann.set_visible(is_final)
    late_shade.set_visible(phase in ("late", "final"))
    for it in intro_items:
        it.set_visible(phase == "intro")

    narration_txt.set_visible(phase in ("grow", "hold", "minimum", "late"))
    if phase == "grow":
        narration_txt.set_text(rf"Adding $N={n_cur}$ …")
    elif phase == "hold":
        narration_txt.set_text(narration_hold(n_cur))
    elif phase == "minimum":
        narration_txt.set_text(NARR_MIN)
    elif phase == "late":
        narration_txt.set_text(NARR_LATE)
    takeaway_txt.set_visible(is_final)

    ax_prog.set_visible(phase in ("intro", "grow", "hold"))
    sizes, faces, edges, lws = [], [], [], []
    for n in range(8):
        if phase in ("grow", "hold") and n < n_cur:
            sizes.append(170); faces.append(TEXT); edges.append(TEXT); lws.append(1.0)
        elif phase in ("grow", "hold") and n == n_cur:
            sizes.append(330); faces.append(OKABE[n]); edges.append("white"); lws.append(1.6)
        else:
            sizes.append(170); faces.append("none"); edges.append(MUTED); lws.append(1.4)
    prog_dots.set_sizes(sizes)
    prog_dots.set_facecolors(faces)
    prog_dots.set_edgecolors(edges)
    prog_dots.set_linewidths(lws)
    for lab, n in zip(prog_labels, range(8)):
        cur = phase in ("grow", "hold") and n == n_cur
        done = phase in ("grow", "hold") and n < n_cur
        lab.set_color(TEXT if (cur or done) else MUTED)
        lab.set_fontweight("bold" if cur else "normal")


# --- frame plan: (phase, n_cur, frac, duration_ms, qa_name or None) ---
INTRO_MS, DRAW_MS, HOLD_MS = 1200, 130, 650
MIN_MS, LATE_MS, FINAL_MS = 1200, 1400, 1800

plan = [("intro", -1, 0.0, INTRO_MS, "frame_00_intro.png")]
for n in range(8):
    for frac in (0.35, 0.75):
        qa = "frame_02_n3_grow.png" if (n == 3 and frac == 0.75) else None
        plan.append(("grow", n, frac, DRAW_MS, qa))
    qa = {0: "frame_01_n0_hold.png", 4: "frame_03_n4_hold.png",
          7: "frame_04_n7_hold.png"}.get(n)
    plan.append(("hold", n, 1.0, HOLD_MS, qa))
plan.append(("minimum", 8, 1.0, MIN_MS, "frame_05_minimum.png"))
plan.append(("late", 8, 1.0, LATE_MS, "frame_06_late.png"))
plan.append(("final", 8, 1.0, FINAL_MS, "frame_07_final.png"))

total_ms = sum(p[3] for p in plan)
print(f"unique frames: {len(plan)}  total duration: {total_ms} ms ({total_ms/1000:.2f} s)  "
      f"canvas: {FIGSIZE[0]*DPI}x{FIGSIZE[1]*DPI}px")

QA_DIR.mkdir(parents=True, exist_ok=True)
rgb_frames, durations = [], []
final_img = None
for idx, (phase, n_cur, frac, dur_ms, qa_name) in enumerate(plan):
    update(phase, n_cur, frac)
    fig.canvas.draw()
    w, h = fig.canvas.get_width_height()
    buf = np.asarray(fig.canvas.buffer_rgba()).copy()
    img = Image.fromarray(buf[:, :, :3].copy(), mode="RGB")
    assert img.size == (w, h)
    rgb_frames.append(img)
    durations.append(dur_ms)
    if phase == "final":
        final_img = img
    if qa_name:
        out = QA_DIR / qa_name
        img.save(out)
        print(f" QA frame {idx}: {out} ({phase}, n={n_cur}, {dur_ms} ms)")

plt.close(fig)
assert final_img is not None


def save_gif(path, colors):
    pal = [im.quantize(colors=colors, method=Image.MEDIANCUT) for im in rgb_frames]
    pal[0].save(str(path), save_all=True, append_images=pal[1:],
                duration=durations, loop=0, optimize=True, disposal=2)
    return path.stat().st_size


GIF_VISUALS.parent.mkdir(parents=True, exist_ok=True)
GIF_WEBSITE.parent.mkdir(parents=True, exist_ok=True)
POSTER.parent.mkdir(parents=True, exist_ok=True)
size = 0
for colors in (256, 192, 128, 96):
    size = save_gif(GIF_VISUALS, colors)
    print(f"saved {GIF_VISUALS}  palette={colors}  ({size/1e6:.2f} MB)")
    if size < 7_500_000:
        break
shutil.copy2(GIF_VISUALS, GIF_WEBSITE)
h1 = hashlib.sha256(GIF_VISUALS.read_bytes()).hexdigest()
h2 = hashlib.sha256(GIF_WEBSITE.read_bytes()).hexdigest()
assert h1 == h2, "website copy differs from visuals copy"
print(f"copy  {GIF_WEBSITE}  ({GIF_WEBSITE.stat().st_size/1e6:.2f} MB, sha256 match: {h1 == h2})")

final_img.save(POSTER)
print(f"poster {POSTER}  ({POSTER.stat().st_size/1e6:.2f} MB, {final_img.size})")
print(f"pacing: {len(plan)} unique frames, durations={sorted(set(durations))} ms, "
      f"total={total_ms/1000:.2f} s (intro {INTRO_MS} + 8x(2x{DRAW_MS} draw + hold {HOLD_MS}) "
      f"+ minimum {MIN_MS} + late {LATE_MS} + final {FINAL_MS})")

# --- verify by reopening ---
with Image.open(GIF_VISUALS) as im:
    n_frames = getattr(im, "n_frames", 1)
    durs = []
    for i in range(n_frames):
        im.seek(i)
        durs.append(im.info.get("duration", 0))
    print(f"verify: n_frames={n_frames} size={im.size} durations_ms={durs} "
          f"sum={sum(durs)} ms filesize={GIF_VISUALS.stat().st_size/1e6:.2f} MB")
    assert n_frames == len(plan)
    assert abs(sum(durs) - total_ms) <= 10 * n_frames
    assert im.size[0] >= 1200
    assert GIF_VISUALS.stat().st_size < 8_000_000
with Image.open(POSTER) as im:
    print(f"verify poster: size={im.size} mode={im.mode}")
    assert im.size == (1950, 1200)
print("OK")
