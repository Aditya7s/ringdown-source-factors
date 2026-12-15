#!/usr/bin/env python
"""Visual — excitation/source factorisation C = E x T, slow/clean v2.

Regeneration of visuals/excitation_source_factorization.gif (24 frames @7fps,
~3.4 s) as a slower, larger, decluttered animation for enlarged lightbox
viewing. The original script (excitation_source_factorization.py) is left
untouched; this file writes new outputs only:

  website/assets/excitation_source_factorization_slow.gif   (primary, <6 MB)
  visuals/excitation_source_factorization_slow.gif          (provenance copy)
  visuals/frames_factor_v2/frame_*.png                      (QA stills)

Data (no invented numbers): website/data/factorization.json — C/E/T ratios
to n=0 for n=0..7 at a=0.6921, t0=0 (stage-1 fit). T = C/E by construction.

Design / pacing (the point of v2):
  * Canvas 13x8 in @150 dpi = 1950x1200 px per frame; dark ink-navy theme
    matching the original visuals; Okabe-Ito C=#E69F00, E=#56B4E9, T=#009E73.
  * No legend box and no side panel: series are defined on an intro frame,
    labelled C/E/T directly inside the n=0 bars, and keep a fixed
    left-to-right order (C, E, T) in every group.
  * Bars build ONE overtone at a time (n=0->7). Each overtone grows in over
    3 frames @120 ms, then HOLDS for 1400 ms with its C/E/T values called
    out in a large (21 pt bold) colour-matched stack at the top right of
    the axes — above-bar labels collided for neighbouring bars of similar
    height (e.g. n=0, n=1), so the callout carries the numbers instead and
    the bars stay clean. Previous groups dim to alpha 0.42.
  * A progress strip (dots 0..7) on the narration row tracks the build.
  * The final hold shows the complete chart with no per-bar labels, just
    the T-band ceiling (<= x1.49 through n=5) and the C-peak annotation.
  * Pacing math: intro 1500 ms + 8 x (3x120 ms grow + 1400 ms hold)
    + final hold 2100 ms = 17680 ms (~17.7 s), assembled with Pillow using
    a per-frame duration list (holds are single long-duration frames, not
    duplicated unique frames). 34 unique frames in total.
  * Ends on a 2.1 s full-chart hold with a takeaway line. On-screen caveat:
    this is the t0=0 slice at a=0.6921, ratios to n=0 — not a time scan.

Run:  C:\\Python314\\python.exe visuals\\scripts\\excitation_factorization_animation_v2.py
"""
import json
import shutil
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

SCRIPTS = Path(__file__).resolve().parent
VISUALS = SCRIPTS.parent
ROOT = VISUALS.parent
DATA_JSON = ROOT / "website" / "data" / "factorization.json"
GIF_PRIMARY = ROOT / "website" / "assets" / "excitation_source_factorization_slow.gif"
GIF_COPY = VISUALS / "excitation_source_factorization_slow.gif"
QA_DIR = VISUALS / "frames_factor_v2"

# --- palette: dark ink-navy theme of the original visuals, Okabe-Ito series ---
BG = "#0E1626"
PANEL = "#141F36"
GRID = "#3A4A6B"
TEXT = "#EAF0FA"
MUTED = "#A9BAD6"
COL_C = "#E69F00"   # orange, fitted C
COL_E = "#56B4E9"   # sky, universal Kerr E
COL_T = "#009E73"   # green, source T = C/E
COL_T_TEXT = "#00C78F"  # brighter green only for small green text on navy

FIGSIZE = (13, 8)
DPI = 150  # -> 1950 x 1200 px per frame

# --- data, exactly as published in website/data/factorization.json ---
with open(DATA_JSON) as f:
    payload = json.load(f)
