#!/usr/bin/env python
"""
Digitise Giesler et al. 2019 Fig.1 (PRX 9, 041060, p.3).

PRIMARY METHOD (better than raster pixel sampling): the journal PDF on disk
contains Fig.1 as native VECTOR strokes, not a raster image. Page 3 has no
embedded images; each N curve is a stroked polyline path (colour-coded,
legend-matched), and the axes/ticks are separate vector segments. We extract
those path vertices with PyMuPDF (fitz), calibrate with the major-tick
segments themselves (x ticks -20..50 every 10M, y ticks 10^-7..10^0 every
decade -- fitted linear in x, log-linear in y), and map every vertex to data
coordinates (t0-tpeak [M], mismatch M). This is the exact plotted geometry;
residual uncertainty is the stroke half-width (0.34 pt / 22.42 pt-per-decade
= 0.015 dex ~ 3.5%) plus polyline interpolation between vertices (~0.8M apart).

CROSS-CHECK: render page 3 at 300 dpi with fitz, sample with PIL at the
vector-predicted pixel for (N=0 blue, N=7 black) at t0=0,10,...,50, searching
+/-4 px vertically for the nearest pixel matching the curve colour. The
raster estimate (from the nearest matching pixel's row, mapped with the
same calibration scaled to dpi) is written alongside; agreement within
~10-20% validates the mapping end-to-end through the rendered crop.

Also saves the full vertex-level extraction for all N=0..7
(giesler_fig1_vector_xy.csv) and values interpolated (in log10 M) onto
t0 = 0,10,20,30,40,50 (giesler_digitized_at_t0s.csv) and onto the project
scan grid linspace(-25,60,50) (giesler_digitized_scan_grid.csv, used by
assemble_final.py; NaN outside [-25,50] -- Giesler Fig.1 axis ends at +50M
although the text scan extends to +60M).

Run (WSL): /home/adi/astroproject/ringdown-review/.venv/bin/python digitize_giesler_fig1.py
"""
import csv
import json
import math
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]  # investigation2 -> results -> 01_thesis -> reproduction -> project? check below
# HERE = .../reproduction/01_thesis_python_mathematica/results/investigation2
# parents: [0]=results [1]=01_thesis... [2]=reproduction [3]=project root
PROJECT = HERE.parents[3]

PDF_CANDIDATES = [
    PROJECT / "references" / "papers" / "Black hole ringdown, the importance of overtones, Matthew Giesler et al., 2019, v2.pdf",
    Path("/mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/references/papers/Black hole ringdown, the importance of overtones, Matthew Giesler et al., 2019, v2.pdf"),
    Path(r"C:\Users\adiso\Documents\Projects\Opencode\ringdown-source-factors\references\papers\Black hole ringdown, the importance of overtones, Matthew Giesler et al., 2019, v2.pdf"),
]
CROP = PROJECT / "docs" / "assets-giesler-fig1" / "giesler_fig1_crop.png"

# legend colours measured from the PDF strokes (page 3 drawings):
# N=0 cornflower blue, N=1 brown, N=2 orange, N=3 purple, N=4 teal,
# N=5 grey, N=6 salmon, N=7 black.  (Legend swatches are short segments of
# the same colours; curves are the long paths with >50 items.)
COLOR_TO_N = {
    (0.3921568691730499, 0.5843137502670288, 0.929411768913269): 0,
    (0.6274510025978088, 0.32156863808631897, 0.1764705926179886): 1,
    (1.0, 0.6470588445663452, 0.0): 2,
    (0.545098066329956, 0.0, 0.545098066329956): 3,
    (0.0, 0.545098066329956, 0.545098066329956): 4,
    (0.5018997192382812, 0.5019760727882385, 0.5018844604492188): 5,
    (1.0, 0.38823530077934265, 0.27843138575553894): 6,
    (0.0, 0.0, 0.0): 7,
}


def close_color(c, target, tol=0.02):
    return c is not None and all(abs(a - b) < tol for a, b in zip(c, target))


