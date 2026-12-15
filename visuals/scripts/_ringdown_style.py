"""Shared style + data loaders for the ringdown visuals.

All numbers come from the stage-1 reproduction outputs on disk
(coeffs_0305.csv, qnm_omegas_0305.csv, mismatch_scan.csv,
excitation_factors_mathematica.csv, fit_summary.json, data/sxs/h0305.npz)
or from the qnm caches generated under visuals/data/ (see
generate_*_cache_wsl.py). Nothing here refits the NR waveform.

Conventions: geometric units G = c = 1; time in units of the *total*
(ADM) mass M unless labelled M_f (remnant mass, M_f = 0.9520329 M,
chi_f = 0.6920852). QNM time dependence exp(-i omega t), Im(omega) < 0,
tau_n = -1/Im(omega_n).
"""
import csv
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.animation import FuncAnimation, PillowWriter  # noqa: E402

SCRIPTS = Path(__file__).resolve().parent
VISUALS = SCRIPTS.parent
ROOT = VISUALS.parent                      # ringdown-source-factors/
DATA = ROOT / "data" / "sxs"
TABLES = ROOT / "reproduction" / "01_thesis_python_mathematica" / "results" / "tables"
MATH_RESULTS = ROOT / "reproduction" / "01_thesis_python_mathematica" / "mathematica" / "results"
FRAMES = VISUALS / "frames"
FRAMES.mkdir(parents=True, exist_ok=True)

MF = 0.9520329397043087
CHI_F = 0.6920851868170296
SOURCE_NOTE = (r"Data: SXS:BBH:0305 Lev6 (SXS v3.0.0); fits: stage-1 reproduction"
               r"  |  $G=c=1$, $t$ in total-mass $M$ unless labelled $M_f$")

# --- palette: dark ink-navy theme, Okabe-Ito colourblind-safe categorical ---
BG      = "#0E1626"
PANEL   = "#141F36"
GRID    = "#3A4A6B"
TEXT    = "#EAF0FA"
MUTED   = "#A9BAD6"
OKABE   = ["#E69F00", "#56B4E9", "#009E73", "#F0E442",
           "#0072B2", "#D55E00", "#CC79A7", "#FFFFFF"]
CYAN    = "#56B4E9"
ORANGE  = "#E69F00"
GREEN   = "#00C78F"
RED     = "#FF6B5E"
YELLOW  = "#F0E442"
PURPLE  = "#CC79A7"


def setup():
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
        "font.size": 11,
        "axes.titlesize": 15,
        "axes.titleweight": "bold",
        "axes.labelsize": 12,
        "xtick.labelsize": 11,
        "ytick.labelsize": 11,
        "legend.fontsize": 10.5,
        "lines.linewidth": 1.8,
    })


def style_ax(ax, title=None):
    for s in ax.spines.values():
        s.set_color(MUTED)
    ax.tick_params(colors=TEXT)
    if title:
        ax.set_title(title, color=TEXT, loc="left", fontsize=15)


def source(fig, y=0.015):
    fig.text(0.01, y, SOURCE_NOTE, fontsize=9.5, color=MUTED)


def read_csv(path):
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def load_h0305():
    """Return t (peak-aligned, total-mass units), h22, and t_peak_abs."""
    z = np.load(DATA / "h0305.npz")
    t_abs, h = z["t"], z["h22"]
    t_peak = float(t_abs[np.argmax(np.abs(h))])
    return t_abs - t_peak, h, t_peak


def load_omegas():
    """omega_n in total-mass units, Eq.20 convention exp(-i omega (t-t0))."""
    rows = read_csv(TABLES / "qnm_omegas_0305.csv")
    rows.sort(key=lambda r: int(r["n"]))
    return np.array([complex(float(r["omega_total_mass_re"]),
                             float(r["omega_total_mass_im"])) for r in rows])


def load_coeffs(t0):
    rows = [r for r in read_csv(TABLES / "coeffs_0305.csv")
            if abs(float(r["t0_over_M"]) - t0) < 1e-9]
    rows.sort(key=lambda r: int(r["n"]))
    return np.array([complex(float(r["C_re"]), float(r["C_im"])) for r in rows])


def mismatch(h_nr, h_mod, t_seg):
    """Thesis Eq.21 mismatch (1 - normalised overlap) over t_seg."""
    trapz = getattr(np, "trapezoid", None) or np.trapz
    num = trapz(h_nr * np.conj(h_mod), x=t_seg)
    n1 = np.sqrt(np.real(trapz(h_nr * np.conj(h_nr), x=t_seg)))
    n2 = np.sqrt(np.real(trapz(h_mod * np.conj(h_mod), x=t_seg)))
    if n1 < 1e-14 or n2 < 1e-14:
        return 1.0
    return 1.0 - float(np.real(num) / (n1 * n2))


def save_gif(fig, anim, path, fps=8):
    anim.save(str(path), writer=PillowWriter(fps=fps))
    plt.close(fig)
    size = Path(path).stat().st_size / 1e6
    n = anim._num_frames if hasattr(anim, "_num_frames") else "?"
    print(f"saved {path}  ({size:.2f} MB, frames={n}, fps={fps})")
    return size


def qa_frames(fig, update, frame_ids, stem):
    """Render selected frames as PNGs for visual QA."""
    for i in frame_ids:
        update(i)
        out = FRAMES / f"{stem}_f{i:02d}.png"
        fig.savefig(out, dpi=100)
        print(" QA", out.name)