NS = np.array(payload["n"], dtype=int)
assert list(NS) == list(range(8)), NS
C_RATIO = np.array(payload["C_ratio"], dtype=float)
E_RATIO = np.array(payload["E_ratio"], dtype=float)
T_RATIO = np.array(payload["T_ratio"], dtype=float)
# sanity: T = C/E in ratio space (normalised definitions), and the headline numbers
assert np.allclose(T_RATIO, (C_RATIO / E_RATIO) / (C_RATIO[0] / E_RATIO[0]))
print("|C| ratio:", np.round(C_RATIO, 3))
print("|E| ratio:", np.round(E_RATIO, 3))
print("|T| ratio:", np.round(T_RATIO, 3))

SERIES = [(C_RATIO, COL_C, "C"), (E_RATIO, COL_E, "E"), (T_RATIO, COL_T, "T")]
WIDTH = 0.26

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

# --- title block (claim-stating) ---
fig.text(0.085, 0.955, "Most of the overtone hierarchy is universal",
         fontsize=26, fontweight="bold", color=TEXT, va="center", ha="left")
fig.text(0.085, 0.910,
         r"$|E_n|$ grows $\times 25$ by $n=5$, while $|T_n|$ stays "
         r"$\times 1.00$–$1.49$ through $n=5$",
         fontsize=17.5, color=MUTED, va="center", ha="left")
narration_txt = fig.text(0.085, 0.850, "", fontsize=16.5, style="italic",
                         color=TEXT, va="center", ha="left")
takeaway_txt = fig.text(
    0.085, 0.850,
    "T drops to 0.20 at n=7 — the merger suppresses the highest overtones.",
    fontsize=18.5, fontweight="bold", color=TEXT, va="center", ha="left",
    visible=False)

# --- progress strip on the narration row, right side: dots 0..7 ---
ax_prog = fig.add_axes([0.750, 0.820, 0.230, 0.060])
ax_prog.set_facecolor("none")
ax_prog.axis("off")
ax_prog.set_xlim(-0.6, 7.6)
ax_prog.set_ylim(-0.88, 1.45)
prog_dots = ax_prog.scatter(NS, np.ones(8) * 0.45, s=170, zorder=5)
prog_labels = []
for n in NS:
    prog_labels.append(ax_prog.text(n, -0.62, str(n), fontsize=11.5,
                                    color=MUTED, ha="center", va="center"))

# --- main axes ---
ax = fig.add_axes([0.085, 0.175, 0.895, 0.605])
ax.set_facecolor(PANEL)
for spine in ax.spines.values():
    spine.set_color(MUTED)
ax.tick_params(colors=TEXT, labelsize=14)

# active-group shading (behind bars)
shading = ax.axvspan(-0.55, 0.55, facecolor="white", alpha=0.055,
                     edgecolor="white", linewidth=1.0, zorder=0)
shading.set_visible(False)

bars = []
for k, (vals, col, _letter) in enumerate(SERIES):
    b = ax.bar(NS + (k - 1) * WIDTH, np.zeros(8), width=WIDTH, color=col,
               edgecolor="white", linewidth=0.8, zorder=3)
    bars.append(b)

ax.set_xticks(NS)
ax.set_xticklabels([f"n={n}" for n in NS], fontsize=15)
ax.set_xlim(-0.6, 7.6)
ax.set_ylim(0.08, 120)
ax.set_yscale("log")
ax.set_yticks([0.1, 1, 10, 100])
ax.set_yticklabels(["0.1", "1", "10", "100"], fontsize=14)
ax.set_xlabel("overtone $n$  ($ (2,2) $ mode)", fontsize=16)
ax.set_ylabel("ratio to $n=0$  (log scale)", fontsize=16)
ax.axhline(1.0, color="white", alpha=0.35, ls=(0, (2, 3)), lw=1.2, zorder=1)
ax.text(7.55, 1.13, "×1  ($n=0$ level)", fontsize=12, color=MUTED,
        ha="right", va="bottom", zorder=4)


def fmt(v):
    return f"{v:.1f}" if v >= 10 else f"{v:.2f}"