def main():
    pdf = next((p for p in PDF_CANDIDATES if p.exists()), None)
    assert pdf is not None, f"Giesler PDF not found in {PDF_CANDIDATES}"
    import fitz  # PyMuPDF
    doc = fitz.open(str(pdf))
    page = doc[2]  # p.3 (0-based)
    drawings = page.get_drawings()

    # --- axes box: the four long black border segments ---
    box = None
    horiz = []
    vert = []
    for d in drawings:
        r = d["rect"]
        if d["color"] == (0.0, 0.0, 0.0) and d["width"] and d["width"] < 0.6:
            if r.width > 150 and r.height < 0.01:
                horiz.append(r.y0)
            if r.height > 120 and r.width < 0.01:
                vert.append(r.x0)
    x_left, x_right = min(vert), max(vert)
    y_top, y_bot = min(horiz), max(horiz)
    box = (x_left, y_top, x_right, y_bot)
    print("axes box (PDF pt):", box)

    # --- major tick calibration ---
    # x major ticks: vertical segments length ~1.816 at bottom/top inside box
    x_tick_x = sorted({round(d["rect"].x0, 3) for d in drawings
                       if d["rect"].width < 0.01 and 1.5 < d["rect"].height < 2.1
                       and box[0] - 0.1 <= d["rect"].x0 <= box[2] + 0.1})
    x_labels = [-20.0, -10.0, 0.0, 10.0, 20.0, 30.0, 40.0, 50.0]
    assert len(x_tick_x) == len(x_labels), (x_tick_x, x_labels)
    # linear fit t0 = a*x + b
    A = np.vstack([x_tick_x, np.ones_like(x_tick_x)]).T
    (ax_, bx_), *_ = np.linalg.lstsq(A, np.array(x_labels), rcond=None)
    x_resid = np.array(x_labels) - (ax_ * np.array(x_tick_x) + bx_)
    # y major ticks: horizontal segments length ~1.816 at left/right inside box
    y_tick_y = sorted({round(d["rect"].y0, 3) for d in drawings
                       if d["rect"].height < 0.01 and 1.5 < d["rect"].width < 2.1
                       and box[1] - 0.1 <= d["rect"].y0 <= box[3] + 0.1})
    y_labels_log10 = [0.0, -1.0, -2.0, -3.0, -4.0, -5.0, -6.0, -7.0]  # top->bottom
    assert len(y_tick_y) == 8, y_tick_y
    A = np.vstack([y_tick_y, np.ones_like(y_tick_y)]).T
    (ay_, by_), *_ = np.linalg.lstsq(A, np.array(y_labels_log10), rcond=None)
    y_resid = np.array(y_labels_log10) - (ay_ * np.array(y_tick_y) + by_)
    print(f"x calib: t0 = {ax_:.8f}*x_pt + {bx_:.4f}; max tick resid {np.max(np.abs(x_resid)):.2e} M")
    print(f"y calib: log10M = {ay_:.8f}*y_pt + {by_:.4f}; max tick resid {np.max(np.abs(y_resid)):.2e} dex")
    print(f"axis limits from calib: t0 in [{ax_*x_left+bx_:.2f},{ax_*x_right+bx_:.2f}], "
          f"M in [1e{ay_*y_bot+by_:.2f}, 1e{ay_*y_top+by_:.2f}]")

    def to_data(xpt, ypt):
        return float(ax_ * xpt + bx_), float(10 ** (ay_ * ypt + by_))

    # --- curve paths: long coloured/black strokes (>50 line items) ---
    curves = {}
    for d in drawings:
        if len(d["items"]) < 50:
            continue
        col = d["color"]
        N = None
        for target, n in COLOR_TO_N.items():
            if close_color(col, target, tol=0.03):
                N = n; break
        if N is None:
            continue
        pts = []
        for item in d["items"]:
            # items: ('l', p1, p2) line segments; collect p2 (and first p1)
            if item[0] == "l":
                if not pts:
                    pts.append((float(item[1].x), float(item[1].y)))
                pts.append((float(item[2].x), float(item[2].y)))
        if len(pts) < 50:
            continue
        data = [to_data(x, y) for x, y in pts]
        # keep the longest path per N (legend swatches are short, already filtered)
        if N not in curves or len(data) > len(curves[N]["data"]):
            curves[N] = {"color": col, "n_vertices": len(data), "data": data,
                         "x_pt_range": (pts[0][0], pts[-1][0])}
    for N in sorted(curves):
        tvals = [p[0] for p in curves[N]["data"]]
        print(f"N={N}: {curves[N]['n_vertices']} vertices, t0 range [{min(tvals):.2f},{max(tvals):.2f}]")

    # vertex-level CSV
    with open(HERE / "giesler_fig1_vector_xy.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["N", "vertex_index", "t0_minus_tpeak_M", "mismatch_M"])
        for N in sorted(curves):
            for i, (t0v, mv) in enumerate(curves[N]["data"]):
                w.writerow([N, i, t0v, mv])

    def interp_at(N, t0q):
        data = curves[N]["data"]
        xs = np.array([p[0] for p in data]); ys = np.log10([p[1] for p in data])
        order = np.argsort(xs); xs, ys = xs[order], ys[order]
        if t0q < xs.min() or t0q > xs.max():
            return float("nan")
        return float(10 ** np.interp(t0q, xs, ys))

    # --- raster cross-check with PIL on a fresh 300-dpi render ---
    raster = {}
    try:
        from PIL import Image
        import io
        dpi = 300
        pix = page.get_pixmap(dpi=dpi)
        img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        scale = dpi / 72.0
        targets = {0: (100, 149, 237), 7: (0, 0, 0)}
        for N, t0q in [(n, t) for n in (0, 7) for t in (0, 10, 20, 30, 40, 50)]:
            mv = interp_at(N, t0q)
            if not np.isfinite(mv):
                continue
            # invert calibration to PDF pt, then to pixel
            xpt = (t0q - bx_) / ax_
            ypt = (math.log10(mv) - by_) / ay_
            px, py = int(round(xpt * scale)), int(round(ypt * scale))
            tgt = np.array(targets[N], dtype=float)
            best = None
            for dy in range(-5, 6):
                for dx in range(-2, 3):
                    xx, yy = px + dx, py + dy
                    if 0 <= xx < img.width and 0 <= yy < img.height:
                        c = np.array(img.getpixel((xx, yy)), dtype=float)
                        dist = float(np.max(np.abs(c - tgt))) if N == 0 else float(np.max(c))
                        if best is None or dist < best[0]:
                            best = (dist, yy)
            if best is not None:
                ypt_r = best[1] / scale
                raster[(N, t0q)] = {"raster_mismatch": float(10 ** (ay_ * ypt_r + by_)),
                                    "color_dist": float(best[0]), "dy_px": int(best[1] - py)}
    except Exception as e:
        raster = {}
        print("raster cross-check failed:", repr(e))

    # --- t0 = 0,10,...,50 table ---
    rows = []
    for t0q in [0, 10, 20, 30, 40, 50]:
        row = {"t0_minus_tpeak_M": int(t0q)}
        for N in range(8):
            row[f"giesler_N{N}"] = interp_at(N, float(t0q))
        for N in (0, 7):
            key = (N, t0q)
            row[f"raster_check_N{N}"] = raster.get(key, {}).get("raster_mismatch", float("nan")) if raster else float("nan")
        rows.append(row)
    with open(HERE / "giesler_digitized_at_t0s.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)

    # --- project scan grid ---
    scan = np.linspace(-25.0, 60.0, 50)
    srows = []
    for t0q in scan:
        row = {"t0_over_M": float(t0q)}
        for N in range(8):
            v = interp_at(N, float(t0q))
            row[f"giesler_digitized_N{N}"] = v if np.isfinite(v) else ""
        srows.append(row)
    with open(HERE / "giesler_digitized_scan_grid.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(srows[0].keys())); w.writeheader(); w.writerows(srows)

    meta = {
        "method": ("Vector-stroke extraction with PyMuPDF from the publisher PDF page 3: "
                   "each Fig.1 curve is a native stroked polyline (no raster image on the page). "
                   "Axes calibrated from the major-tick vector segments themselves (see calibration "
                   "residuals); vertices mapped t0 = a*x_pt+b, log10M = c*y_pt+d. Raster PIL "
                   "cross-check on a fresh 300-dpi render included in giesler_digitized_at_t0s.csv "
                   "(raster_check_N0/N7 columns)."),
        "pdf_path": str(pdf), "page_index_0based": 2,
        "axes_box_pt": {"x_left": x_left, "x_right": x_right, "y_top": y_top, "y_bottom": y_bot},
        "calibration": {"t0 = a*x+b": [float(ax_), float(bx_)], "log10M = c*y+d": [float(ay_), float(by_)],
                        "x_tick_labels_M": x_labels, "x_tick_positions_pt": x_tick_x,
                        "x_tick_max_resid_M": float(np.max(np.abs(x_resid))),
                        "y_tick_labels_log10M_top_to_bottom": y_labels_log10,
                        "y_tick_positions_pt": y_tick_y,
                        "y_tick_max_resid_dex": float(np.max(np.abs(y_resid)))},
        "axis_limits_data": {"t0_min": float(ax_ * x_left + bx_), "t0_max": float(ax_ * x_right + bx_),
                             "M_min": float(10 ** (ay_ * y_bot + by_)), "M_max": float(10 ** (ay_ * y_top + by_))},
        "curves": {str(N): {"n_vertices": curves[N]["n_vertices"], "color_rgb_0to1": list(curves[N]["color"]),
                            "t0_range_M": [float(min(p[0] for p in curves[N]["data"])),
                                           float(max(p[0] for p in curves[N]["data"]))]}
                   for N in sorted(curves)},
        "uncertainty_note": ("Stroke half-width 0.34pt = 0.015 dex (~3.5% in M); polyline vertex spacing "
                             "~0.8M in t0; tick-fit residuals printed in calibration. Total ~5% from "
                             "geometry -- far better than the +-30-50% raster-reading tolerance. "
                             "Values are the plotted curves as published (authors' own decimation/"
                             "smoothing, if any, is already in the strokes)."),
        "values_at_t0s": rows,
        "crop_png_exists": bool(CROP.exists()) if 'CROP' in dir() else None,
    }
    # crop exists check without the dir() trick:
    try:
        meta["crop_png_exists"] = bool(CROP.exists())
    except Exception:
        pass
    (HERE / "giesler_digitized_meta.json").write_text(json.dumps(meta, indent=1, default=str))
    print(json.dumps({"values_at_t0s": rows, "axis_limits": meta["axis_limits_data"]}, indent=1, default=str))
    print("DONE digitize ->", HERE)


if __name__ == "__main__":
    main()