# Active-group value callout: a large colour-matched C/E/T stack at the
# top right of the axes (empty during the build). Above-bar numeric labels
# were rejected after QA — neighbouring bar centres are only ~0.4 in apart,
# so 16-19 pt labels for bars of similar height (n=0: all x1.00; n=1: C/E)
# overlapped illegibly. The stack carries the numbers at 21 pt with no
# collisions; the final hold shows no per-bar labels at all.
callout_texts = []
for k, (vals, col, letter) in enumerate(SERIES):
    txt_col = COL_T_TEXT if k == 2 else col
    callout_texts.append(ax.text(
        0.975, 0.965 - k * 0.088, "", transform=ax.transAxes, fontsize=21,
        fontweight="bold", color=txt_col, ha="right", va="top", zorder=8,
        visible=False,
        bbox=dict(boxstyle="round,pad=0.28", fc=BG, ec=txt_col, alpha=0.65)))

# direct series labels inside the n=0 bars (fixed C/E/T order thereafter)
series_letters = []
for k, (vals, col, letter) in enumerate(SERIES):
    series_letters.append(ax.text(0 + (k - 1) * WIDTH, 0.42, letter,
                                  ha="center", va="center", fontsize=20,
                                  fontweight="bold", color=BG, zorder=6,
                                  visible=False))

# --- final-frame annotations (synthesis on the complete chart) ---
# T band ceiling through n=5
t_band = ax.plot([WIDTH, 5 + WIDTH], [1.49, 1.49], color=COL_T_TEXT,
                 ls=(0, (4, 3)), lw=2.0, zorder=2)
ax.text(2.5, 1.85, "T stays ≤ ×1.49 through n=5", fontsize=15.5,
        fontweight="bold", color=COL_T_TEXT, ha="center", va="bottom",
        zorder=6, visible=False,
        bbox=dict(boxstyle="round,pad=0.32", fc=BG, ec=COL_T_TEXT, alpha=0.9))
t_band_txt = ax.texts[-1]
ann_cpeak = ax.annotate("C peaks ×34.6 at n=4", xy=(4 - WIDTH, C_RATIO[4]),
                        xytext=(5.05, 56), fontsize=16, fontweight="bold",
                        color=COL_C, ha="center", va="center", zorder=7,
                        arrowprops=dict(arrowstyle="->", color=COL_C, lw=1.6),
                        bbox=dict(boxstyle="round,pad=0.35", fc=BG, ec=COL_C,
                                  alpha=0.92))
# (No T-drop annotation box: the takeaway line already states it, and any
# in-plot box low enough to point at the x0.20 bar would cover other bars.)
final_annots = [t_band_txt, ann_cpeak]
for a in final_annots:
    a.set_visible(False)
t_band[0].set_visible(False)

# --- intro overlay (inside the axes, before any bar appears) ---
intro_items = []
eq_parts = [(0.34, "C", COL_C), (0.435, "=", TEXT), (0.525, "E", COL_E),
            (0.62, "×", TEXT), (0.71, "T", COL_T_TEXT)]
for x, ch, col in eq_parts:
    intro_items.append(ax.text(x, 0.80, ch, transform=ax.transAxes,
                               fontsize=54, fontweight="bold", color=col,
                               ha="center", va="center", zorder=8))
intro_defs = [
    (0.62, COL_C, r"$\mathbf{C}$ — fitted NR amplitude  $|C_n|/|C_0|$  (stage-1 fit, $t_0=0$)"),
    (0.52, COL_E, r"$\mathbf{E}$ — universal Kerr excitation  $|E_n|/|E_0|$  (Oshita / MST)"),
    (0.42, COL_T_TEXT, r"$\mathbf{T}$ — source factor  $|T_n|/|T_0| = C/E$  (this merger only)"),
]
for y, col, s in intro_defs:
    intro_items.append(ax.text(0.17, y, "●  " + s, transform=ax.transAxes,
                               fontsize=20, color=col, ha="left", va="center",
                               zorder=8))
intro_items.append(ax.text(
    0.5, 0.24, "One overtone at a time — watch which factor does the work.",
    transform=ax.transAxes, fontsize=19, style="italic", color=MUTED,
    ha="center", va="center", zorder=8))

# --- source caption + caveat ---
fig.text(0.085, 0.020,
         "C: stage-1 fit t0=0 · E: Oshita Table IV · T=C/E  |  a=0.6921, ratios to n=0",
         fontsize=12, color=MUTED, ha="left", va="center")
fig.text(0.980, 0.020, "t0 = 0 slice only", fontsize=12, color=MUTED,
         ha="right", va="center")


def narration_for(n):
    # Interpretation only — the exact values are in the callout stack / bars.
    if n == 0:
        return "n = 0 — the reference tone: every ratio is ×1.00 by definition."
    if n <= 5:
        return f"n = {n} — blue E does the rising; green T stays near ×1."
    if n == 6:
        return "n = 6 — green T slips below ×1, dragging orange C down."
    return "n = 7 — green T collapses, dragging orange C down despite high blue E."


def update(n_cur, growth, phase):
    """phase: 'intro' | 'grow' | 'hold' | 'final'. n_cur=-1 intro, 8 final."""
    is_final = phase == "final"
    for k, (vals, col, _letter) in enumerate(SERIES):
        for n in range(8):
            rect = bars[k].patches[n]
            if phase == "intro" or n > n_cur:
                rect.set_height(0.0)
                rect.set_alpha(0.0)
            elif is_final or n < n_cur:
                rect.set_height(vals[n])
                rect.set_alpha(1.0 if is_final else 0.42)
            else:  # n == n_cur, growing or holding
                rect.set_height(vals[n] * growth)
                rect.set_alpha(1.0)
            active = (n == n_cur and not is_final and phase != "intro")
            rect.set_edgecolor("white" if (active or is_final) else MUTED)
            rect.set_linewidth(1.3 if active else 0.7)

    # active-group value callout (hold phase only)
    for k, (vals, _col, letter) in enumerate(SERIES):
        tx = callout_texts[k]
        if phase == "hold":
            tx.set_text(f"{letter}  ×{fmt(vals[n_cur])}")
            tx.set_visible(True)
        else:
            tx.set_visible(False)

    for k, tx in enumerate(series_letters):
        tx.set_visible(phase != "intro")
        tx.set_alpha(1.0 if n_cur == 0 else 0.65)

    if 0 <= n_cur <= 7 and not is_final:
        shading.set_visible(True)
        shading.set_x(n_cur - 0.55)
    else:
        shading.set_visible(False)

    for lab, n in zip(ax.get_xticklabels(), NS):
        lab.set_color(TEXT)
        lab.set_fontweight("bold" if n == n_cur and not is_final else "normal")

    for a in final_annots:
        a.set_visible(is_final)
    t_band[0].set_visible(is_final)
    for it in intro_items:
        it.set_visible(phase == "intro")

    narration_txt.set_visible(phase != "intro" and not is_final)
    if phase in ("grow", "hold"):
        narration_txt.set_text(narration_for(n_cur))
    takeaway_txt.set_visible(is_final)
    # progress strip has done its job by the final synthesis frame; hiding
    # it also keeps the (longer) takeaway line clear of the dots
    ax_prog.set_visible(not is_final)

    sizes, faces, edges, lws = [], [], [], []
    for n in NS:
        if is_final or n < n_cur:
            sizes.append(170); faces.append(TEXT); edges.append(TEXT); lws.append(1.0)
        elif n == n_cur and phase != "intro":
            sizes.append(330); faces.append(COL_C); edges.append("white"); lws.append(1.6)
        else:
            sizes.append(170); faces.append("none"); edges.append(MUTED); lws.append(1.4)
    prog_dots.set_sizes(sizes)
    prog_dots.set_facecolors(faces)
    prog_dots.set_edgecolors(edges)
    prog_dots.set_linewidths(lws)
    for lab, n in zip(prog_labels, NS):
        cur = (n == n_cur and phase != "intro" and not is_final)
        lab.set_color(TEXT if (cur or n < n_cur or is_final) else MUTED)
        lab.set_fontweight("bold" if cur else "normal")


# --- frame plan: (n_cur, growth, phase, duration_ms, qa_name or None) ---
GROW_FACTORS = [0.20, 0.48, 0.76]
GROW_MS = 120
HOLD_MS = 1400
INTRO_MS = 1500
FINAL_MS = 2100

plan = [(-1, 0.0, "intro", INTRO_MS, "frame_00_intro.png")]
for n in range(8):
    for gi, gf in enumerate(GROW_FACTORS):
        qa = "frame_02_n3_midgrow.png" if (n == 3 and gi == 1) else None
        plan.append((n, gf, "grow", GROW_MS, qa))
    qa = {0: "frame_01_n0_hold.png", 4: "frame_03_n4_hold.png",
          7: "frame_04_n7_hold.png"}.get(n)
    plan.append((n, 1.0, "hold", HOLD_MS, qa))
plan.append((8, 1.0, "final", FINAL_MS, "frame_05_final.png"))

total_ms = sum(d for *_rest, d, _q in [(p[0], p[1], p[2], p[3], p[4]) for p in plan])
print(f"unique frames: {len(plan)}  total duration: {total_ms} ms "
      f"({total_ms/1000:.2f} s)  canvas: {FIGSIZE[0]*DPI}x{FIGSIZE[1]*DPI}px")

QA_DIR.mkdir(parents=True, exist_ok=True)
rgb_frames, durations = [], []
for idx, (n_cur, growth, phase, dur_ms, qa_name) in enumerate(plan):
    update(n_cur, growth, phase)
    fig.canvas.draw()
    w, h = fig.canvas.get_width_height()
    buf = np.asarray(fig.canvas.buffer_rgba()).copy()
    img = Image.fromarray(buf[:, :, :3].copy(), mode="RGB")
    assert img.size == (w, h)
    rgb_frames.append(img)
    durations.append(dur_ms)
    if qa_name:
        out = QA_DIR / qa_name
        img.save(out)
        print(f" QA frame {idx}: {out} ({phase}, n={n_cur}, {dur_ms} ms)")

plt.close(fig)


def save_gif(path, colors):
    pal = [im.quantize(colors=colors, method=Image.MEDIANCUT) for im in rgb_frames]
    pal[0].save(str(path), save_all=True, append_images=pal[1:],
                duration=durations, loop=0, optimize=True, disposal=2)
    return path.stat().st_size


GIF_PRIMARY.parent.mkdir(parents=True, exist_ok=True)
size = 0
for colors in (256, 192, 128, 96):
    size = save_gif(GIF_PRIMARY, colors)
    print(f"saved {GIF_PRIMARY}  palette={colors}  ({size/1e6:.2f} MB)")
    if size < 5_800_000:
        break
shutil.copy2(GIF_PRIMARY, GIF_COPY)
print(f"copy  {GIF_COPY}  ({GIF_COPY.stat().st_size/1e6:.2f} MB)")
print(f"pacing: {len(plan)} unique frames, durations={sorted(set(durations))} ms, "
      f"total={total_ms/1000:.2f} s (intro {INTRO_MS} + 8x(3 grow x{GROW_MS} "
      f"+ hold {HOLD_MS}) + final {FINAL_MS})")

# --- verify by reopening ---
with Image.open(GIF_PRIMARY) as im:
    n_frames = getattr(im, "n_frames", 1)
    durs = []
    for i in range(n_frames):
        im.seek(i)
        durs.append(im.info.get("duration", 0))
    print(f"verify: n_frames={n_frames} size={im.size} durations_ms={durs} "
          f"sum={sum(durs)} ms filesize={GIF_PRIMARY.stat().st_size/1e6:.2f} MB")
    assert n_frames == len(plan)
    assert abs(sum(durs) - total_ms) <= 10 * n_frames
    assert GIF_PRIMARY.stat().st_size < 6_000_000
print("OK")
